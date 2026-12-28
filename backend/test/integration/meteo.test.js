import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import { Meteo, Importazione } from '../../src/models/index.js';
import { aggiorna, statoMeteo } from '../../src/jobs/meteo.js';

let mongo;
beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDB(mongo.getUri());
}, 60000);
afterAll(async () => {
  await disconnectDB();
  await mongo?.stop();
});

test('TEST-F11-01 e TEST-F11-03 aggiornamenti ripetuti e indisponibilità della fonte', async () => {
  const data = '2026-07-12T02:00:00';
  const scarica = async (url) =>
    url.endsWith('.json')
      ? JSON.stringify({ start: data, 180: { 18000000: { temperature: 22, rain_fall: 0 } } })
      : `<datiOggi><temperature><temperatura_aria><data>${data}</data><temperatura>21</temperatura></temperatura_aria></temperature><precipitazioni><precipitazione><data>${data}</data><pioggia>0</pioggia></precipitazione></precipitazioni></datiOggi>`;
  await aggiorna({ Meteo, Importazione, scarica });
  await aggiorna({ Meteo, Importazione, scarica });
  const stato = await statoMeteo(Importazione);
  expect(stato.fine).toBeInstanceOf(Date);
  expect(await Meteo.countDocuments()).toBe(3);
  expect(await Meteo.findOne({ tipo: 'previsione' }).lean()).toMatchObject({
    istante: new Date('2026-07-12T00:00:00Z'),
    temperatura: 22,
    fonte: expect.stringContaining('meteo.report'),
  });
  await expect(
    aggiorna({
      Meteo,
      Importazione,
      scarica: async () => {
        throw new Error('offline');
      },
    }),
  ).rejects.toThrow('offline');
  expect(await statoMeteo(Importazione)).toEqual(stato);
  expect(await Meteo.countDocuments()).toBe(3);
  expect(await Importazione.countDocuments({ fonte: 'meteo', esito: 'fallita' })).toBe(1);
});
