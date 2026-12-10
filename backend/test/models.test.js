import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db.js';
import {
  Albero,
  Specie,
  Intervento,
  Annaffiatura,
  Tratto,
  Meteo,
  Segnalazione,
  Scenario,
  Utente,
  Adozione,
  Notifica,
  SnapshotBenefici,
  Importazione,
  Area,
} from '../src/models/index.js';

const ALL_MODELS = [
  Albero,
  Specie,
  Intervento,
  Annaffiatura,
  Tratto,
  Meteo,
  Segnalazione,
  Scenario,
  Utente,
  Adozione,
  Notifica,
  SnapshotBenefici,
  Importazione,
  Area,
];

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  await Promise.all(ALL_MODELS.map((M) => M.syncIndexes()));
}, 60000);

afterEach(async () => {
  const collections = mongoose.connection.collections;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Schemi Mongoose - Validazioni, Enum e Unicità (T-02)', () => {
  test('crea Specie e rifiuta nomeScientifico duplicato', async () => {
    const specie = await Specie.create({
      nomeScientifico: 'Tilia cordata',
      nomeComune: 'Tiglio selvatico',
      genere: 'Tilia',
      coefficienti: { versione: '1.0', a: 0.12, b: 2.3 },
    });
    expect(specie._id).toBeDefined();

    await expect(
      Specie.create({
        nomeScientifico: 'Tilia cordata',
        nomeComune: 'Tiglio',
        genere: 'Tilia',
      }),
    ).rejects.toThrow(/duplicate key|E11000/i);
  });

  test('crea Albero valido, rifiuta codice duplicato e stato fuori enum', async () => {
    const specie = await Specie.create({
      nomeScientifico: 'Platanus acerifolia',
      nomeComune: 'Platano',
      genere: 'Platanus',
    });

    const albero = await Albero.create({
      codice: 'T-11920',
      specieId: specie._id,
      circoscrizione: 'Centro Storico - Piedicastello',
      posizione: { type: 'Point', coordinates: [11.1211, 46.0748] },
      stato: 'vivo',
    });
    expect(albero.codice).toBe('T-11920');

    await expect(
      Albero.create({
        codice: 'T-11920',
        specieId: specie._id,
        circoscrizione: 'Centro Storico - Piedicastello',
        posizione: { type: 'Point', coordinates: [11.1211, 46.0748] },
      }),
    ).rejects.toThrow(/duplicate key|E11000/i);

    await expect(
      Albero.create({
        codice: 'T-11921',
        specieId: specie._id,
        circoscrizione: 'Oltrefersina',
        posizione: { type: 'Point', coordinates: [11.13, 46.05] },
        stato: 'sconosciuto',
      }),
    ).rejects.toThrow(mongoose.Error.ValidationError);
  });

  test('crea Utente, valida email unica, ruolo e stato enum', async () => {
    const utente = await Utente.create({
      email: 'tecnico@comune.trento.it',
      hashPassword: '$argon2id$v=19$m=65536,t=3,p=4$salt$hash',
      nome: 'Mario',
      cognome: 'Rossi',
      ruolo: 'tecnico',
      stato: 'attivo',
    });
    expect(utente.email).toBe('tecnico@comune.trento.it');

    await expect(
      Utente.create({
        email: 'tecnico@comune.trento.it',
        hashPassword: 'hash',
        nome: 'Luigi',
        cognome: 'Verdi',
      }),
    ).rejects.toThrow(/duplicate key|E11000/i);

    await expect(
      Utente.create({
        email: 'altro@comune.trento.it',
        hashPassword: 'hash',
        nome: 'Anna',
        cognome: 'Bianchi',
        ruolo: 'superadmin',
      }),
    ).rejects.toThrow(mongoose.Error.ValidationError);
  });

  test('valida enum di Intervento, Annaffiatura, Segnalazione, Meteo, Importazione', async () => {
    const oid = new mongoose.Types.ObjectId();

    await expect(
      Intervento.create({
        alberoId: oid,
        tipo: 'tipo_non_valido',
        autoreId: oid,
      }),
    ).rejects.toThrow(mongoose.Error.ValidationError);

    await expect(
      Annaffiatura.create({
        alberoId: oid,
        autoreId: oid,
        origine: 'robot',
      }),
    ).rejects.toThrow(mongoose.Error.ValidationError);

    await expect(
      Segnalazione.create({
        autoreId: oid,
        testo: 'Ramo pericolante',
        posizione: { type: 'Point', coordinates: [11.12, 46.07] },
        stato: 'archiviata',
      }),
    ).rejects.toThrow(mongoose.Error.ValidationError);

    await expect(
      Meteo.create({
        istante: new Date(),
        tipo: 'storico',
        fonte: 'Meteotrentino',
      }),
    ).rejects.toThrow(mongoose.Error.ValidationError);

    await expect(
      Importazione.create({
        fonte: 'fonte_inesistente',
      }),
    ).rejects.toThrow(mongoose.Error.ValidationError);
  });

  test('SnapshotBenefici impone unicità su {area, anno}', async () => {
    await SnapshotBenefici.create({
      area: 'Trento',
      anno: 2026,
      indicatori: { co2TotaleKg: 12000 },
      modelloVersione: 'v1',
    });

    await expect(
      SnapshotBenefici.create({
        area: 'Trento',
        anno: 2026,
        indicatori: { co2TotaleKg: 13000 },
        modelloVersione: 'v1',
      }),
    ).rejects.toThrow(/duplicate key|E11000/i);
  });

  test('crea Tratto, Scenario, Adozione, Notifica e Area validi', async () => {
    const oid = new mongoose.Types.ObjectId();

    const tratto = await Tratto.create({
      geometria: {
        type: 'LineString',
        coordinates: [
          [11.12, 46.07],
          [11.125, 46.072],
        ],
      },
      lunghezza: 450,
      tipo: 'pedonale',
      ombra: { '07': { '14:00': 0.75 } },
    });
    expect(tratto.lunghezza).toBe(450);

    const scenario = await Scenario.create({
      pianificatoreId: oid,
      nome: 'Nuovo viale alberato',
      area: {
        type: 'Polygon',
        coordinates: [
          [
            [11.11, 46.06],
            [11.13, 46.06],
            [11.13, 46.08],
            [11.11, 46.08],
            [11.11, 46.06],
          ],
        ],
      },
    });
    expect(scenario.nome).toBe('Nuovo viale alberato');

    const adozione = await Adozione.create({ utenteId: oid, alberoId: oid });
    expect(adozione.attiva).toBe(true);

    const notifica = await Notifica.create({
      utenteId: oid,
      tipo: 'stress_idrico',
      testo: 'Il tuo albero ha bisogno di acqua',
    });
    expect(notifica.letta).toBe(false);

    const area = await Area.create({
      nome: 'Circoscrizione 12',
      tipo: 'circoscrizione',
      geometria: {
        type: 'Polygon',
        coordinates: [
          [
            [11.1, 46.05],
            [11.15, 46.05],
            [11.15, 46.1],
            [11.1, 46.1],
            [11.1, 46.05],
          ],
        ],
      },
      fonte: 'OpenData Trentino',
      data: new Date('2026-01-01'),
    });
    expect(area.nome).toBe('Circoscrizione 12');
  });

  test('verifica indici 2dsphere presenti su alberi, tratti, segnalazioni e aree', async () => {
    const check2dsphere = async (Model, field) => {
      const indexes = await Model.collection.indexes();
      const hasGeo = indexes.some((idx) => idx.key && idx.key[field] === '2dsphere');
      expect(hasGeo).toBe(true);
    };

    await check2dsphere(Albero, 'posizione');
    await check2dsphere(Tratto, 'geometria');
    await check2dsphere(Segnalazione, 'posizione');
    await check2dsphere(Area, 'geometria');
  });

  test('RNF9: nessuna collezione memorizza origine o destinazione dei percorsi', () => {
    const forbiddenFields = ['partenza', 'arrivo', 'originePercorso', 'destinazione'];
    for (const Model of ALL_MODELS) {
      const paths = Object.keys(Model.schema.paths);
      for (const field of forbiddenFields) {
        expect(paths).not.toContain(field);
      }
    }
  });
});
