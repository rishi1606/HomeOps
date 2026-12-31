import express from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireHouseholdMember, requireHouseholdRole } from '../../middleware/householdAuth.js';
import {
  handleAIChat,
  listConversations,
  getConversationMessages,
  deleteConversation,
  markMessageRepairApproved,
  getAIMetrics,
  clearAIMemory
} from './ai.controller.js';

const router = express.Router();

/**
 * POST /api/households/:householdId/ai/chat
 * Secure AI Chat proxy route with MySQL history persistence.
 */
router.post(
  '/:householdId/ai/chat',
  authenticate,
  requireHouseholdMember,
  handleAIChat
);

/**
 * Conversation History Routes
 */
router.get(
  '/:householdId/ai/conversations',
  authenticate,
  requireHouseholdMember,
  listConversations
);

router.get(
  '/:householdId/ai/conversations/:conversationId',
  authenticate,
  requireHouseholdMember,
  getConversationMessages
);

router.delete(
  '/:householdId/ai/conversations/:conversationId',
  authenticate,
  requireHouseholdMember,
  deleteConversation
);

router.patch(
  '/:householdId/ai/messages/:messageId/approval',
  authenticate,
  requireHouseholdMember,
  markMessageRepairApproved
);

/**
 * GET /api/households/:householdId/ai/metrics
 * Live AI Monitoring, Latency, Guardrail & Audit Dashboard (Owner/Admin only).
 */
router.get(
  '/:householdId/ai/metrics',
  authenticate,
  requireHouseholdMember,
  requireHouseholdRole('owner', 'admin'),
  getAIMetrics
);

/**
 * DELETE /api/households/:householdId/ai/memory/:conversationId
 * Clears Redis multi-turn memory for the resident's conversation thread.
 */
router.delete(
  '/:householdId/ai/memory/:conversationId',
  authenticate,
  requireHouseholdMember,
  clearAIMemory
);

export default router;
