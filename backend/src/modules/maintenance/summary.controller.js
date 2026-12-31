import { pool } from '../../config/database.js';
import { formatDateYYYYMMDD, getTodayString } from './maintenance.utils.js';

/**
 * 26. Get maintenance & repairs dashboard summary
 * GET /api/households/:householdId/maintenance/summary
 */
export const getMaintenanceSummary = async (req, res) => {
  try {
    const householdId = req.household.id;
    const today = getTodayString();

    // 1. Upcoming maintenance tasks (limit 6)
    const [upcomingTasks] = await pool.execute(
      `SELECT 
        mt.*,
        a.name AS appliance_name,
        u_assign.name AS assigned_to_name
      FROM maintenance_tasks mt
      LEFT JOIN appliances a ON mt.appliance_id = a.id
      LEFT JOIN users u_assign ON mt.assigned_to = u_assign.id
      WHERE mt.household_id = ? 
        AND mt.status IN ('pending', 'in_progress')
        AND mt.scheduled_date >= CURDATE()
      ORDER BY mt.scheduled_date ASC
      LIMIT 6`,
      [householdId]
    );

    // 2. Overdue maintenance tasks
    const [overdueTasks] = await pool.execute(
      `SELECT 
        mt.*,
        a.name AS appliance_name,
        u_assign.name AS assigned_to_name
      FROM maintenance_tasks mt
      LEFT JOIN appliances a ON mt.appliance_id = a.id
      LEFT JOIN users u_assign ON mt.assigned_to = u_assign.id
      WHERE mt.household_id = ? 
        AND mt.status IN ('pending', 'in_progress')
        AND mt.scheduled_date < CURDATE()
      ORDER BY mt.scheduled_date ASC
      LIMIT 10`,
      [householdId]
    );

    // 3. Open repair requests (status in 'open', 'assigned', 'quoted')
    const [openRepairs] = await pool.execute(
      `SELECT 
        rr.*,
        a.name AS appliance_name,
        sp.name AS service_provider_name,
        (SELECT COUNT(*) FROM repair_quotes rq WHERE rq.repair_request_id = rr.id) AS quotes_count
      FROM repair_requests rr
      LEFT JOIN appliances a ON rr.appliance_id = a.id
      LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
      WHERE rr.household_id = ? 
        AND rr.status IN ('open', 'assigned', 'quoted')
      ORDER BY FIELD(rr.priority, 'urgent', 'high', 'medium', 'low'), rr.reported_date DESC
      LIMIT 6`,
      [householdId]
    );

    // 4. In-progress repairs (status in 'approved', 'in_progress')
    const [inProgressRepairs] = await pool.execute(
      `SELECT 
        rr.*,
        a.name AS appliance_name,
        sp.name AS service_provider_name
      FROM repair_requests rr
      LEFT JOIN appliances a ON rr.appliance_id = a.id
      LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
      WHERE rr.household_id = ? 
        AND rr.status IN ('approved', 'in_progress')
      ORDER BY rr.scheduled_date ASC, rr.reported_date DESC
      LIMIT 6`,
      [householdId]
    );

    // 5. Recently completed repairs
    const [recentCompletedRepairs] = await pool.execute(
      `SELECT 
        rr.*,
        a.name AS appliance_name,
        sp.name AS service_provider_name,
        (SELECT COUNT(*) FROM appliance_service_history ash WHERE ash.repair_request_id = rr.id) AS is_synced_to_service_history
      FROM repair_requests rr
      LEFT JOIN appliances a ON rr.appliance_id = a.id
      LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
      WHERE rr.household_id = ? 
        AND rr.status = 'completed'
      ORDER BY rr.completed_date DESC, rr.updated_at DESC
      LIMIT 5`,
      [householdId]
    );

    // 6. Aggregated metrics
    const [taskMetrics] = await pool.execute(
      `SELECT 
        COUNT(*) AS total_tasks,
        SUM(CASE WHEN status = 'pending' AND scheduled_date >= CURDATE() THEN 1 ELSE 0 END) AS pending_upcoming_count,
        SUM(CASE WHEN status IN ('pending', 'in_progress') AND scheduled_date < CURDATE() THEN 1 ELSE 0 END) AS overdue_count,
        SUM(CASE WHEN status = 'in_progress' AND scheduled_date >= CURDATE() THEN 1 ELSE 0 END) AS in_progress_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count
      FROM maintenance_tasks
      WHERE household_id = ?`,
      [householdId]
    );

    const [repairMetrics] = await pool.execute(
      `SELECT 
        COUNT(*) AS total_repairs,
        SUM(CASE WHEN status IN ('open', 'assigned', 'quoted') THEN 1 ELSE 0 END) AS open_repairs_count,
        SUM(CASE WHEN status IN ('approved', 'in_progress') THEN 1 ELSE 0 END) AS in_progress_repairs_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_repairs_count,
        COALESCE(SUM(actual_cost), 0) AS total_repair_spend
      FROM repair_requests
      WHERE household_id = ?`,
      [householdId]
    );

    const [scheduleCountResult] = await pool.execute(
      'SELECT COUNT(*) AS active_schedules_count FROM maintenance_schedules WHERE household_id = ? AND is_active = TRUE',
      [householdId]
    );

    const [providerCountResult] = await pool.execute(
      'SELECT COUNT(*) AS total_providers_count FROM service_providers WHERE household_id = ?',
      [householdId]
    );

    const tm = taskMetrics[0] || {};
    const rm = repairMetrics[0] || {};

    return res.status(200).json({
      success: true,
      data: {
        metrics: {
          totalTasks: parseInt(tm.total_tasks || 0, 10),
          upcomingTasksCount: parseInt(tm.pending_upcoming_count || 0, 10) + parseInt(tm.in_progress_count || 0, 10),
          overdueTasksCount: parseInt(tm.overdue_count || 0, 10),
          completedTasksCount: parseInt(tm.completed_count || 0, 10),
          openRepairsCount: parseInt(rm.open_repairs_count || 0, 10),
          inProgressRepairsCount: parseInt(rm.in_progress_repairs_count || 0, 10),
          completedRepairsCount: parseInt(rm.completed_repairs_count || 0, 10),
          totalRepairSpend: parseFloat(rm.total_repair_spend || 0).toFixed(2),
          activeSchedulesCount: parseInt(scheduleCountResult[0]?.active_schedules_count || 0, 10),
          totalProvidersCount: parseInt(providerCountResult[0]?.total_providers_count || 0, 10)
        },
        upcomingTasks,
        overdueTasks,
        openRepairs,
        inProgressRepairs,
        recentCompletedRepairs: recentCompletedRepairs.map(r => ({
          ...r,
          is_synced_to_service_history: Boolean(r.is_synced_to_service_history > 0)
        }))
      }
    });
  } catch (error) {
    console.error('[Get Maintenance Summary Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve maintenance summary'
    });
  }
};
