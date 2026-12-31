import { pool } from '../../config/database.js';

/**
 * Helper to compute warranty status based on end_date and current local/UTC date
 * Returns: 'active' | 'expiring_soon' | 'expired'
 */
export const calculateWarrantyStatus = (endDateStr) => {
  if (!endDateStr) return 'expired';
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const endDate = new Date(endDateStr);
  endDate.setHours(0, 0, 0, 0);

  if (endDate < now) {
    return 'expired';
  }

  const thirtyDaysLater = new Date(now);
  thirtyDaysLater.setDate(thirtyDaysLater.getDate() + 30);

  if (endDate <= thirtyDaysLater) {
    return 'expiring_soon';
  }

  return 'active';
};

/**
 * 1. Get all centralized appliance categories
 * GET /api/appliance-categories
 */
export const getCategories = async (req, res) => {
  try {
    const [categories] = await pool.execute(
      'SELECT id, name, description FROM appliance_categories ORDER BY name ASC'
    );
    return res.status(200).json({
      success: true,
      data: categories
    });
  } catch (error) {
    console.error('[GetCategories Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve appliance categories' });
  }
};

/**
 * 2. Create an appliance
 * POST /api/households/:householdId/appliances
 */
export const createAppliance = async (req, res) => {
  try {
    const {
      name,
      category_id,
      brand,
      model_number,
      serial_number,
      purchase_date,
      purchase_price,
      currency = 'INR',
      location,
      description,
      status = 'active'
    } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Appliance name is required' });
    }

    if (!category_id) {
      return res.status(400).json({ success: false, message: 'Category ID is required' });
    }

    // Verify category exists
    const [cat] = await pool.execute('SELECT id, name FROM appliance_categories WHERE id = ?', [category_id]);
    if (cat.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }

    const validStatuses = ['active', 'under_repair', 'retired'];
    const cleanStatus = validStatuses.includes(status?.toLowerCase()) ? status.toLowerCase() : 'active';

    const cleanPrice = purchase_price !== undefined && purchase_price !== null && purchase_price !== ''
      ? parseFloat(purchase_price)
      : null;

    const [insertResult] = await pool.execute(
      `INSERT INTO appliances (
        household_id, category_id, name, brand, model_number, serial_number,
        purchase_date, purchase_price, currency, location, description, status,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        req.household.id,
        category_id,
        name.trim().substring(0, 150),
        brand?.trim()?.substring(0, 100) || null,
        model_number?.trim()?.substring(0, 150) || null,
        serial_number?.trim()?.substring(0, 150) || null,
        purchase_date || null,
        cleanPrice,
        (currency?.trim()?.substring(0, 3) || 'INR').toUpperCase(),
        location?.trim()?.substring(0, 150) || null,
        description?.trim() || null,
        cleanStatus,
        req.user.id
      ]
    );

    const applianceId = insertResult.insertId;

    return res.status(201).json({
      success: true,
      message: 'Appliance added successfully',
      data: {
        id: applianceId,
        household_id: req.household.id,
        category_id: Number(category_id),
        category_name: cat[0].name,
        name: name.trim(),
        brand: brand || null,
        model_number: model_number || null,
        serial_number: serial_number || null,
        purchase_date: purchase_date || null,
        purchase_price: cleanPrice,
        currency: (currency || 'INR').toUpperCase(),
        location: location || null,
        description: description || null,
        status: cleanStatus,
        created_by: req.user.id
      }
    });
  } catch (error) {
    console.error('[CreateAppliance Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to create appliance' });
  }
};

/**
 * 3. List household appliances with search, filters, sorting & pagination
 * GET /api/households/:householdId/appliances
 */
export const getAppliances = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '10', 10)));
    const offset = (page - 1) * limit;

    const { search, category_id, status, sortBy = 'created_at', sortOrder = 'desc' } = req.query;

    let whereClause = 'WHERE a.household_id = ?';
    const queryParams = [req.household.id];

    // Search query
    if (search && search.trim().length > 0) {
      const term = `%${search.trim()}%`;
      whereClause += ' AND (a.name LIKE ? OR a.brand LIKE ? OR a.model_number LIKE ? OR a.serial_number LIKE ?)';
      queryParams.push(term, term, term, term);
    }

    // Category filter
    if (category_id) {
      whereClause += ' AND a.category_id = ?';
      queryParams.push(category_id);
    }

    // Status filter
    if (status && ['active', 'under_repair', 'retired'].includes(status.toLowerCase())) {
      whereClause += ' AND a.status = ?';
      queryParams.push(status.toLowerCase());
    }

    // Safe sorting whitelist
    const allowedSortFields = {
      name: 'a.name',
      purchase_date: 'a.purchase_date',
      created_at: 'a.created_at',
      purchase_price: 'a.purchase_price'
    };
    const sortField = allowedSortFields[sortBy] || 'a.created_at';
    const direction = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    // Count total matching items
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) as total FROM appliances a ${whereClause}`,
      queryParams
    );
    const totalItems = Number(countRows[0].total);

    // Fetch items with category name and nearest warranty end date
    const listParams = [
      ...queryParams,
      // limit and offset must be integers
      limit,
      offset
    ];

    const [rows] = await pool.query(
      `SELECT a.*, c.name as category_name,
              (SELECT MAX(end_date) FROM appliance_warranties WHERE appliance_id = a.id) as max_warranty_end_date,
              (SELECT COUNT(*) FROM appliance_warranties WHERE appliance_id = a.id) as warranty_count,
              (SELECT COUNT(*) FROM appliance_service_history WHERE appliance_id = a.id) as service_count,
              (SELECT MAX(next_service_date) FROM appliance_service_history WHERE appliance_id = a.id) as next_service_date
       FROM appliances a
       INNER JOIN appliance_categories c ON a.category_id = c.id
       ${whereClause}
       ORDER BY ${sortField} ${direction}
       LIMIT ? OFFSET ?`,
      listParams
    );

    // Compute dynamic warranty status for each appliance
    const appliances = rows.map(item => {
      let warrantyStatus = 'none';
      if (item.max_warranty_end_date) {
        warrantyStatus = calculateWarrantyStatus(item.max_warranty_end_date);
      }

      return {
        ...item,
        id: Number(item.id),
        household_id: Number(item.household_id),
        category_id: Number(item.category_id),
        purchase_price: item.purchase_price !== null ? parseFloat(item.purchase_price) : null,
        warranty_count: Number(item.warranty_count),
        service_count: Number(item.service_count),
        warranty_status: warrantyStatus
      };
    });

    // Summary statistics for dashboard cards
    const [statsRows] = await pool.execute(
      `SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_count,
        SUM(CASE WHEN status = 'under_repair' THEN 1 ELSE 0 END) as under_repair_count
       FROM appliances WHERE household_id = ?`,
      [req.household.id]
    );

    // Count expiring soon warranties
    const [expiringRows] = await pool.execute(
      `SELECT COUNT(DISTINCT a.id) as expiring_soon_count
       FROM appliances a
       INNER JOIN appliance_warranties w ON a.id = w.appliance_id
       WHERE a.household_id = ? 
         AND w.end_date >= CURDATE() 
         AND w.end_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
      [req.household.id]
    );

    return res.status(200).json({
      success: true,
      data: appliances,
      pagination: {
        total: totalItems,
        page,
        limit,
        totalPages: Math.ceil(totalItems / limit) || 1
      },
      summary: {
        total: Number(statsRows[0].total || 0),
        active: Number(statsRows[0].active_count || 0),
        under_repair: Number(statsRows[0].under_repair_count || 0),
        expiring_soon_warranties: Number(expiringRows[0].expiring_soon_count || 0)
      }
    });
  } catch (error) {
    console.error('[GetAppliances Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve appliances' });
  }
};

/**
 * 4. Get specific appliance details (including warranties and service history)
 * GET /api/households/:householdId/appliances/:applianceId
 */
export const getApplianceById = async (req, res) => {
  try {
    const { applianceId } = req.params;

    const [rows] = await pool.execute(
      `SELECT a.*, c.name as category_name, u.name as created_by_name
       FROM appliances a
       INNER JOIN appliance_categories c ON a.category_id = c.id
       INNER JOIN users u ON a.created_by = u.id
       WHERE a.id = ? AND a.household_id = ?`,
      [applianceId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Appliance not found in this household' });
    }

    const appliance = rows[0];

    // Fetch all warranties
    const [warranties] = await pool.execute(
      `SELECT * FROM appliance_warranties WHERE appliance_id = ? ORDER BY end_date DESC`,
      [applianceId]
    );

    const formattedWarranties = warranties.map(w => ({
      ...w,
      id: Number(w.id),
      appliance_id: Number(w.appliance_id),
      status: calculateWarrantyStatus(w.end_date)
    }));

    // Fetch service history
    const [services] = await pool.execute(
      `SELECT sh.*, u.name as created_by_name
       FROM appliance_service_history sh
       LEFT JOIN users u ON sh.created_by = u.id
       WHERE sh.appliance_id = ?
       ORDER BY sh.service_date DESC, sh.created_at DESC`,
      [applianceId]
    );

    const formattedServices = services.map(s => ({
      ...s,
      id: Number(s.id),
      appliance_id: Number(s.appliance_id),
      service_cost: s.service_cost !== null ? parseFloat(s.service_cost) : null
    }));

    // Overall warranty status
    let overallWarrantyStatus = 'none';
    if (formattedWarranties.length > 0) {
      const hasActive = formattedWarranties.some(w => w.status === 'active');
      const hasExpiring = formattedWarranties.some(w => w.status === 'expiring_soon');
      if (hasActive) overallWarrantyStatus = 'active';
      else if (hasExpiring) overallWarrantyStatus = 'expiring_soon';
      else overallWarrantyStatus = 'expired';
    }

    return res.status(200).json({
      success: true,
      data: {
        ...appliance,
        id: Number(appliance.id),
        household_id: Number(appliance.household_id),
        category_id: Number(appliance.category_id),
        purchase_price: appliance.purchase_price !== null ? parseFloat(appliance.purchase_price) : null,
        overall_warranty_status: overallWarrantyStatus,
        warranties: formattedWarranties,
        service_history: formattedServices
      }
    });
  } catch (error) {
    console.error('[GetApplianceById Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve appliance details' });
  }
};

/**
 * 5. Update appliance
 * PATCH /api/households/:householdId/appliances/:applianceId
 */
export const updateAppliance = async (req, res) => {
  try {
    const { applianceId } = req.params;
    const {
      name,
      category_id,
      brand,
      model_number,
      serial_number,
      purchase_date,
      purchase_price,
      currency,
      location,
      description,
      status
    } = req.body;

    // Verify existence & household ownership
    const [existing] = await pool.execute(
      'SELECT id, name, category_id, brand, model_number, serial_number, purchase_date, purchase_price, currency, location, description, status FROM appliances WHERE id = ? AND household_id = ?',
      [applianceId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Appliance not found in this household' });
    }

    const current = existing[0];

    // Validate category if updating
    let finalCategoryId = current.category_id;
    if (category_id !== undefined && category_id !== current.category_id) {
      const [cat] = await pool.execute('SELECT id FROM appliance_categories WHERE id = ?', [category_id]);
      if (cat.length === 0) {
        return res.status(400).json({ success: false, message: 'Invalid category ID' });
      }
      finalCategoryId = category_id;
    }

    // Validate status if updating
    let finalStatus = current.status;
    if (status !== undefined) {
      if (!['active', 'under_repair', 'retired'].includes(status.toLowerCase())) {
        return res.status(400).json({ success: false, message: 'Status must be active, under_repair, or retired' });
      }
      finalStatus = status.toLowerCase();
    }

    const finalName = name !== undefined ? name.trim().substring(0, 150) : current.name;
    if (!finalName) {
      return res.status(400).json({ success: false, message: 'Appliance name cannot be empty' });
    }

    const finalBrand = brand !== undefined ? (brand ? brand.trim().substring(0, 100) : null) : current.brand;
    const finalModel = model_number !== undefined ? (model_number ? model_number.trim().substring(0, 150) : null) : current.model_number;
    const finalSerial = serial_number !== undefined ? (serial_number ? serial_number.trim().substring(0, 150) : null) : current.serial_number;
    const finalPurchaseDate = purchase_date !== undefined ? (purchase_date || null) : current.purchase_date;
    const finalPrice = purchase_price !== undefined ? (purchase_price !== null && purchase_price !== '' ? parseFloat(purchase_price) : null) : current.purchase_price;
    const finalCurrency = currency !== undefined ? (currency ? currency.trim().substring(0, 3).toUpperCase() : 'INR') : current.currency;
    const finalLocation = location !== undefined ? (location ? location.trim().substring(0, 150) : null) : current.location;
    const finalDesc = description !== undefined ? (description ? description.trim() : null) : current.description;

    await pool.execute(
      `UPDATE appliances SET
        name = ?, category_id = ?, brand = ?, model_number = ?, serial_number = ?,
        purchase_date = ?, purchase_price = ?, currency = ?, location = ?, description = ?,
        status = ?, updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        finalName, finalCategoryId, finalBrand, finalModel, finalSerial,
        finalPurchaseDate, finalPrice, finalCurrency, finalLocation, finalDesc,
        finalStatus, applianceId, req.household.id
      ]
    );

    return res.status(200).json({
      success: true,
      message: 'Appliance updated successfully',
      data: {
        id: Number(applianceId),
        household_id: req.household.id,
        name: finalName,
        category_id: Number(finalCategoryId),
        brand: finalBrand,
        model_number: finalModel,
        serial_number: finalSerial,
        purchase_date: finalPurchaseDate,
        purchase_price: finalPrice,
        currency: finalCurrency,
        location: finalLocation,
        description: finalDesc,
        status: finalStatus
      }
    });
  } catch (error) {
    console.error('[UpdateAppliance Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update appliance' });
  }
};

