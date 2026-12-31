import { verifyAccessToken } from '../utils/jwt.js';
import { pool } from '../config/database.js';

/**
 * Middleware to authenticate user via Access Token
 * Checks Authorization header ('Bearer <token>') and HTTP-only cookie ('accessToken').
 */
export const authenticate = async (req, res, next) => {
  try {
    let token = null;

    // 1. Check Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } 
    // 2. Check HTTP-only cookie
    else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. No access token provided.'
      });
    }

    // Verify JWT
    const verification = verifyAccessToken(token);
    if (!verification.valid) {
      return res.status(401).json({
        success: false,
        message: verification.error === 'TokenExpiredError' 
          ? 'Access token expired. Please refresh token.' 
          : 'Invalid access token.',
        code: verification.error === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID'
      });
    }

    // Lookup user from MySQL
    const [users] = await pool.execute(
      'SELECT id, name, email, is_active FROM users WHERE id = ?',
      [verification.payload.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Authenticated user no longer exists.'
      });
    }

    const user = users[0];
    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'User account has been deactivated.'
      });
    }

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    console.error('[Auth Middleware Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal authentication error'
    });
  }
};
