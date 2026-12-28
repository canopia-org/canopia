const fonti = {
  censimento: 'Comune di Trento — https://gis.comune.trento.it/mobile/tn/?verde',
  circoscrizioni:
    'Comune di Trento — https://dati.trentino.it/dataset/circoscrizioni-open-data (CC0)',
};
function elenco(dati) {
  if (dati?.type !== 'FeatureCollection' || !Array.isArray(dati.features) || !dati.features.length)
    throw new Error('GeoJSON vuoto o non valido');
  return dati.features;
}
function punto(p) {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 &&
    Math.abs(p[1]) <= 90
  );
}
function preparaAnello(ring) {
  if (
    !Array.isArray(ring) ||
    ring.length < 4 ||
    !ring.every(punto) ||
    ring[0].some((v, i) => v !== ring.at(-1)[i])
  )
    throw new Error('Anello non valido, usare WGS84');
  const xs = ring.map((p) => p[0]),
    ys = ring.map((p) => p[1]);
  const ovest = Math.min(...xs),
    est = Math.max(...xs),
    sud = Math.min(...ys),
    nord = Math.max(...ys);
  return ([x, y]) => {
    if (x < ovest || x > est || y < sud || y > nord) return false;
    let dentro = false;
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1],
        [c, d] = ring[i];
      if (
        (x - a) * (d - b) === (y - b) * (c - a) &&
        x >= Math.min(a, c) &&
        x <= Math.max(a, c) &&
        y >= Math.min(b, d) &&
        y <= Math.max(b, d)
      )
        return true;
      if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) dentro = !dentro;
    }
    return dentro;
  };
}
function circoscrizione({ properties, geometry }, campo, data) {
  const nome =
    properties?.[campo] ??
    properties?.denominazione ??
    properties?.circoscrizione ??
    properties?.NOME;
  const poligoni =
    geometry?.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry?.type === 'MultiPolygon'
        ? geometry.coordinates
        : null;
  if (typeof nome !== 'string' || !nome.trim() || !poligoni?.length)
    throw new Error('Nome o geometria della circoscrizione non validi');
  const test = poligoni.map((rings) => {
    if (!rings?.length) throw new Error('Poligono vuoto');
    const [esterno, ...buchi] = rings.map(preparaAnello);
    return (p) => esterno(p) && !buchi.some((b) => b(p));
  });
  return {
    area: {
      nome: nome.trim(),
      geometria: geometry,
      tipo: 'circoscrizione',
      fonte: fonti.circoscrizioni,
      data,
    },
    contiene: (p) => test.some((t) => t(p)),
  };
}
function testo(s) {
  return typeof s === 'string' ? s.trim() : '';
}
function misura(v, max) {
  if (v == null || v === 0) return undefined;
  if (!Number.isFinite(v) || v < 0 || v > max) throw new Error('Misura non plausibile');
  return v;
}
export function prepara(
  censimento,
  confini,
  { campo = 'nome', data = new Date(), limiti = { altezza: 120, tronco: 1500, chioma: 100 } } = {},
) {
  const zone = elenco(confini).map((f) => circoscrizione(f, campo, data));
  const alberi = [],
    specie = new Map(),
    errori = [],
    presenti = new Set();
  const records = elenco(censimento);
  let identificativiValidi = true,
    esclusi = 0;
  for (const [i, f] of records.entries()) {
    const p = f?.properties;
    const id = String(p?.ogc_fid ?? '').trim();
    const codice = 'TN-OGC-' + id;
    if (!/^\d+$/.test(id) || presenti.has(codice)) {
      identificativiValidi = false;
      errori.push('Record ' + (i + 1) + ': identificativo assente o duplicato');
      continue;
    }
    presenti.add(codice);
    try {
      if (p.stato !== 'Pianta viva') {
        if (!['Ceppaia', 'Posto libero', 'Pianta non gestita', 'Pianta morta'].includes(p.stato))
          throw new Error('Stato sconosciuto');
        esclusi++;
        continue;
      }
      const xy = f.geometry?.coordinates;
      if (f.geometry?.type !== 'Point' || !punto(xy)) throw new Error('Coordinate non valide');
      const zona = zone.find((z) => z.contiene(xy));
      if (!zona) throw new Error('Fuori Comune');
      const genere = testo(p.genere),
        nomeComune = testo(p.nome_comune);
      if (!genere || !nomeComune) throw new Error('Specie incompleta');
      const nomeScientifico = genere + ' ' + (testo(p.specie) || 'spp');
      const misure = {
        altezza: misura(p.h_m, limiti.altezza),
        diametroTronco: misura(p.diam_tronco, limiti.tronco),
        diametroChioma: misura(p.diam_chioma, limiti.chioma),
      };
      specie.set(nomeScientifico, { genere, nomeComune, nomeScientifico });
      alberi.push({
        codice,
        nomeScientifico,
        misure,
        posizione: { type: 'Point', coordinates: xy },
        circoscrizione: zona.area.nome,
      });
    } catch (err) {
      errori.push(codice + ': ' + err.message);
    }
  }
  return {
    fonti,
    letti: records.length,
    esclusi,
    errori,
    identificativiValidi,
    presenti: [...presenti],
    alberi,
    specie: [...specie.values()],
    aree: zone.map((z) => z.area),
  };
}
function upsert(filter, campi) {
  return { updateOne: { filter, update: { $set: campi }, upsert: true } };
}
export async function importa(
  { Albero, Specie, Area, Importazione },
  censimento,
  confini,
  opzioni = {},
) {
  const log = await Importazione.create({ fonte: 'censimento', inizio: new Date() });
  const esito = { letti: censimento?.features?.length ?? 0, scartati: 0, errori: [] };
  try {
    const dati = prepara(censimento, confini, opzioni);
    esito.scartati = dati.errori.length;
    esito.errori = dati.errori.slice(0, 100);
    if (!dati.alberi.length) throw new Error('Nessuna pianta valida');
    await Area.bulkWrite(dati.aree.map((a) => upsert({ nome: a.nome, tipo: a.tipo }, a)));
    await Specie.bulkWrite(
      dati.specie.map((s) => upsert({ nomeScientifico: s.nomeScientifico }, s)),
    );
    const salvate = await Specie.find({
      nomeScientifico: { $in: dati.specie.map((s) => s.nomeScientifico) },
    }).lean();
    const ids = new Map(salvate.map((s) => [s.nomeScientifico, s._id]));
    if (ids.size !== dati.specie.length) throw new Error('Specie mancanti');
    await Albero.bulkWrite(
      dati.alberi.map(({ nomeScientifico, ...a }) =>
        upsert({ codice: a.codice }, { ...a, specieId: ids.get(nomeScientifico) }),
      ),
    );
    const vivi = dati.alberi.map((a) => a.codice);
    await Albero.updateMany(
      { codice: { $in: vivi }, stato: 'non_piu_nel_censimento' },
      { $set: { stato: 'vivo' } },
    );
    // Anche una riga scartata con ID leggibile dimostra la presenza dell'albero.
    if (opzioni.completo && dati.identificativiValidi) {
      await Albero.updateMany(
        { codice: { $regex: /^TN-OGC-\d+$/, $nin: dati.presenti }, stato: 'vivo' },
        { $set: { stato: 'non_piu_nel_censimento' } },
      );
    }
    esito.esito = esito.scartati ? 'parziale' : 'completata';
    return { ...esito, fonti, importati: vivi.length, esclusi: dati.esclusi };
  } catch (err) {
    esito.esito = 'fallita';
    esito.errori.unshift(err.message);
    throw err;
  } finally {
    await log.updateOne({ ...esito, fine: new Date() });
  }
}
