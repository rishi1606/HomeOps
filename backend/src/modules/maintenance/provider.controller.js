import { pool } from '../../config/database.js';

/**
 * 11. Add a service provider
 * POST /api/households/:householdId/service-providers
 */
export const createProvider = async (req, res) => {
  try {
    const householdId = req.household.id;
    const {
      name,
      business_name,
      phone,
      email,
      service_type,
      address,
      notes
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Provider contact name is required'
      });
    }

    if (!service_type || !service_type.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Service type is required (e.g., Plumber, Electrician, AC Technician)'
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO service_providers (
        household_id, name, business_name, phone, email,
        service_type, address, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        householdId,
        name.trim(),
        business_name ? business_name.trim() : null,
        phone ? phone.trim() : null,
        email ? email.trim() : null,
        service_type.trim(),
        address ? address.trim() : null,
        notes ? notes.trim() : null,
        req.user.id
      ]
    );

    const [providers] = await pool.execute(
      `SELECT sp.*, u.name AS created_by_name
       FROM service_providers sp
       LEFT JOIN users u ON sp.created_by = u.id
       WHERE sp.id = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: 'Service provider added successfully',
      data: providers[0]
    });
  } catch (error) {
    console.error('[Create Service Provider Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to add service provider'
    });
  }
};

/**
 * 12. List service providers
 * GET /api/households/:householdId/service-providers
 */
export const listProviders = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { search, service_type } = req.query;

    let whereClause = 'WHERE sp.household_id = ?';
    const params = [householdId];

    if (service_type && service_type.trim()) {
      whereClause += ' AND sp.service_type = ?';
      params.push(service_type.trim());
    }

    if (search && search.trim()) {
      whereClause += ' AND (sp.name LIKE ? OR sp.business_name LIKE ? OR sp.service_type LIKE ? OR sp.phone LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const query = `
      SELECT 
        sp.*,
        u.name AS created_by_name,
        (SELECT COUNT(*) FROM repair_requests rr WHERE rr.service_provider_id = sp.id) AS active_repairs_count,
        (SELECT COUNT(*) FROM repair_quotes rq WHERE rq.service_provider_id = sp.id) AS quotes_count
      FROM service_providers sp
      LEFT JOIN users u ON sp.created_by = u.id
      ${whereClause}
      ORDER BY sp.name ASC
    `;

    const [providers] = await pool.execute(query, params);

    return res.status(200).json({
      success: true,
      data: providers
    });
  } catch (error) {
    console.error('[List Service Providers Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to list service providers'
    });
  }
};

/**
 * 13. Get provider details
 * GET /api/households/:householdId/service-providers/:providerId
 */
export const getProviderDetails = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { providerId } = req.params;

    const [providers] = await pool.execute(
      `SELECT sp.*, u.name AS created_by_name
       FROM service_providers sp
       LEFT JOIN users u ON sp.created_by = u.id
       WHERE sp.id = ? AND sp.household_id = ?`,
      [providerId, householdId]
    );

    if (providers.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Service provider not found in this household'
      });
    }

    const provider = providers[0];

    // Associated repair requests
    const [repairs] = await pool.execute(
      `SELECT id, title, status, priority, reported_date, actual_cost, estimated_cost
       FROM repair_requests
       WHERE service_provider_id = ?
       ORDER BY reported_date DESC LIMIT 10`,
      [providerId]
    );

    // Associated quotes
    const [quotes] = await pool.execute(
      `SELECT rq.*, rr.title AS repair_title, rr.status AS repair_status
       FROM repair_quotes rq
       JOIN repair_requests rr ON rq.repair_request_id = rr.id
       WHERE rq.service_provider_id = ?
       ORDER BY rq.created_at DESC LIMIT 10`,
      [providerId]
    );

    return res.status(200).json({
      success: true,
      data: {
        ...provider,
        recentRepairs: repairs,
        recentQuotes: quotes
      }
    });
  } catch (error) {
    console.error('[Get Provider Details Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve service provider details'
    });
  }
};

/**
 * 14. Update provider information
 * PATCH /api/households/:householdId/service-providers/:providerId
 */
export const updateProvider = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { providerId } = req.params;
    const {
      name,
      business_name,
      phone,
      email,
      service_type,
      address,
      notes
    } = req.body;

    const [existing] = await pool.execute(
      'SELECT * FROM service_providers WHERE id = ? AND household_id = ?',
      [providerId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Service provider not found in this household'
      });
    }

    const current = existing[0];
    let newName = current.name;
    let newBusinessName = current.business_name;
    let newPhone = current.phone;
    let newEmail = current.email;
    let newServiceType = current.service_type;
    let newAddress = current.address;
    let newNotes = current.notes;

    if (name !== undefined) {
      if (!name || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Provider name cannot be empty'
        });
      }
      newName = name.trim();
    }

    if (business_name !== undefined) {
      newBusinessName = business_name ? business_name.trim() : null;
    }

    if (phone !== undefined) {
      newPhone = phone ? phone.trim() : null;
    }

    if (email !== undefined) {
      newEmail = email ? email.trim() : null;
    }

    if (service_type !== undefined) {
      if (!service_type || !service_type.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Service type cannot be empty'
        });
      }
      newServiceType = service_type.trim();
    }

    if (address !== undefined) {
      newAddress = address ? address.trim() : null;
    }

    if (notes !== undefined) {
      newNotes = notes ? notes.trim() : null;
    }

    await pool.execute(
      `UPDATE service_providers
       SET name = ?,
           business_name = ?,
           phone = ?,
           email = ?,
           service_type = ?,
           address = ?,
           notes = ?,
           updated_at = NOW()
       WHERE id = ? AND household_id = ?`,
      [
        newName,
        newBusinessName,
        newPhone,
        newEmail,
        newServiceType,
        newAddress,
        newNotes,
        providerId,
        householdId
      ]
    );

    const [updated] = await pool.execute(
      'SELECT * FROM service_providers WHERE id = ?',
      [providerId]
    );

    return res.status(200).json({
      success: true,
      message: 'Service provider updated successfully',
      data: updated[0]
    });
  } catch (error) {
    console.error('[Update Service Provider Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update service provider'
    });
  }
};

/**
 * 15. Delete provider
 * DELETE /api/households/:householdId/service-providers/:providerId
 * Prevents breaking existing repair and quotation records
 */
export const deleteProvider = async (req, res) => {
  try {
    const householdId = req.household.id;
    const { providerId } = req.params;

    const [existing] = await pool.execute(
      'SELECT id FROM service_providers WHERE id = ? AND household_id = ?',
      [providerId, householdId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Service provider not found in this household'
      });
    }

    // Check if provider is referenced by any repair requests
    const [repairRefs] = await pool.execute(
      'SELECT COUNT(*) AS count FROM repair_requests WHERE service_provider_id = ?',
      [providerId]
    );

    if (repairRefs[0].count > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete service provider: linked to ${repairRefs[0].count} repair request(s). Please reassign or update those records first.`
      });
    }

    // Check if provider is referenced by any repair quotes
    const [quoteRefs] = await pool.execute(
      'SELECT COUNT(*) AS count FROM repair_quotes WHERE service_provider_id = ?',
      [providerId]
    );

    if (quoteRefs[0].count > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete service provider: linked to ${quoteRefs[0].count} quotation(s). Please remove or reassign quotations first.`
      });
    }

    await pool.execute(
      'DELETE FROM service_providers WHERE id = ? AND household_id = ?',
      [providerId, householdId]
    );

    return res.status(200).json({
      success: true,
      message: 'Service provider deleted successfully'
    });
  } catch (error) {
    console.error('[Delete Service Provider Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete service provider'
    });
  }
};
