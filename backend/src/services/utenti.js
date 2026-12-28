import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { Utente } from '../models/index.js';
import email from './email.js';
import { errore } from './errori.js';

const ORE_24_MS = 24 * 60 * 60 * 1000;

// Nel database resta solo l'impronta: chi legge la collezione non può confermare profili altrui.
const impronta = (token) => createHash('sha256').update(token).digest('hex');

// Verificato quando l'email è ignota, così il tempo di risposta non rivela se esiste (AC-F10-04).
const hashFittizio = argon2.hash(randomBytes(16).toString('hex'));

export async function registra({ email: indirizzo, password, nome, cognome }) {
  const token = randomBytes(32).toString('base64url');
  const hashPassword = await argon2.hash(password);
  // Una registrazione mai confermata non deve bloccare per sempre l'indirizzo.
  await Utente.deleteOne({
    email: indirizzo,
    stato: 'in_attesa',
    scadenzaConferma: { $lt: new Date() },
  });
  let utente;
  try {
    utente = await Utente.create({
      email: indirizzo,
      hashPassword,
      nome,
      cognome,
      tokenConferma: impronta(token),
      scadenzaConferma: new Date(Date.now() + ORE_24_MS),
    });
  } catch (err) {
    if (err.code === 11000) throw errore(409, 'EMAIL_GIA_REGISTRATA', 'Email già registrata');
    throw err;
  }
  try {
    await email.inviaConferma(utente.email, token);
  } catch (err) {
    // Senza email il profilo non sarebbe confermabile: si libera l'indirizzo per riprovare.
    await utente.deleteOne();
    throw err;
  }
}

export async function conferma(token) {
  const utente = await Utente.findOneAndUpdate(
    {
      tokenConferma: impronta(token),
      stato: 'in_attesa',
      scadenzaConferma: { $gt: new Date() },
    },
    { stato: 'attivo', tokenConferma: null, scadenzaConferma: null },
  );
  if (!utente) throw errore(400, 'TOKEN_NON_VALIDO', 'Link di conferma non valido o scaduto');
}

export async function accedi(indirizzo, password) {
  const utente = await Utente.findOne({ email: indirizzo });
  const corretta = await argon2.verify(utente?.hashPassword ?? (await hashFittizio), password);
  if (!utente || !corretta || utente.stato === 'disattivato') {
    throw errore(401, 'CREDENZIALI_NON_VALIDE', 'Email o password non corretti');
  }
  if (utente.stato !== 'attivo') {
    throw errore(403, 'EMAIL_NON_CONFERMATA', "Conferma l'indirizzo email prima di accedere");
  }
  const token = jwt.sign({ ruolo: utente.ruolo }, config.jwtSecret, {
    subject: utente.id,
    expiresIn: '24h',
  });
  const scadenza = new Date(jwt.decode(token).exp * 1000);
  return { token, scadenza, ruolo: utente.ruolo, self: `/api/v1/utenti/${utente.id}` };
}

export async function cambiaRuolo(id, ruolo) {
  const utente = Utente.base.isValidObjectId(id) ? await Utente.findById(id) : null;
  if (!utente) throw errore(404, 'NON_TROVATO', 'Utente non trovato');
  if (
    utente.ruolo === 'amministratore' &&
    utente.stato === 'attivo' &&
    ruolo !== 'amministratore'
  ) {
    const altri = await Utente.countDocuments({
      _id: { $ne: utente._id },
      ruolo: 'amministratore',
      stato: 'attivo',
    });
    if (altri === 0) {
      throw errore(409, 'ULTIMO_AMMINISTRATORE', 'Deve restare almeno un amministratore attivo');
    }
  }
  utente.ruolo = ruolo;
  await utente.save();
  return {
    self: `/api/v1/utenti/${utente.id}`,
    email: utente.email,
    nome: utente.nome,
    cognome: utente.cognome,
    ruolo: utente.ruolo,
    stato: utente.stato,
  };
}
