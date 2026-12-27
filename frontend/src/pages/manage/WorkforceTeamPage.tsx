import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_ROLES, hasAnyRole } from '@/lib/auth';
import {
  useAvailableEmployeeUsers,
  useEmployees,
  usePerformanceReviews,
  useWorkforceAttendance,
  useWorkforceLeaveRequests,
  useWorkforceTasks,
} from '@/lib/manageQueries';
import { deleteData, errorMessage, postData, putData, validationErrors } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';

type Tab = 'employees' | 'attendance' | 'leaves' | 'tasks';

export default function WorkforceTeamPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = hasAnyRole(currentUser, ADMIN_ROLES);
  const [tab, setTab] = useState<Tab>('employees');
  const [error, setError] = useState<string | null>(null);
  const [showEmpForm, setShowEmpForm] = useState(false);

  const { data: employees = [], isLoading: loadingEmp } = useEmployees();
  const { data: availableUsers = [], isLoading: loadingAvailable } = useAvailableEmployeeUsers(showEmpForm);
  const { data: attendance = [], isLoading: loadingAtt } = useWorkforceAttendance();
  const { data: leaves = [], isLoading: loadingLeaves } = useWorkforceLeaveRequests();
  const { data: tasks = [] } = useWorkforceTasks();
  const { data: reviews = [] } = usePerformanceReviews();

  const [empForm, setEmpForm] = useState({
    user_id: '',
    position: 'Barista',
    hire_date: new Date().toISOString().slice(0, 10),
    role: 'barista',
  });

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

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empForm.user_id) {
      setError('Please select a registered user.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await postData('/workforce/employees', {
        user_id: Number(empForm.user_id),
        position: empForm.position,
        hire_date: empForm.hire_date,
        role: empForm.role,
      });
      setShowEmpForm(false);
      setEmpForm((f) => ({ ...f, user_id: '' }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'employees'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'users'] }),
      ]);
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectEmployeeUser = (userId: string) => {
    const selected = availableUsers.find((u) => String(u.id) === userId);
    const allowedRoles = isAdmin
      ? ['barista', 'kitchen-staff', 'workforce-manager', 'admin']
      : ['barista', 'kitchen-staff', 'workforce-manager'];
    const nextRole = selected?.role && allowedRoles.includes(selected.role) ? selected.role : empForm.role;
    setEmpForm((f) => ({ ...f, user_id: userId, role: nextRole }));
  };

  const handleDeleteEmployee = async (id: number) => {
    if (!window.confirm('Remove this employee?')) return;
    setError(null);
    try {
      await deleteData(`/workforce/employees/${id}`);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'employees'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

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
    <div className="space-y-4 sm:space-y-6">
      <Seo title="Team & Approvals" path="/manage/workforce/team" />

      <h1 className="font-display text-xl font-bold sm:text-2xl lg:text-3xl">Team, Attendance & Approvals</h1>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ['employees', `Employees (${employees.length})`],
            ['attendance', 'Attendance'],
            ['leaves', `Leave Requests (${leaves.length})`],
            ['tasks', 'Tasks & Reviews'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              'h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
              tab === k ? 'bg-brand-green-dark text-white' : 'border border-ink-200 bg-white text-ink-700',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {tab === 'employees' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShowEmpForm((v) => !v)}>
              <Plus className="size-4" aria-hidden /> {showEmpForm ? 'Close' : 'Add Employee'}
            </Button>
          </div>

          {showEmpForm && (
            <form onSubmit={handleCreateEmployee} className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Registered User" required>
                  {(p) => (
                    <Select
                      {...p}
                      required
                      disabled={loadingAvailable || availableUsers.length === 0}
                      value={empForm.user_id}
                      onChange={(e) => handleSelectEmployeeUser(e.target.value)}
                    >
                      <option value="">
                        {loadingAvailable
                          ? 'Loading registered users...'
                          : availableUsers.length
                            ? 'Select a registered user...'
                            : 'No available registered users'}
                      </option>
                      {availableUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.email}){u.role ? ` — ${u.role}` : ''}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Position" required>{(p) => <Input {...p} value={empForm.position} onChange={(e) => setEmpForm((f) => ({ ...f, position: e.target.value }))} />}</Field>
                <Field label="Hire Date" required>{(p) => <Input {...p} type="date" value={empForm.hire_date} onChange={(e) => setEmpForm((f) => ({ ...f, hire_date: e.target.value }))} />}</Field>
                <Field label="Role" required>
                  {(p) => (
                    <Select {...p} value={empForm.role} onChange={(e) => setEmpForm((f) => ({ ...f, role: e.target.value }))}>
                      <option value="barista">Barista</option>
                      <option value="kitchen-staff">Kitchen Staff</option>
                      <option value="workforce-manager">Workforce Manager</option>
                      {isAdmin && <option value="admin">Admin</option>}
                    </Select>
                  )}
                </Field>
              </div>
              {!loadingAvailable && availableUsers.length === 0 && (
                <p className="text-xs text-ink-500">
                  All active registered users are already employees. Have the staff member register an account first.
                </p>
              )}
              <Button type="submit" loading={busy} disabled={!empForm.user_id || availableUsers.length === 0}>
                Add Employee
              </Button>
            </form>
          )}

          {loadingEmp ? (
            <Skeleton className="h-48 rounded-3xl" />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {employees.map((emp) => (
                <article key={emp.id} className="flex items-start justify-between rounded-3xl border border-ink-100 bg-white p-5 shadow-soft">
                  <div>
                    <Badge tone="green">{emp.employee_number ?? `#${emp.id}`}</Badge>
                    <h2 className="mt-2 font-display text-lg font-bold">{emp.user?.name ?? 'Staff'}</h2>
                    <p className="text-xs text-ink-500">{emp.user?.email}</p>
                    <p className="mt-2 text-sm font-medium text-brand-green-dark">{emp.position ?? 'Team Member'}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete employee"
                    onClick={() => void handleDeleteEmployee(emp.id)}
                    className="rounded-full p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-6">
          <form onSubmit={handleMarkAttendance} className="grid gap-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:grid-cols-4 sm:items-end">
            <Field label="Employee" required>
              {(p) => (
                <Select {...p} value={markAtt.employee_id} onChange={(e) => setMarkAtt((m) => ({ ...m, employee_id: e.target.value }))}>
                  <option value="">Select employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.user?.name ?? `#${emp.id}`}</option>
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

          <div className="overflow-x-auto rounded-3xl border border-ink-100 bg-white shadow-soft">
            {loadingAtt ? (
              <Skeleton className="m-6 h-40" />
            ) : (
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
                      <td className="p-4"><Badge tone="muted" className="capitalize">{a.status}</Badge></td>
                      <td className="p-4">{a.hours_worked ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'leaves' && (
        <div className="space-y-3">
          {loadingLeaves ? (
            <Skeleton className="h-44 rounded-3xl" />
          ) : (
            leaves.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-ink-100 bg-white p-5 shadow-soft">
                <div>
                  <div className="flex items-center gap-2">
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
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
            <h2 className="font-display text-xl font-bold">Assign Staff Task</h2>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <Field label="Assign To" required>
                {(p) => (
                  <Select {...p} value={taskForm.assigned_to} onChange={(e) => setTaskForm((t) => ({ ...t, assigned_to: e.target.value }))}>
                    <option value="">Select employee...</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.user?.name ?? `#${e.id}`}</option>)}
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
                  <div key={t.id} className="flex items-center justify-between rounded-xl bg-ink-50 p-3 text-sm">
                    <div>
                      <p className="font-semibold">{t.title}</p>
                      <p className="text-xs text-ink-500">{assigneeName}</p>
                    </div>
                    <Badge tone={t.status === 'completed' ? 'green' : 'muted'} className="capitalize">{t.status.replace('_', ' ')}</Badge>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
            <h2 className="font-display text-xl font-bold">Performance Reviews</h2>
            <form onSubmit={handleCreateReview} className="space-y-3">
              <Field label="Employee" required>
                {(p) => (
                  <Select {...p} value={reviewForm.employee_id} onChange={(e) => setReviewForm((r) => ({ ...r, employee_id: e.target.value }))}>
                    <option value="">Select employee...</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.user?.name ?? `#${e.id}`}</option>)}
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
                <div key={r.id} className="flex items-center justify-between rounded-xl bg-ink-50 p-3 text-sm">
                  <div>
                    <p className="font-semibold">{r.employee?.user?.name ?? `Emp #${r.employee_id}`}</p>
                    <p className="text-xs text-ink-500">{formatDate(r.review_period_start)} – {formatDate(r.review_period_end)}</p>
                  </div>
                  <Badge tone="green">{r.overall_score ?? r.quality_score} / 5</Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
