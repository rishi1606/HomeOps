import { pool } from '../../config/database.js';
import { 
  hashPassword, 
  comparePassword, 
  hashToken, 
  generateRandomToken, 
  generateUuid 
} from '../../utils/crypto.js';
import { 
  generateAccessToken, 
  generateRefreshToken, 
  verifyRefreshToken, 
  getCookieOptions 
} from '../../utils/jwt.js';
import { 
  normalizeEmail, 
  isValidEmail, 
  validatePasswordStrength, 
  validateName 
} from '../../utils/validation.js';

/**
 * Register a new user
 * POST /api/auth/register
 */
export const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Validate inputs
    const nameValidation = validateName(name);
    if (!nameValidation.valid) {
      return res.status(400).json({ success: false, message: nameValidation.message });
    }

    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Invalid email address format' });
    }

    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.valid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    // Check duplicate email
    const [existing] = await pool.execute(
      'SELECT id FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (existing.length > 0) {
      return res.status(409).json({ 
        success: false, 
        message: 'An account with this email address already exists' 
      });
    }

    // Hash password
    const passwordHash = await hashPassword(password);
    const userId = generateUuid();

    // Insert user into MySQL
    await pool.execute(
      `INSERT INTO users (id, name, email, password_hash, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, true, NOW(), NOW())`,
      [userId, name.trim(), normalizedEmail, passwordHash]
    );

    // Generate tokens
    const accessToken = generateAccessToken({ userId, email: normalizedEmail });
    const refreshToken = generateRefreshToken({ userId });

    // Store refresh token session in database
    const sessionId = generateUuid();
    const tokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    await pool.execute(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, ip_address, user_agent, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [sessionId, userId, tokenHash, req.ip || null, req.headers['user-agent'] || null, expiresAt]
    );

    // Set secure HTTP-only cookies
    res.cookie('accessToken', accessToken, getCookieOptions('access'));
    res.cookie('refreshToken', refreshToken, getCookieOptions('refresh'));

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: userId,
          name: name.trim(),
          email: normalizedEmail
        },
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    console.error('[Register Error]:', error);
    // Handle concurrent duplicate insertion gracefully
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'An account with this email address already exists'
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Failed to register user. Internal error.'
    });
  }
};

/**
 * Login user
 * POST /api/auth/login
 */
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    // Lookup user by normalized email
    const [users] = await pool.execute(
      'SELECT id, name, email, password_hash, is_active FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (users.length === 0) {
      // Use generic error message to prevent account enumeration
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const user = users[0];

    // Check account status
    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Account has been deactivated. Please contact support.'
      });
    }

    // Verify password hash
    const isPasswordValid = await comparePassword(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Generate tokens
    const accessToken = generateAccessToken({ userId: user.id, email: user.email });
    const refreshToken = generateRefreshToken({ userId: user.id });

    // Store refresh token session in MySQL
    const sessionId = generateUuid();
    const tokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await pool.execute(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, ip_address, user_agent, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [sessionId, user.id, tokenHash, req.ip || null, req.headers['user-agent'] || null, expiresAt]
    );

    // Set secure HTTP-only cookies
    res.cookie('accessToken', accessToken, getCookieOptions('access'));
    res.cookie('refreshToken', refreshToken, getCookieOptions('refresh'));

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        },
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    console.error('[Login Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to log in. Internal error.'
    });
  }
};

/**
 * Refresh access token with Refresh Token Rotation
 * POST /api/auth/refresh
 */
export const refresh = async (req, res) => {
  try {
    const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!rawRefreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token required'
      });
    }

    // Verify JWT signature & expiration
    const verification = verifyRefreshToken(rawRefreshToken);
    if (!verification.valid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token'
      });
    }

    const { userId } = verification.payload;
    const currentTokenHash = hashToken(rawRefreshToken);

    // Check database session
    const [sessions] = await pool.execute(
      'SELECT id, revoked_at, expires_at FROM user_sessions WHERE refresh_token_hash = ? AND user_id = ?',
      [currentTokenHash, userId]
    );

    // Token reuse detection: if token exists but was already revoked, someone may be replaying tokens!
    if (sessions.length > 0 && sessions[0].revoked_at !== null) {
      console.warn(`[Security Alert] Reused refresh token detected for user ${userId}. Revoking all active sessions.`);
      await pool.execute(
        'UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
        [userId]
      );
      res.clearCookie('accessToken', getCookieOptions('clear'));
      res.clearCookie('refreshToken', getCookieOptions('clear'));
      return res.status(401).json({
        success: false,
        message: 'Security warning: Reused token detected. All sessions terminated. Please login again.'
      });
    }

    if (sessions.length === 0 || new Date(sessions[0].expires_at) < new Date()) {
      return res.status(401).json({
        success: false,
        message: 'Session has expired or does not exist. Please login again.'
      });
    }

    const currentSessionId = sessions[0].id;

    // Check user active status
    const [users] = await pool.execute('SELECT id, name, email, is_active FROM users WHERE id = ?', [userId]);
    if (users.length === 0 || !users[0].is_active) {
      return res.status(401).json({ success: false, message: 'User account unavailable.' });
    }
    const user = users[0];

    // Refresh Token Rotation:
    // 1. Revoke the old session
    await pool.execute(
      'UPDATE user_sessions SET revoked_at = NOW(), updated_at = NOW() WHERE id = ?',
      [currentSessionId]
    );

    // 2. Generate new token pair
    const newAccessToken = generateAccessToken({ userId: user.id, email: user.email });
    const newRefreshToken = generateRefreshToken({ userId: user.id });

    // 3. Store new session in database
    const newSessionId = generateUuid();
    const newTokenHash = hashToken(newRefreshToken);
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await pool.execute(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, ip_address, user_agent, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [newSessionId, user.id, newTokenHash, req.ip || null, req.headers['user-agent'] || null, newExpiresAt]
    );

    // Set updated cookies
    res.cookie('accessToken', newAccessToken, getCookieOptions('access'));
    res.cookie('refreshToken', newRefreshToken, getCookieOptions('refresh'));

    return res.status(200).json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
      }
    });
  } catch (error) {
    console.error('[Refresh Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to refresh token'
    });
  }
};

