import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, getTodayString } from './maintenance.utils.js';

/**
 * 16. Create a repair request
 * POST /api/households/:householdId/repair-requests
 */
export const createRepair = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      title,
      description,
      issue_type,
      priority,
      reported_date,
      scheduled_date,
      estimated_cost,
      currency = 'INR',
      appliance_id,
      service_provider_id
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Repair title is required'
      });
    }

    const formattedReportedDate = reported_date
      ? formatDateYYYYMMDD(reported_date)
      : getTodayString();

    const formattedScheduledDate = scheduled_date
      ? formatDateYYYYMMDD(scheduled_date)
      : null;

    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const repairPriority = priority && validPriorities.includes(priority.toLowerCase())
      ? priority.toLowerCase()
      : 'medium';

    let verifiedApplianceId = null;
    if (appliance_id) {
      const [appliances] = await pool.execute(
        'SELECT id, name FROM appliances WHERE id = ? AND household_id = ?',
        [appliance_id, householdId]
      );
      if (appliances.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'The selected appliance does not belong to this household'
        });
      }
      verifiedApplianceId = appliances[0].id;
    }

    let verifiedProviderId = null;
    if (service_provider_id) {
      const [providers] = await pool.execute(
        'SELECT id FROM service_providers WHERE id = ? AND household_id = ?',
        [service_provider_id, householdId]
      );
      if (providers.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'The selected service provider does not belong to this household'
        });
      }
      verifiedProviderId = providers[0].id;
    }

    let parsedEstimatedCost = null;
    if (estimated_cost !== undefined && estimated_cost !== null && estimated_cost !== '') {
      const val = parseFloat(estimated_cost);
      if (isNaN(val) || val < 0) {
        return res.status(400).json({
          success: false,
          message: 'Estimated cost must be a non-negative number'
        });
      }
      parsedEstimatedCost = val.toFixed(2);
    }

    // Default status: 'assigned' if provider is pre-assigned, else 'open'
    const initialStatus = verifiedProviderId ? 'assigned' : 'open';

    const [result] = await pool.execute(
      `INSERT INTO repair_requests (
        household_id, appliance_id, service_provider_id, title, description,
        issue_type, priority, status, reported_date, scheduled_date,
        estimated_cost, currency, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        householdId,
        verifiedApplianceId,
        verifiedProviderId,
        title.trim(),
        description ? description.trim() : null,
        issue_type ? issue_type.trim() : null,
        repairPriority,
        initialStatus,
        formattedReportedDate,
        formattedScheduledDate,
        parsedEstimatedCost,
        currency.trim().toUpperCase(),
        req.user.id
      ]
    );

    const [repairs] = await pool.execute(
      `SELECT 
        rr.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        sp.name AS service_provider_name,
        sp.business_name AS service_provider_business,
        u.name AS created_by_name
      FROM repair_requests rr
      LEFT JOIN appliances a ON rr.appliance_id = a.id
      LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
      LEFT JOIN users u ON rr.created_by = u.id
      WHERE rr.id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Repair request created successfully',
      data: repairs[0]
    });
  } catch (error) {
    console.error('[Create Repair Request Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create repair request'
    });
  }
};

/**
 * 17. List repair requests
 * GET /api/households/:householdId/repair-requests
 */
