import app from './app.js';
import { testConnection, closePool } from './config/database.js';
import { initDatabaseSchema } from './config/initDb.js';

const PORT = parseInt(process.env.PORT || '5000', 10);

const server = app.listen(PORT, async () => {
  console.log(`[HomeOps Backend] Server listening on http://localhost:${PORT}`);
  console.log(`[HomeOps Backend] Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`[HomeOps Backend] Health check: http://localhost:${PORT}/api/health`);

  // Verify database and initialize schema non-blockingly
  try {
    const dbStatus = await testConnection();
    if (dbStatus.success) {
      await initDatabaseSchema();
    } else {
      console.warn(`[Database Warning] MySQL unreachable. Server running in offline database mode.`);
    }
  } catch (error) {
    console.warn(`[Database Warning] Error during startup database initialization: ${error.message}`);
  }
});

// Graceful shutdown
const shutdown = async (signal) => {
  console.log(`\n[HomeOps Backend] ${signal} received. Closing HTTP server and database pool...`);
  server.close(async () => {
    console.log('[HomeOps Backend] HTTP server closed.');
    await closePool();
    console.log('[HomeOps Backend] Database pool closed.');
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
