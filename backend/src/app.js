import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { testConnection } from './config/database.js';
import authRoutes from './modules/auth/auth.routes.js';
import householdRoutes from './modules/households/household.routes.js';
import invitationRoutes from './modules/invitations/invitation.routes.js';
import applianceRoutes, { categoryRouter } from './modules/appliances/appliance.routes.js';
import documentRoutes, { categoryRouter as documentCategoryRouter } from './modules/documents/document.routes.js';
import financeRoutes, { billCategoryRouter, expenseCategoryRouter } from './modules/finances/finance.routes.js';
import maintenanceRoutes from './modules/maintenance/maintenance.routes.js';
import taskRoutes from './modules/tasks/task.routes.js';
import aiRoutes from './modules/ai/ai.routes.js';
import internalRoutes from './modules/internal/internal.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
app.set('trust proxy', 1);

// Middlewares
const allowedOrigins = new Set(
  (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+):5173$/.test(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Household-Id']
}));

app.use(express.json());
app.use(cookieParser(process.env.COOKIE_SECRET || 'dev_cookie_signing_secret_homeops_key_32_characters'));

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'homeops-backend',
    status: 'running',
    phase: 'Phase 10 - Application Review, UI Polish & End-to-End Testing'
  });
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
  const dbStatus = await testConnection();

  res.json({
    status: 'ok',
    service: 'homeops-backend',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: {
      type: 'mysql2-connection-pool',
      connected: dbStatus.success,
      host: dbStatus.host,
      port: dbStatus.port,
      database: dbStatus.database
    }
  });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/households', householdRoutes);
app.use('/api/households', applianceRoutes);
app.use('/api/households', documentRoutes);
app.use('/api/households', financeRoutes);
app.use('/api/households', maintenanceRoutes);
app.use('/api/households', taskRoutes);
app.use('/api/households', aiRoutes);
app.use('/api/internal', internalRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/appliance-categories', categoryRouter);
app.use('/api/document-categories', documentCategoryRouter);
app.use('/api/bill-categories', billCategoryRouter);
app.use('/api/expense-categories', expenseCategoryRouter);

// Centralized error handling
app.use((err, req, res, next) => {
  console.error('[Server Error]:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error'
  });
});

export default app;
