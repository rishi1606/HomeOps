import React, { useState, useEffect } from 'react';
import { taskApi, maintenanceApi, financeApi } from '../services/api.js';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  Clock,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Wrench,
  CheckSquare,
  Bell,
  RefreshCw,
  X,
  ExternalLink,
  Tag
} from 'lucide-react';

export default function GlobalCalendarView({ householdId, onNavigateToModule }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Events & Filters
  const [events, setEvents] = useState([]);
  const [filterTypes, setFilterTypes] = useState({
    tasks: true,
    maintenance: true,
    bills: true,
    reminders: true
  });

  // Selected event for detail popup
  const [selectedEvent, setSelectedEvent] = useState(null);

  const loadAllCalendarEvents = async () => {
    if (!householdId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');

    try {
      const [tasksRes, remindersRes, maintRes, schedRes, billsRes] = await Promise.allSettled([
        taskApi.listTasks(householdId, { limit: 100 }),
        taskApi.listReminders(householdId, { limit: 100 }),
        maintenanceApi.listTasks(householdId, { limit: 100 }),
        maintenanceApi.listSchedules(householdId),
        financeApi.listBills(householdId, { limit: 100 })
      ]);

      const unified = [];

      // 1. Tasks
      if (tasksRes.status === 'fulfilled' && tasksRes.value?.data?.tasks) {
        tasksRes.value.data.tasks.forEach(t => {
          if (t.due_date) {
            unified.push({
              id: `task-${t.id}`,
              rawId: t.id,
              type: 'tasks',
              title: t.title,
              dateStr: t.due_date.split('T')[0],
              status: t.status,
              priority: t.priority,
              badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
              icon: 'task',
              details: t.description || 'Household productivity task',
              assignees: t.assignees || [],
              targetModule: 'tasks'
            });
          }
        });
      }

      // 2. Reminders
      if (remindersRes.status === 'fulfilled' && remindersRes.value?.data?.reminders) {
        remindersRes.value.data.reminders.forEach(r => {
          if (r.reminder_date) {
            unified.push({
              id: `rem-${r.id}`,
              rawId: r.id,
              type: 'reminders',
              title: r.title,
              dateStr: r.reminder_date.split('T')[0],
              status: r.status,
              priority: r.is_overdue ? 'high' : 'medium',
              badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
              icon: 'reminder',
              details: r.task_title ? `Linked to task: ${r.task_title}` : 'Household reminder alert',
              targetModule: 'reminders'
            });
          }
        });
      }

      // 3. Maintenance Tasks
      if (maintRes.status === 'fulfilled' && maintRes.value?.data?.tasks) {
        maintRes.value.data.tasks.forEach(m => {
          if (m.scheduled_date) {
            unified.push({
              id: `maint-${m.id}`,
              rawId: m.id,
              type: 'maintenance',
              title: m.title,
              dateStr: m.scheduled_date.split('T')[0],
              status: m.status,
              priority: m.priority,
              badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200',
              icon: 'maintenance',
              details: m.appliance_name ? `Appliance: ${m.appliance_name}` : 'Home structure maintenance',
              targetModule: 'maintenance'
            });
          }
        });
      }

      // 4. Maintenance Schedules (Next due date)
      if (schedRes.status === 'fulfilled' && schedRes.value?.data?.schedules) {
        schedRes.value.data.schedules.forEach(s => {
          if (s.next_due_date && s.is_active) {
            unified.push({
              id: `sched-${s.id}`,
              rawId: s.id,
              type: 'maintenance',
              title: `[Routine] ${s.title}`,
              dateStr: s.next_due_date.split('T')[0],
              status: 'scheduled',
              priority: s.priority || 'medium',
              badgeColor: 'bg-teal-50 text-teal-800 border-teal-200',
              icon: 'maintenance',
              details: `Recurring every ${s.frequency_value} ${s.frequency_unit}`,
              targetModule: 'maintenance'
            });
          }
        });
      }

      // 5. Bills & Due Dates
      if (billsRes.status === 'fulfilled' && billsRes.value?.data?.bills) {
        billsRes.value.data.bills.forEach(b => {
          if (b.due_date) {
            unified.push({
              id: `bill-${b.id}`,
              rawId: b.id,
              type: 'bills',
              title: `Bill: ${b.title}`,
              dateStr: b.due_date.split('T')[0],
              status: b.status,
              amount: b.amount,
              currency: b.currency,
              badgeColor: 'bg-purple-50 text-purple-800 border-purple-200',
              icon: 'bill',
              details: `Amount: ${b.currency || 'INR'} ${parseFloat(b.amount).toLocaleString()} (${b.category_name || 'General'})`,
              targetModule: 'bills'
            });
          }
        });
      }

      setEvents(unified);
    } catch (err) {
      console.error('[Global Calendar Error]:', err);
      setError('Failed to load combined household calendar');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllCalendarEvents();
  }, [householdId]);

  // Filtered Events
  const visibleEvents = events.filter(e => filterTypes[e.type]);

  // Date Navigation Helpers
  const nextPeriod = () => {
    if (viewMode === 'month') {
      setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
    } else {
      const next = new Date(currentDate);
      next.setDate(next.getDate() + 7);
      setCurrentDate(next);
    }
  };

  const prevPeriod = () => {
    if (viewMode === 'month') {
      setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    } else {
      const prev = new Date(currentDate);
      prev.setDate(prev.getDate() - 7);
      setCurrentDate(prev);
    }
  };

  const goToToday = () => setCurrentDate(new Date());

  const getWeekDays = (baseDate) => {
    const startOfWeek = new Date(baseDate);
    const day = startOfWeek.getDay();
    startOfWeek.setDate(startOfWeek.getDate() - day); // Sunday start
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      const year = d.getFullYear();
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const dStr = String(d.getDate()).padStart(2, '0');
      days.push({
        date: d,
        dayNum: d.getDate(),
        dateStr: `${year}-${mStr}-${dStr}`,
        dayName: d.toLocaleDateString('default', { weekday: 'short' })
      });
    }
    return days;
  };

  const getMonthDays = (baseDate) => {
    const year = baseDate.getFullYear();
    const month = baseDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];

    for (let i = 0; i < firstDay; i++) {
      days.push({ dayNum: null, dateStr: null, isPadding: true });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      days.push({
        dayNum: d,
        dateStr: `${year}-${mStr}-${dStr}`,
        isPadding: false
      });
    }
    return days;
  };

  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="space-y-5">
      {/* 1. Header Toolbar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-indigo-600" />
            <h2 className="text-xl font-bold text-slate-900">
              {viewMode === 'month'
                ? currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })
                : `Week of ${currentDate.toLocaleDateString('default', { month: 'short', day: 'numeric', year: 'numeric' })}`}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Unified household calendar aggregating tasks, maintenance routines, utility bills and reminders.
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={goToToday}
            className="px-3 py-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors"
          >
            Today
          </button>

          <div className="flex items-center gap-1 border border-slate-200 rounded-xl p-0.5 bg-slate-50">
            <button
              onClick={prevPeriod}
              className="p-1.5 rounded-lg hover:bg-white text-slate-600 transition-colors"
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={nextPeriod}
              className="p-1.5 rounded-lg hover:bg-white text-slate-600 transition-colors"
              title="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 p-0.5">
            <button
              onClick={() => setViewMode('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'month'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Month
            </button>
            <button
              onClick={() => setViewMode('week')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'week'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Week
            </button>
          </div>

          <button
            onClick={loadAllCalendarEvents}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            title="Refresh Calendar"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Filter Pills */}
      <div className="flex flex-wrap items-center gap-3 bg-white px-5 py-3 rounded-2xl border border-slate-200 text-xs">
        <span className="font-bold text-slate-400 uppercase tracking-wider text-[11px] flex items-center gap-1.5 mr-1">
          <Filter className="w-3.5 h-3.5" />
          Show:
        </span>

        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filterTypes.tasks}
            onChange={(e) => setFilterTypes(f => ({ ...f, tasks: e.target.checked }))}
            className="rounded text-blue-600 focus:ring-blue-500"
          />
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold text-[11px]">
            <CheckSquare className="w-3 h-3" />
            Tasks
          </span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filterTypes.maintenance}
            onChange={(e) => setFilterTypes(f => ({ ...f, maintenance: e.target.checked }))}
            className="rounded text-emerald-600 focus:ring-emerald-500"
          />
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-semibold text-[11px]">
            <Wrench className="w-3 h-3" />
            Maintenance
          </span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filterTypes.bills}
            onChange={(e) => setFilterTypes(f => ({ ...f, bills: e.target.checked }))}
            className="rounded text-purple-600 focus:ring-purple-500"
          />
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 font-semibold text-[11px]">
            <DollarSign className="w-3 h-3" />
            Bills & Due Dates
          </span>
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={filterTypes.reminders}
            onChange={(e) => setFilterTypes(f => ({ ...f, reminders: e.target.checked }))}
            className="rounded text-amber-600 focus:ring-amber-500"
          />
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-semibold text-[11px]">
            <Bell className="w-3 h-3" />
            Reminders
          </span>
        </label>
      </div>

      {/* 3. Calendar View Surface */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-24 text-center text-slate-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
            Loading calendar events...
          </div>
        ) : error ? (
          <div className="p-6 text-center text-red-600 text-xs">{error}</div>
        ) : viewMode === 'month' ? (
          /* MONTH VIEW */
          <div>
            <div className="grid grid-cols-7 gap-px bg-slate-200 border-b border-slate-200">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                <div key={d} className="bg-slate-50 py-2.5 text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-px bg-slate-200">
              {getMonthDays(currentDate).map((cell, idx) => {
                if (cell.isPadding) {
                  return <div key={`pad-${idx}`} className="bg-slate-50/50 min-h-[110px] p-2" />;
                }

                const dayEvents = visibleEvents.filter(e => e.dateStr === cell.dateStr);
                const isToday = cell.dateStr === todayStr;

                return (
                  <div
                    key={cell.dateStr}
                    className={`bg-white min-h-[110px] p-2.5 flex flex-col justify-between transition-colors ${
                      isToday ? 'bg-indigo-50/20 ring-1 ring-inset ring-indigo-500' : 'hover:bg-slate-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center ${
                        isToday ? 'bg-indigo-600 text-white' : 'text-slate-800'
                      }`}>
                        {cell.dayNum}
                      </span>
                      {dayEvents.length > 0 && (
                        <span className="text-[10px] font-bold text-slate-400">
                          {dayEvents.length} event{dayEvents.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 overflow-y-auto max-h-[85px]">
                      {dayEvents.map(e => (
                        <div
                          key={e.id}
                          onClick={() => setSelectedEvent(e)}
                          className={`text-[11px] font-semibold px-2 py-1 rounded-md border truncate cursor-pointer transition-all hover:scale-[1.02] shadow-xs ${e.badgeColor}`}
                          title={`${e.title} - ${e.details}`}
                        >
                          {e.icon === 'task' && '📋 '}
                          {e.icon === 'maintenance' && '🔧 '}
                          {e.icon === 'bill' && '💳 '}
                          {e.icon === 'reminder' && '🔔 '}
                          {e.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* WEEK VIEW */
          <div>
            <div className="grid grid-cols-7 gap-px bg-slate-200">
              {getWeekDays(currentDate).map(d => {
                const dayEvents = visibleEvents.filter(e => e.dateStr === d.dateStr);
                const isToday = d.dateStr === todayStr;

                return (
                  <div key={d.dateStr} className={`bg-white min-h-[400px] flex flex-col ${isToday ? 'bg-indigo-50/20 ring-1 ring-inset ring-indigo-500' : ''}`}>
                    <div className={`p-3 text-center border-b border-slate-100 ${isToday ? 'bg-indigo-50/40' : 'bg-slate-50'}`}>
                      <div className="text-[11px] font-bold text-slate-500 uppercase">{d.dayName}</div>
                      <div className={`text-lg font-black mt-0.5 inline-flex w-7 h-7 rounded-full items-center justify-center ${
                        isToday ? 'bg-indigo-600 text-white' : 'text-slate-800'
                      }`}>
                        {d.dayNum}
                      </div>
                    </div>

                    <div className="p-2 space-y-2 flex-1 overflow-y-auto">
                      {dayEvents.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-[11px] text-slate-300 italic">
                          No events
                        </div>
                      ) : (
                        dayEvents.map(e => (
                          <div
                            key={e.id}
                            onClick={() => setSelectedEvent(e)}
                            className={`p-2.5 rounded-xl border text-xs font-semibold cursor-pointer hover:shadow-sm transition-all ${e.badgeColor}`}
                          >
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase mb-1 opacity-75">
                              <span>{e.type}</span>
                              <span>{e.status}</span>
                            </div>
                            <div className="text-slate-900 font-bold">{e.title}</div>
                            <div className="text-[11px] text-slate-600 mt-1 line-clamp-2">{e.details}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 4. Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider mb-1.5 ${selectedEvent.badgeColor}`}>
                  {selectedEvent.type}
                </span>
                <h3 className="text-base font-bold text-slate-900">{selectedEvent.title}</h3>
              </div>
              <button
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" />
                <span className="font-semibold text-slate-800">Date:</span>
                <span>{selectedEvent.dateStr}</span>
              </div>

              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-slate-400" />
                <span className="font-semibold text-slate-800">Status:</span>
                <span className="capitalize font-medium text-slate-700">{selectedEvent.status}</span>
              </div>

              {selectedEvent.priority && (
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-slate-400" />
                  <span className="font-semibold text-slate-800">Priority:</span>
                  <span className="capitalize font-medium text-slate-700">{selectedEvent.priority}</span>
                </div>
              )}

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="font-bold text-slate-700 block mb-1">Details:</span>
                <p className="text-slate-600 leading-relaxed">{selectedEvent.details}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>

              {onNavigateToModule && (
                <button
                  onClick={() => {
                    const mod = selectedEvent.targetModule;
                    setSelectedEvent(null);
                    onNavigateToModule(mod);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm transition-all"
                >
                  <span>Go to Module</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
