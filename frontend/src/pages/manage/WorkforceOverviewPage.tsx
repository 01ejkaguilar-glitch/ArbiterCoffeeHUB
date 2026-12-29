import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { InteractiveDonutChart, type DonutDatum } from '@/components/manage/DashboardCharts';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import {
  useAttendanceSummary,
  useEmployeeStatistics,
  useEmployees,
  useInventoryItems,
  useLowStockItems,
  useWeeklySchedule,
  useWorkforceLeaveRequests,
  useWorkforceTasks,
} from '@/lib/manageQueries';
import { errorMessage, putData } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { LeaveRequestItem, StaffTask, WorkforceShiftEntry } from '@/types/api';

type BreakdownTab = 'attendance' | 'roles' | 'tasks';
type LeaveFilter = 'pending' | 'approved' | 'rejected' | 'all';
type TaskFilter = 'open' | 'pending' | 'in_progress' | 'completed';

const LEAVE_FILTERS: readonly LeaveFilter[] = ['pending', 'approved', 'rejected', 'all'];
const TASK_FILTERS: readonly TaskFilter[] = ['open', 'pending', 'in_progress', 'completed'];
const ROLE_PALETTE = ['#006837', '#009245', '#16a34a', '#0284c7', '#d97706', '#111827', '#6b7280'];

const cardMotion = (delay: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.28, delay },
});

function mondayOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function formatShiftTime(value: string): string {
  const s = String(value ?? '');
  if (s.length >= 16 && (s[10] === ' ' || s[10] === 'T')) {
    return s.slice(11, 16);
  }
  return s.slice(0, 5);
}

function defaultSelectedDayForWeek(anchor: Date): string {
  const todayIso = toIsoDate(new Date());
  const startIso = toIsoDate(anchor);
  const endIso = toIsoDate(addDays(anchor, 6));
  if (todayIso >= startIso && todayIso <= endIso) return todayIso;
  return startIso;
}

