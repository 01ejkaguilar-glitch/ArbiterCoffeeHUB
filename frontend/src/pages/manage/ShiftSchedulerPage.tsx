import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/primitives';
import { useEmployees, useWeeklySchedule } from '@/lib/manageQueries';
import { deleteData, errorMessage, postData, validationErrors } from '@/lib/api';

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

export default function ShiftSchedulerPage() {
  const queryClient = useQueryClient();
  const [weekAnchor, setWeekAnchor] = useState(() => mondayOfWeek(new Date()));
  const weekStart = toIsoDate(weekAnchor);

  const { data: schedule = {}, isLoading } = useWeeklySchedule(weekStart);
  const { data: employees = [] } = useEmployees();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    employee_id: '',
    date: weekStart,
    start_time: '09:00',
    end_time: '17:00',
    position: 'Barista',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekAnchor, i)),
    [weekAnchor],
  );

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.employee_id) {
      setError('Select an employee.');
      return;
    }
    setSubmitting(true);
    try {
      await postData('/workforce/shifts', {
        employee_id: Number(form.employee_id),
        date: form.date,
        start_time: form.start_time,
        end_time: form.end_time,
        position: form.position || undefined,
        notes: form.notes || undefined,
      });
      setShowForm(false);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'shifts'] });
    } catch (err) {
      const fields = validationErrors(err);
      setError(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteShift = async (id: number) => {
    setError(null);
    try {
      await deleteData(`/workforce/shifts/${id}`);
      await queryClient.invalidateQueries({ queryKey: ['manage', 'shifts'] });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <Seo title="Weekly Shift Scheduler" path="/manage/workforce/shifts" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Workforce Manager</p>
          <h1 className="font-display text-3xl font-bold">Weekly Shift Scheduler</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-ink-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setWeekAnchor((d) => addDays(d, -7))}
              aria-label="Previous week"
              className="flex size-9 items-center justify-center rounded-full hover:bg-ink-50"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor(mondayOfWeek(new Date()))}
              className="px-3 text-xs font-semibold text-brand-black"
            >
              Week of {weekStart}
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor((d) => addDays(d, 7))}
              aria-label="Next week"
              className="flex size-9 items-center justify-center rounded-full hover:bg-ink-50"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            <Plus className="size-4" aria-hidden /> {showForm ? 'Close' : 'Assign Shift'}
          </Button>
        </div>
      </div>

      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {showForm && (
        <form onSubmit={handleAssign} className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="font-display text-xl font-bold">Assign New Shift</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Employee" required>
              {(p) => (
                <Select {...p} value={form.employee_id} onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))}>
                  <option value="">Choose employee...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.user?.name ?? emp.employee_number ?? `EMP #${emp.id}`}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Date" required>
              {(p) => <Input {...p} type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />}
            </Field>
            <Field label="Start (HH:MM)" required>
              {(p) => <Input {...p} type="time" value={form.start_time} onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} />}
            </Field>
            <Field label="End (HH:MM)" required>
              {(p) => <Input {...p} type="time" value={form.end_time} onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))} />}
            </Field>
            <Field label="Position">
              {(p) => <Input {...p} value={form.position} onChange={(e) => setForm((f) => ({ ...f, position: e.target.value }))} />}
            </Field>
          </div>
          <Button type="submit" loading={submitting}>Save Shift</Button>
        </form>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-7">
          {weekDays.map((day) => {
            const iso = toIsoDate(day);
            const dayName = new Intl.DateTimeFormat('en-PH', { weekday: 'short' }).format(day);
            const dayNum = day.getDate();
            const shifts = schedule[iso] ?? schedule[`${iso} 00:00:00`] ?? [];

            return (
              <div key={iso} className="flex flex-col rounded-2xl border border-ink-100 bg-white p-3 shadow-soft">
                <div className="mb-3 flex items-center justify-between border-b border-ink-100 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-green-dark">{dayName}</span>
                  <span className="text-sm font-bold text-brand-black">{dayNum}</span>
                </div>

                <div className="flex-1 space-y-2">
                  {shifts.length === 0 ? (
                    <p className="py-6 text-center text-xs text-ink-300">No shifts</p>
                  ) : (
                    shifts.map((s) => (
                      <div key={s.id} className="group rounded-xl bg-leaf-50 p-2.5 text-xs">
                        <div className="flex items-start justify-between gap-1">
                          <p className="font-semibold text-brand-black">
                            {s.employee?.user?.name ?? `Emp #${s.employee_id}`}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleDeleteShift(s.id)}
                            aria-label="Remove shift"
                            className="rounded p-0.5 text-ink-400 hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-brand-green-dark">
                          {String(s.start_time).slice(11, 16) || s.start_time} – {String(s.end_time).slice(11, 16) || s.end_time}
                        </p>
                        {s.position && <p className="mt-0.5 text-[11px] text-ink-500">{s.position}</p>}
                      </div>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, date: iso }));
                    setShowForm(true);
                  }}
                  className="mt-3 rounded-xl border border-dashed border-ink-200 py-1.5 text-[11px] font-semibold text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
                >
                  + Add
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
