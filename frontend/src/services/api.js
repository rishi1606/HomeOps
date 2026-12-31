export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const ACCESS_TOKEN_KEY = 'homeops_access_token';
const REFRESH_TOKEN_KEY = 'homeops_refresh_token';

const getStoredToken = (key) => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const setAuthTokens = (data) => {
  try {
    if (typeof localStorage === 'undefined' || !data) return;
    if (data.accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, data.accessToken);
    if (data.refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
};

const clearAuthTokens = () => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
};

const buildAuthHeaders = (extraHeaders = {}) => {
  const token = getStoredToken(ACCESS_TOKEN_KEY);
  return token && !extraHeaders.Authorization
    ? { ...extraHeaders, Authorization: `Bearer ${token}` }
    : { ...extraHeaders };
};

/**
 * Universal fetch wrapper with credentials (cookies) and Bearer token fallback included.
 * Automatically attempts token refresh on 401 expiration.
 */
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

export const apiRequest = async (endpoint, options = {}) => {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...buildAuthHeaders(options.headers || {})
  };

  const config = {
    ...options,
    headers,
    credentials: 'include' // Sends HTTP-only cookies when same-site/allowed
  };

  if (options.body && typeof options.body === 'object' && !isFormData) {
    config.body = JSON.stringify(options.body);
  }

  try {
    let response = await fetch(url, config);

    // Handle 401 Token Expired: attempt refresh rotation once
    if (response.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh') && !endpoint.includes('/auth/register')) {
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const storedRefresh = getStoredToken(REFRESH_TOKEN_KEY);
          const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            ...(storedRefresh ? { body: JSON.stringify({ refreshToken: storedRefresh }) } : {})
          });

          if (refreshRes.ok) {
            const refreshData = await refreshRes.json().catch(() => ({}));
            if (refreshData?.data) setAuthTokens(refreshData.data);
            processQueue(null, refreshData?.data?.accessToken || null);
            isRefreshing = false;
            // Retry original request with refreshed Bearer token
            response = await fetch(url, {
              ...config,
              headers: {
                ...config.headers,
                ...buildAuthHeaders()
              }
            });
          } else {
            clearAuthTokens();
            processQueue(new Error('Refresh failed'), null);
            isRefreshing = false;
          }
        } catch (refreshErr) {
          clearAuthTokens();
          processQueue(refreshErr, null);
          isRefreshing = false;
        }
      } else {
        // Wait for active refresh
        await new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        });
        response = await fetch(url, {
          ...config,
          headers: {
            ...config.headers,
            ...buildAuthHeaders()
          }
        });
      }
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Request failed');
    }
    return data;
  } catch (err) {
    throw err;
  }
};

