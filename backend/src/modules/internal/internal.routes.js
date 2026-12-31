import express from 'express';
import { authenticateInternalService } from '../../middleware/serviceAuth.js';
import { getAppliances, getApplianceById } from '../appliances/appliance.controller.js';
import { getDocuments, downloadDocument } from '../documents/document.controller.js';
import { getFinanceSummary } from '../finances/summary.controller.js';
import { getBills } from '../finances/bill.controller.js';
import { getExpenses } from '../finances/expense.controller.js';
import { getSubscriptions } from '../finances/subscription.controller.js';
import { getMaintenanceSummary } from '../maintenance/summary.controller.js';
import { listRepairs } from '../maintenance/repair.controller.js';
import { listProviders } from '../maintenance/provider.controller.js';
import { listSchedules } from '../maintenance/schedule.controller.js';
import { getTaskSummary } from '../tasks/summary.controller.js';
import { listTasks } from '../tasks/task.controller.js';
import { listReminders } from '../tasks/reminder.controller.js';

const router = express.Router();

// Enforce service-to-service authentication (X-Service-Key)
router.use(authenticateInternalService);

// Helper to inject household context for reused controllers
const withHousehold = (handler) => (req, res, next) => {
  req.household = { id: req.params.householdId };
  return handler(req, res, next);
};

// Appliances & Warranties
router.get('/households/:householdId/appliances', withHousehold(getAppliances));
router.get('/households/:householdId/appliances/:applianceId', withHousehold(getApplianceById));

// Documents & PDF Download
router.get('/households/:householdId/documents', withHousehold(getDocuments));
router.get('/households/:householdId/documents/:documentId/download', withHousehold(downloadDocument));

// Finances (Summary, Bills, Expenses, Subscriptions)
router.get('/households/:householdId/finance/summary', withHousehold(getFinanceSummary));
router.get('/households/:householdId/bills', withHousehold(getBills));
router.get('/households/:householdId/expenses', withHousehold(getExpenses));
router.get('/households/:householdId/subscriptions', withHousehold(getSubscriptions));

// Maintenance & Repairs (Summary, Repairs, Schedules, Service Providers)
router.get('/households/:householdId/maintenance/summary', withHousehold(getMaintenanceSummary));
router.get('/households/:householdId/repair-requests', withHousehold(listRepairs));
router.get('/households/:householdId/maintenance-schedules', withHousehold(listSchedules));
router.get('/households/:householdId/service-providers', withHousehold(listProviders));

// Household Tasks & Reminders
router.get('/households/:householdId/tasks/summary', withHousehold(getTaskSummary));
router.get('/households/:householdId/tasks', withHousehold(listTasks));
router.get('/households/:householdId/reminders', withHousehold(listReminders));

export default router;
