import { Router } from 'express';
import { 
  createHousehold, 
  getUserHouseholds, 
  getHouseholdById, 
  updateHousehold,
  deleteHousehold,
  getHouseholdMembers, 
  updateMemberRole,
  removeMember,
  createInvitation, 
  getHouseholdInvitations,
  revokeInvitation
} from './household.controller.js';
import { getHouseholdDashboardOverview } from './dashboard.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requireHouseholdMember, requireHouseholdRole } from '../../middleware/householdAuth.js';

const router = Router();

// All household routes require an authenticated user
router.use(authenticate);

// Dashboard Overview (Aggregated real metrics across all modules)
router.get('/:householdId/dashboard-overview', requireHouseholdMember, getHouseholdDashboardOverview);

// 1. Household CRUD
router.post('/', createHousehold);
router.get('/', getUserHouseholds);
router.get('/:householdId', requireHouseholdMember, getHouseholdById);
router.patch('/:householdId', requireHouseholdMember, requireHouseholdRole('owner', 'admin'), updateHousehold);
router.delete('/:householdId', requireHouseholdMember, requireHouseholdRole('owner'), deleteHousehold);

// 2. Member Management
router.get('/:householdId/members', requireHouseholdMember, getHouseholdMembers);
router.patch('/:householdId/members/:memberId', requireHouseholdMember, requireHouseholdRole('owner'), updateMemberRole);
router.delete('/:householdId/members/:memberId', requireHouseholdMember, removeMember);

// 3. Household Invitations (manage within household)
router.post('/:householdId/invitations', requireHouseholdMember, requireHouseholdRole('owner', 'admin'), createInvitation);
router.get('/:householdId/invitations', requireHouseholdMember, requireHouseholdRole('owner', 'admin'), getHouseholdInvitations);
router.delete('/:householdId/invitations/:invitationId', requireHouseholdMember, requireHouseholdRole('owner', 'admin'), revokeInvitation);

export default router;
