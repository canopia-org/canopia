import { XMLParser, XMLValidator } from 'fast-xml-parser';

const previsione =
  'https://meteo.report/var/data/forecasts/e0c04e2d-8221-48d3-92b9-56e26e743213.json';
const stazioni = ['T0129', 'T0135']; // Trento Laste e Roncafort
const parser = new XMLParser({ processEntities: false, parseTagValue: false });

// Entrambe le fonti pubblicano orari locali senza offset. Converti anche su host UTC.
const orologio = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  timeZoneName: 'longOffset',
});
function istante(valore) {
  if (typeof valore !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(valore))
    throw new Error('Data meteo non valida');
  const utc = new Date(valore + 'Z');
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0, 19) !== valore)
    throw new Error('Istante non valido');
  const offset = (d) =>
    orologio
      .formatToParts(d)
      .find((p) => p.type === 'timeZoneName')
      .value.slice(3);
  const locale = new Date(valore + offset(utc));
  return new Date(valore + offset(locale));
}
function misura(v, min, max) {
  if (typeof v === 'string' && v.trim()) v = Number(v);
  if (!Number.isFinite(v) || v < min || v > max) throw new Error('Misura meteo non valida');
  return v;
}
function previsioni(testo) {
  const bollettino = JSON.parse(testo);
  const base = istante(bollettino.start);
  const fasce = Object.entries(bollettino[180] ?? {});
  if (!fasce.length) throw new Error('Previsioni mancanti');
  return fasce.map(([id, dati]) => {
    const minuti = Number(id.slice(3));
    if (!/^180\d{5}$/.test(id) || minuti % 180) throw new Error('Fascia non valida');
    return {
      tipo: 'previsione',
      stazione: 'Trento',
      fonte: 'meteo.report — Meteotrentino (CC BY)',
      istante: new Date(+base + minuti * 60000),
      temperatura: misura(dati.temperature, -80, 60),
      pioggia: misura(dati.rain_fall, 0, 1000),
    };
  });
}
function osservazioni(testo, stazione) {
  if (XMLValidator.validate(testo) !== true) throw new Error('XML non valido');
  const dati = parser.parse(testo).datiOggi;
  const righe = new Map();
  function aggiungi(serie, campo, min, max) {
    if (!serie) throw new Error('Serie mancante per ' + stazione);
    for (const voce of [serie].flat()) {
      const riga = righe.get(voce.data) ?? {
        tipo: 'osservazione',
        stazione,
        fonte: 'Meteotrentino (CC BY)',
        istante: istante(voce.data),
      };
      riga[campo] = misura(voce[campo], min, max);
      righe.set(voce.data, riga);
    }
  }
  aggiungi(dati?.temperature?.temperatura_aria, 'temperatura', -80, 60);
  aggiungi(dati?.precipitazioni?.precipitazione, 'pioggia', 0, 1000);
  return [...righe.values()];
}
async function scaricaTesto(url) {
  const risposta = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!risposta.ok) throw new Error('Fonte meteo HTTP ' + risposta.status);
  return risposta.text();
}
export async function leggiMeteo(scarica = scaricaTesto) {
  const [json, ...xml] = await Promise.all(
    [
      previsione,
      ...stazioni.map(
        (c) => 'https://dati.meteotrentino.it/service.asmx/ultimiDatiStazione?codice=' + c,
      ),
    ].map((url) => scarica(url)),
  );
  return [...previsioni(json), ...xml.flatMap((testo, i) => osservazioni(testo, stazioni[i]))];
}
