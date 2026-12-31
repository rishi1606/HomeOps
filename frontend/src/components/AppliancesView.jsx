import React, { useState, useEffect } from 'react';
import { applianceApi, documentApi } from '../services/api.js';
import {
  Wrench,
  Plus,
  Search,
  Filter,
  Shield,
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  Clock,
  Calendar,
  DollarSign,
  MapPin,
  Tag,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Edit3,
  ChevronRight,
  X,
  FileText,
  Building,
  RefreshCw,
  ExternalLink,
  Download,
  Eye,
  Upload,
  File,
  LayoutGrid,
  List
} from 'lucide-react';

export default function AppliancesView({ householdId, userRole, isAdminOrOwner }) {
  // Data state
  const [appliances, setAppliances] = useState([]);
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    under_repair: 0,
    expiring_soon_warranties: 0
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1
  });

  // Filters & Search state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

  // Loading & Error states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Appliance Details Modal state
  const [selectedAppliance, setSelectedAppliance] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsTab, setDetailsTab] = useState('overview'); // 'overview' | 'warranties' | 'services' | 'documents'

  // Appliance-linked Documents state
  const [applianceDocs, setApplianceDocs] = useState([]);
  const [loadingApplianceDocs, setLoadingApplianceDocs] = useState(false);
  const [showAppDocUploadModal, setShowAppDocUploadModal] = useState(false);
  const [appDocUploadFile, setAppDocUploadFile] = useState(null);
  const [appDocTitle, setAppDocTitle] = useState('');
  const [appDocCategory, setAppDocCategory] = useState('invoice');
  const [appDocUploading, setAppDocUploading] = useState(false);
  const [appDocUploadError, setAppDocUploadError] = useState('');

  // Modals state
  const [showAddEditApplianceModal, setShowAddEditApplianceModal] = useState(false);
  const [editingAppliance, setEditingAppliance] = useState(null); // null for create, object for edit
  const [showDeleteApplianceModal, setShowDeleteApplianceModal] = useState(false);
  const [applianceToDelete, setApplianceToDelete] = useState(null);

  // Warranty Modals state
  const [showWarrantyModal, setShowWarrantyModal] = useState(false);
  const [editingWarranty, setEditingWarranty] = useState(null);
  const [savingWarranty, setSavingWarranty] = useState(false);
  const [warrantyFormError, setWarrantyFormError] = useState('');

  // Service History Modals state
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [savingService, setSavingService] = useState(false);
  const [serviceFormError, setServiceFormError] = useState('');

  // Appliance Form state
  const [applianceForm, setApplianceForm] = useState({
    name: '',
    category_id: '',
    brand: '',
    model_number: '',
    serial_number: '',
    purchase_date: '',
    purchase_price: '',
    currency: 'INR',
    location: '',
    description: '',
    status: 'active'
  });
  const [savingAppliance, setSavingAppliance] = useState(false);
  const [applianceFormError, setApplianceFormError] = useState('');

  // Warranty Form state
  const [warrantyForm, setWarrantyForm] = useState({
    warranty_type: 'manufacturer',
    provider: '',
    start_date: '',
    end_date: '',
    warranty_notes: ''
  });

  // Service Form state
  const [serviceForm, setServiceForm] = useState({
    service_date: '',
    service_type: '',
    service_provider: '',
    description: '',
    service_cost: '',
    currency: 'INR',
    next_service_date: ''
  });

  // Load categories once
  useEffect(() => {
    loadCategories();
  }, []);

  // Reload appliances on filter/pagination changes or household change
  useEffect(() => {
    if (householdId) {
      loadAppliances();
    } else {
      setLoading(false);
    }
  }, [householdId, searchTerm, selectedCategory, selectedStatus, sortBy, sortOrder, pagination.page]);

  const loadCategories = async () => {
    try {
      const res = await applianceApi.getCategories();
      if (res.success) {
        setCategories(res.data);
      }
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  };

  const loadAppliances = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await applianceApi.list(householdId, {
        search: searchTerm,
        category_id: selectedCategory,
        status: selectedStatus,
        sortBy,
        sortOrder,
        page: pagination.page,
        limit: pagination.limit
      });

      if (res.success) {
        setAppliances(res.data);
        if (res.summary) setSummary(res.summary);
        if (res.pagination) setPagination(res.pagination);
      }
    } catch (err) {
      console.error('Failed to load appliances:', err);
      setError(err.message || 'Failed to load appliances');
    } finally {
      setLoading(false);
    }
  };

  const loadApplianceDetails = async (applianceId) => {
    try {
      setLoadingDetails(true);
      const res = await applianceApi.get(householdId, applianceId);
      if (res.success) {
        setSelectedAppliance(res.data);
        loadApplianceDocs(applianceId);
      }
    } catch (err) {
      alert(err.message || 'Failed to load appliance details');
    } finally {
      setLoadingDetails(false);
    }
  };

  const loadApplianceDocs = async (applianceId) => {
    try {
      setLoadingApplianceDocs(true);
      const res = await documentApi.list(householdId, { applianceId });
      if (res.success) {
        setApplianceDocs(res.data);
      }
    } catch (err) {
      console.error('Failed to load appliance documents:', err);
    } finally {
      setLoadingApplianceDocs(false);
    }
  };

  const handleAppDocUploadSubmit = async (e) => {
    e.preventDefault();
    if (!appDocUploadFile) {
      setAppDocUploadError('Please select a file to upload');
      return;
    }
    if (!appDocTitle.trim()) {
      setAppDocUploadError('Document title is required');
      return;
    }

    setAppDocUploading(true);
    setAppDocUploadError('');

    try {
      const formData = new FormData();
      formData.append('file', appDocUploadFile);
      formData.append('title', appDocTitle.trim());
      formData.append('category', appDocCategory);
      formData.append('applianceId', String(selectedAppliance.id));

      const res = await documentApi.upload(householdId, formData);
      if (res.success) {
        setShowAppDocUploadModal(false);
        setAppDocUploadFile(null);
        setAppDocTitle('');
        loadApplianceDocs(selectedAppliance.id);
      }
    } catch (err) {
      setAppDocUploadError(err.message || 'Failed to upload document');
    } finally {
      setAppDocUploading(false);
    }
  };

  // Helper formatting functions
  const formatCurrency = (amount, currency = 'INR') => {
    if (amount === null || amount === undefined || isNaN(amount)) return '—';
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currency || 'INR',
        maximumFractionDigits: 0
      }).format(amount);
    } catch {
      return `${currency} ${amount}`;
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  // Status badge styling
  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            Active
          </span>
        );
      case 'under_repair':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <AlertTriangle className="w-3 h-3 text-amber-500" />
            Under Repair
          </span>
        );
      case 'retired':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-300">
            Retired
          </span>
        );
      default:
        return null;
    }
  };

  // Warranty badge styling
  const getWarrantyBadge = (warrantyStatus) => {
    switch (warrantyStatus) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <ShieldCheck className="w-3 h-3 text-blue-500" />
            Warranty Active
          </span>
        );
      case 'expiring_soon':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-300 animate-pulse">
            <ShieldAlert className="w-3 h-3 text-amber-500" />
            Expiring Soon
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            <ShieldX className="w-3 h-3 text-slate-400" />
            Warranty Expired
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-400 border border-slate-200">
            <Shield className="w-3 h-3 text-slate-300" />
            No Warranty
          </span>
        );
    }
  };

  // ==========================================================================
  // APPLIANCE FORM ACTIONS
  // ==========================================================================
  const handleOpenCreateAppliance = () => {
    setEditingAppliance(null);
    setApplianceForm({
      name: '',
      category_id: categories[0]?.id || '',
      brand: '',
      model_number: '',
      serial_number: '',
      purchase_date: '',
      purchase_price: '',
      currency: 'INR',
      location: '',
      description: '',
      status: 'active'
    });
    setApplianceFormError('');
    setShowAddEditApplianceModal(true);
  };

  const handleOpenEditAppliance = (appliance) => {
    setEditingAppliance(appliance);
    setApplianceForm({
      name: appliance.name || '',
      category_id: appliance.category_id || '',
      brand: appliance.brand || '',
      model_number: appliance.model_number || '',
      serial_number: appliance.serial_number || '',
      purchase_date: appliance.purchase_date ? appliance.purchase_date.split('T')[0] : '',
      purchase_price: appliance.purchase_price !== null ? appliance.purchase_price : '',
      currency: appliance.currency || 'INR',
      location: appliance.location || '',
      description: appliance.description || '',
      status: appliance.status || 'active'
    });
    setApplianceFormError('');
    setShowAddEditApplianceModal(true);
  };

  const handleSaveAppliance = async (e) => {
    e.preventDefault();
    if (!applianceForm.name.trim()) {
      setApplianceFormError('Appliance name is required');
      return;
    }
    if (!applianceForm.category_id) {
      setApplianceFormError('Please select a category');
      return;
    }

    setSavingAppliance(true);
    setApplianceFormError('');

    try {
      if (editingAppliance) {
        // Update
        const res = await applianceApi.update(householdId, editingAppliance.id, applianceForm);
        if (res.success) {
          setShowAddEditApplianceModal(false);
          loadAppliances();
          if (selectedAppliance?.id === editingAppliance.id) {
            loadApplianceDetails(editingAppliance.id);
          }
        }
      } else {
        // Create
        const res = await applianceApi.create(householdId, applianceForm);
        if (res.success) {
          setShowAddEditApplianceModal(false);
          loadAppliances();
        }
      }
    } catch (err) {
      setApplianceFormError(err.message || 'Failed to save appliance');
    } finally {
      setSavingAppliance(false);
    }
  };

  const handleDeleteAppliance = async () => {
    if (!applianceToDelete) return;
    try {
      await applianceApi.delete(householdId, applianceToDelete.id);
      setShowDeleteApplianceModal(false);
      setApplianceToDelete(null);
      if (selectedAppliance?.id === applianceToDelete.id) {
        setSelectedAppliance(null);
      }
      loadAppliances();
    } catch (err) {
      alert(err.message || 'Failed to delete appliance');
    }
  };

  // ==========================================================================
  // WARRANTY ACTIONS
  // ==========================================================================
  const handleOpenAddWarranty = () => {
    setEditingWarranty(null);
    setWarrantyForm({
      warranty_type: 'manufacturer',
      provider: '',
      start_date: '',
      end_date: '',
      warranty_notes: ''
    });
    setWarrantyFormError('');
    setShowWarrantyModal(true);
  };

  const handleOpenEditWarranty = (warranty) => {
    setEditingWarranty(warranty);
    setWarrantyForm({
      warranty_type: warranty.warranty_type || 'manufacturer',
      provider: warranty.provider || '',
      start_date: warranty.start_date ? warranty.start_date.split('T')[0] : '',
      end_date: warranty.end_date ? warranty.end_date.split('T')[0] : '',
      warranty_notes: warranty.warranty_notes || ''
    });
    setWarrantyFormError('');
    setShowWarrantyModal(true);
  };

  const handleSaveWarranty = async (e) => {
    e.preventDefault();
    if (!warrantyForm.start_date || !warrantyForm.end_date) {
      setWarrantyFormError('Start date and end date are required');
      return;
    }
    if (new Date(warrantyForm.end_date) < new Date(warrantyForm.start_date)) {
      setWarrantyFormError('End date must be on or after start date');
      return;
    }

    setSavingWarranty(true);
    setWarrantyFormError('');

    try {
      if (editingWarranty) {
        await applianceApi.updateWarranty(householdId, selectedAppliance.id, editingWarranty.id, warrantyForm);
      } else {
        await applianceApi.addWarranty(householdId, selectedAppliance.id, warrantyForm);
      }
      setShowWarrantyModal(false);
      loadApplianceDetails(selectedAppliance.id);
      loadAppliances(); // Refresh summary badges
    } catch (err) {
      setWarrantyFormError(err.message || 'Failed to save warranty');
    } finally {
      setSavingWarranty(false);
    }
  };

  const handleDeleteWarranty = async (warrantyId) => {
    if (!confirm('Are you sure you want to delete this warranty record?')) return;
    try {
      await applianceApi.deleteWarranty(householdId, selectedAppliance.id, warrantyId);
      loadApplianceDetails(selectedAppliance.id);
      loadAppliances();
    } catch (err) {
      alert(err.message || 'Failed to delete warranty');
    }
  };

  // ==========================================================================
  // SERVICE RECORD ACTIONS
  // ==========================================================================
  const handleOpenAddService = () => {
    setEditingService(null);
    setServiceForm({
      service_date: '',
      service_type: '',
      service_provider: '',
      description: '',
      service_cost: '',
      currency: selectedAppliance?.currency || 'INR',
      next_service_date: ''
    });
    setServiceFormError('');
    setShowServiceModal(true);
  };

  const handleOpenEditService = (service) => {
    setEditingService(service);
    setServiceForm({
      service_date: service.service_date ? service.service_date.split('T')[0] : '',
      service_type: service.service_type || '',
      service_provider: service.service_provider || '',
      description: service.description || '',
      service_cost: service.service_cost !== null ? service.service_cost : '',
      currency: service.currency || 'INR',
      next_service_date: service.next_service_date ? service.next_service_date.split('T')[0] : ''
    });
    setServiceFormError('');
    setShowServiceModal(true);
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    if (!serviceForm.service_date) {
      setServiceFormError('Service date is required');
      return;
    }
    if (!serviceForm.service_type.trim()) {
      setServiceFormError('Service type is required');
      return;
    }

    setSavingService(true);
    setServiceFormError('');

    try {
      if (editingService) {
        await applianceApi.updateService(householdId, selectedAppliance.id, editingService.id, serviceForm);
      } else {
        await applianceApi.addService(householdId, selectedAppliance.id, serviceForm);
      }
      setShowServiceModal(false);
      loadApplianceDetails(selectedAppliance.id);
      loadAppliances();
    } catch (err) {
      setServiceFormError(err.message || 'Failed to save service record');
    } finally {
      setSavingService(false);
    }
  };

  const handleDeleteService = async (serviceId) => {
    if (!confirm('Are you sure you want to delete this service record?')) return;
    try {
      await applianceApi.deleteService(householdId, selectedAppliance.id, serviceId);
      loadApplianceDetails(selectedAppliance.id);
      loadAppliances();
    } catch (err) {
      alert(err.message || 'Failed to delete service record');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Summary Cards */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Appliances & Warranties</h2>
            <p className="text-xs text-slate-500 mt-1">
              Track household appliances, manufacturer warranties, and service maintenance records.
            </p>
          </div>

          {isAdminOrOwner && (
            <button
              onClick={handleOpenCreateAppliance}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all shadow-sm shadow-blue-500/20 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              Add Appliance
            </button>
          )}
        </div>

        {/* 4 Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Total Appliances</div>
              <div className="text-xl font-bold text-slate-900">{summary.total}</div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Active</div>
              <div className="text-xl font-bold text-slate-900">{summary.active}</div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Under Repair</div>
              <div className="text-xl font-bold text-slate-900">{summary.under_repair}</div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Expiring Soon</div>
              <div className="text-xl font-bold text-slate-900">{summary.expiring_soon_warranties}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Search & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name, brand, model or serial number..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPagination(p => ({ ...p, page: 1 }));
            }}
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPagination(p => ({ ...p, page: 1 }));
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setPagination(p => ({ ...p, page: 1 }));
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="under_repair">Under Repair</option>
            <option value="retired">Retired</option>
          </select>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value="created_at">Date Added</option>
            <option value="name">Name</option>
            <option value="purchase_date">Purchase Date</option>
            <option value="purchase_price">Price</option>
          </select>

          <button
            onClick={() => setSortOrder(o => (o === 'asc' ? 'desc' : 'asc'))}
            className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors text-slate-600"
            title={`Sort ${sortOrder === 'asc' ? 'Ascending' : 'Descending'}`}
          >
            {sortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}
          </button>

          {/* View Mode Switcher */}
          <div className="flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'grid'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'table'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Table View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {(searchTerm || selectedCategory || selectedStatus) && (
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('');
                setSelectedStatus('');
                setPagination(p => ({ ...p, page: 1 }));
              }}
              className="px-2.5 py-2 text-xs text-red-600 hover:bg-red-50 rounded-lg font-medium transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* 3. Appliances Grid */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
          <p className="text-xs">Loading household appliances...</p>
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200">
          {error}
        </div>
      ) : appliances.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
            <Wrench className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No appliances found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-6">
            {searchTerm || selectedCategory || selectedStatus
              ? 'Try adjusting your search criteria or clearing filters.'
              : 'Add refrigerators, ACs, washing machines, and electronics to track warranties and maintenance.'}
          </p>
          {isAdminOrOwner && !searchTerm && !selectedCategory && !selectedStatus && (
            <button
              onClick={handleOpenCreateAppliance}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              Add Your First Appliance
            </button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Appliance</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Serial No</th>
                  <th className="py-3 px-4">Purchase Info</th>
                  <th className="py-3 px-4">Warranty</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appliances.map((app) => (
                  <tr
                    key={app.id}
                    onClick={() => {
                      loadApplianceDetails(app.id);
                      setDetailsTab('overview');
                    }}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{app.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {app.brand || 'Unknown'} {app.model_number ? `• ${app.model_number}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
                        {app.category_name}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{app.location || '—'}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{app.serial_number || '—'}</td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{formatDate(app.purchase_date)}</div>
                      <div className="text-[11px] font-medium text-slate-800">
                        {formatCurrency(app.purchase_price, app.currency)}
                      </div>
                    </td>
                    <td className="py-3 px-4">{getWarrantyBadge(app.warranty_status)}</td>
                    <td className="py-3 px-4">{getStatusBadge(app.status)}</td>
                    <td className="py-3 px-4 text-right">
                      <span className="text-xs font-semibold text-blue-600 hover:text-blue-700">
                        View Details &rarr;
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {appliances.map((app) => (
            <div
              key={app.id}
              onClick={() => {
                loadApplianceDetails(app.id);
                setDetailsTab('overview');
              }}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between group"
            >
              <div>
                {/* Category & Status Row */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md truncate max-w-[150px]">
                    {app.category_name}
                  </span>
                  {getStatusBadge(app.status)}
                </div>

                {/* Name & Brand */}
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                  {app.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  {app.brand || 'Unknown Brand'} {app.model_number ? `• ${app.model_number}` : ''}
                </p>

                {/* Location & Specs */}
                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{app.location || 'Location unassigned'}</span>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 font-medium">Price:</span>
                    <span className="font-semibold text-slate-800">
                      {formatCurrency(app.purchase_price, app.currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400 font-medium">Purchased:</span>
                    <span className="font-medium text-slate-700">{formatDate(app.purchase_date)}</span>
                  </div>
                </div>
              </div>

              {/* Card Footer: Warranty Status & Action */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <div>{getWarrantyBadge(app.warranty_status)}</div>

                <div className="text-xs font-semibold text-blue-600 flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                  Details <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs">
          <div className="text-slate-500">
            Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
            {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} appliances
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setPagination(p => ({ ...p, page: Math.max(1, p.page - 1) }))}
              disabled={pagination.page <= 1}
              className="px-3 py-1.5 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="px-3 py-1.5 font-semibold text-slate-700">
              {pagination.page} / {pagination.totalPages}
            </span>
            <button
              onClick={() => setPagination(p => ({ ...p, page: Math.min(pagination.totalPages, p.page + 1) }))}
              disabled={pagination.page >= pagination.totalPages}
              className="px-3 py-1.5 border border-slate-300 rounded-lg font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 5. APPLIANCE DETAILS MODAL */}
      {/* ====================================================================== */}
      {selectedAppliance && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-md">
                    {selectedAppliance.category_name}
                  </span>
                  {getStatusBadge(selectedAppliance.status)}
                  {getWarrantyBadge(selectedAppliance.overall_warranty_status)}
                </div>
                <h2 className="text-xl font-bold text-slate-900">{selectedAppliance.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedAppliance.brand ? `${selectedAppliance.brand} ` : ''}
                  {selectedAppliance.model_number ? `• Model: ${selectedAppliance.model_number}` : ''}
                </p>
              </div>

              <button
                onClick={() => setSelectedAppliance(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Inner Tabs Navigation */}
            <div className="px-6 border-b border-slate-200 flex items-center gap-6 text-xs font-semibold bg-slate-50/50">
              <button
                onClick={() => setDetailsTab('overview')}
                className={`py-3 border-b-2 transition-colors ${
                  detailsTab === 'overview'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Overview
              </button>
              <button
                onClick={() => setDetailsTab('warranties')}
                className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
                  detailsTab === 'warranties'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Warranties ({selectedAppliance.warranties?.length || 0})
              </button>
              <button
                onClick={() => setDetailsTab('services')}
                className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
                  detailsTab === 'services'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Service History ({selectedAppliance.service_history?.length || 0})
              </button>
              <button
                onClick={() => setDetailsTab('documents')}
                className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
                  detailsTab === 'documents'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Documents ({applianceDocs.length})
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto flex-1">
              {loadingDetails ? (
                <div className="py-12 text-center text-slate-400">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                  <p className="text-xs">Loading details...</p>
                </div>
              ) : detailsTab === 'overview' ? (
                <div className="space-y-6">
                  {/* Specs Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/80 text-xs">
                    <div>
                      <div className="text-slate-400 font-medium">Location</div>
                      <div className="font-semibold text-slate-800 mt-0.5">{selectedAppliance.location || '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Serial Number</div>
                      <div className="font-semibold font-mono text-slate-800 mt-0.5">
                        {selectedAppliance.serial_number || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Purchase Date</div>
                      <div className="font-semibold text-slate-800 mt-0.5">{formatDate(selectedAppliance.purchase_date)}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Purchase Price</div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {formatCurrency(selectedAppliance.purchase_price, selectedAppliance.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Added By</div>
                      <div className="font-semibold text-slate-800 mt-0.5">{selectedAppliance.created_by_name || 'Member'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Added On</div>
                      <div className="font-semibold text-slate-800 mt-0.5">{formatDate(selectedAppliance.created_at)}</div>
                    </div>
                  </div>

                  {/* Description / Notes */}
                  {selectedAppliance.description && (
                    <div>
                      <h4 className="text-xs font-bold text-slate-700 mb-1">Notes & Description</h4>
                      <p className="text-xs text-slate-600 bg-white p-3 rounded-lg border border-slate-200 whitespace-pre-wrap">
                        {selectedAppliance.description}
                      </p>
                    </div>
                  )}

                  {/* Management Actions (Owner / Admin) */}
                  {isAdminOrOwner && (
                    <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                      <button
                        onClick={() => {
                          setApplianceToDelete(selectedAppliance);
                          setShowDeleteApplianceModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-red-600 hover:bg-red-50 text-xs font-semibold transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete Appliance
                      </button>

                      <button
                        onClick={() => handleOpenEditAppliance(selectedAppliance)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors shadow-sm"
                      >
                        <Edit3 className="w-4 h-4" />
                        Edit Appliance Details
                      </button>
                    </div>
                  )}
                </div>
              ) : detailsTab === 'warranties' ? (
                /* TAB 2: WARRANTIES */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">Warranties & Coverage</h4>
                      <p className="text-[11px] text-slate-500">Keep manufacturer and extended warranty contracts up to date.</p>
                    </div>
                    {isAdminOrOwner && (
                      <button
                        onClick={handleOpenAddWarranty}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Warranty
                      </button>
                    )}
                  </div>

                  {(!selectedAppliance.warranties || selectedAppliance.warranties.length === 0) ? (
                    <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-xl">
                      <Shield className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-medium text-slate-600">No warranties recorded</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Add a manufacturer or third-party warranty to track expiration.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedAppliance.warranties.map((w) => (
                        <div
                          key={w.id}
                          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-sm space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs text-slate-900 capitalize">
                                {w.warranty_type} Warranty
                              </span>
                              {getWarrantyBadge(w.status)}
                            </div>

                            {isAdminOrOwner && (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleOpenEditWarranty(w)}
                                  className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                  title="Edit Warranty"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteWarranty(w.id)}
                                  className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Delete Warranty"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-slate-600">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Provider:</span>
                              <span className="font-medium text-slate-800">{w.provider || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Start Date:</span>
                              <span className="font-medium text-slate-800">{formatDate(w.start_date)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">End Date:</span>
                              <span className="font-medium text-slate-800">{formatDate(w.end_date)}</span>
                            </div>
                          </div>

                          {w.warranty_notes && (
                            <p className="text-xs text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                              {w.warranty_notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : detailsTab === 'services' ? (
                /* TAB 3: SERVICE HISTORY */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">Service & Maintenance Records</h4>
                      <p className="text-[11px] text-slate-500">Track repairs, maintenance, filter replacements, and service costs.</p>
                    </div>
                    {isAdminOrOwner && (
                      <button
                        onClick={handleOpenAddService}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Log Service
                      </button>
                    )}
                  </div>

                  {(!selectedAppliance.service_history || selectedAppliance.service_history.length === 0) ? (
                    <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-xl">
                      <Wrench className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-medium text-slate-600">No service history</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Log routine maintenance or repairs to preserve appliance lifetime.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedAppliance.service_history.map((s) => (
                        <div
                          key={s.id}
                          className="p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-sm space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-slate-900">{s.service_type}</span>
                              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                                {formatDate(s.service_date)}
                              </span>
                            </div>

                            {isAdminOrOwner && (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleOpenEditService(s)}
                                  className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                  title="Edit Service Record"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteService(s.id)}
                                  className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Delete Service Record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-slate-600">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Service Provider:</span>
                              <span className="font-medium text-slate-800">{s.service_provider || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Cost:</span>
                              <span className="font-semibold text-slate-800">
                                {formatCurrency(s.service_cost, s.currency)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Next Service Date:</span>
                              <span className="font-medium text-slate-800">{formatDate(s.next_service_date)}</span>
                            </div>
                          </div>

                          {s.description && (
                            <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 whitespace-pre-wrap">
                              {s.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* TAB 4: APPLIANCE DOCUMENTS */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">Appliance Documents</h4>
                      <p className="text-[11px] text-slate-500">Invoices, user manuals, and warranty certificates for this appliance.</p>
                    </div>
                    {isAdminOrOwner && (
                      <button
                        onClick={() => {
                          setAppDocUploadFile(null);
                          setAppDocTitle(`${selectedAppliance.name} Document`);
                          setAppDocCategory('invoice');
                          setAppDocUploadError('');
                          setShowAppDocUploadModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Document
                      </button>
                    )}
                  </div>

                  {loadingApplianceDocs ? (
                    <div className="py-8 text-center text-slate-400 text-xs">Loading documents...</div>
                  ) : applianceDocs.length === 0 ? (
                    <div className="text-center py-8 border-2 border-dashed border-slate-200 rounded-xl">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-medium text-slate-600">No documents linked</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Upload invoices or instruction manuals for {selectedAppliance.name}.</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {applianceDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-sm flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-3 truncate">
                            <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center shrink-0 border border-slate-100">
                              <FileText className="w-4 h-4 text-blue-600" />
                            </div>
                            <div className="truncate">
                              <div className="font-bold text-slate-900 truncate">{doc.title}</div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {doc.category?.toUpperCase()} • {doc.original_filename} • {formatDate(doc.created_at)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => documentApi.downloadFile(householdId, doc.id, doc.original_filename)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              title="Download Document"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 6. ADD / EDIT APPLIANCE MODAL */}
      {/* ====================================================================== */}
      {showAddEditApplianceModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingAppliance ? 'Edit Appliance' : 'Add New Appliance'}
              </h3>
              <button
                onClick={() => setShowAddEditApplianceModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAppliance} className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {applianceFormError && (
                <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {applianceFormError}
                </div>
              )}

              {/* Name & Category */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Appliance Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Smart Double Door Refrigerator"
                  value={applianceForm.name}
                  onChange={(e) => setApplianceForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={applianceForm.category_id}
                    onChange={(e) => setApplianceForm(f => ({ ...f, category_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs bg-white"
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={applianceForm.status}
                    onChange={(e) => setApplianceForm(f => ({ ...f, status: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="under_repair">Under Repair</option>
                    <option value="retired">Retired</option>
                  </select>
                </div>
              </div>

              {/* Brand & Model */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Brand</label>
                  <input
                    type="text"
                    placeholder="e.g. Samsung, LG, Daikin"
                    value={applianceForm.brand}
                    onChange={(e) => setApplianceForm(f => ({ ...f, brand: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Model Number</label>
                  <input
                    type="text"
                    placeholder="e.g. RF28R7351SR"
                    value={applianceForm.model_number}
                    onChange={(e) => setApplianceForm(f => ({ ...f, model_number: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              {/* Serial & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Serial Number</label>
                  <input
                    type="text"
                    placeholder="e.g. SN-987456123"
                    value={applianceForm.serial_number}
                    onChange={(e) => setApplianceForm(f => ({ ...f, serial_number: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Location in Home</label>
                  <input
                    type="text"
                    placeholder="e.g. Kitchen, Master Bedroom, Balcony"
                    value={applianceForm.location}
                    onChange={(e) => setApplianceForm(f => ({ ...f, location: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              {/* Purchase Date & Price */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1">Purchase Date</label>
                  <input
                    type="date"
                    value={applianceForm.purchase_date}
                    onChange={(e) => setApplianceForm(f => ({ ...f, purchase_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div className="sm:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1">Purchase Price</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 45000"
                    value={applianceForm.purchase_price}
                    onChange={(e) => setApplianceForm(f => ({ ...f, purchase_price: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div className="sm:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1">Currency</label>
                  <select
                    value={applianceForm.currency}
                    onChange={(e) => setApplianceForm(f => ({ ...f, currency: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs bg-white"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Additional specifications, dealer notes, or accessories..."
                  value={applianceForm.description}
                  onChange={(e) => setApplianceForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEditApplianceModal(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAppliance}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm disabled:opacity-50"
                >
                  {savingAppliance ? 'Saving...' : editingAppliance ? 'Save Changes' : 'Create Appliance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 7. ADD / EDIT WARRANTY MODAL */}
      {/* ====================================================================== */}
      {showWarrantyModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-900">
                {editingWarranty ? 'Edit Warranty' : 'Add Warranty Record'}
              </h3>
              <button
                onClick={() => setShowWarrantyModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWarranty} className="space-y-3 text-xs">
              {warrantyFormError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {warrantyFormError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Warranty Type</label>
                <select
                  value={warrantyForm.warranty_type}
                  onChange={(e) => setWarrantyForm(f => ({ ...f, warranty_type: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                >
                  <option value="manufacturer">Manufacturer Warranty</option>
                  <option value="extended">Extended Warranty</option>
                  <option value="other">Other / Third-Party</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Provider / Issuer</label>
                <input
                  type="text"
                  placeholder="e.g. Samsung Care, Reliance ResQ, Geek Squad"
                  value={warrantyForm.provider}
                  onChange={(e) => setWarrantyForm(f => ({ ...f, provider: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={warrantyForm.start_date}
                    onChange={(e) => setWarrantyForm(f => ({ ...f, start_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={warrantyForm.end_date}
                    onChange={(e) => setWarrantyForm(f => ({ ...f, end_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Coverage Notes</label>
                <textarea
                  rows={2}
                  placeholder="Terms, exclusions, toll-free number, invoice registration..."
                  value={warrantyForm.warranty_notes}
                  onChange={(e) => setWarrantyForm(f => ({ ...f, warranty_notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWarrantyModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingWarranty}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 shadow-sm"
                >
                  {savingWarranty ? 'Saving...' : editingWarranty ? 'Update Warranty' : 'Add Warranty'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 8. ADD / EDIT SERVICE RECORD MODAL */}
      {/* ====================================================================== */}
      {showServiceModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-900">
                {editingService ? 'Edit Service Record' : 'Log Maintenance / Service'}
              </h3>
              <button
                onClick={() => setShowServiceModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3 text-xs">
              {serviceFormError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {serviceFormError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Service Type *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Annual Deep Cleaning, Gas Refill, Motor Repair"
                  value={serviceForm.service_type}
                  onChange={(e) => setServiceForm(f => ({ ...f, service_type: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Service Date *</label>
                  <input
                    type="date"
                    required
                    value={serviceForm.service_date}
                    onChange={(e) => setServiceForm(f => ({ ...f, service_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Next Service Date</label>
                  <input
                    type="date"
                    value={serviceForm.next_service_date}
                    onChange={(e) => setServiceForm(f => ({ ...f, next_service_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Service Provider / Technician</label>
                <input
                  type="text"
                  placeholder="e.g. Urban Company, Samsung Service Center, Local Tech"
                  value={serviceForm.service_provider}
                  onChange={(e) => setServiceForm(f => ({ ...f, service_provider: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Service Cost</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 1500"
                    value={serviceForm.service_cost}
                    onChange={(e) => setServiceForm(f => ({ ...f, service_cost: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Currency</label>
                  <select
                    value={serviceForm.currency}
                    onChange={(e) => setServiceForm(f => ({ ...f, currency: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Work Description / Parts Replaced</label>
                <textarea
                  rows={2}
                  placeholder="Details of repair, parts replaced, technician contact..."
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowServiceModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingService}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 shadow-sm"
                >
                  {savingService ? 'Saving...' : editingService ? 'Update Record' : 'Log Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 9. DELETE CONFIRMATION MODAL */}
      {/* ====================================================================== */}
      {showDeleteApplianceModal && applianceToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-slate-900 text-center mb-1">Delete Appliance</h3>
            <p className="text-xs text-slate-500 text-center mb-6">
              Are you sure you want to delete <span className="font-semibold text-slate-800">"{applianceToDelete.name}"</span>?
              All associated warranty records and service history will also be permanently deleted.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteApplianceModal(false);
                  setApplianceToDelete(null);
                }}
                className="w-full py-2 px-3 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAppliance}
                className="w-full py-2 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-sm transition-colors"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 10. UPLOAD DOCUMENT FOR SELECTED APPLIANCE MODAL                       */}
      {/* ====================================================================== */}
      {showAppDocUploadModal && selectedAppliance && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-600" />
                Upload Document for {selectedAppliance.name}
              </h3>
              <button
                onClick={() => setShowAppDocUploadModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAppDocUploadSubmit} className="space-y-3 text-xs">
              {appDocUploadError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {appDocUploadError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">File * (PDF, PNG, JPG up to 15MB)</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setAppDocUploadFile(e.target.files?.[0] || null)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Invoice / Manual / Warranty Card"
                  value={appDocTitle}
                  onChange={(e) => setAppDocTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={appDocCategory}
                  onChange={(e) => setAppDocCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                >
                  <option value="invoice">Invoice / Bill</option>
                  <option value="warranty">Warranty Card</option>
                  <option value="manual">User Manual</option>
                  <option value="receipt">Repair Receipt</option>
                  <option value="other">Other Document</option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAppDocUploadModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={appDocUploading || !appDocUploadFile}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 shadow-sm"
                >
                  {appDocUploading ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
