import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { householdApi } from '../services/api.js';

// Modular Feature Views
import ExecutiveDashboardView from '../components/ExecutiveDashboardView.jsx';
import AppliancesView from '../components/AppliancesView.jsx';
import DocumentsView from '../components/DocumentsView.jsx';
import FinancesView from '../components/FinancesView.jsx';
import MaintenanceView from '../components/MaintenanceView.jsx';
import TasksView from '../components/TasksView.jsx';
import GlobalCalendarView from '../components/GlobalCalendarView.jsx';
import AccountSettingsView from '../components/AccountSettingsView.jsx';
import AIChatView from '../components/AIChatView.jsx';

import {
  Home,
  Users,
  UserPlus,
  Settings,
  Mail,
  Shield,
  Trash2,
  LogOut,
  Plus,
  Copy,
  Check,
  CheckCircle,
  AlertCircle,
  Building,
  MapPin,
  Clock,
  ChevronDown,
  ChevronRight,
  Edit3,
  ExternalLink,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
  Wrench,
  FileText,
  Wallet,
  Hammer,
  CheckSquare,
  Calendar,
  CreditCard,
  TrendingDown,
  Repeat,
  Bell,
  Search,
  Menu,
  X,
  User,
  Sparkles
} from 'lucide-react';

export default function Dashboard() {
  const { 
    user, 
    households, 
    currentHousehold, 
    selectHousehold, 
    createHousehold, 
    updateHousehold, 
    deleteHousehold, 
    logout, 
    logoutAll 
  } = useAuth();

  const navigate = useNavigate();

  // Navigation State:
  // HOME: 'dashboard'
  // HOUSEHOLD: 'members' | 'appliances' | 'documents'
  // FINANCES: 'bills' | 'expenses' | 'subscriptions'
  // OPERATIONS: 'maintenance' | 'repairs' | 'providers'
  // PRODUCTIVITY: 'tasks' | 'reminders' | 'calendar'
  // SETTINGS: 'household-settings' | 'account-settings'
  const [activeSection, setActiveSection] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [householdDropdownOpen, setHouseholdDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Household data state
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [loadingInvitations, setLoadingInvitations] = useState(false);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Selected member for role edit or removal
  const [selectedMember, setSelectedMember] = useState(null);
  const [newRole, setNewRole] = useState('member');

  // New Household form
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newTimezone, setNewTimezone] = useState('UTC');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Settings form
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editTimezone, setEditTimezone] = useState('UTC');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState({ type: '', text: '' });

  // Delete Household confirmation
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deletingHousehold, setDeletingHousehold] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Invite member form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviting, setInviting] = useState(false);
  const [inviteResult, setInviteResult] = useState(null);
  const [inviteError, setInviteError] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Flash Feedback
  const [flashMessage, setFlashMessage] = useState({ type: '', text: '' });
  const showFlash = (type, text) => {
    setFlashMessage({ type, text });
    setTimeout(() => setFlashMessage({ type: '', text: '' }), 4000);
  };

  // Determine current user's role in the active household
  const userRole = currentHousehold?.role || 'member';
  const isOwner = userRole === 'owner';
  const isAdmin = userRole === 'admin';
  const isAdminOrOwner = isOwner || isAdmin;

  // Load members & invitations when household changes
  useEffect(() => {
    if (currentHousehold?.id) {
      loadMembers();
      if (isAdminOrOwner) {
        loadInvitations();
      }
      setEditName(currentHousehold.name || '');
      setEditAddress(currentHousehold.address || '');
      setEditTimezone(currentHousehold.timezone || 'UTC');
    }
  }, [currentHousehold?.id, userRole]);

  const loadMembers = async () => {
    if (!currentHousehold?.id) return;
    setLoadingMembers(true);
    try {
      const res = await householdApi.getMembers(currentHousehold.id);
      setMembers(Array.isArray(res.data) ? res.data : (res.data?.members || []));
    } catch (err) {
      console.error('Failed to load members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  const loadInvitations = async () => {
    if (!currentHousehold?.id) return;
    setLoadingInvitations(true);
    try {
      const res = await householdApi.getInvitations(currentHousehold.id);
      setInvitations(Array.isArray(res.data) ? res.data : (res.data?.invitations || []));
    } catch (err) {
      console.error('Failed to load invitations:', err);
    } finally {
      setLoadingInvitations(false);
    }
  };

  const handleCreateHousehold = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const hh = await createHousehold({
        name: newName,
        address: newAddress,
        timezone: newTimezone
      });
      setShowCreateModal(false);
      setNewName('');
      setNewAddress('');
      setNewTimezone('UTC');
      selectHousehold(hh.id);
      showFlash('success', `Household "${hh.name}" created successfully!`);
      setActiveSection('dashboard');
    } catch (err) {
      setCreateError(err.message || 'Failed to create household');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSettingsMessage({ type: '', text: '' });
    setSavingSettings(true);
    try {
      await updateHousehold(currentHousehold.id, {
        name: editName,
        address: editAddress,
        timezone: editTimezone
      });
      setSettingsMessage({ type: 'success', text: 'Household settings saved successfully' });
      showFlash('success', 'Household settings updated');
    } catch (err) {
      setSettingsMessage({ type: 'error', text: err.message || 'Failed to save settings' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteHousehold = async (e) => {
    e.preventDefault();
    setDeleteError('');
    if (deleteConfirmName !== currentHousehold.name) {
      setDeleteError('Household name confirmation does not match');
      return;
    }
    setDeletingHousehold(true);
    try {
      await deleteHousehold(currentHousehold.id);
      setShowDeleteModal(false);
      setDeleteConfirmName('');
      showFlash('success', 'Household deleted successfully');
      setActiveSection('dashboard');
    } catch (err) {
      setDeleteError(err.message || 'Failed to delete household');
    } finally {
      setDeletingHousehold(false);
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    setInviteError('');
    setInviteResult(null);
    setInviting(true);
    try {
      const res = await householdApi.createInvitation(currentHousehold.id, {
        email: inviteEmail,
        role: inviteRole
      });
      setInviteResult(res.data);
      setInviteEmail('');
      loadInvitations();
      showFlash('success', `Invitation sent to ${res.data.invitedEmail}`);
    } catch (err) {
      setInviteError(err.message || 'Failed to send invitation');
    } finally {
      setInviting(false);
    }
  };

  const handleUpdateRole = async (e) => {
    e.preventDefault();
    if (!selectedMember) return;
    try {
      await householdApi.updateMemberRole(currentHousehold.id, selectedMember.userId, newRole);
      setShowRoleModal(false);
      setSelectedMember(null);
      loadMembers();
      showFlash('success', 'Member role updated');
    } catch (err) {
      alert(err.message || 'Failed to update member role');
    }
  };

  const handleRemoveMember = async () => {
    if (!selectedMember) return;
    try {
      await householdApi.removeMember(currentHousehold.id, selectedMember.userId);
      setShowRemoveModal(false);
      setSelectedMember(null);
      loadMembers();
      showFlash('success', 'Member removed from household');
    } catch (err) {
      alert(err.message || 'Failed to remove member');
    }
  };

  const handleRevokeInvitation = async (invitationId) => {
    if (!window.confirm('Revoke this invitation?')) return;
    try {
      await householdApi.revokeInvitation(currentHousehold.id, invitationId);
      loadInvitations();
      showFlash('success', 'Invitation revoked');
    } catch (err) {
      alert(err.message || 'Failed to revoke invitation');
    }
  };

  // Breadcrumb mapping
  const getBreadcrumb = () => {
    switch (activeSection) {
      case 'dashboard': return { group: 'Home', item: 'Executive Dashboard' };
      case 'members': return { group: 'Household', item: 'Members & Roles' };
      case 'appliances': return { group: 'Household', item: 'Appliance Inventory' };
      case 'documents': return { group: 'Household', item: 'Document Vault' };
      case 'bills': return { group: 'Finances', item: 'Household Bills' };
      case 'expenses': return { group: 'Finances', item: 'Daily Expenses' };
      case 'subscriptions': return { group: 'Finances', item: 'Active Subscriptions' };
      case 'maintenance': return { group: 'Operations', item: 'Routine Maintenance' };
      case 'repairs': return { group: 'Operations', item: 'Repair Workflows' };
      case 'providers': return { group: 'Operations', item: 'Service Providers' };
      case 'tasks': return { group: 'Productivity', item: 'Household Tasks' };
      case 'reminders': return { group: 'Productivity', item: 'Alerts & Reminders' };
      case 'calendar': return { group: 'Productivity', item: 'Household Calendar' };
      case 'household-settings': return { group: 'Settings', item: 'Household Configuration' };
      case 'account-settings': return { group: 'Settings', item: 'Account & Security' };
      default: return { group: 'Home', item: 'Overview' };
    }
  };

  const breadcrumb = getBreadcrumb();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800">
      {/* Flash Toast */}
      {flashMessage.text && (
        <div className="fixed top-4 right-4 z-50 animate-bounce">
          <div className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg flex items-center gap-2 border border-slate-700">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{flashMessage.text}</span>
          </div>
        </div>
      )}

      {/* Main SaaS App Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* ================================================================= */}
        {/* SIDEBAR NAVIGATION (Linear/Vercel SaaS Layout)                     */}
        {/* ================================================================= */}
        <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}>
          <div>
            {/* App Brand Header */}
            <div className="h-16 px-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-blue-600 flex items-center justify-center text-white shadow-xs">
                  <Home className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-black text-sm tracking-tight text-slate-900 block leading-tight">HomeOps</span>
                  <span className="text-[10px] font-semibold text-slate-400 block tracking-wider uppercase">SaaS Core</span>
                </div>
              </div>

              <button
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sidebar Navigation Groups */}
            <nav className="p-3.5 space-y-6 overflow-y-auto max-h-[calc(100vh-140px)] text-xs">
              {/* HOME GROUP */}
              <div>
                <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Home
                </span>
                <button
                  onClick={() => { setActiveSection('dashboard'); setSidebarOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                    activeSection === 'dashboard'
                      ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>Dashboard</span>
                </button>
                <button
                  onClick={() => { setActiveSection('ai-chat'); setSidebarOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl font-semibold transition-all mt-1 ${
                    activeSection === 'ai-chat'
                      ? 'bg-blue-50 text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-blue-600" />
                    <span>HomeOps AI</span>
                  </div>
                  <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-blue-100 text-blue-700">AI</span>
                </button>
              </div>

              {/* HOUSEHOLD GROUP */}
              <div>
                <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Household
                </span>
                <div className="space-y-0.5">
                  <button
                    onClick={() => { setActiveSection('members'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'members'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Household Members</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('appliances'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'appliances'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Wrench className="w-4 h-4" />
                    <span>Appliances</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('documents'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'documents'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>Documents</span>
                  </button>
                </div>
              </div>

              {/* FINANCES GROUP */}
              <div>
                <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Finances
                </span>
                <div className="space-y-0.5">
                  <button
                    onClick={() => { setActiveSection('bills'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'bills'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Bills</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('expenses'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'expenses'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <TrendingDown className="w-4 h-4" />
                    <span>Expenses</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('subscriptions'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'subscriptions'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Repeat className="w-4 h-4" />
                    <span>Subscriptions</span>
                  </button>
                </div>
              </div>

              {/* OPERATIONS GROUP */}
              <div>
                <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Operations
                </span>
                <div className="space-y-0.5">
                  <button
                    onClick={() => { setActiveSection('maintenance'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'maintenance'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>Maintenance</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('repairs'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'repairs'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Hammer className="w-4 h-4" />
                    <span>Repairs</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('providers'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'providers'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Building className="w-4 h-4" />
                    <span>Service Providers</span>
                  </button>
                </div>
              </div>

              {/* PRODUCTIVITY GROUP */}
              <div>
                <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Productivity
                </span>
                <div className="space-y-0.5">
                  <button
                    onClick={() => { setActiveSection('tasks'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'tasks'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4" />
                    <span>Tasks</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('reminders'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'reminders'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                    <span>Reminders</span>
                  </button>

                  <button
                    onClick={() => { setActiveSection('calendar'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'calendar'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Household Calendar</span>
                  </button>
                </div>
              </div>

              {/* SETTINGS GROUP */}
              <div>
                <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Settings
                </span>
                <div className="space-y-0.5">
                  {isAdminOrOwner && (
                    <button
                      onClick={() => { setActiveSection('household-settings'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                        activeSection === 'household-settings'
                          ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Settings className="w-4 h-4" />
                      <span>Household Settings</span>
                    </button>
                  )}

                  <button
                    onClick={() => { setActiveSection('account-settings'); setSidebarOpen(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-semibold transition-all ${
                      activeSection === 'account-settings'
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                    <span>Account Settings</span>
                  </button>
                </div>
              </div>
            </nav>
          </div>

          {/* Sidebar Footer User Pill */}
          <div className="p-3 border-t border-slate-100 bg-slate-50/50">
            <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200">
              <div className="flex items-center gap-2 truncate">
                <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                </div>
                <div className="truncate">
                  <div className="font-bold text-xs text-slate-900 truncate">{user?.name}</div>
                  <div className="text-[10px] text-slate-400 capitalize">{userRole}</div>
                </div>
              </div>
              <button
                onClick={logout}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                title="Log Out"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </aside>

        {/* Sidebar Overlay on Mobile */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* ================================================================= */}
        {/* MAIN APPLICATION SURFACE & TOP NAV                                */}
        {/* ================================================================= */}
        <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          {/* TOP NAVIGATION BAR */}
          <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 sticky top-0 z-20">
            {/* Left: Mobile hamburger & Breadcrumbs */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Breadcrumb Navigation */}
              <div className="hidden sm:flex items-center gap-1.5 text-xs">
                <span className="text-slate-400 font-semibold">{breadcrumb.group}</span>
                <ChevronRight className="w-3 h-3 text-slate-300" />
                <span className="text-slate-900 font-bold">{breadcrumb.item}</span>
              </div>
            </div>

            {/* Right: Household Selector & User Dropdown */}
            <div className="flex items-center gap-3">
              {/* Household Selector Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setHouseholdDropdownOpen(o => !o)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors"
                >
                  <Building className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="max-w-[140px] truncate">{currentHousehold?.name || 'Select Household'}</span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-600">
                    {userRole}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {householdDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                    <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Your Households
                    </div>
                    <div className="max-h-48 overflow-y-auto py-1">
                      {households.map((hh) => (
                        <button
                          key={hh.id}
                          onClick={() => {
                            selectHousehold(hh.id);
                            setHouseholdDropdownOpen(false);
                            showFlash('success', `Switched to ${hh.name}`);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 transition-colors ${
                            hh.id === currentHousehold?.id ? 'bg-indigo-50/70 font-bold text-indigo-700' : 'text-slate-700'
                          }`}
                        >
                          <span className="truncate">{hh.name}</span>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold">{hh.role}</span>
                        </button>
                      ))}
                    </div>

                    <div className="border-t border-slate-100 pt-1 mt-1 px-2">
                      <button
                        onClick={() => {
                          setHouseholdDropdownOpen(false);
                          setShowCreateModal(true);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs font-semibold text-indigo-600 hover:bg-indigo-50 rounded-xl flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create New Household</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Pill & Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setUserMenuOpen(o => !o)}
                  className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <div className="w-8 h-8 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                    {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 text-xs">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <div className="font-bold text-slate-900">{user?.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
                    </div>

                    <div className="py-1">
                      <button
                        onClick={() => {
                          setActiveSection('account-settings');
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Shield className="w-3.5 h-3.5 text-slate-400" />
                        <span>Account & Security</span>
                      </button>

                      {isAdminOrOwner && (
                        <button
                          onClick={() => {
                            setActiveSection('household-settings');
                            setUserMenuOpen(false);
                          }}
                          className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                        >
                          <Settings className="w-3.5 h-3.5 text-slate-400" />
                          <span>Household Settings</span>
                        </button>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-1">
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          logout();
                        }}
                        className="w-full px-4 py-2 text-left text-red-600 hover:bg-red-50 flex items-center gap-2 font-medium"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* MAIN VIEW CONTENT CONTAINER */}
          <main className="p-6 max-w-7xl w-full mx-auto space-y-6">
            {!currentHousehold && activeSection !== 'settings' ? (
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-10 max-w-xl mx-auto my-12 text-center space-y-5">
                <div className="w-16 h-16 rounded-3xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto text-indigo-600 shadow-sm">
                  <Building className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900">
                    {households.length === 0 ? 'Create Your Household' : 'No Household Selected'}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto mt-1.5 leading-relaxed">
                    {households.length === 0
                      ? 'Welcome to HomeOps! Set up your first household to start managing appliances, utility bills, maintenance routines, and tasks.'
                      : 'Please choose an active household from the dropdown above to view and manage its operations.'}
                  </p>
                </div>
                <div className="pt-2 flex justify-center gap-3">
                  <button
                    onClick={() => setShowCreateModal(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Household</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 1. EXECUTIVE DASHBOARD */}
                {activeSection === 'dashboard' && (
                  <ExecutiveDashboardView
                    householdId={currentHousehold?.id}
                    currentHousehold={currentHousehold}
                    onNavigate={(sec) => setActiveSection(sec)}
                  />
                )}

            {/* 2. APPLIANCES VIEW */}
            {activeSection === 'appliances' && (
              <AppliancesView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
              />
            )}

            {/* 3. DOCUMENTS VIEW */}
            {activeSection === 'documents' && (
              <DocumentsView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
              />
            )}

            {/* 4. FINANCES VIEWS */}
            {activeSection === 'bills' && (
              <FinancesView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="bills"
              />
            )}

            {activeSection === 'expenses' && (
              <FinancesView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="expenses"
              />
            )}

            {activeSection === 'subscriptions' && (
              <FinancesView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="subscriptions"
              />
            )}

            {/* 5. OPERATIONS VIEWS */}
            {activeSection === 'maintenance' && (
              <MaintenanceView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="tasks"
              />
            )}

            {activeSection === 'repairs' && (
              <MaintenanceView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="repairs"
              />
            )}

            {activeSection === 'providers' && (
              <MaintenanceView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="providers"
              />
            )}

            {/* 6. PRODUCTIVITY VIEWS */}
            {activeSection === 'tasks' && (
              <TasksView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="tasks"
              />
            )}

            {activeSection === 'reminders' && (
              <TasksView
                householdId={currentHousehold?.id}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
                defaultTab="reminders"
              />
            )}

            {activeSection === 'calendar' && (
              <GlobalCalendarView
                householdId={currentHousehold?.id}
                onNavigateToModule={(mod) => setActiveSection(mod)}
              />
            )}

            {/* 7. HOUSEHOLD MEMBERS VIEW */}
            {activeSection === 'members' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Household Members</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Manage permissions, membership roles, and invitations within {currentHousehold?.name}.
                    </p>
                  </div>

                  {isAdminOrOwner && (
                    <button
                      onClick={() => setShowInviteModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Invite Member
                    </button>
                  )}
                </div>

                {/* Members List */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  {loadingMembers ? (
                    <div className="py-12 text-center text-xs text-slate-400">Loading household members...</div>
                  ) : members.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">No members found.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                          <tr>
                            <th className="py-3.5 px-4">Member</th>
                            <th className="py-3.5 px-4">Email</th>
                            <th className="py-3.5 px-4">Role</th>
                            <th className="py-3.5 px-4">Joined At</th>
                            <th className="py-3.5 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {members.map((m) => (
                            <tr key={m.userId || m.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="py-3.5 px-4 font-bold text-slate-900 flex items-center gap-2">
                                <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center text-[10px] text-slate-700 font-bold">
                                  {m.name.charAt(0).toUpperCase()}
                                </div>
                                {m.name}
                                {m.userId === user?.id && (
                                  <span className="text-[10px] text-indigo-600 font-normal">(You)</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-slate-600">{m.email}</td>
                              <td className="py-3.5 px-4">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  m.role === 'owner' 
                                    ? 'bg-amber-100 text-amber-800' 
                                    : m.role === 'admin' 
                                    ? 'bg-blue-100 text-blue-800' 
                                    : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {m.role}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-slate-500">
                                {new Date(m.joinedAt || m.created_at).toLocaleDateString()}
                              </td>
                              <td className="py-3.5 px-4 text-right space-x-2">
                                {isOwner && m.role !== 'owner' && (
                                  <button
                                    onClick={() => {
                                      setSelectedMember(m);
                                      setNewRole(m.role);
                                      setShowRoleModal(true);
                                    }}
                                    className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold"
                                  >
                                    Change Role
                                  </button>
                                )}
                                {(isOwner || (isAdmin && m.role === 'member') || m.userId === user?.id) && m.role !== 'owner' && (
                                  <button
                                    onClick={() => {
                                      setSelectedMember(m);
                                      setShowRemoveModal(true);
                                    }}
                                    className="text-xs text-red-600 hover:text-red-800 font-semibold"
                                  >
                                    {m.userId === user?.id ? 'Leave' : 'Remove'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Invitations Sub-table for Admins */}
                {isAdminOrOwner && (
                  <div className="space-y-3 pt-4">
                    <h3 className="text-sm font-bold text-slate-900">Pending Invitations</h3>
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                      {loadingInvitations ? (
                        <div className="py-8 text-center text-xs text-slate-400">Loading invitations...</div>
                      ) : invitations.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400">No active pending invitations.</div>
                      ) : (
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                            <tr>
                              <th className="py-3 px-4">Invited Email</th>
                              <th className="py-3 px-4">Role</th>
                              <th className="py-3 px-4">Status</th>
                              <th className="py-3 px-4">Expires</th>
                              <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {invitations.map(inv => (
                              <tr key={inv.id}>
                                <td className="py-3 px-4 font-semibold text-slate-800">{inv.invitedEmail}</td>
                                <td className="py-3 px-4 uppercase text-[10px] font-bold text-slate-600">{inv.role}</td>
                                <td className="py-3 px-4">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize border ${
                                    inv.status === 'accepted' 
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : inv.status === 'expired'
                                      ? 'bg-red-50 text-red-700 border-red-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}>
                                    {inv.status}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-500">{new Date(inv.expiresAt).toLocaleDateString()}</td>
                                <td className="py-3 px-4 text-right">
                                  {inv.status === 'pending' && (
                                    <button
                                      onClick={() => handleRevokeInvitation(inv.id)}
                                      className="text-xs text-red-600 hover:text-red-800 font-semibold"
                                    >
                                      Revoke
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 8. HOUSEHOLD SETTINGS VIEW */}
            {activeSection === 'household-settings' && isAdminOrOwner && (
              <div className="max-w-2xl space-y-6">
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
                  <h2 className="text-base font-bold text-slate-900 mb-1">Household Configuration</h2>
                  <p className="text-xs text-slate-500 mb-6">
                    Update workspace name, physical address, and timezone.
                  </p>

                  {settingsMessage.text && (
                    <div className={`mb-6 p-4 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      settingsMessage.type === 'success' 
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                        : 'bg-red-50 text-red-800 border border-red-200'
                    }`}>
                      {settingsMessage.type === 'success' ? <CheckCircle className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
                      <span>{settingsMessage.text}</span>
                    </div>
                  )}

                  <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Household Name *</label>
                      <input
                        type="text"
                        required
                        maxLength={150}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Address</label>
                      <input
                        type="text"
                        maxLength={500}
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="e.g. 123 Maple Street"
                        className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Timezone</label>
                      <select
                        value={editTimezone}
                        onChange={(e) => setEditTimezone(e.target.value)}
                        className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium"
                      >
                        <option value="UTC">UTC</option>
                        <option value="Asia/Kolkata">India (IST - Asia/Kolkata)</option>
                        <option value="America/New_York">Eastern Time (US - America/New_York)</option>
                        <option value="America/Chicago">Central Time (US - America/Chicago)</option>
                        <option value="America/Denver">Mountain Time (US - America/Denver)</option>
                        <option value="America/Los_Angeles">Pacific Time (US - America/Los_Angeles)</option>
                        <option value="Europe/London">London (GMT/BST - Europe/London)</option>
                        <option value="Europe/Paris">Central European Time (CET - Europe/Paris)</option>
                      </select>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all shadow-xs disabled:opacity-50"
                      >
                        {savingSettings ? 'Saving...' : 'Save Settings'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Danger Zone: Delete Household */}
                {isOwner && (
                  <div className="bg-red-50/50 p-6 rounded-2xl border border-red-200 shadow-xs">
                    <h3 className="text-sm font-bold text-red-900 mb-1">Danger Zone</h3>
                    <p className="text-xs text-red-600 mb-4">
                      Permanently delete this household and all associated appliances, warranties, documents, bills, and tasks.
                    </p>
                    <button
                      onClick={() => setShowDeleteModal(true)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
                    >
                      Delete Household Workspace
                    </button>
                  </div>
                )}
              </div>
            )}
              </>
            )}

            {/* 9. ACCOUNT SETTINGS VIEW */}
            {activeSection === 'account-settings' && (
              <AccountSettingsView />
            )}

            {/* 10. AI CHAT VIEW */}
            {activeSection === 'ai-chat' && (
              <AIChatView
                currentHousehold={currentHousehold}
                user={user}
                userRole={userRole}
                isAdminOrOwner={isAdminOrOwner}
              />
            )}
          </main>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MODAL 1: CREATE HOUSEHOLD                                         */}
      {/* ================================================================= */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 text-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Create New Household</h3>
              <button onClick={() => setShowCreateModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 font-semibold border border-red-200">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateHousehold} className="space-y-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Household Name *</label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Green Valley Villa"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  maxLength={500}
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="e.g. 42 Palm Grove"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Timezone</label>
                <select
                  value={newTimezone}
                  onChange={(e) => setNewTimezone(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="UTC">UTC</option>
                  <option value="Asia/Kolkata">India (IST)</option>
                  <option value="America/New_York">Eastern Time (US)</option>
                  <option value="Europe/London">London (GMT)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Household'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 2: INVITE MEMBER                                            */}
      {/* ================================================================= */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 text-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Invite Household Member</h3>
              <button onClick={() => { setShowInviteModal(false); setInviteResult(null); }} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {inviteError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 font-semibold border border-red-200">
                {inviteError}
              </div>
            )}

            {inviteResult ? (
              <div className="space-y-4">
                <div className="p-3 bg-emerald-50 text-emerald-800 rounded-xl border border-emerald-200 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Invitation created for {inviteResult.invitedEmail}!</span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Invitation Link</span>
                  <div className="font-mono text-slate-700 break-all text-[11px] mb-2">
                    {inviteResult.shareableLink || inviteResult.invitationLink || (typeof window !== 'undefined' ? `${window.location.origin}/invitations/accept?token=${inviteResult.invitationToken}` : '')}
                  </div>
                  <button
                    onClick={() => {
                      const link = inviteResult.shareableLink || inviteResult.invitationLink || (typeof window !== 'undefined' ? `${window.location.origin}/invitations/accept?token=${inviteResult.invitationToken}` : '');
                      navigator.clipboard.writeText(link);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedLink ? 'Copied!' : 'Copy Invitation Link'}</span>
                  </button>
                </div>
                <button
                  onClick={() => { setShowInviteModal(false); setInviteResult(null); }}
                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleInviteMember} className="space-y-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Member Email Address *</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="e.g. member@example.com"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Household Role *</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="member">Member (View & log appliances, tasks)</option>
                    <option value="admin">Admin (Manage members, expenses, documents)</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInviteModal(false)}
                    className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={inviting}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs disabled:opacity-50"
                  >
                    {inviting ? 'Sending...' : 'Send Invitation'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 3: CHANGE MEMBER ROLE                                       */}
      {/* ================================================================= */}
      {showRoleModal && selectedMember && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 text-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Change Role for {selectedMember.name}</h3>
            <form onSubmit={handleUpdateRole} className="space-y-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRoleModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold"
                >
                  Save Role
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 4: REMOVE MEMBER                                            */}
      {/* ================================================================= */}
      {showRemoveModal && selectedMember && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 text-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {selectedMember.userId === user?.id ? 'Leave Household' : 'Remove Member'}
            </h3>
            <p className="text-slate-600">
              Are you sure you want to remove <strong>{selectedMember.name}</strong> from {currentHousehold.name}?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowRemoveModal(false)}
                className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleRemoveMember}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold"
              >
                Confirm Removal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL 5: DELETE HOUSEHOLD                                         */}
      {/* ================================================================= */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 text-xs space-y-4">
            <h3 className="text-base font-bold text-red-900">Delete Household Workspace</h3>
            <p className="text-slate-600">
              This action is permanent and cannot be undone. All appliances, warranties, documents, bills, maintenance schedules, and tasks will be erased.
            </p>
            {deleteError && (
              <div className="p-3 bg-red-50 text-red-700 font-semibold rounded-xl border border-red-200">
                {deleteError}
              </div>
            )}
            <form onSubmit={handleDeleteHousehold} className="space-y-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Type <strong>{currentHousehold.name}</strong> to confirm:
                </label>
                <input
                  type="text"
                  required
                  value={deleteConfirmName}
                  onChange={(e) => setDeleteConfirmName(e.target.value)}
                  placeholder={currentHousehold.name}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletingHousehold || deleteConfirmName !== currentHousehold.name}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold disabled:opacity-50"
                >
                  {deletingHousehold ? 'Deleting...' : 'Permanently Delete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Chatbot Action Trigger (Bottom-Right Overflow) */}
      {activeSection !== 'ai-chat' && (
        <button
          onClick={() => {
            setActiveSection('ai-chat');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-label="Open HomeOps AI Assistant"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-full shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 transform hover:-translate-y-0.5 transition-all duration-200 group cursor-pointer"
        >
          <div className="relative flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-blue-100 group-hover:rotate-12 transition-transform" />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 border-2 border-white rounded-full animate-pulse"></span>
          </div>
          <span className="font-semibold text-sm tracking-wide pr-1">Ask AI</span>
        </button>
      )}
    </div>
  );
}
