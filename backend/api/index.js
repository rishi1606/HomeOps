import app from '../src/app.js';
import { testConnection } from '../src/config/database.js';
import { initDatabaseSchema } from '../src/config/initDb.js';

let dbInitPromise = null;

const ensureDatabaseReady = async () => {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      const dbStatus = await testConnection();
      if (dbStatus.success) {
        await initDatabaseSchema();
      } else {
        throw new Error(`MySQL connection failed: ${dbStatus.message}`);
      }
    })().catch((err) => {
      // Allow retry on subsequent invocation if startup failed transiently
      dbInitPromise = null;
      console.error('[Vercel Init Error]:', err.message);
    });
  }
  return dbInitPromise;
};

export default async function handler(req, res) {
  await ensureDatabaseReady();
  return app(req, res);
}
