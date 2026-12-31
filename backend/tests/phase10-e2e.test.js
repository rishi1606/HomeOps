import http from 'http';
import app from '../src/app.js';
import { pool, closePool } from '../src/config/database.js';
import { initDatabaseSchema } from '../src/config/initDb.js';

const TEST_PORT = 5099;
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
  console.log('  HomeOps Phase 10: End-to-End Application Test Suite');
  console.log('======================================================\n');

  await initDatabaseSchema();

  // Clean database tables for isolated fresh testing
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
    await connection.query("DELETE FROM household_invitations WHERE invited_email LIKE '%@homeops.dev'");
    await connection.query("DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@homeops.dev')");
    await connection.query("DELETE FROM users WHERE email LIKE '%@homeops.dev'");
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

  let rahulHouseholdId = null;
  let priyaHouseholdId = null;

  let rahulUserId = null;
  let amitUserId = null;
  let priyaUserId = null;

  let createdApplianceId = null;
  let createdWarrantyId = null;
  let createdBillId = null;
  let createdPaymentId = null;
  let createdExpenseId = null;
  let createdScheduleId = null;
  let createdRepairId = null;
  let createdQuoteId = null;
  let createdTaskId = null;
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
    // Setup Users
    const u1 = await registerUser('Rahul Sharma', 'rahul.phase10@homeops.dev');
    rahulToken = u1.token;
    rahulUserId = u1.id;

    const u2 = await registerUser('Priya Patel', 'priya.phase10@homeops.dev');
    priyaToken = u2.token;
    priyaUserId = u2.id;

    const u3 = await registerUser('Amit Verma', 'amit.phase10@homeops.dev');
    amitToken = u3.token;
    amitUserId = u3.id;

    // ------------------------------------------------------------------------
    // JOURNEY 1: NEW HOUSEHOLD LIFECYCLE & MEMBERSHIP
    // ------------------------------------------------------------------------
    results.push(await runTest('Journey 1: Household creation, settings, invitations and role management', async () => {
      // 1. Rahul creates household
      const hhRes = await fetch(`${BASE_URL}/households`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Sharma Villa',
          address: '42 Palm Avenue, Bangalore',
          timezone: 'Asia/Kolkata'
        })
      });
      const hhData = await hhRes.json();
      assert(hhRes.status === 201, 'Should create household');
      assert(hhData.data.role === 'owner', 'Creator must be owner');
      rahulHouseholdId = hhData.data.id;

      // 2. Update household settings
      const updateRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Sharma Green Villa',
          address: '42 Palm Avenue, Outer Ring Road, Bangalore'
        })
      });
      assert(updateRes.status === 200, 'Owner should update household');

      // 3. Invite Amit
      const invRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/invitations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          invitedEmail: 'amit.phase10@homeops.dev',
          role: 'member'
        })
      });
      const invData = await invRes.json();
      assert(invRes.status === 201, 'Should create invitation');
      const token = invData.data.invitationToken;

      // 4. Amit accepts invitation
      const acceptRes = await fetch(`${BASE_URL}/invitations/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${amitToken}`
        },
        body: JSON.stringify({ token })
      });
      assert(acceptRes.status === 200, 'Amit should accept invitation');

      // 5. Fetch members to get Amit's member record ID
      const membersRes1 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/members`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const membersData1 = await membersRes1.json();
      const amitMember = membersData1.data.find(m => m.userId === amitUserId);
      assert(amitMember, 'Amit should be found in members');

      // 6. Promote Amit to admin using member record ID
      const roleRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/members/${amitMember.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ role: 'admin' })
      });
      assert(roleRes.status === 200, 'Owner should promote member to admin');

      // 7. List members and verify roles
      const membersRes2 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/members`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const membersData2 = await membersRes2.json();
      assert(membersData2.data.length === 2, 'Should have 2 members');
      const updatedAmit = membersData2.data.find(m => m.userId === amitUserId);
      assert(updatedAmit.role === 'admin', 'Amit should be admin');
    }));

    // ------------------------------------------------------------------------
    // JOURNEY 2: APPLIANCE LIFECYCLE & WARRANTIES
    // ------------------------------------------------------------------------
    results.push(await runTest('Journey 2: Appliance creation, warranty tracking and service history', async () => {
      // 0. Fetch seeded categories to get a valid category_id
      const catRes = await fetch(`${BASE_URL}/appliance-categories`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const catData = await catRes.json();
      const kitchenCatId = catData.data[0].id;

      // 1. Create appliance
      const appRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/appliances`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Samsung Double Door Refrigerator',
          category_id: kitchenCatId,
          brand: 'Samsung',
          model_number: 'RT42M5538S8',
          serial_number: 'SN-SAMS-99882',
          location: 'Kitchen',
          purchase_date: subDays(180),
          purchase_price: 48500,
          currency: 'INR'
        })
      });
      const appData = await appRes.json();
      assert(appRes.status === 201, `Should create appliance, got ${appRes.status}: ${JSON.stringify(appData)}`);
      createdApplianceId = appData.data.id;

      // 2. Add warranty expiring in 25 days (triggers "expiring soon" metric)
      const warRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/appliances/${createdApplianceId}/warranties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          warranty_type: 'manufacturer',
          provider: 'Samsung India Care',
          start_date: subDays(340),
          end_date: addDays(25),
          warranty_notes: '1-year comprehensive manufacturer warranty'
        })
      });
      const warData = await warRes.json();
      assert(warRes.status === 201, 'Should create warranty');
      createdWarrantyId = warData.data.id;

      // 3. Add service record
      const srvRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/appliances/${createdApplianceId}/services`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          service_date: subDays(30),
          service_type: 'Filter replacement',
          service_provider: 'Urban Company Tech',
          technician_name: 'Vikram Singh',
          service_cost: 1200,
          currency: 'INR',
          description: 'Replaced internal water filtration cartridge'
        })
      });
      assert(srvRes.status === 201, 'Should record service history');
    }));

    // ------------------------------------------------------------------------
    // JOURNEY 3: HOUSEHOLD FINANCES & EXPENSE INTEGRITY
    // ------------------------------------------------------------------------
    results.push(await runTest('Journey 3: Bill payments, partial payment recalculation, expenses & subscriptions', async () => {
      // 0. Fetch bill & expense categories
      const bcRes = await fetch(`${BASE_URL}/bill-categories`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const bcData = await bcRes.json();
      const billCatId = bcData.data[0].id;

      const ecRes = await fetch(`${BASE_URL}/expense-categories`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const ecData = await ecRes.json();
      const expCatId = ecData.data[0].id;

      // 1. Create a utility bill of 6000 INR
      const billRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/bills`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'BESCOM Electricity Bill - July',
          amount: 6000,
          currency: 'INR',
          category_id: billCatId,
          due_date: addDays(10),
          billing_period_start: subDays(20),
          billing_period_end: addDays(10)
        })
      });
      const billData = await billRes.json();
      assert(billRes.status === 201, 'Should create bill');
      createdBillId = billData.data.id;
      assert(billData.data.status === 'unpaid', 'Status should be unpaid');
      assert(billData.data.outstanding_balance === 6000, 'Outstanding should be 6000');

      // 2. Record partial payment of 2500 INR
      const pay1Res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/bills/${createdBillId}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          amount_paid: 2500,
          payment_date: formatDate(new Date()),
          payment_method: 'upi'
        })
      });
      const pay1Data = await pay1Res.json();
      assert(pay1Res.status === 201, 'Should record partial payment');
      assert(pay1Data.data.bill_status === 'unpaid', 'Bill status should remain unpaid while balance is pending');
      assert(pay1Data.data.bill_outstanding_balance === 3500, 'Remaining outstanding should be 3500');
      createdPaymentId = pay1Data.data.id;

      // 3. Record remaining payment of 3500 INR
      const pay2Res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/bills/${createdBillId}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          amount_paid: 3500,
          payment_date: formatDate(new Date()),
          payment_method: 'netbanking'
        })
      });
      const pay2Data = await pay2Res.json();
      assert(pay2Res.status === 201, 'Should record remaining payment');
      assert(pay2Data.data.bill_status === 'paid', 'Bill status should become paid');
      assert(pay2Data.data.bill_outstanding_balance === 0, 'Outstanding should be 0');

      // 4. Create an expense of 4500 INR
      const expRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/expenses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Weekly Supermarket Groceries',
          amount: 4500,
          currency: 'INR',
          category_id: expCatId,
          expense_date: formatDate(new Date()),
          payment_method: 'credit_card'
        })
      });
      const expData = await expRes.json();
      assert(expRes.status === 201, 'Should record household expense');
      createdExpenseId = expData.data.id;

      // 5. Create a subscription
      const subRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/subscriptions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Netflix Premium 4K',
          amount: 649,
          currency: 'INR',
          billing_cycle: 'monthly',
          category: 'Entertainment',
          start_date: subDays(60),
          next_billing_date: addDays(15),
          payment_method: 'credit_card'
        })
      });
      assert(subRes.status === 201, 'Should create subscription');
    }));

    // ------------------------------------------------------------------------
    // JOURNEY 4: MAINTENANCE & REPAIRS WORKFLOW
    // ------------------------------------------------------------------------
    results.push(await runTest('Journey 4: Maintenance scheduling, repair requests, quotations, and service sync', async () => {
      // 1. Create a service provider
      const spRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/service-providers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Bangalore HVAC Specialists',
          service_type: 'HVAC & Refrigeration',
          phone: '+91 98765 43210',
          email: 'support@bengaluruhvac.in',
          rating: 4.8
        })
      });
      const spData = await spRes.json();
      assert(spRes.status === 201, 'Should create service provider');
      const providerId = spData.data.id;

      // 2. Create recurring maintenance schedule
      const schedRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Refrigerator Coil Cleaning & Defrost Check',
          appliance_id: createdApplianceId,
          frequency: 'half_yearly',
          start_date: formatDate(new Date()),
          priority: 'medium'
        })
      });
      const schedData = await schedRes.json();
      assert(schedRes.status === 201, `Should create maintenance schedule, got ${schedRes.status}: ${JSON.stringify(schedData)}`);
      createdScheduleId = schedData.data.id;

      // 3. Trigger task generation from schedule
      const genRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules/${createdScheduleId}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });
      assert(genRes.status === 201, 'Should generate maintenance task from schedule');

      // 4. Report repair request
      const repRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Refrigerator cooling issue - low temperature in lower deck',
          appliance_id: createdApplianceId,
          issue_type: 'cooling_failure',
          priority: 'high',
          description: 'Lower compartment not cooling properly since yesterday'
        })
      });
      const repData = await repRes.json();
      assert(repRes.status === 201, 'Should report repair request');
      createdRepairId = repData.data.id;

      // 5. Add quotations from providers
      const quoteRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${createdRepairId}/quotes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          service_provider_id: providerId,
          amount: 2800,
          currency: 'INR',
          description: 'Gas refill and thermostat calibration',
          estimated_duration_days: 1
        })
      });
      const quoteData = await quoteRes.json();
      assert(quoteRes.status === 201, 'Should add quotation');
      createdQuoteId = quoteData.data.id;

      // 6. Select quotation
      const selectQuoteRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${createdRepairId}/quotes/${createdQuoteId}/select`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });
      assert(selectQuoteRes.status === 200, 'Should select quotation');

      // 7. Complete repair
      const completeRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${createdRepairId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          status: 'completed',
          actual_cost: 2800,
          completed_date: formatDate(new Date())
        })
      });
      assert(completeRes.status === 200, 'Should complete repair');

      // 8. Link completed repair to appliance service history
      const syncRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${createdRepairId}/add-to-service-history`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });
      assert(syncRes.status === 201, 'Should link repair to appliance service history');

      // 9. Prevent duplicate service history link
      const dupSyncRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${createdRepairId}/add-to-service-history`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });
      assert(dupSyncRes.status === 409, 'Duplicate service link must be rejected with 409');
    }));

    // ------------------------------------------------------------------------
    // JOURNEY 5: PRODUCTIVITY LIFECYCLE (TASKS & REMINDERS)
    // ------------------------------------------------------------------------
    results.push(await runTest('Journey 5: Task assignments, status lifecycle, comments, and reminders', async () => {
      // 1. Create a task with due date
      const taskRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Deep clean living room carpet & curtains',
          description: 'Use the steam vacuum cleaner before festival guests arrive',
          priority: 'high',
          due_date: addDays(4)
        })
      });
      const taskData = await taskRes.json();
      assert(taskRes.status === 201, 'Should create household task');
      createdTaskId = taskData.data.id;

      // 2. Assign members
      const assignRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/assignments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          user_ids: [rahulUserId, amitUserId]
        })
      });
      const assignData = await assignRes.json();
      assert(assignRes.status === 201, 'Should assign members');
      assert(assignData.data.length === 2, 'Should have 2 assigned members');

      // 3. Reject duplicate assignment
      const dupAssignRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/assignments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ user_ids: [amitUserId] })
      });
      assert(dupAssignRes.status === 409, 'Duplicate assignment must be rejected with 409');

      // 4. Add comment
      const commentRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${amitToken}`
        },
        body: JSON.stringify({ comment: 'Steam vacuum is in the storage cupboard under the stairs.' })
      });
      assert(commentRes.status === 201, 'Amit should add comment');

      // 5. Mark task as completed (lifecycle populates completed_at and completed_by)
      const completeTaskRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${amitToken}`
        },
        body: JSON.stringify({ status: 'completed' })
      });
      const compData = await completeTaskRes.json();
      assert(completeTaskRes.status === 200, 'Should mark task completed');
      assert(compData.data.status === 'completed', 'Status should be completed');
      assert(compData.data.completed_by === amitUserId, 'completed_by should be Amit');
      assert(compData.data.completed_at !== null, 'completed_at timestamp must be set');

      // 6. Reopen task (verifying completed_at and completed_by reset to null)
      const reopenRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ status: 'in_progress' })
      });
      const reopenData = await reopenRes.json();
      assert(reopenRes.status === 200, 'Should reopen task');
      assert(reopenData.data.status === 'in_progress', 'Status should be in_progress');
      assert(reopenData.data.completed_by === null, 'completed_by should reset to null');
      assert(reopenData.data.completed_at === null, 'completed_at should reset to null');

      // 7. Create reminder linked to the task
      const remRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/reminders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Buy vacuum cleaning liquid before carpet wash',
          reminder_date: addDays(2),
          task_id: createdTaskId
        })
      });
      const remData = await remRes.json();
      assert(remRes.status === 201, 'Should create reminder');
      createdReminderId = remData.data.id;
    }));

    // ------------------------------------------------------------------------
    // JOURNEY 6: MULTI-TENANT ISOLATION & IDOR DEFENSE
    // ------------------------------------------------------------------------
    results.push(await runTest('Journey 6: Cross-household multi-tenant isolation and IDOR rejection', async () => {
      // 1. Priya creates her own separate household
      const priyaHhRes = await fetch(`${BASE_URL}/households`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${priyaToken}`
        },
        body: JSON.stringify({
          name: 'Patel Residency',
          address: '15 MG Road, Mumbai',
          timezone: 'Asia/Kolkata'
        })
      });
      const priyaHhData = await priyaHhRes.json();
      assert(priyaHhRes.status === 201, 'Priya should create household');
      priyaHouseholdId = priyaHhData.data.id;

      // 2. Priya attempts to read Rahul's household details -> 403 Forbidden
      const idorHh = await fetch(`${BASE_URL}/households/${rahulHouseholdId}`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(idorHh.status === 403, 'Priya accessing Rahul household must return 403');

      // 3. Priya attempts to view Rahul's appliances -> 403 Forbidden
      const idorApp = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/appliances`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(idorApp.status === 403, 'Priya accessing Rahul appliances must return 403');

      // 4. Priya attempts to view Rahul's bills -> 403 Forbidden
      const idorBill = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/bills`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(idorBill.status === 403, 'Priya accessing Rahul bills must return 403');

      // 5. Priya attempts to view Rahul's tasks -> 403 Forbidden
      const idorTasks = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(idorTasks.status === 403, 'Priya accessing Rahul tasks must return 403');

      // 6. Priya attempts to mutate Rahul's task -> 403 Forbidden
      const idorMutateTask = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${priyaToken}`
        },
        body: JSON.stringify({ title: 'Hacked task' })
      });
      assert(idorMutateTask.status === 403, 'Priya mutating Rahul task must return 403');
    }));

    // ------------------------------------------------------------------------
    // JOURNEY 7: EXECUTIVE DASHBOARD OVERVIEW ACCURACY
    // ------------------------------------------------------------------------
    results.push(await runTest('Journey 7: Executive dashboard aggregation accuracy from real database tables', async () => {
      // Query the unified dashboard overview endpoint
      const dashRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/dashboard-overview`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const dashData = await dashRes.json();
      assert(dashRes.status === 200, 'Should retrieve executive dashboard overview');
      const { summary, upcoming_maintenance, assigned_to_me_tasks, upcoming_reminders } = dashData.data;

      // Assert accuracy of aggregated metrics
      assert(summary.total_appliances === 1, `Total appliances should be 1, got ${summary.total_appliances}`);
      assert(summary.expiring_warranties_count === 1, `Expiring warranties should be 1, got ${summary.expiring_warranties_count}`);
      assert(summary.monthly_expenses === 4500, `Monthly expenses should be 4500, got ${summary.monthly_expenses}`);
      assert(summary.unpaid_bills_count === 0, `Unpaid bills should be 0, got ${summary.unpaid_bills_count}`);
      assert(summary.open_repairs_count === 0, `Open repairs should be 0 (completed), got ${summary.open_repairs_count}`);
      assert(summary.pending_tasks_count >= 1, `Pending tasks should be >= 1, got ${summary.pending_tasks_count}`);

      // Verify task assigned to Rahul appears in assigned_to_me_tasks
      const myTask = assigned_to_me_tasks.find(t => t.id === createdTaskId);
      assert(myTask !== undefined, 'Created task should appear in Rahul assigned_to_me_tasks');

      // Verify reminder appears in upcoming_reminders
      const myReminder = upcoming_reminders.find(r => r.id === createdReminderId);
      assert(myReminder !== undefined, 'Created reminder should appear in upcoming_reminders');
    }));

  } finally {
    if (server) {
      await new Promise(resolve => server.close(resolve));
    }
    await closePool();
  }

  const passedCount = results.filter(Boolean).length;
  console.log('\n------------------------------------------------------');
  console.log(`Phase 10 E2E Tests: ${passedCount}/${results.length} passed`);
  console.log('------------------------------------------------------\n');

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('[Phase 10 E2E Fatal Error]:', err);
  process.exit(1);
});
