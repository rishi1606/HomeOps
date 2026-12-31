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

// Date helpers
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
  console.log('  HomeOps Phase 5: Appliance Management Test Suite');
  console.log('======================================================\n');

  await initDatabaseSchema();

  // Clear tables for fresh testing
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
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
  let rahulId = null;
  let priyaToken = null;
  let priyaId = null;
  let amitToken = null;
  let amitId = null;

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

  // Setup Users: Rahul (Owner of Rahul's Home), Priya (Owner of Priya's Home), Amit (Member)
  const rahul = await registerUser('Rahul Sharma', 'rahul@homeops.dev');
  rahulToken = rahul.token;
  rahulId = rahul.id;

  const priya = await registerUser('Priya Patel', 'priya@homeops.dev');
  priyaToken = priya.token;
  priyaId = priya.id;

  const amit = await registerUser('Amit Verma', 'amit@homeops.dev');
  amitToken = amit.token;
  amitId = amit.id;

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
  const invitationToken = inviteBody.data.invitationToken;

  // Amit accepts invitation
  await fetch(`${BASE_URL}/invitations/accept`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${amitToken}`
    },
    body: JSON.stringify({ token: invitationToken })
  });

  let categories = [];
  let kitchenCatId = null;
  let laundryCatId = null;
  let acCatId = null;

  // 1. Get Categories
  total++;
  if (await runTest('1. Retrieve seeded appliance categories', async () => {
    const res = await fetch(`${BASE_URL}/appliance-categories`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.success === true, 'Expected success: true');
    assert(Array.isArray(body.data), 'Expected data to be an array');
    assert(body.data.length >= 7, `Expected at least 7 categories, got ${body.data.length}`);

    categories = body.data;
    kitchenCatId = categories.find(c => c.name.toLowerCase().includes('kitchen'))?.id;
    laundryCatId = categories.find(c => c.name.toLowerCase().includes('laundry'))?.id;
    acCatId = categories.find(c => c.name.toLowerCase().includes('air'))?.id;

    assert(kitchenCatId, 'Kitchen category not found');
    assert(laundryCatId, 'Laundry category not found');
  })) passed++;

  // 2. Validate appliance creation inputs
  total++;
  if (await runTest('2. Validate appliance creation inputs (missing name, invalid category)', async () => {
    // Missing name
    const res1 = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ category_id: kitchenCatId })
    });
    assert(res1.status === 400, 'Expected 400 for missing name');

    // Invalid category
    const res2 = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ name: 'Dishwasher', category_id: 99999 })
    });
    assert(res2.status === 400, 'Expected 400 for invalid category ID');
  })) passed++;

  let fridgeId = null;
  let washerId = null;
  let acId = null;

  // 3. Create valid appliances
  total++;
  if (await runTest('3. Create multiple appliances in Rahul villa', async () => {
    // Refrigerator
    const res1 = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        name: 'Smart Double Door Refrigerator',
        category_id: kitchenCatId,
        brand: 'Samsung',
        model_number: 'RF28R7351SR',
        serial_number: 'SN-SAMS-12345',
        purchase_date: subDays(180),
        purchase_price: 65000,
        currency: 'INR',
        location: 'Kitchen',
        description: 'French door with Family Hub screen',
        status: 'active'
      })
    });
    const body1 = await res1.json();
    assert(res1.status === 201, `Expected 201, got ${res1.status}`);
    assert(body1.success === true, 'Expected success: true');
    assert(body1.data.name === 'Smart Double Door Refrigerator', 'Incorrect name');
    assert(body1.data.brand === 'Samsung', 'Incorrect brand');
    fridgeId = body1.data.id;

    // Washing Machine
    const res2 = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        name: 'Front Load Washing Machine',
        category_id: laundryCatId,
        brand: 'LG',
        model_number: 'FHM1207ZDL',
        serial_number: 'SN-LG-98765',
        purchase_date: subDays(400),
        purchase_price: 38000,
        currency: 'INR',
        location: 'Balcony',
        description: '7 Kg 6 Motion Direct Drive',
        status: 'active'
      })
    });
    const body2 = await res2.json();
    assert(res2.status === 201, `Expected 201, got ${res2.status}`);
    washerId = body2.data.id;

    // AC (Under Repair)
    const res3 = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        name: 'Inverter Split AC 1.5 Ton',
        category_id: acCatId || kitchenCatId,
        brand: 'Daikin',
        model_number: 'FTKF50TV',
        serial_number: 'SN-DAIK-5544',
        purchase_date: subDays(600),
        purchase_price: 42000,
        currency: 'INR',
        location: 'Master Bedroom',
        status: 'under_repair'
      })
    });
    const body3 = await res3.json();
    assert(res3.status === 201, `Expected 201, got ${res3.status}`);
    acId = body3.data.id;
  })) passed++;

  // 4. List appliances with pagination, filters & summary statistics
  total++;
  if (await runTest('4. List appliances with search, category/status filter & summary metrics', async () => {
    // Basic listing
    const resAll = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const bodyAll = await resAll.json();
    assert(resAll.status === 200, 'Expected 200');
    assert(bodyAll.data.length === 3, `Expected 3 appliances, got ${bodyAll.data.length}`);
    assert(bodyAll.summary.total === 3, 'Expected summary.total = 3');
    assert(bodyAll.summary.active === 2, 'Expected summary.active = 2');
    assert(bodyAll.summary.under_repair === 1, 'Expected summary.under_repair = 1');

    // Search query for "Samsung"
    const resSearch = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances?search=Samsung`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const bodySearch = await resSearch.json();
    assert(bodySearch.data.length === 1, 'Expected 1 search result for Samsung');
    assert(bodySearch.data[0].id === fridgeId, 'Expected fridge in search');

    // Status filter "under_repair"
    const resStatus = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances?status=under_repair`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const bodyStatus = await resStatus.json();
    assert(bodyStatus.data.length === 1, 'Expected 1 under_repair appliance');
    assert(bodyStatus.data[0].id === acId, 'Expected AC in under_repair query');

    // Category filter for Kitchen
    const resCat = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances?category_id=${kitchenCatId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const bodyCat = await resCat.json();
    assert(bodyCat.data.some(a => a.id === fridgeId), 'Expected fridge in kitchen category');
  })) passed++;

  // 5. Get appliance by ID
  total++;
  if (await runTest('5. Get single appliance details with category and empty records', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, 'Expected 200');
    assert(body.data.id === fridgeId, 'Expected matching fridge ID');
    assert(body.data.category_name.toLowerCase().includes('kitchen'), 'Expected kitchen category name');
    assert(Array.isArray(body.data.warranties), 'Expected warranties array');
    assert(Array.isArray(body.data.service_history), 'Expected service_history array');
    assert(body.data.overall_warranty_status === 'none', 'Expected overall_warranty_status = none');
  })) passed++;

  // 6. Update appliance
  total++;
  if (await runTest('6. Update appliance information', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        location: 'Ground Floor Kitchen (Main)',
        purchase_price: 64500
      })
    });
    const body = await res.json();
    assert(res.status === 200, 'Expected 200');
    assert(body.data.location === 'Ground Floor Kitchen (Main)', 'Location not updated');
    assert(body.data.purchase_price === 64500, 'Price not updated');
  })) passed++;

  let activeWarrantyId = null;
  let expiringWarrantyId = null;
  let expiredWarrantyId = null;

  // 7. Add Warranties with dynamic status calculation
  total++;
  if (await runTest('7. Add warranties & verify dynamic statuses (active, expiring_soon, expired)', async () => {
    // Date validation: end date before start date
    const resInvalid = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}/warranties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        warranty_type: 'manufacturer',
        start_date: '2026-05-10',
        end_date: '2026-01-01'
      })
    });
    assert(resInvalid.status === 400, 'Expected 400 when end date is before start date');

    // 1. Active Warranty on Refrigerator (Ends in 1 year)
    const resActive = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}/warranties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        warranty_type: 'manufacturer',
        provider: 'Samsung Care',
        start_date: subDays(180),
        end_date: addDays(365),
        warranty_notes: '1 year comprehensive + 10 years compressor'
      })
    });
    const bodyActive = await resActive.json();
    assert(resActive.status === 201, 'Expected 201');
    assert(bodyActive.data.status === 'active', `Expected active status, got ${bodyActive.data.status}`);
    activeWarrantyId = bodyActive.data.id;

    // 2. Expiring Soon Warranty on Washing Machine (Ends in 15 days)
    const resExpiring = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${washerId}/warranties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        warranty_type: 'extended',
        provider: 'Reliance ResQ',
        start_date: subDays(350),
        end_date: addDays(15),
        warranty_notes: 'Expiring in 2 weeks'
      })
    });
    const bodyExpiring = await resExpiring.json();
    assert(resExpiring.status === 201, 'Expected 201');
    assert(bodyExpiring.data.status === 'expiring_soon', `Expected expiring_soon, got ${bodyExpiring.data.status}`);
    expiringWarrantyId = bodyExpiring.data.id;

    // 3. Expired Warranty on AC (Ended 30 days ago)
    const resExpired = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${acId}/warranties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        warranty_type: 'manufacturer',
        provider: 'Daikin India',
        start_date: subDays(395),
        end_date: subDays(30),
        warranty_notes: 'Standard 1 year warranty expired'
      })
    });
    const bodyExpired = await resExpired.json();
    assert(resExpired.status === 201, 'Expected 201');
    assert(bodyExpired.data.status === 'expired', `Expected expired, got ${bodyExpired.data.status}`);
    expiredWarrantyId = bodyExpired.data.id;

    // Check dashboard summary expiring count
    const listRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const listBody = await listRes.json();
    assert(listBody.summary.expiring_soon_warranties === 1, `Expected 1 expiring soon, got ${listBody.summary.expiring_soon_warranties}`);
  })) passed++;

  // 8. Update and Delete Warranty
  total++;
  if (await runTest('8. Update and delete warranty record', async () => {
    // Update notes
    const updateRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}/warranties/${activeWarrantyId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        warranty_notes: 'Updated notes: compressor covered until 2035'
      })
    });
    const updateBody = await updateRes.json();
    assert(updateRes.status === 200, 'Expected 200 on warranty update');
    assert(updateBody.data.warranty_notes.includes('2035'), 'Notes not updated');

    // Delete expired warranty on AC
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${acId}/warranties/${expiredWarrantyId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(delRes.status === 200, 'Expected 200 on warranty delete');

    // Verify it is gone
    const getRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${acId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const getBody = await getRes.json();
    assert(getBody.data.warranties.length === 0, 'Expired warranty should be removed');
  })) passed++;

  let serviceId1 = null;

  // 9. Add, Update & Delete Service History Record
  total++;
  if (await runTest('9. Manage appliance service history (Add, Update, Delete)', async () => {
    // 1. Add Service Record
    const addRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${acId}/services`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        service_date: subDays(5),
        service_type: 'Gas Leakage & Coil Repair',
        service_provider: 'Urban Company Pro',
        description: 'Fixed refrigerant leak and cleaned outdoor condenser unit',
        service_cost: 2400,
        currency: 'INR',
        next_service_date: addDays(180)
      })
    });
    const addBody = await addRes.json();
    assert(addRes.status === 201, 'Expected 201 on service record creation');
    assert(addBody.data.service_cost === 2400, 'Service cost mismatch');
    serviceId1 = addBody.data.id;

    // 2. Update Service Record
    const updRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${acId}/services/${serviceId1}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        service_cost: 2600,
        description: 'Fixed refrigerant leak and replaced capacitor'
      })
    });
    const updBody = await updRes.json();
    assert(updRes.status === 200, 'Expected 200 on service update');
    assert(updBody.data.service_cost === 2600, 'Updated cost mismatch');

    // 3. Verify in Appliance Details
    const detRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${acId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const detBody = await detRes.json();
    assert(detBody.data.service_history.length === 1, 'Expected 1 service history item');
    assert(detBody.data.service_history[0].service_provider === 'Urban Company Pro', 'Provider mismatch');

    // 4. Delete Service Record
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${acId}/services/${serviceId1}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(delRes.status === 200, 'Expected 200 on service delete');
  })) passed++;

  // 10. Role-Based Access Control (RBAC): Member has Read-Only permissions
  total++;
  if (await runTest('10. RBAC: Household Member has Read-Only access (Forbidden on Create, Update, Delete)', async () => {
    // Amit (member) can read appliances
    const readRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      headers: { 'Authorization': `Bearer ${amitToken}` }
    });
    assert(readRes.status === 200, 'Member should be allowed to view appliances');

    // Amit (member) cannot create an appliance
    const createRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({
        name: 'Toaster',
        category_id: kitchenCatId
      })
    });
    assert(createRes.status === 403, `Expected 403 for member creation, got ${createRes.status}`);

    // Amit cannot update an appliance
    const updateRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({ name: 'Hacked Fridge' })
    });
    assert(updateRes.status === 403, `Expected 403 for member update, got ${updateRes.status}`);

    // Amit cannot delete an appliance
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${amitToken}` }
    });
    assert(delRes.status === 403, `Expected 403 for member delete, got ${delRes.status}`);

    // Amit cannot add warranty
    const warRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}/warranties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({ start_date: '2026-01-01', end_date: '2027-01-01' })
    });
    assert(warRes.status === 403, `Expected 403 for member warranty add, got ${warRes.status}`);
  })) passed++;

  // 11. Cross-Household IDOR Protection
  total++;
  if (await runTest('11. Cross-Household IDOR isolation: Priya cannot view or edit Rahul appliances', async () => {
    // Priya tries to access Rahul's household appliances
    const res1 = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res1.status === 403, `Expected 403 Forbidden for non-member, got ${res1.status}`);

    // Priya tries to access Rahul's fridge detail via her own household URL
    const res2 = await fetch(`${BASE_URL}/households/${priyaHomeId}/appliances/${fridgeId}`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res2.status === 404, `Expected 404 Not Found for appliance not in household, got ${res2.status}`);

    // Priya tries to delete Rahul's fridge using her household ID
    const res3 = await fetch(`${BASE_URL}/households/${priyaHomeId}/appliances/${fridgeId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res3.status === 404, `Expected 404 Not Found, got ${res3.status}`);
  })) passed++;

  // 12. Delete appliance and verify cascading removal
  total++;
  if (await runTest('12. Delete appliance and verify cascading deletion', async () => {
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const delBody = await delRes.json();
    assert(delRes.status === 200, 'Expected 200 on delete appliance');
    assert(delBody.success === true, 'Expected success: true');

    // Confirm appliance is gone
    const checkRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances/${fridgeId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(checkRes.status === 404, 'Expected 404 after appliance deleted');

    // Confirm cascaded warranties are removed from DB
    const [warRows] = await pool.execute('SELECT * FROM appliance_warranties WHERE appliance_id = ?', [fridgeId]);
    assert(warRows.length === 0, 'Expected 0 warranties remaining for deleted appliance');
  })) passed++;

  console.log('\n------------------------------------------------------');
  console.log(`Phase 5 Appliance Tests: ${passed}/${total} passed`);
  console.log('------------------------------------------------------\n');

  if (server) {
    server.close();
  }
  await closePool();

  if (passed !== total) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error in tests:', err);
  if (server) server.close();
  closePool().then(() => process.exit(1));
});
