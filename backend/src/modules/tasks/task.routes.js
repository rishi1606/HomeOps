import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { requireHouseholdMember } from '../../middleware/householdAuth.js';

import {
  createTask,
  listTasks,
  getTaskDetails,
  updateTask,
  deleteTask
} from './task.controller.js';

import {
  assignMember,
  removeAssignment
} from './assignment.controller.js';

import {
  addComment,
  listComments,
  deleteComment
} from './comment.controller.js';

import {
  createReminder,
  listReminders,
  getReminderDetails,
  updateReminder,
  deleteReminder
} from './reminder.controller.js';

import { getTaskSummary } from './summary.controller.js';

const router = Router();

// Authentication required for all task endpoints
router.use(authenticate);

// ============================================================================
// 1. DASHBOARD SUMMARY
// ============================================================================
router.get('/:householdId/tasks/summary', requireHouseholdMember, getTaskSummary);

// ============================================================================
// 2. HOUSEHOLD TASKS CRUD
// ============================================================================
router.post('/:householdId/tasks', requireHouseholdMember, createTask);
router.get('/:householdId/tasks', requireHouseholdMember, listTasks);
router.get('/:householdId/tasks/:taskId', requireHouseholdMember, getTaskDetails);
router.patch('/:householdId/tasks/:taskId', requireHouseholdMember, updateTask);
router.delete('/:householdId/tasks/:taskId', requireHouseholdMember, deleteTask);

// ============================================================================
// 3. TASK ASSIGNMENTS
// ============================================================================
router.post('/:householdId/tasks/:taskId/assignments', requireHouseholdMember, assignMember);
router.delete('/:householdId/tasks/:taskId/assignments/:userId', requireHouseholdMember, removeAssignment);

// ============================================================================
// 4. TASK COMMENTS
// ============================================================================
router.post('/:householdId/tasks/:taskId/comments', requireHouseholdMember, addComment);
router.get('/:householdId/tasks/:taskId/comments', requireHouseholdMember, listComments);
router.delete('/:householdId/tasks/:taskId/comments/:commentId', requireHouseholdMember, deleteComment);

// ============================================================================
// 5. REMINDERS CRUD
// ============================================================================
router.post('/:householdId/reminders', requireHouseholdMember, createReminder);
router.get('/:householdId/reminders', requireHouseholdMember, listReminders);
router.get('/:householdId/reminders/:reminderId', requireHouseholdMember, getReminderDetails);
router.patch('/:householdId/reminders/:reminderId', requireHouseholdMember, updateReminder);
router.delete('/:householdId/reminders/:reminderId', requireHouseholdMember, deleteReminder);

export default router;
