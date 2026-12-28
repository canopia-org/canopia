import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { errore } from '../services/errori.js';

/** Verifica il JWT e imposta req.utente = { id, ruolo }. */
export function autentica(req, res, next) {
  const token = req.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  try {
    const dati = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    req.utente = { id: dati.sub, ruolo: dati.ruolo };
  } catch {
    throw errore(401, 'NON_AUTENTICATO', 'Token mancante o non valido');
  }
  next();
}

/** Per le rotte pubbliche con dati in più per alcuni ruoli: un token errato resta un errore. */
export function autenticaSePresente(req, res, next) {
  if (req.get('Authorization')) autentica(req, res, next);
  else next();
}

/** Da usare dopo `autentica`: matrice dei permessi del D2 (F10). */
export const richiediRuolo =
  (...ruoli) =>
  (req, res, next) => {
    if (!ruoli.includes(req.utente.ruolo)) {
      throw errore(403, 'RUOLO_NON_AUTORIZZATO', 'Il tuo ruolo non permette questa operazione');
    }
    next();
  };
