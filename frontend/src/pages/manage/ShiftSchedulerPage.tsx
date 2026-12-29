import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus, Trash2 } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useEmployees, useWeeklySchedule } from '@/lib/manageQueries';
import { deleteData, errorMessage, postData, validationErrors } from '@/lib/api';
import { cn } from '@/lib/utils';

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
  const todayIso = toIsoDate(new Date());
  const [mobileDayIso, setMobileDayIso] = useState<string>(todayIso);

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

  const activeMobileDay = useMemo(() => {
    const found = weekDays.find((d) => toIsoDate(d) === mobileDayIso);
    return found ?? weekDays[0];
  }, [weekDays, mobileDayIso]);

  const totalWeeklyShifts = useMemo(
    () =>
      weekDays.reduce((sum, day) => {
        const iso = toIsoDate(day);
        const list = schedule[iso] ?? schedule[`${iso} 00:00:00`] ?? [];
        return sum + list.length;
      }, 0),
    [weekDays, schedule],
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

  const shiftTime = (s: { start_time: string; end_time: string }) => {
    const fmt = (raw: string) => (raw.length > 5 && raw.includes('T') ? raw.slice(11, 16) : raw.length > 5 && raw.includes(' ') ? raw.slice(11, 16) : raw.slice(0, 5));
    return `${fmt(String(s.start_time))} – ${fmt(String(s.end_time))}`;
  };

  return (
    <div className="space-y-3 sm:space-y-5">
      <Seo title="Weekly Shift Scheduler" path="/manage/workforce/shifts" />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:gap-2.5 sm:rounded-3xl sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-ink-200 bg-ink-50 p-1">
            <button
              type="button"
              onClick={() => setWeekAnchor((d) => addDays(d, -7))}
              aria-label="Previous week"
              className="flex size-8 items-center justify-center rounded-full hover:bg-white"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekAnchor(mondayOfWeek(new Date()));
                setMobileDayIso(todayIso);
              }}
              className="inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-brand-black"
            >
              <CalendarDays className="size-3.5 text-brand-green-dark" aria-hidden />
              Week of {weekStart}
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor((d) => addDays(d, 7))}
              aria-label="Next week"
              className="flex size-8 items-center justify-center rounded-full hover:bg-white"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <Badge tone="green">{totalWeeklyShifts} shift(s)</Badge>
        </div>

        <Button size="sm" onClick={() => { setError(null); setShowForm(true); }}>
          <Plus className="size-4" aria-hidden /> Assign Shift
        </Button>
      </div>

      {error && !showForm && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <Modal
        open={showForm}
        onClose={() => { setShowForm(false); setError(null); }}
        title="Assign New Shift"
        busy={submitting}
        asForm
        onSubmit={handleAssign}
        maxWidthClass="sm:max-w-lg"
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={submitting} onClick={() => setShowForm(false)} className="h-8 px-3 text-xs">
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={submitting} className="h-9 px-4 text-xs sm:text-sm">
              <Plus className="size-4" aria-hidden /> Save Shift
            </Button>
          </>
        }
      >
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">{error}</div>}
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Employee" required className="col-span-2 space-y-1">
            {(p) => (
              <Select {...p} required value={form.employee_id} onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))} className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10">
                <option value="">Choose employee...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.user?.name ?? emp.employee_number ?? `EMP #${emp.id}`}{emp.position ? ` — ${emp.position}` : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Date" required className="space-y-1">
            {(p) => <Input {...p} required type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Position" className="space-y-1">
            {(p) => <Input {...p} value={form.position} onChange={(e) => setForm((f) => ({ ...f, position: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Start Time" required className="space-y-1">
            {(p) => <Input {...p} required type="time" value={form.start_time} onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="End Time" required className="space-y-1">
            {(p) => <Input {...p} required type="time" value={form.end_time} onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))} className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
          <Field label="Notes" className="col-span-2 space-y-1">
            {(p) => <Input {...p} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional shift notes..." className="h-9 px-3 py-1.5 text-sm sm:h-10" />}
          </Field>
        </div>
      </Modal>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
        </div>
      ) : (
        <>
          {/* Mobile: Interactive Day Strip + Single Day Panel */}
          <div className="space-y-3 md:hidden">
            <div className="grid grid-cols-7 gap-1 rounded-2xl border border-ink-100 bg-white p-1.5 shadow-soft">
              {weekDays.map((day) => {
                const iso = toIsoDate(day);
                const shortDay = new Intl.DateTimeFormat('en-PH', { weekday: 'narrow' }).format(day);
                const count = (schedule[iso] ?? schedule[`${iso} 00:00:00`] ?? []).length;
                const active = toIsoDate(activeMobileDay) === iso;
                const isToday = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setMobileDayIso(iso)}
                    className={cn(
                      'flex flex-col items-center rounded-xl py-2 text-xs transition-colors',
                      active
                        ? 'bg-brand-green-dark text-white shadow-sm'
                        : isToday
                          ? 'bg-leaf-50 text-brand-green-dark'
                          : 'text-ink-600 hover:bg-ink-50',
                    )}
                  >
                    <span className="text-[10px] font-semibold uppercase opacity-80">{shortDay}</span>
                    <span className="mt-0.5 text-sm font-bold tabular-nums">{day.getDate()}</span>
                    <span
                      className={cn(
                        'mt-1 size-1.5 rounded-full',
                        count > 0 ? (active ? 'bg-white' : 'bg-brand-green') : 'bg-transparent',
                      )}
                    />
                  </button>
                );
              })}
            </div>

            {(() => {
              const iso = toIsoDate(activeMobileDay);
              const label = new Intl.DateTimeFormat('en-PH', { weekday: 'long', month: 'short', day: 'numeric' }).format(activeMobileDay);
              const shifts = schedule[iso] ?? schedule[`${iso} 00:00:00`] ?? [];
              return (
                <section className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-4">
                  <div className="flex items-center justify-between border-b border-ink-100 pb-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-brand-black">{label}</h3>
                      <p className="text-xs text-ink-500">{shifts.length} scheduled shift(s)</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setForm((f) => ({ ...f, date: iso }));
                        setShowForm(true);
                      }}
                    >
                      <Plus className="size-3.5" aria-hidden /> Add
                    </Button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {shifts.length === 0 ? (
                      <p className="py-8 text-center text-xs text-ink-400">No shifts scheduled for this day.</p>
                    ) : (
                      shifts.map((s) => (
                        <div key={s.id} className="flex items-start justify-between gap-2 rounded-2xl bg-leaf-50 p-3 text-sm">
                          <div>
                            <p className="font-semibold text-brand-black">{s.employee?.user?.name ?? `Emp #${s.employee_id}`}</p>
                            <p className="mt-0.5 flex items-center gap-1 font-mono text-xs text-brand-green-dark">
                              <Clock className="size-3" aria-hidden /> {shiftTime(s)}
                            </p>
                            {s.position && <p className="mt-0.5 text-xs text-ink-500">{s.position}</p>}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteShift(s.id)}
                            aria-label="Remove shift"
                            className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              );
            })()}
          </div>

          {/* Desktop: 7-Column Grid */}
          <div className="hidden gap-3 md:grid md:grid-cols-7">
            {weekDays.map((day) => {
              const iso = toIsoDate(day);
              const dayName = new Intl.DateTimeFormat('en-PH', { weekday: 'short' }).format(day);
              const isToday = iso === todayIso;
              const shifts = schedule[iso] ?? schedule[`${iso} 00:00:00`] ?? [];

              return (
                <div
                  key={iso}
                  className={cn(
                    'flex flex-col rounded-2xl border bg-white p-3 shadow-soft',
                    isToday ? 'border-brand-green ring-1 ring-brand-green/20' : 'border-ink-100',
                  )}
                >
                  <div className="mb-3 flex items-center justify-between border-b border-ink-100 pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-brand-green-dark">{dayName}</span>
                    <span
                      className={cn(
                        'inline-flex size-6 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                        isToday ? 'bg-brand-green-dark text-white' : 'text-brand-black',
                      )}
                    >
                      {day.getDate()}
                    </span>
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
                          <p className="mt-1 font-mono text-[11px] text-brand-green-dark">{shiftTime(s)}</p>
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
        </>
      )}
    </div>
  );
}
