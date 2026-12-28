import parametri from '../config/parametri.json' with { type: 'json' };
import { Albero, Specie } from '../models/index.js';
import { errore } from './errori.js';

const GIORNO_MS = 24 * 60 * 60 * 1000;
// Confronto senza distinzione tra maiuscole e minuscole
const COLLAZIONE = { locale: 'it', strength: 2 };

function condizioneRiquadro(bbox) {
  const valori = bbox.split(',').map((v) => (v.trim() ? Number(v) : NaN));
  const [ovest, sud, est, nord] = valori;
  const valido =
    valori.length === 4 &&
    valori.every(Number.isFinite) &&
    -180 <= ovest &&
    ovest < est &&
    est <= 180 &&
    -90 <= sud &&
    sud < nord &&
    nord <= 90;
  if (!valido) {
    throw errore(400, 'DATI_NON_VALIDI', 'bbox deve essere minLon,minLat,maxLon,maxLat', ['bbox']);
  }
  return {
    'posizione.coordinates.0': { $gte: ovest, $lte: est },
    'posizione.coordinates.1': { $gte: sud, $lte: nord },
  };
}

function intervallo(min, max) {
  return { ...(min !== undefined && { $gte: min }), ...(max !== undefined && { $lte: max }) };
}

async function condizioni(filtri, tecnico) {
  const e = [];
  if (filtri.bbox !== undefined) e.push(condizioneRiquadro(filtri.bbox));
  if (!tecnico) e.push({ stato: 'vivo' }); // BR15

  for (const campo of ['circoscrizione', 'tipologiaArea', 'stato']) {
    if (filtri[campo] !== undefined) e.push({ [campo]: filtri[campo] });
  }
  if (filtri.genere !== undefined || filtri.specie !== undefined) {
    const { genere, specie } = filtri;
    const specieIds = await Specie.find({
      ...(genere !== undefined && { genere }),
      ...(specie !== undefined && { $or: [{ nomeScientifico: specie }, { nomeComune: specie }] }),
    })
      .collation(COLLAZIONE)
      .distinct('_id');
    e.push({ specieId: { $in: specieIds } });
  }
  const intervalli = {
    'misure.altezza': intervallo(filtri.altezzaMin, filtri.altezzaMax),
    'misure.diametroTronco': intervallo(filtri.diametroTroncoMin, filtri.diametroTroncoMax),
    annoImpianto: intervallo(filtri.annoImpiantoMin),
  };
  for (const [campo, limiti] of Object.entries(intervalli)) {
    if (Object.keys(limiti).length) e.push({ [campo]: limiti });
  }
  if (filtri.ggSenzaAcquaMin !== undefined) {
    // Un albero senza annaffiature registrate è senz'acqua da un tempo ignoto: va mostrato.
    const limite = new Date(Date.now() - filtri.ggSenzaAcquaMin * GIORNO_MS);
    e.push({ $or: [{ ultimaAnnaffiatura: { $lte: limite } }, { ultimaAnnaffiatura: null }] });
  }
  return e.length ? { $and: e } : {};
}

function sintesi(albero) {
  const [lon, lat] = albero.posizione.coordinates;
  return {
    self: `/api/v1/alberi/${encodeURIComponent(albero.codice)}`,
    codice: albero.codice,
    specie: albero.specieId?.nomeScientifico,
    posizione: { lat, lon },
    stato: albero.stato,
  };
}

/** BR11: conta l'età di impianto; se l'anno manca, il diametro del tronco. */
function giovane({ annoImpianto, misure }) {
  const { anniGiovane, diametroTroncoGiovaneCm } = parametri.stressIdrico;
  if (annoImpianto != null) return new Date().getFullYear() - annoImpianto < anniGiovane;
  return misure?.diametroTronco != null && misure.diametroTronco <= diametroTroncoGiovaneCm;
}

export async function cercaAlberi({ page, limit, ...filtri }, { tecnico }) {
  const condizione = await condizioni(filtri, tecnico);
  const [totale, alberi] = await Promise.all([
    Albero.countDocuments(condizione).collation(COLLAZIONE),
    Albero.find(condizione, 'codice specieId posizione stato')
      .collation(COLLAZIONE)
      .sort({ codice: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('specieId', 'nomeScientifico')
      .lean(),
  ]);
  return {
    totale,
    items: alberi.map(sintesi),
    ...(totale === 0 && { messaggio: 'Nessun albero corrisponde ai criteri' }),
  };
}

export async function schedaAlbero(codice, { tecnico }) {
  const albero = await Albero.findOne({ codice, ...(!tecnico && { stato: 'vivo' }) })
    .populate('specieId')
    .lean();
  if (!albero) throw errore(404, 'NON_TROVATO', 'Albero non trovato');

  const base = sintesi(albero);
  const scheda = {
    ...base,
    nomeComune: albero.specieId?.nomeComune,
    nomeScientifico: albero.specieId?.nomeScientifico,
    descrizioneSpecie: albero.specieId?.descrizione,
    altezza: albero.misure?.altezza,
    diametroTronco: albero.misure?.diametroTronco,
    diametroChioma: albero.misure?.diametroChioma,
    tipologiaArea: albero.tipologiaArea,
    circoscrizione: albero.circoscrizione,
    annoImpianto: albero.annoImpianto ?? null,
    giovane: giovane(albero),
    benefici: null, // stime in T-08
  };
  if (tecnico) {
    scheda.interventi = `${base.self}/interventi`;
    if (albero.stress?.valore != null) {
      const { valore, fattori, rinviabile } = albero.stress;
      scheda.indiceStressIdrico = { albero: codice, indice: valore, fattori, rinviabile };
    }
  }
  return scheda;
}
