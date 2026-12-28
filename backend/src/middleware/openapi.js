import { fileURLToPath } from 'node:url';
import OpenApiValidator from 'express-openapi-validator';

// Valida le richieste con api/openapi.yaml. Token e ruoli sono compito di middleware/auth.js.
export default OpenApiValidator.middleware({
  apiSpec: fileURLToPath(new URL('../../../api/openapi.yaml', import.meta.url)),
  validateRequests: { allErrors: true },
  validateResponses: false,
  validateSecurity: false,
  ignoreUndocumented: true,
});
