import { pool } from '../../config/database.js';

/**
 * 1. Create a household expense
 * POST /api/households/:householdId/expenses
 */
export const createExpense = async (req, res) => {
  try {
    const {
      title,
      category_id,
      amount,
      currency = 'INR',
      expense_date,
      payment_method,
      vendor_name,
      description
    } = req.body;

    // Validate title
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Expense title is required' });
    }

    // Validate category
    if (!category_id) {
      return res.status(400).json({ success: false, message: 'Category ID is required' });
    }
    const [catRows] = await pool.execute('SELECT id, name FROM expense_categories WHERE id = ?', [category_id]);
    if (catRows.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid expense category ID' });
    }

    // Validate amount
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Expense amount must be a positive number' });
    }

    // Validate date
    if (!expense_date) {
      return res.status(400).json({ success: false, message: 'Expense date is required' });
    }

    const [insertResult] = await pool.execute(
      `INSERT INTO household_expenses (
        household_id, category_id, title, description, amount,
        currency, expense_date, payment_method, vendor_name,
        recorded_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        req.household.id,
        category_id,
        title.trim().substring(0, 200),
        description?.trim() || null,
        parsedAmount.toFixed(2),
        (currency?.trim()?.substring(0, 3) || 'INR').toUpperCase(),
        expense_date,
        payment_method?.trim()?.substring(0, 50) || null,
        vendor_name?.trim()?.substring(0, 200) || null,
        req.user.id
      ]
    );

    const expenseId = insertResult.insertId;

    return res.status(201).json({
      success: true,
      message: 'Expense recorded successfully',
      data: {
        id: Number(expenseId),
        household_id: req.household.id,
        category_id: Number(category_id),
        category_name: catRows[0].name,
        title: title.trim(),
        description: description?.trim() || null,
        amount: parsedAmount,
        currency: (currency || 'INR').toUpperCase(),
        expense_date,
        payment_method: payment_method || null,
        vendor_name: vendor_name || null,
        recorded_by: req.user.id,
        created_at: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('[CreateExpense Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to record expense' });
  }
};

/**
 * 2. List expenses with search, category filters, date ranges, sorting & pagination
 * GET /api/households/:householdId/expenses
 */
export const getExpenses = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '12', 10)));
    const offset = (page - 1) * limit;

    const {
      search,
      category_id,
      date_from,
      date_to,
      sortBy = 'expense_date',
      sortOrder = 'desc'
    } = req.query;

    let whereClause = 'WHERE e.household_id = ?';
    const queryParams = [req.household.id];

    // Search query on title or vendor_name
    if (search && search.trim().length > 0) {
      const term = `%${search.trim()}%`;
      whereClause += ' AND (e.title LIKE ? OR e.vendor_name LIKE ?)';
      queryParams.push(term, term);
    }

    // Category filter
    if (category_id) {
      whereClause += ' AND e.category_id = ?';
      queryParams.push(category_id);
    }

    // Date range filter
    if (date_from) {
      whereClause += ' AND e.expense_date >= ?';
      queryParams.push(date_from);
    }
    if (date_to) {
      whereClause += ' AND e.expense_date <= ?';
      queryParams.push(date_to);
    }

    // Safe sorting whitelist
    const allowedSortFields = {
      expense_date: 'e.expense_date',
      amount: 'e.amount',
      created_at: 'e.created_at',
      title: 'e.title'
    };
    const sortField = allowedSortFields[sortBy] || 'e.expense_date';
    const direction = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    // Count total matching items
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) as total FROM household_expenses e ${whereClause}`,
      queryParams
    );
    const totalItems = Number(countRows[0].total);

    // Fetch items with joined category and recorder name
    const listParams = [...queryParams, limit, offset];
    const [rows] = await pool.query(
      `SELECT 
        e.*, c.name as category_name, u.name as recorded_by_name
       FROM household_expenses e
       INNER JOIN expense_categories c ON e.category_id = c.id
       LEFT JOIN users u ON e.recorded_by = u.id
       ${whereClause}
       ORDER BY ${sortField} ${direction}
       LIMIT ? OFFSET ?`,
      listParams
    );

    const expenses = rows.map(item => ({
      ...item,
      id: Number(item.id),
      household_id: Number(item.household_id),
      category_id: Number(item.category_id),
      amount: parseFloat(item.amount)
    }));

    // Summary statistics for current filter / month
    const [statsRows] = await pool.execute(
      `SELECT 
        COUNT(*) as total_expenses_count,
        COALESCE(SUM(amount), 0) as total_expenses_amount,
        COALESCE(SUM(CASE WHEN MONTH(expense_date) = MONTH(CURDATE()) AND YEAR(expense_date) = YEAR(CURDATE()) THEN amount ELSE 0 END), 0) as this_month_amount
       FROM household_expenses WHERE household_id = ?`,
      [req.household.id]
    );

    return res.status(200).json({
      success: true,
      data: expenses,
      pagination: {
        total: totalItems,
        page,
        limit,
        totalPages: Math.ceil(totalItems / limit) || 1
      },
      summary: {
        total_expenses_count: Number(statsRows[0].total_expenses_count || 0),
        total_expenses_amount: parseFloat(statsRows[0].total_expenses_amount || 0),
        this_month_amount: parseFloat(statsRows[0].this_month_amount || 0)
      }
    });
  } catch (error) {
    console.error('[GetExpenses Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve expenses' });
  }
};

