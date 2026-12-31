import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_SALT_ROUNDS = 12;

/**
 * Securely hashes a plain-text password using bcrypt.
 */
export const hashPassword = async (password) => {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
};

/**
 * Compares a plain-text password with a bcrypt password hash.
 */
export const comparePassword = async (password, hash) => {
  return bcrypt.compare(password, hash);
};

/**
 * Generates a SHA-256 hash of a string (used for refresh tokens, reset tokens).
 */
export const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

/**
 * Generates cryptographically secure random bytes as a hex string.
 */
export const generateRandomToken = (bytes = 32) => {
  return crypto.randomBytes(bytes).toString('hex');
};

/**
 * Generates standard RFC 4122 v4 UUID.
 */
export const generateUuid = () => {
  return crypto.randomUUID();
};
