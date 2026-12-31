import React, { useState, useEffect } from 'react';
import { householdApi } from '../services/api.js';
import {
  Wrench,
  ShieldAlert,
  Wallet,
  Clock,
  Hammer,
  CheckSquare,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Bell,
  Calendar,
  DollarSign,
  ChevronRight,
  TrendingUp,
  FileText
} from 'lucide-react';

export default function ExecutiveDashboardView({ householdId, currentHousehold, onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboardData = async () => {
    if (!householdId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await householdApi.getDashboardOverview(householdId);
      setData(res.data);
    } catch (err) {
      console.error('[Dashboard Load Error]:', err);
      setError(err.message || 'Failed to load household dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [householdId]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-28 bg-slate-100 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-slate-100 rounded-2xl" />
          <div className="h-80 bg-slate-100 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 bg-red-50 text-red-700 rounded-2xl border border-red-200 text-center">
        <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-red-500" />
        <h3 className="font-bold text-sm">Failed to load dashboard overview</h3>
        <p className="text-xs mt-1 text-red-600">{error || 'An unexpected error occurred'}</p>
        <button
          onClick={loadDashboardData}
          className="mt-4 px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-semibold hover:bg-red-700"
        >
          Try Again
        </button>
      </div>
    );
  }

  const {
    summary,
    upcoming_bills = [],
    upcoming_maintenance = [],
    overdue_maintenance = [],
    recent_repairs = [],
    assigned_to_me_tasks = [],
    upcoming_reminders = []
  } = data;

  return (
    <div className="space-y-6">
      {/* 1. Household Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider bg-indigo-50 px-2.5 py-1 rounded-md">
            Household Overview
          </span>
          <h1 className="text-xl font-bold text-slate-900 mt-2">
            Welcome to {currentHousehold?.name || 'HomeOps'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time status of appliances, finances, operations, and productivity.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadDashboardData}
            className="p-2 border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl transition-colors text-xs font-semibold flex items-center gap-1.5"
            title="Refresh Dashboard"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 2. Executive Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* Total Appliances */}
        <div
          onClick={() => onNavigate('appliances')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Appliances</span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600 group-hover:scale-105 transition-transform">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">{summary.total_appliances}</div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <span>{summary.active_appliances} active</span>
          </div>
        </div>

        {/* Expiring Warranties */}
        <div
          onClick={() => onNavigate('appliances')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-amber-400 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Warranties</span>
            <div className={`p-2 rounded-xl group-hover:scale-105 transition-transform ${
              summary.expiring_warranties_count > 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-400'
            }`}>
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">{summary.expiring_warranties_count}</div>
          <div className="text-[11px] text-slate-500 mt-1">Expiring in 30 days</div>
        </div>

        {/* Pending Bills */}
        <div
          onClick={() => onNavigate('bills')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-purple-400 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Bills</span>
            <div className="p-2 rounded-xl bg-purple-50 text-purple-600 group-hover:scale-105 transition-transform">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">{summary.unpaid_bills_count}</div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            ₹{summary.total_unpaid_bills_amount.toLocaleString()} unpaid
          </div>
        </div>

        {/* Monthly Expenses */}
        <div
          onClick={() => onNavigate('expenses')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-indigo-400 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">This Month</span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 group-hover:scale-105 transition-transform">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">
            ₹{summary.monthly_expenses.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Household spend</div>
        </div>

        {/* Upcoming Maintenance */}
        <div
          onClick={() => onNavigate('maintenance')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-400 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Maintenance</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 group-hover:scale-105 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">{summary.upcoming_maintenance_count}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.overdue_maintenance_count > 0 ? (
              <span className="text-rose-600 font-bold">{summary.overdue_maintenance_count} overdue</span>
            ) : (
              'On schedule'
            )}
          </div>
        </div>

        {/* Open Repairs */}
        <div
          onClick={() => onNavigate('repairs')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-rose-400 hover:shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Open Repairs</span>
            <div className={`p-2 rounded-xl group-hover:scale-105 transition-transform ${
              summary.open_repairs_count > 0 ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400'
            }`}>
              <Hammer className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-3">{summary.open_repairs_count}</div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.pending_tasks_count} pending tasks
          </div>
        </div>
      </div>

      {/* 3. Two-Column Dashboard Content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Upcoming Bills & Due Dates */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-purple-600" />
                <h3 className="text-sm font-bold text-slate-900">Upcoming Bills & Due Dates</h3>
              </div>
              <button
                onClick={() => onNavigate('bills')}
                className="text-xs font-semibold text-purple-600 hover:text-purple-700 flex items-center gap-1"
              >
                <span>View all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcoming_bills.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                🎉 All household bills are currently paid and up-to-date!
              </div>
            ) : (
              <div className="space-y-3">
                {upcoming_bills.map(b => (
                  <div
                    key={b.id}
                    onClick={() => onNavigate('bills')}
                    className="p-3 rounded-xl border border-slate-100 hover:border-purple-200 hover:bg-purple-50/20 transition-all flex items-center justify-between text-xs cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{b.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Due: {b.due_date || 'Unscheduled'} • {b.category}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-900">₹{b.outstanding_amount.toLocaleString()}</div>
                      <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        b.status === 'partially_paid' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {b.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Total Outstanding:</span>
            <span className="font-bold text-slate-800">₹{summary.total_unpaid_bills_amount.toLocaleString()}</span>
          </div>
        </div>

        {/* Right Column: Maintenance Timeline & Overdue */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Upcoming & Overdue Maintenance</h3>
              </div>
              <button
                onClick={() => onNavigate('maintenance')}
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
              >
                <span>View all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {overdue_maintenance.length > 0 && (
              <div className="mb-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 mb-2 block">
                  ⚠️ Action Required: Overdue Maintenance ({overdue_maintenance.length})
                </span>
                <div className="space-y-2">
                  {overdue_maintenance.slice(0, 2).map(m => (
                    <div
                      key={m.id}
                      onClick={() => onNavigate('maintenance')}
                      className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-rose-900">{m.title}</div>
                        <div className="text-[11px] text-rose-600 mt-0.5">
                          Was due: {m.scheduled_date} {m.appliance_name ? `• ${m.appliance_name}` : ''}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-200 text-rose-800">
                        Overdue
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {upcoming_maintenance.length === 0 && overdue_maintenance.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No scheduled maintenance due in the immediate future.
              </div>
            ) : (
              <div className="space-y-2">
                {upcoming_maintenance.slice(0, 3).map(m => (
                  <div
                    key={m.id}
                    onClick={() => onNavigate('maintenance')}
                    className="p-2.5 rounded-xl border border-slate-100 hover:border-emerald-200 hover:bg-emerald-50/20 transition-all flex items-center justify-between text-xs cursor-pointer"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{m.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Due: {m.scheduled_date} {m.appliance_name ? `• ${m.appliance_name}` : ''}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold capitalize px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {m.priority}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Scheduled routines:</span>
            <span className="font-bold text-slate-800">{summary.upcoming_maintenance_count} upcoming</span>
          </div>
        </div>
      </div>

      {/* 4. Bottom Two-Column: Productivity (Assigned to Me & Reminders) + Recent Repairs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Assigned to Me & Reminders */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">My Tasks & Reminders</h3>
            </div>
            <button
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              <span>View all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                Tasks Assigned to You
              </span>
              {assigned_to_me_tasks.length === 0 ? (
                <div className="p-3 bg-slate-50 rounded-xl text-center text-xs text-slate-400">
                  You have no pending tasks assigned.
                </div>
              ) : (
                <div className="space-y-2">
                  {assigned_to_me_tasks.map(t => (
                    <div
                      key={t.id}
                      onClick={() => onNavigate('tasks')}
                      className="p-2.5 rounded-xl border border-slate-100 hover:border-blue-200 transition-all flex items-center justify-between text-xs cursor-pointer"
                    >
                      <div className="truncate pr-2">
                        <span className="font-bold text-slate-900">{t.title}</span>
                        <div className="text-[10px] text-slate-400">Due: {t.due_date || 'No deadline'}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700">
                        {t.priority}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                Upcoming Household Reminders
              </span>
              {upcoming_reminders.length === 0 ? (
                <div className="p-3 bg-slate-50 rounded-xl text-center text-xs text-slate-400">
                  No upcoming reminders.
                </div>
              ) : (
                <div className="space-y-2">
                  {upcoming_reminders.slice(0, 3).map(r => (
                    <div
                      key={r.id}
                      onClick={() => onNavigate('reminders')}
                      className="p-2.5 rounded-xl border border-slate-100 hover:border-amber-200 transition-all flex items-center justify-between text-xs cursor-pointer"
                    >
                      <div className="truncate pr-2">
                        <span className="font-bold text-slate-900">🔔 {r.title}</span>
                        <div className="text-[10px] text-slate-400">{r.reminder_date}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        r.is_overdue ? 'bg-red-100 text-red-800' : 'bg-amber-50 text-amber-800'
                      }`}>
                        {r.is_overdue ? 'Overdue' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent Open Repairs */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Hammer className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">Active Repair Requests</h3>
            </div>
            <button
              onClick={() => onNavigate('repairs')}
              className="text-xs font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1"
            >
              <span>View all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recent_repairs.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No active or open repair issues reported. All appliances are operating normally.
            </div>
          ) : (
            <div className="space-y-3">
              {recent_repairs.map(r => (
                <div
                  key={r.id}
                  onClick={() => onNavigate('repairs')}
                  className="p-3 rounded-xl border border-slate-100 hover:border-amber-200 hover:bg-amber-50/20 transition-all text-xs cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{r.title}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                      {r.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2">
                    <span>Target: {r.appliance_name || 'Home Structure'}</span>
                    <span>Provider: {r.provider_name || 'Unassigned'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
