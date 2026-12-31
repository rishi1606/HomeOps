import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Sparkles,
  Send,
  Bot,
  User,
  AlertCircle,
  CheckCircle2,
  Wrench,
  FileText,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Trash2,
  MapPin,
  Check,
  Activity,
  RefreshCw,
  Database,
  Cpu,
  History,
  Loader2,
  X,
  MessageSquare,
  Plus,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { aiApi, maintenanceApi } from '../services/api.js';

function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function renderInlineFormatting(text) {
  if (!text) return null;
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-gray-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessageContent({ content, isUser }) {
  if (!content) return null;
  if (isUser) {
    return <div className="whitespace-pre-wrap leading-relaxed">{content}</div>;
  }

  const lines = String(content).split(/\r?\n/);
  const blocks = [];
  let currentList = null;

  const flushList = () => {
    if (currentList) {
      blocks.push(currentList);
      currentList = null;
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      blocks.push({ type: 'heading', text: headingMatch[1], key: `h_${idx}` });
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (!currentList || currentList.ordered) {
        flushList();
        currentList = { type: 'list', ordered: false, items: [], key: `ul_${idx}` };
      }
      currentList.items.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (!currentList || !currentList.ordered) {
        flushList();
        currentList = { type: 'list', ordered: true, items: [], key: `ol_${idx}` };
      }
      currentList.items.push(orderedMatch[1]);
      return;
    }

    flushList();
    blocks.push({ type: 'paragraph', text: line, key: `p_${idx}` });
  });
  flushList();

  return (
    <div className="space-y-2 leading-relaxed">
      {blocks.map((block) => {
        if (block.type === 'heading') {
          return (
            <h4 key={block.key} className="text-sm font-bold text-gray-900 pt-1">
              {renderInlineFormatting(block.text)}
            </h4>
          );
        }
        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={block.key}
              className={`space-y-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} text-gray-700`}
            >
              {block.items.map((item, i) => (
                <li key={i} className="leading-relaxed">
                  {renderInlineFormatting(item)}
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={block.key} className="text-gray-800">
            {renderInlineFormatting(block.text)}
          </p>
        );
      })}
    </div>
  );
}

export default function AIChatView({ currentHousehold, user, userRole, isAdminOrOwner }) {
  const createWelcomeMessage = useCallback(
    (customText = null) => ({
      id: `welcome_${Date.now()}`,
      role: 'assistant',
      content:
        customText ||
        `Hello ${user?.name ? user.name.split(' ')[0] : 'there'}! I am your HomeOps AI Assistant for ${currentHousehold?.name || 'Nayana Niwas 304'}. Ask me about appliance specifications, warranties, or describe an issue (like a beeping alert or water leak) for instant technical diagnosis.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      guardrailDecision: 'PASSED'
    }),
    [currentHousehold?.name, user?.name]
  );

  const makeNewConversationId = useCallback(() => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return `conv_${crypto.randomUUID()}`;
    }
    return `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }, []);

  const storageKey = useMemo(
    () => `homeops_ai_active_conv_${currentHousehold?.id || '0'}_${user?.id || '0'}`,
    [currentHousehold?.id, user?.id]
  );

  const [conversationId, setConversationId] = useState(() => makeNewConversationId());
  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [showHistory, setShowHistory] = useState(true);

  const [messages, setMessages] = useState(() => [createWelcomeMessage()]);

  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Action Approval -> Real MySQL Repair Ticket state
  const [approvedActions, setApprovedActions] = useState({});
  const [approvingMsgId, setApprovingMsgId] = useState(null);

  // Monitoring Panel state (Owner / Admin)
  const [showMonitoring, setShowMonitoring] = useState(false);
  const [metrics, setMetrics] = useState(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [metricsError, setMetricsError] = useState(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const selectConversation = useCallback(
    async (convId) => {
      if (!currentHousehold?.id || !convId) return;
      setLoadingThread(true);
      setError(null);
      setShowMonitoring(false);
      try {
        const res = await aiApi.getConversation(currentHousehold.id, convId);
        if (res?.success && res?.data) {
          setConversationId(convId);
          localStorage.setItem(storageKey, convId);
          const loadedMsgs = res.data.messages || [];
          setMessages(loadedMsgs.length > 0 ? loadedMsgs : [createWelcomeMessage()]);
          setApprovedActions({});
        }
      } catch (err) {
        console.warn('[Load Conversation Warning]:', err.message);
      } finally {
        setLoadingThread(false);
      }
    },
    [currentHousehold?.id, createWelcomeMessage, storageKey]
  );

  const startNewChat = useCallback(() => {
    const freshId = makeNewConversationId();
    setConversationId(freshId);
    localStorage.setItem(storageKey, freshId);
    setMessages([createWelcomeMessage()]);
    setApprovedActions({});
    setError(null);
    setShowMonitoring(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, [createWelcomeMessage, makeNewConversationId, storageKey]);

  const refreshConversationsList = useCallback(async () => {
    if (!currentHousehold?.id) return [];
    try {
      const res = await aiApi.listConversations(currentHousehold.id);
      if (res?.success && Array.isArray(res.data)) {
        setConversations(res.data);
        return res.data;
      }
    } catch (err) {
      console.warn('[List Conversations Warning]:', err.message);
    }
    return [];
  }, [currentHousehold?.id]);

  // Load saved conversations & restore active thread when household changes
  useEffect(() => {
    let cancelled = false;
    const initHistory = async () => {
      if (!currentHousehold?.id) return;
      setLoadingConversations(true);
      setApprovedActions({});
      setShowMonitoring(false);
      setMetrics(null);

      const list = await refreshConversationsList();
      if (cancelled) return;
      setLoadingConversations(false);

      const savedId = localStorage.getItem(storageKey);
      const targetId =
        savedId && list.some((c) => c.id === savedId)
          ? savedId
          : list[0]?.id || null;

      if (targetId) {
        await selectConversation(targetId);
      } else {
        const freshId = makeNewConversationId();
        setConversationId(freshId);
        setMessages([createWelcomeMessage()]);
      }
    };
    initHistory();
    return () => {
      cancelled = true;
    };
  }, [currentHousehold?.id, storageKey, refreshConversationsList, selectConversation, makeNewConversationId, createWelcomeMessage]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!showMonitoring) {
      scrollToBottom();
    }
  }, [messages, loading, approvedActions, showMonitoring]);

  const fetchMetrics = useCallback(async () => {
    if (!currentHousehold?.id || !isAdminOrOwner) return;
    setLoadingMetrics(true);
    setMetricsError(null);
    try {
      const res = await aiApi.getMetrics(currentHousehold.id);
      if (res?.success && res?.data) {
        setMetrics(res.data);
      } else {
        throw new Error(res?.message || 'Unable to fetch AI monitoring telemetry.');
      }
    } catch (err) {
      setMetricsError(err.message || 'Monitoring telemetry unavailable.');
    } finally {
      setLoadingMetrics(false);
    }
  }, [currentHousehold?.id, isAdminOrOwner]);

  useEffect(() => {
    if (showMonitoring) {
      fetchMetrics();
    }
  }, [showMonitoring, fetchMetrics]);

  const handleSend = async (textToSend) => {
    const text = (textToSend || inputMessage).trim();
    if (!text || loading || !currentHousehold?.id) return;

    setError(null);
    setInputMessage('');

    const userMsg = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const response = await aiApi.chat(currentHousehold.id, text, conversationId);

      if (response && response.success && response.data) {
        const aiData = response.data;
        const activeConvId = aiData.conversation_id || conversationId;
        if (aiData.conversation_id) {
          setConversationId(aiData.conversation_id);
          localStorage.setItem(storageKey, aiData.conversation_id);
        }
        const aiMsg = {
          id: aiData.assistant_message_id ? `db_${aiData.assistant_message_id}` : `ai_${Date.now()}`,
          dbMessageId: aiData.assistant_message_id || null,
          role: 'assistant',
          content: aiData.message || 'I processed your inquiry.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          guardrailDecision: aiData.guardrail_decision,
          specialist: aiData.specialist || null,
          appliance: aiData.appliance || null,
          warrantyDetails: aiData.warranty_details || null,
          documents: aiData.documents || null,
          operationsSummary: aiData.operations_summary || null,
          diagnosisSummary: aiData.diagnosis_summary || null,
          requiresApproval: aiData.requires_approval || false,
          proposedAction: aiData.proposed_action || null,
          latencyMs: aiData.latency_ms || null,
          memoryTurnsUsed: aiData.memory_turns_used || 0,
          requestId: aiData.request_id
        };
        setMessages((prev) => [...prev, aiMsg]);
        refreshConversationsList();
        if (activeConvId) {
          localStorage.setItem(storageKey, activeConvId);
        }
      } else {
        throw new Error(response?.message || 'Failed to receive AI response.');
      }
    } catch (err) {
      console.error('[AI Chat Error]:', err);
      setError(err.message || 'Unable to connect to HomeOps AI service.');

      const errorMsg = {
        id: `err_${Date.now()}`,
        role: 'system_error',
        content: err.message || 'AI service encountered an issue. Please ensure the Python service is running on port 8000.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const mapSeverityToPriority = (severity) => {
    switch ((severity || '').toUpperCase()) {
      case 'EMERGENCY':
        return 'urgent';
      case 'HIGH':
        return 'high';
      case 'LOW':
        return 'low';
      default:
        return 'medium';
    }
  };

  const handleApproveAction = async (msg) => {
    if (!currentHousehold?.id || approvingMsgId) return;
    setApprovingMsgId(msg.id);
    setError(null);

    try {
      const applianceTitle = msg.appliance?.name || 'Household Appliance';
      const recommendedService =
        msg.proposedAction?.recommended_service ||
        msg.diagnosisSummary ||
        'Technician inspection & service';
      const probableCause = msg.proposedAction?.probable_cause || '';

      const payload = {
        title: `${applianceTitle}: ${recommendedService}`.slice(0, 150),
        description: `[AI Diagnostic Triage | Request ${msg.requestId || 'AI'}]\n${msg.diagnosisSummary || ''}${
          probableCause ? `\nProbable Cause: ${probableCause}` : ''
        }`.trim(),
        issue_type: 'appliance',
        priority: mapSeverityToPriority(msg.proposedAction?.severity),
        appliance_id: msg.appliance?.id || undefined
      };

      const res = await maintenanceApi.createRepair(currentHousehold.id, payload);
      if (res?.success && res?.data) {
        const approvalData = {
          repairId: res.data.id,
          status: res.data.status || 'open',
          priority: res.data.priority
        };
        setApprovedActions((prev) => ({
          ...prev,
          [msg.id]: approvalData
        }));
        if (msg.dbMessageId) {
          aiApi.markRepairApproved(currentHousehold.id, msg.dbMessageId, approvalData).catch(() => {});
        }
      } else {
        throw new Error(res?.message || 'Could not log repair request.');
      }
    } catch (err) {
      console.error('[Approve Service Error]:', err);
      setError(err.message || 'Failed to create repair request in Maintenance.');
    } finally {
      setApprovingMsgId(null);
    }
  };

  const handleDeleteConversation = async (e, convId) => {
    e.stopPropagation();
    if (!currentHousehold?.id || !convId) return;
    try {
      await aiApi.deleteConversation(currentHousehold.id, convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (convId === conversationId) {
        startNewChat();
      }
    } catch (err) {
      setError(err.message || 'Failed to delete conversation.');
    }
  };

  const handleClearHistory = async () => {
    if (currentHousehold?.id && conversationId) {
      try {
        await aiApi.clearMemory(currentHousehold.id, conversationId);
      } catch (err) {
        console.warn('[Clear Memory Warning]:', err.message);
      }
    }
    startNewChat();
  };

  const promptSuggestions = [
    {
      title: 'Water Purifier Diagnosis',
      text: 'Our Kent Grand Plus water purifier has slow water flow and the UV indicator keeps beeping. What is the issue?',
      icon: <Wrench className="w-4 h-4 text-amber-500" />
    },
    {
      title: 'Refrigerator Specs',
      text: 'What is the exact model and serial number of our Samsung Refrigerator?',
      icon: <ShieldCheck className="w-4 h-4 text-blue-500" />
    },
    {
      title: 'Bills, Repairs & Tasks',
      text: 'What unpaid or overdue bills, active subscriptions, open repairs, and pending tasks do we have?',
      icon: <Clock className="w-4 h-4 text-emerald-500" />
    },
    {
      title: 'Warranty & PDF Check',
      text: 'What is our Adani Electricity consumer number, units consumed, and due date for December?',
      icon: <FileText className="w-4 h-4 text-purple-500" />
    }
  ];

  const totalSpecialists = metrics
    ? Object.values(metrics.specialists || {}).reduce((acc, v) => acc + v, 0)
    : 0;

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)] bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white/80 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-base font-semibold text-gray-900">HomeOps AI Assistant</h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1 animate-pulse"></span>
                Supervisor Online
              </span>
            </div>
            <p className="text-xs text-gray-500">
              Active Household:{' '}
              <span className="font-medium text-gray-700">{currentHousehold?.name || 'Nayana Niwas 304'}</span>
              {userRole && (
                <span className="ml-2 text-[11px] text-gray-400">• Role: {userRole}</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowHistory((prev) => !prev)}
            title="Toggle Previous Conversations"
            className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors cursor-pointer"
          >
            {showHistory ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Chats</span>
          </button>
          <button
            onClick={startNewChat}
            title="Start New Conversation"
            className="flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
          {isAdminOrOwner && (
            <button
              onClick={() => setShowMonitoring((prev) => !prev)}
              title="View AI Monitoring & Telemetry"
              className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                showMonitoring
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>AI Monitoring</span>
            </button>
          )}
          <button
            onClick={handleClearHistory}
            title="Clear Active Thread Memory"
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Main Split Body: Previous Conversations Sidebar + Chat/Monitoring Area */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {showHistory && (
          <aside className="w-60 sm:w-64 shrink-0 border-r border-gray-100 bg-slate-50/70 flex flex-col">
            <div className="p-3 border-b border-gray-100 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Previous Chats ({conversations.length})
              </span>
              <button
                onClick={startNewChat}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {loadingConversations ? (
                <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading...</span>
                </div>
              ) : conversations.length === 0 ? (
                <div className="px-2 py-6 text-center text-xs text-slate-400">
                  No previous conversations yet. Send a message to start saving chats!
                </div>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv.id === conversationId;
                  return (
                    <div
                      key={conv.id}
                      onClick={() => selectConversation(conv.id)}
                      className={`group flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-white border border-blue-200 shadow-2xs text-slate-900'
                          : 'hover:bg-white/80 text-slate-700 border border-transparent'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <MessageSquare
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-blue-600' : 'text-slate-400'
                            }`}
                          />
                          <p className="text-xs font-semibold truncate">{conv.title}</p>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5 truncate pl-5">
                          {conv.message_count || 0} msgs • {formatShortDate(conv.updated_at)}
                        </p>
                      </div>
                      <button
                        onClick={(e) => handleDeleteConversation(e, conv.id)}
                        title="Delete Conversation"
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 rounded transition-opacity shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

      {/* Monitoring & Observability Drawer (Owner/Admin Only) */}
      {showMonitoring && isAdminOrOwner ? (
        <div className="flex-1 overflow-y-auto px-6 py-5 bg-slate-50/70 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-600" />
                Live AI Observability, Telemetry & Audit Stream
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time gateway metrics, specialist routing distribution, dependency health, and sanitized request audit logs.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={fetchMetrics}
                disabled={loadingMetrics}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMetrics ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                onClick={() => setShowMonitoring(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 cursor-pointer"
                title="Back to Chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {metricsError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{metricsError}</span>
            </div>
          )}

          {loadingMetrics && !metrics ? (
            <div className="py-12 flex items-center justify-center text-xs text-slate-500 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Loading telemetry from Python AI Service & Redis...</span>
            </div>
          ) : metrics ? (
            <>
              {/* Dependency Health Row */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Redis Memory</span>
                    <Database className="w-3.5 h-3.5 text-rose-500" />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    {metrics.dependencies?.redis?.connected ? (
                      <span className="text-emerald-600">
                        Online ({metrics.dependencies.redis.latency_ms}ms)
                      </span>
                    ) : (
                      <span className="text-rose-600">Disconnected</span>
                    )}
                  </p>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Qdrant Vector DB</span>
                    <Database className="w-3.5 h-3.5 text-purple-500" />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    {metrics.dependencies?.qdrant?.connected ? (
                      <span className="text-emerald-600">
                        Online ({metrics.dependencies.qdrant.indexed_chunks ?? 0} chunks)
                      </span>
                    ) : (
                      <span className="text-rose-600">Offline</span>
                    )}
                  </p>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>MySQL & Node</span>
                    <Database className="w-3.5 h-3.5 text-blue-500" />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    {metrics.node_gateway?.mysql_connected ? (
                      <span className="text-emerald-600">Connected</span>
                    ) : (
                      <span className="text-rose-600">Degraded</span>
                    )}
                  </p>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>LLM Provider</span>
                    <Cpu className="w-3.5 h-3.5 text-indigo-500" />
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-slate-900 truncate">
                    {metrics.dependencies?.llm?.provider?.toUpperCase()} • {metrics.dependencies?.llm?.model}
                  </p>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>LangSmith Tracing</span>
                    <Activity className="w-3.5 h-3.5 text-amber-500" />
                  </div>
                  <p className="mt-1.5 text-sm font-bold">
                    {metrics.dependencies?.langsmith?.enabled ? (
                      <span className="text-emerald-600">Active</span>
                    ) : (
                      <span className="text-slate-500">Local Audit Only</span>
                    )}
                  </p>
                </div>
              </div>

              {/* KPI Summary Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Total Requests</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{metrics.summary?.total_requests ?? 0}</p>
                  <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                    {metrics.summary?.success_rate_pct ?? 100}% success rate
                  </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Avg / P95 Latency</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{metrics.summary?.avg_latency_ms ?? 0}ms</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    P95: {metrics.summary?.p95_latency_ms ?? 0}ms
                  </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Guardrail Blocks</p>
                  <p className="mt-1 text-2xl font-bold text-amber-600">
                    {metrics.summary?.guardrail_blocked_count ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Rate limited: {metrics.summary?.rate_limited_count ?? 0}
                  </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">Service Uptime</p>
                  <p className="mt-1 text-2xl font-bold text-indigo-600">
                    {Math.round(metrics.uptime_seconds ?? 0)}s
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Source: {metrics.telemetry_source}
                  </p>
                </div>
              </div>

              {/* Specialist Routing Distribution */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Specialist Routing Breakdown
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: 'appliance_specialist', label: 'Appliance Specialist', color: 'bg-blue-500' },
                    { key: 'repair_diagnosis', label: 'Diagnostic & Repair', color: 'bg-amber-500' },
                    { key: 'document_warranty', label: 'Document & Warranty', color: 'bg-indigo-500' },
                    { key: 'operations_finance', label: 'Operations & Finance', color: 'bg-teal-500' },
                    { key: 'general_chat', label: 'General Chat', color: 'bg-emerald-500' }
                  ].map((item) => {
                    const count = metrics.specialists?.[item.key] || 0;
                    const pct = totalSpecialists > 0 ? Math.round((count / totalSpecialists) * 100) : 0;
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-700">{item.label}</span>
                          <span className="text-slate-500 font-semibold">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sanitized Audit Stream */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Recent Sanitized Audit Events (PII-Free)
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Showing latest {metrics.recent_events?.length || 0} events
                  </span>
                </div>
                {metrics.recent_events && metrics.recent_events.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] text-slate-500 uppercase">
                        <tr>
                          <th className="py-2 px-3">Time</th>
                          <th className="py-2 px-3">Outcome</th>
                          <th className="py-2 px-3">Specialist</th>
                          <th className="py-2 px-3">Appliance</th>
                          <th className="py-2 px-3">Role</th>
                          <th className="py-2 px-3 text-right">Latency</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {metrics.recent_events.map((ev, idx) => (
                          <tr key={ev.request_id || idx} className="hover:bg-slate-50/80">
                            <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  ev.outcome === 'SUCCESS'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : ev.outcome === 'REJECTED_GUARDRAIL'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {ev.outcome}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-700">{ev.specialist}</td>
                            <td className="py-2 px-3 text-slate-600 truncate max-w-[180px]">
                              {ev.appliance || '—'}
                            </td>
                            <td className="py-2 px-3 text-slate-500">{ev.user_role}</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-700">
                              {ev.latency_ms}ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="p-4 text-xs text-slate-500">
                    No AI audit events recorded yet for this household. Send a chat message to observe live telemetry!
                  </p>
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : (
        <>
          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6">
            {loadingThread && (
              <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading saved conversation...</span>
              </div>
            )}
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isError = msg.role === 'system_error';
              const approvalInfo = approvedActions[msg.id] || msg.approvedRepair;
              const isApproving = approvingMsgId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={`flex items-start space-x-3 ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}
                >
                  {/* Avatar */}
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-medium ${
                      isUser
                        ? 'bg-blue-600 text-white shadow-sm'
                        : isError
                        ? 'bg-rose-100 text-rose-600 border border-rose-200'
                        : 'bg-gradient-to-tr from-gray-900 to-gray-700 text-white shadow-sm'
                    }`}
                  >
                    {isUser ? (
                      <User className="w-4 h-4" />
                    ) : isError ? (
                      <AlertCircle className="w-4 h-4" />
                    ) : (
                      <Bot className="w-4 h-4" />
                    )}
                  </div>

                  {/* Message Content Bubble */}
                  <div className={`max-w-[85%] sm:max-w-[75%] ${isUser ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-blue-600 text-white rounded-2xl rounded-tr-sm shadow-sm'
                          : isError
                          ? 'bg-rose-50 text-rose-900 border border-rose-200 rounded-2xl rounded-tl-sm'
                          : 'bg-white text-gray-800 border border-gray-200/90 rounded-2xl rounded-tl-sm shadow-sm'
                      }`}
                    >
                      <FormattedMessageContent content={msg.content} isUser={isUser} />

                      {/* 1. Appliance Card */}
                      {!isUser && !isError && msg.appliance && (
                        <div className="mt-3.5 bg-slate-50/70 rounded-xl border border-slate-200 p-4 shadow-2xs">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-[11px] font-semibold text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded truncate max-w-[150px]">
                              {msg.appliance.category_name || 'Home Appliance'}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                msg.appliance.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  msg.appliance.status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              ></span>
                              {msg.appliance.status === 'active' ? 'Active' : 'Under Repair'}
                            </span>
                          </div>

                          <h4 className="text-sm font-bold text-slate-900">{msg.appliance.name}</h4>
                          <p className="text-xs text-slate-500 font-medium mt-0.5">
                            {msg.appliance.brand || 'Brand'}{' '}
                            {msg.appliance.model_number ? `• ${msg.appliance.model_number}` : ''}
                          </p>

                          <div className="mt-2.5 pt-2 border-t border-slate-200/60 space-y-1 text-xs text-slate-600">
                            {msg.appliance.location && (
                              <div className="flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{msg.appliance.location}</span>
                              </div>
                            )}
                            {msg.appliance.serial_number && (
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-400 font-medium">Serial No:</span>
                                <span className="font-mono font-medium text-slate-700">
                                  {msg.appliance.serial_number}
                                </span>
                              </div>
                            )}
                            {msg.appliance.purchase_date && (
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-400 font-medium">Purchased:</span>
                                <span className="font-medium text-slate-700">
                                  {formatShortDate(msg.appliance.purchase_date)}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between">
                            {msg.appliance.warranty_status === 'active' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                                Warranty Active
                              </span>
                            ) : msg.appliance.warranty_status === 'expiring_soon' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-300">
                                <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                                Expiring Soon
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                <Shield className="w-3.5 h-3.5 text-slate-400" />
                                Warranty {msg.appliance.warranty_status || 'None'}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* 2. Action & Approval Card (Creates Real MySQL Repair Ticket) */}
                      {!isUser && !isError && (msg.requiresApproval || msg.proposedAction) && (
                        <div className="mt-3.5 bg-gradient-to-br from-amber-50/90 to-orange-50/60 rounded-xl border border-amber-200 p-4 shadow-2xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs shrink-0">
                                <Wrench className="w-4 h-4" />
                              </div>
                              <div>
                                <h5 className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                                  Proposed Action:{' '}
                                  {msg.proposedAction?.action_type === 'TECHNICIAN_DISPATCH'
                                    ? 'Technician Dispatch'
                                    : 'Maintenance Triage'}
                                </h5>
                                <p className="text-[11px] text-amber-800 font-medium">
                                  Human-in-the-Loop Repair Ticket
                                </p>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                msg.proposedAction?.severity === 'HIGH' ||
                                msg.proposedAction?.severity === 'EMERGENCY'
                                  ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {msg.proposedAction?.severity || 'MEDIUM'} SEVERITY
                            </span>
                          </div>

                          {msg.proposedAction?.recommended_service && (
                            <div className="mt-2.5 p-2 bg-white/95 rounded-lg border border-amber-200/70 text-xs">
                              <span className="font-semibold text-slate-800">Recommended Service:</span>
                              <p className="text-slate-700 mt-0.5">
                                {msg.proposedAction.recommended_service}
                              </p>
                            </div>
                          )}

                          <div className="mt-3 pt-2.5 border-t border-amber-200/60 flex items-center justify-between gap-2">
                            {approvalInfo ? (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-100/70 border border-emerald-300 px-3 py-1.5 rounded-lg w-full">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>
                                  Repair Ticket #{approvalInfo.repairId} saved in Maintenance &rarr; Repairs (
                                  {approvalInfo.priority})!
                                </span>
                              </div>
                            ) : (
                              <>
                                <span className="text-[11px] text-amber-900/80">
                                  Creates a real repair request in Maintenance
                                </span>
                                <button
                                  onClick={() => handleApproveAction(msg)}
                                  disabled={isApproving}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0"
                                >
                                  {isApproving ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  <span>{isApproving ? 'Logging...' : 'Approve & Log Repair'}</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {/* 2b. Warranty & Document Summary Card */}
                      {!isUser && !isError && (msg.warrantyDetails || (msg.documents && msg.documents.length > 0)) && (
                        <div className="mt-3.5 bg-gradient-to-br from-indigo-50/70 to-blue-50/50 rounded-xl border border-indigo-200/80 p-4 shadow-2xs space-y-3">
                          {msg.warrantyDetails && msg.warrantyDetails.coverage_status !== 'NOT_APPLICABLE' && (
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                                    <ShieldCheck className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <h5 className="text-xs font-bold text-indigo-950 uppercase tracking-wide">
                                      Warranty Coverage Verification
                                    </h5>
                                    {msg.warrantyDetails.provider && (
                                      <p className="text-[11px] text-indigo-800 font-medium">
                                        Provider: {msg.warrantyDetails.provider}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    msg.warrantyDetails.coverage_status === 'ACTIVE'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : msg.warrantyDetails.coverage_status === 'EXPIRING_SOON'
                                      ? 'bg-amber-50 text-amber-700 border-amber-300'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {msg.warrantyDetails.coverage_status || 'NONE'}
                                </span>
                              </div>

                              {msg.warrantyDetails.expiry_date && (
                                <p className="mt-2 text-xs text-slate-700">
                                  <span className="font-semibold">Valid Until:</span> {formatShortDate(msg.warrantyDetails.expiry_date)}
                                </p>
                              )}
                              {msg.warrantyDetails.recommended_action && (
                                <p className="mt-1.5 text-[11px] text-indigo-900 bg-white/80 px-2.5 py-1.5 rounded-lg border border-indigo-100">
                                  <span className="font-semibold">Next Step:</span> {msg.warrantyDetails.recommended_action}
                                </p>
                              )}
                            </div>
                          )}

                          {msg.warrantyDetails?.citations && msg.warrantyDetails.citations.length > 0 && (
                            <div className="pt-2 border-t border-indigo-200/60">
                              <p className="text-[11px] font-semibold text-indigo-950 uppercase tracking-wider mb-1.5">
                                Verified PDF Excerpts (Qdrant RAG)
                              </p>
                              <div className="space-y-1.5">
                                {msg.warrantyDetails.citations.map((cit, cIdx) => (
                                  <div
                                    key={`${cit.document_id}_${cIdx}`}
                                    className="bg-white/95 px-2.5 py-2 rounded-lg border border-indigo-100 text-[11px] space-y-1"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-indigo-900 truncate">
                                        {cit.title || cit.original_filename}
                                      </span>
                                      <span className="text-[10px] font-mono text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded shrink-0">
                                        Page {cit.page || 1}
                                      </span>
                                    </div>
                                    <p className="text-slate-600 line-clamp-3 whitespace-pre-wrap leading-snug">
                                      {cit.text}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {msg.documents && msg.documents.length > 0 && (
                            <div className="pt-2 border-t border-indigo-200/60">
                              <p className="text-[11px] font-semibold text-indigo-950 uppercase tracking-wider mb-1.5">
                                Matched Household Documents ({msg.documents.length})
                              </p>
                              <div className="space-y-1.5">
                                {msg.documents.map((doc) => (
                                  <div
                                    key={doc.id || doc.title}
                                    className="flex items-center justify-between gap-2 bg-white/90 px-2.5 py-1.5 rounded-lg border border-indigo-100 text-xs"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <FileText className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                      <span className="font-medium text-slate-800 truncate">{doc.title}</span>
                                    </div>
                                    <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 shrink-0">
                                      {doc.category || 'doc'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 2c. Household Operations & Finance Snapshot Card */}
                      {!isUser && !isError && msg.operationsSummary && (
                        <div className="mt-3.5 bg-gradient-to-br from-teal-50/80 to-emerald-50/50 rounded-xl border border-teal-200/80 p-4 shadow-2xs space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center shadow-xs shrink-0">
                                <Activity className="w-4 h-4" />
                              </div>
                              <div>
                                <h5 className="text-xs font-bold text-teal-950 uppercase tracking-wide">
                                  Household Operations & Finance Snapshot
                                </h5>
                                {msg.operationsSummary.headline_metric && (
                                  <p className="text-[11px] text-teal-800 font-medium">
                                    {msg.operationsSummary.headline_metric}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-teal-700 border border-teal-200">
                              {msg.operationsSummary.focus_area || 'OVERVIEW'}
                            </span>
                          </div>

                          {msg.operationsSummary.counts && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                              <div className="bg-white/90 px-2.5 py-1.5 rounded-lg border border-teal-100 text-center">
                                <p className="text-[10px] text-slate-500 font-medium">Unpaid Bills</p>
                                <p className="text-xs font-bold text-slate-900">
                                  {msg.operationsSummary.counts.unpaid_bills ?? 0}
                                </p>
                              </div>
                              <div className="bg-white/90 px-2.5 py-1.5 rounded-lg border border-teal-100 text-center">
                                <p className="text-[10px] text-slate-500 font-medium">Subscriptions</p>
                                <p className="text-xs font-bold text-slate-900">
                                  {msg.operationsSummary.counts.active_subscriptions ?? 0}
                                </p>
                              </div>
                              <div className="bg-white/90 px-2.5 py-1.5 rounded-lg border border-teal-100 text-center">
                                <p className="text-[10px] text-slate-500 font-medium">Open Repairs</p>
                                <p className="text-xs font-bold text-slate-900">
                                  {msg.operationsSummary.counts.open_repairs ?? 0}
                                </p>
                              </div>
                              <div className="bg-white/90 px-2.5 py-1.5 rounded-lg border border-teal-100 text-center">
                                <p className="text-[10px] text-slate-500 font-medium">Pending Tasks</p>
                                <p className="text-xs font-bold text-slate-900">
                                  {msg.operationsSummary.counts.pending_tasks ?? 0}
                                </p>
                              </div>
                            </div>
                          )}

                          {msg.operationsSummary.highlights && msg.operationsSummary.highlights.length > 0 && (
                            <ul className="space-y-1 pt-1 text-[11px] text-slate-700 list-disc pl-4">
                              {msg.operationsSummary.highlights.map((h, hIdx) => (
                                <li key={hIdx}>{h}</li>
                              ))}
                            </ul>
                          )}

                          {msg.operationsSummary.recommended_action && (
                            <p className="text-[11px] text-teal-900 bg-white/85 px-2.5 py-1.5 rounded-lg border border-teal-100">
                              <span className="font-semibold">Next Step:</span>{' '}
                              {msg.operationsSummary.recommended_action}
                            </p>
                          )}
                        </div>
                      )}

                      {/* 3. Footer Metadata Badges */}
                      {!isUser && !isError && (
                        <div className="mt-3 pt-2 border-t border-gray-100 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="inline-flex items-center text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60">
                            <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                            Guardrail Passed
                          </span>

                          {msg.specialist === 'appliance_specialist' && (
                            <span className="inline-flex items-center text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200/70">
                              <Wrench className="w-3 h-3 mr-1 text-blue-600" />
                              Appliance Specialist
                            </span>
                          )}
                          {msg.specialist === 'repair_diagnosis' && (
                            <span className="inline-flex items-center text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/70">
                              <AlertCircle className="w-3 h-3 mr-1 text-amber-600" />
                              Diagnostic & Repair Specialist
                            </span>
                          )}
                          {msg.specialist === 'document_warranty' && (
                            <span className="inline-flex items-center text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200/70">
                              <FileText className="w-3 h-3 mr-1 text-indigo-600" />
                              Document & Warranty Specialist
                            </span>
                          )}
                          {msg.specialist === 'operations_finance' && (
                            <span className="inline-flex items-center text-[10px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200/70">
                              <Activity className="w-3 h-3 mr-1 text-teal-600" />
                              Operations & Finance Specialist
                            </span>
                          )}
                          {msg.specialist === 'general_chat' && (
                            <span className="inline-flex items-center text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                              Supervisor Direct
                            </span>
                          )}
                          {msg.memoryTurnsUsed > 0 && (
                            <span className="inline-flex items-center text-[10px] font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200/70">
                              <History className="w-3 h-3 mr-1 text-purple-600" />
                              Memory ({msg.memoryTurnsUsed} msgs)
                            </span>
                          )}
                          {msg.latencyMs && (
                            <span className="inline-flex items-center text-[10px] font-mono text-gray-500 bg-gray-50 px-2 py-0.5 rounded border border-gray-200/70">
                              {Math.round(msg.latencyMs)}ms
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Timestamp */}
                    <div
                      className={`mt-1 text-[11px] text-gray-400 px-1 ${
                        isUser ? 'text-right' : 'text-left'
                      }`}
                    >
                      {msg.timestamp}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Loading Indicator */}
            {loading && (
              <div className="flex items-start space-x-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-gray-900 to-gray-700 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Bot className="w-4 h-4 animate-spin" />
                </div>
                <div className="bg-white border border-gray-200 px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm">
                  <div className="flex items-center space-x-2 text-xs text-gray-500 font-medium">
                    <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping"></span>
                    <span>Specialist agents are triaging household records...</span>
                  </div>
                </div>
              </div>
            )}

            {/* Suggestion Prompts if conversation is short */}
            {messages.length <= 2 && !loading && (
              <div className="pt-4">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                  Suggested Questions for {currentHousehold?.name || 'Nayana Niwas 304'}:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {promptSuggestions.map((item, index) => (
                    <button
                      key={index}
                      onClick={() => handleSend(item.text)}
                      className="flex items-start space-x-2.5 p-3 text-left bg-gray-50 hover:bg-blue-50/50 hover:border-blue-200 border border-gray-200/70 rounded-xl transition-all duration-150 group cursor-pointer"
                    >
                      <div className="mt-0.5 p-1 rounded-lg bg-white border border-gray-200 shadow-2xs group-hover:bg-blue-100/50">
                        {item.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">
                          {item.title}
                        </p>
                        <p className="text-xs text-gray-500 line-clamp-2 mt-0.5">{item.text}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-4 bg-white border-t border-gray-100">
            {error && (
              <div className="mb-3 px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center justify-between">
                <span className="flex items-center">
                  <AlertCircle className="w-4 h-4 mr-1.5 text-rose-500 shrink-0" />
                  {error}
                </span>
                <button
                  onClick={() => setError(null)}
                  className="text-rose-500 hover:text-rose-700 font-bold ml-2"
                >
                  &times;
                </button>
              </div>
            )}

            <div className="relative flex items-end bg-gray-50/80 border border-gray-200 rounded-xl focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/10 focus-within:bg-white transition-all shadow-xs">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Ask about appliances, warranties, or repairs in ${currentHousehold?.name || 'Nayana Niwas 304'}...`}
                disabled={loading}
                className="w-full resize-none bg-transparent px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-hidden disabled:opacity-50 max-h-32"
                style={{ minHeight: '44px' }}
              />

              <div className="p-2 flex items-center space-x-1 shrink-0">
                <button
                  onClick={() => handleSend()}
                  disabled={!inputMessage.trim() || loading}
                  className={`p-2 rounded-lg transition-all ${
                    inputMessage.trim() && !loading
                      ? 'bg-blue-600 text-white shadow-xs hover:bg-blue-700'
                      : 'text-gray-300 bg-gray-100 cursor-not-allowed'
                  }`}
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-gray-400 px-1">
              <span>Press Enter to send, Shift + Enter for new line</span>
              <span className="flex items-center">
                <ShieldCheck className="w-3 h-3 mr-1 text-emerald-500" />
                LangGraph Multi-Agent • Redis Memory & Guardrails
              </span>
            </div>
          </div>
        </>
      )}
        </div>
      </div>
    </div>
  );
}
