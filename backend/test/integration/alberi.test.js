import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../../src/app.js';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import { Albero, Specie } from '../../src/models/index.js';

const ANONIMO = null;
const GIORNO_MS = 24 * 60 * 60 * 1000;
const tokenDi = (ruolo) => jwt.sign({ ruolo }, process.env.JWT_SECRET, { subject: 'u1' });

let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDB(mongo.getUri());
  const [acero, tiglio] = await Specie.create([
    { nomeScientifico: 'Acer campestre', nomeComune: 'Acero campestre', genere: 'Acer' },
    { nomeScientifico: 'Tilia cordata', nomeComune: 'Tiglio selvatico', genere: 'Tilia' },
  ]);
  const albero = (codice, specie, circoscrizione, lon, altro = {}) => ({
    codice,
    specieId: specie._id,
    circoscrizione,
    posizione: { type: 'Point', coordinates: [lon, 46.07] },
    misure: { altezza: 8, diametroTronco: 30, diametroChioma: 5 },
    ...altro,
  });
  await Albero.create([
    albero('A1', acero, 'Centro storico', 11.12, {
      tipologiaArea: 'Viale',
      annoImpianto: 2010,
      ultimaAnnaffiatura: new Date(Date.now() - 10 * GIORNO_MS),
      stress: { valore: 42, fattori: { ggSenzaPioggia: 4 }, rinviabile: false },
    }),
    albero('A2', acero, 'Gardolo', 11.11, {
      misure: { altezza: 15 },
      ultimaAnnaffiatura: new Date(Date.now() - 2 * GIORNO_MS),
    }),
    albero('A3', tiglio, 'Centro storico', 11.13, { misure: { diametroTronco: 8 } }),
    albero('A4', acero, 'Centro storico', 11.121, { stato: 'abbattuto' }),
    albero('A5', tiglio, 'Gardolo', 11.111, { stato: 'non_piu_nel_censimento' }),
  ]);
}, 60000);
afterAll(async () => {
  await disconnectDB();
  await mongo?.stop();
});

function leggi(percorso, ruolo, query = {}) {
  const req = request(app).get(`/api/v1/alberi${percorso}`).query(query);
  return ruolo ? req.set('Authorization', `Bearer ${tokenDi(ruolo)}`) : req;
}
async function cerca(query, ruolo = 'tecnico') {
  const res = await leggi('', ruolo, query);
  expect(res.status).toBe(200);
  expect(res.body.totale).toBe(res.body.items.length);
  return res.body.items.map((a) => a.codice);
}

describe('scheda albero', () => {
  test('TEST-F02-01 mostra specie, misure, tipologia di area e circoscrizione', async () => {
    const res = await leggi('/A1');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      self: '/api/v1/alberi/A1',
      codice: 'A1',
      specie: 'Acer campestre',
      nomeComune: 'Acero campestre',
      nomeScientifico: 'Acer campestre',
      altezza: 8,
      diametroTronco: 30,
      diametroChioma: 5,
      tipologiaArea: 'Viale',
      circoscrizione: 'Centro storico',
      annoImpianto: 2010,
      giovane: false,
      posizione: { lat: 46.07, lon: 11.12 },
      stato: 'vivo',
    });
  });

  test('BR11 senza anno di impianto è giovane un albero con tronco fino a 10 cm', async () => {
    const res = await leggi('/A3');
    expect(res.body).toMatchObject({ giovane: true, annoImpianto: null });
  });

  test('storico e indice di stress compaiono solo per il tecnico', async () => {
    const tecnico = await leggi('/A1', 'tecnico');
    expect(tecnico.body).toMatchObject({
      interventi: '/api/v1/alberi/A1/interventi',
      indiceStressIdrico: {
        albero: 'A1',
        indice: 42,
        fattori: { ggSenzaPioggia: 4 },
        rinviabile: false,
      },
    });
    for (const ruolo of [ANONIMO, 'cittadino', 'pianificatore']) {
      const { body } = await leggi('/A1', ruolo);
      expect(body).not.toHaveProperty('interventi');
      expect(body).not.toHaveProperty('indiceStressIdrico');
    }
  });

  test('un codice inesistente risponde 404', async () => {
    const res = await leggi('/ZZZ');
    expect(res.status).toBe(404);
    expect(res.body.messaggio).toBe('Albero non trovato');
  });
});

