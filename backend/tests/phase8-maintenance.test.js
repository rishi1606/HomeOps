import http from 'http';
import app from '../src/app.js';
import { pool, closePool } from '../src/config/database.js';
import { initDatabaseSchema } from '../src/config/initDb.js';

const TEST_PORT = 5097;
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
  console.log('  HomeOps Phase 8: Maintenance & Repairs Test Suite');
  console.log('======================================================\n');

  await initDatabaseSchema();

  // Clear tables for fresh testing
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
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

  let rahulHouseholdId = null;
  let priyaHouseholdId = null;

  let rahulUserId = null;
  let amitUserId = null;
  let acApplianceId = null;

  let createdTaskId = null;
  let createdScheduleId = null;
  let generatedTaskId = null;
  let providerElectricianId = null;
  let providerPlumberId = null;
  let providerPainterId = null;
  let applianceRepairId = null;
  let homeRepairId = null;
  let quote1Id = null;
  let quote2Id = null;
  let quote3Id = null;
  let expiredQuoteId = null;

  const results = [];

  // Helper to register user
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
    const rahul = await registerUser('Rahul Sharma', 'rahul.maint@homeops.dev');
    rahulToken = rahul.token;
    rahulUserId = rahul.id;

    // Create Rahul's Household
    const rHomeRes = await fetch(`${BASE_URL}/households`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ name: "Rahul's Villa", address: 'Palm Grove 101' })
    });
    const rHomeBody = await rHomeRes.json();
    rahulHouseholdId = rHomeBody.data.id;

    // 2. Priya (Separate household owner)
    const priya = await registerUser('Priya Patel', 'priya.maint@homeops.dev');
    priyaToken = priya.token;

    // Create Priya's Household
    const pHomeRes = await fetch(`${BASE_URL}/households`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${priyaToken}`
      },
      body: JSON.stringify({ name: "Priya's Residence", address: 'Lotus Tower 402' })
    });
    const pHomeBody = await pHomeRes.json();
    priyaHouseholdId = pHomeBody.data.id;

    // 3. Amit (Invited as ordinary member in Rahul household)
    const amit = await registerUser('Amit Sharma', 'amit.maint@homeops.dev');
    amitToken = amit.token;
    amitUserId = amit.id;

    // Rahul invites Amit as member
    const inviteRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        invitedEmail: 'amit.maint@homeops.dev',
        role: 'member'
      })
    });
    const inviteData = await inviteRes.json();
    const inviteToken = inviteData.data.invitationToken;

    // Amit accepts invitation
    await fetch(`${BASE_URL}/invitations/accept`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({ token: inviteToken })
    });

    // Create an appliance in Rahul's household (Air Conditioner)
    const appRes = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/appliances`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        name: 'Living Room AC',
        category_id: 3,
        brand: 'Daikin',
        model_number: 'FTKF50TV',
        serial_number: 'DKN-AC-2024-001'
      })
    });
    const appData = await appRes.json();
    acApplianceId = appData.data.id;

    // ========================================================================
    // TEST 1: Create a maintenance task
    // ========================================================================
    results.push(await runTest('1. Create a maintenance task', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Clean AC air filters',
          description: 'Remove and wash both mesh filters with mild soap',
          maintenance_type: 'cleaning',
          scheduled_date: addDays(5),
          priority: 'medium',
          appliance_id: acApplianceId
        })
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.success === true, 'Expected success true');
      assert(body.data.id, 'Expected task ID');
      assert(body.data.status === 'pending', 'Expected default status pending');
      assert(body.data.appliance_name === 'Living Room AC', 'Expected joined appliance name');
      createdTaskId = body.data.id;
    }));

    // ========================================================================
    // TEST 2: Assign task to a household member
    // ========================================================================
    results.push(await runTest('2. Assign it to a household member', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          assigned_to: amitUserId
        })
      });

      const body = await res.json();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);
      assert(body.data.assigned_to === amitUserId, 'Expected assigned_to to be Amit');
      assert(body.data.assigned_to_name === 'Amit Sharma', 'Expected assigned user name Amit Sharma');
    }));

    // ========================================================================
    // TEST 3: Change its status (pending -> in_progress -> completed)
    // ========================================================================
    results.push(await runTest('3. Change its status and verify completed_date', async () => {
      // Set to in_progress
      const resProgress = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ status: 'in_progress' })
      });
      const dataProgress = await resProgress.json();
      assert(dataProgress.data.status === 'in_progress', 'Expected status in_progress');

      // Set to completed
      const resCompleted = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-tasks/${createdTaskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ status: 'completed' })
      });
      const dataCompleted = await resCompleted.json();
      assert(dataCompleted.data.status === 'completed', 'Expected status completed');
      assert(dataCompleted.data.completed_date !== null, 'Expected completed_date auto-populated');
    }));

    // ========================================================================
    // TEST 4: Create a recurring maintenance schedule
    // ========================================================================
    results.push(await runTest('4. Create a recurring maintenance schedule', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'AC Routine Deep Service',
          description: 'Full coil cleaning, refrigerant pressure check, filter wash',
          frequency: 'half_yearly',
          start_date: formatDate(new Date()),
          next_due_date: addDays(10),
          appliance_id: acApplianceId
        })
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.id, 'Expected schedule ID');
      assert(body.data.is_active === 1 || body.data.is_active === true, 'Expected is_active true');
      assert(body.data.frequency === 'half_yearly', 'Expected half_yearly frequency');
      createdScheduleId = body.data.id;
    }));

    // ========================================================================
    // TEST 5: Generate a task from the schedule
    // ========================================================================
    results.push(await runTest('5. Generate a task from the schedule & advance next_due_date', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules/${createdScheduleId}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.task.id, 'Expected generated task ID');
      assert(body.data.task.schedule_id === createdScheduleId, 'Expected matching schedule_id');
      assert(body.data.nextDueDate, 'Expected nextDueDate in response');
      generatedTaskId = body.data.task.id;
    }));

    // ========================================================================
    // TEST 6: Verify duplicate generation is prevented (Idempotency)
    // ========================================================================
    results.push(await runTest('6. Verify duplicate generation is prevented', async () => {
      // Force schedule next_due_date back to the generated task's date to test conflict
      await pool.execute(
        'UPDATE maintenance_schedules SET next_due_date = (SELECT scheduled_date FROM maintenance_tasks WHERE id = ?) WHERE id = ?',
        [generatedTaskId, createdScheduleId]
      );

      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules/${createdScheduleId}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });

      const body = await res.json();
      assert(res.status === 409, `Expected status 409 Conflict, got ${res.status}`);
      assert(body.success === false, 'Expected success false on duplicate task');
    }));

    // ========================================================================
    // TEST 7: Pause and reactivate a schedule
    // ========================================================================
    results.push(await runTest('7. Pause and reactivate a schedule', async () => {
      // Pause
      const resPause = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules/${createdScheduleId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ is_active: false })
      });
      const dataPause = await resPause.json();
      assert(dataPause.data.is_active === false, 'Expected schedule to be paused');

      // Attempt generation while paused
      const resGenFail = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules/${createdScheduleId}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });
      assert(resGenFail.status === 400, `Expected 400 when generating from paused schedule, got ${resGenFail.status}`);

      // Reactivate
      const resActive = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-schedules/${createdScheduleId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({ is_active: true })
      });
      const dataActive = await resActive.json();
      assert(dataActive.data.is_active === true, 'Expected schedule to be active');
    }));

    // ========================================================================
    // TEST 8: Add and update service providers
    // ========================================================================
    results.push(await runTest('8. Add and update service providers', async () => {
      // Provider 1: Electrician
      const res1 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/service-providers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Suresh Kumar',
          business_name: 'Fast Electricals & AC Services',
          phone: '+91 98765 43210',
          email: 'suresh@fastelectric.dev',
          service_type: 'Electrician',
          address: 'Shop 12, Market Complex',
          notes: 'Specializes in Daikin and Voltas inverter ACs'
        })
      });
      const data1 = await res1.json();
      assert(res1.status === 201, 'Expected status 201');
      providerElectricianId = data1.data.id;

      // Provider 2: Plumber
      const res2 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/service-providers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Ramesh Verma',
          business_name: 'Verma Plumbing Works',
          phone: '+91 98765 11223',
          service_type: 'Plumber'
        })
      });
      const data2 = await res2.json();
      providerPlumberId = data2.data.id;

      // Provider 3: Painter
      const res3 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/service-providers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          name: 'Anil Gupta',
          business_name: 'Classic Painting Experts',
          phone: '+91 98765 99887',
          service_type: 'Painter'
        })
      });
      const data3 = await res3.json();
      providerPainterId = data3.data.id;

      // Update provider 1
      const resUpdate = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/service-providers/${providerElectricianId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          notes: 'Updated: 24/7 emergency service available'
        })
      });
      const dataUpdate = await resUpdate.json();
      assert(dataUpdate.data.notes.includes('24/7'), 'Expected updated notes');
    }));

    // ========================================================================
    // TEST 9: Create an appliance repair request
    // ========================================================================
    results.push(await runTest('9. Create an appliance repair request', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'AC outdoor unit making grinding noise',
          description: 'Compressor starts with loud vibration and cooling is degraded',
          issue_type: 'noise',
          priority: 'urgent',
          reported_date: formatDate(new Date()),
          estimated_cost: 2500.00,
          appliance_id: acApplianceId
        })
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.id, 'Expected repair ID');
      assert(body.data.appliance_id === acApplianceId, 'Expected linked appliance ID');
      assert(body.data.status === 'open', 'Expected status open');
      applianceRepairId = body.data.id;
    }));

    // ========================================================================
    // TEST 10: Create a home-level repair request
    // ========================================================================
    results.push(await runTest('10. Create a home-level repair request', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          title: 'Living room ceiling water dampness',
          description: 'Water seepage near balcony ceiling',
          issue_type: 'leakage',
          priority: 'high',
          reported_date: formatDate(new Date())
        })
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.appliance_id === null, 'Expected home-level repair with null appliance_id');
      homeRepairId = body.data.id;
    }));

    // ========================================================================
    // TEST 11: Add multiple quotations for the repair request
    // ========================================================================
    results.push(await runTest('11. Add multiple quotations', async () => {
      // Quote 1: from Suresh (Electrician) - 2800.00
      const res1 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/quotes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          service_provider_id: providerElectricianId,
          amount: 2800.00,
          description: 'Includes motor bearing replacement and gas top-up',
          estimated_completion_days: 1,
          validity_date: addDays(15)
        })
      });
      const data1 = await res1.json();
      assert(res1.status === 201, 'Expected status 201 for quote 1');
      quote1Id = data1.data.id;

      // Quote 2: from Ramesh (Plumber/Mechanic) - 2400.00
      const res2 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/quotes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          service_provider_id: providerPlumberId,
          amount: 2400.00,
          description: 'Genuine Daikin vibration damper pads and coil wash',
          estimated_completion_days: 2,
          validity_date: addDays(20)
        })
      });
      const data2 = await res2.json();
      assert(res2.status === 201, 'Expected status 201 for quote 2');
      quote2Id = data2.data.id;

      // Quote 3: from Anil - 3200.00
      const res3 = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/quotes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          service_provider_id: providerPainterId,
          amount: 3200.00,
          description: 'Full overhaul with 6-month service warranty',
          estimated_completion_days: 3,
          validity_date: addDays(30)
        })
      });
      const data3 = await res3.json();
      assert(res3.status === 201, 'Expected status 201 for quote 3');
      quote3Id = data3.data.id;

      // Verify repair request status automatically transitioned to 'quoted'
      const checkRepair = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const repairBody = await checkRepair.json();
      assert(repairBody.data.status === 'quoted', 'Expected repair status to be quoted');
    }));

    // ========================================================================
    // TEST 12: Select one quotation (Quote 2)
    // ========================================================================
    results.push(await runTest('12. Select one quotation', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/quotes/${quote2Id}/select`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });

      const body = await res.json();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);
      assert(body.data.selectedQuoteId === quote2Id, 'Expected selectedQuoteId to match quote2');
      assert(body.data.repairStatus === 'approved', 'Expected repair request status approved');
    }));

    // ========================================================================
    // TEST 13: Verify other quotations cannot remain selected (rejected)
    // ========================================================================
    results.push(await runTest('13. Verify other quotations cannot remain selected (rejected)', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/quotes`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const body = await res.json();
      const quotes = body.data;

      const q1 = quotes.find(q => q.id === quote1Id);
      const q2 = quotes.find(q => q.id === quote2Id);
      const q3 = quotes.find(q => q.id === quote3Id);

      assert(q2.status === 'selected', 'Quote 2 must be selected');
      assert(q1.status === 'rejected', 'Quote 1 must be rejected');
      assert(q3.status === 'rejected', 'Quote 3 must be rejected');
    }));

    // ========================================================================
    // TEST 14: Reject expired quotations
    // ========================================================================
    results.push(await runTest('14. Reject expired quotations', async () => {
      // Add quote with past validity_date
      const resCreate = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${homeRepairId}/quotes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          service_provider_id: providerPainterId,
          amount: 5000.00,
          description: 'Waterproofing & sealing',
          validity_date: subDays(5) // Expired 5 days ago
        })
      });
      const dataCreate = await resCreate.json();
      expiredQuoteId = dataCreate.data.id;

      // Try selecting expired quote
      const resSelect = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${homeRepairId}/quotes/${expiredQuoteId}/select`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });
      const dataSelect = await resSelect.json();
      assert(resSelect.status === 400, `Expected status 400 for expired quote, got ${resSelect.status}`);
      assert(dataSelect.message.toLowerCase().includes('expired'), 'Expected error message mentioning expired');
    }));

    // ========================================================================
    // TEST 15: Complete a repair
    // ========================================================================
    results.push(await runTest('15. Complete a repair with actual cost and completion date', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          status: 'completed',
          actual_cost: 2400.00,
          completed_date: formatDate(new Date())
        })
      });

      const body = await res.json();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);
      assert(body.data.status === 'completed', 'Expected status completed');
      assert(parseFloat(body.data.actual_cost) === 2400.00, 'Expected actual_cost 2400.00');
      assert(body.data.completed_date !== null, 'Expected completed_date to be recorded');
    }));

    // ========================================================================
    // TEST 16: Link completed appliance repair to service history
    // ========================================================================
    results.push(await runTest('16. Link completed appliance repair to service history', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/add-to-service-history`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });

      const body = await res.json();
      assert(res.status === 201, `Expected status 201, got ${res.status}`);
      assert(body.data.appliance_id === acApplianceId, 'Expected matching appliance_id');
      assert(body.data.repair_request_id === applianceRepairId, 'Expected matching repair_request_id');
      assert(parseFloat(body.data.service_cost) === 2400.00, 'Expected matching service_cost');

      // Verify in appliance details service history list
      const checkHistory = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/appliances/${acApplianceId}`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      const historyBody = await checkHistory.json();
      const found = historyBody.data.service_history.find(s => s.repair_request_id === applianceRepairId);
      assert(found !== undefined, 'Expected record in appliance service history');
    }));

    // ========================================================================
    // TEST 17: Prevent duplicate service history records
    // ========================================================================
    results.push(await runTest('17. Prevent duplicate service history records', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/add-to-service-history`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        }
      });

      const body = await res.json();
      assert(res.status === 409, `Expected status 409 Conflict for duplicate service record, got ${res.status}`);
      assert(body.success === false, 'Expected success false on duplicate sync');
    }));

    // ========================================================================
    // TEST 18: Verify dashboard summaries
    // ========================================================================
    results.push(await runTest('18. Verify dashboard summaries (metrics and lists)', async () => {
      const res = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance/summary`, {
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });

      const body = await res.json();
      assert(res.status === 200, `Expected status 200, got ${res.status}`);
      const data = body.data;

      assert(data.metrics.totalTasks >= 2, 'Expected at least 2 total tasks');
      assert(data.metrics.completedTasksCount >= 1, 'Expected at least 1 completed task');
      assert(data.metrics.completedRepairsCount >= 1, 'Expected at least 1 completed repair');
      assert(data.metrics.totalProvidersCount >= 3, 'Expected at least 3 service providers');
      assert(parseFloat(data.metrics.totalRepairSpend) >= 2400.00, 'Expected repair spend >= 2400.00');
      assert(Array.isArray(data.upcomingTasks), 'Expected upcomingTasks array');
      assert(Array.isArray(data.recentCompletedRepairs), 'Expected recentCompletedRepairs array');
    }));

    // ========================================================================
    // TEST 19: Prevent cross-household access (IDOR Protection)
    // ========================================================================
    results.push(await runTest('19. Prevent cross-household access: Priya cannot view or mutate Rahul records', async () => {
      // 1. Priya attempts to view Rahul's maintenance tasks
      const resTasks = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-tasks`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(resTasks.status === 403, `Priya should get 403 on Rahul tasks, got ${resTasks.status}`);

      // 2. Priya attempts to mutate Rahul's repair request
      const resRepair = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${priyaToken}`
        },
        body: JSON.stringify({ status: 'cancelled' })
      });
      assert(resRepair.status === 403, `Priya should get 403 on Rahul repair, got ${resRepair.status}`);

      // 3. Priya attempts to view Rahul's service providers
      const resProviders = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/service-providers`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(resProviders.status === 403, `Priya should get 403 on Rahul providers, got ${resProviders.status}`);

      // 4. Priya attempts to view Rahul's summary
      const resSummary = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance/summary`, {
        headers: { 'Authorization': `Bearer ${priyaToken}` }
      });
      assert(resSummary.status === 403, `Priya should get 403 on Rahul summary, got ${resSummary.status}`);
    }));

    // ========================================================================
    // TEST 20: Test unauthorized actions and invalid status transitions
    // ========================================================================
    results.push(await runTest('20. Test unauthorized actions and invalid operations', async () => {
      // 1. Ordinary member (Amit) cannot delete a maintenance task
      const resMemberDelete = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/maintenance-tasks/${createdTaskId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${amitToken}` }
      });
      assert(resMemberDelete.status === 403, `Member should get 403 deleting task, got ${resMemberDelete.status}`);

      // 2. Ordinary member (Amit) cannot select a quotation
      const resMemberQuote = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/quotes/${quote1Id}/select`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${amitToken}` }
      });
      assert(resMemberQuote.status === 403, `Member should get 403 selecting quote, got ${resMemberQuote.status}`);

      // 3. Cannot delete service provider with existing repair/quote links
      const resDeleteProv = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/service-providers/${providerElectricianId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      assert(resDeleteProv.status === 409, `Expected 409 deleting linked provider, got ${resDeleteProv.status}`);

      // 4. Cannot sync non-appliance repair to service history
      const resSyncHome = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${homeRepairId}/add-to-service-history`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      assert(resSyncHome.status === 400, `Expected 400 syncing non-appliance repair, got ${resSyncHome.status}`);

      // 5. Cannot delete a selected quotation
      const resDeleteSelQuote = await fetch(`${BASE_URL}/households/${rahulHouseholdId}/repair-requests/${applianceRepairId}/quotes/${quote2Id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${rahulToken}` }
      });
      assert(resDeleteSelQuote.status === 400, `Expected 400 deleting selected quote, got ${resDeleteSelQuote.status}`);
    }));

  } catch (err) {
    console.error('Fatal error in Phase 8 tests:', err);
  } finally {
    if (server) {
      await new Promise(r => server.close(r));
    }
    await closePool();
  }

  const passedCount = results.filter(Boolean).length;
  console.log('\n------------------------------------------------------');
  console.log(`Phase 8 Maintenance Tests: ${passedCount}/${results.length} passed`);
  console.log('------------------------------------------------------\n');

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

main();
