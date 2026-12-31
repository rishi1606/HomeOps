import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireHouseholdMember, requireHouseholdRole } from '../../middleware/householdAuth.js';

import {
  createTask,
  listTasks,
  getTaskDetails,
  updateTask,
  deleteTask
} from './task.controller.js';

import {
  createSchedule,
  listSchedules,
  updateSchedule,
  updateScheduleStatus,
  generateNextTask
} from './schedule.controller.js';

import {
  createProvider,
  listProviders,
  getProviderDetails,
  updateProvider,
  deleteProvider
} from './provider.controller.js';

import {
  createRepair,
  listRepairs,
  getRepairDetails,
  updateRepair,
  deleteRepair,
  syncServiceHistory
} from './repair.controller.js';

import {
  createQuote,
  listQuotes,
  updateQuote,
  selectQuote,
  deleteQuote
} from './quote.controller.js';

import { getMaintenanceSummary } from './summary.controller.js';

const router = Router();

// Authentication required for all routes
router.use(authenticate);

// ============================================================================
// F. DASHBOARD & SUMMARY
// ============================================================================
router.get('/:householdId/maintenance/summary', requireHouseholdMember, getMaintenanceSummary);

// ============================================================================
// A. MAINTENANCE TASKS
// ============================================================================
router.post(
  '/:householdId/maintenance-tasks',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  createTask
);
router.get('/:householdId/maintenance-tasks', requireHouseholdMember, listTasks);
router.get('/:householdId/maintenance-tasks/:taskId', requireHouseholdMember, getTaskDetails);
router.patch(
  '/:householdId/maintenance-tasks/:taskId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateTask
);
router.delete(
  '/:householdId/maintenance-tasks/:taskId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteTask
);

// ============================================================================
// B. MAINTENANCE SCHEDULES
// ============================================================================
router.post(
  '/:householdId/maintenance-schedules',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  createSchedule
);
router.get('/:householdId/maintenance-schedules', requireHouseholdMember, listSchedules);
router.patch(
  '/:householdId/maintenance-schedules/:scheduleId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateSchedule
);
router.patch(
  '/:householdId/maintenance-schedules/:scheduleId/status',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateScheduleStatus
);
router.post(
  '/:householdId/maintenance-schedules/:scheduleId/generate',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  generateNextTask
);

// ============================================================================
// C. SERVICE PROVIDERS
// ============================================================================
router.post(
  '/:householdId/service-providers',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  createProvider
);
router.get('/:householdId/service-providers', requireHouseholdMember, listProviders);
router.get('/:householdId/service-providers/:providerId', requireHouseholdMember, getProviderDetails);
router.patch(
  '/:householdId/service-providers/:providerId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateProvider
);
router.delete(
  '/:householdId/service-providers/:providerId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteProvider
);

// ============================================================================
// D. REPAIR REQUESTS
// ============================================================================
// All household members (including ordinary members) can report and view repairs
router.post('/:householdId/repair-requests', requireHouseholdMember, createRepair);
router.get('/:householdId/repair-requests', requireHouseholdMember, listRepairs);
router.get('/:householdId/repair-requests/:repairId', requireHouseholdMember, getRepairDetails);
router.patch(
  '/:householdId/repair-requests/:repairId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateRepair
);
router.delete(
  '/:householdId/repair-requests/:repairId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteRepair
);
router.post(
  '/:householdId/repair-requests/:repairId/add-to-service-history',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  syncServiceHistory
);

// ============================================================================
// E. REPAIR QUOTATIONS
// ============================================================================
router.post(
  '/:householdId/repair-requests/:repairId/quotes',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  createQuote
);
router.get('/:householdId/repair-requests/:repairId/quotes', requireHouseholdMember, listQuotes);
router.patch(
  '/:householdId/repair-requests/:repairId/quotes/:quoteId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateQuote
);
router.post(
  '/:householdId/repair-requests/:repairId/quotes/:quoteId/select',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  selectQuote
);
router.delete(
  '/:householdId/repair-requests/:repairId/quotes/:quoteId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteQuote
);

export default router;
