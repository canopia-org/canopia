import express from 'express';
import cors from 'cors';
import config from './config/index.js';
import alberi from './routes/alberi.js';
import auth from './routes/auth.js';
import health from './routes/health.js';
import utenti from './routes/utenti.js';
import validaRichieste from './middleware/openapi.js';
import { notFound, errorHandler } from './middleware/errors.js';

const app = express();

// render.com inoltra le richieste da un solo proxy: serve l'IP reale per il limite di richieste
app.set('trust proxy', 1);

app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '1mb' }));

app.use(validaRichieste);

app.use('/api/v1/health', health);
app.use('/api/v1/auth', auth);
app.use('/api/v1/alberi', alberi);
app.use('/api/v1/utenti', utenti);

app.use(notFound);
app.use(errorHandler);

export default app;
