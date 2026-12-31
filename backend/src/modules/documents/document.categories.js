/**
 * Centralized Document Categories configuration
 * Follows Phase 6 specification.
 */
export const DOCUMENT_CATEGORIES = [
  { id: 'invoice', name: 'Invoices & Purchases', description: 'Appliance purchase invoices, sales receipts, and order confirmations' },
  { id: 'warranty', name: 'Warranty Cards', description: 'Manufacturer and extended warranty certificates, service agreements' },
  { id: 'manual', name: 'Manuals & Guides', description: 'Product user manuals, installation guides, and spec sheets' },
  { id: 'bill', name: 'Utility Bills', description: 'Electricity, water, gas, internet, and municipal utility bills' },
  { id: 'receipt', name: 'Repair Receipts', description: 'Service center receipts, part replacement bills, and labor charges' },
  { id: 'property', name: 'Property Documents', description: 'Home deed, layout maps, tax receipts, and possession records' },
  { id: 'insurance', name: 'Insurance Policies', description: 'Home, contents, appliance, and casualty insurance policies' },
  { id: 'agreement', name: 'Agreements & Leases', description: 'Rental lease, maintenance contracts, and security agreements' },
  { id: 'other', name: 'Other Documents', description: 'Miscellaneous household certificates, notes, and records' }
];

export const VALID_CATEGORY_IDS = new Set(DOCUMENT_CATEGORIES.map(c => c.id));
