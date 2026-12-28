/** Errore previsto, tradotto dal gestore comune nella risposta { codice, messaggio, campi? }. */
export function errore(status, codice, messaggio, campi) {
  return Object.assign(new Error(messaggio), { status, codice, campi });
}
