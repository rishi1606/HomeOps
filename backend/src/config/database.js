import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure environment variables are loaded
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * Direct MySQL Connection Pool configuration using mysql2/promise.
 * 
 * Strict Phase 2 Rules:
 * - Direct mysql2 pool only (No ORM, No Prisma/Sequelize).
 * - Configuration loaded strictly from environment variables.
 * - No tables, schemas, migrations, or SQL files.
 * - Connection-level verification only (acquire connection, ping, release).
 * - Connection errors handled gracefully without crashing the server.
 */

const dbConfig = {
  host: process.env.MYSQL_HOST || 'localhost',
  port: parseInt(process.env.MYSQL_PORT || '3306', 10),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'homeops',
  waitForConnections: true,
  connectionLimit: parseInt(process.env.MYSQL_CONNECTION_LIMIT || '10', 10),
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  ...(process.env.MYSQL_SSL === 'true'
    ? {
        ssl: {
          rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false',
          ...(process.env.MYSQL_SSL_CA
            ? { ca: process.env.MYSQL_SSL_CA.replace(/\\n/g, '\n') }
            : {})
        }
      }
    : {})
};

// Create the reusable connection pool
export const pool = mysql.createPool(dbConfig);

/**
 * Verifies MySQL connectivity using the connection pool.
 * Acquires a connection, pings the server, and ensures connection release.
 * 
 * @returns {Promise<{success: boolean, message: string, host: string, port: number, database: string, error?: string, code?: string}>}
 */
export const testConnection = async () => {
  let connection = null;
  try {
    // Acquire a connection from the pool
    connection = await pool.getConnection();

    // Verify connectivity at the connection level
    await connection.ping();

    const successMessage = `[Database] Successfully connected to MySQL database '${dbConfig.database}' at ${dbConfig.host}:${dbConfig.port}.`;
    console.log(successMessage);

    return {
      success: true,
      message: successMessage,
      host: dbConfig.host,
      port: dbConfig.port,
      database: dbConfig.database
    };
  } catch (error) {
    const errorMessage = `[Database] Failed to connect to MySQL database '${dbConfig.database}' at ${dbConfig.host}:${dbConfig.port} (${error.code || error.message}).`;
    console.error(errorMessage);

    return {
      success: false,
      message: errorMessage,
      code: error.code || 'UNKNOWN_ERROR',
      error: error.message,
      host: dbConfig.host,
      port: dbConfig.port,
      database: dbConfig.database
    };
  } finally {
    // Always release the acquired connection back to the pool
    if (connection) {
      connection.release();
    }
  }
};

/**
 * Gracefully close the connection pool (for server shutdown or testing).
 */
export const closePool = async () => {
  try {
    await pool.end();
  } catch (error) {
    console.error('[Database] Error closing MySQL connection pool:', error.message);
  }
};

// Direct execution support: `node src/config/database.js`
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  console.log('[Database] Testing MySQL connection pool...');
  testConnection()
    .then(async (result) => {
      await closePool();
      process.exit(result.success ? 0 : 1);
    })
    .catch(async (err) => {
      console.error('[Database] Unexpected error during connection test:', err);
      await closePool();
      process.exit(1);
    });
}

export default pool;
