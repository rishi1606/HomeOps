import { pool } from '../../config/database.js';

/**
 * Helper to compute effective bill status dynamically
 * Takes status, due_date, and outstanding_balance into account.
 */
export const deriveBillStatus = (status, dueDateStr, outstanding) => {
  if (status === 'cancelled') return 'cancelled';
  if (outstanding <= 0.001) return 'paid';
  if (dueDateStr) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const dueDate = new Date(dueDateStr);
    dueDate.setHours(0, 0, 0, 0);
    if (dueDate < now) {
      return 'overdue';
    }
  }
  return 'unpaid';
};

/**
 * 1. Create a bill
 * POST /api/households/:householdId/bills
 */
export const createBill = async (req, res) => {
  try {
    const {
      title,
      category_id,
      provider_name,
      bill_number,
      amount,
      currency = 'INR',
      billing_period_start,
      billing_period_end,
      issue_date,
      due_date,
      notes
    } = req.body;

    // Validate title
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Bill title is required' });
    }

    // Validate category
    if (!category_id) {
      return res.status(400).json({ success: false, message: 'Category ID is required' });
    }
    const [catRows] = await pool.execute('SELECT id, name FROM bill_categories WHERE id = ?', [category_id]);
    if (catRows.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid bill category ID' });
    }

    // Validate amount
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Bill amount must be a positive number' });
    }

    // Validate date range if both provided
    if (billing_period_start && billing_period_end) {
      if (new Date(billing_period_end) < new Date(billing_period_start)) {
        return res.status(400).json({ success: false, message: 'Billing period end date cannot be before start date' });
      }
    }

    // Determine initial status based on due date
    const initialStatus = deriveBillStatus('unpaid', due_date, parsedAmount);

    const [insertResult] = await pool.execute(
      `INSERT INTO bills (
        household_id, category_id, title, provider_name, bill_number,
        amount, currency, billing_period_start, billing_period_end,
        issue_date, due_date, status, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        req.household.id,
        category_id,
        title.trim().substring(0, 200),
        provider_name?.trim()?.substring(0, 200) || null,
        bill_number?.trim()?.substring(0, 150) || null,
        parsedAmount.toFixed(2),
        (currency?.trim()?.substring(0, 3) || 'INR').toUpperCase(),
        billing_period_start || null,
        billing_period_end || null,
        issue_date || null,
        due_date || null,
        initialStatus,
        notes?.trim() || null,
        req.user.id
      ]
    );

    const billId = insertResult.insertId;

    return res.status(201).json({
      success: true,
      message: 'Bill created successfully',
      data: {
        id: Number(billId),
        household_id: req.household.id,
        category_id: Number(category_id),
        category_name: catRows[0].name,
        title: title.trim(),
        provider_name: provider_name || null,
        bill_number: bill_number || null,
        amount: parsedAmount,
        currency: (currency || 'INR').toUpperCase(),
        billing_period_start: billing_period_start || null,
        billing_period_end: billing_period_end || null,
        issue_date: issue_date || null,
        due_date: due_date || null,
        status: initialStatus,
        total_paid: 0,
        outstanding_balance: parsedAmount,
        notes: notes || null,
        created_by: req.user.id
      }
    });
  } catch (error) {
    console.error('[CreateBill Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to create bill' });
  }
};

/**
 * 2. List bills with search, category/status filters, due date ranges, sorting & pagination
 * GET /api/households/:householdId/bills
 */
export const getBills = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '12', 10)));
    const offset = (page - 1) * limit;

    const {
      search,
      category_id,
      status,
      due_from,
      due_to,
      sortBy = 'due_date',
      sortOrder = 'asc'
    } = req.query;

    let whereClause = 'WHERE b.household_id = ?';
    const queryParams = [req.household.id];

    // Search query on title, provider_name, or bill_number
    if (search && search.trim().length > 0) {
      const term = `%${search.trim()}%`;
      whereClause += ' AND (b.title LIKE ? OR b.provider_name LIKE ? OR b.bill_number LIKE ?)';
      queryParams.push(term, term, term);
    }

    // Category filter
    if (category_id) {
      whereClause += ' AND b.category_id = ?';
      queryParams.push(category_id);
    }

    // Due date range filter
    if (due_from) {
      whereClause += ' AND b.due_date >= ?';
      queryParams.push(due_from);
    }
    if (due_to) {
      whereClause += ' AND b.due_date <= ?';
      queryParams.push(due_to);
    }

    // Status filter
    // Note: status filter will be applied after or via SQL
    if (status && ['unpaid', 'paid', 'overdue', 'cancelled'].includes(status.toLowerCase())) {
      const s = status.toLowerCase();
      if (s === 'paid') {
        whereClause += " AND b.status = 'paid'";
      } else if (s === 'cancelled') {
        whereClause += " AND b.status = 'cancelled'";
      } else if (s === 'overdue') {
        whereClause += " AND b.status != 'paid' AND b.status != 'cancelled' AND b.due_date < CURDATE()";
      } else if (s === 'unpaid') {
        whereClause += " AND b.status != 'paid' AND b.status != 'cancelled' AND (b.due_date >= CURDATE() OR b.due_date IS NULL)";
      }
    }

    // Safe sorting whitelist
    const allowedSortFields = {
      amount: 'b.amount',
      due_date: 'b.due_date',
      issue_date: 'b.issue_date',
      created_at: 'b.created_at',
      title: 'b.title'
    };
    const sortField = allowedSortFields[sortBy] || 'b.due_date';
    const direction = sortOrder.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    // Count total matching items
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) as total FROM bills b ${whereClause}`,
      queryParams
    );
    const totalItems = Number(countRows[0].total);

    // Fetch items with joined category and payment aggregations
    const listParams = [...queryParams, limit, offset];
    const [rows] = await pool.query(
      `SELECT 
        b.*, c.name as category_name,
        COALESCE((SELECT SUM(amount_paid) FROM bill_payments WHERE bill_id = b.id), 0) as total_paid,
        (SELECT COUNT(*) FROM bill_payments WHERE bill_id = b.id) as payment_count,
        (SELECT MAX(payment_date) FROM bill_payments WHERE bill_id = b.id) as last_payment_date
       FROM bills b
       INNER JOIN bill_categories c ON b.category_id = c.id
       ${whereClause}
       ORDER BY ${sortField} ${direction}
       LIMIT ? OFFSET ?`,
      listParams
    );

    const bills = rows.map(item => {
      const amount = parseFloat(item.amount);
      const totalPaid = parseFloat(item.total_paid);
      const outstanding = Math.max(0, amount - totalPaid);
      const effectiveStatus = deriveBillStatus(item.status, item.due_date, outstanding);

      return {
        ...item,
        id: Number(item.id),
        household_id: Number(item.household_id),
        category_id: Number(item.category_id),
        amount,
        total_paid: totalPaid,
        outstanding_balance: outstanding,
        payment_count: Number(item.payment_count),
        status: effectiveStatus
      };
    });

    // Summary statistics for dashboard cards
    const [statsRows] = await pool.execute(
      `SELECT 
        COUNT(*) as total_bills_count,
        COALESCE(SUM(amount), 0) as total_bills_amount,
        COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) as total_paid_amount,
        COALESCE(SUM(CASE WHEN status != 'paid' AND status != 'cancelled' THEN amount ELSE 0 END), 0) as total_unpaid_amount,
        COUNT(CASE WHEN status != 'paid' AND status != 'cancelled' AND due_date < CURDATE() THEN 1 ELSE NULL END) as overdue_count,
        COALESCE(SUM(CASE WHEN status != 'paid' AND status != 'cancelled' AND due_date < CURDATE() THEN amount ELSE 0 END), 0) as overdue_amount
       FROM bills WHERE household_id = ?`,
      [req.household.id]
    );

    return res.status(200).json({
      success: true,
      data: bills,
      pagination: {
        total: totalItems,
        page,
        limit,
        totalPages: Math.ceil(totalItems / limit) || 1
      },
      summary: {
        total_bills_count: Number(statsRows[0].total_bills_count || 0),
        total_bills_amount: parseFloat(statsRows[0].total_bills_amount || 0),
        total_paid_amount: parseFloat(statsRows[0].total_paid_amount || 0),
        total_unpaid_amount: parseFloat(statsRows[0].total_unpaid_amount || 0),
        overdue_count: Number(statsRows[0].overdue_count || 0),
        overdue_amount: parseFloat(statsRows[0].overdue_amount || 0)
      }
    });
  } catch (error) {
    console.error('[GetBills Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve bills' });
  }
};

