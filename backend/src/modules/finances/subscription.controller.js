import { pool } from '../../config/database.js';

/**
 * Helper to compute estimated monthly and yearly costs
 */
export const calculateNormalizedCosts = (amount, cycle) => {
  const parsed = parseFloat(amount) || 0;
  switch (cycle?.toLowerCase()) {
    case 'yearly':
      return {
        monthly_cost: Math.round((parsed / 12) * 100) / 100,
        yearly_cost: parsed
      };
    case 'quarterly':
      return {
        monthly_cost: Math.round((parsed / 3) * 100) / 100,
        yearly_cost: parsed * 4
      };
    case 'monthly':
    default:
      return {
        monthly_cost: parsed,
        yearly_cost: parsed * 12
      };
  }
};

/**
 * 1. Create a subscription
 * POST /api/households/:householdId/subscriptions
 */
export const createSubscription = async (req, res) => {
  try {
    const {
      name,
      provider,
      amount,
      currency = 'INR',
      billing_cycle = 'monthly',
      start_date,
      next_billing_date,
      end_date,
      status = 'active',
      notes
    } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Subscription name is required' });
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Subscription amount must be a positive number' });
    }

    if (!start_date) {
      return res.status(400).json({ success: false, message: 'Start date is required' });
    }

    const validCycles = ['monthly', 'quarterly', 'yearly', 'custom'];
    const cleanCycle = validCycles.includes(billing_cycle?.toLowerCase()) ? billing_cycle.toLowerCase() : 'monthly';

    const validStatuses = ['active', 'paused', 'cancelled'];
    const cleanStatus = validStatuses.includes(status?.toLowerCase()) ? status.toLowerCase() : 'active';

    const [insertResult] = await pool.execute(
      `INSERT INTO subscriptions (
        household_id, name, provider, amount, currency,
        billing_cycle, start_date, next_billing_date, end_date,
        status, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        req.household.id,
        name.trim().substring(0, 200),
        provider?.trim()?.substring(0, 200) || null,
        parsedAmount.toFixed(2),
        (currency?.trim()?.substring(0, 3) || 'INR').toUpperCase(),
        cleanCycle,
        start_date,
        next_billing_date || null,
        end_date || null,
        cleanStatus,
        notes?.trim() || null,
        req.user.id
      ]
    );

    const subscriptionId = insertResult.insertId;
    const { monthly_cost, yearly_cost } = calculateNormalizedCosts(parsedAmount, cleanCycle);

    return res.status(201).json({
      success: true,
      message: 'Subscription created successfully',
      data: {
        id: Number(subscriptionId),
        household_id: req.household.id,
        name: name.trim(),
        provider: provider || null,
        amount: parsedAmount,
        currency: (currency || 'INR').toUpperCase(),
        billing_cycle: cleanCycle,
        start_date,
        next_billing_date: next_billing_date || null,
        end_date: end_date || null,
        status: cleanStatus,
        notes: notes || null,
        estimated_monthly_cost: monthly_cost,
        estimated_yearly_cost: yearly_cost,
        created_by: req.user.id
      }
    });
  } catch (error) {
    console.error('[CreateSubscription Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to create subscription' });
  }
};

/**
 * 2. List subscriptions with status filter
 * GET /api/households/:householdId/subscriptions
 */
export const getSubscriptions = async (req, res) => {
  try {
    const { status, search } = req.query;

    let whereClause = 'WHERE s.household_id = ?';
    const queryParams = [req.household.id];

    if (status && ['active', 'paused', 'cancelled'].includes(status.toLowerCase())) {
      whereClause += ' AND s.status = ?';
      queryParams.push(status.toLowerCase());
    }

    if (search && search.trim().length > 0) {
      const term = `%${search.trim()}%`;
      whereClause += ' AND (s.name LIKE ? OR s.provider LIKE ?)';
      queryParams.push(term, term);
    }

    const [rows] = await pool.execute(
      `SELECT s.*, u.name as created_by_name
       FROM subscriptions s
       LEFT JOIN users u ON s.created_by = u.id
       ${whereClause}
       ORDER BY (CASE WHEN s.status = 'active' THEN 0 WHEN s.status = 'paused' THEN 1 ELSE 2 END), s.next_billing_date ASC, s.created_at DESC`,
      queryParams
    );

    let totalMonthlyActive = 0;
    let totalYearlyActive = 0;

    const subscriptions = rows.map(s => {
      const amount = parseFloat(s.amount);
      const { monthly_cost, yearly_cost } = calculateNormalizedCosts(amount, s.billing_cycle);

      if (s.status === 'active') {
        totalMonthlyActive += monthly_cost;
        totalYearlyActive += yearly_cost;
      }

      return {
        ...s,
        id: Number(s.id),
        household_id: Number(s.household_id),
        amount,
        estimated_monthly_cost: monthly_cost,
        estimated_yearly_cost: yearly_cost
      };
    });

    return res.status(200).json({
      success: true,
      data: subscriptions,
      summary: {
        total_subscriptions: subscriptions.length,
        active_count: subscriptions.filter(s => s.status === 'active').length,
        paused_count: subscriptions.filter(s => s.status === 'paused').length,
        total_monthly_commitment: Math.round(totalMonthlyActive * 100) / 100,
        total_yearly_commitment: Math.round(totalYearlyActive * 100) / 100
      }
    });
  } catch (error) {
    console.error('[GetSubscriptions Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve subscriptions' });
  }
};

/**
 * 3. Get subscription details
 * GET /api/households/:householdId/subscriptions/:subscriptionId
 */
export const getSubscriptionById = async (req, res) => {
  try {
    const { subscriptionId } = req.params;

    const [rows] = await pool.execute(
      `SELECT s.*, u.name as created_by_name
       FROM subscriptions s
       LEFT JOIN users u ON s.created_by = u.id
       WHERE s.id = ? AND s.household_id = ?`,
      [subscriptionId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Subscription not found in this household' });
    }

    const s = rows[0];
    const amount = parseFloat(s.amount);
    const { monthly_cost, yearly_cost } = calculateNormalizedCosts(amount, s.billing_cycle);

    return res.status(200).json({
      success: true,
      data: {
        ...s,
        id: Number(s.id),
        household_id: Number(s.household_id),
        amount,
        estimated_monthly_cost: monthly_cost,
        estimated_yearly_cost: yearly_cost
      }
    });
  } catch (error) {
    console.error('[GetSubscriptionById Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve subscription details' });
  }
};

/**
 * 4. Update subscription
 * PATCH /api/households/:householdId/subscriptions/:subscriptionId
 */
export const updateSubscription = async (req, res) => {
  try {
    const { subscriptionId } = req.params;
    const {
      name,
      provider,
      amount,
      currency,
      billing_cycle,
      start_date,
      next_billing_date,
      end_date,
      status,
      notes
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT * FROM subscriptions WHERE id = ? AND household_id = ?',
      [subscriptionId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Subscription not found in this household' });
    }

    const current = existing[0];

    const finalName = name !== undefined ? name.trim().substring(0, 200) : current.name;
    if (!finalName) {
      return res.status(400).json({ success: false, message: 'Subscription name cannot be empty' });
    }

    let finalAmount = parseFloat(current.amount);
    if (amount !== undefined) {
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ success: false, message: 'Amount must be a positive number' });
      }
      finalAmount = parsedAmount;
    }

    const finalProvider = provider !== undefined ? (provider ? provider.trim().substring(0, 200) : null) : current.provider;
    const finalCurrency = currency !== undefined ? (currency ? currency.trim().substring(0, 3).toUpperCase() : 'INR') : current.currency;

    const validCycles = ['monthly', 'quarterly', 'yearly', 'custom'];
    const finalCycle = billing_cycle !== undefined
      ? (validCycles.includes(billing_cycle.toLowerCase()) ? billing_cycle.toLowerCase() : current.billing_cycle)
      : current.billing_cycle;

    const validStatuses = ['active', 'paused', 'cancelled'];
    const finalStatus = status !== undefined
      ? (validStatuses.includes(status.toLowerCase()) ? status.toLowerCase() : current.status)
      : current.status;

    const finalStart = start_date !== undefined ? start_date : current.start_date;
    const finalNext = next_billing_date !== undefined ? (next_billing_date || null) : current.next_billing_date;
    const finalEnd = end_date !== undefined ? (end_date || null) : current.end_date;
    const finalNotes = notes !== undefined ? (notes ? notes.trim() : null) : current.notes;

    await pool.execute(
      `UPDATE subscriptions SET
        name = ?, provider = ?, amount = ?, currency = ?,
        billing_cycle = ?, start_date = ?, next_billing_date = ?,
        end_date = ?, status = ?, notes = ?, updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        finalName, finalProvider, finalAmount.toFixed(2), finalCurrency,
        finalCycle, finalStart, finalNext, finalEnd,
        finalStatus, finalNotes, subscriptionId, req.household.id
      ]
    );

    const { monthly_cost, yearly_cost } = calculateNormalizedCosts(finalAmount, finalCycle);

    return res.status(200).json({
      success: true,
      message: 'Subscription updated successfully',
      data: {
        id: Number(subscriptionId),
        household_id: req.household.id,
        name: finalName,
        provider: finalProvider,
        amount: finalAmount,
        currency: finalCurrency,
        billing_cycle: finalCycle,
        start_date: finalStart,
        next_billing_date: finalNext,
        end_date: finalEnd,
        status: finalStatus,
        notes: finalNotes,
        estimated_monthly_cost: monthly_cost,
        estimated_yearly_cost: yearly_cost
      }
    });
  } catch (error) {
    console.error('[UpdateSubscription Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update subscription' });
  }
};

/**
 * 5. Delete subscription
 * DELETE /api/households/:householdId/subscriptions/:subscriptionId
 */
export const deleteSubscription = async (req, res) => {
  try {
    const { subscriptionId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id, name FROM subscriptions WHERE id = ? AND household_id = ?',
      [subscriptionId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Subscription not found in this household' });
    }

    await pool.execute('DELETE FROM subscriptions WHERE id = ? AND household_id = ?', [subscriptionId, req.household.id]);

    return res.status(200).json({
      success: true,
      message: `Subscription '${existing[0].name}' deleted successfully`
    });
  } catch (error) {
    console.error('[DeleteSubscription Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete subscription' });
  }
};
