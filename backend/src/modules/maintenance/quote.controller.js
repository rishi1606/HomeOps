import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, getTodayString } from './maintenance.utils.js';

/**
 * 21. Add a quotation
 * POST /api/households/:householdId/repair-requests/:repairId/quotes
 */
export const createQuote = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { repairId } = req.params;
    const {
      service_provider_id,
      amount,
      currency = 'INR',
      description,
      estimated_completion_days,
      validity_date
    } = req.body;

    // Verify repair request exists in this household
    const [repairs] = await pool.execute(
      'SELECT id, status, currency FROM repair_requests WHERE id = ? AND household_id = ?',
      [repairId, householdId]
    );

    if (repairs.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    const repair = repairs[0];

    if (!service_provider_id) {
      return res.status(400).json({
        success: false,
        message: 'Service provider ID is required'
      });
    }

    // Verify provider belongs to household
    const [providers] = await pool.execute(
      'SELECT id, name FROM service_providers WHERE id = ? AND household_id = ?',
      [service_provider_id, householdId]
    );

    if (providers.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'The selected service provider does not belong to this household'
      });
    }

    if (amount === undefined || amount === null || amount === '') {
      return res.status(400).json({
        success: false,
        message: 'Quotation amount is required'
      });
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Quotation amount must be a positive number'
      });
    }

    let parsedDays = null;
    if (estimated_completion_days !== undefined && estimated_completion_days !== null && estimated_completion_days !== '') {
      const d = parseInt(estimated_completion_days, 10);
      if (isNaN(d) || d < 0) {
        return res.status(400).json({
          success: false,
          message: 'Estimated completion days must be a non-negative integer'
        });
      }
      parsedDays = d;
    }

    const formattedValidityDate = validity_date
      ? formatDateYYYYMMDD(validity_date)
      : null;

    const [result] = await pool.execute(
      `INSERT INTO repair_quotes (
        repair_request_id, service_provider_id, amount, currency,
        description, estimated_completion_days, validity_date, status,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'received', NOW(), NOW())`,
      [
        repairId,
        service_provider_id,
        parsedAmount.toFixed(2),
        currency.trim().toUpperCase() || repair.currency,
        description ? description.trim() : null,
        parsedDays,
        formattedValidityDate
      ]
    );

    // If repair was 'open' or 'assigned', update status to 'quoted'
    if (['open', 'assigned'].includes(repair.status)) {
      await pool.execute(
        'UPDATE repair_requests SET status = "quoted", updated_at = NOW() WHERE id = ?',
        [repairId]
      );
    }

    const [quotes] = await pool.execute(
      `SELECT rq.*, sp.name AS provider_name, sp.business_name AS provider_business, sp.service_type AS provider_service_type
       FROM repair_quotes rq
       JOIN service_providers sp ON rq.service_provider_id = sp.id
       WHERE rq.id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Quotation added successfully',
      data: quotes[0]
    });
  } catch (error) {
    console.error('[Create Repair Quote Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to add repair quotation'
    });
  }
};

/**
 * 22. List quotations for a repair
 * GET /api/households/:householdId/repair-requests/:repairId/quotes
 */
export const listQuotes = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { repairId } = req.params;

    const [repairs] = await pool.execute(
      'SELECT id, currency FROM repair_requests WHERE id = ? AND household_id = ?',
      [repairId, householdId]
    );

    if (repairs.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    const [quotes] = await pool.execute(
      `SELECT 
        rq.*,
        sp.name AS provider_name,
        sp.business_name AS provider_business,
        sp.phone AS provider_phone,
        sp.email AS provider_email,
        sp.service_type AS provider_service_type
      FROM repair_quotes rq
      JOIN service_providers sp ON rq.service_provider_id = sp.id
      WHERE rq.repair_request_id = ?
      ORDER BY FIELD(rq.status, 'selected', 'received', 'rejected', 'expired'), rq.amount ASC`,
      [repairId]
    );

    const today = getTodayString();
    const formattedQuotes = quotes.map((q) => {
      const isExpired = q.validity_date && formatDateYYYYMMDD(q.validity_date) < today;
      return {
        ...q,
        is_expired: Boolean(isExpired)
      };
    });

    return res.status(200).json({
      success: true,
      data: formattedQuotes
    });
  } catch (error) {
    console.error('[List Repair Quotes Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list repair quotations'
    });
  }
};

/**
 * 23. Update quotation
 * PATCH /api/households/:householdId/repair-requests/:repairId/quotes/:quoteId
 */
export const updateQuote = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { repairId, quoteId } = req.params;
    const {
      amount,
      currency,
      description,
      estimated_completion_days,
      validity_date
    } = req.body;

    // Verify repair belongs to household
    const [repairs] = await pool.execute(
      'SELECT id FROM repair_requests WHERE id = ? AND household_id = ?',
      [repairId, householdId]
    );

    if (repairs.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    const [existing] = await pool.execute(
      'SELECT * FROM repair_quotes WHERE id = ? AND repair_request_id = ?',
      [quoteId, repairId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found for this repair request'
      });
    }

    const current = existing[0];
    let newAmount = current.amount;
    let newCurrency = current.currency;
    let newDescription = current.description;
    let newDays = current.estimated_completion_days;
    let newValidityDate = current.validity_date;

    if (amount !== undefined) {
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Amount must be a positive number'
        });
      }
      newAmount = parsedAmount.toFixed(2);
    }

    if (currency !== undefined) {
      newCurrency = currency.trim().toUpperCase();
    }

    if (description !== undefined) {
      newDescription = description ? description.trim() : null;
    }

    if (estimated_completion_days !== undefined) {
      if (estimated_completion_days === null || estimated_completion_days === '') {
        newDays = null;
      } else {
        const d = parseInt(estimated_completion_days, 10);
        if (isNaN(d) || d < 0) {
          return res.status(400).json({
            success: false,
            message: 'Estimated completion days must be a non-negative integer'
          });
        }
        newDays = d;
      }
    }

    if (validity_date !== undefined) {
      newValidityDate = validity_date ? formatDateYYYYMMDD(validity_date) : null;
    }

    await pool.execute(
      `UPDATE repair_quotes
       SET amount = ?,
           currency = ?,
           description = ?,
           estimated_completion_days = ?,
           validity_date = ?,
           updated_at = NOW()
       WHERE id = ? AND repair_request_id = ?`,
      [newAmount, newCurrency, newDescription, newDays, newValidityDate, quoteId, repairId]
    );

    const [updated] = await pool.execute(
      `SELECT rq.*, sp.name AS provider_name
       FROM repair_quotes rq
       JOIN service_providers sp ON rq.service_provider_id = sp.id
       WHERE rq.id = ?`,
      [quoteId]
    );

    return res.status(200).json({
      success: true,
      message: 'Quotation updated successfully',
      data: updated[0]
    });
  } catch (error) {
    console.error('[Update Repair Quote Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update repair quotation'
    });
  }
};

/**
 * 24. Select a quotation
 * POST /api/households/:householdId/repair-requests/:repairId/quotes/:quoteId/select
 * Transactional: selects this quote, rejects alternatives, updates repair to approved
 */
export const selectQuote = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const householdId = req.household.id;
    const { repairId, quoteId } = req.params;

    await connection.beginTransaction();

    // 1. Lock and verify repair request
    const [repairs] = await connection.execute(
      'SELECT * FROM repair_requests WHERE id = ? AND household_id = ? FOR UPDATE',
      [repairId, householdId]
    );

    if (repairs.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    const repair = repairs[0];

    // 2. Lock and verify target quotation
    const [quotes] = await connection.execute(
      'SELECT * FROM repair_quotes WHERE id = ? AND repair_request_id = ? FOR UPDATE',
      [quoteId, repairId]
    );

    if (quotes.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Quotation not found for this repair request'
      });
    }

    const quote = quotes[0];

    // 3. Verify validity date
    const today = getTodayString();
    if (quote.validity_date && formatDateYYYYMMDD(quote.validity_date) < today) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot select an expired quotation. Please request an updated quotation from the provider.'
      });
    }

    // 4. Update all quotes for this repair:
    // Selected quote becomes 'selected'
    await connection.execute(
      'UPDATE repair_quotes SET status = "selected", updated_at = NOW() WHERE id = ?',
      [quoteId]
    );

    // Alternative quotes become 'rejected'
    await connection.execute(
      'UPDATE repair_quotes SET status = "rejected", updated_at = NOW() WHERE repair_request_id = ? AND id != ?',
      [repairId, quoteId]
    );

    // 5. Update repair request status to 'approved' and assign provider and estimated cost
    await connection.execute(
      `UPDATE repair_requests 
       SET service_provider_id = ?,
           estimated_cost = ?,
           currency = ?,
           status = 'approved',
           updated_at = NOW()
       WHERE id = ?`,
      [quote.service_provider_id, quote.amount, quote.currency, repairId]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: 'Quotation selected successfully and repair request approved',
      data: {
        selectedQuoteId: quote.id,
        serviceProviderId: quote.service_provider_id,
        approvedAmount: quote.amount,
        repairStatus: 'approved'
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('[Select Quote Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to select quotation'
    });
  } finally {
    connection.release();
  }
};

/**
 * 25. Delete quotation
 * DELETE /api/households/:householdId/repair-requests/:repairId/quotes/:quoteId
 */
export const deleteQuote = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { repairId, quoteId } = req.params;

    // Verify repair belongs to household
    const [repairs] = await pool.execute(
      'SELECT id FROM repair_requests WHERE id = ? AND household_id = ?',
      [repairId, householdId]
    );

    if (repairs.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    const [existing] = await pool.execute(
      'SELECT id, status FROM repair_quotes WHERE id = ? AND repair_request_id = ?',
      [quoteId, repairId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found for this repair request'
      });
    }

    const quote = existing[0];
    if (quote.status === 'selected') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete an active selected quotation. Please reassign or update repair first.'
      });
    }

    await pool.execute(
      'DELETE FROM repair_quotes WHERE id = ? AND repair_request_id = ?',
      [quoteId, repairId]
    );

    return res.status(200).json({
      success: true,
      message: 'Quotation deleted successfully'
    });
  } catch (error) {
    console.error('[Delete Quote Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete quotation'
    });
  }
};
