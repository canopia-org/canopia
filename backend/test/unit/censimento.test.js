import { jest } from '@jest/globals';
import { importa, prepara } from '../../src/services/censimento.js';

const raccolta = (...features) => ({ type: 'FeatureCollection', features });
const anello = (a, b) => [
  [a, a],
  [b, a],
  [b, b],
  [a, b],
  [a, a],
];
const confini = raccolta({
  type: 'Feature',
  properties: { nome: 'Centro' },
  geometry: { type: 'MultiPolygon', coordinates: [[anello(1, 5), anello(3, 4)], [anello(6, 7)]] },
});
function pianta(id, punto = [2, 2], extra = {}) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: punto },
    properties: {
      ogc_fid: id,
      codice: 'P103108',
      stato: 'Pianta viva',
      genere: 'Tilia',
      specie: 'cordata',
      nome_comune: 'Tiglio',
      ...extra,
    },
  };
}
function database() {
  const modello = () => ({ bulkWrite: jest.fn(), updateMany: jest.fn() });
  return {
    Albero: modello(),
    Area: modello(),
    Specie: {
      ...modello(),
      find: () => ({ lean: async () => [{ _id: 's', nomeScientifico: 'Tilia cordata' }] }),
    },
    Importazione: { create: jest.fn(async () => ({ updateOne: jest.fn() })) },
  };
}
test('TEST-F11-04 scarta punti esterni, buchi e misure impossibili', async () => {
  const db = database();
  const risultato = await importa(
    db,
    raccolta(pianta(1), pianta(2, [8, 8]), pianta(3, [3.5, 3.5]), pianta(4, [2, 2], { h_m: -2 })),
    confini,
  );
  expect(risultato.scartati).toBe(3);
  expect(risultato.esito).toBe('parziale');
  expect(db.Albero.updateMany).not.toHaveBeenCalledWith(
    expect.objectContaining({ codice: { $regex: /^TN-OGC-\d+$/, $nin: expect.any(Array) } }),
    expect.anything(),
  );
  const log = await db.Importazione.create.mock.results[0].value;
  expect(log.updateOne).toHaveBeenCalledWith(expect.objectContaining({ scartati: 3 }));
});
test('TEST-F11-05 conserva fonte e distingue gli alberi con codice comunale uguale', () => {
  const dati = prepara(raccolta(pianta(1), pianta(2, [6.5, 6.5])), confini);
  expect(dati.alberi.map((a) => a.codice)).toEqual(['TN-OGC-1', 'TN-OGC-2']);
  expect(dati.specie).toHaveLength(1);
  expect(dati.fonti.censimento).toContain('Comune di Trento');
  expect(dati.aree[0].fonte).toContain('dati.trentino.it');
});
test('TEST-F11-06 aggiorna soltanto lo stato degli assenti su snapshot completo', async () => {
  const db = database();
  await importa(db, raccolta(pianta(1)), confini, { completo: true });
  expect(db.Albero.updateMany).toHaveBeenCalledWith(
    { codice: { $regex: /^TN-OGC-\d+$/, $nin: ['TN-OGC-1'] }, stato: 'vivo' },
    { $set: { stato: 'non_piu_nel_censimento' } },
  );
});
test('snapshot vuoto o non confermato non marca assenze', async () => {
  const db = database();
  await expect(importa(db, raccolta(), confini, { completo: true })).rejects.toThrow();
  await importa(db, raccolta(pianta(1)), confini);
  expect(db.Albero.updateMany).not.toHaveBeenCalledWith(
    expect.objectContaining({ codice: { $regex: /^TN-OGC-\d+$/, $nin: expect.any(Array) } }),
    expect.anything(),
  );
});
test('TEST-F11-06 preserva anche i codici scartati e ripristina solo gli assenti tornati vivi', async () => {
  const db = database();
  await importa(db, raccolta(pianta(1), pianta(2, [8, 8])), confini, { completo: true });
  expect(db.Albero.updateMany).toHaveBeenCalledWith(
    { codice: { $regex: /^TN-OGC-\d+$/, $nin: ['TN-OGC-1', 'TN-OGC-2'] }, stato: 'vivo' },
    { $set: { stato: 'non_piu_nel_censimento' } },
  );
  expect(db.Albero.updateMany).toHaveBeenCalledWith(
    { codice: { $in: ['TN-OGC-1'] }, stato: 'non_piu_nel_censimento' },
    { $set: { stato: 'vivo' } },
  );
});
test('un errore di scrittura impedisce la riconciliazione e viene registrato', async () => {
  const db = database();
  db.Albero.bulkWrite.mockRejectedValue(new Error('Scrittura fallita'));
  await expect(importa(db, raccolta(pianta(1)), confini, { completo: true })).rejects.toThrow(
    'Scrittura fallita',
  );
  expect(db.Albero.updateMany).not.toHaveBeenCalledWith(
    expect.objectContaining({ codice: { $regex: /^TN-OGC-\d+$/, $nin: expect.any(Array) } }),
    expect.anything(),
  );
  const log = await db.Importazione.create.mock.results[0].value;
  expect(log.updateOne).toHaveBeenCalledWith(expect.objectContaining({ esito: 'fallita' }));
});
