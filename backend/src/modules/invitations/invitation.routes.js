import { Router } from 'express';
import { acceptInvitation, getInvitationDetails } from '../households/household.controller.js';
import { authenticate } from '../../middleware/auth.js';

const router = Router();

// Public: Preview invitation details by token
router.get('/details', getInvitationDetails);

// Protected: Accept invitation
router.post('/accept', authenticate, acceptInvitation);

export default router;
