import crypto from 'crypto';
import { pool, testConnection } from '../../config/database.js';

const getAIConfig = () => ({
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://localhost:8000',
  aiServiceSecret: process.env.AI_SERVICE_SECRET || 'homeops_ai_secret_super_secure_key_2026_service'
});

const buildConversationTitle = (text) => {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Conversation';
  return cleaned.length > 60 ? `${cleaned.slice(0, 57)}...` : cleaned;
};

const safeParseJson = (raw) => {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

/**
 * Controller to securely proxy AI chat requests from Node.js to Python AI service
 * and permanently persist conversation turns & card metadata in MySQL.
 */
export const handleAIChat = async (req, res) => {
  try {
    const { message, conversation_id: incomingConvId } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A valid, non-empty message is required.'
      });
    }

    if (message.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Message exceeds maximum allowed length of 2000 characters.'
      });
    }

    const householdId = Number(req.household.id);
    const userId = String(req.user.id);
    const trimmedMessage = message.trim();

    // Validate or assign conversation ID scoped to (household_id, user_id)
    let conversationId =
      typeof incomingConvId === 'string' && incomingConvId.trim()
        ? incomingConvId.trim().slice(0, 80)
        : `conv_${crypto.randomUUID()}`;

    const [existingConv] = await pool.execute(
      'SELECT id, title FROM ai_conversations WHERE id = ? AND household_id = ? AND user_id = ?',
      [conversationId, householdId, userId]
    );
    const isNewConversation = existingConv.length === 0;

    // Map household role: Python gateway expects 'admin' or 'member'
    const rawRole = (req.membership?.role || 'member').toLowerCase();
    const role = (rawRole === 'owner' || rawRole === 'admin') ? 'admin' : 'member';

    const { aiServiceUrl, aiServiceSecret } = getAIConfig();
    const requestId = `req_${crypto.randomUUID()}`;

    const payload = {
      request_id: requestId,
      user_id: userId,
      household_id: String(householdId),
      role: role,
      conversation_id: conversationId,
      message: trimmedMessage
    };

    const targetUrl = `${aiServiceUrl}/api/v1/ai/chat`;

    const aiResponse = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Key': aiServiceSecret
      },
      body: JSON.stringify(payload)
    });

    const responseData = await aiResponse.json();

    if (!aiResponse.ok) {
      console.warn(`[AI Service Gateway Rejection ${aiResponse.status}]:`, responseData);
      return res.status(aiResponse.status).json({
        success: false,
        message: responseData.detail?.message || responseData.detail?.error || 'AI request rejected by security gateway.',
        details: responseData.detail || null
      });
    }

    // Persist conversation + both messages into MySQL
    const convTitle = isNewConversation
      ? buildConversationTitle(trimmedMessage)
      : existingConv[0].title;
    const replyText = responseData.message || 'I processed your inquiry.';
    const previewText = buildConversationTitle(replyText);

    const assistantMeta = {
      requestId: responseData.request_id,
      guardrailDecision: responseData.guardrail_decision || 'PASSED',
      specialist: responseData.specialist || null,
      appliance: responseData.appliance || null,
      warrantyDetails: responseData.warranty_details || null,
      documents: responseData.documents || null,
      operationsSummary: responseData.operations_summary || null,
      diagnosisSummary: responseData.diagnosis_summary || null,
      requiresApproval: Boolean(responseData.requires_approval),
      proposedAction: responseData.proposed_action || null,
      latencyMs: responseData.latency_ms || null,
      memoryTurnsUsed: responseData.memory_turns_used || 0
    };

    let userMessageId = null;
    let assistantMessageId = null;

    try {
      if (isNewConversation) {
        await pool.execute(
          `INSERT INTO ai_conversations (id, household_id, user_id, title, last_message_preview, message_count)
           VALUES (?, ?, ?, ?, ?, 2)`,
          [conversationId, householdId, userId, convTitle, previewText]
        );
      } else {
        await pool.execute(
          `UPDATE ai_conversations
           SET last_message_preview = ?, message_count = message_count + 2, updated_at = NOW()
           WHERE id = ? AND household_id = ? AND user_id = ?`,
          [previewText, conversationId, householdId, userId]
        );
      }

      const [userInsert] = await pool.execute(
        `INSERT INTO ai_messages (conversation_id, role, content, metadata_json)
         VALUES (?, 'user', ?, NULL)`,
        [conversationId, trimmedMessage]
      );
      userMessageId = userInsert.insertId;

      const [aiInsert] = await pool.execute(
        `INSERT INTO ai_messages (conversation_id, role, content, metadata_json)
         VALUES (?, 'assistant', ?, ?)`,
        [conversationId, replyText, JSON.stringify(assistantMeta)]
      );
      assistantMessageId = aiInsert.insertId;
    } catch (dbErr) {
      console.error('[AI Chat Persistence Warning]:', dbErr.message);
    }

    return res.status(200).json({
      success: true,
      data: {
        ...responseData,
        conversation_id: conversationId,
        conversation_title: convTitle,
        user_message_id: userMessageId,
        assistant_message_id: assistantMessageId
      }
    });
  } catch (error) {
    console.error('[AI Chat Controller Error]:', error);

    if (error.cause?.code === 'ECONNREFUSED' || error.code === 'ECONNREFUSED') {
      return res.status(503).json({
        success: false,
        message: 'Python AI service is currently offline or unreachable on port 8000. Please ensure the AI service is running.'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Failed to process AI chat request due to an internal server error.'
    });
  }
};

