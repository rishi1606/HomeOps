import jwt from 'jsonwebtoken';
import { generateRandomToken } from './crypto.js';

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'dev_jwt_access_super_secret_key_homeops_2026_secured';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev_jwt_refresh_super_secret_key_homeops_2026_secured';
const ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

/**
 * Generates short-lived Access Token with unique JTI.
 */
export const generateAccessToken = (payload) => {
  const uniquePayload = {
    ...payload,
    jti: generateRandomToken(16)
  };
  return jwt.sign(uniquePayload, ACCESS_SECRET, { expiresIn: ACCESS_EXPIRES_IN });
};

/**
 * Generates long-lived Refresh Token with unique JTI to prevent hash collisions
 * even when generated within the same second.
 */
export const generateRefreshToken = (payload) => {
  const uniquePayload = {
    ...payload,
    jti: generateRandomToken(16)
  };
  return jwt.sign(uniquePayload, REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES_IN });
};

/**
 * Verifies an Access Token.
 */
export const verifyAccessToken = (token) => {
  try {
    return { valid: true, payload: jwt.verify(token, ACCESS_SECRET) };
  } catch (error) {
    return { valid: false, error: error.name, message: error.message };
  }
};

/**
 * Verifies a Refresh Token.
 */
export const verifyRefreshToken = (token) => {
  try {
    return { valid: true, payload: jwt.verify(token, REFRESH_SECRET) };
  } catch (error) {
    return { valid: false, error: error.name, message: error.message };
  }
};

/**
 * Common secure cookie configuration
 */
export const getCookieOptions = (type = 'access') => {
  const isSecure = process.env.COOKIE_SECURE === 'true';
  const sameSite = process.env.COOKIE_SAME_SITE || 'lax';

  if (type === 'clear') {
    return {
      httpOnly: true,
      secure: isSecure,
      sameSite,
      path: '/'
    };
  }

  // 15 minutes for access token, 7 days for refresh token
  const maxAge = type === 'access' ? 15 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;

  return {
    httpOnly: true,
    secure: isSecure,
    sameSite,
    maxAge,
    path: '/'
  };
};
