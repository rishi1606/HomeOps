import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, getTodayString } from './task.utils.js';

/**
 * 11. Create a reminder
 * POST /api/households/:householdId/reminders
 */
export const createReminder = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      title,
      reminder_date,
      reminder_time,
      task_id,
      notes
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Reminder title is required'
      });
    }

    if (!reminder_date) {
      return res.status(400).json({
        success: false,
        message: 'Reminder date is required'
      });
    }

    const formattedDate = formatDateYYYYMMDD(reminder_date);
    if (!formattedDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid reminder date format (expected YYYY-MM-DD)'
      });
    }

    let verifiedTaskId = null;
    if (task_id) {
      const [tasks] = await pool.execute(
        'SELECT id, title FROM household_tasks WHERE id = ? AND household_id = ?',
        [task_id, householdId]
      );

      if (tasks.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Linked task does not belong to this household'
        });
      }
      verifiedTaskId = tasks[0].id;
    }

    const [result] = await pool.execute(
      `INSERT INTO reminders (
        household_id, task_id, title, reminder_date, reminder_time,
        status, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, NOW(), NOW())`,
      [
        householdId,
        verifiedTaskId,
        title.trim(),
        formattedDate,
        reminder_time ? reminder_time.trim() : null,
        notes ? notes.trim() : null,
        req.user.id
      ]
    );

    const [reminders] = await pool.execute(
      `SELECT r.*, ht.title AS task_title, u.name AS created_by_name
       FROM reminders r
       LEFT JOIN household_tasks ht ON r.task_id = ht.id
       JOIN users u ON r.created_by = u.id
       WHERE r.id = ?`,
      [result.insertId]
    );

    const today = getTodayString();
    const reminder = reminders[0];
    reminder.is_overdue = reminder.status === 'pending' &&
      formatDateYYYYMMDD(reminder.reminder_date) < today;

    return res.status(201).json({
      success: true,
      message: 'Reminder created successfully',
      data: reminder
    });
  } catch (error) {
    console.error('[Create Reminder Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create reminder'
    });
  }
};

/**
 * 12. List reminders
 * GET /api/households/:householdId/reminders
 */
export const listReminders = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { status, task_id, start_date, end_date } = req.query;

    let whereClause = 'WHERE r.household_id = ?';
    const params = [householdId];

    if (status) {
      whereClause += ' AND r.status = ?';
      params.push(status.toLowerCase());
    }

    if (task_id) {
      whereClause += ' AND r.task_id = ?';
      params.push(task_id);
    }

    if (start_date) {
      const fStart = formatDateYYYYMMDD(start_date);
      if (fStart) {
        whereClause += ' AND r.reminder_date >= ?';
        params.push(fStart);
      }
    }

    if (end_date) {
      const fEnd = formatDateYYYYMMDD(end_date);
      if (fEnd) {
        whereClause += ' AND r.reminder_date <= ?';
        params.push(fEnd);
      }
    }

    const [reminders] = await pool.execute(
      `SELECT r.*, ht.title AS task_title, u.name AS created_by_name
       FROM reminders r
       LEFT JOIN household_tasks ht ON r.task_id = ht.id
       JOIN users u ON r.created_by = u.id
       ${whereClause}
       ORDER BY r.status = 'pending' DESC, r.reminder_date ASC, r.id DESC`,
      params
    );

    const today = getTodayString();
    const formattedReminders = reminders.map((r) => ({
      ...r,
      is_overdue: r.status === 'pending' && formatDateYYYYMMDD(r.reminder_date) < today
    }));

    return res.status(200).json({
      success: true,
      data: formattedReminders
    });
  } catch (error) {
    console.error('[List Reminders Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list reminders'
    });
  }
};

/**
 * 13. Get reminder details
 * GET /api/households/:householdId/reminders/:reminderId
 */