export const listRepairs = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      status,
      priority,
      appliance_id,
      service_provider_id,
      date_from,
      date_to,
      search,
      page = 1,
      limit = 20
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE rr.household_id = ?';
    const params = [householdId];

    if (status) {
      whereClause += ' AND rr.status = ?';
      params.push(status.toLowerCase());
    }

    if (priority) {
      whereClause += ' AND rr.priority = ?';
      params.push(priority.toLowerCase());
    }

    if (appliance_id) {
      whereClause += ' AND rr.appliance_id = ?';
      params.push(appliance_id);
    }

    if (service_provider_id) {
      whereClause += ' AND rr.service_provider_id = ?';
      params.push(service_provider_id);
    }

    if (date_from) {
      const fFrom = formatDateYYYYMMDD(date_from);
      if (fFrom) {
        whereClause += ' AND rr.reported_date >= ?';
        params.push(fFrom);
      }
    }

    if (date_to) {
      const fTo = formatDateYYYYMMDD(date_to);
      if (fTo) {
        whereClause += ' AND rr.reported_date <= ?';
        params.push(fTo);
      }
    }

    if (search && search.trim()) {
      whereClause += ' AND (rr.title LIKE ? OR rr.description LIKE ? OR rr.issue_type LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    // Count
    const [countResult] = await pool.execute(
      `SELECT COUNT(*) AS total FROM repair_requests rr ${whereClause}`,
      params
    );
    const totalRecords = countResult[0].total;

    // Data query with joins
    const dataQuery = `
      SELECT 
        rr.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        sp.name AS service_provider_name,
        sp.business_name AS service_provider_business,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM repair_quotes rq WHERE rq.repair_request_id = rr.id) AS quotes_count,
        (SELECT COUNT(*) FROM appliance_service_history ash WHERE ash.repair_request_id = rr.id) AS is_synced_to_service_history
      FROM repair_requests rr
      LEFT JOIN appliances a ON rr.appliance_id = a.id
      LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
      LEFT JOIN users u ON rr.created_by = u.id
      ${whereClause}
      ORDER BY FIELD(rr.status, 'open', 'assigned', 'quoted', 'approved', 'in_progress', 'completed', 'cancelled'),
               FIELD(rr.priority, 'urgent', 'high', 'medium', 'low'),
               rr.reported_date DESC
      LIMIT ${limitNum} OFFSET ${offset}
    `;

    const [repairs] = await pool.execute(dataQuery, params);

    const formattedRepairs = repairs.map((r) => ({
      ...r,
      is_synced_to_service_history: Boolean(r.is_synced_to_service_history > 0)
    }));

    return res.status(200).json({
      success: true,
      data: formattedRepairs,
      pagination: {
        total: totalRecords,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(totalRecords / limitNum) || 1
      }
    });
  } catch (error) {
    console.error('[List Repair Requests Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list repair requests'
    });
  }
};

/**
 * 18. Get repair details, provider and quotes
 * GET /api/households/:householdId/repair-requests/:repairId
 */
export const getRepairDetails = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { repairId } = req.params;

    const [repairs] = await pool.execute(
      `SELECT 
        rr.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        a.model_number AS appliance_model,
        sp.name AS service_provider_name,
        sp.business_name AS service_provider_business,
        sp.phone AS service_provider_phone,
        sp.service_type AS service_provider_type,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM appliance_service_history ash WHERE ash.repair_request_id = rr.id) AS is_synced_to_service_history
      FROM repair_requests rr
      LEFT JOIN appliances a ON rr.appliance_id = a.id
      LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
      LEFT JOIN users u ON rr.created_by = u.id
      WHERE rr.id = ? AND rr.household_id = ?`,
      [repairId, householdId]
    );

    if (repairs.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    const repair = repairs[0];
    repair.is_synced_to_service_history = Boolean(repair.is_synced_to_service_history > 0);

    // Retrieve all quotes for this repair
    const [quotes] = await pool.execute(
      `SELECT 
        rq.*,
        sp.name AS provider_name,
        sp.business_name AS provider_business,
        sp.phone AS provider_phone,
        sp.service_type AS provider_service_type
      FROM repair_quotes rq
      JOIN service_providers sp ON rq.service_provider_id = sp.id
      WHERE rq.repair_request_id = ?
      ORDER BY FIELD(rq.status, 'selected', 'received', 'rejected', 'expired'), rq.amount ASC`,
      [repairId]
    );

    return res.status(200).json({
      success: true,
      data: {
        ...repair,
        quotes
      }
    });
  } catch (error) {
    console.error('[Get Repair Details Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve repair details'
    });
  }
};

/**
 * 19. Update repair details and status
 * PATCH /api/households/:householdId/repair-requests/:repairId
 */
