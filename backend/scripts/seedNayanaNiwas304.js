import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { pool } from '../src/config/database.js';
import { initDatabaseSchema } from '../src/config/initDb.js';
import { STORAGE_ROOT } from '../src/services/storage.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let HOUSEHOLD_ID = 3; // Nayana Niwas 304
let RISHI_ID = '17d72ab3-e6df-4e62-a7a3-1afac9eac209'; // owner
let RAJ_ID = '90241313-90b3-44d3-959b-2f8fb60e3977';   // admin
let DARSH_ID = 'b6639a95-06f7-47eb-b8dc-4ede3b75e36f'; // member

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'HomeOps@2026';

async function ensureDemoUser(defaultId, name, email, passwordHash) {
  const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (existing.length > 0) return existing[0].id;

  await pool.execute(
    'INSERT INTO users (id, name, email, password_hash, is_active, email_verified_at) VALUES (?, ?, ?, ?, TRUE, NOW())',
    [defaultId, name, email, passwordHash]
  );
  return defaultId;
}

async function ensureUsersAndHousehold() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  RISHI_ID = await ensureDemoUser(RISHI_ID, 'Rishi', 'sr4rishi@gmail.com', passwordHash);
  RAJ_ID = await ensureDemoUser(RAJ_ID, 'Raj Shah', 'raj@homeops.dev', passwordHash);
  DARSH_ID = await ensureDemoUser(DARSH_ID, 'Darsh', 'darsh@homeops.dev', passwordHash);

  const [hhRows] = await pool.execute(
    'SELECT id FROM households WHERE name = ? LIMIT 1',
    ['Nayana Niwas 304']
  );
  if (hhRows.length > 0) {
    HOUSEHOLD_ID = Number(hhRows[0].id);
  } else {
    const [ins] = await pool.execute(
      `INSERT INTO households (name, address, timezone, created_by)
       VALUES (?, ?, 'Asia/Kolkata', ?)`,
      ['Nayana Niwas 304', 'Flat 304, Nayana Niwas, Pune', RISHI_ID]
    );
    HOUSEHOLD_ID = Number(ins.insertId);
  }

  for (const [uid, role] of [
    [RISHI_ID, 'owner'],
    [RAJ_ID, 'admin'],
    [DARSH_ID, 'member']
  ]) {
    const [mem] = await pool.execute(
      'SELECT id FROM household_members WHERE household_id = ? AND user_id = ? LIMIT 1',
      [HOUSEHOLD_ID, uid]
    );
    if (mem.length === 0) {
      await pool.execute(
        'INSERT INTO household_members (household_id, user_id, role) VALUES (?, ?, ?)',
        [HOUSEHOLD_ID, uid, role]
      );
    }
  }
}

/**
 * Generates a valid single-page PDF-1.4 buffer containing readable text lines
 * so both browser PDF viewers and pypdf extract all text cleanly.
 */
function createSimplePdfBuffer(lines) {
  const escapePdfText = (s) =>
    String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  let contentOps = 'BT\n/F1 11 Tf\n50 760 Td\n15 TL\n';
  lines.forEach((line, idx) => {
    const safe = escapePdfText(line);
    contentOps += idx === 0 ? `(${safe}) Tj\n` : `T* (${safe}) Tj\n`;
  });
  contentOps += 'ET\n';

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(contentOps, 'utf8')} >>\nstream\n${contentOps}endstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

async function getCategoryMap(table) {
  const [rows] = await pool.execute(`SELECT id, name FROM ${table}`);
  return Object.fromEntries(rows.map((r) => [r.name, Number(r.id)]));
}

async function ensureAppliance(appCatMap, data) {
  const [existing] = await pool.execute(
    'SELECT id FROM appliances WHERE household_id = ? AND name = ?',
    [HOUSEHOLD_ID, data.name]
  );
  if (existing.length > 0) return Number(existing[0].id);

  const [res] = await pool.execute(
    `INSERT INTO appliances (
      household_id, category_id, name, brand, model_number, serial_number,
      purchase_date, purchase_price, currency, location, description, status, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?)`,
    [
      HOUSEHOLD_ID,
      appCatMap[data.category],
      data.name,
      data.brand,
      data.model_number,
      data.serial_number,
      data.purchase_date,
      data.purchase_price,
      data.location,
      data.description,
      data.status,
      RISHI_ID
    ]
  );
  return Number(res.insertId);
}

