import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { prepara, importa } from '../services/censimento.js';

const { values } = parseArgs({
  options: {
    alberi: { type: 'string' },
    confini: { type: 'string' },
    campo: { type: 'string' },
    salva: { type: 'boolean' },
    completo: { type: 'boolean' },
  },
});
async function leggi(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}
const alberi = await leggi(
  values.alberi ?? new URL('../../../data/alberi_trento.geojson', import.meta.url),
);
const confini = await leggi(
  values.confini ?? new URL('../../../data/circoscrizioni.geojson', import.meta.url),
);
if (!values.salva) {
  const dati = prepara(alberi, confini, values);
  console.log({
    fonti: dati.fonti,
    letti: dati.letti,
    validi: dati.alberi.length,
    esclusi: dati.esclusi,
    scartati: dati.errori.length,
    esempi: dati.errori.slice(0, 5),
    specie: dati.specie.length,
    circoscrizioni: dati.aree.length,
  });
} else {
  const { connectDB, disconnectDB } = await import('../config/db.js');
  const modelli = await import('../models/index.js');
  await connectDB();
  try {
    console.log(await importa(modelli, alberi, confini, values));
  } finally {
    await disconnectDB();
  }
}
