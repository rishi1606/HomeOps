import { pool } from '../../config/database.js';

/**
 * 8. Add a comment to a task
 * POST /api/households/:householdId/tasks/:taskId/comments
 */
export const addComment = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;
    const { comment } = req.body;

    if (!comment || !comment.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Comment text cannot be empty'
      });
    }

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

    const [insertResult] = await pool.execute(
      `INSERT INTO task_comments (task_id, user_id, comment, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())`,
      [taskId, req.user.id, comment.trim()]
    );

    const [comments] = await pool.execute(
      `SELECT tc.id, tc.comment, tc.created_at, tc.updated_at,
              u.id AS user_id, u.name AS user_name, u.email AS user_email
       FROM task_comments tc
       JOIN users u ON tc.user_id = u.id
       WHERE tc.id = ?`,
      [insertResult.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Comment added successfully',
      data: comments[0]
    });
  } catch (error) {
    console.error('[Add Comment Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to add comment'
    });
  }
};

/**
 * 9. List comments for a task
 * GET /api/households/:householdId/tasks/:taskId/comments
 */
export const listComments = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId } = req.params;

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

    const [comments] = await pool.execute(
      `SELECT tc.id, tc.comment, tc.created_at, tc.updated_at,
              u.id AS user_id, u.name AS user_name, u.email AS user_email
       FROM task_comments tc
       JOIN users u ON tc.user_id = u.id
       WHERE tc.task_id = ?
       ORDER BY tc.created_at ASC`,
      [taskId]
    );

    return res.status(200).json({
      success: true,
      data: comments
    });
  } catch (error) {
    console.error('[List Comments Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list task comments'
    });
  }
};

/**
 * 10. Delete a task comment
 * DELETE /api/households/:householdId/tasks/:taskId/comments/:commentId
 */
export const deleteComment = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { taskId, commentId } = req.params;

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
      'SELECT id, user_id FROM task_comments WHERE id = ? AND task_id = ?',
      [commentId, taskId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found for this task'
      });
    }

    const comment = existing[0];
    const isAuthor = String(comment.user_id) === String(req.user.id);
    const isOwnerOrAdmin = ['owner', 'admin'].includes(req.membership.role.toLowerCase());

    if (!isAuthor && !isOwnerOrAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only delete your own comments unless you are an admin or owner'
      });
    }

    await pool.execute(
      'DELETE FROM task_comments WHERE id = ? AND task_id = ?',
      [commentId, taskId]
    );

    return res.status(200).json({
      success: true,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    console.error('[Delete Comment Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete comment'
    });
  }
};