/**
 * 3. Get specific bill details with full payment history
 * GET /api/households/:householdId/bills/:billId
 */
export const getBillById = async (req, res) => {
  try {
    const { billId } = req.params;

    const [rows] = await pool.execute(
      `SELECT b.*, c.name as category_name, u.name as created_by_name
       FROM bills b
       INNER JOIN bill_categories c ON b.category_id = c.id
       LEFT JOIN users u ON b.created_by = u.id
       WHERE b.id = ? AND b.household_id = ?`,
      [billId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Bill not found in this household' });
    }

    const bill = rows[0];

    // Fetch payments in chronological order
    const [payments] = await pool.execute(
      `SELECT bp.*, u.name as recorded_by_name
       FROM bill_payments bp
       LEFT JOIN users u ON bp.recorded_by = u.id
       WHERE bp.bill_id = ?
       ORDER BY bp.payment_date DESC, bp.created_at DESC`,
      [billId]
    );

    const formattedPayments = payments.map(p => ({
      ...p,
      id: Number(p.id),
      bill_id: Number(p.bill_id),
      amount_paid: parseFloat(p.amount_paid)
    }));

    const totalPaid = formattedPayments.reduce((sum, p) => sum + p.amount_paid, 0);
    const amount = parseFloat(bill.amount);
    const outstanding = Math.max(0, amount - totalPaid);
    const effectiveStatus = deriveBillStatus(bill.status, bill.due_date, outstanding);

    return res.status(200).json({
      success: true,
      data: {
        ...bill,
        id: Number(bill.id),
        household_id: Number(bill.household_id),
        category_id: Number(bill.category_id),
        amount,
        total_paid: totalPaid,
        outstanding_balance: outstanding,
        status: effectiveStatus,
        payments: formattedPayments
      }
    });
  } catch (error) {
    console.error('[GetBillById Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve bill details' });
  }
};

