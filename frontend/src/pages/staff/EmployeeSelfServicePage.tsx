import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Coffee,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  PlayCircle,
  Plus,
  Send,
  ShieldCheck,
  Timer,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { BaristaSensoryReference } from '@/components/flavor-wheel/BaristaSensoryReference';
import { POS_QUEUE_EVENT } from '@/components/layout/StaffLayout';
import { AppUpdatesCard } from '@/components/pwa/AppUpdatesCard';
import { readPosQueue } from '@/lib/posOfflineQueue';
import { WebPushToggle } from '@/components/pwa/WebPushToggle';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { BARISTA_CAREER, COMPANY_GUIDE_RULES, QUICK_SHIFT_REMINDERS } from '@/data/brandStory';
import {
  useClockIn,
  useClockOut,
  useCreateLeaveRequest,
  useMyAttendance,
  useMyLeaveRequests,
  useMyShifts,
  useMyTasks,
  useUpdateMyTask,
} from '@/lib/staffQueries';
import { errorMessage, validationErrors } from '@/lib/api';
import {
  ARBITER_SHOP_COORDS,
  DEFAULT_CLOCK_IN_RADIUS_METERS,
  formatDistance,
  haversineDistanceMeters,
  requestCurrentPosition,
} from '@/lib/geofence';
import { cn, formatDate } from '@/lib/utils';
import type { LeaveRequestItem, StaffTask } from '@/types/api';

function formatClock(now: Date) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);
}

function formatManilaDate(now: Date) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  }).format(now);
}

function formatIsoTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }).format(d);
}

function formatShiftTime(raw: string) {
  if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? raw
    : d.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Manila' });
}