async function ensureWarranty(applianceId, w) {
  const [existing] = await pool.execute(
    'SELECT id FROM appliance_warranties WHERE appliance_id = ? AND provider = ? AND end_date = ?',
    [applianceId, w.provider, w.end_date]
  );
  if (existing.length > 0) return Number(existing[0].id);

  const [res] = await pool.execute(
    `INSERT INTO appliance_warranties (
      appliance_id, warranty_type, provider, start_date, end_date, warranty_notes
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    [applianceId, w.warranty_type, w.provider, w.start_date, w.end_date, w.warranty_notes]
  );
  return Number(res.insertId);
}

async function ensureServiceRecord(applianceId, s) {
  const [existing] = await pool.execute(
    'SELECT id FROM appliance_service_history WHERE appliance_id = ? AND service_date = ? AND service_type = ?',
    [applianceId, s.service_date, s.service_type]
  );
  if (existing.length > 0) return;

  await pool.execute(
    `INSERT INTO appliance_service_history (
      appliance_id, service_date, service_type, service_provider, description,
      service_cost, currency, next_service_date, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, ?)`,
    [
      applianceId,
      s.service_date,
      s.service_type,
      s.service_provider,
      s.description,
      s.service_cost,
      s.next_service_date,
      RISHI_ID
    ]
  );
}

async function ensureDocument(doc) {
  const [existing] = await pool.execute(
    'SELECT id, storage_path FROM documents WHERE household_id = ? AND title = ?',
    [HOUSEHOLD_ID, doc.title]
  );
  if (existing.length > 0) return { id: Number(existing[0].id), created: false };

  const hhDir = path.join(STORAGE_ROOT, `household_${HOUSEHOLD_ID}`);
  await fs.promises.mkdir(hhDir, { recursive: true });

  const storedFilename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}.pdf`;
  const relativePath = `household_${HOUSEHOLD_ID}/${storedFilename}`;
  const fullPath = path.join(STORAGE_ROOT, relativePath);
  const pdfBuf = createSimplePdfBuffer(doc.lines);
  await fs.promises.writeFile(fullPath, pdfBuf);

  const [res] = await pool.execute(
    `INSERT INTO documents (
      household_id, appliance_id, title, description, category,
      original_filename, stored_filename, storage_path, mime_type,
      file_extension, file_size, uploaded_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'application/pdf', 'pdf', ?, ?)`,
    [
      HOUSEHOLD_ID,
      doc.appliance_id || null,
      doc.title,
      doc.description,
      doc.category,
      doc.original_filename,
      storedFilename,
      relativePath,
      pdfBuf.length,
      doc.uploaded_by || RISHI_ID
    ]
  );
  return { id: Number(res.insertId), created: true };
}

async function main() {
  await initDatabaseSchema();
  await ensureUsersAndHousehold();
  console.log(`[Seed] Populating rich realistic data for Nayana Niwas 304 (Household ${HOUSEHOLD_ID})...`);
  const appCatMap = await getCategoryMap('appliance_categories');
  const billCatMap = await getCategoryMap('bill_categories');
  const expCatMap = await getCategoryMap('expense_categories');

  // 1. Appliances + Warranties + Service History
  const lgId = await ensureAppliance(appCatMap, {
    category: 'Laundry Appliances',
    name: 'LG 7kg Front Load Direct Drive Washing Machine',
    brand: 'LG',
    model_number: 'FHM1207SDM',
    serial_number: 'LG-WM-2024-7712',
    purchase_date: '2024-03-15',
    purchase_price: 32990,
    location: 'Utility Balcony',
    description: '6 Motion Direct Drive front load washer with built-in heater and steam wash.',
    status: 'active'
  });
  await ensureWarranty(lgId, {
    warranty_type: 'extended',
    provider: 'LG Care+ India',
    start_date: '2024-03-15',
    end_date: '2028-03-15',
    warranty_notes: '2 Years comprehensive + 2 Years LG Care+ extended + 10 Years Inverter Direct Drive Motor warranty.'
  });
  await ensureServiceRecord(lgId, {
    service_date: '2026-06-18',
    service_type: 'Drum Descaling & Inlet Mesh Clean',
    service_provider: 'LG Authorized Service',
    description: 'Cleaned inlet water mesh filter and ran high-temp tub descaling cycle.',
    service_cost: 650,
    next_service_date: '2027-01-18'
  });

  const acId = await ensureAppliance(appCatMap, {
    category: 'Air Conditioning',
    name: 'Daikin 1.5 Ton 5-Star Inverter Split AC',
    brand: 'Daikin',
    model_number: 'MTKM50U',
    serial_number: 'DK-AC-2024-5509',
    purchase_date: '2024-01-10',
    purchase_price: 44500,
    location: 'Master Bedroom',
    description: '1.5 Ton Dew Clean inverter split AC with PM 2.5 filter and triple display.',
    status: 'active'
  });
  await ensureWarranty(acId, {
    warranty_type: 'manufacturer',
    provider: 'Daikin India Care',
    start_date: '2024-01-10',
    end_date: '2027-01-10', // Expiring within 30 days of 2026-12-26!
    warranty_notes: 'Comprehensive PCB & cooling unit coverage; 10-year compressor coverage.'
  });
  await ensureServiceRecord(acId, {
    service_date: '2026-09-05',
    service_type: 'Jet Pump Coil Wash & Gas Check',
    service_provider: 'CoolAir AC & Appliances',
    description: 'Cleaned indoor evaporator fins, outdoor condenser, and verified R32 refrigerant pressure.',
    service_cost: 899,
    next_service_date: '2027-03-05'
  });

  const tvId = await ensureAppliance(appCatMap, {
    category: 'Electronics',
    name: 'Sony Bravia 55" 4K Smart Google TV',
    brand: 'Sony',
    model_number: 'KD-55X75L',
    serial_number: 'SNY-TV-2024-3341',
    purchase_date: '2024-08-20',
    purchase_price: 62990,
    location: 'Living Room',
    description: '55-inch 4K Ultra HD LED Google TV with X1 4K processor and Dolby Audio.',
    status: 'active'
  });
  await ensureWarranty(tvId, {
    warranty_type: 'extended',
    provider: 'Sony India Protection',
    start_date: '2024-08-20',
    end_date: '2027-08-20',
    warranty_notes: 'Covers display panel, motherboard, and power supply surge protection.'
  });

  const mwId = await ensureAppliance(appCatMap, {
    category: 'Kitchen Appliances',
    name: 'IFB 30L Convection Microwave Oven',
    brand: 'IFB',
    model_number: '30BRC2',
    serial_number: 'IFB-MW-2023-1184',
    purchase_date: '2023-10-12',
    purchase_price: 14250,
    location: 'Kitchen Counter',
    description: '30-litre rotisserie convection microwave oven with stainless steel cavity.',
    status: 'under_repair'
  });
  await ensureWarranty(mwId, {
    warranty_type: 'manufacturer',
    provider: 'IFB Point Service',
    start_date: '2023-10-12',
    end_date: '2025-10-12',
    warranty_notes: '1 Year standard warranty + 3 Years magnetron warranty.'
  });

  // Also add service history for existing Kent Purifier (id 3)
  await ensureServiceRecord(3, {
    service_date: '2026-07-14',
    service_type: 'Sediment & Carbon Pre-Filter Swap',
    service_provider: 'Kent Authorized Care Andheri',
    description: 'Replaced external spun sediment cartridge and inline carbon block filter.',
    service_cost: 1650,
    next_service_date: '2027-01-14'
  });

  // 2. Documents (with real PDF files!)
  const newDocs = [
    {
      appliance_id: lgId,
      title: 'LG Washing Machine Extended Warranty Certificate',
      description: 'LG Care+ extended policy covering motor and drum electronics until March 2028.',
      category: 'warranty',
      original_filename: 'LG_Washing_Machine_Warranty.pdf',
      uploaded_by: RISHI_ID,
      lines: [
        'LG ELECTRONICS INDIA - EXTENDED WARRANTY CERTIFICATE',
        'Policy No: LG-CARE-304-99812 | Purchase Date: 15-Mar-2024',
        'Customer: Rishi Shah | Address: 304, Nayana Niwas, MG Road, Mumbai',
        'Product: LG 7kg Front Load Direct Drive Washing Machine (Model FHM1207SDM)',
        'Serial Number: LG-WM-2024-7712 | Retailer: Vijay Sales Andheri',
        'Coverage: 2 Years Comprehensive + 2 Years Extended Warranty (Valid Until 15-Mar-2028)',
        'Motor Warranty: 10 Years on Inverter Direct Drive Motor',
        'Exclusions: Physical drum damage, voltage stabilizer absence, unauthorized repair.',
        'LG Care Toll-Free Helpline: 1800-315-9999 | WhatsApp Support: 9711709999'
      ]
    },
    {
      appliance_id: acId,
      title: 'Daikin Inverter AC User Manual & Error Guide',
      description: 'Maintenance checklist, filter cleaning intervals, and Daikin error code reference.',
      category: 'manual',
      original_filename: 'Daikin_Split_AC_Manual.pdf',
      uploaded_by: DARSH_ID,
      lines: [
        'DAIKIN INVERTER SPLIT AIR CONDITIONER - USER & MAINTENANCE MANUAL',
        'Applicable Model: Daikin MTKM50U 1.5 Ton 5-Star Split AC',
        'Routine Resident Maintenance:',
        '1. Clean indoor air dust filters every 14 days with lukewarm water and dry in shade.',
        '2. Keep outdoor condenser unit clear of leaves and ensure 30cm airflow clearance.',
        '3. Schedule professional jet-wash coil cleaning every 6 months before summer & monsoon.',
        'Common Error Codes:',
        '- U4: Communication failure between indoor and outdoor PCB units.',
        '- E6: Compressor startup lock or low-voltage protection triggered.',
        '- H6: Outdoor fan motor lock or thermal overload.',
        'Daikin Authorized Support Helpline: 011-4031-9300 | www.daikinindia.com'
      ]
    },
    {
      appliance_id: null,
      title: 'Adani Electricity Monthly Bill - Dec 2026',
      description: 'Monthly residential electricity statement for Flat 304, Nayana Niwas.',
      category: 'bill',
      original_filename: 'Adani_Electricity_Bill_Dec2026.pdf',
      uploaded_by: RISHI_ID,
      lines: [
        'ADANI ELECTRICITY MUMBAI LTD - TAX INVOICE & ELECTRICITY BILL',
        'Consumer Account No: 1004829104 | Meter No: AEML-883410',
        'Resident Name: Rishi Shah | Flat 304, Nayana Niwas, Andheri West, Mumbai',
        'Billing Period: 25-Nov-2026 to 24-Dec-2026 | Units Consumed: 412 kWh',
        'Energy Charges: INR 3,640.00 | Fixed & Wheeling Charges: INR 420.00',
        'Electricity Duty: INR 220.00 | TOTAL AMOUNT DUE: INR 4,280.00',
        'Bill Due Date: 05-Jan-2027 | Late Fee After Due Date: INR 150.00'
      ]
    },
    {
      appliance_id: null,
      title: 'Nayana Niwas 304 Society Maintenance & AMC Rules',
      description: 'Quarterly society maintenance breakdown, parking slot P-304, and plumber/electrician contacts.',
      category: 'agreement',
      original_filename: 'Nayana_Niwas_304_Maintenance_Agreement.pdf',
      uploaded_by: RAJ_ID,
      lines: [
        'NAYANA NIWAS CO-OPERATIVE HOUSING SOCIETY LTD - FLAT 304 RECORD',
        'Flat Number: 304 (3rd Floor) | Covered Parking Slot: P-304',
        'Owner: Rishi Shah | Admin: Raj Shah | Member: Darsh',
        'Monthly Society Maintenance Charges: INR 4,500.00 (includes water, lift AMC, security)',
        'Quarterly Sinking & Exterior Repair Fund: INR 1,500.00',
        'Society Office Manager: Mr. Kulkarni (98201-44510) | Security Gate: 022-2634-8820',
        'Approved Society Plumber: Suresh Yadav (98212-77331)'
      ]
    }
  ];

  const createdDocIds = [];
  for (const d of newDocs) {
    const res = await ensureDocument(d);
    if (res.created) createdDocIds.push(res.id);
  }

  // 3. Bills & Bill Payments
  const billsSeed = [
    {
      category: 'Electricity',
      title: 'Adani Electricity Bill - Dec 2026',
      provider_name: 'Adani Electricity Mumbai',
      bill_number: 'AEML-202612-304',
      amount: 4280.00,
      billing_period_start: '2026-11-25',
      billing_period_end: '2026-12-24',
      issue_date: '2026-12-25',
      due_date: '2027-01-05',
      status: 'unpaid',
      notes: '412 units consumed; includes AC and refrigerator winter load.'
    },
    {
      category: 'Internet',
      title: 'JioFiber 300Mbps Broadband - Dec 2026',
      provider_name: 'Reliance Jio Infocomm',
      bill_number: 'JIO-304-99410',
      amount: 1179.00,
      billing_period_start: '2026-12-01',
      billing_period_end: '2026-12-31',
      issue_date: '2026-12-01',
      due_date: '2026-12-10',
      status: 'paid',
      notes: 'Paid via Rishi UPI AutoPay.',
      paid_on: '2026-12-06',
      payment_method: 'UPI'
    },
    {
      category: 'Gas',
      title: 'Mahanagar Piped Gas - Nov/Dec 2026',
      provider_name: 'Mahanagar Gas Limited',
      bill_number: 'MGL-881204',
      amount: 890.00,
      billing_period_start: '2026-10-20',
      billing_period_end: '2026-12-19',
      issue_date: '2026-12-20',
      due_date: '2026-12-30',
      status: 'paid',
      notes: 'Bi-monthly kitchen piped gas reading.',
      paid_on: '2026-12-22',
      payment_method: 'NetBanking'
    },
    {
      category: 'Maintenance',
      title: 'Nayana Niwas Society Maintenance - Jan 2027',
      provider_name: 'Nayana Niwas CHS',
      bill_number: 'NNCHS-2027-01-304',
      amount: 4500.00,
      billing_period_start: '2027-01-01',
      billing_period_end: '2027-01-31',
      issue_date: '2026-12-26',
      due_date: '2027-01-10',
      status: 'unpaid',
      notes: 'Monthly society charges including parking P-304.'
    },
    {
      category: 'Water',
      title: 'BMC Municipal Water Cess Q4',
      provider_name: 'Brihanmumbai Municipal Corp',
      bill_number: 'BMC-WTR-304-Q4',
      amount: 650.00,
      billing_period_start: '2026-10-01',
      billing_period_end: '2026-12-20',
      issue_date: '2026-12-05',
      due_date: '2026-12-20',
      status: 'overdue',
      notes: 'Pending quarterly metered water share.'
    }
  ];

  for (const b of billsSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM bills WHERE household_id = ? AND title = ?',
      [HOUSEHOLD_ID, b.title]
    );
    if (ex.length === 0) {
      const [ins] = await pool.execute(
        `INSERT INTO bills (
          household_id, category_id, title, provider_name, bill_number, amount, currency,
          billing_period_start, billing_period_end, issue_date, due_date, status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?)`,
        [
          HOUSEHOLD_ID,
          billCatMap[b.category],
          b.title,
          b.provider_name,
          b.bill_number,
          b.amount,
          b.billing_period_start,
          b.billing_period_end,
          b.issue_date,
          b.due_date,
          b.status,
          b.notes,
          RISHI_ID
        ]
      );
      if (b.status === 'paid' && b.paid_on) {
        await pool.execute(
          `INSERT INTO bill_payments (bill_id, amount_paid, payment_date, payment_method, transaction_reference, notes, recorded_by)
           VALUES (?, ?, ?, ?, ?, 'Settled on time', ?)`,
          [ins.insertId, b.amount, b.paid_on, b.payment_method, `TXN-${b.bill_number}`, RISHI_ID]
        );
      }
    }
  }

  // 4. Household Expenses
  const expensesSeed = [
    {
      category: 'Groceries',
      title: 'BigBasket Weekly Fresh Groceries & Dairy',
      description: 'Fruits, vegetables, milk, bread, and pantry staples for Flat 304.',
      amount: 3450.00,
      expense_date: '2026-12-22',
      payment_method: 'UPI',
      vendor_name: 'BigBasket',
      recorded_by: DARSH_ID
    },
    {
      category: 'Repairs',
      title: 'Kent RO Pre-Filter Cartridge Replacement',
      description: 'Replaced external 5-micron spun sediment filter and carbon block.',
      amount: 1650.00,
      expense_date: '2026-12-12',
      payment_method: 'UPI',
      vendor_name: 'Kent Authorized Care Andheri',
      recorded_by: RISHI_ID
    },
    {
      category: 'Cleaning',
      title: 'Urban Company Deep Kitchen & Chimney Cleaning',
      description: 'Quarterly degreasing of kitchen cabinets, stove hob, and exhaust.',
      amount: 2199.00,
      expense_date: '2026-12-08',
      payment_method: 'Credit Card',
      vendor_name: 'Urban Company',
      recorded_by: RAJ_ID
    },
    {
      category: 'Household Supplies',
      title: 'DMart Liquid Detergent & Dishwasher Pods',
      description: 'Ariel Matic front-load liquid 4L + dishwasher salt & rinse aid.',
      amount: 1420.00,
      expense_date: '2026-12-15',
      payment_method: 'UPI',
      vendor_name: 'DMart Andheri West',
      recorded_by: DARSH_ID
    },
    {
      category: 'Furniture',
      title: 'IKEA Utility Balcony Storage Rack',
      description: '3-tier steel shelf next to LG washing machine for detergents.',
      amount: 2790.00,
      expense_date: '2026-12-03',
      payment_method: 'Credit Card',
      vendor_name: 'IKEA Navi Mumbai',
      recorded_by: RISHI_ID
    },
    {
      category: 'Repairs',
      title: 'Electrical Surge Protector & MCB Check',
      description: 'Replaced 16A heavy-duty socket for IFB microwave and refrigerator.',
      amount: 950.00,
      expense_date: '2026-12-18',
      payment_method: 'Cash',
      vendor_name: 'Local Electrician - Verma',
      recorded_by: RISHI_ID
    }
  ];

  for (const e of expensesSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM household_expenses WHERE household_id = ? AND title = ?',
      [HOUSEHOLD_ID, e.title]
    );
    if (ex.length === 0) {
      await pool.execute(
        `INSERT INTO household_expenses (
          household_id, category_id, title, description, amount, currency,
          expense_date, payment_method, vendor_name, recorded_by
        ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?)`,
        [
          HOUSEHOLD_ID,
          expCatMap[e.category],
          e.title,
          e.description,
          e.amount,
          e.expense_date,
          e.payment_method,
          e.vendor_name,
          e.recorded_by
        ]
      );
    }
  }

  // 5. Subscriptions
  const subsSeed = [
    {
      name: 'JioFiber 300Mbps + OTT Pack',
      provider: 'Reliance Jio',
      amount: 1179.00,
      billing_cycle: 'monthly',
      start_date: '2024-02-01',
      next_billing_date: '2027-01-01',
      status: 'active',
      notes: 'Primary home Wi-Fi + JioCinema/Hotstar bundle.'
    },
    {
      name: 'Kent RO Annual Maintenance Plan (AMC)',
      provider: 'Kent RO Systems',
      amount: 3800.00,
      billing_cycle: 'yearly',
      start_date: '2026-05-01',
      next_billing_date: '2027-05-01',
      status: 'active',
      notes: 'Covers 2 scheduled sediment/carbon filter visits per year.'
    },
    {
      name: 'Netflix Standard 4K Family',
      provider: 'Netflix India',
      amount: 649.00,
      billing_cycle: 'monthly',
      start_date: '2024-08-20',
      next_billing_date: '2027-01-20',
      status: 'active',
      notes: 'Used on Living Room Sony Bravia 55" TV.'
    },
    {
      name: 'Amazon Prime Household Membership',
      provider: 'Amazon India',
      amount: 1499.00,
      billing_cycle: 'yearly',
      start_date: '2026-03-10',
      next_billing_date: '2027-03-10',
      status: 'active',
      notes: 'Same-day grocery/household delivery + Prime Video.'
    },
    {
      name: 'Apple iCloud+ 200GB Family Backup',
      provider: 'Apple Services',
      amount: 219.00,
      billing_cycle: 'monthly',
      start_date: '2025-01-15',
      next_billing_date: '2027-01-15',
      status: 'active',
      notes: 'Shared family photo and HomeOps document backup.'
    }
  ];

  for (const s of subsSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM subscriptions WHERE household_id = ? AND name = ?',
      [HOUSEHOLD_ID, s.name]
    );
    if (ex.length === 0) {
      await pool.execute(
        `INSERT INTO subscriptions (
          household_id, name, provider, amount, currency, billing_cycle,
          start_date, next_billing_date, status, notes, created_by
        ) VALUES (?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?)`,
        [
          HOUSEHOLD_ID,
          s.name,
          s.provider,
          s.amount,
          s.billing_cycle,
          s.start_date,
          s.next_billing_date,
          s.status,
          s.notes,
          RISHI_ID
        ]
      );
    }
  }

  // 6. Service Providers
  const providersSeed = [
    {
      name: 'Ramesh Sharma',
      business_name: 'CoolAir AC & Appliances',
      phone: '+91 98204-55120',
      email: 'coolair.mumbai@gmail.com',
      service_type: 'HVAC & Refrigeration',
      address: 'Shop 4, Link Road, Andheri West, Mumbai',
      notes: 'Trusted technician for Daikin Split AC and Samsung Refrigerator.'
    },
    {
      name: 'Kent Authorized Care Andheri',
      business_name: 'Kent RO Service Partner',
      phone: '+91 92781-01010',
      email: 'andheri.care@kent.co.in',
      service_type: 'Water Purification',
      address: 'SV Road, Andheri West, Mumbai',
      notes: 'Authorized Kent Grand Plus UV lamp, membrane & TDS calibration.'
    },
    {
      name: 'Vikram Deshmukh',
      business_name: 'SmartHome Laundry & Kitchen Fix',
      phone: '+91 98190-33214',
      email: 'vikram.appliances@gmail.com',
      service_type: 'Washing Machine & Microwave',
      address: 'Lokhandwala Complex, Mumbai',
      notes: 'Handles LG direct drive washers and IFB convection microwaves.'
    },
    {
      name: 'Suresh Yadav',
      business_name: 'Nayana Niwas Society Plumbing & Electrical',
      phone: '+91 98212-77331',
      email: null,
      service_type: 'Plumbing & Electrical',
      address: 'Nayana Niwas Utility Office, MG Road',
      notes: 'On-call society technician for inlet valves and MCB issues.'
    }
  ];

  const providerIds = {};
  for (const p of providersSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM service_providers WHERE household_id = ? AND name = ?',
      [HOUSEHOLD_ID, p.name]
    );
    if (ex.length > 0) {
      providerIds[p.name] = Number(ex[0].id);
    } else {
      const [ins] = await pool.execute(
        `INSERT INTO service_providers (
          household_id, name, business_name, phone, email, service_type, address, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [HOUSEHOLD_ID, p.name, p.business_name, p.phone, p.email, p.service_type, p.address, p.notes, RISHI_ID]
      );
      providerIds[p.name] = Number(ins.insertId);
    }
  }

  // 7. Maintenance Schedules & Tasks
  const schedulesSeed = [
    {
      appliance_id: 3, // Kent Water Purifier
      title: 'Kent RO Sediment & Carbon Filter Change',
      description: 'Flush sediment bowl, check TDS level, and replace pre-filters.',
      frequency: 'quarterly',
      start_date: '2026-07-14',
      next_due_date: '2027-01-14'
    },
    {
      appliance_id: acId,
      title: 'Daikin Split AC Jet-Wash & Gas Pressure Check',
      description: 'Clean evaporator fins, drain tray, and outdoor condenser.',
      frequency: 'half_yearly',
      start_date: '2026-09-05',
      next_due_date: '2027-03-05'
    },
    {
      appliance_id: lgId,
      title: 'LG Washing Machine Tub Clean & Mesh Check',
      description: 'Run 60C tub clean cycle with descaling tablet and clean drain pump trap.',
      frequency: 'quarterly',
      start_date: '2026-10-15',
      next_due_date: '2027-01-15'
    }
  ];

  const scheduleIds = {};
  for (const sc of schedulesSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM maintenance_schedules WHERE household_id = ? AND title = ?',
      [HOUSEHOLD_ID, sc.title]
    );
    if (ex.length > 0) {
      scheduleIds[sc.title] = Number(ex[0].id);
    } else {
      const [ins] = await pool.execute(
        `INSERT INTO maintenance_schedules (
          household_id, appliance_id, title, description, frequency, start_date, next_due_date, is_active, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?)`,
        [HOUSEHOLD_ID, sc.appliance_id, sc.title, sc.description, sc.frequency, sc.start_date, sc.next_due_date, RISHI_ID]
      );
      scheduleIds[sc.title] = Number(ins.insertId);
    }
  }

  const maintTasksSeed = [
    {
      appliance_id: acId,
      schedule_id: scheduleIds['Daikin Split AC Jet-Wash & Gas Pressure Check'],
      title: 'Clean Daikin Master Bedroom Dust Filters',
      description: 'Wash indoor mesh filters and dry before re-inserting.',
      maintenance_type: 'preventive',
      scheduled_date: '2026-12-28',
      status: 'pending',
      priority: 'medium',
      assigned_to: DARSH_ID
    },
    {
      appliance_id: lgId,
      schedule_id: scheduleIds['LG Washing Machine Tub Clean & Mesh Check'],
      title: 'Run LG Drum Descaling Cycle',
      description: 'Use descaler powder on Tub Clean mode and inspect door gasket.',
      maintenance_type: 'routine',
      scheduled_date: '2027-01-03',
      status: 'pending',
      priority: 'low',
      assigned_to: DARSH_ID
    },
    {
      appliance_id: 2, // Samsung Refrigerator
      schedule_id: null,
      title: 'Vacuum Samsung Fridge Rear Condenser Coils',
      description: 'Remove dust buildup on rear vents to maintain inverter cooling efficiency.',
      maintenance_type: 'preventive',
      scheduled_date: '2026-12-20',
      completed_date: '2026-12-21',
      status: 'completed',
      priority: 'medium',
      assigned_to: RISHI_ID
    }
  ];

  for (const mt of maintTasksSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM maintenance_tasks WHERE household_id = ? AND title = ?',
      [HOUSEHOLD_ID, mt.title]
    );
    if (ex.length === 0) {
      await pool.execute(
        `INSERT INTO maintenance_tasks (
          household_id, appliance_id, schedule_id, title, description, maintenance_type,
          scheduled_date, completed_date, status, priority, assigned_to, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          HOUSEHOLD_ID,
          mt.appliance_id,
          mt.schedule_id,
          mt.title,
          mt.description,
          mt.maintenance_type,
          mt.scheduled_date,
          mt.completed_date || null,
          mt.status,
          mt.priority,
          mt.assigned_to,
          RISHI_ID
        ]
      );
    }
  }

  // 8. Repair Requests
  const repairsSeed = [
    {
      appliance_id: mwId,
      service_provider_id: providerIds['Vikram Deshmukh'],
      title: 'IFB Microwave Turntable Motor Not Rotating',
      description: 'Oven heats normally, but glass turntable plate stopped spinning.',
      issue_type: 'appliance',
      priority: 'high',
      status: 'assigned',
      reported_date: '2026-12-23',
      scheduled_date: '2026-12-28',
      estimated_cost: 1200.00
    },
    {
      appliance_id: acId,
      service_provider_id: providerIds['Ramesh Sharma'],
      title: 'Daikin AC Drain Pipe Check Before Warranty Expiry',
      description: 'Minor condensation drip observed after 6 hours; inspect before Jan 10 warranty expiry.',
      issue_type: 'hvac',
      priority: 'medium',
      status: 'open',
      reported_date: '2026-12-25',
      scheduled_date: null,
      estimated_cost: 500.00
    }
  ];

  for (const rr of repairsSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM repair_requests WHERE household_id = ? AND title = ?',
      [HOUSEHOLD_ID, rr.title]
    );
    if (ex.length === 0) {
      await pool.execute(
        `INSERT INTO repair_requests (
          household_id, appliance_id, service_provider_id, title, description,
          issue_type, priority, status, reported_date, scheduled_date, estimated_cost, currency, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?)`,
        [
          HOUSEHOLD_ID,
          rr.appliance_id,
          rr.service_provider_id,
          rr.title,
          rr.description,
          rr.issue_type,
          rr.priority,
          rr.status,
          rr.reported_date,
          rr.scheduled_date,
          rr.estimated_cost,
          RISHI_ID
        ]
      );
    }
  }

  // 9. Household Tasks, Assignments & Reminders
  const hhTasksSeed = [
    {
      title: 'Pay December Adani Electricity Bill (INR 4,280)',
      description: 'Settle Consumer No 1004829104 before Jan 5 due date to avoid late fee.',
      status: 'pending',
      priority: 'high',
      due_date: '2027-01-04',
      assigned_to: RISHI_ID,
      reminder_date: '2027-01-02',
      reminder_time: '10:00'
    },
    {
      title: 'Renew or Inspect Daikin Split AC Before Warranty Expires',
      description: 'Warranty ends 10-Jan-2027. Confirm drain pipe inspection with Ramesh.',
      status: 'in_progress',
      priority: 'urgent',
      due_date: '2027-01-06',
      assigned_to: RAJ_ID,
      reminder_date: '2027-01-03',
      reminder_time: '11:30'
    },
    {
      title: 'Restock Kitchen Dishwasher Pods & RO Salt',
      description: 'Order dishwasher tabs and front-load liquid detergent on Prime.',
      status: 'pending',
      priority: 'medium',
      due_date: '2026-12-30',
      assigned_to: DARSH_ID,
      reminder_date: '2026-12-29',
      reminder_time: '18:00'
    },
    {
      title: 'Verify Nayana Niwas Society Parking Sticker P-304',
      description: 'Collect updated 2027 parking decal from Mr. Kulkarni at society office.',
      status: 'completed',
      priority: 'low',
      due_date: '2026-12-22',
      assigned_to: DARSH_ID
    }
  ];

  for (const ht of hhTasksSeed) {
    const [ex] = await pool.execute(
      'SELECT id FROM household_tasks WHERE household_id = ? AND title = ?',
      [HOUSEHOLD_ID, ht.title]
    );
    if (ex.length === 0) {
      const [ins] = await pool.execute(
        `INSERT INTO household_tasks (
          household_id, title, description, status, priority, due_date, completed_at, completed_by, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          HOUSEHOLD_ID,
          ht.title,
          ht.description,
          ht.status,
          ht.priority,
          ht.due_date,
          ht.status === 'completed' ? new Date('2026-12-22T12:00:00Z') : null,
          ht.status === 'completed' ? ht.assigned_to : null,
          RISHI_ID
        ]
      );
      const taskId = Number(ins.insertId);
      await pool.execute(
        'INSERT IGNORE INTO task_assignments (task_id, user_id, assigned_by) VALUES (?, ?, ?)',
        [taskId, ht.assigned_to, RISHI_ID]
      );
      if (ht.reminder_date) {
        await pool.execute(
          `INSERT INTO reminders (household_id, task_id, title, reminder_date, reminder_time, status, created_by)
           VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
          [HOUSEHOLD_ID, taskId, `Reminder: ${ht.title}`, ht.reminder_date, ht.reminder_time, RISHI_ID]
        );
      }
    }
  }

  // Summary counts
  const counts = {};
  for (const [label, sql] of [
    ['appliances', 'SELECT COUNT(*) c FROM appliances WHERE household_id = ?'],
    ['warranties', 'SELECT COUNT(*) c FROM appliance_warranties w INNER JOIN appliances a ON w.appliance_id = a.id WHERE a.household_id = ?'],
    ['service_history', 'SELECT COUNT(*) c FROM appliance_service_history s INNER JOIN appliances a ON s.appliance_id = a.id WHERE a.household_id = ?'],
    ['documents', 'SELECT COUNT(*) c FROM documents WHERE household_id = ?'],
    ['bills', 'SELECT COUNT(*) c FROM bills WHERE household_id = ?'],
    ['expenses', 'SELECT COUNT(*) c FROM household_expenses WHERE household_id = ?'],
    ['subscriptions', 'SELECT COUNT(*) c FROM subscriptions WHERE household_id = ?'],
    ['service_providers', 'SELECT COUNT(*) c FROM service_providers WHERE household_id = ?'],
    ['maintenance_schedules', 'SELECT COUNT(*) c FROM maintenance_schedules WHERE household_id = ?'],
    ['maintenance_tasks', 'SELECT COUNT(*) c FROM maintenance_tasks WHERE household_id = ?'],
    ['repair_requests', 'SELECT COUNT(*) c FROM repair_requests WHERE household_id = ?'],
    ['household_tasks', 'SELECT COUNT(*) c FROM household_tasks WHERE household_id = ?'],
    ['reminders', 'SELECT COUNT(*) c FROM reminders WHERE household_id = ?']
  ]) {
    const [r] = await pool.execute(sql, [HOUSEHOLD_ID]);
    counts[label] = Number(r[0].c);
  }

  console.log('[Seed] Nayana Niwas 304 Totals:', counts);
  await pool.end();
  process.exit(0);
}

main().catch(async (err) => {
  console.error('[Seed Error]:', err);
  await pool.end();
  process.exit(1);
});
