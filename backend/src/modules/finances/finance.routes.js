import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireHouseholdMember, requireHouseholdRole } from '../../middleware/householdAuth.js';
import {
  createBill,
  getBills,
  getBillById,
  updateBill,
  deleteBill,
  recordPayment,
  getBillPayments,
  deletePayment
} from './bill.controller.js';
import {
  createExpense,
  getExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense
} from './expense.controller.js';
import {
  createSubscription,
  getSubscriptions,
  getSubscriptionById,
  updateSubscription,
  deleteSubscription
} from './subscription.controller.js';
import {
  getFinanceSummary,
  getMonthlyTrends,
  getBillCategories,
  getExpenseCategories
} from './summary.controller.js';

// Standalone Category Routers
export const billCategoryRouter = Router();
billCategoryRouter.use(authenticate);
billCategoryRouter.get('/', getBillCategories);

export const expenseCategoryRouter = Router();
expenseCategoryRouter.use(authenticate);
expenseCategoryRouter.get('/', getExpenseCategories);

// Main Household Finance Router
const financeRouter = Router();
financeRouter.use(authenticate);

// ----------------------------------------------------------------------------
// 1. Dashboard & Summaries
// ----------------------------------------------------------------------------
financeRouter.get('/:householdId/finance/summary', requireHouseholdMember, getFinanceSummary);
financeRouter.get('/:householdId/finance/monthly-trends', requireHouseholdMember, getMonthlyTrends);

// ----------------------------------------------------------------------------
// 2. Bills CRUD
// ----------------------------------------------------------------------------
financeRouter.post(
  '/:householdId/bills',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  createBill
);
financeRouter.get('/:householdId/bills', requireHouseholdMember, getBills);
financeRouter.get('/:householdId/bills/:billId', requireHouseholdMember, getBillById);
financeRouter.patch(
  '/:householdId/bills/:billId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateBill
);
financeRouter.delete(
  '/:householdId/bills/:billId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteBill
);

// ----------------------------------------------------------------------------
// 3. Bill Payments
// ----------------------------------------------------------------------------
financeRouter.post(
  '/:householdId/bills/:billId/payments',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  recordPayment
);
financeRouter.get(
  '/:householdId/bills/:billId/payments',
  requireHouseholdMember,
  getBillPayments
);
financeRouter.delete(
  '/:householdId/bills/:billId/payments/:paymentId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deletePayment
);

// ----------------------------------------------------------------------------
// 4. Household Expenses
// ----------------------------------------------------------------------------
financeRouter.post(
  '/:householdId/expenses',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  createExpense
);
financeRouter.get('/:householdId/expenses', requireHouseholdMember, getExpenses);
financeRouter.get('/:householdId/expenses/:expenseId', requireHouseholdMember, getExpenseById);
financeRouter.patch(
  '/:householdId/expenses/:expenseId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateExpense
);
financeRouter.delete(
  '/:householdId/expenses/:expenseId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteExpense
);

// ----------------------------------------------------------------------------
// 5. Subscriptions
// ----------------------------------------------------------------------------
financeRouter.post(
  '/:householdId/subscriptions',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  createSubscription
);
financeRouter.get('/:householdId/subscriptions', requireHouseholdMember, getSubscriptions);
financeRouter.get('/:householdId/subscriptions/:subscriptionId', requireHouseholdMember, getSubscriptionById);
financeRouter.patch(
  '/:householdId/subscriptions/:subscriptionId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  updateSubscription
);
financeRouter.delete(
  '/:householdId/subscriptions/:subscriptionId',
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  deleteSubscription
);

export default financeRouter;