/**
 * 4. Update bill information
 * PATCH /api/households/:householdId/bills/:billId
 */
export const updateBill = async (req, res) => {
  try {
    const { billId } = req.params;
    const {
      title,
      category_id,
      provider_name,
      bill_number,
      amount,
      currency,
      billing_period_start,
      billing_period_end,
      issue_date,
      due_date,
      status,
      notes
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT id, household_id, category_id, title, provider_name, bill_number, amount, currency, billing_period_start, billing_period_end, issue_date, due_date, status, notes FROM bills WHERE id = ? AND household_id = ?',
      [billId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Bill not found in this household' });
    }

    const current = existing[0];

    // Check existing payments
    const [payRows] = await pool.execute(
      'SELECT COALESCE(SUM(amount_paid), 0) as total_paid FROM bill_payments WHERE bill_id = ?',
      [billId]
    );
    const totalPaid = parseFloat(payRows[0].total_paid);

    // Validate category if updating
    let finalCategoryId = current.category_id;
    if (category_id !== undefined && category_id !== current.category_id) {
      const [cat] = await pool.execute('SELECT id FROM bill_categories WHERE id = ?', [category_id]);
      if (cat.length === 0) {
        return res.status(400).json({ success: false, message: 'Invalid bill category ID' });
      }
      finalCategoryId = category_id;
    }

    // Validate amount if updating: cannot be less than already paid amount
    let finalAmount = parseFloat(current.amount);
    if (amount !== undefined) {
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ success: false, message: 'Amount must be a positive number' });
      }
      if (parsedAmount < totalPaid - 0.001) {
        return res.status(400).json({
          success: false,
          message: `Cannot reduce bill amount to ${parsedAmount} because ${totalPaid} has already been paid`
        });
      }
      finalAmount = parsedAmount;
    }

    const finalTitle = title !== undefined ? title.trim().substring(0, 200) : current.title;
    if (!finalTitle) {
      return res.status(400).json({ success: false, message: 'Bill title cannot be empty' });
    }

    const finalProvider = provider_name !== undefined ? (provider_name ? provider_name.trim().substring(0, 200) : null) : current.provider_name;
    const finalBillNumber = bill_number !== undefined ? (bill_number ? bill_number.trim().substring(0, 150) : null) : current.bill_number;
    const finalCurrency = currency !== undefined ? (currency ? currency.trim().substring(0, 3).toUpperCase() : 'INR') : current.currency;
    const finalStart = billing_period_start !== undefined ? (billing_period_start || null) : current.billing_period_start;
    const finalEnd = billing_period_end !== undefined ? (billing_period_end || null) : current.billing_period_end;
    const finalIssueDate = issue_date !== undefined ? (issue_date || null) : current.issue_date;
    const finalDueDate = due_date !== undefined ? (due_date || null) : current.due_date;
    const finalNotes = notes !== undefined ? (notes ? notes.trim() : null) : current.notes;

    if (finalStart && finalEnd && new Date(finalEnd) < new Date(finalStart)) {
      return res.status(400).json({ success: false, message: 'Billing period end date cannot be before start date' });
    }

    // Determine status
    let finalStatus = current.status;
    const outstanding = Math.max(0, finalAmount - totalPaid);
    if (outstanding <= 0.001) {
      finalStatus = 'paid';
    } else if (status === 'cancelled') {
      finalStatus = 'cancelled';
    } else {
      finalStatus = deriveBillStatus('unpaid', finalDueDate, outstanding);
    }

    await pool.execute(
      `UPDATE bills SET
        title = ?, category_id = ?, provider_name = ?, bill_number = ?,
        amount = ?, currency = ?, billing_period_start = ?, billing_period_end = ?,
        issue_date = ?, due_date = ?, status = ?, notes = ?, updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        finalTitle, finalCategoryId, finalProvider, finalBillNumber,
        finalAmount.toFixed(2), finalCurrency, finalStart, finalEnd,
        finalIssueDate, finalDueDate, finalStatus, finalNotes,
        billId, req.household.id
      ]
    );

    return res.status(200).json({
      success: true,
      message: 'Bill updated successfully',
      data: {
        id: Number(billId),
        household_id: req.household.id,
        category_id: Number(finalCategoryId),
        title: finalTitle,
        provider_name: finalProvider,
        bill_number: finalBillNumber,
        amount: finalAmount,
        currency: finalCurrency,
        total_paid: totalPaid,
        outstanding_balance: outstanding,
        status: finalStatus
      }
    });
  } catch (error) {
    console.error('[UpdateBill Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update bill' });
  }
};

/**
 * 5. Delete bill
 * DELETE /api/households/:householdId/bills/:billId
 */
export const deleteBill = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { billId } = req.params;

    await connection.beginTransaction();

    const [existing] = await connection.execute(
      'SELECT id, title FROM bills WHERE id = ? AND household_id = ? FOR UPDATE',
      [billId, req.household.id]
    );

    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Bill not found in this household' });
    }

    // Cascades to bill_payments via MySQL foreign key constraint or explicit delete
    await connection.execute('DELETE FROM bills WHERE id = ? AND household_id = ?', [billId, req.household.id]);

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Bill '${existing[0].title}' and associated payments deleted successfully`
    });
  } catch (error) {
    await connection.rollback();
    console.error('[DeleteBill Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete bill' });
  } finally {
    connection.release();
  }
};

