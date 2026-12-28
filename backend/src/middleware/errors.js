export function notFound(req, res) {
  res.status(404).json({ codice: 'NON_TROVATO', messaggio: 'Risorsa non trovata' });
}

// Express 5 inoltra qui anche gli errori delle funzioni async, senza try/catch nelle rotte.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  // Errori di express-openapi-validator: `path` è del tipo /body/email
  const campi = err.campi ?? err.errors?.map((e) => e.path.split('/').pop());
  res.status(status).json({
    codice: err.codice || (status < 500 ? 'DATI_NON_VALIDI' : 'ERRORE_INTERNO'),
    messaggio: status >= 500 ? 'Errore interno' : err.message,
    ...(campi && { campi }),
  });
}
