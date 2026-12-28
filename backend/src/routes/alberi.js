import express from 'express';
import { autentica, autenticaSePresente, richiediRuolo } from '../middleware/auth.js';
import { cercaAlberi, schedaAlbero } from '../services/alberi.js';

const router = express.Router();
const PARAMETRI_PUBBLICI = ['bbox', 'page', 'limit'];
const soloTecnico = [autentica, richiediRuolo('tecnico')];

router.use(autenticaSePresente);

const contesto = (req) => ({ tecnico: req.utente?.ruolo === 'tecnico' });

// Con un filtro avanzato (F05) la ricerca diventa una funzione del tecnico.
function conFiltriAvanzati(req, res, next) {
  const avanzati = Object.keys(req.query).some((p) => !PARAMETRI_PUBBLICI.includes(p));
  next(avanzati ? undefined : 'route');
}

const cerca = async (req, res) => res.json(await cercaAlberi(req.query, contesto(req)));

router.get('/', conFiltriAvanzati, soloTecnico, cerca);
router.get('/', cerca);

router.get('/:codice', async (req, res) => {
  res.json(await schedaAlbero(req.params.codice, contesto(req)));
});

export default router;
