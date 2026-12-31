import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, getTodayString } from './task.utils.js';

/**
 * 1. Create a household task
 * POST /api/households/:householdId/tasks
 */
export const createTask = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const householdId = req.household.id;
    const {
      title,
      description,
      status = 'pending',
      priority = 'medium',
      due_date,
      assigned_user_ids = []
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Task title is required'
      });
    }

    const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled'];
    const taskStatus = status && validStatuses.includes(status.toLowerCase())
      ? status.toLowerCase()
      : 'pending';

    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const taskPriority = priority && validPriorities.includes(priority.toLowerCase())
      ? priority.toLowerCase()
      : 'medium';

    const formattedDueDate = due_date ? formatDateYYYYMMDD(due_date) : null;

    await connection.beginTransaction();

    // Set completed_at and completed_by if created directly as completed
    const isCompleted = taskStatus === 'completed';
    const completedAtSql = isCompleted ? 'NOW()' : 'NULL';
    const completedByVal = isCompleted ? req.user.id : null;

    const [taskInsert] = await connection.execute(
      `INSERT INTO household_tasks (
        household_id, title, description, status, priority,
        due_date, completed_at, completed_by, created_by,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ${completedAtSql}, ?, ?, NOW(), NOW())`,
      [
        householdId,
        title.trim(),
        description ? description.trim() : null,
        taskStatus,
        taskPriority,
        formattedDueDate,
        completedByVal,
        req.user.id
      ]
    );

    const taskId = taskInsert.insertId;

    // Handle assignments if provided
    const assignedMembers = [];
    if (Array.isArray(assigned_user_ids) && assigned_user_ids.length > 0) {
      // Remove duplicate IDs from input
      const uniqueUserIds = [...new Set(assigned_user_ids.map(String))];

      for (const userId of uniqueUserIds) {
        // Verify user is a member of this household
        const [memberCheck] = await connection.execute(
          'SELECT u.id, u.name, u.email FROM household_members hm JOIN users u ON hm.user_id = u.id WHERE hm.household_id = ? AND hm.user_id = ?',
          [householdId, userId]
        );

        if (memberCheck.length === 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `User '${userId}' is not a member of this household`
          });
        }

        await connection.execute(
          `INSERT INTO task_assignments (task_id, user_id, assigned_by, assigned_at)
           VALUES (?, ?, ?, NOW())`,
          [taskId, userId, req.user.id]
        );

        assignedMembers.push({
          user_id: memberCheck[0].id,
          name: memberCheck[0].name,
          email: memberCheck[0].email
        });
      }
    }

    await connection.commit();

    // Retrieve created task
    const [tasks] = await pool.execute(
      `SELECT ht.*, u.name AS created_by_name
       FROM household_tasks ht
       JOIN users u ON ht.created_by = u.id
       WHERE ht.id = ?`,
      [taskId]
    );

    const today = getTodayString();
    const task = tasks[0];
    task.is_overdue = ['pending', 'in_progress'].includes(task.status) &&
      task.due_date &&
      formatDateYYYYMMDD(task.due_date) < today;
    task.assigned_members = assignedMembers;
    task.comments_count = 0;

    return res.status(201).json({
      success: true,
      message: 'Household task created successfully',
      data: task
    });
  } catch (error) {
    await connection.rollback();
    console.error('[Create Household Task Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create household task'
    });
  } finally {
    connection.release();
  }
};

/**
 * 2. List household tasks with search, filters, pagination, and sorting
 * GET /api/households/:householdId/tasks
 */