export const updateRepair = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { repairId } = req.params;
    const {
      title,
      description,
      issue_type,
      priority,
      status,
      scheduled_date,
      completed_date,
      estimated_cost,
      actual_cost,
      service_provider_id,
      appliance_id
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT * FROM repair_requests WHERE id = ? AND household_id = ?',
      [repairId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    const current = existing[0];
    let newTitle = current.title;
    let newDescription = current.description;
    let newIssueType = current.issue_type;
    let newPriority = current.priority;
    let newStatus = current.status;
    let newScheduledDate = current.scheduled_date;
    let newCompletedDate = current.completed_date;
    let newEstimatedCost = current.estimated_cost;
    let newActualCost = current.actual_cost;
    let newProviderId = current.service_provider_id;
    let newApplianceId = current.appliance_id;

    if (title !== undefined) {
      if (!title || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Title cannot be empty'
        });
      }
      newTitle = title.trim();
    }

    if (description !== undefined) {
      newDescription = description ? description.trim() : null;
    }

    if (issue_type !== undefined) {
      newIssueType = issue_type ? issue_type.trim() : null;
    }

    if (priority !== undefined) {
      const validPriorities = ['low', 'medium', 'high', 'urgent'];
      if (!validPriorities.includes(priority.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: `Priority must be one of: ${validPriorities.join(', ')}`
        });
      }
      newPriority = priority.toLowerCase();
    }

    if (status !== undefined) {
      const validStatuses = ['open', 'assigned', 'quoted', 'approved', 'in_progress', 'completed', 'cancelled'];
      if (!validStatuses.includes(status.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: `Status must be one of: ${validStatuses.join(', ')}`
        });
      }
      newStatus = status.toLowerCase();

      if (newStatus === 'completed') {
        if (!completed_date && !newCompletedDate) {
          newCompletedDate = getTodayString();
        }
      } else if (completed_date === undefined) {
        newCompletedDate = null;
      }
    }

    if (scheduled_date !== undefined) {
      newScheduledDate = scheduled_date ? formatDateYYYYMMDD(scheduled_date) : null;
    }

    if (completed_date !== undefined) {
      newCompletedDate = completed_date ? formatDateYYYYMMDD(completed_date) : null;
    }

    if (estimated_cost !== undefined) {
      if (estimated_cost === null || estimated_cost === '') {
        newEstimatedCost = null;
      } else {
        const val = parseFloat(estimated_cost);
        if (isNaN(val) || val < 0) {
          return res.status(400).json({
            success: false,
            message: 'Estimated cost must be a non-negative number'
          });
        }
        newEstimatedCost = val.toFixed(2);
      }
    }

    if (actual_cost !== undefined) {
      if (actual_cost === null || actual_cost === '') {
        newActualCost = null;
      } else {
        const val = parseFloat(actual_cost);
        if (isNaN(val) || val < 0) {
          return res.status(400).json({
            success: false,
            message: 'Actual cost must be a non-negative number'
          });
        }
        newActualCost = val.toFixed(2);
      }
    }

    if (service_provider_id !== undefined) {
      if (service_provider_id === null || service_provider_id === '') {
        newProviderId = null;
      } else {
        const [providers] = await pool.execute(
          'SELECT id FROM service_providers WHERE id = ? AND household_id = ?',
          [service_provider_id, householdId]
        );
        if (providers.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Service provider does not belong to this household'
          });
        }
        newProviderId = providers[0].id;
        if (newStatus === 'open') {
          newStatus = 'assigned';
        }
      }
    }

    if (appliance_id !== undefined) {
      if (appliance_id === null || appliance_id === '') {
        newApplianceId = null;
      } else {
        const [appliances] = await pool.execute(
          'SELECT id FROM appliances WHERE id = ? AND household_id = ?',
          [appliance_id, householdId]
        );
        if (appliances.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Appliance does not belong to this household'
          });
        }
        newApplianceId = appliances[0].id;
      }
    }

    await pool.execute(
      `UPDATE repair_requests
       SET title = ?,
           description = ?,
           issue_type = ?,
           priority = ?,
           status = ?,
           scheduled_date = ?,
           completed_date = ?,
           estimated_cost = ?,
           actual_cost = ?,
           service_provider_id = ?,
           appliance_id = ?,
           updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        newTitle,
        newDescription,
        newIssueType,
        newPriority,
        newStatus,
        newScheduledDate,
        newCompletedDate,
        newEstimatedCost,
        newActualCost,
        newProviderId,
        newApplianceId,
        repairId,
        householdId
      ]
    );

    const [updated] = await pool.execute(
      `SELECT 
        rr.*,
        a.name AS appliance_name,
        sp.name AS service_provider_name,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM appliance_service_history ash WHERE ash.repair_request_id = rr.id) AS is_synced_to_service_history
      FROM repair_requests rr
      LEFT JOIN appliances a ON rr.appliance_id = a.id
      LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
      LEFT JOIN users u ON rr.created_by = u.id
      WHERE rr.id = ?`,
      [repairId]
    );

    const resultRepair = updated[0];
    resultRepair.is_synced_to_service_history = Boolean(resultRepair.is_synced_to_service_history > 0);

    return res.status(200).json({
      success: true,
      message: 'Repair request updated successfully',
      data: resultRepair
    });
  } catch (error) {
    console.error('[Update Repair Request Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update repair request'
    });
  }
};

/**
 * 20. Delete repair request
 * DELETE /api/households/:householdId/repair-requests/:repairId
 */
export const deleteRepair = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { repairId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id, status FROM repair_requests WHERE id = ? AND household_id = ?',
      [repairId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Repair request not found in this household'
      });
    }

    // Cascades quotes via foreign key constraint
    await pool.execute(
      'DELETE FROM repair_requests WHERE id = ? AND household_id = ?',
      [repairId, householdId]
    );

    return res.status(200).json({
      success: true,
      message: 'Repair request deleted successfully'
    });
  } catch (error) {
    console.error('[Delete Repair Request Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete repair request'
    });
  }
};

/**
 * Section 5: Add completed appliance repair to appliance service history
 * POST /api/households/:householdId/repair-requests/:repairId/add-to-service-history
 */
export const syncServiceHistory = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const householdId = req.household.id;
    const { repairId } = req.params;

    await connection.beginTransaction();

    // 1. Lock and retrieve repair request
    const [repairs] = await connection.execute(
      `SELECT rr.*, sp.name AS provider_name
       FROM repair_requests rr
       LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
       WHERE rr.id = ? AND rr.household_id = ?
       FOR UPDATE`,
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

    // Must be appliance-related
    if (!repair.appliance_id) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Appliance service history can only be created for appliance-related repairs'
      });
    }

    // Must be completed
    if (repair.status !== 'completed') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Repair request must be completed before recording to appliance service history'
      });
    }

    // Prevent duplicate entries
    const [existingHistory] = await connection.execute(
      'SELECT id, service_date FROM appliance_service_history WHERE repair_request_id = ?',
      [repairId]
    );

    if (existingHistory.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'A service history record has already been created for this repair request',
        data: existingHistory[0]
      });
    }

    // Determine cost and date
    const cost = repair.actual_cost || repair.estimated_cost || 0;
    const serviceDate = repair.completed_date
      ? formatDateYYYYMMDD(repair.completed_date)
      : getTodayString();
    const serviceType = repair.issue_type
      ? `Repair: ${repair.issue_type}`
      : 'Appliance Repair';
    const description = `[Repair Request #${repair.id}] ${repair.title}${repair.description ? ` - ${repair.description}` : ''}`;
    const providerName = repair.provider_name || 'Independent Specialist';

    // Insert into appliance_service_history
    const [insertResult] = await connection.execute(
      `INSERT INTO appliance_service_history (
        appliance_id, service_date, service_type, service_provider,
        description, service_cost, currency, repair_request_id,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        repair.appliance_id,
        serviceDate,
        serviceType,
        providerName,
        description,
        cost,
        repair.currency || 'INR',
        repair.id,
        req.user.id
      ]
    );

    await connection.commit();

    const [createdRecords] = await pool.execute(
      'SELECT * FROM appliance_service_history WHERE id = ?',
      [insertResult.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Repair successfully recorded to appliance service history',
      data: createdRecords[0]
    });
  } catch (error) {
    await connection.rollback();
    console.error('[Sync Service History Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record repair to appliance service history'
    });
  } finally {
    connection.release();
  }
};
