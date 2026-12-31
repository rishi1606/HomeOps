import { pool } from '../../config/database.js';
import { generateRandomToken, hashToken } from '../../utils/crypto.js';
import { normalizeEmail, isValidEmail } from '../../utils/validation.js';

/**
 * ============================================================================
 * HOUSEHOLD CONTROLLER
 * Production-ready Core Household, Member, and Invitation management.
 * ============================================================================
 */

/**
 * 1. Create a new household
 * Automatically assigns creator as 'owner' within an atomic database transaction.
 * POST /api/households
 */
export const createHousehold = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { name, address, timezone } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Household name is required'
      });
    }

    if (name.trim().length > 150) {
      return res.status(400).json({
        success: false,
        message: 'Household name must not exceed 150 characters'
      });
    }

    const cleanAddress = address && typeof address === 'string' && address.trim().length > 0 
      ? address.trim().substring(0, 500) 
      : null;

    const cleanTimezone = timezone && typeof timezone === 'string' && timezone.trim().length > 0 
      ? timezone.trim().substring(0, 100) 
      : 'UTC';

    await connection.beginTransaction();

    // 1. Insert household
    const [hhResult] = await connection.execute(
      `INSERT INTO households (name, address, timezone, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [name.trim(), cleanAddress, cleanTimezone, req.user.id]
    );

    const householdId = hhResult.insertId;

    // 2. Assign creator as owner
    await connection.execute(
      `INSERT INTO household_members (household_id, user_id, role, joined_at, created_at, updated_at)
       VALUES (?, ?, 'owner', NOW(), NOW(), NOW())`,
      [householdId, req.user.id]
    );

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Household created successfully',
      data: {
        id: householdId,
        name: name.trim(),
        address: cleanAddress,
        timezone: cleanTimezone,
        role: 'owner',
        createdBy: req.user.id
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('[CreateHousehold Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create household'
    });
  } finally {
    connection.release();
  }
};

/**
 * 2. Get all households the authenticated user belongs to
 * GET /api/households
 */
export const getUserHouseholds = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT h.id, h.name, h.address, h.timezone, h.created_by, h.created_at, h.updated_at,
              hm.role, hm.joined_at,
              (SELECT COUNT(*) FROM household_members WHERE household_id = h.id) as member_count
       FROM household_members hm
       INNER JOIN households h ON hm.household_id = h.id
       WHERE hm.user_id = ?
       ORDER BY hm.joined_at ASC`,
      [req.user.id]
    );

    const households = rows.map(r => ({
      id: r.id,
      name: r.name,
      address: r.address,
      timezone: r.timezone,
      createdBy: r.created_by,
      role: r.role,
      joinedAt: r.joined_at,
      memberCount: Number(r.member_count),
      createdAt: r.created_at
    }));

    return res.status(200).json({
      success: true,
      data: households
    });
  } catch (error) {
    console.error('[GetUserHouseholds Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve households'
    });
  }
};

/**
 * 3. Get single household details
 * Protected by requireHouseholdMember
 * GET /api/households/:householdId
 */
export const getHouseholdById = async (req, res) => {
  try {
    const [counts] = await pool.execute(
      'SELECT COUNT(*) as member_count FROM household_members WHERE household_id = ?',
      [req.household.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        id: req.household.id,
        name: req.household.name,
        address: req.household.address,
        timezone: req.household.timezone,
        createdBy: req.household.createdBy,
        createdAt: req.household.createdAt,
        updatedAt: req.household.updatedAt,
        currentUserRole: req.membership.role,
        memberCount: Number(counts[0].member_count)
      }
    });
  } catch (error) {
    console.error('[GetHouseholdById Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve household details'
    });
  }
};

/**
 * 4. Update household details (name, address, timezone)
 * Protected by requireHouseholdMember & requireHouseholdRole('owner', 'admin')
 * PATCH /api/households/:householdId
 */
