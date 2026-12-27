import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, CheckSquare, Clock, Info, Users, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_ROLES, hasAnyRole } from '@/lib/auth';
import {
  useEmployees,
  usePerformanceReviews,
  useWorkforceAttendance,
  useWorkforceLeaveRequests,
  useWorkforceTasks,
} from '@/lib/manageQueries';
import { errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';

type Tab = 'employees' | 'attendance' | 'leaves' | 'tasks';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function WorkforceTeamPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = hasAnyRole(currentUser, ADMIN_ROLES);
  const [tab, setTab] = useState<Tab>('employees');
  const [error, setError] = useState<string | null>(null);

  const { data: employees = [], isLoading: loadingEmp } = useEmployees();
  const { data: attendance = [], isLoading: loadingAtt } = useWorkforceAttendance();
  const { data: leaves = [], isLoading: loadingLeaves } = useWorkforceLeaveRequests();
  const { data: tasks = [] } = useWorkforceTasks();
  const { data: reviews = [] } = usePerformanceReviews();

  const pendingLeaves = useMemo(
    () => leaves.filter((l) => l.status === 'pending').length,
    [leaves],
  );

  const [markAtt, setMarkAtt] = useState({
    employee_id: '',
    date: new Date().toISOString().slice(0, 10),
    status: 'present',
  });

  const [taskForm, setTaskForm] = useState({
    assigned_to: '',
    title: '',
    description: '',
    due_date: new Date().toLocaleDateString('en-CA'),
    priority: 'medium',
  });

  const [reviewForm, setReviewForm] = useState({
    employee_id: '',
    review_period_start: new Date().toLocaleDateString('en-CA'),
    review_period_end: new Date().toLocaleDateString('en-CA'),
    speed_score: 4,
    quality_score: 4,
    attendance_score: 4,
    teamwork_score: 4,
    customer_service_score: 4,
    comments: '',
  });

  const [busy, setBusy] = useState(false);

  const handleMarkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/workforce/attendance/mark', {
        employee_id: Number(markAtt.employee_id),
        date: markAtt.date,
        status: markAtt.status,
      });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'attendance'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async (id: number, status: 'approved' | 'rejected') => {
    setError(null);
    try {
      await putData(`/workforce/leave-requests/${id}`, { status });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'leave-requests'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/workforce/tasks', {
        ...taskForm,
        assigned_to: Number(taskForm.assigned_to),
      });
      setTaskForm((t) => ({ ...t, title: '', description: '' }));
      await queryClient.invalidateQueries({ queryKey: ['manage', 'tasks'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postData('/workforce/performance/reviews', {
        ...reviewForm,
        employee_id: Number(reviewForm.employee_id),
      });
      setReviewForm((r) => ({ ...r, comments: '' }));
      await queryClient.invalidateQueries({ queryKey: ['manage', 'reviews'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <Seo title="Team & Approvals" path="/manage/workforce/team" />

      {/* Segmented Tab Strip */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto rounded-3xl border border-ink-100 bg-white p-2 shadow-soft">
        {(
          [
            { k: 'employees', label: `Employees`, count: employees.length, Icon: Users },
            { k: 'attendance', label: 'Attendance', count: attendance.length, Icon: Clock },
            { k: 'leaves', label: 'Leave Requests', count: pendingLeaves, highlight: pendingLeaves > 0, Icon: CalendarClock },
            { k: 'tasks', label: 'Tasks & Reviews', count: tasks.length, Icon: CheckSquare },
          ] as const
        ).map(({ k, label, count, Icon, ...rest }) => {
          const active = tab === k;
          const highlight = 'highlight' in rest && rest.highlight;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={cn(
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl px-4 text-xs font-semibold transition-colors sm:text-sm',
                active ? 'bg-brand-black text-white shadow-sm' : 'text-ink-600 hover:bg-ink-100',
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span>{label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  highlight
                    ? 'bg-amber-500 text-white'
                    : active
                      ? 'bg-white/20 text-white'
                      : 'bg-ink-100 text-ink-600',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {tab === 'employees' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-brand-green/20 bg-leaf-50 px-4 py-3 text-xs text-ink-700 sm:text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
            <p>
              Employees are automatically synced from users with{' '}
              <strong>Barista</strong>, <strong>Kitchen Staff</strong>, or <strong>Workforce Manager</strong> roles.
              {isAdmin && (
                <>
                  {' '}
                  <Link
                    to="/manage/admin/users"
                    className="font-semibold text-brand-green-dark underline underline-offset-2"
                  >
                    Manage Roles
                  </Link>
                </>
              )}
            </p>
          </div>

          {loadingEmp ? (
            <Skeleton className="h-48 rounded-3xl" />
          ) : employees.length === 0 ? (
            <p className="rounded-3xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500">
              No employees yet. Assign a user the Barista, Kitchen Staff, or Workforce Manager role to list them here.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {employees.map((emp) => (
                <article key={emp.id} className="rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-leaf-50 text-sm font-bold text-brand-green-dark">
                      {initialsOf(emp.user?.name ?? 'S')}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-base font-bold text-brand-black">
                        {emp.user?.name ?? 'Staff'}
                      </h2>
                      <p className="truncate text-xs text-ink-500">{emp.user?.email}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3 text-xs">
                    <Badge tone="green">{emp.employee_number ?? `#${emp.id}`}</Badge>
                    <span className="font-medium text-brand-green-dark">
                      {emp.position ?? 'Team Member'}
                      {emp.department ? ` · ${emp.department}` : ''}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-4">
          <form onSubmit={handleMarkAttendance} className="grid gap-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:grid-cols-4 sm:items-end sm:p-5">
            <Field label="Employee" required>
              {(p) => (
                <Select {...p} value={markAtt.employee_id} onChange={(e) => setMarkAtt((m) => ({ ...m, employee_id: e.target.value }))}>
                  <option value="">Select employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.user?.name ?? `#${emp.id}`}{emp.position ? ` — ${emp.position}` : ''}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Date" required>{(p) => <Input {...p} type="date" value={markAtt.date} onChange={(e) => setMarkAtt((m) => ({ ...m, date: e.target.value }))} />}</Field>
            <Field label="Status" required>
              {(p) => (
                <Select {...p} value={markAtt.status} onChange={(e) => setMarkAtt((m) => ({ ...m, status: e.target.value }))}>
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="absent">Absent</option>
                  <option value="on_leave">On Leave</option>
                </Select>
              )}
            </Field>
            <Button type="submit" loading={busy} className="h-12">Mark Attendance</Button>
          </form>

          {loadingAtt ? (
            <Skeleton className="h-40 rounded-3xl" />
          ) : (
            <>
              {/* Mobile cards */}
              <div className="space-y-2 sm:hidden">
                {attendance.map((a) => (
                  <article key={a.id} className="flex items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-brand-black">{a.employee?.user?.name ?? `Emp #${a.employee_id}`}</p>
                      <p className="text-ink-500">{formatDate(a.date)} · {a.hours_worked ?? '—'} hrs</p>
                    </div>
                    <Badge tone={a.status === 'present' ? 'green' : a.status === 'absent' ? 'dark' : 'muted'} className="capitalize shrink-0">
                      {a.status.replace('_', ' ')}
                    </Badge>
                  </article>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto rounded-3xl border border-ink-100 bg-white shadow-soft sm:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-ink-100 bg-ink-50 text-xs uppercase text-ink-500">
                    <tr>
                      <th className="p-4">Employee</th>
                      <th className="p-4">Date</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Hours</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {attendance.map((a) => (
                      <tr key={a.id}>
                        <td className="p-4 font-semibold">{a.employee?.user?.name ?? `Emp #${a.employee_id}`}</td>
                        <td className="p-4">{formatDate(a.date)}</td>
                        <td className="p-4"><Badge tone={a.status === 'present' ? 'green' : a.status === 'absent' ? 'dark' : 'muted'} className="capitalize">{a.status.replace('_', ' ')}</Badge></td>
                        <td className="p-4 tabular-nums">{a.hours_worked ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'leaves' && (
        <div className="space-y-3">
          {loadingLeaves ? (
            <Skeleton className="h-44 rounded-3xl" />
          ) : leaves.length === 0 ? (
            <p className="rounded-3xl border border-ink-100 bg-white p-8 text-center text-sm text-ink-500">No leave requests submitted.</p>
          ) : (
            leaves.map((l) => (
              <div key={l.id} className="flex flex-col gap-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-bold">{l.employee?.user?.name ?? `Employee #${l.employee_id ?? l.id}`}</span>
                    <Badge tone={l.status === 'approved' ? 'green' : l.status === 'rejected' ? 'dark' : 'muted'} className="capitalize">{l.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-500 capitalize">{l.type} · {formatDate(l.start_date)} – {formatDate(l.end_date)}</p>
                  <p className="mt-1.5 text-sm text-ink-700">{l.reason}</p>
                </div>
                {l.status === 'pending' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void handleLeave(l.id, 'approved')}><Check className="size-3.5" /> Approve</Button>
                    <Button size="sm" variant="outline" onClick={() => void handleLeave(l.id, 'rejected')} className="border-red-300 text-red-700 hover:bg-red-600 hover:text-white"><X className="size-3.5" /> Reject</Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:p-6">
            <h2 className="font-display text-xl font-bold">Assign Staff Task</h2>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <Field label="Assign To" required>
                {(p) => (
                  <Select {...p} value={taskForm.assigned_to} onChange={(e) => setTaskForm((t) => ({ ...t, assigned_to: e.target.value }))}>
                    <option value="">Select employee...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.user?.name ?? `#${e.id}`}{e.position ? ` — ${e.position}` : ''}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Task Title" required>{(p) => <Input {...p} value={taskForm.title} onChange={(e) => setTaskForm((t) => ({ ...t, title: e.target.value }))} />}</Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Due Date" required>{(p) => <Input {...p} type="date" value={taskForm.due_date} onChange={(e) => setTaskForm((t) => ({ ...t, due_date: e.target.value }))} />}</Field>
                <Field label="Priority">
                  {(p) => (
                    <Select {...p} value={taskForm.priority} onChange={(e) => setTaskForm((t) => ({ ...t, priority: e.target.value }))}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </Select>
                  )}
                </Field>
              </div>
              <Button type="submit" size="sm" loading={busy}>Assign Task</Button>
            </form>

            <div className="space-y-2 border-t border-ink-100 pt-4">
              {tasks.slice(0, 6).map((t) => {
                const assigneeName =
                  (typeof t.assigned_to === 'object' && t.assigned_to !== null
                    ? t.assigned_to.user?.name
                    : undefined) ??
                  t.assignee?.user?.name ??
                  '';
                return (
                  <div key={t.id} className="flex items-center justify-between rounded-2xl bg-ink-50 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{t.title}</p>
                      <p className="text-xs text-ink-500">{assigneeName}</p>
                    </div>
                    <Badge tone={t.status === 'completed' ? 'green' : 'muted'} className="shrink-0 capitalize">{t.status.replace('_', ' ')}</Badge>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:p-6">
            <h2 className="font-display text-xl font-bold">Performance Reviews</h2>
            <form onSubmit={handleCreateReview} className="space-y-3">
              <Field label="Employee" required>
                {(p) => (
                  <Select {...p} value={reviewForm.employee_id} onChange={(e) => setReviewForm((r) => ({ ...r, employee_id: e.target.value }))}>
                    <option value="">Select employee...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.user?.name ?? `#${e.id}`}{e.position ? ` — ${e.position}` : ''}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Period Start">{(p) => <Input {...p} type="date" value={reviewForm.review_period_start} onChange={(e) => setReviewForm((r) => ({ ...r, review_period_start: e.target.value }))} />}</Field>
                <Field label="Period End">{(p) => <Input {...p} type="date" value={reviewForm.review_period_end} onChange={(e) => setReviewForm((r) => ({ ...r, review_period_end: e.target.value }))} />}</Field>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Field label="Speed (0–5)">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.speed_score} onChange={(e) => setReviewForm((r) => ({ ...r, speed_score: Number(e.target.value) }))} />}</Field>
                <Field label="Quality (0–5)">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.quality_score} onChange={(e) => setReviewForm((r) => ({ ...r, quality_score: Number(e.target.value) }))} />}</Field>
                <Field label="Teamwork (0–5)">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.teamwork_score} onChange={(e) => setReviewForm((r) => ({ ...r, teamwork_score: Number(e.target.value) }))} />}</Field>
                <Field label="Attendance (0–5)">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.attendance_score} onChange={(e) => setReviewForm((r) => ({ ...r, attendance_score: Number(e.target.value) }))} />}</Field>
                <Field label="Service (0–5)">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.customer_service_score} onChange={(e) => setReviewForm((r) => ({ ...r, customer_service_score: Number(e.target.value) }))} />}</Field>
              </div>
              <Field label="Comments">{(p) => <Textarea {...p} value={reviewForm.comments} onChange={(e) => setReviewForm((r) => ({ ...r, comments: e.target.value }))} className="min-h-20" />}</Field>
              <Button type="submit" size="sm" loading={busy}>Submit Review</Button>
            </form>

            <div className="space-y-2 border-t border-ink-100 pt-4">
              {reviews.slice(0, 5).map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-2xl bg-ink-50 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.employee?.user?.name ?? `Emp #${r.employee_id}`}</p>
                    <p className="text-xs text-ink-500">{formatDate(r.review_period_start)} – {formatDate(r.review_period_end)}</p>
                  </div>
                  <Badge tone="green" className="shrink-0 tabular-nums">{r.overall_score ?? r.quality_score} / 5</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
