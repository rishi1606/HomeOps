import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, getTodayString } from './maintenance.utils.js';

/**
 * 1. Create a maintenance task
 * POST /api/households/:householdId/maintenance-tasks
 */
export const createTask = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      title,
      description,
      maintenance_type,
      scheduled_date,
      priority,
      appliance_id,
      assigned_to
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Task title is required'
      });
    }

    if (!scheduled_date) {
      return res.status(400).json({
        success: false,
        message: 'Scheduled date is required'
      });
    }

    const formattedScheduledDate = formatDateYYYYMMDD(scheduled_date);
    if (!formattedScheduledDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid scheduled date format (expected YYYY-MM-DD)'
      });
    }

    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const taskPriority = priority && validPriorities.includes(priority.toLowerCase())
      ? priority.toLowerCase()
      : 'medium';

    // Verify appliance belongs to the household if provided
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

    // Verify assigned user is a member of the household if provided
    let verifiedAssignedTo = null;
    if (assigned_to) {
      const [members] = await pool.execute(
        'SELECT user_id FROM household_members WHERE household_id = ? AND user_id = ?',
        [householdId, assigned_to]
      );
      if (members.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'The assigned user is not a member of this household'
        });
      }
      verifiedAssignedTo = assigned_to;
    }

    const [result] = await pool.execute(
      `INSERT INTO maintenance_tasks (
        household_id, appliance_id, title, description, maintenance_type,
        scheduled_date, status, priority, assigned_to, created_by,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, NOW(), NOW())`,
      [
        householdId,
        verifiedApplianceId,
        title.trim(),
        description ? description.trim() : null,
        maintenance_type ? maintenance_type.trim() : 'routine',
        formattedScheduledDate,
        taskPriority,
        verifiedAssignedTo,
        req.user.id
      ]
    );

    // Retrieve created task with full joins
    const [tasks] = await pool.execute(
      `SELECT 
        mt.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        a.model_number AS appliance_model,
        u_assign.name AS assigned_to_name,
        u_assign.email AS assigned_to_email,
        u_creator.name AS created_by_name
      FROM maintenance_tasks mt
      LEFT JOIN appliances a ON mt.appliance_id = a.id
      LEFT JOIN users u_assign ON mt.assigned_to = u_assign.id
      LEFT JOIN users u_creator ON mt.created_by = u_creator.id
      WHERE mt.id = ?`,
      [result.insertId]
    );

    const task = tasks[0];
    const today = getTodayString();
    task.is_overdue = ['pending', 'in_progress'].includes(task.status) &&
      formatDateYYYYMMDD(task.scheduled_date) < today;

    return res.status(201).json({
      success: true,
      message: 'Maintenance task created successfully',
      data: task
    });
  } catch (error) {
    console.error('[Create Maintenance Task Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create maintenance task'
    });
  }
};

/**
 * 2. List maintenance tasks
 * GET /api/households/:householdId/maintenance-tasks
 */
