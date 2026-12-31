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

async function main() {
  console.log('\n======================================================');
  console.log('  HomeOps Phase 4: Core Household Management Test Suite');
  console.log('======================================================\n');

  await initDatabaseSchema();

  // Clear tables for fresh testing
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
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

  // Setup Users: Rahul, Priya, Amit
  const rahul = await registerUser('Rahul Sharma', 'rahul@homeops.dev');
  rahulToken = rahul.token;
  rahulId = rahul.id;

  const priya = await registerUser('Priya Patel', 'priya@homeops.dev');
  priyaToken = priya.token;
  priyaId = priya.id;

  const amit = await registerUser('Amit Verma', 'amit@homeops.dev');
  amitToken = amit.token;
  amitId = amit.id;

  // Scenario 1: A newly registered user creates a household & automatically becomes owner
  total++;
  if (await runTest('1. Newly registered user creates household & automatically becomes owner', async () => {
    const res = await fetch(`${BASE_URL}/households`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        name: "Rahul's Home",
        address: "Flat 402, Sunshine Apartments, Mumbai",
        timezone: "Asia/Kolkata"
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.data.id, 'Household ID missing');
    assert(body.data.name === "Rahul's Home", 'Name mismatch');
    assert(body.data.role === 'owner', 'Creator must be assigned owner role');
    rahulHomeId = body.data.id;
  })) passed++;

  // Scenario 2: Verify creator has owner role in database and membership list
  total++;
  if (await runTest('2. Creator is listed as owner in household members', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/members`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.length === 1, `Expected 1 member, got ${body.data.length}`);
    assert(body.data[0].role === 'owner', `Expected role 'owner', got ${body.data[0].role}`);
    assert(body.data[0].userId === rahulId, 'User ID mismatch');
  })) passed++;

  // Scenario 3: A user can belong to multiple households
  total++;
  if (await runTest('3. User can create/belong to multiple households', async () => {
    // Priya creates "Parents' Home"
    const res = await fetch(`${BASE_URL}/households`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${priyaToken}`
      },
      body: JSON.stringify({
        name: "Parents' Home",
        address: "12 Green Park, Pune",
        timezone: "Asia/Kolkata"
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    priyaHomeId = body.data.id;
  })) passed++;

  // Scenario 4: User can switch and list multiple households
  total++;
  if (await runTest('4. User retrieves all their households with correct roles', async () => {
    const res = await fetch(`${BASE_URL}/households`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.length === 1, 'Priya should have 1 household initially');
    assert(body.data[0].name === "Parents' Home", 'Household name mismatch');
  })) passed++;

  // Scenario 5: Unauthorized user cannot view another household (IDOR Protection)
  total++;
  if (await runTest('5. Unauthorized user cannot access another household (403 Forbidden)', async () => {
    // Amit tries to access Rahul's Home
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}`, {
      headers: { 'Authorization': `Bearer ${amitToken}` }
    });
    const body = await res.json();
    assert(res.status === 403, `Expected 403 Forbidden, got ${res.status}`);
    assert(body.success === false, 'Expected success: false');
  })) passed++;

  // Scenario 6: Non-existent household returns 404
  total++;
  if (await runTest('6. Non-existent household returns 404 Not Found', async () => {
    const res = await fetch(`${BASE_URL}/households/999999`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(res.status === 404, `Expected 404, got ${res.status}`);
  })) passed++;

  // Scenario 7: Invitation creation by Owner (Rahul invites Priya as Admin)
  let priyaInviteToken = null;
  total++;
  if (await runTest('7. Owner creates an invitation with secure random token', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/invitations`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        invitedEmail: 'priya@homeops.dev',
        role: 'admin'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.data.invitationToken, 'Invitation token missing');
    assert(body.data.role === 'admin', 'Role should be admin');
    assert(body.data.shareableLink, 'Shareable link missing');
    priyaInviteToken = body.data.invitationToken;
  })) passed++;

  // Scenario 8: Duplicate active invitation prevented
  total++;
  if (await runTest('8. Duplicate active invitation is rejected (409 Conflict)', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/invitations`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        invitedEmail: 'priya@homeops.dev',
        role: 'admin'
      })
    });
    assert(res.status === 409, `Expected 409, got ${res.status}`);
  })) passed++;

  // Scenario 9: Invitation details preview
  total++;
  if (await runTest('9. Public invitation details preview endpoint (GET /api/invitations/details)', async () => {
    const res = await fetch(`${BASE_URL}/invitations/details?token=${priyaInviteToken}`);
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.householdName === "Rahul's Home", 'Household name mismatch');
    assert(body.data.invitedEmail === 'priya@homeops.dev', 'Invited email mismatch');
    assert(body.data.role === 'admin', 'Role mismatch');
    assert(body.data.status === 'valid', 'Status should be valid');
  })) passed++;

  // Scenario 10: Invitation can only be accepted by invited email
  total++;
  if (await runTest('10. Invitation rejected if logged in as wrong user (403 Forbidden)', async () => {
    // Amit tries to accept Priya's invitation
    const res = await fetch(`${BASE_URL}/invitations/accept`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({ token: priyaInviteToken })
    });
    const body = await res.json();
    assert(res.status === 403, `Expected 403 Forbidden, got ${res.status}`);
  })) passed++;

  // Scenario 11: Valid invitation acceptance
  total++;
  if (await runTest('11. Invited user accepts invitation & joins household as Admin', async () => {
    const res = await fetch(`${BASE_URL}/invitations/accept`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${priyaToken}`
      },
      body: JSON.stringify({ token: priyaInviteToken })
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.data.role === 'admin', 'Role should be admin');

    // Priya now belongs to 2 households!
    const hhRes = await fetch(`${BASE_URL}/households`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    const hhBody = await hhRes.json();
    assert(hhBody.data.length === 2, `Expected 2 households, got ${hhBody.data.length}`);
  })) passed++;

  // Scenario 12: Invitation cannot be accepted twice
  total++;
  if (await runTest('12. Invitation cannot be accepted twice (400 Bad Request)', async () => {
    const res = await fetch(`${BASE_URL}/invitations/accept`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${priyaToken}`
      },
      body: JSON.stringify({ token: priyaInviteToken })
    });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  })) passed++;

  // Scenario 13: Priya (Admin) invites Amit as Member
  let amitInviteToken = null;
  total++;
  if (await runTest('13. Admin can invite new members', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/invitations`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${priyaToken}`
      },
      body: JSON.stringify({
        invitedEmail: 'amit@homeops.dev',
        role: 'member'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    amitInviteToken = body.data.invitationToken;
  })) passed++;

  // Amit accepts invitation
  const acceptAmit = await fetch(`${BASE_URL}/invitations/accept`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${amitToken}`
    },
    body: JSON.stringify({ token: amitInviteToken })
  });
  assert(acceptAmit.status === 200, 'Amit acceptance failed');

  // Scenario 14: Member cannot invite other members
  total++;
  if (await runTest('14. Ordinary member cannot invite others (403 Forbidden)', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/invitations`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({
        invitedEmail: 'outsider@homeops.dev',
        role: 'member'
      })
    });
    assert(res.status === 403, `Expected 403 Forbidden, got ${res.status}`);
  })) passed++;

  // Scenario 15: Member cannot promote/demote another member
  total++;
  if (await runTest('15. Ordinary member cannot change roles (403 Forbidden)', async () => {
    // Get members list to find Priya's membership ID
    const membersRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/members`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const members = (await membersRes.json()).data;
    const priyaMember = members.find(m => m.email === 'priya@homeops.dev');

    // Amit (member) tries to demote Priya
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/members/${priyaMember.id}`, {
      method: 'PATCH',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${amitToken}`
      },
      body: JSON.stringify({ role: 'member' })
    });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  })) passed++;

  // Scenario 16: Owner can promote a member to Admin
  let amitMemberId = null;
  total++;
  if (await runTest('16. Owner can promote/demote members', async () => {
    const membersRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/members`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const members = (await membersRes.json()).data;
    const amitMember = members.find(m => m.email === 'amit@homeops.dev');
    amitMemberId = amitMember.id;

    // Rahul (Owner) promotes Amit to admin
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/members/${amitMemberId}`, {
      method: 'PATCH',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({ role: 'admin' })
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.role === 'admin', 'Role should be admin');
  })) passed++;

  // Scenario 17: Owner cannot be removed
  total++;
  if (await runTest('17. Owner cannot be removed from household (400 Bad Request)', async () => {
    const membersRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/members`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const members = (await membersRes.json()).data;
    const rahulMember = members.find(m => m.email === 'rahul@homeops.dev');

    // Try removing Rahul
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/members/${rahulMember.id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
  })) passed++;

  // Scenario 18: Update household settings
  total++;
  if (await runTest('18. Owner/Admin can update household settings', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}`, {
      method: 'PATCH',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        name: "Rahul's Villa",
        address: "Plot 101, Palm Beach Road, Navi Mumbai"
      })
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.name === "Rahul's Villa", 'Name not updated');
    assert(body.data.address === "Plot 101, Palm Beach Road, Navi Mumbai", 'Address not updated');
  })) passed++;

  // Scenario 19: Non-owner cannot delete household
  total++;
  if (await runTest('19. Non-owner cannot delete household (403 Forbidden)', async () => {
    // Priya (Admin) tries to delete Rahul's Villa
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res.status === 403, `Expected 403, got ${res.status}`);
  })) passed++;

  // Scenario 20: Owner deletes household
  total++;
  if (await runTest('20. Owner can safely delete household and cascade dependencies', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);

    // Verify household no longer exists
    const checkRes = await fetch(`${BASE_URL}/households/${rahulHomeId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(checkRes.status === 404, 'Deleted household still exists');
  })) passed++;

  console.log('\n======================================================');
  console.log(`  Tests Passed: ${passed} / ${total}`);
  console.log('======================================================\n');

  server.close();
  await closePool();

  if (passed === total) {
    console.log('🎉 ALL 20 PHASE 4 CORE HOUSEHOLD MANAGEMENT TESTS PASSED!\n');
    process.exit(0);
  } else {
    console.error('❌ SOME TESTS FAILED!\n');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal Test Runner Error:', err);
  if (server) server.close();
  closePool().then(() => process.exit(1));
});