export default function WorkforceOverviewPage() {
  const queryClient = useQueryClient();
  const isFetching = useIsFetching({ queryKey: ['manage'] }) > 0;

  const currentMondayIso = useMemo(() => toIsoDate(mondayOfWeek(new Date())), []);
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [weekAnchor, setWeekAnchor] = useState<Date>(() => mondayOfWeek(new Date()));
  const weekStart = toIsoDate(weekAnchor);
  const isCurrentWeek = weekStart === currentMondayIso;

  const [selectedDay, setSelectedDay] = useState<string>(() => defaultSelectedDayForWeek(mondayOfWeek(new Date())));
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('attendance');
  const [leaveFilter, setLeaveFilter] = useState<LeaveFilter>('pending');
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('open');
  const [busyLeaveId, setBusyLeaveId] = useState<number | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());

  useEffect(() => {
    setSelectedDay(defaultSelectedDayForWeek(weekAnchor));
  }, [weekAnchor]);

  const { data: empStats, isLoading: loadingEmp } = useEmployeeStatistics();
  const { data: employees = [] } = useEmployees();
  const { data: attSummary } = useAttendanceSummary();
  const { data: schedule = {}, isLoading: loadingSchedule } = useWeeklySchedule(weekStart);
  const { data: leaves = [], isLoading: loadingLeaves } = useWorkforceLeaveRequests();
  const { data: tasks = [], isLoading: loadingTasks } = useWorkforceTasks();
  const { data: inventory = [] } = useInventoryItems();
  const { data: lowStock = [] } = useLowStockItems();

  const handleRefresh = async () => {
    setError(null);
    await queryClient.invalidateQueries({ queryKey: ['manage'] });
    setLastUpdated(new Date());
  };

  const handleLeaveDecision = async (id: number, status: 'approved' | 'rejected') => {
    setError(null);
    setNotice(null);
    setBusyLeaveId(id);
    try {
      await putData(`/workforce/leave-requests/${id}`, { status });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'leave-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'employees', 'stats'] }),
      ]);
      setNotice(`Leave request ${status}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyLeaveId(null);
    }
  };

  const handleTaskStatus = async (taskId: number, status: StaffTask['status']) => {
    setError(null);
    setNotice(null);
    setBusyTaskId(taskId);
    try {
      await putData(`/workforce/tasks/${taskId}`, { status });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'tasks'] });
      setNotice(`Task updated to ${status.replace('_', ' ')}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const totalEmployees = empStats?.total_employees ?? employees.length;
  const activeEmployees = empStats?.active_employees ?? 0;
  const onLeaveCount = empStats?.on_leave ?? Number(attSummary?.on_leave_today ?? 0);

  const presentToday = Number(attSummary?.present_today ?? 0);
  const lateToday = Number(attSummary?.late_today ?? 0);
  const halfDayToday = Number(attSummary?.half_day_today ?? 0);
  const onLeaveToday = Number(attSummary?.on_leave_today ?? 0);
  const absentToday = Number(attSummary?.absent_today ?? 0);
  const attendedToday = presentToday + lateToday + halfDayToday;
  const attendanceRate = totalEmployees > 0 ? Math.min(100, Math.round((attendedToday / totalEmployees) * 100)) : 0;

  // Normalize weekly schedule keys to YYYY-MM-DD
  const normalizedSchedule = useMemo(() => {
    const map = new Map<string, WorkforceShiftEntry[]>();
    for (const [rawKey, entries] of Object.entries(schedule)) {
      const iso = rawKey.slice(0, 10);
      const existing = map.get(iso) ?? [];
      map.set(iso, [...existing, ...(Array.isArray(entries) ? entries : [])]);
    }
    return map;
  }, [schedule]);

  const weekDays = useMemo(() => {
    const shortFmt = new Intl.DateTimeFormat('en-PH', { weekday: 'short' });
    const fullFmt = new Intl.DateTimeFormat('en-PH', { weekday: 'long', month: 'short', day: 'numeric' });
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(weekAnchor, i);
      const iso = toIsoDate(d);
      const shifts = normalizedSchedule.get(iso) ?? [];
      return {
        date: d,
        iso,
        dayName: shortFmt.format(d),
        dayNum: d.getDate(),
        fullLabel: fullFmt.format(d),
        isToday: iso === todayIso,
        shifts,
      };
    });
  }, [weekAnchor, normalizedSchedule, todayIso]);

  const totalWeeklyShifts = useMemo(() => weekDays.reduce((s, d) => s + d.shifts.length, 0), [weekDays]);
  const maxDayShifts = useMemo(() => Math.max(1, ...weekDays.map((d) => d.shifts.length)), [weekDays]);
  const todayShiftsCount = (normalizedSchedule.get(todayIso) ?? []).length;
  const selectedDayInfo = weekDays.find((d) => d.iso === selectedDay) ?? weekDays[0];

  // Leave counts and filtering
  const leaveCounts = useMemo(() => {
    const counts: Record<LeaveFilter, number> = {
      pending: 0,
      approved: 0,
      rejected: 0,
      all: leaves.length,
    };
    for (const l of leaves) {
      if (l.status === 'pending' || l.status === 'approved' || l.status === 'rejected') {
        counts[l.status] += 1;
      }
    }
    return counts;
  }, [leaves]);

  const filteredLeaves = useMemo<LeaveRequestItem[]>(() => {
    if (leaveFilter === 'all') return leaves;
    return leaves.filter((l) => l.status === leaveFilter);
  }, [leaves, leaveFilter]);

  // Task counts and filtering
  const taskCounts = useMemo(() => {
    const counts: Record<TaskFilter, number> = {
      open: 0,
      pending: 0,
      in_progress: 0,
      completed: 0,
    };
    for (const t of tasks) {
      if (t.status === 'pending') {
        counts.pending += 1;
        counts.open += 1;
      } else if (t.status === 'in_progress') {
        counts.in_progress += 1;
        counts.open += 1;
      } else if (t.status === 'completed') {
        counts.completed += 1;
      }
    }
    return counts;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'open') {
      return tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress');
    }
    return tasks.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  // Inventory health percentage
  const inventoryTotal = Math.max(inventory.length, lowStock.length);
  const healthyInventoryCount = Math.max(0, inventoryTotal - lowStock.length);
  const inventoryHealthPct =
    lowStock.length === 0
      ? 100
      : inventoryTotal > 0
        ? Math.round((healthyInventoryCount / inventoryTotal) * 100)
        : 0;

  // Donut chart datasets
  const attendanceDonut = useMemo<DonutDatum[]>(() => {
    const marked = presentToday + lateToday + halfDayToday + onLeaveToday + absentToday;
    const unmarked = Math.max(0, totalEmployees - marked);
    return [
      { key: 'present', label: 'Present', count: presentToday, total: 0, color: '#006837' },
      { key: 'late', label: 'Late', count: lateToday, total: 0, color: '#d97706' },
      { key: 'half_day', label: 'Half Day', count: halfDayToday, total: 0, color: '#0284c7' },
      { key: 'on_leave', label: 'On Leave', count: onLeaveToday, total: 0, color: '#6b7280' },
      { key: 'absent', label: 'Absent', count: absentToday, total: 0, color: '#dc2626' },
      { key: 'unmarked', label: 'Unmarked', count: unmarked, total: 0, color: '#cbd5e1' },
    ].filter((d) => d.count > 0);
  }, [presentToday, lateToday, halfDayToday, onLeaveToday, absentToday, totalEmployees]);

  const rolesDonut = useMemo<DonutDatum[]>(() => {
    const raw = empStats?.by_position;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw
        .map((r, idx) => ({
          key: r.position ?? `role-${idx}`,
          label: r.position ?? 'Staff',
          count: Number(r.count ?? 0),
          total: 0,
          color: ROLE_PALETTE[idx % ROLE_PALETTE.length],
        }))
        .filter((d) => d.count > 0);
    }

    const grouped = new Map<string, number>();
    for (const emp of employees) {
      const label = emp.position?.trim() || 'Staff';
      grouped.set(label, (grouped.get(label) ?? 0) + 1);
    }
    return [...grouped.entries()].map(([label, count], idx) => ({
      key: label,
      label,
      count,
      total: 0,
      color: ROLE_PALETTE[idx % ROLE_PALETTE.length],
    }));
  }, [empStats?.by_position, employees]);

  const tasksDonut = useMemo<DonutDatum[]>(() => {
    return [
      { key: 'completed', label: 'Completed', count: taskCounts.completed, total: 0, color: '#006837' },
      { key: 'in_progress', label: 'In Progress', count: taskCounts.in_progress, total: 0, color: '#0284c7' },
      { key: 'pending', label: 'Pending', count: taskCounts.pending, total: 0, color: '#d97706' },
    ].filter((d) => d.count > 0);
  }, [taskCounts]);

  const activeDonutItems =
    breakdownTab === 'attendance' ? attendanceDonut : breakdownTab === 'roles' ? rolesDonut : tasksDonut;

  const activeDonutEmpty =
    breakdownTab === 'attendance'
      ? 'No employee attendance records for today yet.'
      : breakdownTab === 'roles'
        ? 'No staff members registered yet.'
        : 'No staff tasks assigned yet.';

  const updatedLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
      }).format(lastUpdated),
    [lastUpdated],
  );

  const weekLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-PH', {
        month: 'short',
        day: 'numeric',
      }).format(weekAnchor),
    [weekAnchor],
  );

  return (
    <div className="min-w-0 space-y-3 sm:space-y-6">
      <Seo title="Workforce Overview" path="/manage/workforce" />

      {/* Section 1 — Single-Row Compact Toolbar */}
      <div className="flex items-center gap-2">
        <ScrollStrip fadeFrom="ink-50" className="min-w-0 flex-1" contentClassName="py-0.5">
          <Link
            to="/manage/workforce/team"
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors',
              attendedToday > 0
                ? 'border-brand-green/25 bg-leaf-50 text-brand-green-dark hover:bg-leaf-100'
                : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                attendedToday > 0 ? 'animate-pulse bg-brand-green' : 'bg-ink-300',
              )}
              aria-hidden
            />
            {attendedToday} Present
          </Link>

          <Link
            to="/manage/workforce/team"
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors',
              leaveCounts.pending > 0
                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                leaveCounts.pending > 0 ? 'animate-pulse bg-amber-500' : 'bg-ink-300',
              )}
              aria-hidden
            />
            {leaveCounts.pending} Leave
          </Link>

          <Link
            to="/manage/workforce/inventory"
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors',
              lowStock.length > 0
                ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                lowStock.length > 0 ? 'animate-pulse bg-red-500' : 'bg-ink-300',
              )}
              aria-hidden
            />
            {lowStock.length} Low Stock
          </Link>

          <Link
            to="/manage/workforce/team"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-[11px] font-semibold text-ink-700 hover:bg-ink-50"
          >
            <ClipboardList className="size-3" aria-hidden />
            {taskCounts.open} Tasks
          </Link>
        </ScrollStrip>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={isFetching}
          title={`Last updated ${updatedLabel}`}
          aria-label="Refresh workforce dashboard"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-2.5 text-[11px] font-semibold text-ink-700 shadow-xs transition-colors hover:bg-ink-50 disabled:opacity-60"
        >
          <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin text-brand-green-dark')} aria-hidden />
          <span className="hidden md:inline">Refresh</span>
          <span className="hidden font-normal tabular-nums text-ink-400 sm:inline">{updatedLabel}</span>
        </button>
      </div>

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-2xl bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Section 2 — Compact Symmetric KPI Bento Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:gap-3 xl:grid-cols-4">
        {loadingEmp ? (
          <>
            <Skeleton className="h-24 rounded-2xl sm:rounded-3xl" />
            <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:col-span-3 xl:gap-4">
              <Skeleton className="h-24 rounded-2xl sm:rounded-3xl" />
              <Skeleton className="h-24 rounded-2xl sm:rounded-3xl" />
              <Skeleton className="h-24 rounded-2xl sm:rounded-3xl" />
            </div>
          </>
        ) : (
          <>
            {/* Hero Card — Active Team & Attendance Coverage */}
            <motion.div
              {...cardMotion(0)}
              className="relative min-w-0 overflow-hidden rounded-2xl bg-linear-to-br from-brand-green-dark via-brand-green-dark to-brand-green p-3.5 text-white shadow-soft sm:rounded-3xl sm:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75 sm:text-[11px]">Active Team</p>
                  <p className="mt-0.5 truncate font-display text-2xl font-bold leading-tight tracking-tight tabular-nums">
                    {activeEmployees}
                    <span className="text-sm font-medium text-white/65 sm:text-base"> / {totalEmployees}</span>
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white sm:px-2.5 sm:py-1 sm:text-[11px]">
                  {attendanceRate}% today
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: `${attendanceRate}%` }}
                />
              </div>

              <p className="mt-2 truncate text-[11px] text-white/85">
                {onLeaveCount} on leave · {todayShiftsCount} shift{todayShiftsCount === 1 ? '' : 's'} today
              </p>
            </motion.div>

            {/* 3 Balanced Metric Cards */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:col-span-3 xl:gap-4">
              {/* Weekly Shifts */}
              <motion.div
                {...cardMotion(0.05)}
                className="min-w-0 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft transition-shadow hover:shadow-lift sm:rounded-3xl sm:p-4"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500 sm:text-[11px]">
                    <span className="sm:hidden">Shifts</span>
                    <span className="hidden sm:inline">Weekly Shifts</span>
                  </span>
                  <span className="hidden size-7 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:flex">
                    <CalendarDays className="size-3.5" aria-hidden />
                  </span>
                </div>
                <p className="mt-1.5 font-display text-lg font-bold leading-tight tabular-nums text-brand-black sm:mt-2 sm:text-2xl">
                  {totalWeeklyShifts}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-ink-500 sm:text-xs">
                  {todayShiftsCount} today
                </p>
              </motion.div>

              {/* Pending Leave */}
              <motion.div
                {...cardMotion(0.1)}
                className={cn(
                  'min-w-0 rounded-2xl border p-2.5 shadow-soft transition-shadow hover:shadow-lift sm:rounded-3xl sm:p-4',
                  leaveCounts.pending > 0
                    ? 'border-amber-200 bg-amber-50/40'
                    : 'border-ink-100 bg-white',
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={cn(
                      'truncate text-[10px] font-semibold uppercase tracking-wider sm:text-[11px]',
                      leaveCounts.pending > 0 ? 'text-amber-800' : 'text-ink-500',
                    )}
                  >
                    <span className="sm:hidden">Leave</span>
                    <span className="hidden sm:inline">Pending Leave</span>
                  </span>
                  <span
                    className={cn(
                      'hidden size-7 shrink-0 items-center justify-center rounded-xl sm:flex',
                      leaveCounts.pending > 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-leaf-50 text-brand-green-dark',
                    )}
                  >
                    <Clock className="size-3.5" aria-hidden />
                  </span>
                </div>
                <p
                  className={cn(
                    'mt-1.5 font-display text-lg font-bold leading-tight tabular-nums sm:mt-2 sm:text-2xl',
                    leaveCounts.pending > 0 ? 'text-amber-900' : 'text-brand-black',
                  )}
                >
                  {leaveCounts.pending}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-ink-500 sm:text-xs">
                  <span className="sm:hidden">{leaveCounts.approved} ok · {leaveCounts.all} all</span>
                  <span className="hidden sm:inline">{leaveCounts.approved} approved · {leaveCounts.all} total</span>
                </p>
              </motion.div>

              {/* Inventory Health */}
              <motion.div
                {...cardMotion(0.15)}
                className={cn(
                  'min-w-0 rounded-2xl border p-2.5 shadow-soft transition-shadow hover:shadow-lift sm:rounded-3xl sm:p-4',
                  lowStock.length > 0
                    ? 'border-red-200 bg-red-50/35'
                    : 'border-ink-100 bg-white',
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={cn(
                      'truncate text-[10px] font-semibold uppercase tracking-wider sm:text-[11px]',
                      lowStock.length > 0 ? 'text-red-700' : 'text-ink-500',
                    )}
                  >
                    <span className="sm:hidden">Stock</span>
                    <span className="hidden sm:inline">Inventory Health</span>
                  </span>
                  <span
                    className={cn(
                      'hidden size-7 shrink-0 items-center justify-center rounded-xl sm:flex',
                      lowStock.length > 0
                        ? 'bg-red-100 text-red-700'
                        : 'bg-leaf-50 text-brand-green-dark',
                    )}
                  >
                    {lowStock.length > 0 ? (
                      <AlertTriangle className="size-3.5" aria-hidden />
                    ) : (
                      <ShieldCheck className="size-3.5" aria-hidden />
                    )}
                  </span>
                </div>
                <p
                  className={cn(
                    'mt-1.5 font-display text-lg font-bold leading-tight tabular-nums sm:mt-2 sm:text-2xl',
                    lowStock.length > 0 ? 'text-red-900' : 'text-brand-black',
                  )}
                >
                  {inventoryHealthPct}%
                </p>
                <p className="mt-0.5 truncate text-[10px] text-ink-500 sm:text-xs">
                  {lowStock.length}/{inventoryTotal} low
                </p>
              </motion.div>
            </div>
          </>
        )}
      </div>

      {/* Section 3 — Interactive Visualizations */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Weekly Shift Coverage */}
        <motion.section
          {...cardMotion(0.18)}
          className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-7"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">
                Weekly Shift Coverage
              </h2>
              <p className="text-xs text-ink-500">
                Tap any day to inspect the scheduled roster.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isCurrentWeek && (
                <button
                  type="button"
                  onClick={() => setWeekAnchor(mondayOfWeek(new Date()))}
                  className="h-9 rounded-full border border-brand-green/30 bg-leaf-50 px-3 text-xs font-semibold text-brand-green-dark hover:bg-leaf-100"
                >
                  This Week
                </button>
              )}
              <div className="inline-flex items-center rounded-full border border-ink-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setWeekAnchor((d) => addDays(d, -7))}
                  aria-label="Previous week"
                  className="flex size-8 items-center justify-center rounded-full text-ink-700 hover:bg-ink-50"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <span className="px-2.5 text-xs font-semibold tabular-nums text-brand-black">
                  Week of {weekLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setWeekAnchor((d) => addDays(d, 7))}
                  aria-label="Next week"
                  className="flex size-8 items-center justify-center rounded-full text-ink-700 hover:bg-ink-50"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>

          {loadingSchedule ? (
            <Skeleton className="mt-4 h-44 rounded-2xl" />
          ) : (
            <>
              {/* Interactive 7-day bar selector */}
              <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
                {weekDays.map((day) => {
                  const isSelected = day.iso === selectedDayInfo?.iso;
                  const count = day.shifts.length;
                  const heightPct = count > 0 ? Math.max(18, Math.round((count / maxDayShifts) * 100)) : 6;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => setSelectedDay(day.iso)}
                      onMouseEnter={() => setSelectedDay(day.iso)}
                      aria-label={`${day.fullLabel}: ${count} shift${count === 1 ? '' : 's'}`}
                      className={cn(
                        'group flex min-w-0 flex-col items-center rounded-2xl border p-2 transition-all sm:p-2.5',
                        isSelected
                          ? 'border-brand-green bg-leaf-50/80 shadow-xs'
                          : 'border-transparent bg-ink-50/60 hover:border-ink-200 hover:bg-ink-50',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[10px] font-bold uppercase tracking-wider sm:text-[11px]',
                          isSelected ? 'text-brand-green-dark' : 'text-ink-500',
                        )}
                      >
                        {day.dayName}
                      </span>
                      <span className="mt-0.5 text-[10px] tabular-nums text-ink-400">
                        {day.dayNum}
                      </span>

                      <div className="mt-2 flex h-24 w-full items-end justify-center sm:h-28">
                        <div
                          className={cn(
                            'w-full max-w-8 rounded-t-lg transition-all duration-200',
                            count === 0
                              ? 'bg-ink-200/80'
                              : isSelected
                                ? 'bg-brand-green'
                                : 'bg-brand-green-dark/80 group-hover:bg-brand-green-dark',
                          )}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>

                      <span
                        className={cn(
                          'mt-1.5 text-xs font-bold tabular-nums',
                          count === 0 ? 'text-ink-400' : isSelected ? 'text-brand-green-dark' : 'text-brand-black',
                        )}
                      >
                        {count}
                      </span>
                      {day.isToday && (
                        <span className="mt-0.5 rounded-full bg-brand-black px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
                          Today
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Day Roster */}
              <div className="mt-4 rounded-2xl border border-ink-100 bg-ink-50/60 p-3.5 sm:p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-brand-black sm:text-sm">
                      {selectedDayInfo?.fullLabel}
                      {selectedDayInfo?.isToday ? ' (Today)' : ''}
                    </p>
                    <p className="text-[11px] text-ink-500">
                      {selectedDayInfo?.shifts.length ?? 0} scheduled shift
                      {(selectedDayInfo?.shifts.length ?? 0) === 1 ? '' : 's'}
                    </p>
                  </div>
                  <Link
                    to="/manage/workforce/shifts"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-green-dark hover:underline"
                  >
                    Shift Scheduler <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </div>

                {!selectedDayInfo || selectedDayInfo.shifts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-ink-200 bg-white/70 py-5 text-center text-xs text-ink-500">
                    No shifts scheduled for this day.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {selectedDayInfo.shifts.map((s) => (
                      <div
                        key={s.id}
                        className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-ink-100 bg-white px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-brand-black sm:text-sm">
                            {s.employee?.user?.name ?? `Employee #${s.employee_id}`}
                          </p>
                          <p className="font-mono text-[11px] text-brand-green-dark">
                            {formatShiftTime(s.start_time)} – {formatShiftTime(s.end_time)}
                          </p>
                        </div>
                        {s.position && (
                          <Badge tone="green" className="shrink-0 text-[10px]">
                            {s.position}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </motion.section>

        {/* Workforce Breakdown Donut */}
        <motion.section
          {...cardMotion(0.22)}
          className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-5"
        >
          <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-start">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">
              Workforce Breakdown
            </h2>
            <div className="grid w-full grid-cols-3 rounded-full border border-ink-200 bg-ink-50/60 p-0.5 sm:w-auto lg:w-full">
              {(
                [
                  ['attendance', 'Attendance'],
                  ['roles', 'Roles'],
                  ['tasks', 'Tasks'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBreakdownTab(key)}
                  className={cn(
                    'h-8 rounded-full px-3 text-xs font-semibold transition-colors',
                    breakdownTab === key
                      ? 'bg-brand-green-dark text-white shadow-xs'
                      : 'text-ink-600 hover:text-brand-black',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <InteractiveDonutChart
            items={activeDonutItems}
            emptyText={activeDonutEmpty}
            unitLabel={breakdownTab === 'tasks' ? 'tasks' : 'staff'}
          />
        </motion.section>
      </div>

      {/* Section 4 — Interactive Action Panels */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Leave Approvals */}
        <motion.section
          {...cardMotion(0.26)}
          className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-7"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">
              Leave Approvals
            </h2>
            <Link
              to="/manage/workforce/team"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-green-dark hover:underline"
            >
              All team <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          <ScrollStrip fadeFrom="white" className="mb-3 sm:mb-4" contentClassName="pb-1">
            {LEAVE_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setLeaveFilter(f)}
                className={cn(
                  'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold capitalize transition-colors',
                  leaveFilter === f
                    ? 'bg-brand-black text-white'
                    : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                <span>{f}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                    leaveFilter === f ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                  )}
                >
                  {leaveCounts[f]}
                </span>
              </button>
            ))}
          </ScrollStrip>

          {loadingLeaves ? (
            <Skeleton className="h-44 rounded-2xl" />
          ) : filteredLeaves.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 py-6 text-center text-xs text-ink-500 sm:py-10 sm:text-sm">
              No {leaveFilter === 'all' ? '' : `${leaveFilter} `}leave requests right now.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredLeaves.slice(0, 6).map((l) => (
                <div
                  key={l.id}
                  className="flex min-w-0 flex-col gap-3 rounded-2xl border border-ink-100 bg-ink-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-brand-black">
                        {l.employee?.user?.name ?? `Employee #${l.employee_id ?? l.id}`}
                      </p>
                      <Badge
                        tone={l.status === 'approved' ? 'green' : l.status === 'rejected' ? 'dark' : 'muted'}
                        className="capitalize"
                      >
                        {l.status}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs capitalize text-ink-500">
                      {l.type} · {formatDate(l.start_date)} – {formatDate(l.end_date)}
                    </p>
                    {l.reason && (
                      <p className="mt-1 break-words text-xs text-ink-700">{l.reason}</p>
                    )}
                  </div>

                  {l.status === 'pending' && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        size="sm"
                        loading={busyLeaveId === l.id}
                        onClick={() => void handleLeaveDecision(l.id, 'approved')}
                      >
                        <Check className="size-3.5" aria-hidden /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={busyLeaveId === l.id}
                        onClick={() => void handleLeaveDecision(l.id, 'rejected')}
                        className="border-red-300 text-red-700 hover:bg-red-600 hover:text-white"
                      >
                        <X className="size-3.5" aria-hidden /> Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </motion.section>

        {/* Staff Tasks Tracker */}
        <motion.section
          {...cardMotion(0.3)}
          className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">
              Staff Tasks
            </h2>
            <Link
              to="/manage/workforce/team"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-green-dark hover:underline"
            >
              Manage <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          <ScrollStrip fadeFrom="white" className="mb-3 sm:mb-4" contentClassName="pb-1">
            {TASK_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setTaskFilter(f)}
                className={cn(
                  'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold capitalize transition-colors',
                  taskFilter === f
                    ? 'bg-brand-black text-white'
                    : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                <span>{f.replace('_', ' ')}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                    taskFilter === f ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                  )}
                >
                  {taskCounts[f]}
                </span>
              </button>
            ))}
          </ScrollStrip>

          {loadingTasks ? (
            <Skeleton className="h-44 rounded-2xl" />
          ) : filteredTasks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 py-6 text-center text-xs text-ink-500 sm:py-10 sm:text-sm">
              No {taskFilter.replace('_', ' ')} tasks right now.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.slice(0, 6).map((t) => {
                const assigneeName =
                  (typeof t.assigned_to === 'object' && t.assigned_to !== null
                    ? t.assigned_to.user?.name
                    : undefined) ??
                  t.assignee?.user?.name ??
                  'Unassigned';
                const priorityTone =
                  t.priority === 'high' || t.priority === 'urgent'
                    ? 'dark'
                    : t.priority === 'medium'
                      ? 'green'
                      : 'muted';
                return (
                  <div
                    key={t.id}
                    className="min-w-0 rounded-2xl border border-ink-100 bg-ink-50/60 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-brand-black">
                          {t.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-ink-500">
                          {assigneeName}
                          {t.due_date ? ` · Due ${formatDate(t.due_date)}` : ''}
                        </p>
                      </div>
                      {t.priority && (
                        <Badge tone={priorityTone} className="shrink-0 capitalize">
                          {t.priority}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2.5 flex justify-end">
                      <select
                        value={t.status}
                        disabled={busyTaskId === t.id}
                        aria-label={`Update status for task ${t.title}`}
                        onChange={(e) => void handleTaskStatus(t.id, e.target.value as StaffTask['status'])}
                        className="h-8 rounded-full border border-ink-200 bg-white px-3 text-[11px] font-semibold capitalize text-ink-800 disabled:opacity-50"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.section>
      </div>

      {/* Section 5 — Low Stock Alerts & Quick Actions */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">
              Low Stock Inventory Alerts
            </h2>
            <Link
              to="/manage/workforce/inventory"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-green-dark hover:underline"
            >
              Restock <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          {lowStock.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-brand-green/20 bg-leaf-50 px-4 py-4 text-sm font-medium text-brand-green-dark">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              All inventory items are above their reorder levels.
            </div>
          ) : (
            <div className="space-y-2.5">
              {lowStock.slice(0, 6).map((item) => {
                const ratio = item.reorder_level > 0 ? Math.max(0, Math.min(1, item.quantity / item.reorder_level)) : 0;
                const pct = Math.round(ratio * 100);
                const isCritical = item.quantity <= 0 || ratio < 0.5;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'min-w-0 rounded-2xl border p-3.5',
                      isCritical ? 'border-red-200 bg-red-50/50' : 'border-amber-200 bg-amber-50/60',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-brand-black">{item.name}</p>
                        <p
                          className={cn(
                            'text-[11px] capitalize',
                            isCritical ? 'text-red-700' : 'text-amber-800',
                          )}
                        >
                          {item.type} · Reorder at {item.reorder_level} {item.unit}
                        </p>
                      </div>
                      <Badge tone={isCritical ? 'dark' : 'muted'} className="shrink-0 tabular-nums">
                        {item.quantity} {item.unit}
                      </Badge>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          isCritical ? 'bg-red-500' : 'bg-amber-500',
                        )}
                        style={{ width: `${Math.max(item.quantity > 0 ? 6 : 0, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-4">
          <h2 className="mb-3 font-display text-base font-bold text-brand-black sm:text-lg">
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {[
              { to: '/manage/workforce/shifts', label: 'Shift Scheduler', Icon: CalendarDays },
              { to: '/manage/workforce/team', label: 'Team & Attendance', Icon: Users },
              { to: '/manage/workforce/inventory', label: 'Inventory & Stock', Icon: Boxes },
              { to: '/staff/me', label: 'My Shifts & Clock', Icon: Clock },
            ].map(({ to, label, Icon }) => (
              <Link
                key={to}
                to={to}
                className="flex min-h-[76px] flex-col items-start justify-center gap-2 rounded-2xl border border-ink-100 bg-ink-50/70 p-3 text-xs font-semibold text-brand-black transition-all hover:-translate-y-0.5 hover:border-brand-green/30 hover:bg-leaf-50 hover:text-brand-green-dark"
              >
                <Icon className="size-4 text-brand-green-dark" aria-hidden />
                <span className="leading-tight">{label}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
