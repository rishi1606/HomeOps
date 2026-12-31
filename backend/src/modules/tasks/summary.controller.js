import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, getTodayString } from './task.utils.js';

/**
 * 16. Get household tasks & reminders dashboard summary
 * GET /api/households/:householdId/tasks/summary
 */
export const getTaskSummary = async (req, res) => {
  try {
    const householdId = req.household.id;
    const today = getTodayString();

    // 1. Task metrics
    const [metricsRows] = await pool.execute(
      `SELECT 
        COUNT(*) AS total_tasks,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
        SUM(CASE WHEN status IN ('pending', 'in_progress') AND due_date IS NOT NULL AND due_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_count,
        SUM(CASE WHEN priority = 'urgent' AND status != 'completed' THEN 1 ELSE 0 END) AS urgent_open_count,
        SUM(CASE WHEN priority = 'high' AND status != 'completed' THEN 1 ELSE 0 END) AS high_open_count
      FROM household_tasks
      WHERE household_id = ?`,
      [householdId]
    );

    const m = metricsRows[0] || {};
    const total = parseInt(m.total_tasks || 0, 10);
    const completed = parseInt(m.completed_count || 0, 10);
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    // 2. Overdue tasks list (limit 5)
    const [overdueTasks] = await pool.execute(
      `SELECT 
        ht.*,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM task_assignments ta WHERE ta.task_id = ht.id) AS assignees_count
      FROM household_tasks ht
      JOIN users u ON ht.created_by = u.id
      WHERE ht.household_id = ?
        AND ht.status IN ('pending', 'in_progress')
        AND ht.due_date IS NOT NULL
        AND ht.due_date < CURDATE()
      ORDER BY ht.due_date ASC, ht.id DESC
      LIMIT 5`,
      [householdId]
    );

    // 3. Upcoming tasks (due in next 7 days, limit 6)
    const [upcomingTasks] = await pool.execute(
      `SELECT 
        ht.*,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM task_assignments ta WHERE ta.task_id = ht.id) AS assignees_count
      FROM household_tasks ht
      JOIN users u ON ht.created_by = u.id
      WHERE ht.household_id = ?
        AND ht.status IN ('pending', 'in_progress')
        AND ht.due_date IS NOT NULL
        AND ht.due_date >= CURDATE()
        AND ht.due_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
      ORDER BY ht.due_date ASC
      LIMIT 6`,
      [householdId]
    );

    // 4. Active & upcoming reminders (limit 5)
    const [activeReminders] = await pool.execute(
      `SELECT r.*, ht.title AS task_title
       FROM reminders r
       LEFT JOIN household_tasks ht ON r.task_id = ht.id
       WHERE r.household_id = ? AND r.status = 'pending'
       ORDER BY r.reminder_date ASC
       LIMIT 5`,
      [householdId]
    );

    const [reminderCountResult] = await pool.execute(
      `SELECT 
        COUNT(*) AS total_reminders,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_reminders_count,
        SUM(CASE WHEN status = 'pending' AND reminder_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_reminders_count
       FROM reminders
       WHERE household_id = ?`,
      [householdId]
    );

    const rc = reminderCountResult[0] || {};

    return res.status(200).json({
      success: true,
      data: {
        metrics: {
          totalTasks: total,
          pendingCount: parseInt(m.pending_count || 0, 10),
          inProgressCount: parseInt(m.in_progress_count || 0, 10),
          completedCount: completed,
          overdueCount: parseInt(m.overdue_count || 0, 10),
          urgentOpenCount: parseInt(m.urgent_open_count || 0, 10),
          highOpenCount: parseInt(m.high_open_count || 0, 10),
          completionRatePercent: completionRate,
          pendingRemindersCount: parseInt(rc.pending_reminders_count || 0, 10),
          overdueRemindersCount: parseInt(rc.overdue_reminders_count || 0, 10)
        },
        overdueTasks: overdueTasks.map(t => ({ ...t, is_overdue: true })),
        upcomingTasks: upcomingTasks.map(t => ({ ...t, is_overdue: false })),
        activeReminders: activeReminders.map(r => ({
          ...r,
          is_overdue: r.status === 'pending' && formatDateYYYYMMDD(r.reminder_date) < today
        }))
      }
    });
  } catch (error) {
    console.error('[Get Task Summary Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve task summary'
    });
  }
};
