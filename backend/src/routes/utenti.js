import express from 'express';
import { autentica, richiediRuolo } from '../middleware/auth.js';
import { cambiaRuolo } from '../services/utenti.js';

const router = express.Router();

router.use(autentica, richiediRuolo('amministratore'));

router.put('/:id/ruolo', async (req, res) => {
  res.json(await cambiaRuolo(req.params.id, req.body.ruolo));
});

export default router;
