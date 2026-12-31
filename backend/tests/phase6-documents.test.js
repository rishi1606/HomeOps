import http from 'http';
import fs from 'fs';
import path from 'path';
import app from '../src/app.js';
import { pool, closePool } from '../src/config/database.js';
import { initDatabaseSchema } from '../src/config/initDb.js';
import { STORAGE_ROOT, TEMP_DIR } from '../src/services/storage.service.js';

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

// Minimal valid PDF, PNG, and JPEG buffers
const VALID_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/MediaBox[0 0 300 144]/Parent 2 0 R/Resources<<>>>>endobj\nxref\n0 4\n0000000000 65535 f\n0000000018 00000 n\n0000000077 00000 n\n0000000147 00000 n\ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n239\n%%EOF\n',
  'utf-8'
);

const VALID_PNG_BUFFER = Buffer.from(
  '89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000A49444154789C63000100000500010D0A2DB40000000049454E44AE426082',
  'hex'
);

const VALID_JPEG_BUFFER = Buffer.from([
  0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01,
  0x00, 0x60, 0x00, 0x60, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06,
  0x07, 0x06, 0x05, 0x08, 0xFF, 0xD9
]);

async function main() {
  console.log('\n======================================================');
  console.log('  HomeOps Phase 6: Document Management Test Suite');
  console.log('======================================================\n');

  await initDatabaseSchema();

  // Clear tables for fresh testing
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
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
  let rahulApplianceId = null;
  let priyaApplianceId = null;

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

  // Get a category ID for appliances
  const catRes = await fetch(`${BASE_URL}/appliance-categories`, {
    headers: { 'Authorization': `Bearer ${rahulToken}` }
  });
  const catBody = await catRes.json();
  const kitchenCatId = catBody.data[0].id;

  // Create Appliance in Rahul's home (Samsung Refrigerator)
  const rAppRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${rahulToken}`
    },
    body: JSON.stringify({
      name: 'Samsung Double Door Refrigerator',
      category_id: kitchenCatId,
      brand: 'Samsung',
      model_number: 'RF28R7351SR'
    })
  });
  const rAppBody = await rAppRes.json();
  rahulApplianceId = rAppBody.data.id;

  // Create Appliance in Priya's home (LG Microwave)
  const pAppRes = await fetch(`${BASE_URL}/households/${priyaHomeId}/appliances`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${priyaToken}`
    },
    body: JSON.stringify({
      name: 'LG Smart Inverter Microwave',
      category_id: kitchenCatId,
      brand: 'LG',
      model_number: 'MS2336GIB'
    })
  });
  const pAppBody = await pAppRes.json();
  priyaApplianceId = pAppBody.data.id;

  let invoiceDocId = null;
  let manualDocId = null;
  let photoDocId = null;

  // 1. Upload valid PDF document
  total++;
  if (await runTest('1. Upload valid PDF document with metadata', async () => {
    const formData = new FormData();
    formData.append('file', new Blob([VALID_PDF_BUFFER], { type: 'application/pdf' }), 'refrigerator_invoice.pdf');
    formData.append('title', 'Refrigerator Purchase Tax Invoice');
    formData.append('category', 'invoice');
    formData.append('description', 'Official retail invoice from Reliance Digital');

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.success === true, 'Expected success: true');
    assert(body.data.id, 'Expected document ID');
    assert(body.data.category === 'invoice', 'Expected category invoice');
    assert(body.data.file_extension === '.pdf', 'Expected .pdf extension');
    assert(!body.data.storage_path, 'Physical storage_path must NOT be leaked to frontend');
    invoiceDocId = body.data.id;
  })) passed++;

  // 2. Upload valid image document (PNG)
  total++;
  if (await runTest('2. Upload valid PNG image document', async () => {
    const formData = new FormData();
    formData.append('file', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'serial_plate_photo.png');
    formData.append('title', 'Appliance Serial Number Plate Photo');
    formData.append('category', 'other');

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.file_extension === '.png', 'Expected .png extension');
    photoDocId = body.data.id;
  })) passed++;

  // 3. Reject unsupported file extension
  total++;
  if (await runTest('3. Reject unsupported file extension (.exe / .txt)', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['fake script content'], { type: 'text/plain' }), 'payload.sh');
    formData.append('title', 'Shell Script');
    formData.append('category', 'other');

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    assert(res.status === 400, `Expected 400 Bad Request, got ${res.status}`);
  })) passed++;

  // 4. Reject spoofed MIME type (text file with fake image/jpeg header)
  total++;
  if (await runTest('4. Reject spoofed MIME type (HTML file disguised as image/jpeg)', async () => {
    const fakeBuffer = Buffer.from('<html><script>alert(1)</script></html>', 'utf-8');
    const formData = new FormData();
    formData.append('file', new Blob([fakeBuffer], { type: 'image/jpeg' }), 'malicious.jpg');
    formData.append('title', 'Fake Image');
    formData.append('category', 'other');

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    const body = await res.json();
    assert(res.status === 400, `Expected 400 Bad Request, got ${res.status}`);
    assert(body.message.includes('validation failed') || body.message.includes('not match'), 'Expected signature error');
  })) passed++;

  // 5. Reject file with invalid signature (fake PDF)
  total++;
  if (await runTest('5. Reject file with invalid PDF signature', async () => {
    const fakePdfBuffer = Buffer.from('Random binary garbage that is not a real PDF file', 'utf-8');
    const formData = new FormData();
    formData.append('file', new Blob([fakePdfBuffer], { type: 'application/pdf' }), 'corrupt.pdf');
    formData.append('title', 'Corrupt Document');
    formData.append('category', 'manual');

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    assert(res.status === 400, `Expected 400 Bad Request, got ${res.status}`);
  })) passed++;

  // 6. Reject file exceeding size limit
  total++;
  if (await runTest('6. Reject files exceeding upload size limit', async () => {
    // 16MB buffer (exceeds 15MB limit)
    const largeBuffer = Buffer.alloc(16 * 1024 * 1024, 0);
    const formData = new FormData();
    formData.append('file', new Blob([largeBuffer], { type: 'application/pdf' }), 'huge.pdf');
    formData.append('title', 'Huge File');
    formData.append('category', 'manual');

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    assert(res.status === 400, `Expected 400 Bad Request for oversized file, got ${res.status}`);
  })) passed++;

  // 7. Associate document with appliance in same household
  total++;
  if (await runTest('7. Associate document with appliance in same household', async () => {
    const formData = new FormData();
    formData.append('file', new Blob([VALID_PDF_BUFFER], { type: 'application/pdf' }), 'samsung_manual.pdf');
    formData.append('title', 'Samsung Refrigerator User Manual & Guide');
    formData.append('category', 'manual');
    formData.append('applianceId', String(rahulApplianceId));

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    const body = await res.json();
    assert(res.status === 201, `Expected 201, got ${res.status}`);
    assert(body.data.appliance_id === rahulApplianceId, 'Appliance ID mismatch');
    manualDocId = body.data.id;
  })) passed++;

  // 8. Prevent associating appliance from another household (IDOR protection)
  total++;
  if (await runTest('8. Reject associating appliance from another household', async () => {
    const formData = new FormData();
    formData.append('file', new Blob([VALID_PDF_BUFFER], { type: 'application/pdf' }), 'stolen.pdf');
    formData.append('title', 'Cross Household Link');
    formData.append('category', 'invoice');
    formData.append('applianceId', String(priyaApplianceId)); // Belongs to Priya, not Rahul

    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${rahulToken}` },
      body: formData
    });
    const body = await res.json();
    assert(res.status === 400, `Expected 400 Bad Request, got ${res.status}`);
    assert(body.message.includes('not found in this household'), 'Expected household validation message');
  })) passed++;

  // 9. List documents with pagination, sorting & summary metrics
  total++;
  if (await runTest('9. List documents with pagination and summary statistics', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents?page=1&limit=10`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.length === 3, `Expected 3 documents, got ${body.data.length}`);
    assert(body.pagination.total === 3, 'Total items should be 3');
    assert(body.summary.total_documents === 3, 'Summary total documents mismatch');
    assert(body.summary.total_storage_bytes > 0, 'Total storage bytes should be positive');

    // Verify storage path is never leaked in document listing
    assert(!body.data[0].storage_path, 'storage_path must not be exposed');
    assert(body.data.some(d => d.appliance_name === 'Samsung Double Door Refrigerator'), 'Joined appliance name missing');
  })) passed++;

  // 10. Search documents by title & original filename
  total++;
  if (await runTest('10. Search documents by title and filename', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents?search=Invoice`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, 'Expected 200');
    assert(body.data.length === 1, `Expected 1 match for Invoice, got ${body.data.length}`);
    assert(body.data[0].id === invoiceDocId, 'Document ID mismatch on search');
  })) passed++;

  // 11. Filter documents by category and appliance
  total++;
  if (await runTest('11. Filter documents by category and appliance ID', async () => {
    // By category
    const catRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents?category=manual`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const catBody = await catRes.json();
    assert(catBody.data.length === 1, 'Expected 1 manual document');
    assert(catBody.data[0].id === manualDocId, 'Manual ID mismatch');

    // By appliance
    const appRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents?applianceId=${rahulApplianceId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const appBody = await appRes.json();
    assert(appBody.data.length === 1, 'Expected 1 document linked to appliance');
    assert(appBody.data[0].id === manualDocId, 'Document appliance filter mismatch');
  })) passed++;

  // 12. Document details endpoint
  total++;
  if (await runTest('12. Get document details with joined appliance info', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents/${manualDocId}`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.id === manualDocId, 'Document ID mismatch');
    assert(body.data.appliance_name === 'Samsung Double Door Refrigerator', 'Appliance name missing');
    assert(body.data.uploader_name === 'Rahul Sharma', 'Uploader name missing');
  })) passed++;

  // 13. Update document metadata
  total++;
  if (await runTest('13. Update document title, description and category', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents/${manualDocId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${rahulToken}`
      },
      body: JSON.stringify({
        title: 'Updated Samsung Manual v2.0',
        description: 'Includes English and Hindi maintenance guides',
        category: 'manual'
      })
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(body.data.title === 'Updated Samsung Manual v2.0', 'Title not updated');
    assert(body.data.description.includes('Hindi'), 'Description not updated');
  })) passed++;

  // 14. Preview document (inline safe preview stream)
  total++;
  if (await runTest('14. Safe inline document preview endpoint (GET /preview)', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents/${invoiceDocId}/preview`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.headers.get('Content-Disposition').includes('inline'), 'Expected inline disposition');
    assert(res.headers.get('Content-Type') === 'application/pdf', 'Expected application/pdf type');
    assert(res.headers.get('X-Content-Type-Options') === 'nosniff', 'Expected nosniff header');

    const bytes = await res.arrayBuffer();
    assert(bytes.byteLength === VALID_PDF_BUFFER.byteLength, 'Streamed bytes length mismatch');
  })) passed++;

  // 15. Download document (attachment download stream)
  total++;
  if (await runTest('15. Secure document download endpoint (GET /download)', async () => {
    const res = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents/${photoDocId}/download`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.headers.get('Content-Disposition').includes('attachment'), 'Expected attachment disposition');
    assert(res.headers.get('Content-Type') === 'image/png', 'Expected image/png type');

    const bytes = await res.arrayBuffer();
    assert(bytes.byteLength === VALID_PNG_BUFFER.byteLength, 'Streamed bytes length mismatch');
  })) passed++;

  // 16. Cross-household access prevention (IDOR protection)
  total++;
  if (await runTest('16. Cross-household IDOR protection: Priya cannot view, download or delete Rahul document', async () => {
    // Priya tries to get Rahul's document details
    const res1 = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents/${invoiceDocId}`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res1.status === 403, `Expected 403 Forbidden for non-member, got ${res1.status}`);

    // Priya tries to download Rahul's document via her own household URL
    const res2 = await fetch(`${BASE_URL}/households/${priyaHomeId}/documents/${invoiceDocId}/download`, {
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res2.status === 404, `Expected 404 Not Found for document outside household, got ${res2.status}`);

    // Priya tries to delete Rahul's document via her household ID
    const res3 = await fetch(`${BASE_URL}/households/${priyaHomeId}/documents/${invoiceDocId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${priyaToken}` }
    });
    assert(res3.status === 404, `Expected 404 Not Found, got ${res3.status}`);
  })) passed++;

  // 17. Prevent unauthorized uploads and deletions (RBAC: Member cannot upload or delete)
  total++;
  if (await runTest('17. RBAC: Ordinary member cannot upload or delete documents (403 Forbidden)', async () => {
    // Amit is a MEMBER in Rahul's home
    const formData = new FormData();
    formData.append('file', new Blob([VALID_PDF_BUFFER], { type: 'application/pdf' }), 'member_upload.pdf');
    formData.append('title', 'Member Upload Attempt');
    formData.append('category', 'receipt');

    const uploadRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${amitToken}` },
      body: formData
    });
    assert(uploadRes.status === 403, `Expected 403 Forbidden for member upload, got ${uploadRes.status}`);

    // Amit tries to delete a document
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents/${invoiceDocId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${amitToken}` }
    });
    assert(delRes.status === 403, `Expected 403 Forbidden for member deletion, got ${delRes.status}`);
  })) passed++;

  // 18. Delete document (verifies metadata removed from DB and physical file removed from disk)
  total++;
  if (await runTest('18. Safely delete document and verify filesystem + database cleanup', async () => {
    // Get stored path from DB before deletion
    const [rows] = await pool.execute('SELECT storage_path FROM documents WHERE id = ?', [photoDocId]);
    const storedRelPath = rows[0].storage_path;
    const fullDiskPath = path.resolve(STORAGE_ROOT, storedRelPath);
    assert(fs.existsSync(fullDiskPath), 'File should exist on disk before deletion');

    // Delete
    const delRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/documents/${photoDocId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    assert(delRes.status === 200, `Expected 200 on delete, got ${delRes.status}`);

    // Confirm DB record is removed
    const [checkDb] = await pool.execute('SELECT id FROM documents WHERE id = ?', [photoDocId]);
    assert(checkDb.length === 0, 'Database record must be deleted');

    // Confirm physical file is removed from disk
    assert(!fs.existsSync(fullDiskPath), 'Physical file on disk must be removed');
  })) passed++;

  // 19. Verify temporary directory is clean (no lingering files after tests/rejections)
  total++;
  if (await runTest('19. Verify temporary file cleanup (no lingering files in temp directory)', async () => {
    const tempFiles = await fs.promises.readdir(TEMP_DIR);
    assert(tempFiles.length === 0, `Temp directory should be empty, but found: ${tempFiles.join(', ')}`);
  })) passed++;

  // 20. Verify appliance endpoints still work (regression check)
  total++;
  if (await runTest('20. Regression check: Verify appliance endpoints still operate seamlessly', async () => {
    const appListRes = await fetch(`${BASE_URL}/households/${rahulHomeId}/appliances`, {
      headers: { 'Authorization': `Bearer ${rahulToken}` }
    });
    const appListBody = await appListRes.json();
    assert(appListRes.status === 200, 'Appliance listing should succeed');
    assert(appListBody.data.length >= 1, 'Appliances should still exist');
  })) passed++;

  console.log('\n------------------------------------------------------');
  console.log(`Phase 6 Document Tests: ${passed}/${total} passed`);
  console.log('------------------------------------------------------\n');

  if (server) server.close();
  await closePool();

  if (passed !== total) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error in Phase 6 tests:', err);
  if (server) server.close();
  closePool().then(() => process.exit(1));
});