export const listTasks = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      status,
      priority,
      appliance_id,
      assigned_to,
      start_date,
      end_date,
      search,
      sort,
      page = 1,
      limit = 20
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE mt.household_id = ?';
    const params = [householdId];

    if (status) {
      if (status.toLowerCase() === 'overdue') {
        whereClause += ` AND mt.status IN ('pending', 'in_progress') AND mt.scheduled_date < CURDATE()`;
      } else {
        whereClause += ' AND mt.status = ?';
        params.push(status.toLowerCase());
      }
    }

    if (priority) {
      whereClause += ' AND mt.priority = ?';
      params.push(priority.toLowerCase());
    }

    if (appliance_id) {
      whereClause += ' AND mt.appliance_id = ?';
      params.push(appliance_id);
    }

    if (assigned_to) {
      whereClause += ' AND mt.assigned_to = ?';
      params.push(assigned_to);
    }

    if (start_date) {
      const fStart = formatDateYYYYMMDD(start_date);
      if (fStart) {
        whereClause += ' AND mt.scheduled_date >= ?';
        params.push(fStart);
      }
    }

    if (end_date) {
      const fEnd = formatDateYYYYMMDD(end_date);
      if (fEnd) {
        whereClause += ' AND mt.scheduled_date <= ?';
        params.push(fEnd);
      }
    }

    if (search && search.trim()) {
      whereClause += ' AND (mt.title LIKE ? OR mt.description LIKE ? OR mt.maintenance_type LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    // Determine sorting
    let orderBy = 'ORDER BY mt.scheduled_date ASC, mt.id ASC';
    if (sort === 'scheduled_date_desc') {
      orderBy = 'ORDER BY mt.scheduled_date DESC, mt.id DESC';
    } else if (sort === 'priority_desc') {
      orderBy = `ORDER BY FIELD(mt.priority, 'urgent', 'high', 'medium', 'low'), mt.scheduled_date ASC`;
    } else if (sort === 'created_at_desc') {
      orderBy = 'ORDER BY mt.created_at DESC';
    }

    // Count query
    const [countResult] = await pool.execute(
      `SELECT COUNT(*) AS total FROM maintenance_tasks mt ${whereClause}`,
      params
    );
    const totalRecords = countResult[0].total;

    // Data query
    const dataQuery = `
      SELECT 
        mt.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        u_assign.name AS assigned_to_name,
        u_assign.email AS assigned_to_email,
        u_creator.name AS created_by_name
      FROM maintenance_tasks mt
      LEFT JOIN appliances a ON mt.appliance_id = a.id
      LEFT JOIN users u_assign ON mt.assigned_to = u_assign.id
      LEFT JOIN users u_creator ON mt.created_by = u_creator.id
      ${whereClause}
      ${orderBy}
      LIMIT ${limitNum} OFFSET ${offset}
    `;

    const [tasks] = await pool.execute(dataQuery, params);

    const today = getTodayString();
    const formattedTasks = tasks.map((t) => ({
      ...t,
      is_overdue:
        ['pending', 'in_progress'].includes(t.status) &&
        formatDateYYYYMMDD(t.scheduled_date) < today
    }));

    return res.status(200).json({
      success: true,
      data: formattedTasks,
      pagination: {
        total: totalRecords,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(totalRecords / limitNum) || 1
      }
    });
  } catch (error) {
    console.error('[List Maintenance Tasks Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list maintenance tasks'
    });
  }
};

/**
 * 3. Get task details
 * GET /api/households/:householdId/maintenance-tasks/:taskId
 */
export const getTaskDetails = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;

    const [tasks] = await pool.execute(
      `SELECT 
        mt.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        a.model_number AS appliance_model,
        ms.title AS schedule_title,
        ms.frequency AS schedule_frequency,
        u_assign.name AS assigned_to_name,
        u_assign.email AS assigned_to_email,
        u_creator.name AS created_by_name
      FROM maintenance_tasks mt
      LEFT JOIN appliances a ON mt.appliance_id = a.id
      LEFT JOIN maintenance_schedules ms ON mt.schedule_id = ms.id
      LEFT JOIN users u_assign ON mt.assigned_to = u_assign.id
      LEFT JOIN users u_creator ON mt.created_by = u_creator.id
      WHERE mt.id = ? AND mt.household_id = ?`,
      [taskId, householdId]
    );

    if (tasks.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance task not found in this household'
      });
    }

    const task = tasks[0];
    const today = getTodayString();
    task.is_overdue =
      ['pending', 'in_progress'].includes(task.status) &&
      formatDateYYYYMMDD(task.scheduled_date) < today;

    return res.status(200).json({
      success: true,
      data: task
    });
  } catch (error) {
    console.error('[Get Maintenance Task Details Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve maintenance task details'
    });
  }
};

/**
 * 4. Update maintenance task
 * PATCH /api/households/:householdId/maintenance-tasks/:taskId
 */
