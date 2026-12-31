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

async function main() {
  console.log('\n======================================================');
  console.log('  HomeOps Phase 3: Auth & Authorization Test Suite');
  console.log('======================================================\n');

  // Ensure DB schema initialized
  await initDatabaseSchema();

  // Clean test tables
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('TRUNCATE TABLE household_invitations');
    await connection.query('TRUNCATE TABLE household_members');
    await connection.query('TRUNCATE TABLE households');
    await connection.query('TRUNCATE TABLE password_reset_tokens');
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

  let user1Token = null;
  let user1Cookie = null;
  let user1RefreshToken = null;
  let user1Id = null;
  let household1Id = null;

  let user2Token = null;
  let user2Cookie = null;
  let user2Id = null;

  let passed = 0;
  let total = 0;

  const testUser1 = {
    name: 'Alice Owner',
    email: 'alice@homeops.dev',
    password: 'Password123'
  };

  const testUser2 = {
    name: 'Bob Member',
    email: 'bob@homeops.dev',
    password: 'Password123'
  };

  // Test 1: Successful Registration
  total++;
  if (await runTest('1. Successful user registration', async () => {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testUser1)
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.success === true, 'Response success should be true');
    assert(body.data.user.email === 'alice@homeops.dev', 'Email mismatch');
    assert(!body.data.user.password_hash, 'Password hash must NOT be returned');
    assert(body.data.accessToken, 'Access token missing');
    
    user1Id = body.data.user.id;
    user1Token = body.data.accessToken;

    // Capture set-cookie headers
    const setCookie = res.headers.get('set-cookie');
    assert(setCookie && setCookie.includes('accessToken'), 'accessToken cookie missing');
    assert(setCookie && setCookie.includes('refreshToken'), 'refreshToken cookie missing');
    assert(setCookie.includes('HttpOnly'), 'Cookies must be HttpOnly');
    user1Cookie = setCookie;
  })) passed++;

  // Test 2: Duplicate Email Registration
  total++;
  if (await runTest('2. Duplicate email registration rejection (409)', async () => {
    const res = await fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testUser1)
    });
    const body = await res.json();
    assert(res.status === 409, `Expected 409, got ${res.status}`);
    assert(body.success === false, 'Expected success: false');
  })) passed++;

  // Test 3: Concurrent Duplicate Registration
  total++;
  if (await runTest('3. Concurrent duplicate registration safety', async () => {
    const concurrentEmail = 'concurrent@homeops.dev';
    const req1 = fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Conc User', email: concurrentEmail, password: 'Password123' })
    });
    const req2 = fetch(`${BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Conc User', email: concurrentEmail, password: 'Password123' })
    });

    const [res1, res2] = await Promise.all([req1, req2]);
    const statuses = [res1.status, res2.status].sort();
    assert(statuses[0] === 201 && statuses[1] === 409, `Expected [201, 409], got ${JSON.stringify(statuses)}`);
  })) passed++;

  // Test 4: Invalid Login (Wrong password)
  total++;
  if (await runTest('4. Invalid login credentials rejection (401)', async () => {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser1.email, password: 'WrongPassword999' })
    });
    const body = await res.json();
    assert(res.status === 401, `Expected 401, got ${res.status}`);
    assert(body.success === false, 'Expected success: false');
  })) passed++;

  // Test 5: Successful Login
  total++;
  if (await runTest('5. Successful login & session generation', async () => {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testUser1.email, password: testUser1.password })
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.accessToken, 'Access token missing');
    assert(body.data.user.email === testUser1.email, 'Email mismatch');

    user1Token = body.data.accessToken;
    user1Cookie = res.headers.get('set-cookie');

    // Extract refreshToken value from cookie
    const match = user1Cookie.match(/refreshToken=([^;]+)/);
    assert(match, 'refreshToken cookie not found');
    user1RefreshToken = match[1];
  })) passed++;

  // Test 6: Authenticated User Profile (GET /api/auth/me)
  total++;
  if (await runTest('6. Authenticated user profile retrieval (GET /api/auth/me)', async () => {
    const res = await fetch(`${BASE_URL}/auth/me`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.user.id === user1Id, 'User ID mismatch');
    assert(Array.isArray(body.data.households), 'Households array missing');
  })) passed++;

  // Test 7: Unauthorized Request without Token (401)
  total++;
  if (await runTest('7. Protected endpoint rejection without token (401)', async () => {
    const res = await fetch(`${BASE_URL}/auth/me`);
    assert(res.status === 401, `Expected 401, got ${res.status}`);
  })) passed++;

  // Test 8: Refresh Token Rotation
  total++;
  if (await runTest('8. Refresh token rotation & session update', async () => {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Cookie': `refreshToken=${user1RefreshToken}`
      }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.data.accessToken, 'New access token missing');
    assert(body.data.accessToken !== user1Token, 'Access token should be rotated');

    const newCookies = res.headers.get('set-cookie');
    assert(newCookies && newCookies.includes('refreshToken'), 'New refresh token cookie missing');
    
    // Save new tokens
    user1Token = body.data.accessToken;
    const match = newCookies.match(/refreshToken=([^;]+)/);
    const newRefreshToken = match[1];

    // Attempting to reuse the old refresh token must fail (Token Reuse Detection)
    const reuseRes = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Cookie': `refreshToken=${user1RefreshToken}`
      }
    });
    assert(reuseRes.status === 401, `Old token should be rejected with 401, got ${reuseRes.status}`);

    user1RefreshToken = newRefreshToken;
  })) passed++;

  // Register User 2 for household tests
  const reg2 = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(testUser2)
  });
  const reg2Body = await reg2.json();
  user2Id = reg2Body.data.user.id;
  user2Token = reg2Body.data.accessToken;

  // Test 9: Create Household (User 1 becomes OWNER)
  total++;
  if (await runTest('9. Household creation & OWNER assignment (Atomic Transaction)', async () => {
    const res = await fetch(`${BASE_URL}/households`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({
        name: "Maple Grove Manor",
        address: "742 Evergreen Terrace",
        timezone: "America/New_York"
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.data.id, 'Household ID missing');
    assert(body.data.role.toLowerCase() === 'owner', 'Creator must be assigned owner role');
    household1Id = body.data.id;
  })) passed++;

  // Test 10: List Households for Member
  total++;
  if (await runTest('10. List user households (GET /api/households)', async () => {
    const res = await fetch(`${BASE_URL}/households`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.length === 1, `Expected 1 household, got ${body.data.length}`);
    assert(body.data[0].id === household1Id, 'Household ID mismatch');
    assert(body.data[0].role.toLowerCase() === 'owner', 'Role must be OWNER');
  })) passed++;

  // Test 11: Cross-Household IDOR Protection (User 2 attempts to access User 1's household)
  total++;
  if (await runTest('11. Cross-household IDOR protection (User 2 access User 1 household -> 403 Forbidden)', async () => {
    const res = await fetch(`${BASE_URL}/households/${household1Id}`, {
      headers: { 'Authorization': `Bearer ${user2Token}` }
    });
    const body = await res.json();
    assert(res.status === 403, `Expected 403 Forbidden, got ${res.status}`);
    assert(body.success === false, 'Expected success: false');
  })) passed++;

  // Test 12: Household Member Invitation (Owner invites Member)
  let inviteToken = null;
  total++;
  if (await runTest('12. Household invitation generation by Owner (POST /api/households/:id/invitations)', async () => {
    const res = await fetch(`${BASE_URL}/households/${household1Id}/invitations`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user1Token}`
      },
      body: JSON.stringify({
        invitedEmail: 'newmember@homeops.dev',
        role: 'MEMBER'
      })
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.invitationToken, 'Invitation token missing');
    inviteToken = body.data.invitationToken;
  })) passed++;

  // Test 13: List Household Members
  total++;
  if (await runTest('13. List household members (GET /api/households/:id/members)', async () => {
    const res = await fetch(`${BASE_URL}/households/${household1Id}/members`, {
      headers: { 'Authorization': `Bearer ${user1Token}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.length === 1, 'Should have 1 member initially');
    assert(body.data[0].role.toLowerCase() === 'owner', 'Member role should be OWNER');
  })) passed++;

  // Test 14: SQL Injection Attempt Protection
  total++;
  if (await runTest('14. SQL Injection resistance on login & queries', async () => {
    const sqlInjectionAttempts = [
      "' OR '1'='1",
      "admin' --",
      "\" OR \"\"=\"",
      "1; DROP TABLE users;--"
    ];

    for (const payload of sqlInjectionAttempts) {
      const res = await fetch(`${BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: payload, password: 'Password123' })
      });
      // Should reject safely with 400 or 401, never execute or crash with 500
      assert([400, 401].includes(res.status), `Injection payload '${payload}' caused unexpected status ${res.status}`);
    }

    // Verify users table still intact
    const [rows] = await pool.query('SELECT COUNT(*) as count FROM users');
    assert(rows[0].count >= 2, 'Users table corrupted by injection payload');
  })) passed++;

  // Test 15: Logout and Token Invalidation
  total++;
  if (await runTest('15. Logout & session invalidation', async () => {
    const res = await fetch(`${BASE_URL}/auth/logout`, {
      method: 'POST',
      headers: {
        'Cookie': `refreshToken=${user1RefreshToken}`
      }
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);

    // Verify session revoked in database
    const [sessions] = await pool.execute(
      'SELECT revoked_at FROM user_sessions WHERE user_id = ? AND revoked_at IS NOT NULL',
      [user1Id]
    );
    assert(sessions.length > 0, 'Session was not marked revoked in database');
  })) passed++;

  // Test 16: Logout All Devices
  total++;
  if (await runTest('16. Logout-all revokes all user sessions', async () => {
    // Login User 2 again
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testUser2)
    });
    const loginBody = await loginRes.json();
    const token = loginBody.data.accessToken;

    const res = await fetch(`${BASE_URL}/auth/logout-all`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);

    const [activeSessions] = await pool.execute(
      'SELECT id FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL',
      [user2Id]
    );
    assert(activeSessions.length === 0, 'All sessions should be revoked');
  })) passed++;

  // Summary
  console.log('\n======================================================');
  console.log(`  Tests Passed: ${passed} / ${total}`);
  console.log('======================================================\n');

  // Teardown
  server.close();
  await closePool();

  if (passed === total) {
    console.log('🎉 ALL 16 PHASE 3 AUTH & AUTHORIZATION TESTS PASSED!\n');
    process.exit(0);
  } else {
    console.error('❌ SOME TESTS FAILED!\n');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test Runner Fatal Error:', err);
  if (server) server.close();
  closePool().then(() => process.exit(1));
});