describe('alberi abbattuti', () => {
  test('TEST-F02-04 non compaiono al pubblico, né in mappa né in scheda', async () => {
    for (const ruolo of [ANONIMO, 'cittadino', 'pianificatore']) {
      expect(await cerca({}, ruolo)).toEqual(['A1', 'A2', 'A3']);
      expect((await leggi('/A4', ruolo)).status).toBe(404);
      expect((await leggi('/A5', ruolo)).status).toBe(404);
    }
  });

  test('il tecnico li vede con il loro stato', async () => {
    expect(await cerca({})).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
    expect(await cerca({ stato: 'abbattuto' })).toEqual(['A4']);
    expect((await leggi('/A4', 'tecnico')).body.stato).toBe('abbattuto');
  });
});

describe('mappa e paginazione', () => {
  test('il riquadro limita i risultati', async () => {
    expect(await cerca({ bbox: '11.115,46,11.125,46.1' }, ANONIMO)).toEqual(['A1']);
  });

  test('il riquadro è accettato anche con le virgole non codificate', async () => {
    const res = await request(app).get('/api/v1/alberi?bbox=11.115,46,11.125,46.1');
    expect(res.status).toBe(200);
    expect(res.body.totale).toBe(1);
  });

  test('un riquadro non valido risponde 400', async () => {
    for (const bbox of ['1,2,3', 'a,b,c,d', '11.2,46,11.1,46.1', '11,,12,47', '11,46,12,95']) {
      const res = await leggi('', undefined, { bbox });
      expect(res.status).toBe(400);
      expect(res.body.campi).toEqual(['bbox']);
    }
  });

  test('le pagine coprono tutti gli alberi senza ripetizioni', async () => {
    const pagine = [];
    for (const page of [1, 2, 3]) {
      const { body } = await leggi('', undefined, { page, limit: 2 });
      expect(body.totale).toBe(3);
      pagine.push(body.items.map((a) => a.codice));
    }
    expect(pagine).toEqual([['A1', 'A2'], ['A3'], []]);
  });
});

describe('filtri del tecnico', () => {
  test('TEST-F05-01 i filtri si combinano e il conteggio è mostrato', async () => {
    const query = { genere: 'Acer', circoscrizione: 'Centro storico', stato: 'vivo' };
    expect(await cerca(query)).toEqual(['A1']);
  });

  test('TEST-F05-02 i criteri non impostati non restringono il risultato', async () => {
    expect(await cerca({ circoscrizione: 'Centro storico' })).toEqual(['A1', 'A3', 'A4']);
  });

  test('TEST-F05-03 senza corrispondenze lista vuota e messaggio', async () => {
    for (const query of [{ genere: 'Quercus' }, { altezzaMin: 100 }]) {
      const res = await leggi('', 'tecnico', query);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ totale: 0, items: [] });
      expect(res.body.messaggio).toMatch(/nessun albero/i);
    }
  });

  test.each([
    [{ genere: 'acer', stato: 'vivo' }, ['A1', 'A2']],
    [{ specie: 'tiglio selvatico' }, ['A3', 'A5']],
    [{ specie: 'Tilia cordata' }, ['A3', 'A5']],
    [{ tipologiaArea: 'viale' }, ['A1']],
    [{ altezzaMin: 10 }, ['A2']],
    [{ altezzaMax: 8, stato: 'vivo' }, ['A1']],
    [{ diametroTroncoMax: 10 }, ['A3']],
    [{ diametroTroncoMin: 10, stato: 'vivo' }, ['A1']],
    [{ annoImpiantoMin: 2010 }, ['A1']],
  ])('filtro %j', async (query, attesi) => {
    expect(await cerca(query)).toEqual(attesi);
  });

  test('i giorni senza acqua includono gli alberi mai annaffiati', async () => {
    expect(await cerca({ ggSenzaAcquaMin: 5, stato: 'vivo' })).toEqual(['A1', 'A3']);
  });

  test('i filtri sono riservati al tecnico', async () => {
    expect((await leggi('', undefined, { genere: 'Acer' })).status).toBe(401);
    expect((await leggi('', 'cittadino', { stato: 'abbattuto' })).status).toBe(403);
  });

  test('un token non valido risponde 401 invece di essere ignorato', async () => {
    const res = await request(app).get('/api/v1/alberi').set('Authorization', 'Bearer x');
    expect(res.status).toBe(401);
  });

  test('un parametro sconosciuto o un operatore Mongo risponde 400', async () => {
    expect((await leggi('', 'tecnico', { 'genere[$ne]': 'x' })).status).toBe(400);
  });
});