/**
 * ============================================================================
 * BILL PAYMENTS APIS
 * ============================================================================
 */

/**
 * 6. Record payment against bill (Transactional with row lock FOR UPDATE)
 * POST /api/households/:householdId/bills/:billId/payments
 */
export const recordPayment = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { billId } = req.params;
    const {
      amount_paid,
      payment_date,
      payment_method,
      transaction_reference,
      notes
    } = req.body;

    const parsedPayment = parseFloat(amount_paid);
    if (isNaN(parsedPayment) || parsedPayment <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be a positive number' });
    }

    if (!payment_date) {
      return res.status(400).json({ success: false, message: 'Payment date is required' });
    }

    await connection.beginTransaction();

    // 1. Lock bill row FOR UPDATE to prevent concurrent overpayments
    const [bills] = await connection.execute(
      'SELECT id, household_id, amount, due_date, status FROM bills WHERE id = ? AND household_id = ? FOR UPDATE',
      [billId, req.household.id]
    );

    if (bills.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Bill not found in this household' });
    }

    const bill = bills[0];
    const billAmount = parseFloat(bill.amount);

    // 2. Lock and calculate existing total paid
    const [payments] = await connection.execute(
      'SELECT COALESCE(SUM(amount_paid), 0) as total_paid FROM bill_payments WHERE bill_id = ? FOR UPDATE',
      [billId]
    );
    const existingPaid = parseFloat(payments[0].total_paid);
    const currentOutstanding = Math.max(0, billAmount - existingPaid);

    if (currentOutstanding <= 0.001) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'This bill is already fully paid' });
    }

    // 3. Prevent payment from exceeding outstanding amount
    if (parsedPayment > currentOutstanding + 0.0001) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Payment amount (${parsedPayment.toFixed(2)}) exceeds outstanding balance (${currentOutstanding.toFixed(2)})`
      });
    }

    // 4. Insert payment record
    const [insertResult] = await connection.execute(
      `INSERT INTO bill_payments (
        bill_id, amount_paid, payment_date, payment_method,
        transaction_reference, notes, recorded_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        billId,
        parsedPayment.toFixed(2),
        payment_date,
        payment_method?.trim()?.substring(0, 50) || null,
        transaction_reference?.trim()?.substring(0, 150) || null,
        notes?.trim() || null,
        req.user.id
      ]
    );

    const paymentId = insertResult.insertId;

    // 5. Recalculate bill status
    const newTotalPaid = existingPaid + parsedPayment;
    const newOutstanding = Math.max(0, billAmount - newTotalPaid);
    const newStatus = newOutstanding <= 0.001 ? 'paid' : deriveBillStatus('unpaid', bill.due_date, newOutstanding);

    await connection.execute(
      'UPDATE bills SET status = ?, updated_at = NOW() WHERE id = ?',
      [newStatus, billId]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: {
        id: Number(paymentId),
        bill_id: Number(billId),
        amount_paid: parsedPayment,
        payment_date,
        payment_method: payment_method || null,
        transaction_reference: transaction_reference || null,
        notes: notes || null,
        recorded_by: req.user.id,
        bill_total_paid: newTotalPaid,
        bill_outstanding_balance: newOutstanding,
        bill_status: newStatus
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('[RecordPayment Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to record bill payment' });
  } finally {
    connection.release();
  }
};