/**
 * 6. Delete appliance
 * Cascades to warranties and service records.
 * DELETE /api/households/:householdId/appliances/:applianceId
 */
export const deleteAppliance = async (req, res) => {
  try {
    const { applianceId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id, name FROM appliances WHERE id = ? AND household_id = ?',
      [applianceId, req.household.id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Appliance not found in this household' });
    }

    await pool.execute('DELETE FROM appliances WHERE id = ? AND household_id = ?', [applianceId, req.household.id]);

    return res.status(200).json({
      success: true,
      message: `Appliance '${existing[0].name}' deleted successfully`
    });
  } catch (error) {
    console.error('[DeleteAppliance Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete appliance' });
  }
};

/**
 * ============================================================================
 * WARRANTY APIS
 * ============================================================================
 */

/**
 * 7. Add warranty to appliance
 * POST /api/households/:householdId/appliances/:applianceId/warranties
 */
export const addWarranty = async (req, res) => {
  try {
    const { applianceId } = req.params;
    const { warranty_type = 'manufacturer', provider, start_date, end_date, warranty_notes } = req.body;

    // Verify appliance belongs to household
    const [app] = await pool.execute(
      'SELECT id FROM appliances WHERE id = ? AND household_id = ?',
      [applianceId, req.household.id]
    );
    if (app.length === 0) {
      return res.status(404).json({ success: false, message: 'Appliance not found in this household' });
    }

    if (!start_date || !end_date) {
      return res.status(400).json({ success: false, message: 'Start date and end date are required' });
    }

    if (new Date(end_date) < new Date(start_date)) {
      return res.status(400).json({ success: false, message: 'End date must be on or after start date' });
    }

    const validTypes = ['manufacturer', 'extended', 'other'];
    const cleanType = validTypes.includes(warranty_type?.toLowerCase()) ? warranty_type.toLowerCase() : 'manufacturer';

    const [insertResult] = await pool.execute(
      `INSERT INTO appliance_warranties (
        appliance_id, warranty_type, provider, start_date, end_date, warranty_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        applianceId,
        cleanType,
        provider?.trim()?.substring(0, 150) || null,
        start_date,
        end_date,
        warranty_notes?.trim() || null
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Warranty record added successfully',
      data: {
        id: insertResult.insertId,
        appliance_id: Number(applianceId),
        warranty_type: cleanType,
        provider: provider || null,
        start_date,
        end_date,
        warranty_notes: warranty_notes || null,
        status: calculateWarrantyStatus(end_date)
      }
    });
  } catch (error) {
    console.error('[AddWarranty Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to add warranty' });
  }
};

/**
 * 8. Update warranty
 * PATCH /api/households/:householdId/appliances/:applianceId/warranties/:warrantyId
 */
export const updateWarranty = async (req, res) => {
  try {
    const { applianceId, warrantyId } = req.params;
    const { warranty_type, provider, start_date, end_date, warranty_notes } = req.body;

    // Verify appliance belongs to household AND warranty belongs to appliance
    const [rows] = await pool.execute(
      `SELECT w.* FROM appliance_warranties w
       INNER JOIN appliances a ON w.appliance_id = a.id
       WHERE w.id = ? AND a.id = ? AND a.household_id = ?`,
      [warrantyId, applianceId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Warranty record not found' });
    }

    const current = rows[0];

    const finalType = warranty_type !== undefined
      ? (['manufacturer', 'extended', 'other'].includes(warranty_type.toLowerCase()) ? warranty_type.toLowerCase() : current.warranty_type)
      : current.warranty_type;

    const finalProvider = provider !== undefined ? (provider ? provider.trim().substring(0, 150) : null) : current.provider;
    const finalStart = start_date !== undefined ? start_date : current.start_date;
    const finalEnd = end_date !== undefined ? end_date : current.end_date;
    const finalNotes = warranty_notes !== undefined ? (warranty_notes ? warranty_notes.trim() : null) : current.warranty_notes;

    if (new Date(finalEnd) < new Date(finalStart)) {
      return res.status(400).json({ success: false, message: 'End date must be on or after start date' });
    }

    await pool.execute(
      `UPDATE appliance_warranties SET
        warranty_type = ?, provider = ?, start_date = ?, end_date = ?, warranty_notes = ?, updated_at = NOW()
       WHERE id = ?`,
      [finalType, finalProvider, finalStart, finalEnd, finalNotes, warrantyId]
    );

    return res.status(200).json({
      success: true,
      message: 'Warranty updated successfully',
      data: {
        id: Number(warrantyId),
        appliance_id: Number(applianceId),
        warranty_type: finalType,
        provider: finalProvider,
        start_date: finalStart,
        end_date: finalEnd,
        warranty_notes: finalNotes,
        status: calculateWarrantyStatus(finalEnd)
      }
    });
  } catch (error) {
    console.error('[UpdateWarranty Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update warranty' });
  }
};

/**
 * 9. Delete warranty
 * DELETE /api/households/:householdId/appliances/:applianceId/warranties/:warrantyId
 */
export const deleteWarranty = async (req, res) => {
  try {
    const { applianceId, warrantyId } = req.params;

    const [rows] = await pool.execute(
      `SELECT w.id FROM appliance_warranties w
       INNER JOIN appliances a ON w.appliance_id = a.id
       WHERE w.id = ? AND a.id = ? AND a.household_id = ?`,
      [warrantyId, applianceId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Warranty record not found' });
    }

    await pool.execute('DELETE FROM appliance_warranties WHERE id = ?', [warrantyId]);

    return res.status(200).json({
      success: true,
      message: 'Warranty record deleted successfully'
    });
  } catch (error) {
    console.error('[DeleteWarranty Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete warranty' });
  }
};

/**
 * ============================================================================
 * SERVICE HISTORY APIS
 * ============================================================================
 */

/**
 * 10. Add service history record
 * POST /api/households/:householdId/appliances/:applianceId/services
 */
export const addServiceRecord = async (req, res) => {
  try {
    const { applianceId } = req.params;
    const {
      service_date,
      service_type,
      service_provider,
      description,
      service_cost,
      currency = 'INR',
      next_service_date
    } = req.body;

    // Verify appliance belongs to household
    const [app] = await pool.execute(
      'SELECT id FROM appliances WHERE id = ? AND household_id = ?',
      [applianceId, req.household.id]
    );
    if (app.length === 0) {
      return res.status(404).json({ success: false, message: 'Appliance not found in this household' });
    }

    if (!service_date) {
      return res.status(400).json({ success: false, message: 'Service date is required' });
    }

    if (!service_type || typeof service_type !== 'string' || service_type.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Service type is required' });
    }

    const cleanCost = service_cost !== undefined && service_cost !== null && service_cost !== ''
      ? parseFloat(service_cost)
      : null;

    const [insertResult] = await pool.execute(
      `INSERT INTO appliance_service_history (
        appliance_id, service_date, service_type, service_provider, description,
        service_cost, currency, next_service_date, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        applianceId,
        service_date,
        service_type.trim().substring(0, 100),
        service_provider?.trim()?.substring(0, 150) || null,
        description?.trim() || null,
        cleanCost,
        (currency?.trim()?.substring(0, 3) || 'INR').toUpperCase(),
        next_service_date || null,
        req.user.id
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Service record added successfully',
      data: {
        id: insertResult.insertId,
        appliance_id: Number(applianceId),
        service_date,
        service_type: service_type.trim(),
        service_provider: service_provider || null,
        description: description || null,
        service_cost: cleanCost,
        currency: (currency || 'INR').toUpperCase(),
        next_service_date: next_service_date || null,
        created_by: req.user.id
      }
    });
  } catch (error) {
    console.error('[AddServiceRecord Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to add service record' });
  }
};

