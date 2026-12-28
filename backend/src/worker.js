import cron from 'node-cron';
import { connectDB, disconnectDB } from './config/db.js';
import parametri from './config/parametri.json' with { type: 'json' };
import { Meteo, Importazione } from './models/index.js';
import { aggiorna, creaJob, statoMeteo } from './jobs/meteo.js';

await connectDB();
if (process.argv.includes('--stato')) {
  try {
    console.log(await statoMeteo(Importazione));
  } finally {
    await disconnectDB();
  }
} else {
  const job = creaJob(() => aggiorna({ Meteo, Importazione }));
  const avvia = () =>
    job().catch((err) => console.error('Aggiornamento meteo fallito', err.message));
  cron.schedule('0 */' + parametri.meteo.intervalloAggiornamentoOre + ' * * *', avvia, {
    timezone: 'UTC',
  });
  await avvia();
}