export const updateHousehold = async (req, res) => {
  try {
    const { name, address, timezone } = req.body;

    if (name === undefined && address === undefined && timezone === undefined) {
      return res.status(400).json({
        success: false,
        message: 'At least one field (name, address, or timezone) must be provided'
      });
    }

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Household name cannot be empty' });
      }
      if (name.trim().length > 150) {
        return res.status(400).json({ success: false, message: 'Household name must not exceed 150 characters' });
      }
    }

    const newName = name !== undefined ? name.trim() : req.household.name;
    const newAddress = address !== undefined ? (address ? address.trim().substring(0, 500) : null) : req.household.address;
    const newTimezone = timezone !== undefined ? (timezone ? timezone.trim().substring(0, 100) : 'UTC') : req.household.timezone;

    await pool.execute(
      `UPDATE households SET name = ?, address = ?, timezone = ?, updated_at = NOW() WHERE id = ?`,
      [newName, newAddress, newTimezone, req.household.id]
    );

    return res.status(200).json({
      success: true,
      message: 'Household settings updated successfully',
      data: {
        id: req.household.id,
        name: newName,
        address: newAddress,
        timezone: newTimezone
      }
    });
  } catch (error) {
    console.error('[UpdateHousehold Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update household'
    });
  }
};

/**
 * 5. Delete household
 * Restricted to OWNER only.
 * Safe transactional deletion cascade.
 * DELETE /api/households/:householdId
 */
export const deleteHousehold = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Cascading deletion
    await connection.execute('DELETE FROM household_invitations WHERE household_id = ?', [req.household.id]);
    await connection.execute('DELETE FROM household_members WHERE household_id = ?', [req.household.id]);
    await connection.execute('DELETE FROM households WHERE id = ?', [req.household.id]);

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Household '${req.household.name}' deleted successfully`
    });
  } catch (error) {
    await connection.rollback();
    console.error('[DeleteHousehold Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete household'
    });
  } finally {
    connection.release();
  }
};

/**
 * ============================================================================
 * MEMBER MANAGEMENT APIS
 * ============================================================================
 */

/**
 * 6. Get all members of a household
 * Protected by requireHouseholdMember
 * GET /api/households/:householdId/members
 */
export const getHouseholdMembers = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT hm.id, hm.user_id, hm.role, hm.joined_at, u.name, u.email
       FROM household_members hm
       INNER JOIN users u ON hm.user_id = u.id
       WHERE hm.household_id = ?
       ORDER BY FIELD(hm.role, 'owner', 'admin', 'member'), hm.joined_at ASC`,
      [req.household.id]
    );

    const members = rows.map(m => ({
      id: m.id,
      userId: m.user_id,
      name: m.name,
      email: m.email,
      role: m.role,
      joinedAt: m.joined_at
    }));

    return res.status(200).json({
      success: true,
      data: members
    });
  } catch (error) {
    console.error('[GetHouseholdMembers Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve household members'
    });
  }
};

/**
 * 7. Update member role (promote / demote)
 * Restricted to OWNER only. Cannot change owner role.
 * PATCH /api/households/:householdId/members/:memberId
 */
export const updateMemberRole = async (req, res) => {
  try {
    const { memberId } = req.params;
    const { role } = req.body;

    if (!role || typeof role !== 'string') {
      return res.status(400).json({ success: false, message: 'Role is required' });
    }

    const normalizedRole = role.toLowerCase().trim();
    if (!['admin', 'member'].includes(normalizedRole)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Role can only be updated to 'admin' or 'member'."
      });
    }

    // Lookup target member
    const [targets] = await pool.execute(
      'SELECT id, user_id, role FROM household_members WHERE id = ? AND household_id = ?',
      [memberId, req.household.id]
    );

    if (targets.length === 0) {
      return res.status(404).json({ success: false, message: 'Member not found in this household' });
    }

    const targetMember = targets[0];

    // Prevent changing owner role via this endpoint
    if (targetMember.role === 'owner') {
      return res.status(400).json({
        success: false,
        message: "Cannot modify the owner's role"
      });
    }

    await pool.execute(
      'UPDATE household_members SET role = ?, updated_at = NOW() WHERE id = ?',
      [normalizedRole, memberId]
    );

    return res.status(200).json({
      success: true,
      message: `Member role updated to '${normalizedRole}'`,
      data: {
        id: targetMember.id,
        role: normalizedRole
      }
    });
  } catch (error) {
    console.error('[UpdateMemberRole Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update member role'
    });
  }
};

