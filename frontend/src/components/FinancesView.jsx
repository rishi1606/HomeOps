import React, { useState, useEffect } from 'react';
import { financeApi } from '../services/api.js';
import {
  DollarSign,
  CreditCard,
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
  TrendingUp,
  Receipt,
  Repeat,
  PieChart,
  ChevronRight,
  RefreshCw,
  Wallet,
  Building,
  Tag,
  ArrowUpRight,
  PauseCircle,
  PlayCircle,
  XCircle,
  ExternalLink
} from 'lucide-react';

export default function FinancesView({ householdId, userRole, isAdminOrOwner, defaultTab }) {
  // Navigation tabs inside Finance: 'overview' | 'bills' | 'expenses' | 'subscriptions'
  const [activeFinanceTab, setActiveFinanceTab] = useState(defaultTab || 'overview');

  useEffect(() => {
    if (defaultTab) setActiveFinanceTab(defaultTab);
  }, [defaultTab]);

  // Categories
  const [billCategories, setBillCategories] = useState([]);
  const [expenseCategories, setExpenseCategories] = useState([]);

  // --------------------------------------------------------------------------
  // OVERVIEW / DASHBOARD STATE
  // --------------------------------------------------------------------------
  const [summaryData, setSummaryData] = useState(null);
  const [trendData, setTrendData] = useState([]);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  // --------------------------------------------------------------------------
  // BILLS STATE
  // --------------------------------------------------------------------------
  const [bills, setBills] = useState([]);
  const [billsSummary, setBillsSummary] = useState(null);
  const [loadingBills, setLoadingBills] = useState(false);
  const [billSearch, setBillSearch] = useState('');
  const [billCategoryFilter, setBillCategoryFilter] = useState('');
  const [billStatusFilter, setBillStatusFilter] = useState('');
  const [billSortBy, setBillSortBy] = useState('due_date');
  const [billSortOrder, setBillSortOrder] = useState('asc');

  // Selected Bill Details Modal & Payments
  const [selectedBill, setSelectedBill] = useState(null);
  const [loadingBillDetails, setLoadingBillDetails] = useState(false);
  const [showAddEditBillModal, setShowAddEditBillModal] = useState(false);
  const [editingBill, setEditingBill] = useState(null);
  const [billForm, setBillForm] = useState({
    title: '',
    category_id: '',
    provider_name: '',
    bill_number: '',
    amount: '',
    currency: 'INR',
    billing_period_start: '',
    billing_period_end: '',
    issue_date: '',
    due_date: '',
    notes: ''
  });
  const [savingBill, setSavingBill] = useState(false);
  const [billFormError, setBillFormError] = useState('');

  // Payment Recording Modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  // --------------------------------------------------------------------------
  // EXPENSES STATE
  // --------------------------------------------------------------------------
  const [expenses, setExpenses] = useState([]);
  const [expensesSummary, setExpensesSummary] = useState(null);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('');
  const [showAddEditExpenseModal, setShowAddEditExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category_id: '',
    amount: '',
    currency: 'INR',
    expense_date: new Date().toISOString().split('T')[0],
    payment_method: 'Credit Card',
    vendor_name: '',
    description: ''
  });
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseFormError, setExpenseFormError] = useState('');

  // --------------------------------------------------------------------------
  // SUBSCRIPTIONS STATE
  // --------------------------------------------------------------------------
  const [subscriptions, setSubscriptions] = useState([]);
  const [subSummary, setSubSummary] = useState(null);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [subStatusFilter, setSubStatusFilter] = useState('');
  const [showAddEditSubModal, setShowAddEditSubModal] = useState(false);
  const [editingSub, setEditingSub] = useState(null);
  const [subForm, setSubForm] = useState({
    name: '',
    provider: '',
    amount: '',
    currency: 'INR',
    billing_cycle: 'monthly',
    start_date: new Date().toISOString().split('T')[0],
    next_billing_date: '',
    end_date: '',
    status: 'active',
    notes: ''
  });
  const [savingSub, setSavingSub] = useState(false);
  const [subFormError, setSubFormError] = useState('');

  // Delete Confirmation state
  const [deleteConfirm, setDeleteConfirm] = useState({
    show: false,
    type: '', // 'bill' | 'expense' | 'subscription' | 'payment'
    id: null,
    secondaryId: null, // for paymentId
    title: '',
    loading: false
  });

  // Load categories on mount
  useEffect(() => {
    loadCategories();
  }, []);

  // Reload data when household or active tab changes
  useEffect(() => {
    if (householdId) {
      if (activeFinanceTab === 'overview') {
        loadSummary();
        loadTrends();
      } else if (activeFinanceTab === 'bills') {
        loadBills();
      } else if (activeFinanceTab === 'expenses') {
        loadExpenses();
      } else if (activeFinanceTab === 'subscriptions') {
        loadSubscriptions();
      }
    } else {
      setLoadingSummary(false);
      setLoadingBills(false);
      setLoadingExpenses(false);
      setLoadingSubs(false);
    }
  }, [householdId, activeFinanceTab, selectedMonth, selectedYear]);

  // Reload bills when search/filters change
  useEffect(() => {
    if (householdId && activeFinanceTab === 'bills') {
      loadBills();
    }
  }, [billSearch, billCategoryFilter, billStatusFilter, billSortBy, billSortOrder]);

  // Reload expenses when filters change
  useEffect(() => {
    if (householdId && activeFinanceTab === 'expenses') {
      loadExpenses();
    }
  }, [expenseSearch, expenseCategoryFilter]);

  // Reload subscriptions when filter changes
  useEffect(() => {
    if (householdId && activeFinanceTab === 'subscriptions') {
      loadSubscriptions();
    }
  }, [subStatusFilter]);

  const loadCategories = async () => {
    try {
      const [bCats, eCats] = await Promise.all([
        financeApi.getBillCategories(),
        financeApi.getExpenseCategories()
      ]);
      if (bCats.success) setBillCategories(bCats.data);
      if (eCats.success) setExpenseCategories(eCats.data);
    } catch (err) {
      console.error('Failed to load financial categories:', err);
    }
  };

  const loadSummary = async () => {
    try {
      setLoadingSummary(true);
      const res = await financeApi.getSummary(householdId, {
        month: selectedMonth,
        year: selectedYear
      });
      if (res.success) {
        setSummaryData(res.data);
      }
    } catch (err) {
      console.error('Failed to load financial summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  };

  const loadTrends = async () => {
    try {
      const res = await financeApi.getTrends(householdId, { months: 6 });
      if (res.success) {
        setTrendData(res.data);
      }
    } catch (err) {
      console.error('Failed to load spending trends:', err);
    }
  };

  const loadBills = async () => {
    try {
      setLoadingBills(true);
      const res = await financeApi.listBills(householdId, {
        search: billSearch,
        category_id: billCategoryFilter,
        status: billStatusFilter,
        sortBy: billSortBy,
        sortOrder: billSortOrder,
        limit: 50
      });
      if (res.success) {
        setBills(res.data);
        if (res.summary) setBillsSummary(res.summary);
      }
    } catch (err) {
      console.error('Failed to load bills:', err);
    } finally {
      setLoadingBills(false);
    }
  };

  const loadBillDetails = async (billId) => {
    try {
      setLoadingBillDetails(true);
      const res = await financeApi.getBill(householdId, billId);
      if (res.success) {
        setSelectedBill(res.data);
      }
    } catch (err) {
      alert(err.message || 'Failed to load bill details');
    } finally {
      setLoadingBillDetails(false);
    }
  };

  const loadExpenses = async () => {
    try {
      setLoadingExpenses(true);
      const res = await financeApi.listExpenses(householdId, {
        search: expenseSearch,
        category_id: expenseCategoryFilter,
        limit: 50
      });
      if (res.success) {
        setExpenses(res.data);
        if (res.summary) setExpensesSummary(res.summary);
      }
    } catch (err) {
      console.error('Failed to load expenses:', err);
    } finally {
      setLoadingExpenses(false);
    }
  };

  const loadSubscriptions = async () => {
    try {
      setLoadingSubs(true);
      const res = await financeApi.listSubscriptions(householdId, {
        status: subStatusFilter
      });
      if (res.success) {
        setSubscriptions(res.data);
        if (res.summary) setSubSummary(res.summary);
      }
    } catch (err) {
      console.error('Failed to load subscriptions:', err);
    } finally {
      setLoadingSubs(false);
    }
  };

  // Helper formatting functions
  const formatCurrency = (amount, currency = 'INR') => {
    if (amount === null || amount === undefined || isNaN(amount)) return '₹0';
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currency || 'INR',
        maximumFractionDigits: 2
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

  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            Paid
          </span>
        );
      case 'overdue':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-300 animate-pulse">
            <AlertTriangle className="w-3 h-3 text-red-500" />
            Overdue
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
            <XCircle className="w-3 h-3" />
            Cancelled
          </span>
        );
      case 'unpaid':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3 text-amber-500" />
            Unpaid
          </span>
        );
    }
  };

  // ==========================================================================
  // BILL MUTATION HANDLERS
  // ==========================================================================
  const handleOpenAddBill = () => {
    setEditingBill(null);
    setBillForm({
      title: '',
      category_id: billCategories[0]?.id || '',
      provider_name: '',
      bill_number: '',
      amount: '',
      currency: 'INR',
      billing_period_start: '',
      billing_period_end: '',
      issue_date: '',
      due_date: new Date().toISOString().split('T')[0],
      notes: ''
    });
    setBillFormError('');
    setShowAddEditBillModal(true);
  };

  const handleOpenEditBill = (bill) => {
    setEditingBill(bill);
    setBillForm({
      title: bill.title || '',
      category_id: bill.category_id || '',
      provider_name: bill.provider_name || '',
      bill_number: bill.bill_number || '',
      amount: bill.amount || '',
      currency: bill.currency || 'INR',
      billing_period_start: bill.billing_period_start ? bill.billing_period_start.split('T')[0] : '',
      billing_period_end: bill.billing_period_end ? bill.billing_period_end.split('T')[0] : '',
      issue_date: bill.issue_date ? bill.issue_date.split('T')[0] : '',
      due_date: bill.due_date ? bill.due_date.split('T')[0] : '',
      notes: bill.notes || ''
    });
    setBillFormError('');
    setShowAddEditBillModal(true);
  };

  const handleSaveBill = async (e) => {
    e.preventDefault();
    if (!billForm.title.trim()) {
      setBillFormError('Bill title is required');
      return;
    }
    if (!billForm.category_id) {
      setBillFormError('Please select a category');
      return;
    }
    if (!billForm.amount || parseFloat(billForm.amount) <= 0) {
      setBillFormError('Amount must be a positive number');
      return;
    }

    setSavingBill(true);
    setBillFormError('');

    try {
      if (editingBill) {
        await financeApi.updateBill(householdId, editingBill.id, billForm);
      } else {
        await financeApi.createBill(householdId, billForm);
      }
      setShowAddEditBillModal(false);
      loadBills();
      if (selectedBill) {
        loadBillDetails(selectedBill.id);
      }
    } catch (err) {
      setBillFormError(err.message || 'Failed to save bill');
    } finally {
      setSavingBill(false);
    }
  };

  const handleOpenRecordPayment = (bill) => {
    setSelectedBill(bill);
    setPaymentAmount(bill.outstanding_balance > 0 ? String(bill.outstanding_balance) : String(bill.amount));
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setPaymentMethod('UPI');
    setPaymentRef('');
    setPaymentNotes('');
    setPaymentError('');
    setShowPaymentModal(true);
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    const parsed = parseFloat(paymentAmount);
    if (isNaN(parsed) || parsed <= 0) {
      setPaymentError('Payment amount must be greater than zero');
      return;
    }

    setRecordingPayment(true);
    setPaymentError('');

    try {
      await financeApi.recordPayment(householdId, selectedBill.id, {
        amount_paid: parsed,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        transaction_reference: paymentRef.trim(),
        notes: paymentNotes.trim()
      });
      setShowPaymentModal(false);
      loadBills();
      loadBillDetails(selectedBill.id);
    } catch (err) {
      setPaymentError(err.message || 'Failed to record payment');
    } finally {
      setRecordingPayment(false);
    }
  };

  // ==========================================================================
  // EXPENSE MUTATION HANDLERS
  // ==========================================================================
  const handleOpenAddExpense = () => {
    setEditingExpense(null);
    setExpenseForm({
      title: '',
      category_id: expenseCategories[0]?.id || '',
      amount: '',
      currency: 'INR',
      expense_date: new Date().toISOString().split('T')[0],
      payment_method: 'Credit Card',
      vendor_name: '',
      description: ''
    });
    setExpenseFormError('');
    setShowAddEditExpenseModal(true);
  };

  const handleOpenEditExpense = (expense) => {
    setEditingExpense(expense);
    setExpenseForm({
      title: expense.title || '',
      category_id: expense.category_id || '',
      amount: expense.amount || '',
      currency: expense.currency || 'INR',
      expense_date: expense.expense_date ? expense.expense_date.split('T')[0] : '',
      payment_method: expense.payment_method || 'Credit Card',
      vendor_name: expense.vendor_name || '',
      description: expense.description || ''
    });
    setExpenseFormError('');
    setShowAddEditExpenseModal(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    if (!expenseForm.title.trim()) {
      setExpenseFormError('Expense title is required');
      return;
    }
    if (!expenseForm.category_id) {
      setExpenseFormError('Category is required');
      return;
    }
    if (!expenseForm.amount || parseFloat(expenseForm.amount) <= 0) {
      setExpenseFormError('Amount must be a positive number');
      return;
    }

    setSavingExpense(true);
    setExpenseFormError('');

    try {
      if (editingExpense) {
        await financeApi.updateExpense(householdId, editingExpense.id, expenseForm);
      } else {
        await financeApi.createExpense(householdId, expenseForm);
      }
      setShowAddEditExpenseModal(false);
      loadExpenses();
    } catch (err) {
      setExpenseFormError(err.message || 'Failed to save expense');
    } finally {
      setSavingExpense(false);
    }
  };

  // ==========================================================================
  // SUBSCRIPTION MUTATION HANDLERS
  // ==========================================================================
  const handleOpenAddSub = () => {
    setEditingSub(null);
    setSubForm({
      name: '',
      provider: '',
      amount: '',
      currency: 'INR',
      billing_cycle: 'monthly',
      start_date: new Date().toISOString().split('T')[0],
      next_billing_date: '',
      end_date: '',
      status: 'active',
      notes: ''
    });
    setSubFormError('');
    setShowAddEditSubModal(true);
  };

  const handleOpenEditSub = (sub) => {
    setEditingSub(sub);
    setSubForm({
      name: sub.name || '',
      provider: sub.provider || '',
      amount: sub.amount || '',
      currency: sub.currency || 'INR',
      billing_cycle: sub.billing_cycle || 'monthly',
      start_date: sub.start_date ? sub.start_date.split('T')[0] : '',
      next_billing_date: sub.next_billing_date ? sub.next_billing_date.split('T')[0] : '',
      end_date: sub.end_date ? sub.end_date.split('T')[0] : '',
      status: sub.status || 'active',
      notes: sub.notes || ''
    });
    setSubFormError('');
    setShowAddEditSubModal(true);
  };

  const handleSaveSub = async (e) => {
    e.preventDefault();
    if (!subForm.name.trim()) {
      setSubFormError('Subscription name is required');
      return;
    }
    if (!subForm.amount || parseFloat(subForm.amount) <= 0) {
      setSubFormError('Amount must be a positive number');
      return;
    }

    setSavingSub(true);
    setSubFormError('');

    try {
      if (editingSub) {
        await financeApi.updateSubscription(householdId, editingSub.id, subForm);
      } else {
        await financeApi.createSubscription(householdId, subForm);
      }
      setShowAddEditSubModal(false);
      loadSubscriptions();
    } catch (err) {
      setSubFormError(err.message || 'Failed to save subscription');
    } finally {
      setSavingSub(false);
    }
  };

  const handleToggleSubStatus = async (sub, newStatus) => {
    try {
      await financeApi.updateSubscription(householdId, sub.id, { status: newStatus });
      loadSubscriptions();
    } catch (err) {
      alert(err.message || 'Failed to update subscription status');
    }
  };

  // ==========================================================================
  // DELETE CONFIRMATION HANDLER
  // ==========================================================================
  const handleExecuteDelete = async () => {
    setDeleteConfirm(prev => ({ ...prev, loading: true }));
    try {
      if (deleteConfirm.type === 'bill') {
        await financeApi.deleteBill(householdId, deleteConfirm.id);
        if (selectedBill?.id === deleteConfirm.id) setSelectedBill(null);
        loadBills();
      } else if (deleteConfirm.type === 'expense') {
        await financeApi.deleteExpense(householdId, deleteConfirm.id);
        loadExpenses();
      } else if (deleteConfirm.type === 'subscription') {
        await financeApi.deleteSubscription(householdId, deleteConfirm.id);
        loadSubscriptions();
      } else if (deleteConfirm.type === 'payment') {
        await financeApi.deletePayment(householdId, deleteConfirm.id, deleteConfirm.secondaryId);
        if (selectedBill) loadBillDetails(selectedBill.id);
        loadBills();
      }
      setDeleteConfirm({ show: false, type: '', id: null, secondaryId: null, title: '', loading: false });
    } catch (err) {
      alert(err.message || 'Failed to delete record');
      setDeleteConfirm(prev => ({ ...prev, loading: false }));
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header with Section Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Wallet className="w-5 h-5 text-blue-600" />
            Household Financial Management
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track utility bills, household expenditures, recurring subscriptions, and payment history in INR.
          </p>
        </div>

        {/* Sub-navigation Pills */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs font-semibold self-start sm:self-auto">
          <button
            onClick={() => setActiveFinanceTab('overview')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeFinanceTab === 'overview'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dashboard
          </button>
          <button
            onClick={() => setActiveFinanceTab('bills')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeFinanceTab === 'bills'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bills & Due Dates
          </button>
          <button
            onClick={() => setActiveFinanceTab('expenses')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeFinanceTab === 'expenses'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Expenses
          </button>
          <button
            onClick={() => setActiveFinanceTab('subscriptions')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              activeFinanceTab === 'subscriptions'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Subscriptions
          </button>
        </div>
      </div>

      {/* ====================================================================== */}
      {/* TAB 1: FINANCIAL OVERVIEW / DASHBOARD                                  */}
      {/* ====================================================================== */}
      {activeFinanceTab === 'overview' && (
        <div className="space-y-6">
          {/* Period selector */}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">Monthly Spending Summary</h3>
            <div className="flex items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 outline-none"
              >
                {[
                  'January', 'February', 'March', 'April', 'May', 'June',
                  'July', 'August', 'September', 'October', 'November', 'December'
                ].map((m, idx) => (
                  <option key={idx} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 outline-none"
              >
                {[2025, 2026, 2027].map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          {loadingSummary ? (
            <div className="py-20 text-center text-slate-400">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
              <p className="text-xs">Computing financial metrics...</p>
            </div>
          ) : summaryData && (
            <>
              {/* 6 Metric Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-[11px] text-slate-500 font-medium">Monthly Expenses</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">
                    {formatCurrency(summaryData.monthly_expenses)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{summaryData.monthly_expenses_count} purchases</div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-[11px] text-slate-500 font-medium">Total Bills</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">
                    {formatCurrency(summaryData.bills.total_amount)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{summaryData.bills.total_count} bills recorded</div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-[11px] text-emerald-600 font-medium">Bills Paid</div>
                  <div className="text-lg font-bold text-emerald-700 mt-1">
                    {formatCurrency(summaryData.bills.paid_amount)}
                  </div>
                  <div className="text-[10px] text-emerald-500 mt-0.5">Cleared balance</div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-[11px] text-amber-600 font-medium">Outstanding Bills</div>
                  <div className="text-lg font-bold text-amber-700 mt-1">
                    {formatCurrency(summaryData.bills.unpaid_amount)}
                  </div>
                  <div className="text-[10px] text-amber-500 mt-0.5">Pending payments</div>
                </div>

                <div className={`p-4 rounded-xl border shadow-sm ${
                  summaryData.bills.overdue_count > 0 ? 'bg-red-50/60 border-red-200' : 'bg-white border-slate-200'
                }`}>
                  <div className={`text-[11px] font-medium ${summaryData.bills.overdue_count > 0 ? 'text-red-700' : 'text-slate-500'}`}>
                    Overdue Bills
                  </div>
                  <div className={`text-lg font-bold mt-1 ${summaryData.bills.overdue_count > 0 ? 'text-red-800' : 'text-slate-900'}`}>
                    {formatCurrency(summaryData.bills.overdue_amount)}
                  </div>
                  <div className="text-[10px] text-red-600 mt-0.5">{summaryData.bills.overdue_count} overdue</div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <div className="text-[11px] text-indigo-600 font-medium">Subscriptions / Mo</div>
                  <div className="text-lg font-bold text-indigo-700 mt-1">
                    {formatCurrency(summaryData.subscriptions.estimated_monthly_cost)}
                  </div>
                  <div className="text-[10px] text-indigo-500 mt-0.5">{summaryData.subscriptions.active_count} active services</div>
                </div>
              </div>

              {/* Two-column layout: Spending Trends Chart & Category Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 6-Month Spending Trends Visual Bar Chart */}
                <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4 text-blue-600" />
                        6-Month Spending Trends
                      </h4>
                      <p className="text-[11px] text-slate-400">Monthly purchases and bill payments</p>
                    </div>
                  </div>

                  {trendData.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">No trend data available</div>
                  ) : (
                    <div className="pt-4">
                      {/* Bar chart representation */}
                      <div className="h-44 flex items-end justify-between gap-3 px-2 border-b border-slate-100 pb-2">
                        {trendData.map((t, idx) => {
                          const maxSpend = Math.max(...trendData.map(d => d.total_spending), 100);
                          const barHeight = Math.max(10, Math.round((t.total_spending / maxSpend) * 140));

                          return (
                            <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 group">
                              <div className="text-[10px] font-bold text-slate-700 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                {formatCurrency(t.total_spending)}
                              </div>
                              <div
                                style={{ height: `${barHeight}px` }}
                                className="w-full max-w-[40px] rounded-t-lg bg-gradient-to-t from-blue-600 to-indigo-500 group-hover:from-blue-700 group-hover:to-indigo-600 transition-all shadow-sm"
                              />
                              <div className="text-[11px] font-medium text-slate-500 mt-1 text-center truncate max-w-full">
                                {t.label.split(' ')[0]}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex items-center justify-center gap-6 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
                          Total Household Spending
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Category-wise Breakdown */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                    <PieChart className="w-4 h-4 text-purple-600" />
                    Expense by Category
                  </h4>
                  <p className="text-[11px] text-slate-400 mb-4">Distribution for selected month</p>

                  {summaryData.category_breakdown.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      No expenses recorded for this month
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {summaryData.category_breakdown.map((cat) => (
                        <div key={cat.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 truncate">{cat.name}</span>
                            <span className="font-bold text-slate-900">{formatCurrency(cat.total_amount)}</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-purple-600 h-2 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(5, cat.percentage))}%` }}
                            />
                          </div>
                          <div className="text-[10px] text-slate-400 text-right">
                            {cat.percentage}% of total • {cat.expense_count} entries
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Upcoming Due Bills & Recent Expenses */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Upcoming Due Bills */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-500" />
                      Pending & Upcoming Bills
                    </h4>
                    <button
                      onClick={() => setActiveFinanceTab('bills')}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      View All &rarr;
                    </button>
                  </div>

                  {summaryData.upcoming_bills.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">All bills are currently paid!</div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {summaryData.upcoming_bills.map((bill) => (
                        <div key={bill.id} className="py-3 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-slate-800">{bill.title}</div>
                            <div className="text-[11px] text-slate-500">
                              Due: <span className={bill.is_overdue ? 'text-red-600 font-bold' : ''}>{formatDate(bill.due_date)}</span>
                              {bill.provider_name ? ` • ${bill.provider_name}` : ''}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-bold text-slate-900">
                              {formatCurrency(bill.outstanding_balance)}
                            </div>
                            <button
                              onClick={() => {
                                setActiveFinanceTab('bills');
                                handleOpenRecordPayment(bill);
                              }}
                              className="text-[10px] font-semibold text-blue-600 hover:underline"
                            >
                              Pay Now
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Purchases */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-emerald-600" />
                      Recent Household Purchases
                    </h4>
                    <button
                      onClick={() => setActiveFinanceTab('expenses')}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      View All &rarr;
                    </button>
                  </div>

                  {summaryData.recent_expenses.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">No expenses recorded yet</div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {summaryData.recent_expenses.map((exp) => (
                        <div key={exp.id} className="py-3 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-slate-800">{exp.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {exp.category_name} • {formatDate(exp.expense_date)}
                            </div>
                          </div>
                          <div className="text-xs font-bold text-slate-900">
                            {formatCurrency(exp.amount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 2: BILLS & PAYMENTS LISTING                                        */}
      {/* ====================================================================== */}
      {activeFinanceTab === 'bills' && (
        <div className="space-y-4">
          {/* Action Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Search bills by title, provider, or bill number..."
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={billCategoryFilter}
                onChange={(e) => setBillCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 outline-none"
              >
                <option value="">All Categories</option>
                {billCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <select
                value={billStatusFilter}
                onChange={(e) => setBillStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 outline-none"
              >
                <option value="">All Statuses</option>
                <option value="unpaid">Unpaid</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
                <option value="cancelled">Cancelled</option>
              </select>

              {isAdminOrOwner && (
                <button
                  onClick={handleOpenAddBill}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Bill
                </button>
              )}
            </div>
          </div>

          {/* Bills Grid / Cards */}
          {loadingBills ? (
            <div className="py-20 text-center text-slate-400">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
              <p className="text-xs">Loading bills...</p>
            </div>
          ) : bills.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <CreditCard className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-900">No bills found</h3>
              <p className="text-xs text-slate-500 mt-1 mb-4">Add electricity, gas, internet or rent bills to track due dates.</p>
              {isAdminOrOwner && (
                <button
                  onClick={handleOpenAddBill}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  Add Bill
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {bills.map((bill) => (
                <div
                  key={bill.id}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded truncate max-w-[150px]">
                        {bill.category_name}
                      </span>
                      {getStatusBadge(bill.status)}
                    </div>

                    <h3
                      onClick={() => loadBillDetails(bill.id)}
                      className="text-sm font-bold text-slate-900 hover:text-blue-600 transition-colors line-clamp-1 cursor-pointer"
                      title={bill.title}
                    >
                      {bill.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {bill.provider_name || 'Provider unassigned'} {bill.bill_number ? `• #${bill.bill_number}` : ''}
                    </p>

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Total Amount:</span>
                        <span className="font-bold text-slate-900">{formatCurrency(bill.amount, bill.currency)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Outstanding:</span>
                        <span className={`font-bold ${bill.outstanding_balance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {formatCurrency(bill.outstanding_balance, bill.currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Due Date:</span>
                        <span className={`font-medium ${bill.status === 'overdue' ? 'text-red-600 font-bold' : 'text-slate-700'}`}>
                          {formatDate(bill.due_date)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <button
                      onClick={() => loadBillDetails(bill.id)}
                      className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-0.5"
                    >
                      Details & History &rarr;
                    </button>

                    {isAdminOrOwner && bill.status !== 'paid' && bill.status !== 'cancelled' && (
                      <button
                        onClick={() => handleOpenRecordPayment(bill)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm"
                      >
                        Record Payment
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 3: HOUSEHOLD EXPENSES                                              */}
      {/* ====================================================================== */}
      {activeFinanceTab === 'expenses' && (
        <div className="space-y-4">
          {/* Action Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Search purchases by title or vendor..."
                value={expenseSearch}
                onChange={(e) => setExpenseSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={expenseCategoryFilter}
                onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 outline-none"
              >
                <option value="">All Categories</option>
                {expenseCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              {isAdminOrOwner && (
                <button
                  onClick={handleOpenAddExpense}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Record Expense
                </button>
              )}
            </div>
          </div>

          {/* Expenses Table */}
          {loadingExpenses ? (
            <div className="py-20 text-center text-slate-400">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
              <p className="text-xs">Loading expenses...</p>
            </div>
          ) : expenses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-900">No expenses found</h3>
              <p className="text-xs text-slate-500 mt-1 mb-4">Record groceries, maintenance, cleaning, or household purchases.</p>
              {isAdminOrOwner && (
                <button
                  onClick={handleOpenAddExpense}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  Record Expense
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Purchase Title</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Vendor</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      {isAdminOrOwner && <th className="py-3 px-4 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{exp.title}</div>
                          {exp.description && <div className="text-[11px] text-slate-400 truncate max-w-xs">{exp.description}</div>}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                            {exp.category_name}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{exp.vendor_name || '—'}</td>
                        <td className="py-3 px-4 text-slate-600">{formatDate(exp.expense_date)}</td>
                        <td className="py-3 px-4 text-slate-500">{exp.payment_method || '—'}</td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {formatCurrency(exp.amount, exp.currency)}
                        </td>
                        {isAdminOrOwner && (
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => handleOpenEditExpense(exp)}
                                className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                title="Edit Expense"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirm({
                                  show: true,
                                  type: 'expense',
                                  id: exp.id,
                                  title: exp.title,
                                  loading: false
                                })}
                                className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                title="Delete Expense"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAB 4: RECURRING SUBSCRIPTIONS                                         */}
      {/* ====================================================================== */}
      {activeFinanceTab === 'subscriptions' && (
        <div className="space-y-4">
          {/* Banner */}
          {subSummary && (
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl p-5 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
              <div>
                <h3 className="text-base font-bold">Active Subscriptions Commitment</h3>
                <p className="text-xs text-blue-100 mt-0.5">
                  Streaming services, software tools, fitness memberships, and recurring services.
                </p>
              </div>

              <div className="flex items-center gap-6 text-right">
                <div>
                  <div className="text-[11px] text-blue-200">Monthly Run Rate</div>
                  <div className="text-xl font-bold">{formatCurrency(subSummary.total_monthly_commitment)}</div>
                </div>
                <div className="border-l border-blue-400/50 pl-6">
                  <div className="text-[11px] text-blue-200">Yearly Estimate</div>
                  <div className="text-xl font-bold">{formatCurrency(subSummary.total_yearly_commitment)}</div>
                </div>
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <select
                value={subStatusFilter}
                onChange={(e) => setSubStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700 outline-none"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {isAdminOrOwner && (
              <button
                onClick={handleOpenAddSub}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Subscription
              </button>
            )}
          </div>

          {/* Subscriptions Grid */}
          {loadingSubs ? (
            <div className="py-20 text-center text-slate-400">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
              <p className="text-xs">Loading subscriptions...</p>
            </div>
          ) : subscriptions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Repeat className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-900">No subscriptions tracked</h3>
              <p className="text-xs text-slate-500 mt-1 mb-4">Add Netflix, Prime, gym, cloud storage, or newspaper plans.</p>
              {isAdminOrOwner && (
                <button onClick={handleOpenAddSub} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold">
                  Add Subscription
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {subscriptions.map((sub) => (
                <div
                  key={sub.id}
                  className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded capitalize">
                        {sub.billing_cycle}
                      </span>

                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        sub.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : sub.status === 'paused'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}>
                        {sub.status}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">{sub.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{sub.provider || 'Provider unspecified'}</p>

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Plan Amount:</span>
                        <span className="font-bold text-slate-900">
                          {formatCurrency(sub.amount, sub.currency)} / {sub.billing_cycle}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Monthly Run Rate:</span>
                        <span className="font-semibold text-indigo-600">
                          {formatCurrency(sub.estimated_monthly_cost, sub.currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Next Renewal:</span>
                        <span className="font-medium text-slate-700">{formatDate(sub.next_billing_date)}</span>
                      </div>
                    </div>
                  </div>

                  {isAdminOrOwner && (
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {sub.status === 'active' ? (
                          <button
                            onClick={() => handleToggleSubStatus(sub, 'paused')}
                            className="text-xs font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            Pause
                          </button>
                        ) : sub.status === 'paused' ? (
                          <button
                            onClick={() => handleToggleSubStatus(sub, 'active')}
                            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            Resume
                          </button>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditSub(sub)}
                          className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteConfirm({
                            show: true,
                            type: 'subscription',
                            id: sub.id,
                            title: sub.name,
                            loading: false
                          })}
                          className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL: BILL DETAILS & PAYMENT HISTORY                                  */}
      {/* ====================================================================== */}
      {selectedBill && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                    {selectedBill.category_name}
                  </span>
                  {getStatusBadge(selectedBill.status)}
                </div>
                <h3 className="text-base font-bold text-slate-900">{selectedBill.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Provider: {selectedBill.provider_name || 'Unassigned'} • Bill #{selectedBill.bill_number || 'N/A'}
                </p>
              </div>

              <button
                onClick={() => setSelectedBill(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Balances Card */}
              <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-center">
                <div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Total Bill</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{formatCurrency(selectedBill.amount, selectedBill.currency)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-emerald-600 font-semibold uppercase">Total Paid</div>
                  <div className="text-sm font-bold text-emerald-700 mt-0.5">{formatCurrency(selectedBill.total_paid, selectedBill.currency)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-amber-600 font-semibold uppercase">Outstanding</div>
                  <div className="text-sm font-bold text-amber-700 mt-0.5">{formatCurrency(selectedBill.outstanding_balance, selectedBill.currency)}</div>
                </div>
              </div>

              {/* Dates & Notes */}
              <div className="grid grid-cols-2 gap-3 text-slate-600">
                <div>
                  <span className="text-slate-400 block text-[10px]">Due Date:</span>
                  <span className="font-semibold text-slate-800">{formatDate(selectedBill.due_date)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Issue Date:</span>
                  <span className="font-semibold text-slate-800">{formatDate(selectedBill.issue_date)}</span>
                </div>
              </div>

              {selectedBill.notes && (
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Notes:</div>
                  <p className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-slate-600">{selectedBill.notes}</p>
                </div>
              )}

              {/* Payment Records Section */}
              <div className="pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-slate-800">Payment Records ({selectedBill.payments?.length || 0})</h4>
                  {isAdminOrOwner && selectedBill.outstanding_balance > 0 && selectedBill.status !== 'cancelled' && (
                    <button
                      onClick={() => handleOpenRecordPayment(selectedBill)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Record Payment
                    </button>
                  )}
                </div>

                {(!selectedBill.payments || selectedBill.payments.length === 0) ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    No payments recorded yet against this bill.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedBill.payments.map((p) => (
                      <div
                        key={p.id}
                        className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-800">{formatCurrency(p.amount_paid)}</div>
                          <div className="text-[11px] text-slate-400">
                            {formatDate(p.payment_date)} • {p.payment_method || 'Payment'} {p.transaction_reference ? `(Ref: ${p.transaction_reference})` : ''}
                          </div>
                        </div>

                        {isAdminOrOwner && (
                          <button
                            onClick={() => setDeleteConfirm({
                              show: true,
                              type: 'payment',
                              id: selectedBill.id,
                              secondaryId: p.id,
                              title: `Payment of ${formatCurrency(p.amount_paid)}`,
                              loading: false
                            })}
                            className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete Payment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bill actions footer */}
              {isAdminOrOwner && (
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <button
                    onClick={() => {
                      setDeleteConfirm({
                        show: true,
                        type: 'bill',
                        id: selectedBill.id,
                        title: selectedBill.title,
                        loading: false
                      });
                    }}
                    className="text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Bill
                  </button>

                  <button
                    onClick={() => {
                      setShowAddEditBillModal(true);
                      handleOpenEditBill(selectedBill);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center gap-1 shadow-sm"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Bill
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL: RECORD PAYMENT                                                  */}
      {/* ====================================================================== */}
      {showPaymentModal && selectedBill && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Record Bill Payment</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Outstanding Balance: <span className="font-bold text-amber-700">{formatCurrency(selectedBill.outstanding_balance)}</span>
                </p>
              </div>
              <button onClick={() => setShowPaymentModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="space-y-3 text-xs">
              {paymentError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {paymentError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Amount (₹) *</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  max={selectedBill.outstanding_balance}
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                  >
                    <option value="UPI">UPI / GPay / PhonePe</option>
                    <option value="Net Banking">Net Banking</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="Debit Card">Debit Card</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer / NEFT</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Transaction Reference / UTR</label>
                <input
                  type="text"
                  placeholder="e.g. UTR / UPI reference ID"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional payment notes..."
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordingPayment}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 shadow-sm"
                >
                  {recordingPayment ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL: ADD / EDIT BILL                                                 */}
      {/* ====================================================================== */}
      {showAddEditBillModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingBill ? 'Edit Bill' : 'Add New Bill'}
              </h3>
              <button onClick={() => setShowAddEditBillModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBill} className="p-5 overflow-y-auto space-y-3.5 flex-1 text-xs">
              {billFormError && (
                <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {billFormError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bill Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Electricity Bill - February"
                  value={billForm.title}
                  onChange={(e) => setBillForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={billForm.category_id}
                    onChange={(e) => setBillForm(f => ({ ...f, category_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                  >
                    <option value="">Select Category</option>
                    {billCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Provider / Utility</label>
                  <input
                    type="text"
                    placeholder="e.g. Tata Power, Airtel, BWSSB"
                    value={billForm.provider_name}
                    onChange={(e) => setBillForm(f => ({ ...f, provider_name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bill Amount *</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    placeholder="e.g. 2500.00"
                    value={billForm.amount}
                    onChange={(e) => setBillForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={billForm.due_date}
                    onChange={(e) => setBillForm(f => ({ ...f, due_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bill / Account Number</label>
                  <input
                    type="text"
                    placeholder="e.g. Consumer ID or Invoice #"
                    value={billForm.bill_number}
                    onChange={(e) => setBillForm(f => ({ ...f, bill_number: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={billForm.issue_date}
                    onChange={(e) => setBillForm(f => ({ ...f, issue_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Billing terms, meter units, or reminders..."
                  value={billForm.notes}
                  onChange={(e) => setBillForm(f => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEditBillModal(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBill}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm disabled:opacity-50"
                >
                  {savingBill ? 'Saving...' : editingBill ? 'Save Changes' : 'Create Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL: ADD / EDIT EXPENSE                                              */}
      {/* ====================================================================== */}
      {showAddEditExpenseModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-900">
                {editingExpense ? 'Edit Expense Record' : 'Record Household Expense'}
              </h3>
              <button onClick={() => setShowAddEditExpenseModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="space-y-3 text-xs">
              {expenseFormError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {expenseFormError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Expense Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Weekly Supermarket Groceries"
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={expenseForm.category_id}
                    onChange={(e) => setExpenseForm(f => ({ ...f, category_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                  >
                    <option value="">Select Category</option>
                    {expenseCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    placeholder="e.g. 1450.00"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expense Date *</label>
                  <input
                    type="date"
                    required
                    value={expenseForm.expense_date}
                    onChange={(e) => setExpenseForm(f => ({ ...f, expense_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor / Store</label>
                  <input
                    type="text"
                    placeholder="e.g. Nature Basket, Local Plumber"
                    value={expenseForm.vendor_name}
                    onChange={(e) => setExpenseForm(f => ({ ...f, vendor_name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={expenseForm.payment_method}
                  onChange={(e) => setExpenseForm(f => ({ ...f, payment_method: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                >
                  <option value="Credit Card">Credit Card</option>
                  <option value="UPI">UPI</option>
                  <option value="Debit Card">Debit Card</option>
                  <option value="Cash">Cash</option>
                  <option value="Net Banking">Net Banking</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Item details, purpose, or receipt notes..."
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEditExpenseModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 shadow-sm"
                >
                  {savingExpense ? 'Saving...' : editingExpense ? 'Save Changes' : 'Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL: ADD / EDIT SUBSCRIPTION                                         */}
      {/* ====================================================================== */}
      {showAddEditSubModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-900">
                {editingSub ? 'Edit Subscription' : 'Add Subscription Plan'}
              </h3>
              <button onClick={() => setShowAddEditSubModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSub} className="space-y-3 text-xs">
              {subFormError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs border border-red-200 font-medium">
                  {subFormError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subscription / Plan Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Netflix Premium 4K"
                  value={subForm.name}
                  onChange={(e) => setSubForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Provider</label>
                  <input
                    type="text"
                    placeholder="e.g. Netflix, Spotify, Amazon"
                    value={subForm.provider}
                    onChange={(e) => setSubForm(f => ({ ...f, provider: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    placeholder="e.g. 649.00"
                    value={subForm.amount}
                    onChange={(e) => setSubForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Billing Cycle *</label>
                  <select
                    value={subForm.billing_cycle}
                    onChange={(e) => setSubForm(f => ({ ...f, billing_cycle: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={subForm.status}
                    onChange={(e) => setSubForm(f => ({ ...f, status: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white text-xs"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={subForm.start_date}
                    onChange={(e) => setSubForm(f => ({ ...f, start_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Next Billing Date</label>
                  <input
                    type="date"
                    value={subForm.next_billing_date}
                    onChange={(e) => setSubForm(f => ({ ...f, next_billing_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEditSubModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSub}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 shadow-sm"
                >
                  {savingSub ? 'Saving...' : editingSub ? 'Save Changes' : 'Create Subscription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* DELETE CONFIRMATION MODAL                                              */}
      {/* ====================================================================== */}
      {deleteConfirm.show && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-slate-900 text-center mb-1 capitalize">
              Delete {deleteConfirm.type}
            </h3>
            <p className="text-xs text-slate-500 text-center mb-6">
              Are you sure you want to permanently delete <span className="font-semibold text-slate-800">"{deleteConfirm.title}"</span>?
              {deleteConfirm.type === 'bill' && ' All associated payment records will also be removed.'}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm({ show: false, type: '', id: null, secondaryId: null, title: '', loading: false })}
                className="w-full py-2 px-3 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={deleteConfirm.loading}
                className="w-full py-2 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-sm transition-colors disabled:opacity-50"
              >
                {deleteConfirm.loading ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
