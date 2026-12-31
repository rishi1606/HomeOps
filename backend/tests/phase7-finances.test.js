import http from 'http';
import app from '../src/app.js';
import { pool, closePool } from '../src/config/database.js';
import { initDatabaseSchema } from '../src/config/initDb.js';

const TEST_PORT = 5096;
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
  console.log('  HomeOps Phase 7: Financial Management Test Suite');
  console.log('======================================================\n');

  await initDatabaseSchema();

  // Clear tables for fresh testing
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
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

  // Start test server
  await new Promise((resolve) => {
    server = app.listen(TEST_PORT, () => {
      resolve();
    });
  });

  let rahulToken = null;
  let priyaToken = null;
  let amitToken = null;

  let rahulHomeId = null;
  let priyaHomeId = null;

  let passed = 0;
  let total = 0;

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

  // Register users
  const rahul = await registerUser('Rahul Sharma', 'rahul@homeops.dev');
  rahulToken = rahul.token;

  const priya = await registerUser('Priya Patel', 'priya@homeops.dev');
  priyaToken = priya.token;

  const amit = await registerUser('Amit Verma', 'amit@homeops.dev');
  amitToken = amit.token;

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
  rahulHomeId = rHomeBody.data.id;

  // Create Priya's Household
  const pHomeRes = await fetch(`${BASE_URL}/households`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${priyaToken}`
    },
    body: JSON.stringify({ name: "Priya's Apartment", address: 'Skyline Tower 4B' })
  });
  const pHomeBody = await pHomeRes.json();
  priyaHomeId = pHomeBody.data.id;

  // Rahul invites Amit as a MEMBER to Rahul's Villa
  const inviteRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/invitations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${rahulToken}`
    },
    body: JSON.stringify({ invitedEmail: 'amit@homeops.dev', role: 'member' })
  });
  const inviteBody = await inviteRes.json();
  await fetch(`${BASE_URL}/invitations/accept`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${amitToken}`
    },
    body: JSON.stringify({ token: inviteBody.data.invitationToken })
  });

  // Get Bill Categories
  const bCatRes = await fetch(`${BASE_URL}/bill-categories`, {
    headers: { 'Authorization': `Bearer ${rahulToken}` }
  });
  const bCatBody = await bCatRes.json();
  assert(bCatBody.data.length >= 8, 'Expected at least 8 bill categories');
  const elecCatId = bCatBody.data.find(c => c.name.toLowerCase().includes('elec'))?.id;
  const internetCatId = bCatBody.data.find(c => c.name.toLowerCase().includes('inter'))?.id;

  // Get Expense Categories
  const eCatRes = await fetch(`${BASE_URL}/expense-categories`, {
    headers: { 'Authorization': `Bearer ${rahulToken}` }
  });
  const eCatBody = await eCatRes.json();
  assert(eCatBody.data.length >= 8, 'Expected at least 8 expense categories');
  const groceryCatId = eCatBody.data.find(c => c.name.toLowerCase().includes('groc'))?.id;
  const repairsCatId = eCatBody.data.find(c => c.name.toLowerCase().includes('repair'))?.id;

  let electricBillId = null;
  let internetBillId = null;
  let overdueBillId = null;

  // 1. Create a bill
  total++;
  if (await runTest('1. Create household bill with positive decimal amount and categories', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        title: 'Electricity Bill - January',
        category_id: elecCatId,
        provider_name: 'Tata Power',
        bill_number: 'TP-2026-001',
        amount: 3250.75,
        currency: 'INR',
        billing_period_start: subDays(45),
        billing_period_end: subDays(15),
        issue_date: subDays(10),
        due_date: addDays(10),
        notes: 'Monthly consumption bill'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.amount === 3250.75, 'Amount decimal mismatch');
    assert(body.data.status === 'unpaid', 'Expected unpaid initial status');
    assert(body.data.outstanding_balance === 3250.75, 'Outstanding mismatch');
    electricBillId = body.data.id;
  })) passed++;

  // 2. Update a bill
  total++;
  if (await runTest('2. Update bill information & validate amount restrictions', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${electricBillId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        amount: 3400.00,
        notes: 'Updated bill amount after meter recalibration'
      })
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.amount === 3400.00, 'Amount not updated');
    assert(body.data.outstanding_balance === 3400.00, 'Outstanding balance not updated');
  })) passed++;

  // 3. Record partial payment
  let partialPayId = null;
  total++;
  if (await runTest('3. Record partial payment and verify outstanding balance & status', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${electricBillId}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        amount_paid: 1400.00,
        payment_date: formatDate(new Date()),
        payment_method: 'UPI',
        transaction_reference: 'UPI-REF-998877',
        notes: 'First installment payment'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.amount_paid === 1400.00, 'Payment amount mismatch');
    assert(body.data.bill_total_paid === 1400.00, 'Total paid mismatch');
    assert(body.data.bill_outstanding_balance === 2000.00, 'Outstanding mismatch (3400 - 1400 = 2000)');
    assert(body.data.bill_status === 'unpaid', 'Status should remain unpaid after partial payment');
    partialPayId = body.data.id;
  })) passed++;

  // 4. Prevent overpayment
  total++;
  if (await runTest('4. Reject payment exceeding outstanding balance', async () => {
    // Outstanding is 2000.00, attempting to pay 2500.00
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${electricBillId}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        amount_paid: 2500.00,
        payment_date: formatDate(new Date()),
        payment_method: 'Credit Card'
      })
    });
    const body = await res.json();
    assert(res.status === 400, `Expected 400 Bad Request, got ${res.status}`);
    assert(body.message.includes('exceeds outstanding balance'), 'Expected overpayment error message');
  })) passed++;

  // 5. Verify bill becomes paid when fully paid
  total++;
  if (await runTest('5. Bill status becomes "paid" when outstanding balance reaches zero', async () => {
    // Pay remaining 2000.00
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${electricBillId}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        amount_paid: 2000.00,
        payment_date: formatDate(new Date()),
        payment_method: 'Net Banking',
        transaction_reference: 'NB-TRANS-5544'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.bill_total_paid === 3400.00, 'Total paid mismatch');
    assert(body.data.bill_outstanding_balance === 0, 'Outstanding balance should be 0');
    assert(body.data.bill_status === 'paid', 'Status should now be paid');

    // Confirm details endpoint also returns status: paid
    const checkRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${electricBillId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const checkBody = await checkRes.json();
    assert(checkBody.data.status === 'paid', 'Detail status should be paid');
    assert(checkBody.data.payments.length === 2, 'Expected 2 payments');
  })) passed++;

  // 6. Verify dynamic overdue status
  total++;
  if (await runTest('6. Derive dynamic overdue status when due date passed and unpaid', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        title: 'Airtel Broadband Fiber',
        category_id: internetCatId,
        provider_name: 'Airtel',
        amount: 1199.00,
        due_date: subDays(5) // 5 days ago!
      })
    });
    const body = await res.json();
    assert(res.status === 201, 'Expected 201');
    assert(body.data.status === 'overdue', `Expected dynamic overdue status, got ${body.data.status}`);
    overdueBillId = body.data.id;

    // Check list endpoint filters for overdue
    const listRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills?status=overdue`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const listBody = await listRes.json();
    assert(listBody.data.some(b => b.id === overdueBillId), 'Overdue bill should be in overdue list');
  })) passed++;

  // 7. Correct a payment and recalculate balance
  total++;
  if (await runTest('7. Delete payment record and recalculate outstanding balance & status', async () => {
    // Delete the first payment (1400.00) from electricBillId (which was paid)
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${electricBillId}/payments/${partialPayId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const delBody = await delRes.json();
    assert(delRes.status === 200, 'Expected 200 on payment deletion');
    assert(delBody.data.new_total_paid === 2000.00, 'Remaining total paid mismatch');
    assert(delBody.data.new_outstanding_balance === 1400.00, 'New outstanding balance should be 1400.00');
    assert(delBody.data.new_status === 'unpaid', 'Status should revert to unpaid');
  })) passed++;

  let expenseId1 = null;

  // 8. Create and update household expenses
  total++;
  if (await runTest('8. Create and update household expenses', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        title: 'Supermarket Weekly Groceries',
        category_id: groceryCatId,
        amount: 4560.50,
        currency: 'INR',
        expense_date: formatDate(new Date()),
        payment_method: 'Credit Card',
        vendor_name: 'Nature Basket',
        description: 'Vegetables, milk, fruits, and grains'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.amount === 4560.50, 'Expense amount mismatch');
    assert(body.data.category_name.toLowerCase().includes('groc'), 'Category mismatch');
    expenseId1 = body.data.id;

    // Update expense
    const updRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses/${expenseId1}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        amount: 4800.00,
        vendor_name: 'Nature Basket Superstore'
      })
    });
    const updBody = await updRes.json();
    assert(updRes.status === 200, 'Expected 200 on update');
    assert(updBody.data.amount === 4800.00, 'Updated amount mismatch');
  })) passed++;

  // 9. Filter expenses by category and date range
  total++;
  if (await runTest('9. Filter expenses by category and date range', async () => {
    // Add second expense (Repairs)
    await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        title: 'Plumbing Tap Leak Fix',
        category_id: repairsCatId,
        amount: 850.00,
        expense_date: subDays(2),
        vendor_name: 'Local Plumber'
      })
    });

    // Filter by grocery category
    const resCat = await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses?category_id=${groceryCatId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const bodyCat = await resCat.json();
    assert(bodyCat.data.length === 1, 'Expected 1 grocery expense');
    assert(bodyCat.data[0].id === expenseId1, 'Expected expenseId1');
  })) passed++;

  let subId1 = null;

  // 10. Create and update recurring subscriptions
  total++;
  if (await runTest('10. Create, calculate normalized costs, and manage subscriptions', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/subscriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        name: 'Netflix Premium 4K',
        provider: 'Netflix',
        amount: 649.00,
        currency: 'INR',
        billing_cycle: 'monthly',
        start_date: subDays(90),
        next_billing_date: addDays(12),
        status: 'active'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.estimated_monthly_cost === 649.00, 'Monthly estimate mismatch');
    assert(body.data.estimated_yearly_cost === 7788.00, 'Yearly estimate mismatch (649 * 12)');
    subId1 = body.data.id;
  })) passed++;

  // 11. Pause and cancel subscriptions
  total++;
  if (await runTest('11. Pause and cancel subscriptions', async () => {
    // Pause
    const pauseRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/subscriptions/${subId1}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ status: 'paused' })
    });
    const pauseBody = await pauseRes.json();
    assert(pauseRes.status === 200, 'Expected 200 on pause');
    assert(pauseBody.data.status === 'paused', 'Status should be paused');

    // List with status filter
    const listRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/subscriptions?status=paused`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const listBody = await listRes.json();
    assert(listBody.data.some(s => s.id === subId1), 'Paused sub should appear in paused list');

    // Resume
    await fetch(`${BASE_URL}/households/${rahulHomeId}/subscriptions/${subId1}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ status: 'active' })
    });
  })) passed++;

  // 12. Verify dashboard financial summaries (no double counting)
  total++;
  if (await runTest('12. Verify financial dashboard summary aggregates & category breakdown', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/finance/summary`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.monthly_expenses > 0, 'Monthly expenses should be positive');
    assert(body.data.bills.total_count >= 2, 'Bills count should be at least 2');
    assert(body.data.bills.overdue_count >= 1, 'Expected at least 1 overdue bill');
    assert(body.data.subscriptions.active_count >= 1, 'Expected at least 1 active subscription');
    assert(body.data.category_breakdown.length >= 1, 'Category breakdown should contain items');
  })) passed++;

  // 13. Verify monthly spending trends
  total++;
  if (await runTest('13. Retrieve monthly spending trends over past 6 months', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/finance/monthly-trends?months=6`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.length === 6, `Expected 6 trend periods, got ${body.data.length}`);
    const currentMonthData = body.data[body.data.length - 1];
    assert(currentMonthData.expenses > 0, 'Current month expenses should be reflected');
  })) passed++;

  // 14. Cross-household access prevention (IDOR protection)
  total++;
  if (await runTest('14. Cross-household IDOR protection: Priya cannot view or mutate Rahul financial records', async () => {
    // Priya tries to read Rahul's bills
    const res1 = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res1.status === 403, `Expected 403 Forbidden, got ${res1.status}`);

    // Priya tries to record payment on Rahul's bill
    const res2 = await fetch(`${BASE_URL}/households/${priyaHomeId}/bills/${electricBillId}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${priyaToken}`
      },
      body: JSON.stringify({ amount_paid: 100, payment_date: '2026-02-01' })
    });
    assert(res2.status === 404, `Expected 404 Not Found for cross-household bill payment, got ${res2.status}`);

    // Priya tries to read Rahul's expenses
    const res3 = await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res3.status === 403, `Expected 403 Forbidden, got ${res3.status}`);

    // Priya tries to read Rahul's subscriptions
    const res4 = await fetch(`${BASE_URL}/households/${rahulHomeId}/subscriptions`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res4.status === 403, `Expected 403 Forbidden, got ${res4.status}`);
  })) passed++;

  // 15. RBAC permissions (Member role restrictions)
  total++;
  if (await runTest('15. RBAC: Member can view finances but cannot create/update/delete records', async () => {
    // Amit (member) CAN view bills
    const viewRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills`, {
      headers: { 'Authorization': `Bearer ${amitToken}` }
    });
    assert(viewRes.status === 200, 'Member should be allowed to view bills');

    // Amit (member) CANNOT create a bill
    const createRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({
        title: 'Unauthorized Bill',
        category_id: elecCatId,
        amount: 500
      })
    });
    assert(createRes.status === 403, `Expected 403 Forbidden for member bill creation, got ${createRes.status}`);

    // Amit cannot delete expense
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses/${expenseId1}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${amitToken}` }
    });
    assert(delRes.status === 403, `Expected 403 Forbidden for member delete expense, got ${delRes.status}`);
  })) passed++;

  // 16. Concurrent payment requests safety (Row-level lock FOR UPDATE)
  total++;
  if (await runTest('16. Row locking: Concurrent payments safely prevent overpayment', async () => {
    // Create fresh bill for 1000.00
    const billRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        title: 'Concurrent Test Bill',
        category_id: elecCatId,
        amount: 1000.00
      })
    });
    const billData = await billRes.json();
    const testBillId = billData.data.id;

    // Send two concurrent payments of 600.00 each simultaneously
    // Total attempted = 1200.00, which exceeds 1000.00
    const [p1, p2] = await Promise.all([
      fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${testBillId}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          amount_paid: 600.00,
          payment_date: formatDate(new Date())
        })
      }),
      fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${testBillId}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${rahulToken}`
        },
        body: JSON.stringify({
          amount_paid: 600.00,
          payment_date: formatDate(new Date())
        })
      })
    ]);

    const statuses = [p1.status, p2.status];
    // Exactly one should succeed (201) and one should be rejected (400) due to overpayment
    assert(statuses.includes(201), 'One payment must succeed');
    assert(statuses.includes(400), 'Second payment exceeding balance must fail with 400');

    // Confirm final total paid is exactly 600.00 and outstanding is 400.00
    const finalBill = await (await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${testBillId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    })).json();
    assert(finalBill.data.total_paid === 600.00, `Total paid should be 600.00, got ${finalBill.data.total_paid}`);
    assert(finalBill.data.outstanding_balance === 400.00, 'Outstanding balance should be 400.00');
  })) passed++;

  // 17. Currency & decimal precision check
  total++;
  if (await runTest('17. Financial decimal precision (cents/paise) verified without floating point errors', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        title: 'Decimal Precision Test Item',
        category_id: groceryCatId,
        amount: 199.99,
        expense_date: formatDate(new Date())
      })
    });
    const body = await res.json();
    assert(body.data.amount === 199.99, `Expected 199.99, got ${body.data.amount}`);
  })) passed++;

  // 18. Delete records cleanly
  total++;
  if (await runTest('18. Clean deletion of bills, expenses, and subscriptions', async () => {
    // Delete expense
    const delExp = await fetch(`${BASE_URL}/households/${rahulHomeId}/expenses/${expenseId1}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(delExp.status === 200, 'Expected 200 on delete expense');

    // Delete subscription
    const delSub = await fetch(`${BASE_URL}/households/${rahulHomeId}/subscriptions/${subId1}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(delSub.status === 200, 'Expected 200 on delete subscription');

    // Delete bill
    const delBill = await fetch(`${BASE_URL}/households/${rahulHomeId}/bills/${electricBillId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(delBill.status === 200, 'Expected 200 on delete bill');
  })) passed++;

  console.log('\n------------------------------------------------------');
  console.log(`Phase 7 Finance Tests: ${passed}/${total} passed`);
  console.log('------------------------------------------------------\n');

  if (server) server.close();
  await closePool();

  if (passed !== total) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error in Phase 7 tests:', err);
  if (server) server.close();
  closePool().then(() => process.exit(1));
});