/**
 * 8. Remove a member or leave household
 * DELETE /api/households/:householdId/members/:memberId
 */
export const removeMember = async (req, res) => {
  try {
    const { memberId } = req.params;

    // Lookup target member
    const [targets] = await pool.execute(
      'SELECT id, user_id, role FROM household_members WHERE id = ? AND household_id = ?',
      [memberId, req.household.id]
    );

    if (targets.length === 0) {
      return res.status(404).json({ success: false, message: 'Member not found in this household' });
    }

    const targetMember = targets[0];

    // An owner CANNOT be removed while household still exists
    if (targetMember.role === 'owner') {
      return res.status(400).json({
        success: false,
        message: 'The household owner cannot be removed. To delete the household, use the delete household action.'
      });
    }

    const isSelfRemoval = String(req.user.id) === String(targetMember.user_id);

    // Permission enforcement:
    // - Self-removal is always permitted (except for owner).
    // - Owner can remove anyone.
    // - Admin can remove only ordinary 'member'.
    // - Ordinary member cannot remove anyone other than themselves.
    if (!isSelfRemoval) {
      if (req.membership.role === 'member') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Members cannot remove other members.'
        });
      }

      if (req.membership.role === 'admin' && targetMember.role === 'admin') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Admins cannot remove other admins. Contact the household owner.'
        });
      }
    }

    await pool.execute('DELETE FROM household_members WHERE id = ?', [memberId]);

    return res.status(200).json({
      success: true,
      message: isSelfRemoval ? 'You have left the household' : 'Member removed successfully'
    });
  } catch (error) {
    console.error('[RemoveMember Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to remove member'
    });
  }
};

/**
 * ============================================================================
 * INVITATION MANAGEMENT APIS
 * ============================================================================
 */

/**
 * 9. Create a household invitation
 * Protected by requireHouseholdMember & requireHouseholdRole('owner', 'admin')
 * POST /api/households/:householdId/invitations
 */
