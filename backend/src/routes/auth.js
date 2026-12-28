import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { accedi, conferma, registra } from '../services/utenti.js';

const router = express.Router();

router.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { codice: 'TROPPE_RICHIESTE', messaggio: 'Troppe richieste, riprova tra un minuto' },
  }),
);

router.post('/register', async (req, res) => {
  await registra(req.body);
  res.status(201).json({ messaggio: "Profilo creato: conferma l'indirizzo email per attivarlo" });
});

router.post('/confirm', async (req, res) => {
  await conferma(req.body.token);
  res.json({ messaggio: 'Profilo attivo' });
});

router.post('/login', async (req, res) => {
  res.json(await accedi(req.body.email, req.body.password));
});

export default router;
