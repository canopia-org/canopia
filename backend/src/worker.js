// Processo separato per i job pianificati (D3, C-07). I job vengono aggiunti con T-04.
import { connectDB } from './config/db.js';

await connectDB();
console.log('Canopia worker avviato');
