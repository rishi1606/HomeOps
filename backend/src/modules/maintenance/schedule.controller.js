import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, calculateNextDueDate, getTodayString } from './maintenance.utils.js';

/**
 * 6. Create a recurring maintenance schedule
 * POST /api/households/:householdId/maintenance-schedules
 */
export const createSchedule = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      title,
      description,
      frequency,
      interval_value,
      interval_unit,
      start_date,
      next_due_date,
      end_date,
      appliance_id
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Schedule title is required'
      });
    }

    const validFrequencies = ['monthly', 'quarterly', 'half_yearly', 'yearly', 'custom'];
    if (!frequency || !validFrequencies.includes(frequency.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: `Frequency must be one of: ${validFrequencies.join(', ')}`
      });
    }

    let parsedIntervalValue = null;
    let parsedIntervalUnit = null;

    if (frequency.toLowerCase() === 'custom') {
      const val = parseInt(interval_value, 10);
      if (isNaN(val) || val <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Custom frequency requires a positive interval value (integer)'
        });
      }
      parsedIntervalValue = val;

      const validUnits = ['days', 'weeks', 'months', 'years'];
      if (!interval_unit || !validUnits.includes(interval_unit.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: `Custom interval unit must be one of: ${validUnits.join(', ')}`
        });
      }
      parsedIntervalUnit = interval_unit.toLowerCase();
    }

    if (!start_date) {
      return res.status(400).json({
        success: false,
        message: 'Start date is required'
      });
    }

    const formattedStartDate = formatDateYYYYMMDD(start_date);
    if (!formattedStartDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid start date format (expected YYYY-MM-DD)'
      });
    }

    const formattedNextDueDate = next_due_date
      ? formatDateYYYYMMDD(next_due_date)
      : formattedStartDate;

    const formattedEndDate = end_date ? formatDateYYYYMMDD(end_date) : null;

    // Validate appliance belongs to household if provided
    let verifiedApplianceId = null;
    if (appliance_id) {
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
      verifiedApplianceId = appliances[0].id;
    }

    const [result] = await pool.execute(
      `INSERT INTO maintenance_schedules (
        household_id, appliance_id, title, description, frequency,
        interval_value, interval_unit, start_date, next_due_date,
        end_date, is_active, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, NOW(), NOW())`,
      [
        householdId,
        verifiedApplianceId,
        title.trim(),
        description ? description.trim() : null,
        frequency.toLowerCase(),
        parsedIntervalValue,
        parsedIntervalUnit,
        formattedStartDate,
        formattedNextDueDate,
        formattedEndDate,
        req.user.id
      ]
    );

    const [schedules] = await pool.execute(
      `SELECT 
        ms.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        u.name AS created_by_name
      FROM maintenance_schedules ms
      LEFT JOIN appliances a ON ms.appliance_id = a.id
      LEFT JOIN users u ON ms.created_by = u.id
      WHERE ms.id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Maintenance schedule created successfully',
      data: schedules[0]
    });
  } catch (error) {
    console.error('[Create Maintenance Schedule Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create maintenance schedule'
    });
  }
};

/**
 * 7. List maintenance schedules
 * GET /api/households/:householdId/maintenance-schedules
 */
export const listSchedules = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { status, appliance_id } = req.query;

    let whereClause = 'WHERE ms.household_id = ?';
    const params = [householdId];

    if (status) {
      if (status === 'active') {
        whereClause += ' AND ms.is_active = TRUE';
      } else if (status === 'paused' || status === 'inactive') {
        whereClause += ' AND ms.is_active = FALSE';
      }
    }

    if (appliance_id) {
      whereClause += ' AND ms.appliance_id = ?';
      params.push(appliance_id);
    }

    const query = `
      SELECT 
        ms.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM maintenance_tasks mt WHERE mt.schedule_id = ms.id) AS generated_tasks_count
      FROM maintenance_schedules ms
      LEFT JOIN appliances a ON ms.appliance_id = a.id
      LEFT JOIN users u ON ms.created_by = u.id
      ${whereClause}
      ORDER BY ms.is_active DESC, ms.next_due_date ASC, ms.id ASC
    `;

    const [schedules] = await pool.execute(query, params);

    return res.status(200).json({
      success: true,
      data: schedules
    });
  } catch (error) {
    console.error('[List Maintenance Schedules Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list maintenance schedules'
    });
  }
};

/**
 * 8. Update schedule details
 * PATCH /api/households/:householdId/maintenance-schedules/:scheduleId
 */
export const updateSchedule = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { scheduleId } = req.params;
    const {
      title,
      description,
      frequency,
      interval_value,
      interval_unit,
      next_due_date,
      end_date,
      appliance_id
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT * FROM maintenance_schedules WHERE id = ? AND household_id = ?',
      [scheduleId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance schedule not found in this household'
      });
    }

    const current = existing[0];
    let newTitle = current.title;
    let newDescription = current.description;
    let newFrequency = current.frequency;
    let newIntervalValue = current.interval_value;
    let newIntervalUnit = current.interval_unit;
    let newNextDueDate = current.next_due_date;
    let newEndDate = current.end_date;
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

    if (frequency !== undefined) {
      const validFrequencies = ['monthly', 'quarterly', 'half_yearly', 'yearly', 'custom'];
      if (!validFrequencies.includes(frequency.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: `Frequency must be one of: ${validFrequencies.join(', ')}`
        });
      }
      newFrequency = frequency.toLowerCase();

      if (newFrequency === 'custom') {
        const val = parseInt(interval_value, 10);
        if (isNaN(val) || val <= 0) {
          return res.status(400).json({
            success: false,
            message: 'Custom frequency requires a positive interval value'
          });
        }
        newIntervalValue = val;

        const validUnits = ['days', 'weeks', 'months', 'years'];
        if (!interval_unit || !validUnits.includes(interval_unit.toLowerCase())) {
          return res.status(400).json({
            success: false,
            message: `Custom interval unit must be one of: ${validUnits.join(', ')}`
          });
        }
        newIntervalUnit = interval_unit.toLowerCase();
      } else {
        newIntervalValue = null;
        newIntervalUnit = null;
      }
    }

    if (next_due_date !== undefined) {
      const formatted = formatDateYYYYMMDD(next_due_date);
      if (!formatted) {
        return res.status(400).json({
          success: false,
          message: 'Invalid next due date format (expected YYYY-MM-DD)'
        });
      }
      newNextDueDate = formatted;
    }

    if (end_date !== undefined) {
      newEndDate = end_date ? formatDateYYYYMMDD(end_date) : null;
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
      `UPDATE maintenance_schedules
       SET title = ?,
           description = ?,
           frequency = ?,
           interval_value = ?,
           interval_unit = ?,
           next_due_date = ?,
           end_date = ?,
           appliance_id = ?,
           updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        newTitle,
        newDescription,
        newFrequency,
        newIntervalValue,
        newIntervalUnit,
        newNextDueDate,
        newEndDate,
        newApplianceId,
        scheduleId,
        householdId
      ]
    );

    const [updated] = await pool.execute(
      `SELECT 
        ms.*,
        a.name AS appliance_name,
        a.brand AS appliance_brand,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM maintenance_tasks mt WHERE mt.schedule_id = ms.id) AS generated_tasks_count
      FROM maintenance_schedules ms
      LEFT JOIN appliances a ON ms.appliance_id = a.id
      LEFT JOIN users u ON ms.created_by = u.id
      WHERE ms.id = ?`,
      [scheduleId]
    );

    return res.status(200).json({
      success: true,
      message: 'Maintenance schedule updated successfully',
      data: updated[0]
    });
  } catch (error) {
    console.error('[Update Maintenance Schedule Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update maintenance schedule'
    });
  }
};

