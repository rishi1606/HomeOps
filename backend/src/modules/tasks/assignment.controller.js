import { pool } from '../../config/database.js';

/**
 * 6. Assign member(s) to a task
 * POST /api/households/:householdId/tasks/:taskId/assignments
 * Supports assigning single user_id or array of user_ids.
 * Enforces household membership and rejects duplicate assignments.
 */
export const assignMember = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;
    const { user_id, user_ids } = req.body;

    // Verify task belongs to household
    const [tasks] = await pool.execute(
      'SELECT id, title FROM household_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    if (tasks.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Household task not found in this household'
      });
    }

    const targetUserIds = user_ids && Array.isArray(user_ids)
      ? user_ids
      : user_id ? [user_id] : [];

    if (targetUserIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one user ID is required for assignment'
      });
    }

    // Verify each user belongs to the household
    for (const uid of targetUserIds) {
      const [members] = await pool.execute(
        'SELECT u.id, u.name, u.email FROM household_members hm JOIN users u ON hm.user_id = u.id WHERE hm.household_id = ? AND hm.user_id = ?',
        [householdId, uid]
      );

      if (members.length === 0) {
        return res.status(400).json({
          success: false,
          message: `User '${uid}' is not a member of this household`
        });
      }

      // Check duplicate assignment
      const [existing] = await pool.execute(
        'SELECT id FROM task_assignments WHERE task_id = ? AND user_id = ?',
        [taskId, uid]
      );

      if (existing.length > 0) {
        return res.status(409).json({
          success: false,
          message: `User is already assigned to this task`
        });
      }

      await pool.execute(
        `INSERT INTO task_assignments (task_id, user_id, assigned_by, assigned_at)
         VALUES (?, ?, ?, NOW())`,
        [taskId, uid, req.user.id]
      );
    }

    // Retrieve updated assignments
    const [assigned] = await pool.execute(
      `SELECT ta.id AS assignment_id, ta.assigned_at, u.id AS user_id, u.name, u.email
       FROM task_assignments ta
       JOIN users u ON ta.user_id = u.id
       WHERE ta.task_id = ?`,
      [taskId]
    );

    return res.status(201).json({
      success: true,
      message: 'Member(s) assigned to task successfully',
      data: assigned
    });
  } catch (error) {
    console.error('[Assign Member Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to assign member to task'
    });
  }
};

/**
 * 7. Remove an assignment from a task
 * DELETE /api/households/:householdId/tasks/:taskId/assignments/:userId
 */
export const removeAssignment = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId, userId } = req.params;

    // Verify task belongs to household
    const [tasks] = await pool.execute(
      'SELECT id FROM household_tasks WHERE id = ? AND household_id = ?',
      [taskId, householdId]
    );

    if (tasks.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Household task not found in this household'
      });
    }

    const [existing] = await pool.execute(
      'SELECT id FROM task_assignments WHERE task_id = ? AND user_id = ?',
      [taskId, userId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found for this task'
      });
    }

    await pool.execute(
      'DELETE FROM task_assignments WHERE task_id = ? AND user_id = ?',
      [taskId, userId]
    );

    return res.status(200).json({
      success: true,
      message: 'Member assignment removed from task successfully'
    });
  } catch (error) {
    console.error('[Remove Assignment Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to remove member assignment'
    });
  }
};