export const createInvitation = async (req, res) => {
  try {
    const rawEmail = req.body.invitedEmail || req.body.email;
    const { role = 'member' } = req.body;
    const normalizedEmail = normalizeEmail(rawEmail);

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Valid email address is required'
      });
    }

    const normalizedRole = role.toLowerCase().trim() === 'admin' ? 'admin' : 'member';

    // 1. Check if user is already an active member of this household
    const [existingMembers] = await pool.execute(
      `SELECT hm.id FROM household_members hm
       INNER JOIN users u ON hm.user_id = u.id
       WHERE hm.household_id = ? AND LOWER(u.email) = ?`,
      [req.household.id, normalizedEmail]
    );

    if (existingMembers.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'This user is already a member of this household'
      });
    }

    // 2. Prevent duplicate active, unexpired invitations for same email
    const [activeInvitations] = await pool.execute(
      `SELECT id FROM household_invitations
       WHERE household_id = ? AND LOWER(invited_email) = ? AND accepted_at IS NULL AND expires_at > NOW()`,
      [req.household.id, normalizedEmail]
    );

    if (activeInvitations.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'An active invitation already exists for this email address. Revoke it first or wait for expiry.'
      });
    }

    // 3. Generate cryptographically secure random token
    const rawInvitationToken = generateRandomToken(32);
    const tokenHash = hashToken(rawInvitationToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const [insertResult] = await pool.execute(
      `INSERT INTO household_invitations 
       (household_id, invited_email, invited_by, role, invitation_token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [req.household.id, normalizedEmail, req.user.id, normalizedRole, tokenHash, expiresAt]
    );

    const frontendBaseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const shareableLink = `${frontendBaseUrl}/invitations/accept?token=${rawInvitationToken}`;

    return res.status(201).json({
      success: true,
      message: `Invitation generated for ${normalizedEmail}`,
      data: {
        id: insertResult.insertId,
        householdId: req.household.id,
        householdName: req.household.name,
        invitedEmail: normalizedEmail,
        role: normalizedRole,
        expiresAt,
        invitationToken: rawInvitationToken,
        shareableLink
      }
    });
  } catch (error) {
    console.error('[CreateInvitation Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create invitation'
    });
  }
};

/**
 * 10. List invitations for a household
 * Protected by requireHouseholdMember & requireHouseholdRole('owner', 'admin')
 * GET /api/households/:householdId/invitations
 */
export const getHouseholdInvitations = async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT hi.id, hi.household_id, hi.invited_email, hi.role, hi.expires_at, hi.accepted_at, hi.created_at,
              u.name as invited_by_name,
              (CASE 
                WHEN hi.accepted_at IS NOT NULL THEN 'accepted'
                WHEN hi.expires_at < NOW() THEN 'expired'
                ELSE 'pending'
               END) as status
       FROM household_invitations hi
       INNER JOIN users u ON hi.invited_by = u.id
       WHERE hi.household_id = ?
       ORDER BY hi.created_at DESC`,
      [req.household.id]
    );

    const invitations = rows.map(r => ({
      id: r.id,
      householdId: r.household_id,
      invitedEmail: r.invited_email,
      role: r.role,
      invitedByName: r.invited_by_name,
      status: r.status,
      expiresAt: r.expires_at,
      acceptedAt: r.accepted_at,
      createdAt: r.created_at
    }));

    return res.status(200).json({
      success: true,
      data: invitations
    });
  } catch (error) {
    console.error('[GetHouseholdInvitations Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve invitations'
    });
  }
};

/**
 * 11. Revoke / delete a pending invitation
 * Protected by requireHouseholdMember & requireHouseholdRole('owner', 'admin')
 * DELETE /api/households/:householdId/invitations/:invitationId
 */
export const revokeInvitation = async (req, res) => {
  try {
    const { invitationId } = req.params;

    const [rows] = await pool.execute(
      'SELECT id, accepted_at FROM household_invitations WHERE id = ? AND household_id = ?',
      [invitationId, req.household.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Invitation not found' });
    }

    if (rows[0].accepted_at !== null) {
      return res.status(400).json({ success: false, message: 'Cannot revoke an already accepted invitation' });
    }

    await pool.execute(
      'DELETE FROM household_invitations WHERE id = ? AND household_id = ?',
      [invitationId, req.household.id]
    );

    return res.status(200).json({
      success: true,
      message: 'Invitation revoked successfully'
    });
  } catch (error) {
    console.error('[RevokeInvitation Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to revoke invitation'
    });
  }
};

/**
 * 12. Preview invitation details by token (for acceptance screen)
 * GET /api/invitations/details?token=...
 */
