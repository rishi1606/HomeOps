import { pool } from '../../config/database.js';

/**
 * ============================================================================
 * HOUSEHOLD DASHBOARD CONTROLLER
 * Aggregates real backend data across all modules for the executive overview.
 * 100% Real Database Queries - Zero Mock Data.
 * ============================================================================
 */

export const getHouseholdDashboardOverview = async (req, res) => {
  const { householdId } = req.params;
  const userId = req.user.id;

  try {
    const today = new Date().toISOString().split('T')[0];

    // 1. APPLIANCES METRICS
    const [applianceStats] = await pool.execute(
      `SELECT 
        COUNT(*) as total_appliances,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_appliances,
        SUM(CASE WHEN status = 'under_repair' THEN 1 ELSE 0 END) as under_repair_appliances
       FROM appliances WHERE household_id = ?`,
      [householdId]
    );

    const [expiringWarranties] = await pool.execute(
      `SELECT COUNT(DISTINCT a.id) as expiring_soon_count
       FROM appliances a
       JOIN appliance_warranties w ON a.id = w.appliance_id
       WHERE a.household_id = ?
         AND w.end_date >= CURDATE()
         AND w.end_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
      [householdId]
    );

    // 2. FINANCIAL METRICS
    // Current month expenses
    const [expenseStats] = await pool.execute(
      `SELECT COALESCE(SUM(amount), 0) as monthly_expenses, COUNT(*) as monthly_expenses_count
       FROM household_expenses
       WHERE household_id = ?
         AND YEAR(expense_date) = YEAR(CURDATE())
         AND MONTH(expense_date) = MONTH(CURDATE())`,
      [householdId]
    );

    // Unpaid bills count and total unpaid amount
    const [billStats] = await pool.execute(
      `SELECT 
        COUNT(*) as total_bills_count,
        COALESCE(SUM(CASE WHEN status != 'paid' AND status != 'cancelled' THEN amount ELSE 0 END), 0) as total_unpaid_amount,
        COALESCE(SUM(CASE WHEN status != 'paid' AND status != 'cancelled' THEN 1 ELSE 0 END), 0) as unpaid_bills_count
       FROM bills
       WHERE household_id = ?`,
      [householdId]
    );

    // Upcoming unpaid bills
    const [upcomingBills] = await pool.execute(
      `SELECT b.id, b.title, b.amount, b.due_date, b.status, bc.name as category_name,
              COALESCE((SELECT SUM(amount_paid) FROM bill_payments WHERE bill_id = b.id), 0) as total_paid
       FROM bills b
       LEFT JOIN bill_categories bc ON b.category_id = bc.id
       WHERE b.household_id = ? AND b.status != 'paid' AND b.status != 'cancelled'
       ORDER BY b.due_date ASC
       LIMIT 5`,
      [householdId]
    );

    const formattedUpcomingBills = upcomingBills.map(b => {
      const amount = parseFloat(b.amount);
      const totalPaid = parseFloat(b.total_paid);
      const outstanding = Math.max(0, amount - totalPaid);
      return {
        id: b.id,
        title: b.title,
        amount,
        total_paid: totalPaid,
        outstanding_amount: Math.round(outstanding * 100) / 100,
        due_date: b.due_date ? b.due_date.toISOString().split('T')[0] : null,
        status: b.status,
        category: b.category_name || 'General'
      };
    });

    // 3. MAINTENANCE & REPAIRS METRICS
    const [maintenanceStats] = await pool.execute(
      `SELECT 
        COUNT(*) as total_tasks,
        SUM(CASE WHEN status IN ('pending', 'in_progress') AND scheduled_date >= CURDATE() THEN 1 ELSE 0 END) as upcoming_count,
        SUM(CASE WHEN status IN ('pending', 'in_progress') AND scheduled_date < CURDATE() THEN 1 ELSE 0 END) as overdue_count
       FROM maintenance_tasks
       WHERE household_id = ?`,
      [householdId]
    );

    const [repairStats] = await pool.execute(
      `SELECT 
        COUNT(*) as total_repairs,
        SUM(CASE WHEN status NOT IN ('completed', 'cancelled') THEN 1 ELSE 0 END) as open_repairs_count
       FROM repair_requests
       WHERE household_id = ?`,
      [householdId]
    );

    // Upcoming maintenance tasks
    const [upcomingMaintenance] = await pool.execute(
      `SELECT mt.id, mt.title, mt.priority, mt.status, mt.scheduled_date, a.name as appliance_name
       FROM maintenance_tasks mt
       LEFT JOIN appliances a ON mt.appliance_id = a.id
       WHERE mt.household_id = ?
         AND mt.status IN ('pending', 'in_progress')
         AND mt.scheduled_date >= CURDATE()
       ORDER BY mt.scheduled_date ASC
       LIMIT 5`,
      [householdId]
    );

    // Overdue maintenance tasks
    const [overdueMaintenance] = await pool.execute(
      `SELECT mt.id, mt.title, mt.priority, mt.status, mt.scheduled_date, a.name as appliance_name
       FROM maintenance_tasks mt
       LEFT JOIN appliances a ON mt.appliance_id = a.id
       WHERE mt.household_id = ?
         AND mt.status IN ('pending', 'in_progress')
         AND mt.scheduled_date < CURDATE()
       ORDER BY mt.scheduled_date ASC
       LIMIT 5`,
      [householdId]
    );

    // Recent open repair requests
    const [recentRepairs] = await pool.execute(
      `SELECT rr.id, rr.title, rr.priority, rr.status, rr.estimated_cost, rr.created_at,
              a.name as appliance_name, sp.name as provider_name
       FROM repair_requests rr
       LEFT JOIN appliances a ON rr.appliance_id = a.id
       LEFT JOIN service_providers sp ON rr.service_provider_id = sp.id
       WHERE rr.household_id = ?
         AND rr.status NOT IN ('completed', 'cancelled')
       ORDER BY rr.created_at DESC
       LIMIT 5`,
      [householdId]
    );

    // 4. TASKS & REMINDERS METRICS
    const [taskStats] = await pool.execute(
      `SELECT 
        COUNT(*) as total_tasks,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_count,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count,
        SUM(CASE WHEN status IN ('pending', 'in_progress') AND due_date IS NOT NULL AND due_date < CURDATE() THEN 1 ELSE 0 END) as overdue_count
       FROM household_tasks
       WHERE household_id = ?`,
      [householdId]
    );

    // Tasks assigned to current user
    const [assignedToMe] = await pool.execute(
      `SELECT ht.id, ht.title, ht.priority, ht.status, ht.due_date
       FROM household_tasks ht
       JOIN task_assignments ta ON ht.id = ta.task_id
       WHERE ht.household_id = ?
         AND ta.user_id = ?
         AND ht.status IN ('pending', 'in_progress')
       ORDER BY ht.due_date ASC, ht.created_at DESC
       LIMIT 5`,
      [householdId, userId]
    );

    // Upcoming reminders
    const [upcomingReminders] = await pool.execute(
      `SELECT r.id, r.title, r.reminder_date, r.status, ht.title as task_title
       FROM reminders r
       LEFT JOIN household_tasks ht ON r.task_id = ht.id
       WHERE r.household_id = ?
         AND r.status = 'pending'
       ORDER BY r.reminder_date ASC
       LIMIT 5`,
      [householdId]
    );

    const formattedReminders = upcomingReminders.map(r => ({
      id: r.id,
      title: r.title,
      reminder_date: r.reminder_date ? r.reminder_date.toISOString().split('T')[0] : null,
      status: r.status,
      task_title: r.task_title || null,
      is_overdue: r.reminder_date && (r.reminder_date.toISOString().split('T')[0] < today)
    }));

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          total_appliances: Number(applianceStats[0].total_appliances || 0),
          active_appliances: Number(applianceStats[0].active_appliances || 0),
          expiring_warranties_count: Number(expiringWarranties[0].expiring_soon_count || 0),
          monthly_expenses: parseFloat(expenseStats[0].monthly_expenses || 0),
          unpaid_bills_count: Number(billStats[0].unpaid_bills_count || 0),
          total_unpaid_bills_amount: parseFloat(billStats[0].total_unpaid_amount || 0),
          upcoming_maintenance_count: Number(maintenanceStats[0].upcoming_count || 0),
          overdue_maintenance_count: Number(maintenanceStats[0].overdue_count || 0),
          open_repairs_count: Number(repairStats[0].open_repairs_count || 0),
          pending_tasks_count: Number(taskStats[0].pending_count || 0) + Number(taskStats[0].in_progress_count || 0),
          overdue_tasks_count: Number(taskStats[0].overdue_count || 0)
        },
        upcoming_bills: formattedUpcomingBills,
        upcoming_maintenance: upcomingMaintenance.map(m => ({
          id: m.id,
          title: m.title,
          priority: m.priority,
          status: m.status,
          scheduled_date: m.scheduled_date ? m.scheduled_date.toISOString().split('T')[0] : null,
          appliance_name: m.appliance_name
        })),
        overdue_maintenance: overdueMaintenance.map(m => ({
          id: m.id,
          title: m.title,
          priority: m.priority,
          status: m.status,
          scheduled_date: m.scheduled_date ? m.scheduled_date.toISOString().split('T')[0] : null,
          appliance_name: m.appliance_name
        })),
        recent_repairs: recentRepairs.map(r => ({
          id: r.id,
          title: r.title,
          priority: r.priority,
          status: r.status,
          estimated_cost: r.estimated_cost ? parseFloat(r.estimated_cost) : null,
          appliance_name: r.appliance_name,
          provider_name: r.provider_name
        })),
        assigned_to_me_tasks: assignedToMe.map(t => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          status: t.status,
          due_date: t.due_date ? t.due_date.toISOString().split('T')[0] : null
        })),
        upcoming_reminders: formattedReminders
      }
    });
  } catch (error) {
    console.error('[Dashboard Overview Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve household dashboard overview'
    });
  }
};