/**
 * GET /api/households/:householdId/ai/conversations
 * Lists previous conversations for the authenticated resident in this household.
 */
export const listConversations = async (req, res) => {
  try {
    const householdId = Number(req.household.id);
    const userId = String(req.user.id);

    const [rows] = await pool.execute(
      `SELECT id, title, last_message_preview, message_count, created_at, updated_at
       FROM ai_conversations
       WHERE household_id = ? AND user_id = ?
       ORDER BY updated_at DESC
       LIMIT 50`,
      [householdId, userId]
    );

    return res.status(200).json({
      success: true,
      data: rows
    });
  } catch (error) {
    console.error('[List AI Conversations Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load previous conversations.'
    });
  }
};

/**
 * GET /api/households/:householdId/ai/conversations/:conversationId
 * Loads full message history + UI card metadata for a previous conversation.
 */
export const getConversationMessages = async (req, res) => {
  try {
    const householdId = Number(req.household.id);
    const userId = String(req.user.id);
    const conversationId = String(req.params.conversationId || '').trim();

    const [convRows] = await pool.execute(
      `SELECT id, title, created_at, updated_at
       FROM ai_conversations
       WHERE id = ? AND household_id = ? AND user_id = ?`,
      [conversationId, householdId, userId]
    );

    if (convRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found.'
      });
    }

    const [msgRows] = await pool.execute(
      `SELECT id, role, content, metadata_json, created_at
       FROM ai_messages
       WHERE conversation_id = ?
       ORDER BY id ASC`,
      [conversationId]
    );

    const messages = msgRows.map((row) => {
      const meta = safeParseJson(row.metadata_json);
      return {
        id: `db_${row.id}`,
        dbMessageId: Number(row.id),
        role: row.role,
        content: row.content,
        timestamp: new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        guardrailDecision: meta.guardrailDecision || null,
        specialist: meta.specialist || null,
        appliance: meta.appliance || null,
        warrantyDetails: meta.warrantyDetails || null,
        documents: meta.documents || null,
        operationsSummary: meta.operationsSummary || null,
        diagnosisSummary: meta.diagnosisSummary || null,
        requiresApproval: Boolean(meta.requiresApproval),
        proposedAction: meta.proposedAction || null,
        latencyMs: meta.latencyMs || null,
        memoryTurnsUsed: meta.memoryTurnsUsed || 0,
        requestId: meta.requestId || null,
        approvedRepair: meta.approvedRepair || null
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        conversation: convRows[0],
        messages
      }
    });
  } catch (error) {
    console.error('[Get AI Conversation Messages Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load conversation messages.'
    });
  }
};

/**
 * DELETE /api/households/:householdId/ai/conversations/:conversationId
 * Deletes a conversation from MySQL and clears its Redis memory.
 */