/**
 * 7. Get bill payments history
 * GET /api/households/:householdId/bills/:billId/payments
 */
export const getBillPayments = async (req, res) => {
  try {
    const { billId } = req.params;

    // Verify bill belongs to household
    const [bill] = await pool.execute(
      'SELECT id FROM bills WHERE id = ? AND household_id = ?',
      [billId, req.household.id]
    );
    if (bill.length === 0) {
      return res.status(404).json({ success: false, message: 'Bill not found in this household' });
    }

    const [rows] = await pool.execute(
      `SELECT bp.*, u.name as recorded_by_name
       FROM bill_payments bp
       LEFT JOIN users u ON bp.recorded_by = u.id
       WHERE bp.bill_id = ?
       ORDER BY bp.payment_date DESC, bp.created_at DESC`,
      [billId]
    );

    const payments = rows.map(p => ({
      ...p,
      id: Number(p.id),
      bill_id: Number(p.bill_id),
      amount_paid: parseFloat(p.amount_paid)
    }));

    return res.status(200).json({
      success: true,
      data: payments
    });
  } catch (error) {
    console.error('[GetBillPayments Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve payments' });
  }
};

/**
 * 8. Delete / Correct payment record (Transactional)
 * DELETE /api/households/:householdId/bills/:billId/payments/:paymentId
 */
export const deletePayment = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { billId, paymentId } = req.params;

    await connection.beginTransaction();

    // Verify bill belongs to household and lock it
    const [bills] = await connection.execute(
      'SELECT id, amount, due_date, status FROM bills WHERE id = ? AND household_id = ? FOR UPDATE',
      [billId, req.household.id]
    );

    if (bills.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Bill not found in this household' });
    }

    // Verify payment belongs to bill
    const [paymentRows] = await connection.execute(
      'SELECT id, amount_paid FROM bill_payments WHERE id = ? AND bill_id = ? FOR UPDATE',
      [paymentId, billId]
    );

    if (paymentRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Payment record not found' });
    }

    // Delete payment
    await connection.execute('DELETE FROM bill_payments WHERE id = ?', [paymentId]);

    // Recalculate remaining payments
    const [remaining] = await connection.execute(
      'SELECT COALESCE(SUM(amount_paid), 0) as total_paid FROM bill_payments WHERE bill_id = ?',
      [billId]
    );
    const newTotalPaid = parseFloat(remaining[0].total_paid);
    const billAmount = parseFloat(bills[0].amount);
    const newOutstanding = Math.max(0, billAmount - newTotalPaid);
    const newStatus = newOutstanding <= 0.001 ? 'paid' : deriveBillStatus('unpaid', bills[0].due_date, newOutstanding);

    await connection.execute(
      'UPDATE bills SET status = ?, updated_at = NOW() WHERE id = ?',
      [newStatus, billId]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Payment record deleted and bill status recalculated',
      data: {
        bill_id: Number(billId),
        new_total_paid: newTotalPaid,
        new_outstanding_balance: newOutstanding,
        new_status: newStatus
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('[DeletePayment Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete payment record' });
  } finally {
    connection.release();
  }
};