export const authApi = {
  register: async (userData) => {
    const res = await apiRequest('/auth/register', { method: 'POST', body: userData });
    if (res?.data) setAuthTokens(res.data);
    return res;
  },
  login: async (credentials) => {
    const res = await apiRequest('/auth/login', { method: 'POST', body: credentials });
    if (res?.data) setAuthTokens(res.data);
    return res;
  },
  logout: async () => {
    const storedRefresh = getStoredToken(REFRESH_TOKEN_KEY);
    try {
      return await apiRequest('/auth/logout', {
        method: 'POST',
        ...(storedRefresh ? { body: { refreshToken: storedRefresh } } : {})
      });
    } finally {
      clearAuthTokens();
    }
  },
  logoutAll: async () => {
    try {
      return await apiRequest('/auth/logout-all', { method: 'POST' });
    } finally {
      clearAuthTokens();
    }
  },
  getMe: () => apiRequest('/auth/me', { method: 'GET' }),
  forgotPassword: (email) => apiRequest('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (data) => apiRequest('/auth/reset-password', { method: 'POST', body: data }),
  changePassword: (data) => apiRequest('/auth/change-password', { method: 'POST', body: data })
};

export const householdApi = {
  list: () => apiRequest('/households', { method: 'GET' }),
  get: (householdId) => apiRequest(`/households/${householdId}`, { method: 'GET' }),
  getDashboardOverview: (householdId) => apiRequest(`/households/${householdId}/dashboard-overview`, { method: 'GET' }),
  create: (data) => apiRequest('/households', { method: 'POST', body: data }),
  update: (householdId, data) => apiRequest(`/households/${householdId}`, { method: 'PATCH', body: data }),
  delete: (householdId) => apiRequest(`/households/${householdId}`, { method: 'DELETE' }),
  
  // Member APIs
  getMembers: (householdId) => apiRequest(`/households/${householdId}/members`, { method: 'GET' }),
  updateMemberRole: (householdId, memberId, role) => 
    apiRequest(`/households/${householdId}/members/${memberId}`, { method: 'PATCH', body: { role } }),
  removeMember: (householdId, memberId) => 
    apiRequest(`/households/${householdId}/members/${memberId}`, { method: 'DELETE' }),
  
  // Invitation APIs
  getInvitations: (householdId) => apiRequest(`/households/${householdId}/invitations`, { method: 'GET' }),
  createInvitation: (householdId, data) => 
    apiRequest(`/households/${householdId}/invitations`, { method: 'POST', body: data }),
  revokeInvitation: (householdId, invitationId) => 
    apiRequest(`/households/${householdId}/invitations/${invitationId}`, { method: 'DELETE' })
};

export const invitationApi = {
  getDetails: (token) => apiRequest(`/invitations/details?token=${encodeURIComponent(token)}`, { method: 'GET' }),
  accept: (token) => apiRequest('/invitations/accept', { method: 'POST', body: { token } })
};

export const applianceApi = {
  getCategories: () => apiRequest('/appliance-categories', { method: 'GET' }),
  list: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.category_id) query.append('category_id', params.category_id);
    if (params.status) query.append('status', params.status);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.sortOrder) query.append('sortOrder', params.sortOrder);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/appliances${queryString}`, { method: 'GET' });
  },
  get: (householdId, applianceId) => apiRequest(`/households/${householdId}/appliances/${applianceId}`, { method: 'GET' }),
  create: (householdId, data) => apiRequest(`/households/${householdId}/appliances`, { method: 'POST', body: data }),
  update: (householdId, applianceId, data) => apiRequest(`/households/${householdId}/appliances/${applianceId}`, { method: 'PATCH', body: data }),
  delete: (householdId, applianceId) => apiRequest(`/households/${householdId}/appliances/${applianceId}`, { method: 'DELETE' }),

  // Warranties
  addWarranty: (householdId, applianceId, data) => 
    apiRequest(`/households/${householdId}/appliances/${applianceId}/warranties`, { method: 'POST', body: data }),
  updateWarranty: (householdId, applianceId, warrantyId, data) => 
    apiRequest(`/households/${householdId}/appliances/${applianceId}/warranties/${warrantyId}`, { method: 'PATCH', body: data }),
  deleteWarranty: (householdId, applianceId, warrantyId) => 
    apiRequest(`/households/${householdId}/appliances/${applianceId}/warranties/${warrantyId}`, { method: 'DELETE' }),

  // Service History
  addService: (householdId, applianceId, data) => 
    apiRequest(`/households/${householdId}/appliances/${applianceId}/services`, { method: 'POST', body: data }),
  updateService: (householdId, applianceId, serviceId, data) => 
    apiRequest(`/households/${householdId}/appliances/${applianceId}/services/${serviceId}`, { method: 'PATCH', body: data }),
  deleteService: (householdId, applianceId, serviceId) => 
    apiRequest(`/households/${householdId}/appliances/${applianceId}/services/${serviceId}`, { method: 'DELETE' })
};

export const documentApi = {
  getCategories: () => apiRequest('/document-categories', { method: 'GET' }),
  list: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.category) query.append('category', params.category);
    if (params.applianceId) query.append('applianceId', params.applianceId);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.sortOrder) query.append('sortOrder', params.sortOrder);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/documents${queryString}`, { method: 'GET' });
  },
  get: (householdId, documentId) => 
    apiRequest(`/households/${householdId}/documents/${documentId}`, { method: 'GET' }),
  upload: (householdId, formData) => 
    apiRequest(`/households/${householdId}/documents`, { method: 'POST', body: formData }),
  update: (householdId, documentId, data) => 
    apiRequest(`/households/${householdId}/documents/${documentId}`, { method: 'PATCH', body: data }),
  delete: (householdId, documentId) => 
    apiRequest(`/households/${householdId}/documents/${documentId}`, { method: 'DELETE' }),

  downloadFile: async (householdId, documentId, originalFilename) => {
    const res = await fetch(`${API_BASE_URL}/households/${householdId}/documents/${documentId}/download`, {
      credentials: 'include',
      headers: buildAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Download failed' }));
      throw new Error(err.message || 'Download failed');
    }
    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = originalFilename || 'document';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(downloadUrl);
  },

  fetchPreviewBlobUrl: async (householdId, documentId) => {
    const res = await fetch(`${API_BASE_URL}/households/${householdId}/documents/${documentId}/preview`, {
      credentials: 'include',
      headers: buildAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Preview failed' }));
      throw new Error(err.message || 'Preview failed');
    }
    const blob = await res.blob();
    return window.URL.createObjectURL(blob);
  }
};

export const financeApi = {
  // Categories
  getBillCategories: () => apiRequest('/bill-categories', { method: 'GET' }),
  getExpenseCategories: () => apiRequest('/expense-categories', { method: 'GET' }),

  // Summary & Trends
  getSummary: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.month) query.append('month', params.month);
    if (params.year) query.append('year', params.year);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/finance/summary${queryString}`, { method: 'GET' });
  },
  getTrends: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.months) query.append('months', params.months);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/finance/monthly-trends${queryString}`, { method: 'GET' });
  },

  // Bills
  listBills: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.category_id) query.append('category_id', params.category_id);
    if (params.status) query.append('status', params.status);
    if (params.due_from) query.append('due_from', params.due_from);
    if (params.due_to) query.append('due_to', params.due_to);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.sortOrder) query.append('sortOrder', params.sortOrder);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/bills${queryString}`, { method: 'GET' });
  },
  getBill: (householdId, billId) => 
    apiRequest(`/households/${householdId}/bills/${billId}`, { method: 'GET' }),
  createBill: (householdId, data) => 
    apiRequest(`/households/${householdId}/bills`, { method: 'POST', body: data }),
  updateBill: (householdId, billId, data) => 
    apiRequest(`/households/${householdId}/bills/${billId}`, { method: 'PATCH', body: data }),
  deleteBill: (householdId, billId) => 
    apiRequest(`/households/${householdId}/bills/${billId}`, { method: 'DELETE' }),

  // Payments
  recordPayment: (householdId, billId, data) => 
    apiRequest(`/households/${householdId}/bills/${billId}/payments`, { method: 'POST', body: data }),
  listPayments: (householdId, billId) => 
    apiRequest(`/households/${householdId}/bills/${billId}/payments`, { method: 'GET' }),
  deletePayment: (householdId, billId, paymentId) => 
    apiRequest(`/households/${householdId}/bills/${billId}/payments/${paymentId}`, { method: 'DELETE' }),

  // Expenses
  listExpenses: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.category_id) query.append('category_id', params.category_id);
    if (params.date_from) query.append('date_from', params.date_from);
    if (params.date_to) query.append('date_to', params.date_to);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.sortOrder) query.append('sortOrder', params.sortOrder);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/expenses${queryString}`, { method: 'GET' });
  },
  getExpense: (householdId, expenseId) => 
    apiRequest(`/households/${householdId}/expenses/${expenseId}`, { method: 'GET' }),
  createExpense: (householdId, data) => 
    apiRequest(`/households/${householdId}/expenses`, { method: 'POST', body: data }),
  updateExpense: (householdId, expenseId, data) => 
    apiRequest(`/households/${householdId}/expenses/${expenseId}`, { method: 'PATCH', body: data }),
  deleteExpense: (householdId, expenseId) => 
    apiRequest(`/households/${householdId}/expenses/${expenseId}`, { method: 'DELETE' }),

  // Subscriptions
  listSubscriptions: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.search) query.append('search', params.search);
    const queryString = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/subscriptions${queryString}`, { method: 'GET' });
  },
  getSubscription: (householdId, subscriptionId) => 
    apiRequest(`/households/${householdId}/subscriptions/${subscriptionId}`, { method: 'GET' }),
  createSubscription: (householdId, data) => 
    apiRequest(`/households/${householdId}/subscriptions`, { method: 'POST', body: data }),
  updateSubscription: (householdId, subscriptionId, data) => 
    apiRequest(`/households/${householdId}/subscriptions/${subscriptionId}`, { method: 'PATCH', body: data }),
  deleteSubscription: (householdId, subscriptionId) => 
    apiRequest(`/households/${householdId}/subscriptions/${subscriptionId}`, { method: 'DELETE' })
};

/**
 * Phase 8: Maintenance & Repairs API Service
 */
export const maintenanceApi = {
  // Summary
  getSummary: (householdId) =>
    apiRequest(`/households/${householdId}/maintenance/summary`, { method: 'GET' }),

  // Maintenance Tasks
  listTasks: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.priority) query.append('priority', params.priority);
    if (params.appliance_id) query.append('appliance_id', params.appliance_id);
    if (params.assigned_to) query.append('assigned_to', params.assigned_to);
    if (params.start_date) query.append('start_date', params.start_date);
    if (params.end_date) query.append('end_date', params.end_date);
    if (params.search) query.append('search', params.search);
    if (params.sort) query.append('sort', params.sort);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/maintenance-tasks${qs}`, { method: 'GET' });
  },
  getTask: (householdId, taskId) =>
    apiRequest(`/households/${householdId}/maintenance-tasks/${taskId}`, { method: 'GET' }),
  createTask: (householdId, data) =>
    apiRequest(`/households/${householdId}/maintenance-tasks`, { method: 'POST', body: data }),
  updateTask: (householdId, taskId, data) =>
    apiRequest(`/households/${householdId}/maintenance-tasks/${taskId}`, { method: 'PATCH', body: data }),
  deleteTask: (householdId, taskId) =>
    apiRequest(`/households/${householdId}/maintenance-tasks/${taskId}`, { method: 'DELETE' }),

  // Maintenance Schedules
  listSchedules: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.appliance_id) query.append('appliance_id', params.appliance_id);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/maintenance-schedules${qs}`, { method: 'GET' });
  },
  createSchedule: (householdId, data) =>
    apiRequest(`/households/${householdId}/maintenance-schedules`, { method: 'POST', body: data }),
  updateSchedule: (householdId, scheduleId, data) =>
    apiRequest(`/households/${householdId}/maintenance-schedules/${scheduleId}`, { method: 'PATCH', body: data }),
  updateScheduleStatus: (householdId, scheduleId, isActive) =>
    apiRequest(`/households/${householdId}/maintenance-schedules/${scheduleId}/status`, {
      method: 'PATCH',
      body: { is_active: isActive }
    }),
  generateNextTask: (householdId, scheduleId) =>
    apiRequest(`/households/${householdId}/maintenance-schedules/${scheduleId}/generate`, { method: 'POST' }),

  // Service Providers
  listProviders: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.service_type) query.append('service_type', params.service_type);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/service-providers${qs}`, { method: 'GET' });
  },
  getProvider: (householdId, providerId) =>
    apiRequest(`/households/${householdId}/service-providers/${providerId}`, { method: 'GET' }),
  createProvider: (householdId, data) =>
    apiRequest(`/households/${householdId}/service-providers`, { method: 'POST', body: data }),
  updateProvider: (householdId, providerId, data) =>
    apiRequest(`/households/${householdId}/service-providers/${providerId}`, { method: 'PATCH', body: data }),
  deleteProvider: (householdId, providerId) =>
    apiRequest(`/households/${householdId}/service-providers/${providerId}`, { method: 'DELETE' }),

  // Repair Requests
  listRepairs: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.priority) query.append('priority', params.priority);
    if (params.appliance_id) query.append('appliance_id', params.appliance_id);
    if (params.service_provider_id) query.append('service_provider_id', params.service_provider_id);
    if (params.date_from) query.append('date_from', params.date_from);
    if (params.date_to) query.append('date_to', params.date_to);
    if (params.search) query.append('search', params.search);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/repair-requests${qs}`, { method: 'GET' });
  },
  getRepair: (householdId, repairId) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}`, { method: 'GET' }),
  createRepair: (householdId, data) =>
    apiRequest(`/households/${householdId}/repair-requests`, { method: 'POST', body: data }),
  updateRepair: (householdId, repairId, data) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}`, { method: 'PATCH', body: data }),
  deleteRepair: (householdId, repairId) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}`, { method: 'DELETE' }),
  syncServiceHistory: (householdId, repairId) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}/add-to-service-history`, { method: 'POST' }),

  // Repair Quotes
  listQuotes: (householdId, repairId) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}/quotes`, { method: 'GET' }),
  createQuote: (householdId, repairId, data) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}/quotes`, { method: 'POST', body: data }),
  updateQuote: (householdId, repairId, quoteId, data) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}/quotes/${quoteId}`, { method: 'PATCH', body: data }),
  selectQuote: (householdId, repairId, quoteId) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}/quotes/${quoteId}/select`, { method: 'POST' }),
  deleteQuote: (householdId, repairId, quoteId) =>
    apiRequest(`/households/${householdId}/repair-requests/${repairId}/quotes/${quoteId}`, { method: 'DELETE' })
};

/**
 * Phase 9: Household Tasks & Reminders API Service
 */
export const taskApi = {
  // Summary
  getSummary: (householdId) =>
    apiRequest(`/households/${householdId}/tasks/summary`, { method: 'GET' }),

  // Tasks CRUD
  listTasks: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.priority) query.append('priority', params.priority);
    if (params.assigned_to) query.append('assigned_to', params.assigned_to);
    if (params.due_date_from) query.append('due_date_from', params.due_date_from);
    if (params.due_date_to) query.append('due_date_to', params.due_date_to);
    if (params.search) query.append('search', params.search);
    if (params.sort) query.append('sort', params.sort);
    if (params.page) query.append('page', params.page);
    if (params.limit) query.append('limit', params.limit);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/tasks${qs}`, { method: 'GET' });
  },
  getTask: (householdId, taskId) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}`, { method: 'GET' }),
  createTask: (householdId, data) =>
    apiRequest(`/households/${householdId}/tasks`, { method: 'POST', body: data }),
  updateTask: (householdId, taskId, data) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}`, { method: 'PATCH', body: data }),
  deleteTask: (householdId, taskId) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}`, { method: 'DELETE' }),

  // Assignments
  assignMember: (householdId, taskId, data) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}/assignments`, { method: 'POST', body: data }),
  removeAssignment: (householdId, taskId, userId) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}/assignments/${userId}`, { method: 'DELETE' }),

  // Comments
  listComments: (householdId, taskId) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}/comments`, { method: 'GET' }),
  addComment: (householdId, taskId, data) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}/comments`, { method: 'POST', body: data }),
  deleteComment: (householdId, taskId, commentId) =>
    apiRequest(`/households/${householdId}/tasks/${taskId}/comments/${commentId}`, { method: 'DELETE' }),

  // Reminders
  listReminders: (householdId, params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.task_id) query.append('task_id', params.task_id);
    if (params.start_date) query.append('start_date', params.start_date);
    if (params.end_date) query.append('end_date', params.end_date);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiRequest(`/households/${householdId}/reminders${qs}`, { method: 'GET' });
  },
  getReminder: (householdId, reminderId) =>
    apiRequest(`/households/${householdId}/reminders/${reminderId}`, { method: 'GET' }),
  createReminder: (householdId, data) =>
    apiRequest(`/households/${householdId}/reminders`, { method: 'POST', body: data }),
  updateReminder: (householdId, reminderId, data) =>
    apiRequest(`/households/${householdId}/reminders/${reminderId}`, { method: 'PATCH', body: data }),
  deleteReminder: (householdId, reminderId) =>
    apiRequest(`/households/${householdId}/reminders/${reminderId}`, { method: 'DELETE' })
};

// ==========================================
// AI ASSISTANT SERVICE API
// ==========================================
export const aiApi = {
  chat: (householdId, message, conversationId = null) =>
    apiRequest(`/households/${householdId}/ai/chat`, {
      method: 'POST',
      body: conversationId ? { message, conversation_id: conversationId } : { message }
    }),
  listConversations: (householdId) =>
    apiRequest(`/households/${householdId}/ai/conversations`, { method: 'GET' }),
  getConversation: (householdId, conversationId) =>
    apiRequest(`/households/${householdId}/ai/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'GET'
    }),
  deleteConversation: (householdId, conversationId) =>
    apiRequest(`/households/${householdId}/ai/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE'
    }),
  markRepairApproved: (householdId, messageId, approvalData) =>
    apiRequest(`/households/${householdId}/ai/messages/${messageId}/approval`, {
      method: 'PATCH',
      body: approvalData
    }),
  getMetrics: (householdId) =>
    apiRequest(`/households/${householdId}/ai/metrics`, { method: 'GET' }),
  clearMemory: (householdId, conversationId) =>
    apiRequest(`/households/${householdId}/ai/memory/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE'
    })
};

