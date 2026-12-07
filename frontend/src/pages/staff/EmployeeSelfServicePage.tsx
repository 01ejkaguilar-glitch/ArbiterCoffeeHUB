import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, ClipboardList, Clock, LogIn, LogOut, Plus, Send } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { WebPushToggle } from '@/components/pwa/WebPushToggle';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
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

function formatIsoTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', { hour: 'numeric', minute: '2-digit' }).format(d);
}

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
  const [attError, setAttError] = useState<string | null>(null);

  const todayIso = new Date().toLocaleDateString('en-CA');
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

  const todayRecord = attendance?.today;
  const isClockedIn = Boolean(todayRecord?.clock_in);
  const isClockedOut = Boolean(todayRecord?.clock_out);

  const handleClockAction = async () => {
    setAttError(null);
    try {
      if (!isClockedIn) await clockIn.mutateAsync();
      else if (!isClockedOut) await clockOut.mutateAsync();
    } catch (err) {
      setAttError(errorMessage(err));
    }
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
      setLeaveSuccess('Leave request submitted.');
      setShowLeaveForm(false);
      setLeaveForm((f) => ({ ...f, reason: '' }));
    } catch (err) {
      const fields = validationErrors(err);
      setLeaveErr(Object.values(fields)[0] ?? errorMessage(err));
    }
  };

  return (
    <div className="container-page max-w-5xl space-y-6 py-6">
      <Seo title="My Shift & Tasks" path="/staff/me" />

      {/* Attendance Clock Card */}
      <section className="rounded-3xl border border-white/10 bg-linear-to-br from-brand-green-dark to-brand-black p-6 shadow-soft sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">Time & Attendance (Manila)</p>
            <p className="mt-2 font-mono text-4xl font-bold text-white sm:text-5xl">{formatClock(now)}</p>
            <p className="mt-2 text-sm text-white/80">
              {loadingAtt
                ? 'Checking today’s attendance...'
                : isClockedOut
                  ? `Clocked in ${formatIsoTime(todayRecord?.clock_in)} · Out ${formatIsoTime(todayRecord?.clock_out)}`
                  : isClockedIn
                    ? `On shift since ${formatIsoTime(todayRecord?.clock_in)}`
                    : 'Not clocked in yet today'}
            </p>
          </div>

          <Button
            size="lg"
            variant={isClockedIn && !isClockedOut ? 'light' : 'primary'}
            disabled={isClockedOut || loadingAtt}
            loading={clockIn.isPending || clockOut.isPending}
            onClick={() => void handleClockAction()}
          >
            {isClockedOut ? (
              <><CheckCircle2 className="size-4" /> Shift Completed</>
            ) : isClockedIn ? (
              <><LogOut className="size-4" /> Clock Out</>
            ) : (
              <><LogIn className="size-4" /> Clock In</>
            )}
          </Button>
        </div>

        {attError && (
          <p role="alert" className="mt-4 rounded-xl bg-red-500/20 px-4 py-2.5 text-sm text-red-200">{attError}</p>
        )}

        {attendance?.stats && (
          <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-white/15 pt-5 sm:grid-cols-4">
            {[
              ['Present (Month)', attendance.stats.present],
              ['Late', attendance.stats.late],
              ['Absent', attendance.stats.absent],
              ['Hours Worked', `${attendance.stats.total_hours}h`],
            ].map(([label, val]) => (
              <div key={String(label)}>
                <dt className="text-xs text-white/60">{label}</dt>
                <dd className="mt-0.5 text-xl font-bold text-white">{val}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Tasks */}
        <section className="rounded-3xl border border-white/10 bg-white/5 p-6">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="size-5 text-brand-green" aria-hidden />
            <h2 className="font-display text-2xl font-bold">My Tasks</h2>
          </div>

          <div className="mt-4 space-y-2.5">
            {loadingTasks ? (
              <Skeleton className="h-28 rounded-2xl bg-white/10" />
            ) : tasks.length === 0 ? (
              <p className="py-8 text-center text-sm text-white/55">No tasks assigned right now.</p>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="flex items-start justify-between gap-3 rounded-2xl border border-white/10 bg-brand-black p-4">
                  <div>
                    <p className={cn('font-semibold', task.status === 'completed' && 'line-through text-white/50')}>
                      {task.title}
                    </p>
                    {task.description && <p className="mt-1 text-xs text-white/60">{task.description}</p>}
                    {task.due_date && (
                      <p className="mt-1.5 text-[11px] text-white/50">Due {formatDate(task.due_date)}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={updateTask.isPending}
                    onClick={() => cycleTaskStatus(task)}
                    className={cn(
                      'h-9 shrink-0 rounded-full px-3 text-xs font-semibold capitalize transition-colors',
                      task.status === 'completed'
                        ? 'bg-brand-green text-white'
                        : task.status === 'in_progress'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-white/10 text-white/80 hover:bg-white/20',
                    )}
                  >
                    {task.status.replace('_', ' ')}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Shifts */}
        <section className="rounded-3xl border border-white/10 bg-white/5 p-6">
          <div className="flex items-center gap-2.5">
            <Calendar className="size-5 text-brand-green" aria-hidden />
            <h2 className="font-display text-2xl font-bold">My Shifts</h2>
          </div>

          <div className="mt-4 space-y-2.5">
            {loadingShifts ? (
              <Skeleton className="h-28 rounded-2xl bg-white/10" />
            ) : shifts.length === 0 ? (
              <p className="py-8 text-center text-sm text-white/55">No shifts scheduled yet.</p>
            ) : (
              shifts.slice(0, 8).map((shift) => (
                <div key={shift.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-brand-black p-4">
                  <div>
                    <p className="font-semibold text-white">{formatDate(shift.date)}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/65">
                      <Clock className="size-3.5 text-brand-green" aria-hidden />
                      {(() => {
                        const fmt = (raw: string) => {
                          if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
                          const d = new Date(raw);
                          return Number.isNaN(d.getTime())
                            ? raw
                            : d.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Manila' });
                        };
                        return `${fmt(shift.start_time)} – ${fmt(shift.end_time)}`;
                      })()}
                    </p>
                  </div>
                  {(shift.position || shift.role) && (
                    <Badge tone="light" className="capitalize">{shift.position ?? shift.role}</Badge>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Leave Requests */}
      <WebPushToggle variant="dark" />

      <section className="rounded-3xl border border-white/10 bg-white/5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold">Leave Requests</h2>
            <p className="text-sm text-white/60">Submit time-off requests or check approval status.</p>
          </div>
          <Button size="sm" onClick={() => setShowLeaveForm((v) => !v)}>
            <Plus className="size-4" aria-hidden /> {showLeaveForm ? 'Cancel' : 'Request Leave'}
          </Button>
        </div>

        {leaveSuccess && (
          <p role="status" className="mt-4 rounded-xl bg-brand-green/20 px-4 py-2.5 text-sm text-brand-green">{leaveSuccess}</p>
        )}

        {showLeaveForm && (
          <form onSubmit={handleLeaveSubmit} className="mt-5 space-y-4 rounded-2xl border border-white/15 bg-brand-black p-5">
            {leaveErr && <p role="alert" className="text-sm text-red-300">{leaveErr}</p>}
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-white/75">Type</label>
                <select
                  value={leaveForm.type}
                  onChange={(e) => setLeaveForm((f) => ({ ...f, type: e.target.value as LeaveRequestItem['type'] }))}
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white"
                >
                  <option value="vacation" className="bg-brand-black">Vacation</option>
                  <option value="sick" className="bg-brand-black">Sick</option>
                  <option value="personal" className="bg-brand-black">Personal</option>
                  <option value="emergency" className="bg-brand-black">Emergency</option>
                  <option value="bereavement" className="bg-brand-black">Bereavement</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-white/75">Start Date</label>
                <input
                  type="date"
                  min={todayIso}
                  value={leaveForm.start_date}
                  onChange={(e) => setLeaveForm((f) => ({ ...f, start_date: e.target.value }))}
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-white/75">End Date</label>
                <input
                  type="date"
                  min={leaveForm.start_date}
                  value={leaveForm.end_date}
                  onChange={(e) => setLeaveForm((f) => ({ ...f, end_date: e.target.value }))}
                  className="h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-white/75">Reason</label>
              <textarea
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
                maxLength={1000}
                placeholder="Brief details for your manager..."
                className="min-h-24 w-full rounded-xl border border-white/15 bg-white/5 p-3 text-sm text-white placeholder:text-white/40"
              />
            </div>
            <Button type="submit" loading={createLeave.isPending}>
              <Send className="size-4" aria-hidden /> Submit Request
            </Button>
          </form>
        )}

        <div className="mt-5 space-y-2.5">
          {loadingLeaves ? (
            <Skeleton className="h-24 rounded-2xl bg-white/10" />
          ) : leaves.length === 0 ? (
            <p className="py-6 text-center text-sm text-white/55">No leave requests submitted.</p>
          ) : (
            leaves.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-brand-black p-4 text-sm">
                <div>
                  <p className="font-semibold capitalize text-white">
                    {l.type} · {formatDate(l.start_date)} – {formatDate(l.end_date)}
                  </p>
                  <p className="mt-0.5 text-xs text-white/60">{l.reason}</p>
                </div>
                <Badge
                  tone={l.status === 'approved' ? 'green' : l.status === 'rejected' ? 'dark' : 'light'}
                  className="capitalize"
                >
                  {l.status}
                </Badge>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
