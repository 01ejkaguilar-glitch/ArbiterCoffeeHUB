import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, CheckSquare, Clock, Info, MapPin, Plus, Users, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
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
import { formatDistance } from '@/lib/geofence';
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
  const [showAttModal, setShowAttModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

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
      setShowAttModal(false);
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
      setShowTaskModal(false);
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
      setShowReviewModal(false);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'reviews'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-5">
      <Seo title="Team & Approvals" path="/manage/workforce/team" />

      {/* Segmented Tab Strip */}
      <div className="rounded-2xl border border-ink-100 bg-white p-1.5 shadow-soft sm:rounded-3xl sm:p-2">
        <ScrollStrip fadeFrom="white">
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
        </ScrollStrip>
      </div>

      {error && !showAttModal && !showTaskModal && !showReviewModal && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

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
            <p className="rounded-2xl border border-ink-100 bg-white p-5 text-center text-xs text-ink-500 sm:rounded-3xl sm:p-8 sm:text-sm">
              No employees yet. Assign a user the Barista, Kitchen Staff, or Workforce Manager role to list them here.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
              {employees.map((emp) => (
                <article key={emp.id} className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-xs font-bold text-brand-green-dark sm:size-11 sm:rounded-2xl sm:text-sm">
                      {initialsOf(emp.user?.name ?? 'S')}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-sm font-bold text-brand-black sm:text-base">
                        {emp.user?.name ?? 'Staff'}
                      </h2>
                      <p className="truncate text-[11px] text-ink-500 sm:text-xs">{emp.user?.email}</p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2.5 text-xs sm:mt-3 sm:pt-3">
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
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-500 sm:text-sm">{attendance.length} attendance record(s)</p>
            <Button size="sm" onClick={() => { setError(null); setShowAttModal(true); }}>
              <Plus className="size-4" aria-hidden /> Mark Attendance
            </Button>
          </div>

          {loadingAtt ? (
            <Skeleton className="h-40 rounded-3xl" />
          ) : (
            <>
              {/* Mobile cards */}
              <div className="space-y-2 md:hidden">
                {attendance.map((a) => (
                  <article key={a.id} className="flex items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-brand-black">{a.employee?.user?.name ?? `Emp #${a.employee_id}`}</p>
                      <p className="text-ink-500">{formatDate(a.date)} · {a.hours_worked ?? '—'} hrs</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-500">
                        {a.clock_in_distance_meters != null ? (
                          <span className="inline-flex items-center gap-1 font-medium text-brand-green-dark">
                            <MapPin className="size-3" aria-hidden />
                            {formatDistance(a.clock_in_distance_meters)} from shop
                          </span>
                        ) : (
                          <span>Manual entry</span>
                        )}
                      </p>
                    </div>
                    <Badge tone={a.status === 'present' ? 'green' : a.status === 'absent' ? 'dark' : 'muted'} className="capitalize shrink-0">
                      {a.status.replace('_', ' ')}
                    </Badge>
                  </article>
                ))}
              </div>

              {/* Desktop & Tablet Compact Table */}
              <div className="hidden overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-soft md:block">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="border-b border-ink-100 bg-ink-50 text-[10px] font-bold tracking-wider uppercase text-ink-500">
                    <tr>
                      <th className="w-[28%] px-3 py-2.5">Employee</th>
                      <th className="w-[18%] px-3 py-2.5">Date</th>
                      <th className="w-[18%] px-3 py-2.5">Status</th>
                      <th className="w-[14%] px-3 py-2.5">Hours</th>
                      <th className="w-[22%] px-3 py-2.5">Location</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {attendance.map((a) => {
                      const empName = a.employee?.user?.name ?? `Emp #${a.employee_id}`;
                      return (
                        <tr key={a.id}>
                          <td className="min-w-0 px-3 py-2.5">
                            <p className="truncate font-semibold text-brand-black" title={empName}>{empName}</p>
                          </td>
                          <td className="px-3 py-2.5 text-ink-600 tabular-nums">{formatDate(a.date)}</td>
                          <td className="px-3 py-2.5">
                            <Badge tone={a.status === 'present' ? 'green' : a.status === 'absent' ? 'dark' : 'muted'} className="capitalize">
                              {a.status.replace('_', ' ')}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">{a.hours_worked ?? '—'}</td>
                          <td className="min-w-0 px-3 py-2.5 text-[11px]">
                            {a.clock_in_distance_meters != null ? (
                              <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-leaf-50 px-2 py-0.5 font-semibold text-brand-green-dark ring-1 ring-inset ring-brand-green/20 tabular-nums">
                                <MapPin className="size-3 shrink-0" aria-hidden />
                                {formatDistance(a.clock_in_distance_meters)}
                              </span>
                            ) : (
                              <span className="text-ink-400">Manual</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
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
            <p className="rounded-2xl border border-ink-100 bg-white p-5 text-center text-xs text-ink-500 sm:rounded-3xl sm:p-8 sm:text-sm">No leave requests submitted.</p>
          ) : (
            leaves.map((l) => (
              <div key={l.id} className="flex flex-col gap-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:rounded-3xl sm:p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold sm:text-lg">{l.employee?.user?.name ?? `Employee #${l.employee_id ?? l.id}`}</span>
                    <Badge tone={l.status === 'approved' ? 'green' : l.status === 'rejected' ? 'dark' : 'muted'} className="capitalize">{l.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-500 capitalize sm:mt-1">{l.type} · {formatDate(l.start_date)} – {formatDate(l.end_date)}</p>
                  <p className="mt-1 text-xs text-ink-700 sm:mt-1.5 sm:text-sm">{l.reason}</p>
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
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
          <div className="space-y-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold sm:text-xl">Staff Tasks</h2>
              <Button size="sm" onClick={() => { setError(null); setShowTaskModal(true); }}>
                <Plus className="size-4" aria-hidden /> Assign Task
              </Button>
            </div>

            <div className="space-y-2">
              {tasks.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-400">No tasks assigned yet.</p>
              ) : (
                tasks.slice(0, 10).map((t) => {
                  const assigneeName =
                    (typeof t.assigned_to === 'object' && t.assigned_to !== null
                      ? t.assigned_to.user?.name
                      : undefined) ??
                    t.assignee?.user?.name ??
                    '';
                  return (
                    <div key={t.id} className="flex items-center justify-between gap-2 rounded-2xl bg-ink-50 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{t.title}</p>
                        <p className="truncate text-xs text-ink-500">{assigneeName}</p>
                      </div>
                      <Badge tone={t.status === 'completed' ? 'green' : 'muted'} className="shrink-0 capitalize">{t.status.replace('_', ' ')}</Badge>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold sm:text-xl">Performance Reviews</h2>
              <Button size="sm" onClick={() => { setError(null); setShowReviewModal(true); }}>
                <Plus className="size-4" aria-hidden /> Add Review
              </Button>
            </div>

            <div className="space-y-2">
              {reviews.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-400">No performance reviews yet.</p>
              ) : (
                reviews.slice(0, 10).map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded-2xl bg-ink-50 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{r.employee?.user?.name ?? `Emp #${r.employee_id}`}</p>
                      <p className="text-xs text-ink-500">{formatDate(r.review_period_start)} – {formatDate(r.review_period_end)}</p>
                    </div>
                    <Badge tone="green" className="shrink-0 tabular-nums">{r.overall_score ?? r.quality_score} / 5</Badge>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mark Attendance Modal */}
      <Modal
        open={showAttModal}
        onClose={() => { setShowAttModal(false); setError(null); }}
        title="Mark Attendance"
        busy={busy}
        asForm
        onSubmit={handleMarkAttendance}
        maxWidthClass="sm:max-w-md"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setShowAttModal(false)} className="h-8 px-3 text-xs">Cancel</Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">Save Attendance</Button>
          </>
        }
      >
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
        <Field label="Employee" required className="space-y-1">
          {(p) => (
            <Select {...p} required value={markAtt.employee_id} onChange={(e) => setMarkAtt((m) => ({ ...m, employee_id: e.target.value }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
              <option value="">Select employee...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.user?.name ?? `#${emp.id}`}{emp.position ? ` — ${emp.position}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Date" required className="space-y-1">
            {(p) => <Input {...p} required type="date" value={markAtt.date} onChange={(e) => setMarkAtt((m) => ({ ...m, date: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Status" required className="space-y-1">
            {(p) => (
              <Select {...p} value={markAtt.status} onChange={(e) => setMarkAtt((m) => ({ ...m, status: e.target.value }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
                <option value="on_leave">On Leave</option>
              </Select>
            )}
          </Field>
        </div>
      </Modal>

      {/* Assign Task Modal */}
      <Modal
        open={showTaskModal}
        onClose={() => { setShowTaskModal(false); setError(null); }}
        title="Assign Staff Task"
        busy={busy}
        asForm
        onSubmit={handleCreateTask}
        maxWidthClass="sm:max-w-md"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setShowTaskModal(false)} className="h-8 px-3 text-xs">Cancel</Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">Assign Task</Button>
          </>
        }
      >
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
        <Field label="Assign To" required className="space-y-1">
          {(p) => (
            <Select {...p} required value={taskForm.assigned_to} onChange={(e) => setTaskForm((t) => ({ ...t, assigned_to: e.target.value }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
              <option value="">Select employee...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.user?.name ?? `#${e.id}`}{e.position ? ` — ${e.position}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Task Title" required className="space-y-1">
          {(p) => <Input {...p} required value={taskForm.title} onChange={(e) => setTaskForm((t) => ({ ...t, title: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Due Date" required className="space-y-1">
            {(p) => <Input {...p} required type="date" value={taskForm.due_date} onChange={(e) => setTaskForm((t) => ({ ...t, due_date: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Priority" className="space-y-1">
            {(p) => (
              <Select {...p} value={taskForm.priority} onChange={(e) => setTaskForm((t) => ({ ...t, priority: e.target.value }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </Select>
            )}
          </Field>
        </div>
        <Field label="Description" className="space-y-1">
          {(p) => <Textarea {...p} rows={2} value={taskForm.description} onChange={(e) => setTaskForm((t) => ({ ...t, description: e.target.value }))} className="min-h-[60px] px-3 py-2 text-sm" />}
        </Field>
      </Modal>

      {/* Performance Review Modal */}
      <Modal
        open={showReviewModal}
        onClose={() => { setShowReviewModal(false); setError(null); }}
        title="New Performance Review"
        busy={busy}
        asForm
        onSubmit={handleCreateReview}
        maxWidthClass="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setShowReviewModal(false)} className="h-8 px-3 text-xs">Cancel</Button>
            <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">Submit Review</Button>
          </>
        }
      >
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
        <Field label="Employee" required className="space-y-1">
          {(p) => (
            <Select {...p} required value={reviewForm.employee_id} onChange={(e) => setReviewForm((r) => ({ ...r, employee_id: e.target.value }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
              <option value="">Select employee...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.user?.name ?? `#${e.id}`}{e.position ? ` — ${e.position}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Period Start" className="space-y-1">{(p) => <Input {...p} type="date" value={reviewForm.review_period_start} onChange={(e) => setReviewForm((r) => ({ ...r, review_period_start: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}</Field>
          <Field label="Period End" className="space-y-1">{(p) => <Input {...p} type="date" value={reviewForm.review_period_end} onChange={(e) => setReviewForm((r) => ({ ...r, review_period_end: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Field label="Speed (0–5)" className="space-y-1">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.speed_score} onChange={(e) => setReviewForm((r) => ({ ...r, speed_score: Number(e.target.value) }))} className="h-9 px-3 py-1.5 text-sm" />}</Field>
          <Field label="Quality (0–5)" className="space-y-1">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.quality_score} onChange={(e) => setReviewForm((r) => ({ ...r, quality_score: Number(e.target.value) }))} className="h-9 px-3 py-1.5 text-sm" />}</Field>
          <Field label="Teamwork (0–5)" className="space-y-1">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.teamwork_score} onChange={(e) => setReviewForm((r) => ({ ...r, teamwork_score: Number(e.target.value) }))} className="h-9 px-3 py-1.5 text-sm" />}</Field>
          <Field label="Attendance (0–5)" className="space-y-1">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.attendance_score} onChange={(e) => setReviewForm((r) => ({ ...r, attendance_score: Number(e.target.value) }))} className="h-9 px-3 py-1.5 text-sm" />}</Field>
          <Field label="Service (0–5)" className="space-y-1">{(p) => <Input {...p} type="number" min={0} max={5} step="0.5" value={reviewForm.customer_service_score} onChange={(e) => setReviewForm((r) => ({ ...r, customer_service_score: Number(e.target.value) }))} className="h-9 px-3 py-1.5 text-sm" />}</Field>
        </div>
        <Field label="Comments" className="space-y-1">{(p) => <Textarea {...p} value={reviewForm.comments} onChange={(e) => setReviewForm((r) => ({ ...r, comments: e.target.value }))} className="min-h-20 px-3 py-2 text-sm" />}</Field>
      </Modal>
    </div>
  );
}