export const deleteConversation = async (req, res) => {
  try {
    const householdId = Number(req.household.id);
    const userId = String(req.user.id);
    const conversationId = String(req.params.conversationId || '').trim();

    const [delRes] = await pool.execute(
      'DELETE FROM ai_conversations WHERE id = ? AND household_id = ? AND user_id = ?',
      [conversationId, householdId, userId]
    );

    // Best-effort clear Redis memory in Python AI service
    const { aiServiceUrl, aiServiceSecret } = getAIConfig();
    fetch(
      `${aiServiceUrl}/api/v1/ai/conversations/${encodeURIComponent(String(householdId))}/${encodeURIComponent(userId)}/${encodeURIComponent(conversationId)}`,
      {
        method: 'DELETE',
        headers: { 'X-Service-Key': aiServiceSecret }
      }
    ).catch(() => {});

    return res.status(200).json({
      success: true,
      deleted: delRes.affectedRows > 0
    });
  } catch (error) {
    console.error('[Delete AI Conversation Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete conversation.'
    });
  }
};

/**
 * PATCH /api/households/:householdId/ai/messages/:messageId/approval
 * Persists repair ticket approval state onto the saved AI message metadata.
 */
export const markMessageRepairApproved = async (req, res) => {
  try {
    const householdId = Number(req.household.id);
    const userId = String(req.user.id);
    const messageId = Number(req.params.messageId);
    const { repairId, status, priority } = req.body;

    if (!messageId || !repairId) {
      return res.status(400).json({
        success: false,
        message: 'Valid messageId and repairId are required.'
      });
    }

    const [rows] = await pool.execute(
      `SELECT m.id, m.metadata_json
       FROM ai_messages m
       INNER JOIN ai_conversations c ON m.conversation_id = c.id
       WHERE m.id = ? AND c.household_id = ? AND c.user_id = ?`,
      [messageId, householdId, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }

    const meta = safeParseJson(rows[0].metadata_json);
    meta.approvedRepair = { repairId, status: status || 'open', priority: priority || 'medium' };

    await pool.execute('UPDATE ai_messages SET metadata_json = ? WHERE id = ?', [
      JSON.stringify(meta),
      messageId
    ]);

    return res.status(200).json({ success: true, data: meta.approvedRepair });
  } catch (error) {
    console.error('[Mark Message Approved Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to save repair approval metadata.' });
  }
};

/**
 * GET /api/households/:householdId/ai/metrics
 * Admin/Owner-only proxy for live AI observability metrics, dependency health & audit stream.
 */
export const getAIMetrics = async (req, res) => {
  try {
    const { aiServiceUrl, aiServiceSecret } = getAIConfig();
    const householdId = String(req.household.id);
    const targetUrl = `${aiServiceUrl}/api/v1/ai/monitoring/metrics?household_id=${encodeURIComponent(householdId)}`;

    const [aiRes, dbStatus] = await Promise.all([
      fetch(targetUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'X-Service-Key': aiServiceSecret
        }
      }),
      testConnection()
    ]);

    const metricsData = await aiRes.json();

    if (!aiRes.ok) {
      return res.status(aiRes.status).json({
        success: false,
        message: metricsData.detail?.message || 'Failed to retrieve AI monitoring metrics.'
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...metricsData,
        node_gateway: {
          connected: true,
          uptime_seconds: Math.round(process.uptime()),
          mysql_connected: Boolean(dbStatus.success),
          mysql_database: dbStatus.database
        }
      }
    });
  } catch (error) {
    console.error('[AI Metrics Error]:', error);
    if (error.cause?.code === 'ECONNREFUSED' || error.code === 'ECONNREFUSED') {
      return res.status(503).json({
        success: false,
        message: 'Python AI monitoring service is offline on port 8000.'
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch AI monitoring metrics.'
    });
  }
};

/**
 * DELETE /api/households/:householdId/ai/memory/:conversationId
 * Clears Redis multi-turn memory for the authenticated resident's conversation thread.
 */
export const clearAIMemory = async (req, res) => {
  try {
    const { aiServiceUrl, aiServiceSecret } = getAIConfig();
    const householdId = String(req.household.id);
    const userId = String(req.user.id);
    const conversationId = encodeURIComponent(req.params.conversationId);

    const targetUrl = `${aiServiceUrl}/api/v1/ai/conversations/${encodeURIComponent(householdId)}/${encodeURIComponent(userId)}/${conversationId}`;
    const aiRes = await fetch(targetUrl, {
      method: 'DELETE',
      headers: {
        'X-Service-Key': aiServiceSecret
      }
    });

    const data = await aiRes.json();
    return res.status(aiRes.ok ? 200 : aiRes.status).json({
      success: aiRes.ok,
      data
    });
  } catch (error) {
    console.error('[AI Clear Memory Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to clear AI conversation memory.'
    });
  }
};