export const listTasks = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      status,
      priority,
      assigned_to,
      due_date_from,
      due_date_to,
      search,
      sort,
      page = 1,
      limit = 20
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let whereClause = 'WHERE ht.household_id = ?';
    const params = [householdId];

    if (status) {
      if (status.toLowerCase() === 'overdue') {
        whereClause += ` AND ht.status IN ('pending', 'in_progress') AND ht.due_date < CURDATE()`;
      } else {
        whereClause += ' AND ht.status = ?';
        params.push(status.toLowerCase());
      }
    }

    if (priority) {
      whereClause += ' AND ht.priority = ?';
      params.push(priority.toLowerCase());
    }

    if (assigned_to) {
      whereClause += ` AND ht.id IN (SELECT task_id FROM task_assignments WHERE user_id = ?)`;
      params.push(assigned_to);
    }

    if (due_date_from) {
      const fFrom = formatDateYYYYMMDD(due_date_from);
      if (fFrom) {
        whereClause += ' AND ht.due_date >= ?';
        params.push(fFrom);
      }
    }

    if (due_date_to) {
      const fTo = formatDateYYYYMMDD(due_date_to);
      if (fTo) {
        whereClause += ' AND ht.due_date <= ?';
        params.push(fTo);
      }
    }

    if (search && search.trim()) {
      whereClause += ' AND (ht.title LIKE ? OR ht.description LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term);
    }

    // Determine sort order
    let orderBy = 'ORDER BY ht.status = "completed", ht.due_date IS NULL, ht.due_date ASC, ht.id DESC';
    if (sort === 'due_date_desc') {
      orderBy = 'ORDER BY ht.due_date DESC, ht.id DESC';
    } else if (sort === 'priority_desc') {
      orderBy = `ORDER BY FIELD(ht.priority, 'urgent', 'high', 'medium', 'low'), ht.due_date ASC`;
    } else if (sort === 'created_at_desc') {
      orderBy = 'ORDER BY ht.created_at DESC';
    } else if (sort === 'completed_at_desc') {
      orderBy = 'ORDER BY ht.completed_at DESC';
    }

    // Count query
    const [countResult] = await pool.execute(
      `SELECT COUNT(*) AS total FROM household_tasks ht ${whereClause}`,
      params
    );
    const totalRecords = countResult[0].total;

    // Fetch tasks with creator, completer, and comments count
    const [tasks] = await pool.execute(
      `SELECT 
        ht.*,
        u_creator.name AS created_by_name,
        u_completer.name AS completed_by_name,
        (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = ht.id) AS comments_count
      FROM household_tasks ht
      JOIN users u_creator ON ht.created_by = u_creator.id
      LEFT JOIN users u_completer ON ht.completed_by = u_completer.id
      ${whereClause}
      ${orderBy}
      LIMIT ${limitNum} OFFSET ${offset}`,
      params
    );

    if (tasks.length === 0) {
      return res.status(200).json({
        success: true,
        data: [],
        pagination: {
          total: totalRecords,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(totalRecords / limitNum) || 1
        }
      });
    }

    // Fetch assignments for all tasks on this page
    const taskIds = tasks.map((t) => t.id);
    const placeholders = taskIds.map(() => '?').join(',');
    const [assignments] = await pool.execute(
      `SELECT ta.task_id, u.id AS user_id, u.name, u.email
       FROM task_assignments ta
       JOIN users u ON ta.user_id = u.id
       WHERE ta.task_id IN (${placeholders})`,
      taskIds
    );

    // Group assignments by task_id
    const assignmentsByTaskId = {};
    for (const a of assignments) {
      if (!assignmentsByTaskId[a.task_id]) {
        assignmentsByTaskId[a.task_id] = [];
      }
      assignmentsByTaskId[a.task_id].push({
        user_id: a.user_id,
        name: a.name,
        email: a.email
      });
    }

    const today = getTodayString();
    const formattedTasks = tasks.map((t) => ({
      ...t,
      is_overdue:
        ['pending', 'in_progress'].includes(t.status) &&
        t.due_date &&
        formatDateYYYYMMDD(t.due_date) < today,
      assigned_members: assignmentsByTaskId[t.id] || []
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
    console.error('[List Household Tasks Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list household tasks'
    });
  }
};

/**
 * 3. Get task details with comments, assignees, and reminders
 * GET /api/households/:householdId/tasks/:taskId
 */
export const getTaskDetails = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;

    const [tasks] = await pool.execute(
      `SELECT 
        ht.*,
        u_creator.name AS created_by_name,
        u_completer.name AS completed_by_name
      FROM household_tasks ht
      JOIN users u_creator ON ht.created_by = u_creator.id
      LEFT JOIN users u_completer ON ht.completed_by = u_completer.id
      WHERE ht.id = ? AND ht.household_id = ?`,
      [taskId, householdId]
    );

    if (tasks.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Household task not found in this household'
      });
    }

    const task = tasks[0];

    // Assigned members
    const [assignments] = await pool.execute(
      `SELECT ta.id AS assignment_id, ta.assigned_at, u.id AS user_id, u.name, u.email,
              u_assigner.name AS assigned_by_name
       FROM task_assignments ta
       JOIN users u ON ta.user_id = u.id
       JOIN users u_assigner ON ta.assigned_by = u_assigner.id
       WHERE ta.task_id = ?
       ORDER BY ta.assigned_at ASC`,
      [taskId]
    );

    // Comments
    const [comments] = await pool.execute(
      `SELECT tc.id, tc.comment, tc.created_at, tc.updated_at,
              u.id AS user_id, u.name AS user_name, u.email AS user_email
       FROM task_comments tc
       JOIN users u ON tc.user_id = u.id
       WHERE tc.task_id = ?
       ORDER BY tc.created_at ASC`,
      [taskId]
    );

    // Linked reminders
    const [reminders] = await pool.execute(
      `SELECT r.*, u.name AS created_by_name
       FROM reminders r
       JOIN users u ON r.created_by = u.id
       WHERE r.task_id = ? AND r.household_id = ?
       ORDER BY r.reminder_date ASC`,
      [taskId, householdId]
    );

    const today = getTodayString();
    task.is_overdue =
      ['pending', 'in_progress'].includes(task.status) &&
      task.due_date &&
      formatDateYYYYMMDD(task.due_date) < today;
    task.assigned_members = assignments;
    task.comments = comments;
    task.reminders = reminders;

    return res.status(200).json({
      success: true,
      data: task
    });
  } catch (error) {
    console.error('[Get Task Details Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve task details'
    });
  }
};

