import { pool } from '../../config/database.js';

/**
 * 1. Financial Summary for Dashboard
 * GET /api/households/:householdId/finance/summary
 */
export const getFinanceSummary = async (req, res) => {
  try {
    const now = new Date();
    const currentMonth = parseInt(req.query.month || String(now.getMonth() + 1), 10);
    const currentYear = parseInt(req.query.year || String(now.getFullYear()), 10);

    // 1. Monthly Household Expenses (Groceries, Supplies, Repairs, etc.)
    const [expenseRows] = await pool.execute(
      `SELECT 
        COALESCE(SUM(amount), 0) as total_expenses,
        COUNT(*) as expense_count
       FROM household_expenses
       WHERE household_id = ? AND MONTH(expense_date) = ? AND YEAR(expense_date) = ?`,
      [req.household.id, currentMonth, currentYear]
    );

    // 2. Bills Summary for the household
    const [billStats] = await pool.execute(
      `SELECT 
        COUNT(*) as total_bills_count,
        COALESCE(SUM(amount), 0) as total_bills_amount,
        COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) as total_paid_amount,
        COALESCE(SUM(CASE WHEN status != 'paid' AND status != 'cancelled' THEN amount ELSE 0 END), 0) as total_unpaid_amount,
        COUNT(CASE WHEN status != 'paid' AND status != 'cancelled' AND due_date < CURDATE() THEN 1 ELSE NULL END) as overdue_bills_count,
        COALESCE(SUM(CASE WHEN status != 'paid' AND status != 'cancelled' AND due_date < CURDATE() THEN amount ELSE 0 END), 0) as overdue_bills_amount
       FROM bills
       WHERE household_id = ?`,
      [req.household.id]
    );

    // 3. Bill Payments made this month
    const [billPaymentRows] = await pool.execute(
      `SELECT COALESCE(SUM(bp.amount_paid), 0) as total_bill_payments_this_month
       FROM bill_payments bp
       INNER JOIN bills b ON bp.bill_id = b.id
       WHERE b.household_id = ? AND MONTH(bp.payment_date) = ? AND YEAR(bp.payment_date) = ?`,
      [req.household.id, currentMonth, currentYear]
    );

    // 4. Active Subscriptions Monthly Estimated Commitment
    const [subRows] = await pool.execute(
      `SELECT 
        COUNT(*) as active_subscriptions_count,
        COALESCE(SUM(
          CASE 
            WHEN billing_cycle = 'monthly' THEN amount
            WHEN billing_cycle = 'quarterly' THEN amount / 3
            WHEN billing_cycle = 'yearly' THEN amount / 12
            ELSE amount 
          END
        ), 0) as monthly_subscription_cost
       FROM subscriptions
       WHERE household_id = ? AND status = 'active'`,
      [req.household.id]
    );

    // 5. Category-wise expense breakdown for selected month
    const [categoryRows] = await pool.execute(
      `SELECT 
        c.id, c.name,
        COALESCE(SUM(e.amount), 0) as total_amount,
        COUNT(e.id) as expense_count
       FROM expense_categories c
       INNER JOIN household_expenses e ON c.id = e.category_id
       WHERE e.household_id = ? AND MONTH(e.expense_date) = ? AND YEAR(e.expense_date) = ?
       GROUP BY c.id, c.name
       ORDER BY total_amount DESC`,
      [req.household.id, currentMonth, currentYear]
    );

    const totalExpenseAmount = parseFloat(expenseRows[0].total_expenses);
    const categoryBreakdown = categoryRows.map(c => {
      const amount = parseFloat(c.total_amount);
      const percentage = totalExpenseAmount > 0 ? Math.round((amount / totalExpenseAmount) * 100) : 0;
      return {
        id: Number(c.id),
        name: c.name,
        total_amount: amount,
        expense_count: Number(c.expense_count),
        percentage
      };
    });

    // 6. Upcoming due bills (Next 5 bills due)
    const [upcomingBills] = await pool.execute(
      `SELECT 
        b.id, b.title, b.provider_name, b.amount, b.currency, b.due_date, b.status,
        c.name as category_name,
        COALESCE((SELECT SUM(amount_paid) FROM bill_payments WHERE bill_id = b.id), 0) as total_paid
       FROM bills b
       INNER JOIN bill_categories c ON b.category_id = c.id
       WHERE b.household_id = ? AND b.status != 'paid' AND b.status != 'cancelled'
       ORDER BY b.due_date ASC
       LIMIT 5`,
      [req.household.id]
    );

    const formattedUpcoming = upcomingBills.map(b => {
      const amount = parseFloat(b.amount);
      const totalPaid = parseFloat(b.total_paid);
      const outstanding = Math.max(0, amount - totalPaid);
      return {
        ...b,
        id: Number(b.id),
        amount,
        total_paid: totalPaid,
        outstanding_balance: outstanding,
        is_overdue: b.due_date ? new Date(b.due_date) < new Date().setHours(0,0,0,0) : false
      };
    });

    // 7. Recent 5 expenses
    const [recentExpenses] = await pool.execute(
      `SELECT 
        e.id, e.title, e.amount, e.currency, e.expense_date, e.payment_method, e.vendor_name,
        c.name as category_name
       FROM household_expenses e
       INNER JOIN expense_categories c ON e.category_id = c.id
       WHERE e.household_id = ?
       ORDER BY e.expense_date DESC, e.created_at DESC
       LIMIT 5`,
      [req.household.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        period: {
          month: currentMonth,
          year: currentYear
        },
        monthly_expenses: totalExpenseAmount,
        monthly_expenses_count: Number(expenseRows[0].expense_count),
        total_bill_payments_this_month: parseFloat(billPaymentRows[0].total_bill_payments_this_month),
        bills: {
          total_count: Number(billStats[0].total_bills_count),
          total_amount: parseFloat(billStats[0].total_bills_amount),
          paid_amount: parseFloat(billStats[0].total_paid_amount),
          unpaid_amount: parseFloat(billStats[0].total_unpaid_amount),
          overdue_count: Number(billStats[0].overdue_bills_count),
          overdue_amount: parseFloat(billStats[0].overdue_bills_amount)
        },
        subscriptions: {
          active_count: Number(subRows[0].active_subscriptions_count),
          estimated_monthly_cost: Math.round(parseFloat(subRows[0].monthly_subscription_cost) * 100) / 100
        },
        category_breakdown: categoryBreakdown,
        upcoming_bills: formattedUpcoming,
        recent_expenses: recentExpenses.map(e => ({
          ...e,
          id: Number(e.id),
          amount: parseFloat(e.amount)
        }))
      }
    });
  } catch (error) {
    console.error('[GetFinanceSummary Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve financial summary' });
  }
};

