import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import * as modelli from '../../src/models/index.js';
import { importa } from '../../src/services/censimento.js';

const { Albero, Area, Specie, Importazione } = modelli;
let server;
beforeAll(async () => {
  server = await MongoMemoryServer.create();
  await connectDB(server.getUri());
  await Promise.all([Albero, Area, Specie, Importazione].map((m) => m.init()));
}, 60000);
afterAll(async () => {
  await disconnectDB();
  await server?.stop();
});

const raccolta = (...features) => ({ type: 'FeatureCollection', features });
const confini = raccolta({
  type: 'Feature',
  properties: { nome: 'Test' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [11, 46],
        [11.3, 46],
        [11.3, 46.2],
        [11, 46.2],
        [11, 46],
      ],
    ],
  },
});
function pianta(id, lon = 11.12) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, 46.07] },
    properties: {
      ogc_fid: id,
      stato: 'Pianta viva',
      genere: 'Tilia',
      specie: 'cordata',
      nome_comune: 'Tiglio',
      h_m: 8,
    },
  };
}
test('TEST-F11-04/05/06 importa, ripete e riconcilia senza perdere riferimenti e storico', async () => {
  const iniziale = raccolta(pianta(1), pianta(2), pianta(3, 12));
  await importa(modelli, iniziale, confini);
  expect(await Importazione.exists({ esito: 'parziale', letti: 3, scartati: 1 })).toBeTruthy();
  expect(await Area.exists({ nome: 'Test', fonte: /Comune di Trento/ })).toBeTruthy();
  const albero = await Albero.findOne({ codice: 'TN-OGC-2' }).orFail();
  const ultimaAnnaffiatura = new Date('2026-07-12T10:00:00Z');
  await albero.updateOne({ ultimaAnnaffiatura });
  await importa(modelli, raccolta(pianta(1)), confini, { completo: true });
  expect(await Albero.findById(albero._id).lean()).toMatchObject({
    stato: 'non_piu_nel_censimento',
    ultimaAnnaffiatura,
  });
  await importa(modelli, iniziale, confini);
  expect(await Albero.findById(albero._id).lean()).toMatchObject({
    stato: 'vivo',
    ultimaAnnaffiatura,
  });
  expect(await Albero.countDocuments()).toBe(2);
  expect(await Area.countDocuments()).toBe(1);
  expect(await Specie.countDocuments()).toBe(1);
});