/**
 * Logout current session
 * POST /api/auth/logout
 */
export const logout = async (req, res) => {
  try {
    const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      // Revoke this specific session
      await pool.execute(
        'UPDATE user_sessions SET revoked_at = NOW(), updated_at = NOW() WHERE refresh_token_hash = ? AND revoked_at IS NULL',
        [tokenHash]
      );
    }

    // Clear HTTP-only cookies
    res.clearCookie('accessToken', getCookieOptions('clear'));
    res.clearCookie('refreshToken', getCookieOptions('clear'));

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    console.error('[Logout Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to log out'
    });
  }
};

/**
 * Logout from all devices
 * POST /api/auth/logout-all
 */
export const logoutAll = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    // Revoke all active sessions for this user
    await pool.execute(
      'UPDATE user_sessions SET revoked_at = NOW(), updated_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
      [req.user.id]
    );

    // Clear cookies
    res.clearCookie('accessToken', getCookieOptions('clear'));
    res.clearCookie('refreshToken', getCookieOptions('clear'));

    return res.status(200).json({
      success: true,
      message: 'Logged out from all devices successfully'
    });
  } catch (error) {
    console.error('[Logout All Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to revoke sessions'
    });
  }
};

/**
 * Get current authenticated user profile and their households
 * GET /api/auth/me
 */
export const getMe = async (req, res) => {
  try {
    // req.user is populated by authenticate middleware
    const [households] = await pool.execute(
      `SELECT h.id, h.name, h.address, h.timezone, hm.role, hm.joined_at
       FROM household_members hm
       INNER JOIN households h ON hm.household_id = h.id
       WHERE hm.user_id = ?
       ORDER BY hm.joined_at ASC`,
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.user.id,
          name: req.user.name,
          email: req.user.email
        },
        households
      }
    });
  } catch (error) {
    console.error('[GetMe Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile'
    });
  }
};

/**
 * Request password reset token
 * POST /api/auth/forgot-password
 */
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const normalizedEmail = normalizeEmail(email);

    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Valid email address is required' });
    }

    const [users] = await pool.execute('SELECT id, name FROM users WHERE email = ?', [normalizedEmail]);

    // Constant time behavior / generic response to prevent user enumeration
    if (users.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'If an account exists with that email, a password reset token has been generated.'
      });
    }

    const user = users[0];
    const resetToken = generateRandomToken(32);
    const tokenHash = hashToken(resetToken);
    const tokenId = generateUuid();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await pool.execute(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [tokenId, user.id, tokenHash, expiresAt]
    );

    console.log(`[Password Reset Token Generated for ${normalizedEmail}]: ${resetToken}`);

    return res.status(200).json({
      success: true,
      message: 'If an account exists with that email, a password reset token has been generated.',
      // Provided for development/testing when email provider is not yet attached
      devToken: process.env.NODE_ENV !== 'production' ? resetToken : undefined
    });
  } catch (error) {
    console.error('[ForgotPassword Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Error processing password reset'
    });
  }
};

/**
 * Reset password using time-limited token
 * POST /api/auth/reset-password
 */
export const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Token and new password are required'
      });
    }

    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.valid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    const tokenHash = hashToken(token);

    // Verify token
    const [tokens] = await pool.execute(
      'SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?',
      [tokenHash]
    );

    if (tokens.length === 0 || tokens[0].used_at !== null || new Date(tokens[0].expires_at) < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired password reset token'
      });
    }

    const tokenRecord = tokens[0];
    const newPasswordHash = await hashPassword(newPassword);

    // Update password, mark token used, and revoke all active sessions
    await pool.execute('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [newPasswordHash, tokenRecord.user_id]);
    await pool.execute('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [tokenRecord.id]);
    await pool.execute('UPDATE user_sessions SET revoked_at = NOW(), updated_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [tokenRecord.user_id]);

    return res.status(200).json({
      success: true,
      message: 'Password has been reset successfully. Please log in with your new password.'
    });
  } catch (error) {
    console.error('[ResetPassword Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to reset password'
    });
  }
};

/**
 * Change password for authenticated user
 * POST /api/auth/change-password
 */
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required'
      });
    }

    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.valid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    // Get current hash
    const [users] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await comparePassword(currentPassword, users[0].password_hash);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect current password' });
    }

    const newHash = await hashPassword(newPassword);
    await pool.execute('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [newHash, req.user.id]);

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully'
    });
  } catch (error) {
    console.error('[ChangePassword Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to change password'
    });
  }
};