export const getReminderDetails = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { reminderId } = req.params;

    const [reminders] = await pool.execute(
      `SELECT r.*, ht.title AS task_title, u.name AS created_by_name
       FROM reminders r
       LEFT JOIN household_tasks ht ON r.task_id = ht.id
       JOIN users u ON r.created_by = u.id
       WHERE r.id = ? AND r.household_id = ?`,
      [reminderId, householdId]
    );

    if (reminders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Reminder not found in this household'
      });
    }

    const today = getTodayString();
    const reminder = reminders[0];
    reminder.is_overdue = reminder.status === 'pending' &&
      formatDateYYYYMMDD(reminder.reminder_date) < today;

    return res.status(200).json({
      success: true,
      data: reminder
    });
  } catch (error) {
    console.error('[Get Reminder Details Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve reminder details'
    });
  }
};

/**
 * 14. Update reminder
 * PATCH /api/households/:householdId/reminders/:reminderId
 */
export const updateReminder = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { reminderId } = req.params;
    const {
      title,
      reminder_date,
      reminder_time,
      status,
      notes,
      task_id
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT * FROM reminders WHERE id = ? AND household_id = ?',
      [reminderId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Reminder not found in this household'
      });
    }

    const current = existing[0];
    let newTitle = current.title;
    let newDate = current.reminder_date;
    let newTime = current.reminder_time;
    let newStatus = current.status;
    let newNotes = current.notes;
    let newTaskId = current.task_id;

    if (title !== undefined) {
      if (!title || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Title cannot be empty'
        });
      }
      newTitle = title.trim();
    }

    if (reminder_date !== undefined) {
      const fDate = formatDateYYYYMMDD(reminder_date);
      if (!fDate) {
        return res.status(400).json({
          success: false,
          message: 'Invalid reminder date format (expected YYYY-MM-DD)'
        });
      }
      newDate = fDate;
    }

    if (reminder_time !== undefined) {
      newTime = reminder_time ? reminder_time.trim() : null;
    }

    if (status !== undefined) {
      const validStatuses = ['pending', 'completed', 'dismissed'];
      if (!validStatuses.includes(status.toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: `Status must be one of: ${validStatuses.join(', ')}`
        });
      }
      newStatus = status.toLowerCase();
    }

    if (notes !== undefined) {
      newNotes = notes ? notes.trim() : null;
    }

    if (task_id !== undefined) {
      if (task_id === null || task_id === '') {
        newTaskId = null;
      } else {
        const [tasks] = await pool.execute(
          'SELECT id FROM household_tasks WHERE id = ? AND household_id = ?',
          [task_id, householdId]
        );
        if (tasks.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Linked task does not belong to this household'
          });
        }
        newTaskId = tasks[0].id;
      }
    }

    await pool.execute(
      `UPDATE reminders
       SET title = ?,
           reminder_date = ?,
           reminder_time = ?,
           status = ?,
           notes = ?,
           task_id = ?,
           updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [newTitle, newDate, newTime, newStatus, newNotes, newTaskId, reminderId, householdId]
    );

    const [updated] = await pool.execute(
      `SELECT r.*, ht.title AS task_title, u.name AS created_by_name
       FROM reminders r
       LEFT JOIN household_tasks ht ON r.task_id = ht.id
       JOIN users u ON r.created_by = u.id
       WHERE r.id = ?`,
      [reminderId]
    );

    const today = getTodayString();
    const reminder = updated[0];
    reminder.is_overdue = reminder.status === 'pending' &&
      formatDateYYYYMMDD(reminder.reminder_date) < today;

    return res.status(200).json({
      success: true,
      message: 'Reminder updated successfully',
      data: reminder
    });
  } catch (error) {
    console.error('[Update Reminder Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update reminder'
    });
  }
};

/**
 * 15. Delete reminder
 * DELETE /api/households/:householdId/reminders/:reminderId
 */
export const deleteReminder = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { reminderId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id FROM reminders WHERE id = ? AND household_id = ?',
      [reminderId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Reminder not found in this household'
      });
    }

    await pool.execute(
      'DELETE FROM reminders WHERE id = ? AND household_id = ?',
      [reminderId, householdId]
    );

    return res.status(200).json({
      success: true,
      message: 'Reminder deleted successfully'
    });
  } catch (error) {
    console.error('[Delete Reminder Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete reminder'
    });
  }
};