/**
 * 3. Get single expense details
 * GET /api/households/:householdId/expenses/:expenseId
 */
export const getExpenseById = async (req, res) => {
  try {
    const { expenseId } = req.params;

    const [rows] = await pool.execute(
      `SELECT 
        e.*, c.name as category_name, u.name as recorded_by_name
       FROM household_expenses e
       INNER JOIN expense_categories c ON e.category_id = c.id
       LEFT JOIN users u ON e.recorded_by = u.id
       WHERE e.id = ? AND e.household_id = ?`,
      [expenseId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Expense record not found in this household' });
    }

    const expense = rows[0];

    return res.status(200).json({
      success: true,
      data: {
        ...expense,
        id: Number(expense.id),
        household_id: Number(expense.household_id),
        category_id: Number(expense.category_id),
        amount: parseFloat(expense.amount)
      }
    });
  } catch (error) {
    console.error('[GetExpenseById Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve expense record' });
  }
};

/**
 * 4. Update expense record
 * PATCH /api/households/:householdId/expenses/:expenseId
 */
export const updateExpense = async (req, res) => {
  try {
    const { expenseId } = req.params;
    const {
      title,
      category_id,
      amount,
      currency,
      expense_date,
      payment_method,
      vendor_name,
      description
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT * FROM household_expenses WHERE id = ? AND household_id = ?',
      [expenseId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Expense record not found in this household' });
    }

    const current = existing[0];

    // Validate category if updating
    let finalCategoryId = current.category_id;
    if (category_id !== undefined && category_id !== current.category_id) {
      const [cat] = await pool.execute('SELECT id FROM expense_categories WHERE id = ?', [category_id]);
      if (cat.length === 0) {
        return res.status(400).json({ success: false, message: 'Invalid expense category ID' });
      }
      finalCategoryId = category_id;
    }

    // Validate amount if updating
    let finalAmount = parseFloat(current.amount);
    if (amount !== undefined) {
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ success: false, message: 'Amount must be a positive number' });
      }
      finalAmount = parsedAmount;
    }

    const finalTitle = title !== undefined ? title.trim().substring(0, 200) : current.title;
    if (!finalTitle) {
      return res.status(400).json({ success: false, message: 'Expense title cannot be empty' });
    }

    const finalCurrency = currency !== undefined ? (currency ? currency.trim().substring(0, 3).toUpperCase() : 'INR') : current.currency;
    const finalDate = expense_date !== undefined ? expense_date : current.expense_date;
    const finalMethod = payment_method !== undefined ? (payment_method ? payment_method.trim().substring(0, 50) : null) : current.payment_method;
    const finalVendor = vendor_name !== undefined ? (vendor_name ? vendor_name.trim().substring(0, 200) : null) : current.vendor_name;
    const finalDesc = description !== undefined ? (description ? description.trim() : null) : current.description;

    await pool.execute(
      `UPDATE household_expenses SET
        title = ?, category_id = ?, amount = ?, currency = ?,
        expense_date = ?, payment_method = ?, vendor_name = ?,
        description = ?, updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        finalTitle, finalCategoryId, finalAmount.toFixed(2), finalCurrency,
        finalDate, finalMethod, finalVendor, finalDesc,
        expenseId, req.household.id
      ]
    );

    return res.status(200).json({
      success: true,
      message: 'Expense record updated successfully',
      data: {
        id: Number(expenseId),
        household_id: req.household.id,
        category_id: Number(finalCategoryId),
        title: finalTitle,
        amount: finalAmount,
        currency: finalCurrency,
        expense_date: finalDate,
        payment_method: finalMethod,
        vendor_name: finalVendor,
        description: finalDesc
      }
    });
  } catch (error) {
    console.error('[UpdateExpense Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update expense record' });
  }
};

/**
 * 5. Delete expense record
 * DELETE /api/households/:householdId/expenses/:expenseId
 */
export const deleteExpense = async (req, res) => {
  try {
    const { expenseId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id, title FROM household_expenses WHERE id = ? AND household_id = ?',
      [expenseId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Expense record not found in this household' });
    }

    await pool.execute('DELETE FROM household_expenses WHERE id = ? AND household_id = ?', [expenseId, req.household.id]);

    return res.status(200).json({
      success: true,
      message: `Expense '${existing[0].title}' deleted successfully`
    });
  } catch (error) {
    console.error('[DeleteExpense Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete expense record' });
  }
};
