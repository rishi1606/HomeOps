import React, { useState, useEffect, useRef } from 'react';
import { documentApi, applianceApi } from '../services/api.js';
import {
  FileText,
  Upload,
  Search,
  Filter,
  Download,
  Eye,
  Trash2,
  Edit3,
  X,
  File,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Clock,
  Tag,
  Wrench,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  FolderOpen,
  LayoutGrid,
  List
} from 'lucide-react';

export default function DocumentsView({ householdId, userRole, isAdminOrOwner, filterApplianceId = null }) {
  // Data state
  const [documents, setDocuments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [appliances, setAppliances] = useState([]);
  const [summary, setSummary] = useState({
    total_documents: 0,
    total_storage_bytes: 0,
    active_categories_count: 0
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1
  });

  // Filter & Search state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedAppliance, setSelectedAppliance] = useState(filterApplianceId ? String(filterApplianceId) : '');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

  // Loading & Error states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Selected document for details / edit / preview / delete
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  // Upload Form state
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadApplianceId, setUploadApplianceId] = useState(filterApplianceId ? String(filterApplianceId) : '');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Edit Metadata Form state
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editApplianceId, setEditApplianceId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete state
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef(null);

  // Load categories and household appliances on mount
  useEffect(() => {
    loadCategories();
    if (householdId) {
      loadAppliances();
    }
  }, [householdId]);

  // Reload documents on filter or pagination change
  useEffect(() => {
    if (householdId) {
      loadDocuments();
    } else {
      setLoading(false);
    }
  }, [householdId, searchTerm, selectedCategory, selectedAppliance, sortBy, sortOrder, pagination.page]);

  const loadCategories = async () => {
    try {
      const res = await documentApi.getCategories();
      if (res.success) {
        setCategories(res.data);
      }
    } catch (err) {
      console.error('Failed to load document categories:', err);
    }
  };

  const loadAppliances = async () => {
    try {
      const res = await applianceApi.list(householdId, { limit: 100 });
      if (res.success) {
        setAppliances(res.data);
      }
    } catch (err) {
      console.error('Failed to load appliances for document linking:', err);
    }
  };

  const loadDocuments = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await documentApi.list(householdId, {
        search: searchTerm,
        category: selectedCategory,
        applianceId: selectedAppliance,
        sortBy,
        sortOrder,
        page: pagination.page,
        limit: pagination.limit
      });

      if (res.success) {
        setDocuments(res.data);
        if (res.summary) setSummary(res.summary);
        if (res.pagination) setPagination(res.pagination);
      }
    } catch (err) {
      console.error('Failed to load documents:', err);
      setError(err.message || 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  // Helper formatting functions
  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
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

  const getCategoryBadge = (categoryKey) => {
    const colorMap = {
      invoice: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      warranty: 'bg-blue-50 text-blue-700 border-blue-200',
      manual: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      bill: 'bg-amber-50 text-amber-700 border-amber-200',
      receipt: 'bg-orange-50 text-orange-700 border-orange-200',
      property: 'bg-purple-50 text-purple-700 border-purple-200',
      insurance: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      agreement: 'bg-rose-50 text-rose-700 border-rose-200',
      other: 'bg-slate-100 text-slate-700 border-slate-200'
    };

    const labelMap = {
      invoice: 'Invoice',
      warranty: 'Warranty',
      manual: 'Manual',
      bill: 'Utility Bill',
      receipt: 'Receipt',
      property: 'Property',
      insurance: 'Insurance',
      agreement: 'Agreement',
      other: 'Other'
    };

    const cls = colorMap[categoryKey] || colorMap.other;
    const lbl = labelMap[categoryKey] || categoryKey;

    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${cls}`}>
        {lbl}
      </span>
    );
  };

  const getFileIcon = (mimeType, ext) => {
    if (mimeType?.includes('pdf') || ext === '.pdf') {
      return <FileText className="w-6 h-6 text-red-500" />;
    }
    if (mimeType?.includes('image') || ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      return <ImageIcon className="w-6 h-6 text-blue-500" />;
    }
    return <File className="w-6 h-6 text-slate-500" />;
  };

  // ==========================================================================
  // UPLOAD ACTIONS
  // ==========================================================================
  const handleOpenUpload = (preselectedApplianceId = null) => {
    setUploadFile(null);
    setUploadTitle('');
    setUploadCategory(categories[0]?.id || 'invoice');
    setUploadDescription('');
    setUploadApplianceId(preselectedApplianceId ? String(preselectedApplianceId) : (filterApplianceId ? String(filterApplianceId) : ''));
    setUploadError('');
    setShowUploadModal(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const processSelectedFile = (file) => {
    const allowed = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();

    if (!allowed.includes(ext)) {
      setUploadError(`Unsupported file format. Please upload PDF, JPG, PNG, or WebP.`);
      setUploadFile(null);
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setUploadError('File size exceeds the 15MB limit.');
      setUploadFile(null);
      return;
    }

    setUploadFile(file);
    setUploadError('');
    // Auto-fill title from filename if title is empty
    if (!uploadTitle.trim()) {
      const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
      setUploadTitle(nameWithoutExt);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadError('Please select a file to upload');
      return;
    }
    if (!uploadTitle.trim()) {
      setUploadError('Document title is required');
      return;
    }

    setUploading(true);
    setUploadError('');

    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('title', uploadTitle.trim());
      formData.append('category', uploadCategory);
      if (uploadDescription.trim()) {
        formData.append('description', uploadDescription.trim());
      }
      if (uploadApplianceId && uploadApplianceId !== 'none') {
        formData.append('applianceId', uploadApplianceId);
      }

      const res = await documentApi.upload(householdId, formData);
      if (res.success) {
        setShowUploadModal(false);
        loadDocuments();
      }
    } catch (err) {
      setUploadError(err.message || 'Failed to upload document');
    } finally {
      setUploading(false);
    }
  };

  // ==========================================================================
  // PREVIEW & DOWNLOAD ACTIONS
  // ==========================================================================
  const handleOpenPreview = async (doc) => {
    setSelectedDoc(doc);
    setPreviewError('');
    setPreviewLoading(true);
    setShowPreviewModal(true);

    try {
      if (previewBlobUrl) {
        window.URL.revokeObjectURL(previewBlobUrl);
      }
      const url = await documentApi.fetchPreviewBlobUrl(householdId, doc.id);
      setPreviewBlobUrl(url);
    } catch (err) {
      setPreviewError(err.message || 'Failed to load preview');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleClosePreview = () => {
    if (previewBlobUrl) {
      window.URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setShowPreviewModal(false);
  };

  const handleDownload = async (doc) => {
    try {
      await documentApi.downloadFile(householdId, doc.id, doc.original_filename);
    } catch (err) {
      alert(err.message || 'Download failed');
    }
  };

  // ==========================================================================
  // EDIT METADATA ACTIONS
  // ==========================================================================
  const handleOpenEdit = (doc) => {
    setSelectedDoc(doc);
    setEditTitle(doc.title || '');
    setEditCategory(doc.category || 'other');
    setEditDescription(doc.description || '');
    setEditApplianceId(doc.appliance_id ? String(doc.appliance_id) : '');
    setEditError('');
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTitle.trim()) {
      setEditError('Document title is required');
      return;
    }

    setSavingEdit(true);
    setEditError('');

    try {
      const res = await documentApi.update(householdId, selectedDoc.id, {
        title: editTitle.trim(),
        category: editCategory,
        description: editDescription.trim(),
        applianceId: editApplianceId || null
      });

      if (res.success) {
        setShowEditModal(false);
        if (selectedDoc) {
          setSelectedDoc(prev => ({ ...prev, ...res.data }));
        }
        loadDocuments();
      }
    } catch (err) {
      setEditError(err.message || 'Failed to update metadata');
    } finally {
      setSavingEdit(false);
    }
  };

  // ==========================================================================
  // DELETE ACTIONS
  // ==========================================================================
  const handleOpenDelete = (doc) => {
    setSelectedDoc(doc);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedDoc) return;
    setDeleting(true);
    try {
      await documentApi.delete(householdId, selectedDoc.id);
      setShowDeleteModal(false);
      if (showDetailsModal) setShowDetailsModal(false);
      setSelectedDoc(null);
      loadDocuments();
    } catch (err) {
      alert(err.message || 'Failed to delete document');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Summary Cards */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Household Documents</h2>
            <p className="text-xs text-slate-500 mt-1">
              Store, organize, and view invoices, warranties, manuals, utility bills, and agreements safely.
            </p>
          </div>

          {isAdminOrOwner && (
            <button
              onClick={() => handleOpenUpload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all shadow-sm shadow-blue-500/20 active:scale-95"
            >
              <Upload className="w-4 h-4" />
              Upload Document
            </button>
          )}
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Total Documents</div>
              <div className="text-xl font-bold text-slate-900">{summary.total_documents}</div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Storage Used</div>
              <div className="text-xl font-bold text-slate-900">{formatBytes(summary.total_storage_bytes)}</div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Categories</div>
              <div className="text-xl font-bold text-slate-900">{summary.active_categories_count} Active</div>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500 font-medium">Linked Appliances</div>
              <div className="text-xl font-bold text-slate-900">
                {documents.filter(d => d.appliance_id).length} Linked
              </div>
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
            placeholder="Search documents by title or original file name..."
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

          {/* Appliance Filter */}
          <select
            value={selectedAppliance}
            onChange={(e) => {
              setSelectedAppliance(e.target.value);
              setPagination(p => ({ ...p, page: 1 }));
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none max-w-[170px] truncate"
          >
            <option value="">All Appliances</option>
            {appliances.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
          >
            <option value="created_at">Date Uploaded</option>
            <option value="title">Title</option>
            <option value="original_filename">Filename</option>
            <option value="file_size">File Size</option>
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

          {(searchTerm || selectedCategory || selectedAppliance) && (
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('');
                setSelectedAppliance('');
                setPagination(p => ({ ...p, page: 1 }));
              }}
              className="px-2.5 py-2 text-xs text-red-600 hover:bg-red-50 rounded-lg font-medium transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* 3. Documents Grid */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
          <p className="text-xs">Loading household documents...</p>
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200">
          {error}
        </div>
      ) : documents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No documents found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-6">
            {searchTerm || selectedCategory || selectedAppliance
              ? 'Try adjusting your search criteria or clearing filters.'
              : 'Keep all receipts, appliance invoices, user manuals, and contracts in one safe place.'}
          </p>
          {isAdminOrOwner && !searchTerm && !selectedCategory && !selectedAppliance && (
            <button
              onClick={() => handleOpenUpload()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm transition-all"
            >
              <Upload className="w-4 h-4" />
              Upload First Document
            </button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Document</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Linked Appliance</th>
                  <th className="py-3 px-4">File Details</th>
                  <th className="py-3 px-4">Uploaded</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center shrink-0 border border-slate-100">
                          {getFileIcon(doc.mime_type, doc.file_extension)}
                        </div>
                        <div>
                          <div
                            onClick={() => {
                              setSelectedDoc(doc);
                              setShowDetailsModal(true);
                            }}
                            className="font-bold text-slate-900 hover:text-blue-600 cursor-pointer transition-colors"
                          >
                            {doc.title}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono truncate max-w-xs">
                            {doc.original_filename}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">{getCategoryBadge(doc.category)}</td>
                    <td className="py-3 px-4">
                      {doc.appliance_name ? (
                        <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                          <Wrench className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[150px]">{doc.appliance_name}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <span className="uppercase text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded mr-1.5">
                        {doc.file_extension}
                      </span>
                      <span>{formatBytes(doc.file_size)}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{formatDate(doc.created_at)}</div>
                      <div className="text-[11px] text-slate-400">{doc.uploaded_by_name || 'Member'}</div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handlePreview(doc.id)}
                          className="p-1.5 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          title="Preview Document"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDownload(doc.id, doc.original_filename)}
                          className="p-1.5 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          title="Download File"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {isAdminOrOwner && (
                          <button
                            onClick={() => {
                              setSelectedDoc(doc);
                              setShowDeleteModal(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete Document"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between group"
            >
              <div>
                {/* Top Category & Type Icon */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center shrink-0 border border-slate-100 group-hover:scale-105 transition-transform">
                    {getFileIcon(doc.mime_type, doc.file_extension)}
                  </div>
                  <div>{getCategoryBadge(doc.category)}</div>
                </div>

                {/* Title & Filename */}
                <h3
                  onClick={() => {
                    setSelectedDoc(doc);
                    setShowDetailsModal(true);
                  }}
                  className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1 cursor-pointer"
                  title={doc.title}
                >
                  {doc.title}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate font-mono">
                  {doc.original_filename}
                </p>

                {/* Associated Appliance badge */}
                {doc.appliance_name && (
                  <div className="mt-3">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50/70 text-blue-700 border border-blue-200 truncate max-w-full">
                      <Wrench className="w-3 h-3 text-blue-500 shrink-0" />
                      <span className="truncate">{doc.appliance_name}</span>
                    </span>
                  </div>
                )}

                {/* Meta details */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>{formatBytes(doc.file_size)}</span>
                  <span>{formatDate(doc.created_at)}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <button
                  onClick={() => handleOpenPreview(doc)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleDownload(doc)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                    title="Download File"
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                      setSelectedDoc(doc);
                      setShowDetailsModal(true);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                    title="View Details"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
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
            {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} documents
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
      {/* 5. UPLOAD DOCUMENT MODAL                                               */}
      {/* ====================================================================== */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-5 h-5 text-blue-600" />
                Upload Document
              </h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {uploadError && (
                <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {uploadError}
                </div>
              )}

              {/* Drag and Drop Zone */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select File *</label>
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                    isDragging
                      ? 'border-blue-500 bg-blue-50/50'
                      : uploadFile
                      ? 'border-emerald-300 bg-emerald-50/20'
                      : 'border-slate-300 hover:border-blue-400 bg-slate-50/50'
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                  />

                  {uploadFile ? (
                    <div className="flex items-center justify-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-slate-800 text-xs truncate max-w-[250px]">
                          {uploadFile.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatBytes(uploadFile.size)} • Click or drop to replace
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <div className="font-semibold text-slate-800 text-xs">
                        Drag & drop your document here, or <span className="text-blue-600">browse</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Supports PDF, PNG, JPG, JPEG, WebP (Up to 15MB)
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Title & Category */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Refrigerator Purchase Invoice"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Linked Appliance (Optional)</label>
                  <select
                    value={uploadApplianceId}
                    onChange={(e) => setUploadApplianceId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs bg-white"
                  >
                    <option value="">None (General Household)</option>
                    {appliances.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.brand || 'Appliance'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Additional context, warranty terms, or vendor notes..."
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !uploadFile}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm disabled:opacity-50 flex items-center gap-2"
                >
                  {uploading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    'Upload Document'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 6. DOCUMENT DETAILS MODAL                                              */}
      {/* ====================================================================== */}
      {showDetailsModal && selectedDoc && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center shrink-0 border border-slate-100">
                  {getFileIcon(selectedDoc.mime_type, selectedDoc.file_extension)}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    {getCategoryBadge(selectedDoc.category)}
                    <span className="text-[11px] font-mono text-slate-400 uppercase">
                      {selectedDoc.file_extension?.replace('.', '')}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{selectedDoc.title}</h3>
                </div>
              </div>

              <button
                onClick={() => setShowDetailsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {/* File Specs Grid */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px]">Original Filename:</span>
                  <span className="font-mono text-slate-800 font-semibold truncate block" title={selectedDoc.original_filename}>
                    {selectedDoc.original_filename}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">File Size:</span>
                  <span className="font-semibold text-slate-800">{formatBytes(selectedDoc.file_size)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Uploaded By:</span>
                  <span className="font-semibold text-slate-800">{selectedDoc.uploader_name || 'Member'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Upload Date:</span>
                  <span className="font-semibold text-slate-800">{formatDate(selectedDoc.created_at)}</span>
                </div>
              </div>

              {/* Linked Appliance */}
              {selectedDoc.appliance_name && (
                <div className="p-3 rounded-xl border border-blue-100 bg-blue-50/40 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-blue-600 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">{selectedDoc.appliance_name}</div>
                      <div className="text-[10px] text-slate-500">
                        {selectedDoc.appliance_brand ? `Brand: ${selectedDoc.appliance_brand}` : 'Household Appliance'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Description */}
              {selectedDoc.description && (
                <div>
                  <h4 className="font-bold text-slate-700 mb-1">Notes & Description</h4>
                  <p className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-slate-600 whitespace-pre-wrap">
                    {selectedDoc.description}
                  </p>
                </div>
              )}

              {/* Actions Footer */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenPreview(selectedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                    Preview
                  </button>

                  <button
                    onClick={() => handleDownload(selectedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </button>
                </div>

                {isAdminOrOwner && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleOpenEdit(selectedDoc);
                      }}
                      className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                      title="Edit Metadata"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => {
                        setShowDetailsModal(false);
                        handleOpenDelete(selectedDoc);
                      }}
                      className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Delete Document"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 7. PREVIEW MODAL                                                       */}
      {/* ====================================================================== */}
      {showPreviewModal && selectedDoc && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2 truncate">
                {getFileIcon(selectedDoc.mime_type, selectedDoc.file_extension)}
                <span className="font-bold text-sm text-slate-900 truncate">{selectedDoc.title}</span>
                <span className="text-xs text-slate-400 font-mono">({selectedDoc.original_filename})</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleDownload(selectedDoc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  onClick={handleClosePreview}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Viewer Body */}
            <div className="flex-1 bg-slate-900/10 flex items-center justify-center overflow-auto p-4 relative">
              {previewLoading ? (
                <div className="text-center text-slate-500">
                  <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
                  <p className="text-xs">Loading secure document preview...</p>
                </div>
              ) : previewError ? (
                <div className="p-6 text-center max-w-sm bg-white rounded-xl shadow-sm border border-red-200">
                  <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
                  <div className="font-bold text-sm text-slate-800">Preview Unavailable</div>
                  <p className="text-xs text-slate-500 mt-1 mb-4">{previewError}</p>
                  <button
                    onClick={() => handleDownload(selectedDoc)}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold text-xs"
                  >
                    Download File Instead
                  </button>
                </div>
              ) : previewBlobUrl ? (
                selectedDoc.mime_type?.includes('pdf') || selectedDoc.file_extension === '.pdf' ? (
                  <iframe
                    src={previewBlobUrl}
                    title={selectedDoc.title}
                    className="w-full h-full rounded-xl border border-slate-300 bg-white"
                  />
                ) : (
                  <img
                    src={previewBlobUrl}
                    alt={selectedDoc.title}
                    className="max-h-full max-w-full object-contain rounded-xl shadow-md"
                  />
                )
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 8. EDIT METADATA MODAL                                                 */}
      {/* ====================================================================== */}
      {showEditModal && selectedDoc && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-900">Edit Document Metadata</h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              {editError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {editError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Linked Appliance</label>
                <select
                  value={editApplianceId}
                  onChange={(e) => setEditApplianceId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                >
                  <option value="">None (General Household)</option>
                  {appliances.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.brand || 'Appliance'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description / Notes</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 shadow-sm"
                >
                  {savingEdit ? 'Saving...' : 'Save Metadata'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* 9. DELETE CONFIRMATION MODAL                                           */}
      {/* ====================================================================== */}
      {showDeleteModal && selectedDoc && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-slate-900 text-center mb-1">Delete Document</h3>
            <p className="text-xs text-slate-500 text-center mb-6">
              Are you sure you want to permanently delete <span className="font-semibold text-slate-800">"{selectedDoc.title}"</span>?
              The physical file will be removed from storage. This action cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                }}
                className="w-full py-2 px-3 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="w-full py-2 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-sm transition-colors disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
