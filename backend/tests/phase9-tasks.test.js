import http from 'http';
import app from '../src/app.js';
import { pool, closePool } from '../src/config/database.js';
import { initDatabaseSchema } from '../src/config/initDb.js';

const TEST_PORT = 5098;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}/api`;

let server = null;

const runTest = async (name, fn) => {
  try {
    process.stdout.write(`  • ${name} ... `);
    await fn();
    console.log('✅ PASSED');
    return true;
  } catch (error) {
    console.log(`❌ FAILED: ${error.message}`);
    console.error(error);
    return false;
  }
};

const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
};

const formatDate = (d) => d.toISOString().split('T')[0];

const addDays = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatDate(d);
};

const subDays = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatDate(d);
};

async function main() {
  console.log('\n======================================================');
  console.log('  HomeOps Phase 9: Tasks & Reminders Test Suite');
  console.log('======================================================\n');

  await initDatabaseSchema();

  // Clean database tables for fresh testing
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('TRUNCATE TABLE reminders');
    await connection.query('TRUNCATE TABLE task_comments');
    await connection.query('TRUNCATE TABLE task_assignments');
    await connection.query('TRUNCATE TABLE household_tasks');
    await connection.query('TRUNCATE TABLE repair_quotes');
    await connection.query('TRUNCATE TABLE repair_requests');
    await connection.query('TRUNCATE TABLE maintenance_tasks');
    await connection.query('TRUNCATE TABLE maintenance_schedules');
    await connection.query('TRUNCATE TABLE service_providers');
    await connection.query('TRUNCATE TABLE subscriptions');
    await connection.query('TRUNCATE TABLE household_expenses');
    await connection.query('TRUNCATE TABLE bill_payments');
    await connection.query('TRUNCATE TABLE bills');
    await connection.query('TRUNCATE TABLE documents');
    await connection.query('TRUNCATE TABLE appliance_service_history');
    await connection.query('TRUNCATE TABLE appliance_warranties');
    await connection.query('TRUNCATE TABLE appliances');
    await connection.query('TRUNCATE TABLE household_invitations');
    await connection.query('TRUNCATE TABLE household_members');
    await connection.query('TRUNCATE TABLE households');
    await connection.query('TRUNCATE TABLE user_sessions');
    await connection.query('TRUNCATE TABLE users');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    connection.release();
  }

  // Start HTTP server
  await new Promise((resolve) => {
    server = http.createServer(app).listen(TEST_PORT, () => {
      resolve();
    });
  });

  let rahulToken = '';
  let priyaToken = '';
  let amitToken = '';
  let snehaToken = '';

  let rahulHouseholdId = null;
  let priyaHouseholdId = null;

  let rahulUserId = null;
  let amitUserId = null;
  let snehaUserId = null;
  let priyaUserId = null;

  let createdTaskId = null;
  let overdueTaskId = null;
  let createdCommentId = null;
  let createdReminderId = null;

  const results = [];

  const registerUser = async (name, email, password = 'Password123') => {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.message || 'Registration failed');
    return { token: body.data.accessToken, id: body.data.user.id };
  };

  try {
    // ------------------------------------------------------------------------
    // SETUP: Users & Households
    // ------------------------------------------------------------------------
    // 1. Rahul (Owner)
    const rahul = await registerUser('Rahul Sharma', 'rahul.tasks@homeops.dev');
    rahulToken = rahul.token;
    rahulUserId = rahul.id;

    const rHomeRes = await fetch(`${BASE_URL}/households`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ name: "Rahul's Residence", address: 'Boulevard 42' })
    });
    const rHomeBody = await rHomeRes.json();
    rahulHouseholdId = rHomeBody.data.id;

    // 2. Priya (Separate household owner)
    const priya = await registerUser('Priya Patel', 'priya.tasks@homeops.dev');
    priyaToken = priya.token;
    priyaUserId = priya.id;

    const pHomeRes = await fetch(`${BASE_URL}/households`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${priyaToken}`
      },
      body: JSON.stringify({ name: "Priya's Villa", address: 'Orchid Avenue 12' })
    });
    const pHomeBody = await pHomeRes.json();
    priyaHouseholdId = pHomeBody.data.id;

    // 3. Amit (Invited as member in Rahul's household)
    const amit = await registerUser('Amit Verma', 'amit.tasks@homeops.dev');
    amitToken = amit.token;
    amitUserId = amit.id;

    const inviteResAmit = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ invitedEmail: 'amit.tasks@homeops.dev', role: 'member' })
    });
    const inviteDataAmit = await inviteResAmit.json();
    await fetch(`${BASE_URL}/invitations/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({ token: inviteDataAmit.data.invitationToken })
    });

    // 4. Sneha (Invited as second member in Rahul's household)
    const sneha = await registerUser('Sneha Rao', 'sneha.tasks@homeops.dev');
    snehaToken = sneha.token;
    snehaUserId = sneha.id;

    const inviteResSneha = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ invitedEmail: 'sneha.tasks@homeops.dev', role: 'member' })
    });
    const inviteDataSneha = await inviteResSneha.json();
    await fetch(`${BASE_URL}/invitations/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${snehaToken}`
      },
      body: JSON.stringify({ token: inviteDataSneha.data.invitationToken })
    });

    // ========================================================================
    // TEST 1: Task CRUD - Create Task with validation
    // ========================================================================
    results.push(await runTest('1. Create household task with due date & priority', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Deep clean refrigerator & kitchen pantry',
          description: 'Defrost freezer, wipe down glass shelves, check expiry dates on condiments',
          priority: 'high',
          due_date: addDays(4)
        })
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.id, 'Expected task ID');
      assert(body.data.status === 'pending', 'Expected default status pending');
      assert(body.data.priority === 'high', 'Expected priority high');
      assert(body.data.created_by === rahulUserId, 'Expected created_by to match Rahul');
      assert(body.data.completed_at === null, 'Expected completed_at null for pending task');
      createdTaskId = body.data.id;
    }));

    // ========================================================================
    // TEST 2: Assign multiple members to task
    // ========================================================================
    results.push(await runTest('2. Assign multiple household members to task', async () => {
      // Assign Amit and Sneha
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/assignments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          user_ids: [amitUserId, snehaUserId]
        })
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.length === 2, 'Expected 2 assigned members');
      const uids = body.data.map(a => a.user_id);
      assert(uids.includes(amitUserId), 'Expected Amit in assignments');
      assert(uids.includes(snehaUserId), 'Expected Sneha in assignments');
    }));

    // ========================================================================
    // TEST 3: Reject duplicate assignment & non-member assignment
    // ========================================================================
    results.push(await runTest('3. Reject duplicate assignment and non-member assignment', async () => {
      // 1. Try assigning Amit again (duplicate)
      const resDup = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/assignments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ user_id: amitUserId })
      });
      assert(resDup.status === 409, `Expected 409 Conflict for duplicate assignment, got ${resDup.status}`);

      // 2. Try assigning Priya (belongs to another household)
      const resNonMember = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/assignments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ user_id: priyaUserId })
      });
      assert(resNonMember.status === 400, `Expected 400 Bad Request for non-member assignment, got ${resNonMember.status}`);
    }));

    // ========================================================================
    // TEST 4: Remove assignment from task
    // ========================================================================
    results.push(await runTest('4. Remove assignment from task', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/assignments/${snehaUserId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      assert(res.status === 200, `Expected status 200, got ${res.status}`);

      // Verify task details now only has Amit assigned
      const checkRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const checkBody = await checkRes.json();
      assert(checkBody.data.assigned_members.length === 1, 'Expected 1 assigned member left');
      assert(checkBody.data.assigned_members[0].user_id === amitUserId, 'Expected remaining assignee to be Amit');
    }));

    // ========================================================================
    // TEST 5: Task completion lifecycle and completed_at recording
    // ========================================================================
    results.push(await runTest('5. Task completion lifecycle records completed_at and completed_by', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${amitToken}` // Member completes task
        },
        body: JSON.stringify({ status: 'completed' })
      });

      const body = await res.json();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);
      assert(body.data.status === 'completed', 'Expected status completed');
      assert(body.data.completed_at !== null, 'Expected completed_at timestamp to be set');
      assert(body.data.completed_by === amitUserId, 'Expected completed_by to match Amit');
    }));

    // ========================================================================
    // TEST 6: Reopening a completed task clears completed_at and completed_by
    // ========================================================================
    results.push(await runTest('6. Reopening completed task clears completed_at and completed_by', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ status: 'in_progress' })
      });

      const body = await res.json();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);
      assert(body.data.status === 'in_progress', 'Expected status in_progress');
      assert(body.data.completed_at === null, 'Expected completed_at cleared to null');
      assert(body.data.completed_by === null, 'Expected completed_by cleared to null');
    }));

    // ========================================================================
    // TEST 7: Dynamic overdue status derivation
    // ========================================================================
    results.push(await runTest('7. Dynamic overdue calculation based on due_date and status', async () => {
      // Create a task with due_date in the past
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Replace HVAC return air filter',
          priority: 'urgent',
          due_date: subDays(3) // 3 days overdue
        })
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.is_overdue === true, 'Expected is_overdue true');
      overdueTaskId = body.data.id;

      // Filter tasks by status=overdue
      const resList = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks?status=overdue`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const bodyList = await resList.json();
      assert(bodyList.data.some(t => t.id === overdueTaskId), 'Expected overdue task in filtered list');
    }));

    // ========================================================================
    // TEST 8: Task comments CRUD
    // ========================================================================
    results.push(await runTest('8. Add, list, and delete task comments', async () => {
      // 1. Amit comments
      const resComment = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${amitToken}`
        },
        body: JSON.stringify({
          comment: 'Freezer is completely defrosted. Buying new storage containers this evening.'
        })
      });
      const bodyComment = await resComment.json();
      assert(resComment.status === 201, `Expected status 201, got ${resComment.status}`);
      assert(bodyComment.data.user_name === 'Amit Verma', 'Expected author name Amit Verma');
      createdCommentId = bodyComment.data.id;

      // 2. List comments
      const resList = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/comments`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const bodyList = await resList.json();
      assert(bodyList.data.length >= 1, 'Expected at least 1 comment in list');

      // 3. Delete comment (by author)
      const resDelete = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/comments/${createdCommentId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${amitToken}` }
      });
      assert(resDelete.status === 200, `Expected status 200, got ${resDelete.status}`);
    }));

    // ========================================================================
    // TEST 9: Reminder CRUD
    // ========================================================================
    results.push(await runTest('9. Reminder creation, listing, updating, and completion', async () => {
      // 1. Create reminder linked to createdTaskId
      const resCreate = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/reminders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Remind Rahul to purchase organizer bins',
          reminder_date: addDays(2),
          reminder_time: '18:00',
          task_id: createdTaskId,
          notes: 'Prefer BPA-free plastic bins from neighborhood supermarket'
        })
      });
      const bodyCreate = await resCreate.json();
      assert(resCreate.status === 201, `Expected status 201, got ${resCreate.status}`);
      assert(bodyCreate.data.task_id === createdTaskId, 'Expected linked task_id');
      assert(bodyCreate.data.task_title !== undefined, 'Expected joined task_title');
      createdReminderId = bodyCreate.data.id;

      // 2. List reminders
      const resList = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/reminders`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const bodyList = await resList.json();
      assert(bodyList.data.length >= 1, 'Expected at least 1 reminder in list');

      // 3. Update reminder to completed
      const resUpdate = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/reminders/${createdReminderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ status: 'completed' })
      });
      const bodyUpdate = await resUpdate.json();
      assert(bodyUpdate.data.status === 'completed', 'Expected status completed');
    }));

    // ========================================================================
    // TEST 10: Task dashboard summary metrics & lists
    // ========================================================================
    results.push(await runTest('10. Task dashboard summary metrics and upcoming/overdue lists', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/summary`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });

      const body = await res.json();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);
      const data = body.data;

      assert(data.metrics.totalTasks >= 2, 'Expected totalTasks >= 2');
      assert(data.metrics.overdueCount >= 1, 'Expected overdueCount >= 1');
      assert(Array.isArray(data.overdueTasks), 'Expected overdueTasks array');
      assert(Array.isArray(data.upcomingTasks), 'Expected upcomingTasks array');
      assert(data.overdueTasks.some(t => t.id === overdueTaskId), 'Expected overdueTaskId in overdue list');
    }));

    // ========================================================================
    // TEST 11: Pagination, filtering and search
    // ========================================================================
    results.push(await runTest('11. Task pagination, sorting and keyword search', async () => {
      // Search for "refrigerator"
      const resSearch = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks?search=refrigerator`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const bodySearch = await resSearch.json();
      assert(bodySearch.data.length === 1, 'Expected exactly 1 task matching refrigerator');
      assert(bodySearch.data[0].id === createdTaskId, 'Expected matched task to be createdTaskId');

      // Filter by priority=urgent
      const resPriority = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks?priority=urgent`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const bodyPriority = await resPriority.json();
      assert(bodyPriority.data.length === 1, 'Expected exactly 1 urgent task');
      assert(bodyPriority.data[0].id === overdueTaskId, 'Expected matched task to be overdueTaskId');
    }));

    // ========================================================================
    // TEST 12: Cross-household IDOR protection (Isolation)
    // ========================================================================
    results.push(await runTest('12. Prevent cross-household access: Priya cannot view or mutate Rahul tasks', async () => {
      // 1. Priya attempts to view Rahul's tasks
      const resTasks = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(resTasks.status === 403, `Expected 403 Forbidden on Rahul tasks, got ${resTasks.status}`);

      // 2. Priya attempts to update Rahul's task
      const resMutate = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${priyaToken}`
        },
        body: JSON.stringify({ title: 'Hacked Title' })
      });
      assert(resMutate.status === 403, `Expected 403 Forbidden on Rahul task update, got ${resMutate.status}`);

      // 3. Priya attempts to view Rahul's reminders
      const resReminders = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/reminders`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(resReminders.status === 403, `Expected 403 Forbidden on Rahul reminders, got ${resReminders.status}`);

      // 4. Priya attempts to view Rahul's task summary
      const resSummary = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/summary`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(resSummary.status === 403, `Expected 403 Forbidden on Rahul summary, got ${resSummary.status}`);
    }));

    // ========================================================================
    // TEST 13: Clean deletion and cascade safety
    // ========================================================================
    results.push(await runTest('13. Clean task and reminder deletion with cascade cleanup', async () => {
      // Delete reminder
      const resRemDel = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/reminders/${createdReminderId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      assert(resRemDel.status === 200, `Expected 200 deleting reminder, got ${resRemDel.status}`);

      // Delete task (cascades assignments and comments)
      const resTaskDel = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      assert(resTaskDel.status === 200, `Expected 200 deleting task, got ${resTaskDel.status}`);

      // Verify task no longer exists (404)
      const checkDel = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      assert(checkDel.status === 404, `Expected 404 after deletion, got ${checkDel.status}`);
    }));

  } catch (err) {
    console.error('Fatal error in Phase 9 tests:', err);
  } finally {
    if (server) {
      await new Promise(r => server.close(r));
    }
    await closePool();
  }

  const passedCount = results.filter(Boolean).length;
  console.log('\n------------------------------------------------------');
  console.log(`Phase 9 Tasks & Reminders Tests: ${passedCount}/${results.length} passed`);
  console.log('------------------------------------------------------\n');

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

main();