export const updateTask = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;
    const {
      title,
      description,
      maintenance_type,
      scheduled_date,
      completed_date,
      status,
      priority,
      appliance_id,
      assigned_to
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT * FROM maintenance_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance task not found in this household'
      });
    }

    const current = existing[0];
    let newTitle = current.title;
    let newDescription = current.description;
    let newMaintenanceType = current.maintenance_type;
    let newScheduledDate = current.scheduled_date;
    let newCompletedDate = current.completed_date;
    let newStatus = current.status;
    let newPriority = current.priority;
    let newApplianceId = current.appliance_id;
    let newAssignedTo = current.assigned_to;

    if (title !== undefined) {
      if (!title || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Task title cannot be empty'
        });
      }
      newTitle = title.trim();
    }

    if (description !== undefined) {
      newDescription = description ? description.trim() : null;
    }

    if (maintenance_type !== undefined) {
      newMaintenanceType = maintenance_type ? maintenance_type.trim() : 'routine';
    }

    if (scheduled_date !== undefined) {
      const formatted = formatDateYYYYMMDD(scheduled_date);
      if (!formatted) {
        return res.status(400).json({
          success: false,
          message: 'Invalid scheduled date format (expected YYYY-MM-DD)'
        });
      }
      newScheduledDate = formatted;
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
      const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled'];
      if (!validStatuses.includes(status.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: `Status must be one of: ${validStatuses.join(', ')}`
        });
      }
      newStatus = status.toLowerCase();

      // Status transitions for completed_date
      if (newStatus === 'completed' && !completed_date && !newCompletedDate) {
        newCompletedDate = getTodayString();
      } else if (newStatus !== 'completed' && completed_date === undefined) {
        newCompletedDate = null;
      }
    }

    if (completed_date !== undefined) {
      newCompletedDate = completed_date ? formatDateYYYYMMDD(completed_date) : null;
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

    if (assigned_to !== undefined) {
      if (assigned_to === null || assigned_to === '') {
        newAssignedTo = null;
      } else {
        const [members] = await pool.execute(
          'SELECT user_id FROM household_members WHERE household_id = ? AND user_id = ?',
          [householdId, assigned_to]
        );
        if (members.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Assigned user is not a member of this household'
          });
        }
        newAssignedTo = assigned_to;
      }
    }

    await pool.execute(
      `UPDATE maintenance_tasks
       SET title = ?,
           description = ?,
           maintenance_type = ?,
           scheduled_date = ?,
           completed_date = ?,
           status = ?,
           priority = ?,
           appliance_id = ?,
           assigned_to = ?,
           updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        newTitle,
        newDescription,
        newMaintenanceType,
        newScheduledDate,
        newCompletedDate,
        newStatus,
        newPriority,
        newApplianceId,
        newAssignedTo,
        taskId,
        householdId
      ]
    );

    // Retrieve updated task
    const [updated] = await pool.execute(
      `SELECT 
        mt.*,
        a.name AS appliance_name,
        u_assign.name AS assigned_to_name,
        u_creator.name AS created_by_name
      FROM maintenance_tasks mt
      LEFT JOIN appliances a ON mt.appliance_id = a.id
      LEFT JOIN users u_assign ON mt.assigned_to = u_assign.id
      LEFT JOIN users u_creator ON mt.created_by = u_creator.id
      WHERE mt.id = ?`,
      [taskId]
    );

    const task = updated[0];
    const today = getTodayString();
    task.is_overdue =
      ['pending', 'in_progress'].includes(task.status) &&
      formatDateYYYYMMDD(task.scheduled_date) < today;

    return res.status(200).json({
      success: true,
      message: 'Maintenance task updated successfully',
      data: task
    });
  } catch (error) {
    console.error('[Update Maintenance Task Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update maintenance task'
    });
  }
};

/**
 * 5. Delete maintenance task
 * DELETE /api/households/:householdId/maintenance-tasks/:taskId
 */
export const deleteTask = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id FROM maintenance_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance task not found in this household'
      });
    }

    await pool.execute(
      'DELETE FROM maintenance_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    return res.status(200).json({
      success: true,
      message: 'Maintenance task deleted successfully'
    });
  } catch (error) {
    console.error('[Delete Maintenance Task Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete maintenance task'
    });
  }
};
