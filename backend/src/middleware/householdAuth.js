import { pool } from '../config/database.js';

/**
 * Middleware to enforce household-level access control.
 * Ensures:
 * 1. Household ID is provided.
 * 2. Household exists in the database (404 if not found).
 * 3. Authenticated user is a member of that household (403 if not a member).
 * Prevents Insecure Direct Object References (IDOR) and cross-household data access.
 */
export const requireHouseholdMember = async (req, res, next) => {
  try {
    const rawHouseholdId = req.params.householdId || req.headers['x-household-id'] || req.body?.householdId;

    if (!rawHouseholdId) {
      return res.status(400).json({
        success: false,
        message: 'Household ID is required'
      });
    }

    const householdId = String(rawHouseholdId);

    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    // 1. Verify household exists
    const [households] = await pool.execute(
      'SELECT id, name, address, timezone, created_by, created_at, updated_at FROM households WHERE id = ?',
      [householdId]
    );

    if (households.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Household not found'
      });
    }

    const household = households[0];

    // 2. Verify membership
    const [memberships] = await pool.execute(
      'SELECT id, role, joined_at FROM household_members WHERE household_id = ? AND user_id = ?',
      [householdId, req.user.id]
    );

    if (memberships.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not a member of this household'
      });
    }

    const membership = memberships[0];

    // Attach verified household and membership context
    req.household = {
      id: household.id,
      name: household.name,
      address: household.address,
      timezone: household.timezone,
      createdBy: household.created_by,
      createdAt: household.created_at,
      updatedAt: household.updated_at
    };

    req.membership = {
      id: membership.id,
      role: String(membership.role).toLowerCase(),
      joinedAt: membership.joined_at
    };

    next();
  } catch (error) {
    console.error('[Household Auth Middleware Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal authorization error'
    });
  }
};

/**
 * Middleware factory to enforce specific role permissions within a household.
 * Allowed roles: 'owner', 'admin', 'member'
 */
export const requireHouseholdRole = (...allowedRoles) => {
  const normalizedAllowed = allowedRoles.map(r => r.toLowerCase());

  return (req, res, next) => {
    if (!req.membership || !req.membership.role) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Household membership required'
      });
    }

    const userRole = req.membership.role.toLowerCase();

    if (!normalizedAllowed.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: This action requires one of the following roles: [${normalizedAllowed.join(', ')}]. Your current role is: '${userRole}'.`
      });
    }

    next();
  };
};
