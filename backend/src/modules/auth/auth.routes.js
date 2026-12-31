import { Router } from 'express';
import { 
  register, 
  login, 
  refresh, 
  logout, 
  logoutAll, 
  getMe, 
  forgotPassword, 
  resetPassword, 
  changePassword 
} from './auth.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/rateLimiter.js';

const router = Router();

// Public auth endpoints with rate limiting
router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.post('/forgot-password', authRateLimiter, forgotPassword);
router.post('/reset-password', authRateLimiter, resetPassword);

// Protected auth endpoints
router.get('/me', authenticate, getMe);
router.post('/logout-all', authenticate, logoutAll);
router.post('/change-password', authenticate, changePassword);

export default router;