export const getInvitationDetails = async (req, res) => {
  try {
    const { token } = req.query;

    if (!token || typeof token !== 'string') {
      return res.status(400).json({ success: false, message: 'Invitation token is required' });
    }

    let cleanToken = token.trim();
    if (cleanToken.includes('token=')) {
      const match = cleanToken.match(/token=([a-zA-Z0-9_-]+)/);
      if (match) cleanToken = match[1];
    }

    const tokenHash = hashToken(cleanToken);

    const [rows] = await pool.execute(
      `SELECT hi.id, hi.household_id, hi.invited_email, hi.role, hi.expires_at, hi.accepted_at,
              h.name as household_name, h.address as household_address,
              u.name as invited_by_name
       FROM household_invitations hi
       INNER JOIN households h ON hi.household_id = h.id
       INNER JOIN users u ON hi.invited_by = u.id
       WHERE hi.invitation_token_hash = ?`,
      [tokenHash]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Invalid invitation link or token' });
    }

    const invitation = rows[0];

    let status = 'valid';
    if (invitation.accepted_at !== null) {
      status = 'accepted';
    } else if (new Date(invitation.expires_at) < new Date()) {
      status = 'expired';
    }

    return res.status(200).json({
      success: true,
      data: {
        householdName: invitation.household_name,
        householdAddress: invitation.household_address,
        invitedByName: invitation.invited_by_name,
        invitedEmail: invitation.invited_email,
        role: invitation.role,
        expiresAt: invitation.expires_at,
        status
      }
    });
  } catch (error) {
    console.error('[GetInvitationDetails Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve invitation details'
    });
  }
};

/**
 * 13. Accept household invitation
 * Protected by authenticate
 * POST /api/invitations/accept
 */
export const acceptInvitation = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const { token } = req.body;

    if (!token || typeof token !== 'string') {
      return res.status(400).json({ success: false, message: 'Invitation token is required' });
    }

    let cleanToken = token.trim();
    if (cleanToken.includes('token=')) {
      const match = cleanToken.match(/token=([a-zA-Z0-9_-]+)/);
      if (match) cleanToken = match[1];
    }

    const tokenHash = hashToken(cleanToken);

    // 1. Lookup invitation
    const [invitations] = await connection.execute(
      `SELECT hi.id, hi.household_id, hi.invited_email, hi.role, hi.expires_at, hi.accepted_at,
              h.name as household_name
       FROM household_invitations hi
       INNER JOIN households h ON hi.household_id = h.id
       WHERE hi.invitation_token_hash = ?`,
      [tokenHash]
    );

    if (invitations.length === 0) {
      return res.status(404).json({ success: false, message: 'Invalid invitation token' });
    }

    const invitation = invitations[0];

    // 2. Validate invitation not already accepted
    if (invitation.accepted_at !== null) {
      return res.status(400).json({
        success: false,
        message: 'This invitation has already been accepted'
      });
    }

    // 3. Validate invitation not expired
    if (new Date(invitation.expires_at) < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'This invitation has expired. Request a new invitation.'
      });
    }

    // 4. Verify authenticated user's email matches the invited email
    if (req.user.email.toLowerCase() !== invitation.invited_email.toLowerCase()) {
      return res.status(403).json({
        success: false,
        message: `This invitation was issued to '${invitation.invited_email}'. You are logged in as '${req.user.email}'. Please log in with the correct account.`
      });
    }

    // 5. Check if user is already a member
    const [existingMembers] = await connection.execute(
      'SELECT id FROM household_members WHERE household_id = ? AND user_id = ?',
      [invitation.household_id, req.user.id]
    );

    if (existingMembers.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'You are already a member of this household'
      });
    }

    // 6. Accept invitation within transaction
    await connection.beginTransaction();

    // Insert membership
    await connection.execute(
      `INSERT INTO household_members (household_id, user_id, role, joined_at, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW(), NOW())`,
      [invitation.household_id, req.user.id, invitation.role]
    );

    // Mark invitation accepted
    await connection.execute(
      'UPDATE household_invitations SET accepted_at = NOW() WHERE id = ?',
      [invitation.id]
    );

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Successfully joined ${invitation.household_name}!`,
      data: {
        householdId: invitation.household_id,
        householdName: invitation.household_name,
        role: invitation.role
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('[AcceptInvitation Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to accept invitation'
    });
  } finally {
    connection.release();
  }
};