function daySpan(start: string, end: string) {
  const s = new Date(`${start.slice(0, 10)}T00:00:00`);
  const e = new Date(`${end.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1);
}

const LEAVE_TYPES: Array<{ id: LeaveRequestItem['type']; label: string }> = [
  { id: 'vacation', label: 'Vacation' },
  { id: 'sick', label: 'Sick' },
  { id: 'personal', label: 'Personal' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'bereavement', label: 'Bereavement' },
];

type SectionView = 'all' | 'tasks' | 'shifts' | 'leave' | 'guide';
type TaskFilter = 'all' | 'pending' | 'in_progress' | 'completed';

export default function EmployeeSelfServicePage() {
  const { data: attendance, isLoading: loadingAtt } = useMyAttendance();
  const clockIn = useClockIn();
  const clockOut = useClockOut();
  const { data: shifts = [], isLoading: loadingShifts } = useMyShifts();
  const { data: tasks = [], isLoading: loadingTasks } = useMyTasks();
  const updateTask = useUpdateMyTask();
  const { data: leaves = [], isLoading: loadingLeaves } = useMyLeaveRequests();
  const createLeave = useCreateLeaveRequest();

  const [now, setNow] = useState(() => new Date());
  const [queuedPosCount, setQueuedPosCount] = useState(() => readPosQueue().length);
  const [attError, setAttError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationCheck, setLocationCheck] = useState<{
    distanceMeters: number;
    withinRange: boolean;
    accuracy: number;
  } | null>(null);
  const [view, setView] = useState<SectionView>('all');
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all');
  const [showRoleRef, setShowRoleRef] = useState(false);

  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    type: 'vacation' as LeaveRequestItem['type'],
    start_date: todayIso,
    end_date: todayIso,
    reason: '',
  });
  const [leaveErr, setLeaveErr] = useState<string | null>(null);
  const [leaveSuccess, setLeaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const syncQueued = () => setQueuedPosCount(readPosQueue().length);
    window.addEventListener(POS_QUEUE_EVENT, syncQueued);
    return () => window.removeEventListener(POS_QUEUE_EVENT, syncQueued);
  }, []);

  const todayRecord = attendance?.today;
  const isClockedIn = Boolean(todayRecord?.clock_in);
  const isClockedOut = Boolean(todayRecord?.clock_out);
  const geofence = attendance?.geofence ?? {
    enabled: true,
    shop_name: 'Arbiter Coffee Shop',
    shop_latitude: ARBITER_SHOP_COORDS.latitude,
    shop_longitude: ARBITER_SHOP_COORDS.longitude,
    radius_meters: DEFAULT_CLOCK_IN_RADIUS_METERS,
  };
  const radiusLabel = formatDistance(geofence.radius_meters);

  const taskCounts = useMemo(() => {
    const pending = tasks.filter((t) => t.status === 'pending').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const pct = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;
    return { pending, inProgress, completed, pct };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'all') return tasks;
    return tasks.filter((t) => t.status === taskFilter);
  }, [tasks, taskFilter]);

  const leaveCounts = useMemo(() => {
    const pending = leaves.filter((l) => l.status === 'pending').length;
    const approved = leaves.filter((l) => l.status === 'approved').length;
    return { pending, approved };
  }, [leaves]);

  const checkMyLocation = async () => {
    setAttError(null);
    setLocating(true);
    try {
      const coords = await requestCurrentPosition();
      const distanceMeters = Math.round(
        haversineDistanceMeters(
          coords.latitude,
          coords.longitude,
          geofence.shop_latitude,
          geofence.shop_longitude,
        ),
      );
      setLocationCheck({
        distanceMeters,
        withinRange: !geofence.enabled || distanceMeters <= geofence.radius_meters,
        accuracy: coords.accuracy,
      });
    } catch (err) {
      setLocationCheck(null);
      setAttError(err instanceof Error ? err.message : 'Unable to verify your location.');
    } finally {
      setLocating(false);
    }
  };

  const handleClockAction = async () => {
    setAttError(null);
    try {
      if (!isClockedIn) {
        setLocating(true);
        const coords = await requestCurrentPosition();
        setLocating(false);
        const distanceMeters = Math.round(
          haversineDistanceMeters(
            coords.latitude,
            coords.longitude,
            geofence.shop_latitude,
            geofence.shop_longitude,
          ),
        );
        setLocationCheck({
          distanceMeters,
          withinRange: !geofence.enabled || distanceMeters <= geofence.radius_meters,
          accuracy: coords.accuracy,
        });
        await clockIn.mutateAsync(coords);
      } else if (!isClockedOut) {
        await clockOut.mutateAsync();
      }
    } catch (err) {
      setLocating(false);
      setAttError(
        err instanceof Error && !('response' in err)
          ? err.message
          : errorMessage(err),
      );
    }
  };

  const setTaskStatus = (task: StaffTask, next: StaffTask['status']) => {
    if (task.status === next) return;
    updateTask.mutate({ id: task.id, status: next });
  };

  const cycleTaskStatus = (task: StaffTask) => {
    const next: StaffTask['status'] =
      task.status === 'pending' ? 'in_progress' : task.status === 'in_progress' ? 'completed' : 'pending';
    updateTask.mutate({ id: task.id, status: next });
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveErr(null);
    setLeaveSuccess(null);
    if (!leaveForm.reason.trim()) {
      setLeaveErr('Please enter a reason for your leave request.');
      return;
    }
    try {
      await createLeave.mutateAsync({ ...leaveForm, reason: leaveForm.reason.trim() });
      setLeaveSuccess('Leave request submitted for manager review.');
      setShowLeaveForm(false);
      setLeaveForm((f) => ({ ...f, reason: '' }));
    } catch (err) {
      const fields = validationErrors(err);
      setLeaveErr(Object.values(fields)[0] ?? errorMessage(err));
    }
  };

  const showTasks = view === 'all' || view === 'tasks';
  const showShifts = view === 'all' || view === 'shifts';
  const showLeave = view === 'all' || view === 'leave';
  const showGuide = view === 'guide';

  return (
    <div className="container-page max-w-6xl space-y-3.5 py-3.5 sm:space-y-6 sm:py-6">
      <Seo title="My Shift & Tasks" path="/staff/me" />

      {/* Attendance Clock Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-linear-to-br from-brand-green-dark via-[#0a3c20] to-brand-black p-3.5 shadow-soft sm:rounded-3xl sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-brand-green/20 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-3.5 sm:flex-row sm:items-center sm:gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70 sm:text-[11px]">
                Time & Attendance · {formatManilaDate(now)}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                  isClockedOut
                    ? 'bg-white/10 text-white/80 ring-white/20'
                    : isClockedIn
                      ? 'bg-emerald-400/20 text-emerald-200 ring-emerald-300/35'
                      : 'bg-amber-400/15 text-amber-200 ring-amber-300/30',
                )}
              >
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    isClockedOut
                      ? 'bg-white/60'
                      : isClockedIn
                        ? 'animate-pulse bg-emerald-300'
                        : 'bg-amber-300',
                  )}
                />
                {loadingAtt ? 'Syncing' : isClockedOut ? 'Shift Complete' : isClockedIn ? 'On Shift' : 'Off Duty'}
              </span>
            </div>

            <p className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-white tabular-nums sm:mt-2 sm:text-5xl">
              {formatClock(now)}
            </p>
            <p className="mt-1 text-xs text-white/75 sm:mt-1.5 sm:text-sm">
              {loadingAtt
                ? 'Checking today’s attendance...'
                : isClockedOut
                  ? `In ${formatIsoTime(todayRecord?.clock_in)} · Out ${formatIsoTime(todayRecord?.clock_out)}`
                  : isClockedIn
                    ? `Clocked in at ${formatIsoTime(todayRecord?.clock_in)}`
                    : `Tap Clock In when you arrive within ${radiusLabel} of ${geofence.shop_name}.`}
            </p>

            {/* Geofence status pill */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {isClockedIn && todayRecord?.clock_in_distance_meters != null ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-300/30">
                  <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
                  GPS verified · {formatDistance(todayRecord.clock_in_distance_meters)} from shop
                </span>
              ) : !isClockedIn && geofence.enabled ? (
                <>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
                      locationCheck
                        ? locationCheck.withinRange
                          ? 'bg-emerald-400/15 text-emerald-200 ring-emerald-300/30'
                          : 'bg-amber-400/20 text-amber-100 ring-amber-300/35'
                        : 'bg-white/10 text-white/80 ring-white/15',
                    )}
                  >
                    <MapPin className="size-3.5 shrink-0" aria-hidden />
                    {locationCheck
                      ? locationCheck.withinRange
                        ? `Within range · ${formatDistance(locationCheck.distanceMeters)} from shop`
                        : `Outside ${radiusLabel} · ${formatDistance(locationCheck.distanceMeters)} away`
                      : `${radiusLabel} vicinity required · ${geofence.shop_name}`}
                  </span>
                  <button
                    type="button"
                    disabled={locating || clockIn.isPending}
                    onClick={() => void checkMyLocation()}
                    className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white/90 transition-colors hover:bg-white/15 disabled:opacity-50"
                  >
                    <LocateFixed className={cn('size-3', locating && 'animate-pulse')} aria-hidden />
                    {locating ? 'Locating...' : 'Check GPS'}
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <Button
            size="lg"
            variant={isClockedIn && !isClockedOut ? 'light' : 'primary'}
            disabled={isClockedOut || loadingAtt}
            loading={locating || clockIn.isPending || clockOut.isPending}
            onClick={() => void handleClockAction()}
            className="w-full shrink-0 sm:w-auto"
          >
            {isClockedOut ? (
              <>
                <CheckCircle2 className="size-4" /> Shift Completed
              </>
            ) : isClockedIn ? (
              <>
                <LogOut className="size-4" /> Clock Out
              </>
            ) : locating ? (
              'Verifying Location...'
            ) : (
              <>
                <LogIn className="size-4" /> Clock In
              </>
            )}
          </Button>
        </div>

        {attError && (
          <p role="alert" className="relative mt-4 rounded-xl border border-red-400/30 bg-red-500/20 px-4 py-2.5 text-sm text-red-100">
            {attError}
          </p>
        )}

        {isClockedIn && !isClockedOut && queuedPosCount > 0 && (
          <p
            role="status"
            className="relative mt-4 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-2.5 text-xs font-medium text-amber-100 sm:text-sm"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
            <span>
              <strong>{queuedPosCount} offline POS order{queuedPosCount === 1 ? '' : 's'}</strong> haven’t synced yet — open POS while online to sync before clocking out.
            </span>
          </p>
        )}

        {attendance?.stats && (
          <dl className="relative mt-6 grid grid-cols-2 gap-2.5 border-t border-white/15 pt-5 sm:grid-cols-4 sm:gap-3">
            {[
              { label: 'Present', sub: 'This month', val: attendance.stats.present, Icon: UserCheck },
              { label: 'Late', sub: 'Check-ins', val: attendance.stats.late, Icon: Clock },
              { label: 'Absent', sub: 'Days missed', val: attendance.stats.absent, Icon: Calendar },
              { label: 'Hours', sub: 'Logged total', val: `${attendance.stats.total_hours}h`, Icon: Timer },
            ].map(({ label, sub, val, Icon }) => (
              <div
                key={label}
                className="rounded-2xl border border-white/10 bg-white/6 p-3 backdrop-blur-xs sm:p-4"
              >
                <div className="flex items-center justify-between gap-2 text-white/65">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider">{label}</dt>
                  <Icon className="size-3.5 text-emerald-300" aria-hidden />
                </div>
                <dd className="mt-1.5 text-2xl font-bold text-white tabular-nums">{val}</dd>
                <p className="text-[11px] text-white/50">{sub}</p>
              </div>
            ))}
          </dl>
        )}
      </section>

      {/* Section Filter Pills (handy on mobile, subtle on desktop) */}
      <ScrollStrip fadeFrom="dark" role="tablist" aria-label="Workspace sections" contentClassName="gap-2 pb-1">
        {(
          [
            { id: 'all', label: 'Overview', count: null },
            { id: 'tasks', label: 'Tasks', count: taskCounts.pending + taskCounts.inProgress },
            { id: 'shifts', label: 'Shifts', count: shifts.length },
            { id: 'leave', label: 'Leave', count: leaveCounts.pending },
            { id: 'guide', label: 'Company Guide', count: COMPANY_GUIDE_RULES.length },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={view === tab.id}
            onClick={() => setView(tab.id)}
            className={cn(
              'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors sm:text-sm',
              view === tab.id
                ? 'border-brand-green bg-brand-green text-white'
                : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white',
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== null && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  view === tab.id ? 'bg-white/20 text-white' : 'bg-white/10 text-white/70',
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </ScrollStrip>

      {/* Tasks + Shifts Grid */}
      {(showTasks || showShifts) && (
        <div className={cn('grid gap-3.5 sm:gap-6', showTasks && showShifts ? 'lg:grid-cols-2' : 'grid-cols-1')}>
          {/* Tasks */}
          {showTasks && (
            <section className="rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-brand-green/20 text-brand-green sm:size-9">
                    <ClipboardList className="size-4" aria-hidden />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold sm:text-2xl">My Tasks</h2>
                    <p className="text-xs text-white/55">
                      {tasks.length === 0
                        ? 'Nothing assigned'
                        : `${taskCounts.completed} of ${tasks.length} done (${taskCounts.pct}%)`}
                    </p>
                  </div>
                </div>
                {tasks.length > 0 && (
                  <div className="flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-[11px] font-semibold text-emerald-300 tabular-nums">
                    <TrendingUp className="size-3.5" aria-hidden /> {taskCounts.pct}%
                  </div>
                )}
              </div>

              {tasks.length > 0 && (
                <>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-brand-green transition-all duration-300"
                      style={{ width: `${taskCounts.pct}%` }}
                    />
                  </div>
                  <ScrollStrip fadeFrom="dark" className="mt-4" contentClassName="pb-1">
                    {(
                      [
                        { id: 'all', label: 'All', count: tasks.length },
                        { id: 'pending', label: 'Pending', count: taskCounts.pending },
                        { id: 'in_progress', label: 'Active', count: taskCounts.inProgress },
                        { id: 'completed', label: 'Done', count: taskCounts.completed },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTaskFilter(f.id)}
                        className={cn(
                          'shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors',
                          taskFilter === f.id
                            ? 'bg-white text-brand-black'
                            : 'bg-white/8 text-white/65 hover:bg-white/15 hover:text-white',
                        )}
                      >
                        {f.label} ({f.count})
                      </button>
                    ))}
                  </ScrollStrip>
                </>
              )}

              <div className="mt-4 space-y-2.5">
                {loadingTasks ? (
                  <>
                    <Skeleton className="h-20 rounded-2xl bg-white/10" />
                    <Skeleton className="h-20 rounded-2xl bg-white/10" />
                  </>
                ) : filteredTasks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 py-6 text-center text-xs text-white/55 sm:py-10 sm:text-sm">
                    {tasks.length === 0 ? 'No tasks assigned right now.' : 'No tasks match this filter.'}
                  </div>
                ) : (
                  filteredTasks.map((task) => (
                    <div
                      key={task.id}
                      className={cn(
                        'rounded-2xl border p-3 transition-colors sm:p-4',
                        task.status === 'completed'
                          ? 'border-brand-green/25 bg-brand-green/8'
                          : task.status === 'in_progress'
                            ? 'border-amber-400/25 bg-brand-black'
                            : 'border-white/10 bg-brand-black',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => cycleTaskStatus(task)}
                          disabled={updateTask.isPending}
                          className="min-w-0 flex-1 text-left"
                          title="Tap to cycle status"
                        >
                          <p
                            className={cn(
                              'font-semibold leading-snug',
                              task.status === 'completed' ? 'text-white/55 line-through' : 'text-white',
                            )}
                          >
                            {task.title}
                          </p>
                          {task.description && (
                            <p className="mt-1 text-xs leading-relaxed text-white/60">{task.description}</p>
                          )}
                          {task.due_date && (
                            <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-white/50">
                              <Clock className="size-3" aria-hidden /> Due {formatDate(task.due_date)}
                            </p>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={updateTask.isPending}
                          onClick={() => cycleTaskStatus(task)}
                          className={cn(
                            'inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold capitalize transition-colors',
                            task.status === 'completed'
                              ? 'bg-brand-green text-white'
                              : task.status === 'in_progress'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-white/10 text-white/80 hover:bg-white/20',
                          )}
                        >
                          {task.status === 'completed' ? (
                            <CheckCircle2 className="size-3.5" aria-hidden />
                          ) : task.status === 'in_progress' ? (
                            <PlayCircle className="size-3.5" aria-hidden />
                          ) : null}
                          {task.status.replace('_', ' ')}
                        </button>
                      </div>

                      {/* Quick direct status actions on mobile/touch */}
                      <div className="mt-3 flex items-center gap-1.5 border-t border-white/8 pt-2.5">
                        {(['pending', 'in_progress', 'completed'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={updateTask.isPending}
                            onClick={() => setTaskStatus(task, st)}
                            className={cn(
                              'flex-1 rounded-lg py-1 text-[11px] font-semibold capitalize transition-colors',
                              task.status === st
                                ? st === 'completed'
                                  ? 'bg-brand-green/25 text-emerald-200'
                                  : st === 'in_progress'
                                    ? 'bg-amber-500/20 text-amber-200'
                                    : 'bg-white/15 text-white'
                                : 'text-white/45 hover:bg-white/8 hover:text-white/80',
                            )}
                          >
                            {st === 'in_progress' ? 'Working' : st === 'completed' ? 'Done' : 'To Do'}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* Shifts */}
          {showShifts && (
            <section className="rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-6">
              <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-brand-green/20 text-brand-green sm:size-9">
                    <Calendar className="size-4" aria-hidden />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-bold sm:text-2xl">My Shifts</h2>
                    <p className="text-xs text-white/55">Upcoming schedule (Manila time)</p>
                  </div>
                </div>
                {shifts.length > 0 && (
                  <Badge tone="light" className="tabular-nums">
                    {shifts.length} upcoming
                  </Badge>
                )}
              </div>

              <div className="mt-3 space-y-2 sm:mt-4 sm:space-y-2.5">
                {loadingShifts ? (
                  <>
                    <Skeleton className="h-20 rounded-2xl bg-white/10" />
                    <Skeleton className="h-20 rounded-2xl bg-white/10" />
                  </>
                ) : shifts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-white/15 py-6 text-center text-xs text-white/55 sm:py-10 sm:text-sm">
                    <Coffee className="mx-auto mb-2 size-6 text-white/30" aria-hidden />
                    No shifts scheduled yet.
                  </div>
                ) : (
                  shifts.slice(0, 10).map((shift) => {
                    const isToday = shift.date.slice(0, 10) === todayIso;
                    return (
                      <div
                        key={shift.id}
                        className={cn(
                          'flex items-center justify-between gap-3 rounded-2xl border p-3 transition-colors sm:p-4',
                          isToday
                            ? 'border-brand-green/50 bg-brand-green/12'
                            : 'border-white/10 bg-brand-black',
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-white">{formatDate(shift.date)}</p>
                            {isToday && (
                              <span className="rounded-full bg-brand-green px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                                Today
                              </span>
                            )}
                          </div>
                          <p className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-white/8 px-2.5 py-1 text-xs font-medium text-white/80 tabular-nums">
                            <Clock className="size-3.5 text-brand-green" aria-hidden />
                            {formatShiftTime(shift.start_time)} – {formatShiftTime(shift.end_time)}
                          </p>
                        </div>
                        {(shift.position || shift.role) && (
                          <Badge tone={isToday ? 'green' : 'light'} className="shrink-0 capitalize">
                            {shift.position ?? shift.role}
                          </Badge>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Web Push Alerts */}
      <WebPushToggle variant="dark" />

      {/* App Updates */}
      <AppUpdatesCard variant="dark" />

      {/* Leave Requests */}
      {showLeave && (
        <section className="rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold sm:text-2xl">Leave Requests</h2>
                {leaveCounts.pending > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 sm:px-2.5 sm:text-[11px]">
                    {leaveCounts.pending} pending
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-white/60 sm:text-sm">
                Submit time-off requests or check approval status.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setShowLeaveForm(true);
                setLeaveErr(null);
              }}
            >
              <Plus className="size-4" aria-hidden /> Request Leave
            </Button>
          </div>

          {leaveSuccess && (
            <p
              role="status"
              className="mt-3 flex items-center gap-2 rounded-xl border border-brand-green/30 bg-brand-green/15 px-3.5 py-2 text-xs text-emerald-200 sm:mt-4 sm:px-4 sm:py-2.5 sm:text-sm"
            >
              <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {leaveSuccess}
            </p>
          )}

          <div className="mt-3.5 space-y-2 sm:mt-5 sm:space-y-2.5">
            {loadingLeaves ? (
              <Skeleton className="h-24 rounded-2xl bg-white/10" />
            ) : leaves.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 py-8 text-center text-sm text-white/55">
                No leave requests submitted.
              </div>
            ) : (
              leaves.map((l) => {
                const days = daySpan(l.start_date, l.end_date);
                return (
                  <div
                    key={l.id}
                    className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/10 bg-brand-black p-4 text-sm sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold capitalize text-white">{l.type}</p>
                        <span className="rounded-full bg-white/8 px-2 py-0.5 text-[11px] font-medium text-white/65 tabular-nums">
                          {days} {days === 1 ? 'day' : 'days'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-white/70">
                        {formatDate(l.start_date)} – {formatDate(l.end_date)}
                      </p>
                      <p className="mt-1 text-xs text-white/55">{l.reason}</p>
                    </div>
                    <Badge
                      tone={l.status === 'approved' ? 'green' : l.status === 'rejected' ? 'dark' : 'light'}
                      className="w-fit shrink-0 capitalize"
                    >
                      {l.status}
                    </Badge>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {showGuide && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 sm:rounded-3xl sm:p-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-amber-200 sm:text-xl">
              <AlertTriangle className="size-4.5 text-amber-400" aria-hidden />
              Daily Shift Quick Reminders
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {QUICK_SHIFT_REMINDERS.map((r) => (
                <div key={r.label} className="rounded-2xl border border-amber-300/20 bg-brand-black/50 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">{r.label}</p>
                  <p className="mt-1 text-xs leading-snug text-white/80">{r.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-white/10 pb-3">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-green/20 text-brand-green">
                <BookOpen className="size-4.5" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-white sm:text-2xl">Company Guide &amp; Bar SOP</h2>
                <p className="text-xs text-white/60">Official 11 operational standards for all Arbiter Coffee Shop team members.</p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {COMPANY_GUIDE_RULES.map((rule) => (
                <article key={rule.num} className="rounded-2xl border border-white/10 bg-brand-black/60 p-3.5 sm:p-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-xs font-bold text-white tabular-nums">
                      {rule.num}
                    </span>
                    <h3 className="font-display text-sm font-bold text-white sm:text-base">{rule.title}</h3>
                  </div>
                  <ul className="mt-2.5 space-y-1.5 pl-1 text-xs leading-relaxed text-white/75">
                    {rule.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <span className="mt-1.5 size-1 shrink-0 rounded-full bg-brand-green" aria-hidden />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>

          <BaristaSensoryReference />

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-5">
            <button
              type="button"
              onClick={() => setShowRoleRef((v) => !v)}
              aria-expanded={showRoleRef}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div>
                <p className="font-display text-base font-bold text-white sm:text-lg">Barista Role &amp; Responsibilities</p>
                <p className="text-xs text-white/55">Reference handbook from the official Barista Job Description.</p>
              </div>
              {showRoleRef ? <ChevronUp className="size-4 text-white/70" /> : <ChevronDown className="size-4 text-white/70" />}
            </button>
            {showRoleRef && (
              <div className="mt-4 grid gap-4 border-t border-white/10 pt-4 md:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Responsibilities</p>
                  <ul className="mt-2 space-y-1.5 text-xs text-white/75">
                    {BARISTA_CAREER.responsibilities.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Requirements</p>
                  <ul className="mt-2 space-y-1.5 text-xs text-white/75">
                    {BARISTA_CAREER.requirements.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <Modal
        open={showLeaveForm}
        onClose={() => { setShowLeaveForm(false); setLeaveErr(null); }}
        title="Request Leave"
        busy={createLeave.isPending}
        asForm
        onSubmit={handleLeaveSubmit}
        maxWidthClass="sm:max-w-md"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={createLeave.isPending} onClick={() => setShowLeaveForm(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={createLeave.isPending}>
              <Send className="size-3.5" aria-hidden /> Submit Request
            </Button>
          </>
        }
      >
        {leaveErr && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
            {leaveErr}
          </p>
        )}

        <div>
          <p className="mb-1.5 text-xs font-medium text-ink-700">Leave Type</p>
          <div className="flex flex-wrap gap-1.5">
            {LEAVE_TYPES.map((lt) => (
              <button
                key={lt.id}
                type="button"
                onClick={() => setLeaveForm((f) => ({ ...f, type: lt.id }))}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  leaveForm.type === lt.id
                    ? 'border-brand-green-dark bg-brand-green-dark text-white'
                    : 'border-ink-200 bg-ink-50 text-ink-700 hover:bg-leaf-50',
                )}
              >
                {lt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Start Date" required>
            {(p) => (
              <Input
                {...p}
                type="date"
                min={todayIso}
                value={leaveForm.start_date}
                onChange={(e) =>
                  setLeaveForm((f) => ({
                    ...f,
                    start_date: e.target.value,
                    end_date: f.end_date < e.target.value ? e.target.value : f.end_date,
                  }))
                }
              />
            )}
          </Field>
          <Field label="End Date" required>
            {(p) => (
              <Input
                {...p}
                type="date"
                min={leaveForm.start_date}
                value={leaveForm.end_date}
                onChange={(e) => setLeaveForm((f) => ({ ...f, end_date: e.target.value }))}
              />
            )}
          </Field>
        </div>

        <Field
          label={`Reason (${daySpan(leaveForm.start_date, leaveForm.end_date)} ${daySpan(leaveForm.start_date, leaveForm.end_date) === 1 ? 'day' : 'days'})`}
          required
        >
          {(p) => (
            <Textarea
              {...p}
              required
              maxLength={1000}
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Brief details for your manager..."
            />
          )}
        </Field>
      </Modal>
    </div>
  );
}
