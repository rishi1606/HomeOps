import React, { useState, useEffect } from 'react';
import { taskApi, householdApi } from '../services/api.js';
import {
  CheckSquare,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  Filter,
  Trash2,
  Edit3,
  X,
  Users,
  MessageSquare,
  Bell,
  ChevronRight,
  RefreshCw,
  Send,
  UserCheck,
  UserPlus,
  Check,
  ArrowRight,
  ListTodo,
  AlertCircle,
  LayoutGrid,
  List,
  CalendarDays,
  ChevronLeft
} from 'lucide-react';

export default function TasksView({ householdId, userRole, isAdminOrOwner, defaultTab }) {
  // Navigation tabs: 'dashboard' | 'tasks' | 'reminders'
  const [activeTab, setActiveTab] = useState(defaultTab || 'dashboard');

  useEffect(() => {
    if (defaultTab) setActiveTab(defaultTab);
  }, [defaultTab]);

  // Shared Reference Data
  const [members, setMembers] = useState([]);

  // ==========================================================================
  // DASHBOARD STATE
  // ==========================================================================
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  // ==========================================================================
  // TASKS LIST STATE
  // ==========================================================================
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskStatusFilter, setTaskStatusFilter] = useState('');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('');
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskSort, setTaskSort] = useState('due_date_asc');
  const [taskPage, setTaskPage] = useState(1);
  const [taskPagination, setTaskPagination] = useState({ total: 0, totalPages: 1 });
  const [taskViewMode, setTaskViewMode] = useState('list'); // 'list' | 'kanban' | 'calendar'
  const [reminderViewMode, setReminderViewMode] = useState('list'); // 'list' | 'calendar'
  const [draggingTaskId, setDraggingTaskId] = useState(null);
  const [calendarDate, setCalendarDate] = useState(new Date());

  // Task Form State (Create / Edit)
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPriority, setFormPriority] = useState('medium');
  const [formDueDate, setFormDueDate] = useState('');
  const [formAssignedUsers, setFormAssignedUsers] = useState([]);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Task Details Modal / Drawer State
  const [selectedTask, setSelectedTask] = useState(null);
  const [loadingTaskDetails, setLoadingTaskDetails] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [assignMemberId, setAssignMemberId] = useState('');

  // ==========================================================================
  // REMINDERS STATE
  // ==========================================================================
  const [reminders, setReminders] = useState([]);
  const [loadingReminders, setLoadingReminders] = useState(false);
  const [reminderStatusFilter, setReminderStatusFilter] = useState('');
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);

  // Reminder Form State
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState('');
  const [remTime, setRemTime] = useState('');
  const [remTaskId, setRemTaskId] = useState('');
  const [remNotes, setRemNotes] = useState('');
  const [remSubmitting, setRemSubmitting] = useState(false);
  const [remError, setRemError] = useState('');

  // Toast / Flash Notification
  const [flash, setFlash] = useState({ type: '', text: '' });

  const showFlash = (type, text) => {
    setFlash({ type, text });
    setTimeout(() => setFlash({ type: '', text: '' }), 4000);
  };

  // --------------------------------------------------------------------------
  // INITIAL DATA LOADING
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (householdId) {
      loadMembers();
      loadSummary();
    } else {
      setLoadingSummary(false);
      setLoadingTasks(false);
      setLoadingReminders(false);
    }
  }, [householdId]);

  useEffect(() => {
    if (householdId) {
      if (activeTab === 'dashboard') loadSummary();
      else if (activeTab === 'tasks') loadTasks();
      else if (activeTab === 'reminders') loadReminders();
    } else {
      setLoadingSummary(false);
      setLoadingTasks(false);
      setLoadingReminders(false);
    }
  }, [activeTab, householdId, taskStatusFilter, taskPriorityFilter, taskAssigneeFilter, taskSort, taskPage, reminderStatusFilter]);

  const loadMembers = async () => {
    if (!householdId) return;
    try {
      const res = await householdApi.getMembers(householdId);
      if (res.success) setMembers(res.data || []);
    } catch (err) {
      console.error('Failed to load household members:', err);
    }
  };

  const loadSummary = async () => {
    if (!householdId) {
      setLoadingSummary(false);
      return;
    }
    try {
      setLoadingSummary(true);
      const res = await taskApi.getSummary(householdId);
      if (res.success) setSummary(res.data);
    } catch (err) {
      console.error('Failed to load tasks summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  };

  const loadTasks = async () => {
    if (!householdId) {
      setLoadingTasks(false);
      return;
    }
    try {
      setLoadingTasks(true);
      const params = {
        page: taskPage,
        limit: 15,
        sort: taskSort
      };
      if (taskStatusFilter) params.status = taskStatusFilter;
      if (taskPriorityFilter) params.priority = taskPriorityFilter;
      if (taskAssigneeFilter) params.assigned_to = taskAssigneeFilter;
      if (taskSearch) params.search = taskSearch;

      const res = await taskApi.listTasks(householdId, params);
      if (res.success) {
        setTasks(res.data || []);
        if (res.pagination) setTaskPagination(res.pagination);
      }
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoadingTasks(false);
    }
  };

  const loadReminders = async () => {
    if (!householdId) {
      setLoadingReminders(false);
      return;
    }
    try {
      setLoadingReminders(true);
      const params = {};
      if (reminderStatusFilter) params.status = reminderStatusFilter;
      const res = await taskApi.listReminders(householdId, params);
      if (res.success) setReminders(res.data || []);
    } catch (err) {
      console.error('Failed to load reminders:', err);
    } finally {
      setLoadingReminders(false);
    }
  };

  const openTaskDetails = async (taskId) => {
    try {
      setLoadingTaskDetails(true);
      const res = await taskApi.getTask(householdId, taskId);
      if (res.success) {
        setSelectedTask(res.data);
      }
    } catch (err) {
      alert(err.message || 'Failed to load task details');
    } finally {
      setLoadingTaskDetails(false);
    }
  };

  // --------------------------------------------------------------------------
  // TASK CRUD HANDLERS
  // --------------------------------------------------------------------------
  const handleSaveTask = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!householdId) {
      setFormError('No household selected. Please select or create a household first.');
      return;
    }
    setFormSubmitting(true);
    try {
      const payload = {
        title: formTitle.trim(),
        description: formDescription.trim() || null,
        priority: formPriority,
        due_date: formDueDate || null,
        assigned_user_ids: formAssignedUsers
      };

      if (editingTask) {
        await taskApi.updateTask(householdId, editingTask.id, payload);
        showFlash('success', 'Task updated successfully');
      } else {
        await taskApi.createTask(householdId, payload);
        showFlash('success', 'Household task created successfully');
      }

      setShowTaskModal(false);
      setEditingTask(null);
      loadTasks();
      loadSummary();
    } catch (err) {
      setFormError(err.message || 'Failed to save task');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleToggleTaskStatus = async (task) => {
    try {
      const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
      await taskApi.updateTask(householdId, task.id, { status: nextStatus });
      showFlash('success', `Task marked as ${nextStatus}`);
      loadTasks();
      loadSummary();
      if (selectedTask && selectedTask.id === task.id) {
        openTaskDetails(task.id);
      }
    } catch (err) {
      alert(err.message || 'Failed to update task status');
    }
  };

  const handleMoveTaskStatus = async (taskId, newStatus) => {
    try {
      await taskApi.updateTask(householdId, taskId, { status: newStatus });
      showFlash('success', `Task status set to ${newStatus.replace('_', ' ')}`);
      loadTasks();
      loadSummary();
      if (selectedTask && selectedTask.id === taskId) {
        openTaskDetails(taskId);
      }
    } catch (err) {
      alert(err.message || 'Failed to update task status');
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Delete this household task? Associated comments will be removed.')) return;
    try {
      await taskApi.deleteTask(householdId, taskId);
      showFlash('success', 'Task deleted');
      if (selectedTask && selectedTask.id === taskId) {
        setSelectedTask(null);
      }
      loadTasks();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to delete task');
    }
  };

  // --------------------------------------------------------------------------
  // ASSIGNMENTS & COMMENTS HANDLERS
  // --------------------------------------------------------------------------
  const handleAssignMember = async (e) => {
    e.preventDefault();
    if (!selectedTask || !assignMemberId) return;
    try {
      await taskApi.assignMember(householdId, selectedTask.id, { user_id: assignMemberId });
      showFlash('success', 'Member assigned to task');
      setAssignMemberId('');
      openTaskDetails(selectedTask.id);
      loadTasks();
    } catch (err) {
      alert(err.message || 'Failed to assign member');
    }
  };

  const handleRemoveAssignment = async (userId) => {
    if (!selectedTask) return;
    try {
      await taskApi.removeAssignment(householdId, selectedTask.id, userId);
      showFlash('success', 'Assignment removed');
      openTaskDetails(selectedTask.id);
      loadTasks();
    } catch (err) {
      alert(err.message || 'Failed to remove assignment');
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!selectedTask || !newComment.trim()) return;
    setSubmittingComment(true);
    try {
      await taskApi.addComment(householdId, selectedTask.id, { comment: newComment.trim() });
      setNewComment('');
      openTaskDetails(selectedTask.id);
      loadTasks();
    } catch (err) {
      alert(err.message || 'Failed to post comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!selectedTask || !window.confirm('Delete this comment?')) return;
    try {
      await taskApi.deleteComment(householdId, selectedTask.id, commentId);
      openTaskDetails(selectedTask.id);
    } catch (err) {
      alert(err.message || 'Failed to delete comment');
    }
  };

  // --------------------------------------------------------------------------
  // REMINDERS HANDLERS
  // --------------------------------------------------------------------------
  const handleSaveReminder = async (e) => {
    e.preventDefault();
    setRemError('');
    setRemSubmitting(true);
    try {
      const payload = {
        title: remTitle.trim(),
        reminder_date: remDate,
        reminder_time: remTime || null,
        task_id: remTaskId || null,
        notes: remNotes.trim() || null
      };

      if (editingReminder) {
        await taskApi.updateReminder(householdId, editingReminder.id, payload);
        showFlash('success', 'Reminder updated');
      } else {
        await taskApi.createReminder(householdId, payload);
        showFlash('success', 'Reminder created');
      }

      setShowReminderModal(false);
      setEditingReminder(null);
      loadReminders();
      loadSummary();
    } catch (err) {
      setRemError(err.message || 'Failed to save reminder');
    } finally {
      setRemSubmitting(false);
    }
  };

  const handleUpdateReminderStatus = async (reminderId, newStatus) => {
    try {
      await taskApi.updateReminder(householdId, reminderId, { status: newStatus });
      showFlash('success', `Reminder marked as ${newStatus}`);
      loadReminders();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to update reminder status');
    }
  };

  const handleDeleteReminder = async (reminderId) => {
    if (!window.confirm('Delete this reminder?')) return;
    try {
      await taskApi.deleteReminder(householdId, reminderId);
      showFlash('success', 'Reminder deleted');
      loadReminders();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to delete reminder');
    }
  };

  // Helper Badge Renderers
  const getPriorityBadge = (priority) => {
    switch (priority?.toLowerCase()) {
      case 'urgent':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-100 text-red-800 border border-red-200">Urgent</span>;
      case 'high':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200">High</span>;
      case 'medium':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-blue-100 text-blue-800 border border-blue-200">Medium</span>;
      case 'low':
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-medium uppercase bg-slate-100 text-slate-700 border border-slate-200">Low</span>;
    }
  };

  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'completed':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1"><Check className="w-3 h-3" /> Completed</span>;
      case 'in_progress':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 flex items-center gap-1"><Clock className="w-3 h-3" /> In Progress</span>;
      case 'cancelled':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Cancelled</span>;
      case 'pending':
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Pending</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {flash.text && (
        <div className={`p-4 rounded-xl flex items-center gap-3 text-xs font-semibold shadow-sm transition-all ${flash.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'
          }`}>
          {flash.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />}
          <span>{flash.text}</span>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${activeTab === 'dashboard'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
          >
            <ListTodo className="w-3.5 h-3.5" />
            Tasks Overview
          </button>

          <button
            onClick={() => setActiveTab('tasks')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${activeTab === 'tasks'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            All Tasks
            {summary?.metrics?.overdueCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px]">
                {summary.metrics.overdueCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('reminders')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${activeTab === 'reminders'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
          >
            <Bell className="w-3.5 h-3.5" />
            Reminders
            {summary?.metrics?.pendingRemindersCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-indigo-500 text-white text-[10px]">
                {summary.metrics.pendingRemindersCount}
              </span>
            )}
          </button>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          {activeTab === 'reminders' ? (
            <button
              onClick={() => {
                setEditingReminder(null);
                setRemTitle('');
                setRemDate(new Date().toISOString().split('T')[0]);
                setRemTime('');
                setRemTaskId('');
                setRemNotes('');
                setShowReminderModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              New Reminder
            </button>
          ) : (
            <button
              onClick={() => {
                setEditingTask(null);
                setFormTitle('');
                setFormDescription('');
                setFormPriority('medium');
                setFormDueDate(new Date().toISOString().split('T')[0]);
                setFormAssignedUsers([]);
                setShowTaskModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              New Task
            </button>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 1. TASKS DASHBOARD VIEW                                              */}
      {/* ==================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* KPI Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Overdue Tasks</span>
              <div className={`text-2xl font-black mt-1 ${summary?.metrics?.overdueCount > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                {summary?.metrics?.overdueCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Needs immediate attention</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Tasks</span>
              <div className="text-2xl font-black text-amber-600 mt-1">
                {summary?.metrics?.pendingCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">To be started</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">In Progress</span>
              <div className="text-2xl font-black text-indigo-600 mt-1">
                {summary?.metrics?.inProgressCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Currently active</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Completed</span>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                {summary?.metrics?.completedCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Finished tasks</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Completion Rate</span>
              <div className="text-2xl font-black text-blue-600 mt-1">
                {summary?.metrics?.completionRatePercent || 0}%
              </div>
              <span className="text-[10px] text-slate-500">Of total assigned tasks</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Reminders</span>
              <div className="text-2xl font-black text-purple-600 mt-1">
                {summary?.metrics?.pendingRemindersCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Scheduled alerts</span>
            </div>
          </div>

          {/* Overdue Alert Banner */}
          {summary?.metrics?.overdueCount > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 sm:p-5 flex items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-red-900">
                    {summary.metrics.overdueCount} Task(s) Past Due Date
                  </h4>
                  <p className="text-[11px] text-red-700 mt-0.5">
                    Tasks are past their deadline. Coordinate with assigned members to complete or reschedule them.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setTaskStatusFilter('overdue');
                  setActiveTab('tasks');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all shadow-sm whitespace-nowrap"
              >
                View Overdue
              </button>
            </div>
          )}

          {/* 2-Column: Upcoming Tasks Timeline & Active Reminders */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Upcoming Tasks */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  Upcoming Tasks (Next 7 Days)
                </h3>
                <button
                  onClick={() => setActiveTab('tasks')}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700"
                >
                  View All &rarr;
                </button>
              </div>

              {!summary?.upcomingTasks || summary.upcomingTasks.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No upcoming tasks scheduled for the next 7 days.
                </div>
              ) : (
                <div className="space-y-3">
                  {summary.upcomingTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => openTaskDetails(t.id)}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-4 hover:border-slate-300 transition-all cursor-pointer"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleTaskStatus(t);
                          }}
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center transition-colors ${t.status === 'completed'
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 hover:border-blue-600'
                            }`}
                        >
                          {t.status === 'completed' && <Check className="w-3 h-3" />}
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{t.title}</span>
                            {getPriorityBadge(t.priority)}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              Due: {new Date(t.due_date).toLocaleDateString()}
                            </span>
                            {t.assignees_count > 0 && (
                              <span className="flex items-center gap-1 font-semibold text-slate-700">
                                <Users className="w-3 h-3 text-indigo-500" />
                                {t.assignees_count} assigned
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Reminders */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-indigo-600" />
                  Upcoming Reminders
                </h3>
                <button
                  onClick={() => setActiveTab('reminders')}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
                >
                  Manage Reminders &rarr;
                </button>
              </div>

              {!summary?.activeReminders || summary.activeReminders.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No active reminders pending.
                </div>
              ) : (
                <div className="space-y-3">
                  {summary.activeReminders.map((r) => (
                    <div
                      key={r.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{r.title}</span>
                          {r.is_overdue && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-100 text-red-800">
                              Overdue
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {new Date(r.reminder_date).toLocaleDateString()} {r.reminder_time && `at ${r.reminder_time}`}
                          </span>
                          {r.task_title && (
                            <span className="text-indigo-600 font-medium truncate max-w-xs">
                              Task: {r.task_title}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() => handleUpdateReminderStatus(r.id, 'completed')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold border border-emerald-200 transition-colors flex items-center gap-1"
                        title="Mark Done"
                      >
                        <Check className="w-3 h-3" />
                        Done
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. ALL TASKS PAGE                                                    */}
      {/* ==================================================================== */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[200px] flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search tasks by title, details..."
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadTasks()}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={taskStatusFilter}
                onChange={(e) => {
                  setTaskStatusFilter(e.target.value);
                  setTaskPage(1);
                }}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="overdue">Overdue Only</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <select
                value={taskPriorityFilter}
                onChange={(e) => {
                  setTaskPriorityFilter(e.target.value);
                  setTaskPage(1);
                }}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                value={taskAssigneeFilter}
                onChange={(e) => {
                  setTaskAssigneeFilter(e.target.value);
                  setTaskPage(1);
                }}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Assignees</option>
                {members.map((m) => (
                  <option key={m.userId || m.user_id || m.id} value={m.userId || m.user_id || m.id}>{m.name}</option>
                ))}
              </select>

              <select
                value={taskSort}
                onChange={(e) => setTaskSort(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="due_date_asc">Sort: Due Date (Earliest)</option>
                <option value="due_date_desc">Sort: Due Date (Latest)</option>
                <option value="priority_desc">Sort: Priority</option>
                <option value="created_at_desc">Sort: Recently Added</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              {/* View Mode Switcher */}
              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setTaskViewMode('list')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${taskViewMode === 'list'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                  title="List View"
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setTaskViewMode('kanban')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${taskViewMode === 'kanban'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                  title="Kanban Board"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Board
                </button>
                <button
                  type="button"
                  onClick={() => setTaskViewMode('calendar')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${taskViewMode === 'calendar'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                  title="Calendar View"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  Calendar
                </button>
              </div>

              <button
                onClick={loadTasks}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                title="Refresh Tasks"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* VIEW: KANBAN BOARD */}
          {taskViewMode === 'kanban' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                { id: 'pending', title: 'To Do', accent: 'border-amber-400', badge: 'bg-amber-100 text-amber-800' },
                { id: 'in_progress', title: 'In Progress', accent: 'border-blue-500', badge: 'bg-blue-100 text-blue-800' },
                { id: 'completed', title: 'Completed', accent: 'border-emerald-500', badge: 'bg-emerald-100 text-emerald-800' }
              ].map((col) => {
                const colTasks = tasks.filter(t => t.status === col.id);
                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData('text/plain') || draggingTaskId;
                      if (id) handleMoveTaskStatus(id, col.id);
                      setDraggingTaskId(null);
                    }}
                    className={`bg-slate-50/70 rounded-2xl p-4 border border-slate-200 border-t-4 ${col.accent} min-h-[520px] flex flex-col`}
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">{col.title}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${col.badge}`}>
                          {colTasks.length}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3 flex-1 overflow-y-auto">
                      {colTasks.length === 0 ? (
                        <div className="h-32 border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center text-xs text-slate-400">
                          Drop tasks here
                        </div>
                      ) : (
                        colTasks.map((t) => (
                          <div
                            key={t.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', t.id);
                              setDraggingTaskId(t.id);
                            }}
                            onDragEnd={() => setDraggingTaskId(null)}
                            className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs hover:shadow-md transition-all cursor-grab active:cursor-grabbing group"
                          >
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${t.priority === 'urgent'
                                ? 'bg-rose-100 text-rose-800'
                                : t.priority === 'high'
                                  ? 'bg-orange-100 text-orange-800'
                                  : t.priority === 'medium'
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}>
                                {t.priority}
                              </span>

                              {t.is_overdue && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700">
                                  Overdue
                                </span>
                              )}
                            </div>

                            <h4
                              onClick={() => openTaskDetails(t.id)}
                              className="text-xs font-bold text-slate-900 group-hover:text-blue-600 cursor-pointer line-clamp-2"
                            >
                              {t.title}
                            </h4>

                            {t.description && (
                              <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{t.description}</p>
                            )}

                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                              <div className="flex items-center gap-1">
                                <Clock className="w-3 h-3 text-slate-400" />
                                <span>{t.due_date ? t.due_date.split('T')[0] : 'No due date'}</span>
                              </div>

                              {t.assignees && t.assignees.length > 0 && (
                                <div className="flex items-center -space-x-1.5">
                                  {t.assignees.slice(0, 3).map((a, idx) => (
                                    <div
                                      key={a.user_id || idx}
                                      className="w-5 h-5 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center border border-white"
                                      title={a.name}
                                    >
                                      {a.name.charAt(0).toUpperCase()}
                                    </div>
                                  ))}
                                  {t.assignees.length > 3 && (
                                    <span className="text-[10px] text-slate-400 pl-1">+{t.assignees.length - 3}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW: CALENDAR VIEW */}
          {taskViewMode === 'calendar' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {calendarDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                  </h3>
                  <button
                    onClick={() => setCalendarDate(new Date())}
                    className="px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    Today
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1))}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                    title="Previous Month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1))}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                    title="Next Month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Month Grid */}
              <div className="grid grid-cols-7 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="bg-slate-50 py-2 text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    {d}
                  </div>
                ))}

                {(() => {
                  const year = calendarDate.getFullYear();
                  const month = calendarDate.getMonth();
                  const firstDay = new Date(year, month, 1).getDay();
                  const daysInMonth = new Date(year, month + 1, 0).getDate();
                  const cells = [];
                  const todayStr = new Date().toISOString().split('T')[0];

                  for (let i = 0; i < firstDay; i++) {
                    cells.push(
                      <div key={`empty-${i}`} className="bg-slate-50/50 min-h-[90px] p-2 text-slate-300" />
                    );
                  }

                  for (let d = 1; d <= daysInMonth; d++) {
                    const mStr = String(month + 1).padStart(2, '0');
                    const dStr = String(d).padStart(2, '0');
                    const dateStr = `${year}-${mStr}-${dStr}`;
                    const dayTasks = tasks.filter(t => t.due_date && t.due_date.split('T')[0] === dateStr);
                    const isToday = dateStr === todayStr;

                    cells.push(
                      <div key={dateStr} className={`bg-white min-h-[90px] p-2 flex flex-col justify-between ${isToday ? 'bg-blue-50/30 ring-1 ring-inset ring-blue-500' : ''}`}>
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center ${isToday ? 'bg-blue-600 text-white' : 'text-slate-700'}`}>
                            {d}
                          </span>
                          {dayTasks.length > 0 && (
                            <span className="text-[10px] font-bold text-slate-400">{dayTasks.length}</span>
                          )}
                        </div>

                        <div className="space-y-1 overflow-y-auto max-h-[70px]">
                          {dayTasks.map(t => (
                            <div
                              key={t.id}
                              onClick={() => openTaskDetails(t.id)}
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded truncate cursor-pointer transition-colors ${t.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800 line-through'
                                : t.priority === 'urgent' || t.priority === 'high'
                                  ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                                  : 'bg-blue-100 text-blue-800 hover:bg-blue-200'
                                }`}
                              title={t.title}
                            >
                              {t.title}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  return cells;
                })()}
              </div>
            </div>
          )}

          {/* VIEW: LIST (Tasks Table) */}
          {taskViewMode === 'list' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {loadingTasks ? (
                <div className="py-16 text-center text-xs text-slate-400">Loading household tasks...</div>
              ) : tasks.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">
                  No tasks found matching your filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3.5 px-4 w-10">Done</th>
                        <th className="py-3.5 px-4">Task</th>
                        <th className="py-3.5 px-4">Due Date</th>
                        <th className="py-3.5 px-4">Priority</th>
                        <th className="py-3.5 px-4">Assignees</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {tasks.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => handleToggleTaskStatus(t)}
                              className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${t.status === 'completed'
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 hover:border-blue-600'
                                }`}
                            >
                              {t.status === 'completed' && <Check className="w-3 h-3" />}
                            </button>
                          </td>
                          <td className="py-3.5 px-4 cursor-pointer" onClick={() => openTaskDetails(t.id)}>
                            <div className={`font-bold text-slate-900 ${t.status === 'completed' ? 'line-through text-slate-400' : ''}`}>
                              {t.title}
                            </div>
                            {t.description && (
                              <div className="text-[11px] text-slate-500 truncate max-w-sm">{t.description}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {t.due_date ? (
                              <div>
                                <div className={`font-semibold ${t.is_overdue ? 'text-red-600' : 'text-slate-700'}`}>
                                  {new Date(t.due_date).toLocaleDateString()}
                                </div>
                                {t.is_overdue && (
                                  <span className="text-[10px] font-black text-red-600 flex items-center gap-0.5">
                                    <AlertTriangle className="w-3 h-3" /> Overdue
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">No deadline</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">{getPriorityBadge(t.priority)}</td>
                          <td className="py-3.5 px-4">
                            {t.assigned_members && t.assigned_members.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1">
                                {t.assigned_members.map((m) => (
                                  <span key={m.user_id} className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                    {m.name}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Unassigned</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">{getStatusBadge(t.status)}</td>
                          <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              onClick={() => openTaskDetails(t.id)}
                              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                            >
                              Details ({t.comments_count || 0})
                            </button>
                            <button
                              onClick={() => {
                                setEditingTask(t);
                                setFormTitle(t.title);
                                setFormDescription(t.description || '');
                                setFormPriority(t.priority);
                                setFormDueDate(t.due_date ? String(t.due_date).split('T')[0] : '');
                                setFormAssignedUsers(t.assigned_members ? t.assigned_members.map(m => m.user_id) : []);
                                setShowTaskModal(true);
                              }}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-800"
                            >
                              Edit
                            </button>
                            {(isAdminOrOwner || String(t.created_by) === String(members[0]?.userId)) && (
                              <button
                                onClick={() => handleDeleteTask(t.id)}
                                className="text-xs font-semibold text-red-600 hover:text-red-700"
                              >
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination Controls */}
              {taskPagination.totalPages > 1 && (
                <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Page {taskPage} of {taskPagination.totalPages} ({taskPagination.total} tasks total)</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setTaskPage(p => Math.max(1, p - 1))}
                      disabled={taskPage === 1}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => setTaskPage(p => Math.min(taskPagination.totalPages, p + 1))}
                      disabled={taskPage === taskPagination.totalPages}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 3. REMINDERS PAGE                                                    */}
      {/* ==================================================================== */}
      {activeTab === 'reminders' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <select
                value={reminderStatusFilter}
                onChange={(e) => setReminderStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Reminders</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setReminderViewMode('list')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${reminderViewMode === 'list'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                  title="List View"
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setReminderViewMode('calendar')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${reminderViewMode === 'calendar'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                  title="Calendar View"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  Calendar
                </button>
              </div>

              <button
                onClick={loadReminders}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* VIEW: REMINDERS CALENDAR */}
          {reminderViewMode === 'calendar' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {calendarDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                  </h3>
                  <button
                    onClick={() => setCalendarDate(new Date())}
                    className="px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    Today
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1))}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                    title="Previous Month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1))}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
                    title="Next Month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="bg-slate-50 py-2 text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    {d}
                  </div>
                ))}

                {(() => {
                  const year = calendarDate.getFullYear();
                  const month = calendarDate.getMonth();
                  const firstDay = new Date(year, month, 1).getDay();
                  const daysInMonth = new Date(year, month + 1, 0).getDate();
                  const cells = [];
                  const todayStr = new Date().toISOString().split('T')[0];

                  for (let i = 0; i < firstDay; i++) {
                    cells.push(
                      <div key={`rem-empty-${i}`} className="bg-slate-50/50 min-h-[90px] p-2 text-slate-300" />
                    );
                  }

                  for (let d = 1; d <= daysInMonth; d++) {
                    const mStr = String(month + 1).padStart(2, '0');
                    const dStr = String(d).padStart(2, '0');
                    const dateStr = `${year}-${mStr}-${dStr}`;
                    const dayReminders = reminders.filter(r => r.reminder_date && r.reminder_date.split('T')[0] === dateStr);
                    const isToday = dateStr === todayStr;

                    cells.push(
                      <div key={`rem-${dateStr}`} className={`bg-white min-h-[90px] p-2 flex flex-col justify-between ${isToday ? 'bg-amber-50/30 ring-1 ring-inset ring-amber-500' : ''}`}>
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center ${isToday ? 'bg-amber-600 text-white' : 'text-slate-700'}`}>
                            {d}
                          </span>
                          {dayReminders.length > 0 && (
                            <span className="text-[10px] font-bold text-slate-400">{dayReminders.length}</span>
                          )}
                        </div>

                        <div className="space-y-1 overflow-y-auto max-h-[70px]">
                          {dayReminders.map(r => (
                            <div
                              key={r.id}
                              onClick={() => handleToggleReminderStatus(r)}
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded truncate cursor-pointer transition-colors ${r.status === 'completed'
                                ? 'bg-slate-100 text-slate-400 line-through'
                                : r.is_overdue
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                }`}
                              title={r.title}
                            >
                              🔔 {r.title}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }

                  return cells;
                })()}
              </div>
            </div>
          )}

          {/* VIEW: REMINDERS GRID / LIST */}
          {reminderViewMode === 'list' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {loadingReminders ? (
                <div className="col-span-full py-16 text-center text-xs text-slate-400">Loading reminders...</div>
              ) : reminders.length === 0 ? (
                <div className="col-span-full py-16 text-center text-xs text-slate-400">
                  No reminders found. Create alerts for chore deadlines, groceries, or household tasks!
                </div>
              ) : (
                reminders.map((r) => (
                  <div
                    key={r.id}
                    className={`bg-white rounded-2xl p-5 border transition-all flex flex-col justify-between ${r.status === 'completed'
                      ? 'border-slate-200 bg-slate-50/50 opacity-70'
                      : r.is_overdue
                        ? 'border-red-200 bg-red-50/20 shadow-sm'
                        : 'border-slate-200 shadow-sm'
                      }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${r.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : r.is_overdue
                            ? 'bg-red-100 text-red-800'
                            : 'bg-indigo-100 text-indigo-800'
                          }`}>
                          {r.is_overdue ? 'Overdue' : r.status}
                        </span>

                        <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {new Date(r.reminder_date).toLocaleDateString()} {r.reminder_time && `@ ${r.reminder_time}`}
                        </div>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900">{r.title}</h4>
                      {r.notes && (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{r.notes}</p>
                      )}

                      {r.task_title && (
                        <div className="mt-3 pt-2 border-t border-slate-100 text-[11px] text-indigo-700 font-semibold flex items-center gap-1">
                          <CheckSquare className="w-3 h-3 text-indigo-500" />
                          <span>Task: {r.task_title}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      {r.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleUpdateReminderStatus(r.id, 'completed')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            Done
                          </button>
                          <button
                            onClick={() => handleUpdateReminderStatus(r.id, 'dismissed')}
                            className="px-2.5 py-1.5 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic capitalize">{r.status}</span>
                      )}

                      <button
                        onClick={() => handleDeleteReminder(r.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                        title="Delete Reminder"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: CREATE / EDIT TASK                                          */}
      {/* ==================================================================== */}
      {showTaskModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingTask ? 'Edit Household Task' : 'New Household Task'}
              </h3>
              <button onClick={() => setShowTaskModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveTask} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Organize garage tool storage"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Assign Members (Multi-Member Support)</label>
                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl border border-slate-200 max-h-36 overflow-y-auto">
                  {members.map((m) => {
                    const uid = m.userId || m.user_id || m.id;
                    const isChecked = formAssignedUsers.includes(uid);
                    return (
                      <label key={uid} className="flex items-center gap-2 cursor-pointer text-xs text-slate-800">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormAssignedUsers([...formAssignedUsers, uid]);
                            } else {
                              setFormAssignedUsers(formAssignedUsers.filter(id => id !== uid));
                            }
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description & Instructions</label>
                <textarea
                  rows={3}
                  placeholder="Task scope, instructions, or materials needed..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowTaskModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {formSubmitting ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: TASK DETAILS & COMMENTS & ASSIGNEES                         */}
      {/* ==================================================================== */}
      {selectedTask && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleTaskStatus(selectedTask)}
                    className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${selectedTask.status === 'completed'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-slate-300 hover:border-blue-600'
                      }`}
                  >
                    {selectedTask.status === 'completed' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <h3 className={`text-base font-extrabold text-slate-900 ${selectedTask.status === 'completed' ? 'line-through text-slate-400' : ''}`}>
                    {selectedTask.title}
                  </h3>
                  {getPriorityBadge(selectedTask.priority)}
                  {getStatusBadge(selectedTask.status)}
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-500 mt-2">
                  {selectedTask.due_date && (
                    <span className={`flex items-center gap-1 font-semibold ${selectedTask.is_overdue ? 'text-red-600' : 'text-slate-700'}`}>
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      Due: {new Date(selectedTask.due_date).toLocaleDateString()}
                    </span>
                  )}
                  <span>Created by: <strong>{selectedTask.created_by_name}</strong></span>
                  {selectedTask.completed_at && (
                    <span className="text-emerald-700 font-semibold">
                      Completed: {new Date(selectedTask.completed_at).toLocaleDateString()} by {selectedTask.completed_by_name || 'Member'}
                    </span>
                  )}
                </div>
              </div>

              <button
                onClick={() => setSelectedTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedTask.description && (
              <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-700 leading-relaxed border border-slate-100">
                {selectedTask.description}
              </div>
            )}

            {/* Assignees Management Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                  <Users className="w-3.5 h-3.5 text-indigo-600" />
                  Assigned Household Members
                </h4>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedTask.assigned_members && selectedTask.assigned_members.length > 0 ? (
                  selectedTask.assigned_members.map((m) => (
                    <span
                      key={m.user_id}
                      className="px-3 py-1 rounded-xl bg-indigo-50 text-indigo-900 text-xs font-bold border border-indigo-200 flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                      {m.name}
                      <button
                        onClick={() => handleRemoveAssignment(m.user_id)}
                        className="p-0.5 text-indigo-400 hover:text-red-600 ml-1"
                        title="Remove member"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400 italic">No members assigned yet.</span>
                )}
              </div>

              {/* Add Assignee Dropdown */}
              <form onSubmit={handleAssignMember} className="flex items-center gap-2 pt-1">
                <select
                  value={assignMemberId}
                  onChange={(e) => setAssignMemberId(e.target.value)}
                  className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Assign another member...</option>
                  {members.map((m) => (
                    <option key={m.userId || m.user_id || m.id} value={m.userId || m.user_id || m.id}>{m.name}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!assignMemberId}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors disabled:opacity-40"
                >
                  Assign
                </button>
              </form>
            </div>

            {/* Task Discussion & Comments Section */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                Comments & Discussion ({selectedTask.comments?.length || 0})
              </h4>

              {/* Comments Feed */}
              <div className="space-y-2.5 max-h-48 overflow-y-auto">
                {!selectedTask.comments || selectedTask.comments.length === 0 ? (
                  <div className="text-xs text-slate-400 italic py-2">No comments posted yet.</div>
                ) : (
                  selectedTask.comments.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-bold text-slate-900">{c.user_name}</span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(c.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{c.comment}</p>
                      </div>

                      <button
                        onClick={() => handleDeleteComment(c.id)}
                        className="p-1 text-slate-300 hover:text-red-600"
                        title="Delete Comment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Add Comment Input */}
              <form onSubmit={handleAddComment} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Write a comment or status update..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={submittingComment || !newComment.trim()}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors disabled:opacity-40 flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" />
                  Post
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: CREATE / EDIT REMINDER                                      */}
      {/* ==================================================================== */}
      {showReminderModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingReminder ? 'Edit Reminder' : 'New Household Reminder'}
              </h3>
              <button onClick={() => setShowReminderModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {remError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200">
                {remError}
              </div>
            )}

            <form onSubmit={handleSaveReminder} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Reminder Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Put recycling bins out by the curb"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Time (Optional)</label>
                  <input
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Link to Task (Optional)</label>
                <select
                  value={remTaskId}
                  onChange={(e) => setRemTaskId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="">Standalone Reminder (No Task Linked)</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes / Instructions</label>
                <textarea
                  rows={2}
                  placeholder="Additional context or checklist items..."
                  value={remNotes}
                  onChange={(e) => setRemNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowReminderModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={remSubmitting}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50"
                >
                  {remSubmitting ? 'Saving...' : editingReminder ? 'Save Changes' : 'Create Reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
