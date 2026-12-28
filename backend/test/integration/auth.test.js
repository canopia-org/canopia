import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../../src/app.js';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import { Utente } from '../../src/models/index.js';

const PASSWORD = 'password-di-prova';
const DATI = {
  email: 'anna@example.com',
  password: PASSWORD,
  nome: 'Anna',
  cognome: 'Verdi',
  privacyAccettata: true,
};

let mongo;
let log;
let ip = 0;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDB(mongo.getUri());
  await Utente.syncIndexes();
}, 60000);
beforeEach(() => {
  ip += 1; // un IP per test: il limite di richieste non si accumula
  log = jest.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(async () => {
  log.mockRestore();
  await Utente.deleteMany({});
});
afterAll(async () => {
  await disconnectDB();
  await mongo?.stop();
});

const invia = (metodo, percorso, corpo, token) => {
  const req = request(app)[metodo](`/api/v1${percorso}`).set('X-Forwarded-For', `10.0.0.${ip}`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req.send(corpo);
};
const registra = (dati = {}) => invia('post', '/auth/register', { ...DATI, ...dati });
const accedi = (email = DATI.email, password = PASSWORD) =>
  invia('post', '/auth/login', { email, password });
const tokenEmail = () =>
  log.mock.calls
    .flat()
    .join(' ')
    .match(/token=([\w-]+)/)?.[1];

async function utenteAttivo(ruolo = 'cittadino', email = DATI.email) {
  await registra({ email });
  const utente = await Utente.findOneAndUpdate({ email }, { stato: 'attivo', ruolo });
  const { body } = await accedi(email);
  return { id: utente.id, token: body.token };
}

describe('registrazione e conferma', () => {
  test('TEST-F10-01 crea un profilo in attesa e invia il link di conferma', async () => {
    const res = await registra();
    expect(res.status).toBe(201);
    const utente = await Utente.findOne({ email: DATI.email });
    expect(utente).toMatchObject({ stato: 'in_attesa', ruolo: 'cittadino' });
    expect(utente.hashPassword).toMatch(/^\$argon2id\$/);
    expect(tokenEmail()).toBeDefined();
    expect(utente.tokenConferma).not.toBe(tokenEmail());
    expect(JSON.stringify(res.body)).not.toContain(tokenEmail());
  });

  test('rifiuta dati mancanti e password corta indicando i campi', async () => {
    const res = await registra({ password: 'corta', nome: undefined });
    expect(res.status).toBe(400);
    expect(res.body.codice).toBe('DATI_NON_VALIDI');
    expect(res.body.campi).toEqual(expect.arrayContaining(['password', 'nome']));
    expect(await Utente.countDocuments()).toBe(0);
  });

  test('rifiuta nome e cognome vuoti o di soli spazi', async () => {
    const res = await registra({ nome: '', cognome: '  ' });
    expect(res.status).toBe(400);
    expect(res.body.campi).toEqual(expect.arrayContaining(['nome', 'cognome']));
  });

  test("se l'invio dell'email fallisce il profilo non resta bloccato in attesa", async () => {
    const errori = jest.spyOn(console, 'error').mockImplementation(() => {});
    log.mockImplementationOnce(() => {
      throw new Error('SMTP non raggiungibile');
    });
    expect((await registra()).status).toBe(500);
    errori.mockRestore();
    expect(await Utente.countDocuments()).toBe(0);
    expect((await registra()).status).toBe(201);
  });

  test('non permette di scegliere il proprio ruolo', async () => {
    await registra({ ruolo: 'amministratore' });
    expect(await Utente.countDocuments({ ruolo: 'amministratore' })).toBe(0);
  });

  test('TEST-F10-02 il link valido attiva il profilo e vale una sola volta', async () => {
    await registra();
    const token = tokenEmail();
    expect((await invia('post', '/auth/confirm', { token })).status).toBe(200);
    expect((await Utente.findOne()).stato).toBe('attivo');
    expect((await invia('post', '/auth/confirm', { token })).status).toBe(400);
  });

  test('un link scaduto non attiva il profilo', async () => {
    await registra();
    await Utente.updateOne({}, { scadenzaConferma: new Date(Date.now() - 1000) });
    const res = await invia('post', '/auth/confirm', { token: tokenEmail() });
    expect(res.status).toBe(400);
    expect((await Utente.findOne()).stato).toBe('in_attesa');
  });

  test('TEST-F10-03 rifiuta una email già registrata, anche con maiuscole diverse', async () => {
    await registra();
    const res = await registra({ email: 'Anna@Example.com' });
    expect(res.status).toBe(409);
    expect(await Utente.countDocuments()).toBe(1);
  });

  test('ci si può registrare di nuovo se la conferma precedente è scaduta', async () => {
    await registra();
    await Utente.updateOne({}, { scadenzaConferma: new Date(Date.now() - 1000) });
    expect((await registra({ nome: 'Annalisa' })).status).toBe(201);
    expect((await Utente.find()).map((u) => u.nome)).toEqual(['Annalisa']);
  });
});

describe('accesso', () => {
  test('restituisce un JWT valido 24 ore con il ruolo', async () => {
    const { id } = await utenteAttivo('tecnico');
    const res = await accedi();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ruolo: 'tecnico', self: `/api/v1/utenti/${id}` });
    const dati = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(dati).toMatchObject({ sub: id, ruolo: 'tecnico' });
    expect(dati.exp - dati.iat).toBe(24 * 60 * 60);
    expect(new Date(res.body.scadenza).getTime()).toBe(dati.exp * 1000);
  });

  test('TEST-F10-04 stesso errore per password errata, email ignota e profilo disattivato', async () => {
    await utenteAttivo();
    const errata = await accedi(DATI.email, 'password-sbagliata');
    const ignota = await accedi('nessuno@example.com');
    await Utente.updateOne({}, { stato: 'disattivato' });
    const disattivato = await accedi();
    expect(errata.status).toBe(401);
    expect([ignota.status, disattivato.status]).toEqual([401, 401]);
    expect(ignota.body).toEqual(errata.body);
    expect(disattivato.body).toEqual(errata.body);
  });

  test('un profilo non confermato non accede; lo si dice solo con la password giusta', async () => {
    await registra();
    const res = await accedi();
    expect(res.status).toBe(403);
    expect(res.body.codice).toBe('EMAIL_NON_CONFERMATA');
    expect((await accedi(DATI.email, 'password-sbagliata')).status).toBe(401);
  });

  test('oltre 10 richieste al minuto dallo stesso IP risponde 429', async () => {
    const stati = [];
    for (let i = 0; i < 11; i += 1) {
      stati.push((await invia('post', '/auth/confirm', { token: 'x' })).status);
    }
    expect(stati.slice(0, 10)).toEqual(Array(10).fill(400));
    expect(stati[10]).toBe(429);
  });
});

describe('autorizzazione per ruolo', () => {
  const cambia = (id, ruolo, token) => invia('put', `/utenti/${id}/ruolo`, { ruolo }, token);

  test('TEST-F10-05 un cittadino non può usare una funzione riservata', async () => {
    const { id, token } = await utenteAttivo();
    const res = await cambia(id, 'amministratore', token);
    expect(res.status).toBe(403);
    expect((await Utente.findById(id)).ruolo).toBe('cittadino');
  });

  test('senza token, con token alterato, scaduto o non firmato risponde 401', async () => {
    const { id, token } = await utenteAttivo('amministratore');
    const dati = { sub: id, ruolo: 'amministratore' };
    const scaduto = jwt.sign(dati, process.env.JWT_SECRET, { expiresIn: -1 });
    const nonFirmato = jwt.sign(dati, '', { algorithm: 'none' });
    const altroSegreto = jwt.sign(dati, 'altro');
    for (const t of [undefined, `${token}x`, scaduto, nonFirmato, altroSegreto]) {
      expect((await cambia(id, 'tecnico', t)).status).toBe(401);
    }
  });

  // Schede e percorsi arrivano con T-06 e T-10: qui si controlla che nessun accesso sia richiesto.
  test('TEST-F10-06 scheda e percorso non chiedono di autenticarsi', async () => {
    const punto = { lat: 46.06, lon: 11.12 };
    const scheda = await invia('get', '/alberi/T-1');
    const percorso = await invia('post', '/percorsi', { partenza: punto, arrivo: punto });
    expect([401, 403]).not.toContain(scheda.status);
    expect([401, 403]).not.toContain(percorso.status);
  });

  test("TEST-F10-07 l'unico amministratore attivo non può perdere il ruolo", async () => {
    const { id, token } = await utenteAttivo('amministratore');
    await Utente.create({
      ...DATI,
      email: 'ex@example.com',
      hashPassword: 'x',
      ruolo: 'amministratore',
      stato: 'disattivato',
    });
    const res = await cambia(id, 'cittadino', token);
    expect(res.status).toBe(409);
    expect((await Utente.findById(id)).ruolo).toBe('amministratore');
    expect((await cambia(id, 'amministratore', token)).status).toBe(200);
  });

  test('con due amministratori attivi uno può essere revocato', async () => {
    const primo = await utenteAttivo('amministratore');
    const secondo = await utenteAttivo('amministratore', 'bruno@example.com');
    const res = await cambia(secondo.id, 'tecnico', primo.token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ruolo: 'tecnico', self: `/api/v1/utenti/${secondo.id}` });
    expect(res.body).not.toHaveProperty('hashPassword');
  });

  test('ruolo inesistente 400, utente inesistente 404', async () => {
    const { id, token } = await utenteAttivo('amministratore');
    expect((await cambia(id, 'sindaco', token)).status).toBe(400);
    expect((await cambia('6'.repeat(24), 'tecnico', token)).status).toBe(404);
    expect((await cambia('non-un-id', 'tecnico', token)).status).toBe(404);
  });
});