/**
 * 9. Activate or pause a schedule
 * PATCH /api/households/:householdId/maintenance-schedules/:scheduleId/status
 */
export const updateScheduleStatus = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { scheduleId } = req.params;
    const { is_active } = req.body;

    if (is_active === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Field `is_active` (boolean) is required'
      });
    }

    const [existing] = await pool.execute(
      'SELECT id, is_active FROM maintenance_schedules WHERE id = ? AND household_id = ?',
      [scheduleId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance schedule not found in this household'
      });
    }

    const newActiveState = Boolean(is_active);

    await pool.execute(
      'UPDATE maintenance_schedules SET is_active = ?, updated_at = NOW() WHERE id = ? AND household_id = ?',
      [newActiveState, scheduleId, householdId]
    );

    return res.status(200).json({
      success: true,
      message: `Schedule ${newActiveState ? 'activated' : 'paused'} successfully`,
      data: {
        id: scheduleId,
        is_active: newActiveState
      }
    });
  } catch (error) {
    console.error('[Update Schedule Status Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update schedule status'
    });
  }
};

/**
 * 10. Generate next due maintenance task safely & idempotently
 * POST /api/households/:householdId/maintenance-schedules/:scheduleId/generate
 */
export const generateNextTask = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const householdId = req.household.id;
    const { scheduleId } = req.params;

    await connection.beginTransaction();

    // 1. Lock schedule row
    const [schedules] = await connection.execute(
      'SELECT * FROM maintenance_schedules WHERE id = ? AND household_id = ? FOR UPDATE',
      [scheduleId, householdId]
    );

    if (schedules.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Maintenance schedule not found in this household'
      });
    }

    const schedule = schedules[0];

    // Verify schedule is active
    if (!schedule.is_active) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Cannot generate a task from an inactive or paused schedule'
      });
    }

    const currentDueDateFormatted = formatDateYYYYMMDD(schedule.next_due_date);

    // Verify schedule has not passed end_date
    if (schedule.end_date) {
      const formattedEndDate = formatDateYYYYMMDD(schedule.end_date);
      if (currentDueDateFormatted > formattedEndDate) {
        await connection.execute(
          'UPDATE maintenance_schedules SET is_active = FALSE, updated_at = NOW() WHERE id = ?',
          [scheduleId]
        );
        await connection.commit();
        return res.status(400).json({
          success: false,
          message: 'Schedule has reached its end date and has been deactivated'
        });
      }
    }

    // 2. Idempotency Check: Check if task already generated for this schedule and due date
    const [existingTasks] = await connection.execute(
      `SELECT id, title, scheduled_date, status 
       FROM maintenance_tasks 
       WHERE schedule_id = ? AND DATE(scheduled_date) = DATE(?)`,
      [scheduleId, currentDueDateFormatted]
    );

    if (existingTasks.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'A maintenance task has already been generated for this schedule on the current due date',
        data: existingTasks[0]
      });
    }

    // 3. Create the maintenance task
    const [taskInsert] = await connection.execute(
      `INSERT INTO maintenance_tasks (
        household_id, appliance_id, schedule_id, title, description,
        maintenance_type, scheduled_date, status, priority, created_by,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'routine', ?, 'pending', 'medium', ?, NOW(), NOW())`,
      [
        householdId,
        schedule.appliance_id,
        schedule.id,
        schedule.title,
        schedule.description || `Generated recurring task for ${schedule.title}`,
        currentDueDateFormatted,
        req.user.id
      ]
    );

    // 4. Calculate next due date
    const nextDueDate = calculateNextDueDate(
      currentDueDateFormatted,
      schedule.frequency,
      schedule.interval_value,
      schedule.interval_unit
    );

    let isStillActive = true;
    if (schedule.end_date) {
      const formattedEndDate = formatDateYYYYMMDD(schedule.end_date);
      if (nextDueDate > formattedEndDate) {
        isStillActive = false;
      }
    }

    // 5. Advance schedule's next_due_date
    await connection.execute(
      `UPDATE maintenance_schedules
       SET next_due_date = ?,
           is_active = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [nextDueDate, isStillActive, scheduleId]
    );

    await connection.commit();

    // 6. Retrieve created task with full info
    const [tasks] = await pool.execute(
      `SELECT 
        mt.*,
        a.name AS appliance_name,
        u_creator.name AS created_by_name
      FROM maintenance_tasks mt
      LEFT JOIN appliances a ON mt.appliance_id = a.id
      LEFT JOIN users u_creator ON mt.created_by = u_creator.id
      WHERE mt.id = ?`,
      [taskInsert.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Maintenance task generated successfully and schedule advanced',
      data: {
        task: tasks[0],
        nextDueDate,
        isScheduleActive: isStillActive
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('[Generate Next Task Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate maintenance task from schedule'
    });
  } finally {
    connection.release();
  }
};