/**
 * 11. Update service history record
 * PATCH /api/households/:householdId/appliances/:applianceId/services/:serviceId
 */
export const updateServiceRecord = async (req, res) => {
  try {
    const { applianceId, serviceId } = req.params;
    const {
      service_date,
      service_type,
      service_provider,
      description,
      service_cost,
      currency,
      next_service_date
    } = req.body;

    const [rows] = await pool.execute(
      `SELECT s.* FROM appliance_service_history s
       INNER JOIN appliances a ON s.appliance_id = a.id
       WHERE s.id = ? AND a.id = ? AND a.household_id = ?`,
      [serviceId, applianceId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service record not found' });
    }

    const current = rows[0];

    const finalDate = service_date !== undefined ? service_date : current.service_date;
    const finalType = service_type !== undefined ? service_type.trim().substring(0, 100) : current.service_type;
    const finalProvider = service_provider !== undefined ? (service_provider ? service_provider.trim().substring(0, 150) : null) : current.service_provider;
    const finalDesc = description !== undefined ? (description ? description.trim() : null) : current.description;
    const finalCost = service_cost !== undefined ? (service_cost !== null && service_cost !== '' ? parseFloat(service_cost) : null) : current.service_cost;
    const finalCurrency = currency !== undefined ? (currency ? currency.trim().substring(0, 3).toUpperCase() : 'INR') : current.currency;
    const finalNextDate = next_service_date !== undefined ? (next_service_date || null) : current.next_service_date;

    await pool.execute(
      `UPDATE appliance_service_history SET
        service_date = ?, service_type = ?, service_provider = ?, description = ?,
        service_cost = ?, currency = ?, next_service_date = ?, updated_at = NOW()
       WHERE id = ?`,
      [finalDate, finalType, finalProvider, finalDesc, finalCost, finalCurrency, finalNextDate, serviceId]
    );

    return res.status(200).json({
      success: true,
      message: 'Service record updated successfully',
      data: {
        id: Number(serviceId),
        appliance_id: Number(applianceId),
        service_date: finalDate,
        service_type: finalType,
        service_provider: finalProvider,
        description: finalDesc,
        service_cost: finalCost,
        currency: finalCurrency,
        next_service_date: finalNextDate
      }
    });
  } catch (error) {
    console.error('[UpdateServiceRecord Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update service record' });
  }
};

/**
 * 12. Delete service history record
 * DELETE /api/households/:householdId/appliances/:applianceId/services/:serviceId
 */
export const deleteServiceRecord = async (req, res) => {
  try {
    const { applianceId, serviceId } = req.params;

    const [rows] = await pool.execute(
      `SELECT s.id FROM appliance_service_history s
       INNER JOIN appliances a ON s.appliance_id = a.id
       WHERE s.id = ? AND a.id = ? AND a.household_id = ?`,
      [serviceId, applianceId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service record not found' });
    }

    await pool.execute('DELETE FROM appliance_service_history WHERE id = ?', [serviceId]);

    return res.status(200).json({
      success: true,
      message: 'Service record deleted successfully'
    });
  } catch (error) {
    console.error('[DeleteServiceRecord Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete service record' });
  }
};
