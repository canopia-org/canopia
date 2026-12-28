import { setTimeout as attendi } from 'node:timers/promises';
import { leggiMeteo } from '../services/meteo.js';
import parametri from '../config/parametri.json' with { type: 'json' };

export async function aggiorna({ Meteo, Importazione, scarica }) {
  const log = await Importazione.create({ fonte: 'meteo' });
  try {
    const righe = await leggiMeteo(scarica);
    await Meteo.bulkWrite(
      righe.map(({ tipo, stazione, istante, ...misure }) => ({
        updateOne: { filter: { tipo, stazione, istante }, update: { $set: misure }, upsert: true },
      })),
    );
    await log.updateOne({ fine: new Date(), esito: 'completata', letti: righe.length });
  } catch (err) {
    await log.updateOne({ fine: new Date(), esito: 'fallita', errori: [err.message] });
    throw err;
  }
}
export async function statoMeteo(Importazione, ora = new Date()) {
  const ultimo = await Importazione.findOne({ fonte: 'meteo', esito: 'completata' }).sort({
    fine: -1,
  });
  const fine = ultimo?.fine ?? null;
  return { fine, obsoleto: !fine || ora - fine > parametri.meteo.avvisoDatiVecchiOre * 3600000 };
}
export function creaJob(esegui, pausa = attendi) {
  let attivo = false;
  return async () => {
    if (attivo) return;
    attivo = true;
    try {
      for (let i = 0; ; i++) {
        try {
          return await esegui();
        } catch (err) {
          if (i >= parametri.meteo.ritentativi) throw err;
          await pausa(parametri.meteo.attesaMinuti * 60000);
        }
      }
    } finally {
      attivo = false;
    }
  };
}