/**
 * 2. Monthly Spending Trends (Past N months aggregate)
 * GET /api/households/:householdId/finance/monthly-trends
 */
export const getMonthlyTrends = async (req, res) => {
  try {
    const monthCount = Math.min(24, Math.max(3, parseInt(req.query.months || '6', 10)));
    const months = [];
    const now = new Date();

    for (let i = monthCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        label: d.toLocaleString('en-US', { month: 'short', year: 'numeric' })
      });
    }

    const trends = [];

    for (const m of months) {
      // Sum of expenses in this month
      const [exp] = await pool.execute(
        `SELECT COALESCE(SUM(amount), 0) as total_expenses
         FROM household_expenses
         WHERE household_id = ? AND MONTH(expense_date) = ? AND YEAR(expense_date) = ?`,
        [req.household.id, m.month, m.year]
      );

      // Sum of bill payments made in this month
      const [pay] = await pool.execute(
        `SELECT COALESCE(SUM(bp.amount_paid), 0) as total_bill_payments
         FROM bill_payments bp
         INNER JOIN bills b ON bp.bill_id = b.id
         WHERE b.household_id = ? AND MONTH(bp.payment_date) = ? AND YEAR(bp.payment_date) = ?`,
        [req.household.id, m.month, m.year]
      );

      const totalExpenses = parseFloat(exp[0].total_expenses);
      const totalPayments = parseFloat(pay[0].total_bill_payments);

      trends.push({
        label: m.label,
        year: m.year,
        month: m.month,
        expenses: totalExpenses,
        bill_payments: totalPayments,
        total_spending: Math.round((totalExpenses + totalPayments) * 100) / 100
      });
    }

    return res.status(200).json({
      success: true,
      data: trends
    });
  } catch (error) {
    console.error('[GetMonthlyTrends Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve spending trends' });
  }
};

/**
 * 3. Get bill categories
 * GET /api/bill-categories
 */
export const getBillCategories = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT id, name, description FROM bill_categories ORDER BY name ASC');
    return res.status(200).json({
      success: true,
      data: rows.map(r => ({ ...r, id: Number(r.id) }))
    });
  } catch (error) {
    console.error('[GetBillCategories Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve bill categories' });
  }
};

/**
 * 4. Get expense categories
 * GET /api/expense-categories
 */
export const getExpenseCategories = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT id, name, description FROM expense_categories ORDER BY name ASC');
    return res.status(200).json({
      success: true,
      data: rows.map(r => ({ ...r, id: Number(r.id) }))
    });
  } catch (error) {
    console.error('[GetExpenseCategories Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve expense categories' });
  }
};
