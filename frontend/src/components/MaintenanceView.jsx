import React, { useState, useEffect } from 'react';
import { maintenanceApi, applianceApi, householdApi } from '../services/api.js';
import {
  Wrench,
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
  Repeat,
  ChevronRight,
  RefreshCw,
  Phone,
  Mail,
  MapPin,
  FileText,
  DollarSign,
  Briefcase,
  PlayCircle,
  PauseCircle,
  Check,
  ShieldCheck,
  Building,
  Info,
  CheckCheck,
  LayoutGrid,
  List,
  CalendarDays,
  ChevronLeft
} from 'lucide-react';

export default function MaintenanceView({ householdId, userRole, isAdminOrOwner, defaultTab }) {
  // Navigation tabs: 'dashboard' | 'tasks' | 'schedules' | 'repairs' | 'providers'
  const [activeTab, setActiveTab] = useState(defaultTab || 'dashboard');

  useEffect(() => {
    if (defaultTab) setActiveTab(defaultTab);
  }, [defaultTab]);

  // Shared Reference Data
  const [appliances, setAppliances] = useState([]);
  const [members, setMembers] = useState([]);

  // ==========================================================================
  // DASHBOARD STATE
  // ==========================================================================
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  // ==========================================================================
  // MAINTENANCE TASKS STATE
  // ==========================================================================
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskStatusFilter, setTaskStatusFilter] = useState('');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('');
  const [taskApplianceFilter, setTaskApplianceFilter] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskViewMode, setTaskViewMode] = useState('list'); // 'list' | 'calendar'
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [repairViewMode, setRepairViewMode] = useState('kanban'); // 'kanban' | 'list'
  const [draggingRepairId, setDraggingRepairId] = useState(null);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  // Task Form State
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskType, setTaskType] = useState('routine');
  const [taskScheduledDate, setTaskScheduledDate] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');
  const [taskApplianceId, setTaskApplianceId] = useState('');
  const [taskAssignedTo, setTaskAssignedTo] = useState('');
  const [taskSubmitting, setTaskSubmitting] = useState(false);
  const [taskError, setTaskError] = useState('');

  // ==========================================================================
  // MAINTENANCE SCHEDULES STATE
  // ==========================================================================
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);

  // Schedule Form State
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [scheduleDescription, setScheduleDescription] = useState('');
  const [scheduleApplianceId, setScheduleApplianceId] = useState('');
  const [scheduleFrequency, setScheduleFrequency] = useState('monthly');
  const [scheduleIntervalVal, setScheduleIntervalVal] = useState('1');
  const [scheduleIntervalUnit, setScheduleIntervalUnit] = useState('months');
  const [scheduleStartDate, setScheduleStartDate] = useState('');
  const [scheduleNextDueDate, setScheduleNextDueDate] = useState('');
  const [scheduleEndDate, setScheduleEndDate] = useState('');
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);
  const [scheduleError, setScheduleError] = useState('');

  // ==========================================================================
  // SERVICE PROVIDERS STATE
  // ==========================================================
  const [providers, setProviders] = useState([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [providerSearch, setProviderSearch] = useState('');
  const [providerTypeFilter, setProviderTypeFilter] = useState('');
  const [showProviderModal, setShowProviderModal] = useState(false);
  const [editingProvider, setEditingProvider] = useState(null);

  // Provider Form State
  const [provName, setProvName] = useState('');
  const [provBusiness, setProvBusiness] = useState('');
  const [provPhone, setProvPhone] = useState('');
  const [provEmail, setProvEmail] = useState('');
  const [provType, setProvType] = useState('General Contractor');
  const [provAddress, setProvAddress] = useState('');
  const [provNotes, setProvNotes] = useState('');
  const [provSubmitting, setProvSubmitting] = useState(false);
  const [provError, setProvError] = useState('');

  // ==========================================================================
  // REPAIR REQUESTS & QUOTATIONS STATE
  // ==========================================================================
  const [repairs, setRepairs] = useState([]);
  const [loadingRepairs, setLoadingRepairs] = useState(false);
  const [repairStatusFilter, setRepairStatusFilter] = useState('');
  const [repairPriorityFilter, setRepairPriorityFilter] = useState('');
  const [repairSearch, setRepairSearch] = useState('');
  const [showRepairModal, setShowRepairModal] = useState(false);
  const [editingRepair, setEditingRepair] = useState(null);

  // Selected repair for details & quotation comparison drawer/modal
  const [selectedRepair, setSelectedRepair] = useState(null);
  const [repairQuotes, setRepairQuotes] = useState([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);

  // Repair Form State
  const [repTitle, setRepTitle] = useState('');
  const [repDescription, setRepDescription] = useState('');
  const [repIssueType, setRepIssueType] = useState('noise');
  const [repPriority, setRepPriority] = useState('medium');
  const [repApplianceId, setRepApplianceId] = useState('');
  const [repProviderId, setRepProviderId] = useState('');
  const [repEstimatedCost, setRepEstimatedCost] = useState('');
  const [repReportedDate, setRepReportedDate] = useState('');
  const [repSubmitting, setRepSubmitting] = useState(false);
  const [repError, setRepError] = useState('');

  // Complete Repair Form State
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [completeActualCost, setCompleteActualCost] = useState('');
  const [completeDate, setCompleteDate] = useState('');
  const [completingRepair, setCompletingRepair] = useState(false);

  // Quote Form State
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [quoteProviderId, setQuoteProviderId] = useState('');
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteDays, setQuoteDays] = useState('');
  const [quoteValidity, setQuoteValidity] = useState('');
  const [quoteDescription, setQuoteDescription] = useState('');
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  // Global action message
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });

  // --------------------------------------------------------------------------
  // INITIAL DATA LOADING
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (householdId) {
      loadReferenceData();
      loadSummary();
    } else {
      setLoadingSummary(false);
      setLoadingTasks(false);
      setLoadingSchedules(false);
      setLoadingRepairs(false);
      setLoadingProviders(false);
    }
  }, [householdId]);

  useEffect(() => {
    if (householdId) {
      if (activeTab === 'dashboard') loadSummary();
      else if (activeTab === 'tasks') loadTasks();
      else if (activeTab === 'schedules') loadSchedules();
      else if (activeTab === 'repairs') loadRepairs();
      else if (activeTab === 'providers') loadProviders();
    } else {
      setLoadingSummary(false);
      setLoadingTasks(false);
      setLoadingSchedules(false);
      setLoadingRepairs(false);
      setLoadingProviders(false);
    }
  }, [activeTab, householdId, taskStatusFilter, taskPriorityFilter, taskApplianceFilter, repairStatusFilter, repairPriorityFilter, providerTypeFilter]);

  const loadReferenceData = async () => {
    try {
      const [appRes, memRes] = await Promise.all([
        applianceApi.getAppliances(householdId, { limit: 100 }),
        householdApi.getMembers(householdId)
      ]);
      if (appRes.success) setAppliances(appRes.data || []);
      if (memRes.success) setMembers(memRes.data || []);
    } catch (err) {
      console.error('Failed to load reference data:', err);
    }
  };

  const loadSummary = async () => {
    try {
      setLoadingSummary(true);
      const res = await maintenanceApi.getSummary(householdId);
      if (res.success) setSummary(res.data);
    } catch (err) {
      console.error('Failed to load maintenance summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  };

  const loadTasks = async () => {
    try {
      setLoadingTasks(true);
      const params = {};
      if (taskStatusFilter) params.status = taskStatusFilter;
      if (taskPriorityFilter) params.priority = taskPriorityFilter;
      if (taskApplianceFilter) params.appliance_id = taskApplianceFilter;
      if (taskSearch) params.search = taskSearch;

      const res = await maintenanceApi.listTasks(householdId, params);
      if (res.success) setTasks(res.data || []);
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoadingTasks(false);
    }
  };

  const loadSchedules = async () => {
    try {
      setLoadingSchedules(true);
      const res = await maintenanceApi.listSchedules(householdId);
      if (res.success) setSchedules(res.data || []);
    } catch (err) {
      console.error('Failed to load schedules:', err);
    } finally {
      setLoadingSchedules(false);
    }
  };

  const loadProviders = async () => {
    try {
      setLoadingProviders(true);
      const params = {};
      if (providerTypeFilter) params.service_type = providerTypeFilter;
      if (providerSearch) params.search = providerSearch;
      const res = await maintenanceApi.listProviders(householdId, params);
      if (res.success) setProviders(res.data || []);
    } catch (err) {
      console.error('Failed to load providers:', err);
    } finally {
      setLoadingProviders(false);
    }
  };

  const loadRepairs = async () => {
    try {
      setLoadingRepairs(true);
      const params = {};
      if (repairStatusFilter) params.status = repairStatusFilter;
      if (repairPriorityFilter) params.priority = repairPriorityFilter;
      if (repairSearch) params.search = repairSearch;
      const res = await maintenanceApi.listRepairs(householdId, params);
      if (res.success) setRepairs(res.data || []);
    } catch (err) {
      console.error('Failed to load repairs:', err);
    } finally {
      setLoadingRepairs(false);
    }
  };

  const loadRepairDetailsAndQuotes = async (repairId) => {
    try {
      setLoadingQuotes(true);
      const [repairRes, quotesRes] = await Promise.all([
        maintenanceApi.getRepair(householdId, repairId),
        maintenanceApi.listQuotes(householdId, repairId)
      ]);
      if (repairRes.success) setSelectedRepair(repairRes.data);
      if (quotesRes.success) setRepairQuotes(quotesRes.data || []);
    } catch (err) {
      console.error('Failed to load repair details and quotes:', err);
    } finally {
      setLoadingQuotes(false);
    }
  };

  const showFlash = (type, text) => {
    setActionMessage({ type, text });
    setTimeout(() => setActionMessage({ type: '', text: '' }), 4000);
  };

  // --------------------------------------------------------------------------
  // TASK ACTIONS
  // --------------------------------------------------------------------------
  const handleSaveTask = async (e) => {
    e.preventDefault();
    setTaskError('');
    setTaskSubmitting(true);
    try {
      const payload = {
        title: taskTitle.trim(),
        description: taskDescription.trim() || null,
        maintenance_type: taskType,
        scheduled_date: taskScheduledDate,
        priority: taskPriority,
        appliance_id: taskApplianceId || null,
        assigned_to: taskAssignedTo || null
      };

      if (editingTask) {
        await maintenanceApi.updateTask(householdId, editingTask.id, payload);
        showFlash('success', 'Maintenance task updated successfully');
      } else {
        await maintenanceApi.createTask(householdId, payload);
        showFlash('success', 'Maintenance task created successfully');
      }
      setShowTaskModal(false);
      setEditingTask(null);
      loadTasks();
      loadSummary();
    } catch (err) {
      setTaskError(err.message || 'Failed to save maintenance task');
    } finally {
      setTaskSubmitting(false);
    }
  };

  const handleUpdateTaskStatus = async (taskId, newStatus) => {
    try {
      await maintenanceApi.updateTask(householdId, taskId, { status: newStatus });
      showFlash('success', `Task marked as ${newStatus}`);
      loadTasks();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to update task status');
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this maintenance task?')) return;
    try {
      await maintenanceApi.deleteTask(householdId, taskId);
      showFlash('success', 'Maintenance task deleted');
      loadTasks();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to delete task');
    }
  };

  // --------------------------------------------------------------------------
  // SCHEDULE ACTIONS
  // --------------------------------------------------------------------------
  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    setScheduleError('');
    setScheduleSubmitting(true);
    try {
      const payload = {
        title: scheduleTitle.trim(),
        description: scheduleDescription.trim() || null,
        appliance_id: scheduleApplianceId || null,
        frequency: scheduleFrequency,
        interval_value: scheduleFrequency === 'custom' ? parseInt(scheduleIntervalVal, 10) : null,
        interval_unit: scheduleFrequency === 'custom' ? scheduleIntervalUnit : null,
        start_date: scheduleStartDate,
        next_due_date: scheduleNextDueDate || scheduleStartDate,
        end_date: scheduleEndDate || null
      };

      if (editingSchedule) {
        await maintenanceApi.updateSchedule(householdId, editingSchedule.id, payload);
        showFlash('success', 'Schedule updated successfully');
      } else {
        await maintenanceApi.createSchedule(householdId, payload);
        showFlash('success', 'Recurring maintenance schedule created');
      }
      setShowScheduleModal(false);
      setEditingSchedule(null);
      loadSchedules();
      loadSummary();
    } catch (err) {
      setScheduleError(err.message || 'Failed to save schedule');
    } finally {
      setScheduleSubmitting(false);
    }
  };

  const handleToggleSchedule = async (schedule) => {
    try {
      const nextState = !schedule.is_active;
      await maintenanceApi.updateScheduleStatus(householdId, schedule.id, nextState);
      showFlash('success', `Schedule ${nextState ? 'activated' : 'paused'}`);
      loadSchedules();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to update schedule status');
    }
  };

  const handleGenerateNextTask = async (scheduleId) => {
    try {
      const res = await maintenanceApi.generateNextTask(householdId, scheduleId);
      if (res.success) {
        showFlash('success', 'Task generated successfully and next due date advanced!');
        loadSchedules();
        loadTasks();
        loadSummary();
      }
    } catch (err) {
      alert(err.message || 'Failed to generate task');
    }
  };

  // --------------------------------------------------------------------------
  // SERVICE PROVIDER ACTIONS
  // --------------------------------------------------------------------------
  const handleSaveProvider = async (e) => {
    e.preventDefault();
    setProvError('');
    setProvSubmitting(true);
    try {
      const payload = {
        name: provName.trim(),
        business_name: provBusiness.trim() || null,
        phone: provPhone.trim() || null,
        email: provEmail.trim() || null,
        service_type: provType.trim(),
        address: provAddress.trim() || null,
        notes: provNotes.trim() || null
      };

      if (editingProvider) {
        await maintenanceApi.updateProvider(householdId, editingProvider.id, payload);
        showFlash('success', 'Service provider updated successfully');
      } else {
        await maintenanceApi.createProvider(householdId, payload);
        showFlash('success', 'Service provider added successfully');
      }
      setShowProviderModal(false);
      setEditingProvider(null);
      loadProviders();
      loadSummary();
    } catch (err) {
      setProvError(err.message || 'Failed to save provider');
    } finally {
      setProvSubmitting(false);
    }
  };

  const handleDeleteProvider = async (providerId) => {
    if (!window.confirm('Delete this service provider? This cannot be undone.')) return;
    try {
      await maintenanceApi.deleteProvider(householdId, providerId);
      showFlash('success', 'Service provider deleted');
      loadProviders();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to delete service provider');
    }
  };

  // --------------------------------------------------------------------------
  // REPAIR ACTIONS & QUOTATION COMPARISON
  // --------------------------------------------------------------------------
  const handleSaveRepair = async (e) => {
    e.preventDefault();
    setRepError('');
    setRepSubmitting(true);
    try {
      const payload = {
        title: repTitle.trim(),
        description: repDescription.trim() || null,
        issue_type: repIssueType,
        priority: repPriority,
        reported_date: repReportedDate || new Date().toISOString().split('T')[0],
        appliance_id: repApplianceId || null,
        service_provider_id: repProviderId || null,
        estimated_cost: repEstimatedCost || null
      };

      if (editingRepair) {
        await maintenanceApi.updateRepair(householdId, editingRepair.id, payload);
        showFlash('success', 'Repair request updated');
      } else {
        await maintenanceApi.createRepair(householdId, payload);
        showFlash('success', 'Repair request reported successfully');
      }
      setShowRepairModal(false);
      setEditingRepair(null);
      loadRepairs();
      loadSummary();
    } catch (err) {
      setRepError(err.message || 'Failed to save repair request');
    } finally {
      setRepSubmitting(false);
    }
  };

  const handleCompleteRepair = async (e) => {
    e.preventDefault();
    if (!selectedRepair) return;
    setCompletingRepair(true);
    try {
      await maintenanceApi.updateRepair(householdId, selectedRepair.id, {
        status: 'completed',
        actual_cost: completeActualCost || null,
        completed_date: completeDate || new Date().toISOString().split('T')[0]
      });
      showFlash('success', 'Repair marked as completed!');
      setShowCompleteModal(false);
      loadRepairDetailsAndQuotes(selectedRepair.id);
      loadRepairs();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to complete repair');
    } finally {
      setCompletingRepair(false);
    }
  };

  const handleSyncToServiceHistory = async (repairId) => {
    try {
      const res = await maintenanceApi.syncServiceHistory(householdId, repairId);
      if (res.success) {
        showFlash('success', 'Repair work successfully recorded to appliance service history!');
        if (selectedRepair && selectedRepair.id === repairId) {
          loadRepairDetailsAndQuotes(repairId);
        }
        loadRepairs();
      }
    } catch (err) {
      alert(err.message || 'Failed to record to service history');
    }
  };

  const handleMoveRepairStatus = async (repair, targetStatus) => {
    if (repair.status === targetStatus) return;

    const allowed = {
      'open': ['assigned', 'cancelled'],
      'assigned': ['open', 'quoted', 'in_progress', 'cancelled'],
      'quoted': ['assigned', 'approved', 'cancelled'],
      'approved': ['quoted', 'in_progress', 'cancelled'],
      'in_progress': ['approved', 'completed', 'cancelled'],
      'completed': [],
      'cancelled': ['open']
    };

    if (!allowed[repair.status]?.includes(targetStatus)) {
      alert(`Cannot transition repair from "${repair.status}" to "${targetStatus}". Allowed next steps: ${allowed[repair.status]?.join(', ') || 'None'}`);
      return;
    }

    if (targetStatus === 'completed') {
      setSelectedRepair(repair);
      setCompleteActualCost(repair.estimated_cost || '');
      setCompleteDate(new Date().toISOString().split('T')[0]);
      setShowCompleteModal(true);
      return;
    }

    try {
      await maintenanceApi.updateRepair(householdId, repair.id, { status: targetStatus });
      showFlash('success', `Repair moved to ${targetStatus.replace('_', ' ')}`);
      loadRepairs();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to update repair status');
    }
  };

  const handleAddQuote = async (e) => {
    e.preventDefault();
    if (!selectedRepair) return;
    setQuoteError('');
    setQuoteSubmitting(true);
    try {
      await maintenanceApi.createQuote(householdId, selectedRepair.id, {
        service_provider_id: quoteProviderId,
        amount: quoteAmount,
        currency: selectedRepair.currency || 'INR',
        description: quoteDescription.trim() || null,
        estimated_completion_days: quoteDays ? parseInt(quoteDays, 10) : null,
        validity_date: quoteValidity || null
      });
      showFlash('success', 'Quotation added to repair request');
      setShowQuoteModal(false);
      setQuoteProviderId('');
      setQuoteAmount('');
      setQuoteDays('');
      setQuoteValidity('');
      setQuoteDescription('');
      loadRepairDetailsAndQuotes(selectedRepair.id);
      loadRepairs();
    } catch (err) {
      setQuoteError(err.message || 'Failed to add quotation');
    } finally {
      setQuoteSubmitting(false);
    }
  };

  const handleSelectQuote = async (quote) => {
    if (!window.confirm(`Select quotation of ${quote.currency} ${parseFloat(quote.amount).toLocaleString('en-IN')} from ${quote.provider_name}? Other alternative quotations will be rejected and this repair will be approved.`)) {
      return;
    }
    try {
      await maintenanceApi.selectQuote(householdId, selectedRepair.id, quote.id);
      showFlash('success', `Quotation from ${quote.provider_name} selected & repair approved!`);
      loadRepairDetailsAndQuotes(selectedRepair.id);
      loadRepairs();
      loadSummary();
    } catch (err) {
      alert(err.message || 'Failed to select quotation');
    }
  };

  const handleDeleteQuote = async (quoteId) => {
    if (!window.confirm('Delete this quotation?')) return;
    try {
      await maintenanceApi.deleteQuote(householdId, selectedRepair.id, quoteId);
      showFlash('success', 'Quotation removed');
      loadRepairDetailsAndQuotes(selectedRepair.id);
      loadRepairs();
    } catch (err) {
      alert(err.message || 'Failed to delete quotation');
    }
  };

  // --------------------------------------------------------------------------
  // RENDER HELPERS
  // --------------------------------------------------------------------------
  const getPriorityBadge = (priority) => {
    switch (priority?.toLowerCase()) {
      case 'urgent':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-red-100 text-red-800 border border-red-200">Urgent</span>;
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
      case 'approved':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> Approved</span>;
      case 'quoted':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1"><FileText className="w-3 h-3" /> Quoted</span>;
      case 'assigned':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-200 flex items-center gap-1"><Briefcase className="w-3 h-3" /> Assigned</span>;
      case 'cancelled':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Cancelled</span>;
      case 'open':
      case 'pending':
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Pending</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Flash Notification */}
      {actionMessage.text && (
        <div className={`p-4 rounded-xl flex items-center gap-3 text-xs font-semibold shadow-sm transition-all ${
          actionMessage.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'
        }`}>
          {actionMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />}
          <span>{actionMessage.text}</span>
        </div>
      )}

      {/* Navigation Sub-Tabs Bar */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'dashboard'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            Dashboard
          </button>

          <button
            onClick={() => setActiveTab('tasks')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'tasks'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Maintenance Tasks
            {summary?.metrics?.overdueTasksCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px]">
                {summary.metrics.overdueTasksCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('schedules')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'schedules'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            Recurring Schedules
          </button>

          <button
            onClick={() => setActiveTab('repairs')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'repairs'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Repairs & Quotes
            {summary?.metrics?.openRepairsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px]">
                {summary.metrics.openRepairsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('providers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'providers'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            Service Providers
          </button>
        </div>

        {/* Tab-Specific Action Buttons */}
        <div className="flex items-center gap-2">
          {activeTab === 'tasks' && isAdminOrOwner && (
            <button
              onClick={() => {
                setEditingTask(null);
                setTaskTitle('');
                setTaskDescription('');
                setTaskType('routine');
                setTaskScheduledDate(new Date().toISOString().split('T')[0]);
                setTaskPriority('medium');
                setTaskApplianceId('');
                setTaskAssignedTo('');
                setShowTaskModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              New Task
            </button>
          )}

          {activeTab === 'schedules' && isAdminOrOwner && (
            <button
              onClick={() => {
                setEditingSchedule(null);
                setScheduleTitle('');
                setScheduleDescription('');
                setScheduleApplianceId('');
                setScheduleFrequency('monthly');
                setScheduleIntervalVal('1');
                setScheduleIntervalUnit('months');
                setScheduleStartDate(new Date().toISOString().split('T')[0]);
                setScheduleNextDueDate(new Date().toISOString().split('T')[0]);
                setScheduleEndDate('');
                setShowScheduleModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              New Schedule
            </button>
          )}

          {activeTab === 'repairs' && (
            <button
              onClick={() => {
                setEditingRepair(null);
                setRepTitle('');
                setRepDescription('');
                setRepIssueType('noise');
                setRepPriority('medium');
                setRepApplianceId('');
                setRepProviderId('');
                setRepEstimatedCost('');
                setRepReportedDate(new Date().toISOString().split('T')[0]);
                setShowRepairModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              Report Repair
            </button>
          )}

          {activeTab === 'providers' && isAdminOrOwner && (
            <button
              onClick={() => {
                setEditingProvider(null);
                setProvName('');
                setProvBusiness('');
                setProvPhone('');
                setProvEmail('');
                setProvType('Electrician');
                setProvAddress('');
                setProvNotes('');
                setShowProviderModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Provider
            </button>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 1. DASHBOARD VIEW                                                    */}
      {/* ==================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* KPI Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Overdue Tasks</span>
              <div className={`text-2xl font-black mt-1 ${summary?.metrics?.overdueTasksCount > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                {summary?.metrics?.overdueTasksCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Immediate action</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Upcoming Tasks</span>
              <div className="text-2xl font-black text-blue-600 mt-1">
                {summary?.metrics?.upcomingTasksCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Scheduled routine</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Open Repairs</span>
              <div className="text-2xl font-black text-amber-600 mt-1">
                {summary?.metrics?.openRepairsCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Reported issues</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">In Progress</span>
              <div className="text-2xl font-black text-indigo-600 mt-1">
                {summary?.metrics?.inProgressRepairsCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Active repair work</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Active Schedules</span>
              <div className="text-2xl font-black text-slate-800 mt-1">
                {summary?.metrics?.activeSchedulesCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Recurring maintenance</span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Service Providers</span>
              <div className="text-2xl font-black text-slate-800 mt-1">
                {summary?.metrics?.totalProvidersCount || 0}
              </div>
              <span className="text-[10px] text-slate-500">Trusted contacts</span>
            </div>
          </div>

          {/* Overdue Urgent Alert Banner */}
          {summary?.metrics?.overdueTasksCount > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 sm:p-5 flex items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-red-900">
                    {summary.metrics.overdueTasksCount} Maintenance Task(s) Overdue
                  </h4>
                  <p className="text-[11px] text-red-700 mt-0.5">
                    Tasks have passed their scheduled date and require immediate household attention.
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
                View Overdue Tasks
              </button>
            </div>
          )}

          {/* Two-Column Overview: Upcoming Maintenance Timeline & Open Repairs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Upcoming Tasks Timeline */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  Upcoming Maintenance Timeline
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
                  No upcoming maintenance tasks scheduled.
                </div>
              ) : (
                <div className="space-y-3">
                  {summary.upcomingTasks.map((t) => (
                    <div key={t.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-4 hover:border-slate-300 transition-all">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{t.title}</span>
                          {getPriorityBadge(t.priority)}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {new Date(t.scheduled_date).toLocaleDateString()}
                          </span>
                          {t.appliance_name && (
                            <span className="flex items-center gap-1 font-medium text-slate-700">
                              <Wrench className="w-3 h-3 text-blue-500" />
                              {t.appliance_name}
                            </span>
                          )}
                          {t.assigned_to_name && (
                            <span className="flex items-center gap-1 text-slate-600">
                              <Users className="w-3 h-3 text-indigo-500" />
                              {t.assigned_to_name}
                            </span>
                          )}
                        </div>
                      </div>

                      {isAdminOrOwner && (
                        <button
                          onClick={() => handleUpdateTaskStatus(t.id, 'completed')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold border border-emerald-200 transition-colors whitespace-nowrap flex items-center gap-1"
                          title="Mark Completed"
                        >
                          <Check className="w-3 h-3" />
                          Done
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active & Open Repairs */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Active Household Repairs
                </h3>
                <button
                  onClick={() => setActiveTab('repairs')}
                  className="text-xs font-bold text-amber-600 hover:text-amber-700"
                >
                  Manage Repairs &rarr;
                </button>
              </div>

              {!summary?.openRepairs || summary.openRepairs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No open repair issues reported. All appliances running smoothly!
                </div>
              ) : (
                <div className="space-y-3">
                  {summary.openRepairs.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => {
                        loadRepairDetailsAndQuotes(r.id);
                        setActiveTab('repairs');
                      }}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-4 hover:border-slate-300 transition-all cursor-pointer"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{r.title}</span>
                          {getPriorityBadge(r.priority)}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                          <span>Reported: {new Date(r.reported_date).toLocaleDateString()}</span>
                          {r.appliance_name ? (
                            <span className="text-slate-700 font-medium">{r.appliance_name}</span>
                          ) : (
                            <span className="text-slate-400 italic">Home-level</span>
                          )}
                          {r.quotes_count > 0 && (
                            <span className="text-purple-600 font-bold">{r.quotes_count} Quote(s)</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {getStatusBadge(r.status)}
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. MAINTENANCE TASKS PAGE                                            */}
      {/* ==================================================================== */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[200px] flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search maintenance tasks..."
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadTasks()}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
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
                onChange={(e) => setTaskPriorityFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                value={taskApplianceFilter}
                onChange={(e) => setTaskApplianceFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Appliances</option>
                {appliances.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setTaskViewMode('list')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    taskViewMode === 'list'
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
                  onClick={() => setTaskViewMode('calendar')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    taskViewMode === 'calendar'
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
                      <div key={`maint-empty-${i}`} className="bg-slate-50/50 min-h-[90px] p-2 text-slate-300" />
                    );
                  }

                  for (let d = 1; d <= daysInMonth; d++) {
                    const mStr = String(month + 1).padStart(2, '0');
                    const dStr = String(d).padStart(2, '0');
                    const dateStr = `${year}-${mStr}-${dStr}`;
                    const dayTasks = tasks.filter(t => t.scheduled_date && t.scheduled_date.split('T')[0] === dateStr);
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
                              onClick={() => handleOpenEditTask(t)}
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded truncate cursor-pointer transition-colors ${
                                t.status === 'completed'
                                  ? 'bg-emerald-100 text-emerald-800 line-through'
                                  : t.priority === 'urgent' || t.priority === 'high'
                                  ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                                  : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              }`}
                              title={`${t.title} ${t.appliance_name ? `(${t.appliance_name})` : ''}`}
                            >
                              🔧 {t.title}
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
              <div className="py-16 text-center text-xs text-slate-400">Loading tasks...</div>
            ) : tasks.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                No maintenance tasks found matching filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3.5 px-4">Task Details</th>
                      <th className="py-3.5 px-4">Appliance</th>
                      <th className="py-3.5 px-4">Scheduled Date</th>
                      <th className="py-3.5 px-4">Priority</th>
                      <th className="py-3.5 px-4">Assigned Member</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tasks.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{t.title}</div>
                          {t.description && (
                            <div className="text-[11px] text-slate-500 truncate max-w-xs">{t.description}</div>
                          )}
                          <span className="text-[10px] text-slate-400 capitalize">{t.maintenance_type}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          {t.appliance_name ? (
                            <div>
                              <div className="font-semibold text-slate-800">{t.appliance_name}</div>
                              {t.appliance_brand && (
                                <div className="text-[10px] text-slate-400">{t.appliance_brand}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">General Home</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-700">
                            {new Date(t.scheduled_date).toLocaleDateString()}
                          </div>
                          {t.is_overdue && (
                            <span className="text-[10px] font-bold text-red-600 flex items-center gap-0.5">
                              <AlertTriangle className="w-3 h-3" /> Overdue
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">{getPriorityBadge(t.priority)}</td>
                        <td className="py-3.5 px-4">
                          {t.assigned_to_name ? (
                            <span className="font-semibold text-slate-800 flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-indigo-500" />
                              {t.assigned_to_name}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">{getStatusBadge(t.status)}</td>
                        <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                          {isAdminOrOwner && (
                            <>
                              {t.status !== 'completed' && (
                                <button
                                  onClick={() => handleUpdateTaskStatus(t.id, 'completed')}
                                  className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                                >
                                  Complete
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setEditingTask(t);
                                  setTaskTitle(t.title);
                                  setTaskDescription(t.description || '');
                                  setTaskType(t.maintenance_type || 'routine');
                                  setTaskScheduledDate(new Date(t.scheduled_date).toISOString().split('T')[0]);
                                  setTaskPriority(t.priority);
                                  setTaskApplianceId(t.appliance_id || '');
                                  setTaskAssignedTo(t.assigned_to || '');
                                  setShowTaskModal(true);
                                }}
                                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteTask(t.id)}
                                className="text-xs font-semibold text-red-600 hover:text-red-700"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 3. RECURRING MAINTENANCE SCHEDULES PAGE                             */}
      {/* ==================================================================== */}
      {activeTab === 'schedules' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recurring Maintenance Routines</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Automate periodic filter changes, water purifier servicing, AC overhauls and recurring inspections.
              </p>
            </div>
            <button
              onClick={loadSchedules}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {loadingSchedules ? (
              <div className="col-span-full py-16 text-center text-xs text-slate-400">Loading schedules...</div>
            ) : schedules.length === 0 ? (
              <div className="col-span-full py-16 text-center text-xs text-slate-400">
                No recurring maintenance schedules configured yet.
              </div>
            ) : (
              schedules.map((s) => (
                <div
                  key={s.id}
                  className={`bg-white rounded-2xl p-5 border transition-all flex flex-col justify-between ${
                    s.is_active ? 'border-slate-200 shadow-sm' : 'border-slate-200 bg-slate-50/50 opacity-75'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        s.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                      }`}>
                        {s.is_active ? 'Active Schedule' : 'Paused'}
                      </span>
                      <span className="text-[11px] font-extrabold text-blue-600 uppercase">
                        {s.frequency === 'custom' ? `Every ${s.interval_value} ${s.interval_unit}` : s.frequency.replace('_', ' ')}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">{s.title}</h4>
                    {s.description && (
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{s.description}</p>
                    )}

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Appliance:</span>
                        <span className="font-semibold text-slate-800">{s.appliance_name || 'Home-Level'}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Next Due Date:</span>
                        <span className="font-bold text-blue-700">{new Date(s.next_due_date).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Tasks Generated:</span>
                        <span className="font-semibold text-slate-800">{s.generated_tasks_count || 0}</span>
                      </div>
                    </div>
                  </div>

                  {isAdminOrOwner && (
                    <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => handleGenerateNextTask(s.id)}
                        disabled={!s.is_active}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-colors disabled:opacity-40 flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Generate Task
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleToggleSchedule(s)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                          title={s.is_active ? 'Pause Schedule' : 'Activate Schedule'}
                        >
                          {s.is_active ? <PauseCircle className="w-4 h-4 text-amber-600" /> : <PlayCircle className="w-4 h-4 text-emerald-600" />}
                        </button>
                        <button
                          onClick={() => {
                            setEditingSchedule(s);
                            setScheduleTitle(s.title);
                            setScheduleDescription(s.description || '');
                            setScheduleApplianceId(s.appliance_id || '');
                            setScheduleFrequency(s.frequency);
                            setScheduleIntervalVal(s.interval_value || '1');
                            setScheduleIntervalUnit(s.interval_unit || 'months');
                            setScheduleStartDate(new Date(s.start_date).toISOString().split('T')[0]);
                            setScheduleNextDueDate(new Date(s.next_due_date).toISOString().split('T')[0]);
                            setScheduleEndDate(s.end_date ? new Date(s.end_date).toISOString().split('T')[0] : '');
                            setShowScheduleModal(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Edit Schedule"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 4. REPAIR REQUESTS & QUOTATIONS PAGE                                 */}
      {/* ==================================================================== */}
      {activeTab === 'repairs' && (
        <div className="space-y-6">
          {/* Repairs Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[200px] flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search repairs by issue, title..."
                  value={repairSearch}
                  onChange={(e) => setRepairSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadRepairs()}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <select
                value={repairStatusFilter}
                onChange={(e) => setRepairStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="assigned">Assigned</option>
                <option value="quoted">Quoted</option>
                <option value="approved">Approved</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <select
                value={repairPriorityFilter}
                onChange={(e) => setRepairPriorityFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setRepairViewMode('kanban')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    repairViewMode === 'kanban'
                      ? 'bg-white text-amber-600 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="Kanban Board"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Board
                </button>
                <button
                  type="button"
                  onClick={() => setRepairViewMode('list')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    repairViewMode === 'list'
                      ? 'bg-white text-amber-600 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="Table View"
                >
                  <List className="w-3.5 h-3.5" />
                  Table
                </button>
              </div>

              <button
                onClick={loadRepairs}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* VIEW: REPAIRS KANBAN BOARD */}
          {repairViewMode === 'kanban' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              {[
                { id: 'open', title: 'Open', accent: 'border-slate-400', badge: 'bg-slate-100 text-slate-800' },
                { id: 'assigned', title: 'Assigned', accent: 'border-amber-400', badge: 'bg-amber-100 text-amber-800' },
                { id: 'quoted', title: 'Quoted', accent: 'border-purple-400', badge: 'bg-purple-100 text-purple-800' },
                { id: 'approved', title: 'Approved', accent: 'border-indigo-400', badge: 'bg-indigo-100 text-indigo-800' },
                { id: 'in_progress', title: 'In Progress', accent: 'border-blue-500', badge: 'bg-blue-100 text-blue-800' },
                { id: 'completed', title: 'Completed', accent: 'border-emerald-500', badge: 'bg-emerald-100 text-emerald-800' }
              ].map((col) => {
                const colRepairs = repairs.filter(r => r.status === col.id);
                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData('text/plain') || draggingRepairId;
                      const rep = repairs.find(r => r.id === id);
                      if (rep) handleMoveRepairStatus(rep, col.id);
                      setDraggingRepairId(null);
                    }}
                    className={`bg-slate-50/70 rounded-2xl p-3 border border-slate-200 border-t-4 ${col.accent} min-h-[480px] flex flex-col`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">{col.title}</h4>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${col.badge}`}>
                        {colRepairs.length}
                      </span>
                    </div>

                    <div className="space-y-2.5 flex-1 overflow-y-auto">
                      {colRepairs.length === 0 ? (
                        <div className="h-28 border border-dashed border-slate-200 rounded-xl flex items-center justify-center text-[11px] text-slate-400 text-center p-2">
                          Drop here
                        </div>
                      ) : (
                        colRepairs.map((r) => (
                          <div
                            key={r.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', r.id);
                              setDraggingRepairId(r.id);
                            }}
                            onDragEnd={() => setDraggingRepairId(null)}
                            onClick={() => loadRepairDetailsAndQuotes(r.id)}
                            className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs hover:shadow-md transition-all cursor-pointer group"
                          >
                            <div className="flex items-center justify-between gap-1 mb-1.5">
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                r.priority === 'urgent'
                                  ? 'bg-rose-100 text-rose-800'
                                  : r.priority === 'high'
                                  ? 'bg-orange-100 text-orange-800'
                                  : r.priority === 'medium'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}>
                                {r.priority}
                              </span>

                              {r.quotes_count > 0 && (
                                <span className="text-[10px] text-purple-600 font-bold bg-purple-50 px-1 rounded">
                                  {r.quotes_count} quotes
                                </span>
                              )}
                            </div>

                            <h5 className="text-xs font-bold text-slate-900 group-hover:text-amber-600 line-clamp-2">
                              {r.title}
                            </h5>

                            <div className="mt-2 text-[11px] text-slate-500 space-y-0.5">
                              <div className="truncate">
                                🔧 {r.appliance_name || 'Home area'}
                              </div>
                              {r.service_provider_name && (
                                <div className="truncate text-slate-700 font-medium">
                                  👤 {r.service_provider_name}
                                </div>
                              )}
                            </div>

                            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                              <span className="font-bold text-slate-800">
                                {r.actual_cost ? `₹${parseFloat(r.actual_cost).toLocaleString()}` : r.estimated_cost ? `Est ₹${parseFloat(r.estimated_cost).toLocaleString()}` : '—'}
                              </span>
                              <span className="text-amber-600 font-semibold group-hover:translate-x-0.5 transition-transform">
                                Details &rarr;
                              </span>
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

          {/* VIEW: REPAIRS LIST / TABLE */}
          {repairViewMode === 'list' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {loadingRepairs ? (
              <div className="py-16 text-center text-xs text-slate-400">Loading repairs...</div>
            ) : repairs.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                No household repairs found matching criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3.5 px-4">Problem / Issue</th>
                      <th className="py-3.5 px-4">Target Appliance</th>
                      <th className="py-3.5 px-4">Reported</th>
                      <th className="py-3.5 px-4">Assigned Provider</th>
                      <th className="py-3.5 px-4">Priority</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Actual Cost</th>
                      <th className="py-3.5 px-4 text-right">Details & Quotes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {repairs.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{r.title}</div>
                          {r.description && (
                            <div className="text-[11px] text-slate-500 truncate max-w-xs">{r.description}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {r.appliance_name ? (
                            <span className="font-semibold text-slate-800">{r.appliance_name}</span>
                          ) : (
                            <span className="text-slate-400 italic">Home-level Fix</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {new Date(r.reported_date).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-4">
                          {r.service_provider_name ? (
                            <span className="font-semibold text-slate-800">{r.service_provider_name}</span>
                          ) : (
                            <span className="text-slate-400 italic">None</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">{getPriorityBadge(r.priority)}</td>
                        <td className="py-3.5 px-4">{getStatusBadge(r.status)}</td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {r.actual_cost ? (
                            `${r.currency} ${parseFloat(r.actual_cost).toLocaleString('en-IN')}`
                          ) : r.estimated_cost ? (
                            <span className="text-slate-500 text-[11px]">Est. {r.currency} {parseFloat(r.estimated_cost).toLocaleString('en-IN')}</span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => loadRepairDetailsAndQuotes(r.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold text-xs transition-colors"
                          >
                            <span>Manage & Quotes ({r.quotes_count || 0})</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          )}

          {/* Quotation Comparison & Repair Management Drawer / Modal */}
          {selectedRepair && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-bold text-slate-900">{selectedRepair.title}</h3>
                    {getStatusBadge(selectedRepair.status)}
                    {getPriorityBadge(selectedRepair.priority)}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {selectedRepair.description || 'No detailed problem description provided.'}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-slate-500 mt-2">
                    <span>Target: <strong>{selectedRepair.appliance_name || 'General Home Structure'}</strong></span>
                    <span>Reported by: <strong>{selectedRepair.created_by_name}</strong></span>
                    {selectedRepair.service_provider_name && (
                      <span>Assigned Provider: <strong>{selectedRepair.service_provider_name}</strong></span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isAdminOrOwner && selectedRepair.status !== 'completed' && (
                    <button
                      onClick={() => {
                        setCompleteActualCost(selectedRepair.actual_cost || selectedRepair.estimated_cost || '');
                        setCompleteDate(new Date().toISOString().split('T')[0]);
                        setShowCompleteModal(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark Completed
                    </button>
                  )}

                  {/* Appliance Service History Sync Action */}
                  {selectedRepair.appliance_id && selectedRepair.status === 'completed' && (
                    selectedRepair.is_synced_to_service_history ? (
                      <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1">
                        <CheckCheck className="w-4 h-4" /> Added to Service History
                      </span>
                    ) : (
                      isAdminOrOwner && (
                        <button
                          onClick={() => handleSyncToServiceHistory(selectedRepair.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Record to Appliance Service History
                        </button>
                      )
                    )
                  )}

                  <button
                    onClick={() => setSelectedRepair(null)}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Quotations Comparison Section */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <DollarSign className="w-4 h-4 text-purple-600" />
                      Quotation Comparison & Selection
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Compare provider estimates. Selecting a quote locks the rate and automatically approves this repair.
                    </p>
                  </div>

                  {isAdminOrOwner && selectedRepair.status !== 'completed' && (
                    <button
                      onClick={() => setShowQuoteModal(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs border border-purple-200 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Quotation
                    </button>
                  )}
                </div>

                {repairQuotes.length === 0 ? (
                  <div className="p-8 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                    No quotations recorded yet. Add quotations from service providers to compare rates and completion timelines.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {repairQuotes.map((q) => {
                      const isSelected = q.status === 'selected';
                      const isRejected = q.status === 'rejected';

                      return (
                        <div
                          key={q.id}
                          className={`p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                            isSelected
                              ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                              : isRejected
                              ? 'border-slate-200 bg-slate-50/60 opacity-60'
                              : 'border-slate-200 bg-white hover:border-purple-300 shadow-sm'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-bold text-slate-900">{q.provider_name}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                isSelected
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : isRejected
                                  ? 'bg-slate-200 text-slate-700'
                                  : q.is_expired
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-purple-100 text-purple-800'
                              }`}>
                                {q.is_expired ? 'Expired' : q.status}
                              </span>
                            </div>

                            {q.provider_business && (
                              <div className="text-[11px] text-slate-500">{q.provider_business}</div>
                            )}

                            <div className="my-3">
                              <div className="text-xl font-black text-slate-900">
                                {q.currency} {parseFloat(q.amount).toLocaleString('en-IN')}
                              </div>
                              {q.estimated_completion_days && (
                                <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                  <Clock className="w-3 h-3 text-slate-400" />
                                  Estimated: {q.estimated_completion_days} day(s)
                                </div>
                              )}
                            </div>

                            {q.description && (
                              <p className="text-xs text-slate-600 border-t border-slate-100 pt-2 line-clamp-3">
                                {q.description}
                              </p>
                            )}

                            {q.validity_date && (
                              <div className="text-[10px] text-slate-400 mt-2">
                                Valid until: {new Date(q.validity_date).toLocaleDateString()}
                              </div>
                            )}
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                            {isSelected ? (
                              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                Selected Quote
                              </span>
                            ) : (
                              isAdminOrOwner && selectedRepair.status !== 'completed' && !q.is_expired && (
                                <button
                                  onClick={() => handleSelectQuote(q)}
                                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition-colors shadow-sm"
                                >
                                  Select Quotation
                                </button>
                              )
                            )}

                            {isAdminOrOwner && !isSelected && (
                              <button
                                onClick={() => handleDeleteQuote(q.id)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="Delete Quote"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 5. SERVICE PROVIDERS PAGE                                            */}
      {/* ==================================================================== */}
      {activeTab === 'providers' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[200px] flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search providers by name, business, trade..."
                  value={providerSearch}
                  onChange={(e) => setProviderSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadProviders()}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={providerTypeFilter}
                onChange={(e) => setProviderTypeFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs outline-none font-semibold text-slate-700"
              >
                <option value="">All Trades</option>
                <option value="Plumber">Plumber</option>
                <option value="Electrician">Electrician</option>
                <option value="Carpenter">Carpenter</option>
                <option value="Painter">Painter</option>
                <option value="AC Technician">AC Technician</option>
                <option value="Appliance Specialist">Appliance Specialist</option>
                <option value="General Contractor">General Contractor</option>
              </select>
            </div>

            <button
              onClick={loadProviders}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {loadingProviders ? (
              <div className="col-span-full py-16 text-center text-xs text-slate-400">Loading providers...</div>
            ) : providers.length === 0 ? (
              <div className="col-span-full py-16 text-center text-xs text-slate-400">
                No service providers registered. Add electricians, plumbers, and technicians to your directory!
              </div>
            ) : (
              providers.map((p) => (
                <div key={p.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                        {p.service_type}
                      </span>
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <span>{p.active_repairs_count || 0} repairs</span>
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">{p.name}</h4>
                    {p.business_name && (
                      <p className="text-xs text-slate-500 font-medium">{p.business_name}</p>
                    )}

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                      {p.phone && (
                        <div className="flex items-center gap-2 text-slate-700">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{p.phone}</span>
                        </div>
                      )}
                      {p.email && (
                        <div className="flex items-center gap-2 text-slate-700">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>{p.email}</span>
                        </div>
                      )}
                      {p.address && (
                        <div className="flex items-center gap-2 text-slate-500 text-[11px]">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                          <span className="line-clamp-1">{p.address}</span>
                        </div>
                      )}
                      {p.notes && (
                        <p className="text-[11px] text-slate-500 italic line-clamp-2 pt-1">
                          "{p.notes}"
                        </p>
                      )}
                    </div>
                  </div>

                  {isAdminOrOwner && (
                    <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                      <button
                        onClick={() => {
                          setEditingProvider(p);
                          setProvName(p.name);
                          setProvBusiness(p.business_name || '');
                          setProvPhone(p.phone || '');
                          setProvEmail(p.email || '');
                          setProvType(p.service_type);
                          setProvAddress(p.address || '');
                          setProvNotes(p.notes || '');
                          setShowProviderModal(true);
                        }}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteProvider(p.id)}
                        className="text-xs font-semibold text-red-600 hover:text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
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
                {editingTask ? 'Edit Maintenance Task' : 'New Maintenance Task'}
              </h3>
              <button onClick={() => setShowTaskModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {taskError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200">
                {taskError}
              </div>
            )}

            <form onSubmit={handleSaveTask} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. AC Filter Wash & Coil Cleaning"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Scheduled Date *</label>
                  <input
                    type="date"
                    required
                    value={taskScheduledDate}
                    onChange={(e) => setTaskScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Appliance (Optional)</label>
                  <select
                    value={taskApplianceId}
                    onChange={(e) => setTaskApplianceId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">Home-level (No Appliance)</option>
                    {appliances.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Assign Member</label>
                  <select
                    value={taskAssignedTo}
                    onChange={(e) => setTaskAssignedTo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.userId || m.id} value={m.userId || m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description & Checklist</label>
                <textarea
                  rows={3}
                  placeholder="Details, inspection steps, or tools required..."
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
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
                  disabled={taskSubmitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {taskSubmitting ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: CREATE / EDIT SCHEDULE                                      */}
      {/* ==================================================================== */}
      {showScheduleModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingSchedule ? 'Edit Maintenance Schedule' : 'New Recurring Schedule'}
              </h3>
              <button onClick={() => setShowScheduleModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {scheduleError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200">
                {scheduleError}
              </div>
            )}

            <form onSubmit={handleSaveSchedule} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Schedule Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Water Purifier Sediment Filter Change"
                  value={scheduleTitle}
                  onChange={(e) => setScheduleTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Target Appliance</label>
                  <select
                    value={scheduleApplianceId}
                    onChange={(e) => setScheduleApplianceId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">Home-level Routine</option>
                    {appliances.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Frequency *</label>
                  <select
                    value={scheduleFrequency}
                    onChange={(e) => setScheduleFrequency(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly (Every 3 months)</option>
                    <option value="half_yearly">Half Yearly (Every 6 months)</option>
                    <option value="yearly">Yearly</option>
                    <option value="custom">Custom Recurrence</option>
                  </select>
                </div>
              </div>

              {scheduleFrequency === 'custom' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Interval Value</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={scheduleIntervalVal}
                      onChange={(e) => setScheduleIntervalVal(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Interval Unit</label>
                    <select
                      value={scheduleIntervalUnit}
                      onChange={(e) => setScheduleIntervalUnit(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
                    >
                      <option value="days">Days</option>
                      <option value="weeks">Weeks</option>
                      <option value="months">Months</option>
                      <option value="years">Years</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={scheduleStartDate}
                    onChange={(e) => setScheduleStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Next Due Date</label>
                  <input
                    type="date"
                    value={scheduleNextDueDate}
                    onChange={(e) => setScheduleNextDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">End Date (Optional)</label>
                <input
                  type="date"
                  value={scheduleEndDate}
                  onChange={(e) => setScheduleEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Service requirements, contact info, or specifications..."
                  value={scheduleDescription}
                  onChange={(e) => setScheduleDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={scheduleSubmitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {scheduleSubmitting ? 'Saving...' : editingSchedule ? 'Save Changes' : 'Create Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: ADD / EDIT SERVICE PROVIDER                                 */}
      {/* ==================================================================== */}
      {showProviderModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingProvider ? 'Edit Service Provider' : 'Add Service Provider'}
              </h3>
              <button onClick={() => setShowProviderModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {provError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200">
                {provError}
              </div>
            )}

            <form onSubmit={handleSaveProvider} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Contact Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Suresh Kumar"
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Business Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Fast AC & Electricals"
                    value={provBusiness}
                    onChange={(e) => setProvBusiness(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Service Type / Trade *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Electrician, Plumber, Painter"
                    value={provType}
                    onChange={(e) => setProvType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={provPhone}
                    onChange={(e) => setProvPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="contact@service.com"
                  value={provEmail}
                  onChange={(e) => setProvEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Address / Shop Location</label>
                <input
                  type="text"
                  placeholder="e.g. Shop 14, Main Market Road"
                  value={provAddress}
                  onChange={(e) => setProvAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes & Specialties</label>
                <textarea
                  rows={2}
                  placeholder="Brands serviced, emergency hours, pricing info..."
                  value={provNotes}
                  onChange={(e) => setProvNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowProviderModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={provSubmitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {provSubmitting ? 'Saving...' : editingProvider ? 'Save Changes' : 'Add Provider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: REPORT / EDIT REPAIR REQUEST                                */}
      {/* ==================================================================== */}
      {showRepairModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingRepair ? 'Edit Repair Request' : 'Report Household Problem / Repair'}
              </h3>
              <button onClick={() => setShowRepairModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {repError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200">
                {repError}
              </div>
            )}

            <form onSubmit={handleSaveRepair} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Issue Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Washing machine making unusual banging noise"
                  value={repTitle}
                  onChange={(e) => setRepTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Appliance (Optional)</label>
                  <select
                    value={repApplianceId}
                    onChange={(e) => setRepApplianceId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                  >
                    <option value="">Home-level (Civil, Plumbing, Roof)</option>
                    {appliances.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={repPriority}
                    onChange={(e) => setRepPriority(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Issue Category</label>
                  <input
                    type="text"
                    placeholder="e.g. noise, leakage, electrical"
                    value={repIssueType}
                    onChange={(e) => setRepIssueType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Estimated Budget (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Optional estimate"
                    value={repEstimatedCost}
                    onChange={(e) => setRepEstimatedCost(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Preferred Provider (Optional)</label>
                <select
                  value={repProviderId}
                  onChange={(e) => setRepProviderId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                >
                  <option value="">No Provider Assigned Yet</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.service_type})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Problem Description</label>
                <textarea
                  rows={3}
                  placeholder="Describe symptoms, when it occurs, and any error codes..."
                  value={repDescription}
                  onChange={(e) => setRepDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRepairModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={repSubmitting}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold disabled:opacity-50"
                >
                  {repSubmitting ? 'Saving...' : editingRepair ? 'Save Changes' : 'Report Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 5: COMPLETE REPAIR WORK                                        */}
      {/* ==================================================================== */}
      {showCompleteModal && selectedRepair && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900 mb-1">Record Repair Completion</h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter final invoice/actual cost and completion date for <strong>{selectedRepair.title}</strong>.
            </p>

            <form onSubmit={handleCompleteRepair} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Actual Final Cost ({selectedRepair.currency || 'INR'}) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={completeActualCost}
                  onChange={(e) => setCompleteActualCost(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-sm"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Completion Date *</label>
                <input
                  type="date"
                  required
                  value={completeDate}
                  onChange={(e) => setCompleteDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCompleteModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={completingRepair}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                >
                  {completingRepair ? 'Recording...' : 'Confirm Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 6: ADD QUOTATION                                               */}
      {/* ==================================================================== */}
      {showQuoteModal && selectedRepair && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900 mb-1">Add Repair Quotation</h3>
            <p className="text-xs text-slate-500 mb-4">
              Record a quotation received for <strong>{selectedRepair.title}</strong>.
            </p>

            {quoteError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold border border-red-200">
                {quoteError}
              </div>
            )}

            <form onSubmit={handleAddQuote} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Service Provider *</label>
                <select
                  required
                  value={quoteProviderId}
                  onChange={(e) => setQuoteProviderId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                >
                  <option value="">Select Provider...</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.service_type})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Quoted Price ({selectedRepair.currency || 'INR'}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="2500.00"
                    value={quoteAmount}
                    onChange={(e) => setQuoteAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Est. Completion Days</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 2"
                    value={quoteDays}
                    onChange={(e) => setQuoteDays(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Quote Validity Date</label>
                <input
                  type="date"
                  value={quoteValidity}
                  onChange={(e) => setQuoteValidity(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Scope & Description</label>
                <textarea
                  rows={2}
                  placeholder="Parts included, labour warranty, payment terms..."
                  value={quoteDescription}
                  onChange={(e) => setQuoteDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowQuoteModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={quoteSubmitting}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold disabled:opacity-50"
                >
                  {quoteSubmitting ? 'Adding...' : 'Add Quotation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
