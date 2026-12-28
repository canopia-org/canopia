/** Errore previsto, tradotto dal gestore comune nella risposta { codice, messaggio }. */
export function errore(status, codice, messaggio) {
  return Object.assign(new Error(messaggio), { status, codice });
}