/**
 * 4. Update household task
 * PATCH /api/households/:householdId/tasks/:taskId
 */
export const updateTask = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;
    const {
      title,
      description,
      status,
      priority,
      due_date,
      assigned_user_ids
    } = req.body;

    const [existing] = await connection.execute(
      'SELECT * FROM household_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Household task not found in this household'
      });
    }

    const current = existing[0];
    let newTitle = current.title;
    let newDescription = current.description;
    let newPriority = current.priority;
    let newStatus = current.status;
    let newDueDate = current.due_date;
    let newCompletedAt = current.completed_at;
    let newCompletedBy = current.completed_by;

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

    if (due_date !== undefined) {
      newDueDate = due_date ? formatDateYYYYMMDD(due_date) : null;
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

      // Completion & Reopening lifecycle
      if (newStatus === 'completed') {
        newCompletedAt = new Date();
        newCompletedBy = req.user.id;
      } else if (current.status === 'completed') {
        // Task reopened from completed to pending/in_progress/cancelled
        newCompletedAt = null;
        newCompletedBy = null;
      }
    }

    await connection.beginTransaction();

    await connection.execute(
      `UPDATE household_tasks
       SET title = ?,
           description = ?,
           status = ?,
           priority = ?,
           due_date = ?,
           completed_at = ?,
           completed_by = ?,
           updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        newTitle,
        newDescription,
        newStatus,
        newPriority,
        newDueDate,
        newCompletedAt,
        newCompletedBy,
        taskId,
        householdId
      ]
    );

    // Sync assignments if assigned_user_ids is explicitly provided
    if (Array.isArray(assigned_user_ids)) {
      const uniqueUserIds = [...new Set(assigned_user_ids.map(String))];

      // Validate all users belong to household
      for (const uid of uniqueUserIds) {
        const [mem] = await connection.execute(
          'SELECT id FROM household_members WHERE household_id = ? AND user_id = ?',
          [householdId, uid]
        );
        if (mem.length === 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `User '${uid}' is not a member of this household`
          });
        }
      }

      // Remove assignments not in new array
      if (uniqueUserIds.length === 0) {
        await connection.execute('DELETE FROM task_assignments WHERE task_id = ?', [taskId]);
      } else {
        const placeholders = uniqueUserIds.map(() => '?').join(',');
        await connection.execute(
          `DELETE FROM task_assignments WHERE task_id = ? AND user_id NOT IN (${placeholders})`,
          [taskId, ...uniqueUserIds]
        );

        // Add assignments not currently assigned
        for (const uid of uniqueUserIds) {
          await connection.execute(
            `INSERT IGNORE INTO task_assignments (task_id, user_id, assigned_by, assigned_at)
             VALUES (?, ?, ?, NOW())`,
            [taskId, uid, req.user.id]
          );
        }
      }
    }

    await connection.commit();

    // Fetch updated task with assignees
    const [updated] = await pool.execute(
      `SELECT ht.*, u_creator.name AS created_by_name, u_completer.name AS completed_by_name
       FROM household_tasks ht
       JOIN users u_creator ON ht.created_by = u_creator.id
       LEFT JOIN users u_completer ON ht.completed_by = u_completer.id
       WHERE ht.id = ?`,
      [taskId]
    );

    const [assignments] = await pool.execute(
      `SELECT ta.user_id, u.name, u.email
       FROM task_assignments ta
       JOIN users u ON ta.user_id = u.id
       WHERE ta.task_id = ?`,
      [taskId]
    );

    const task = updated[0];
    const today = getTodayString();
    task.is_overdue =
      ['pending', 'in_progress'].includes(task.status) &&
      task.due_date &&
      formatDateYYYYMMDD(task.due_date) < today;
    task.assigned_members = assignments;

    return res.status(200).json({
      success: true,
      message: 'Household task updated successfully',
      data: task
    });
  } catch (error) {
    await connection.rollback();
    console.error('[Update Household Task Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update household task'
    });
  } finally {
    connection.release();
  }
};

/**
 * 5. Delete household task
 * DELETE /api/households/:householdId/tasks/:taskId
 */
export const deleteTask = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id, created_by FROM household_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Household task not found in this household'
      });
    }

    const task = existing[0];
    const isOwnerOrAdmin = ['owner', 'admin'].includes(req.membership.role.toLowerCase());
    const isCreator = String(task.created_by) === String(req.user.id);

    if (!isOwnerOrAdmin && !isCreator) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the task creator, admin or owner can delete this task'
      });
    }

    // Cascades assignments and comments via MySQL Foreign Keys
    await pool.execute(
      'DELETE FROM household_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    return res.status(200).json({
      success: true,
      message: 'Household task deleted successfully'
    });
  } catch (error) {
    console.error('[Delete Household Task Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete household task'
    });
  }
};
