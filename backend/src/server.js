import app from './app.js';
import config from './config/index.js';
import { connectDB } from './config/db.js';

await connectDB();
app.listen(config.port, () => {
  console.log(`Canopia API in ascolto sulla porta ${config.port}`);
});
