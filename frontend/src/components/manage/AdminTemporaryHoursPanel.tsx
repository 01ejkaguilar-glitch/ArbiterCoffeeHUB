import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Badge } from '@/components/ui/primitives';
import { useOperatingHours } from '@/lib/queries';
import { formatDateRangeLabel, formatTime, shopDateIso } from '@/lib/hours';
import { errorMessage, putData } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { TemporaryScheduleOverride } from '@/config/brand';

function newId() {
  return `sched-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function rangesOverlap(a: TemporaryScheduleOverride, b: TemporaryScheduleOverride): boolean {
  return a.start_date <= b.end_date && b.start_date <= a.end_date;
}

export function AdminTemporaryHoursPanel() {
  const queryClient = useQueryClient();
  const { data: hours } = useOperatingHours();
  const overrides = useMemo(
    () => (Array.isArray(hours?.temporary_schedules) ? hours.temporary_schedules : []),
    [hours?.temporary_schedules],
  );

  const todayIso = useMemo(() => shopDateIso(new Date()), []);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [isOpen, setIsOpen] = useState(false);
  const [openTime, setOpenTime] = useState('10:00');
  const [closeTime, setCloseTime] = useState('22:00');
  const [note, setNote] = useState('');
  const [publishAnnouncement, setPublishAnnouncement] = useState(false);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const pastCount = useMemo(
    () => overrides.filter((o) => o.end_date < todayIso).length,
    [overrides, todayIso],
  );

  const overlappingIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < overrides.length; i += 1) {
      for (let j = i + 1; j < overrides.length; j += 1) {
        if (rangesOverlap(overrides[i], overrides[j])) {
          ids.add(overrides[i].id);
          ids.add(overrides[j].id);
        }
      }
    }
    return ids;
  }, [overrides]);

  const resetForm = () => {
    setEditingId(null);
    setLabel('');
    setStartDate(todayIso);
    setEndDate(todayIso);
    setIsOpen(false);
    setOpenTime('10:00');
    setCloseTime('22:00');
    setNote('');
    setPublishAnnouncement(false);
    setFormOpen(false);
  };

  const openEdit = (item: TemporaryScheduleOverride) => {
    setEditingId(item.id);
    setLabel(item.label);
    setStartDate(item.start_date);
    setEndDate(item.end_date);
    setIsOpen(Boolean(item.is_open));
    setOpenTime(item.is_open ? item.open : '10:00');
    setCloseTime(item.is_open ? item.close : '22:00');
    setNote(item.note ?? '');
    setPublishAnnouncement(false);
    setErr(null);
    setMsg(null);
    setFormOpen(true);
  };

  const persistOverrides = async (
    nextList: TemporaryScheduleOverride[],
    announceId?: string | null,
    successText?: string,
  ) => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await putData('/admin/operating-hours/overrides', {
        overrides: nextList,
        ...(announceId ? { announce_override_id: announceId } : {}),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['settings', 'operating-hours'] }),
        queryClient.invalidateQueries({ queryKey: ['featured-origins'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'system-config'] }),
        ...(announceId
          ? [
              queryClient.invalidateQueries({ queryKey: ['announcements'] }),
              queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'announcements'] }),
            ]
          : []),
      ]);
      setMsg(successText ?? 'Temporary operating hours saved.');
      return true;
    } catch (error) {
      setErr(errorMessage(error, 'Could not save temporary schedule.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setErr('Please enter a title or reason (e.g., "Holy Week Closure").');
      return;
    }
    if (endDate < startDate) {
      setErr('End date cannot be earlier than start date.');
      return;
    }
    if (isOpen && closeTime <= openTime) {
      setErr('Closing time must be later than opening time.');
      return;
    }

    const id = editingId ?? newId();
    const entry: TemporaryScheduleOverride = {
      id,
      label: cleanLabel,
      start_date: startDate,
      end_date: endDate,
      is_open: isOpen,
      open: isOpen ? openTime : '00:00',
      close: isOpen ? closeTime : '00:00',
      note: note.trim() || null,
    };

    const nextList = editingId
      ? overrides.map((o) => (o.id === editingId ? entry : o))
      : [...overrides, entry];

    const ok = await persistOverrides(
      nextList,
      publishAnnouncement ? id : null,
      publishAnnouncement
        ? `"${cleanLabel}" saved and published to News & Announcements.`
        : `"${cleanLabel}" saved! Regular weekly hours will auto-resume afterward.`,
    );
    if (ok) resetForm();
  };

  const handleDelete = async (item: TemporaryScheduleOverride) => {
    const nextList = overrides.filter((o) => o.id !== item.id);
    await persistOverrides(nextList, null, `Removed "${item.label}".`);
  };

  const handleClearPast = async () => {
    const nextList = overrides.filter((o) => o.end_date >= todayIso);
    await persistOverrides(nextList, null, `Cleared ${pastCount} past schedule(s).`);
  };

  return (
    <section className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <CalendarClock className="size-4.5" aria-hidden />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-brand-black sm:text-xl">
              Temporary &amp; Holiday Schedules
            </h2>
            <p className="text-xs text-ink-500">
              Schedule closures or special hours ahead of time — auto-activates on start date and reverts automatically afterward (Asia/Manila).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pastCount > 0 && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleClearPast()}>
              Clear Past ({pastCount})
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (formOpen) resetForm();
              else {
                setErr(null);
                setMsg(null);
                setFormOpen(true);
              }
            }}
          >
            {formOpen ? (
              <>
                <X className="size-3.5" aria-hidden /> Close
              </>
            ) : (
              <>
                <Plus className="size-3.5" aria-hidden /> Add Schedule
              </>
            )}
          </Button>
        </div>
      </div>

      {msg && (
        <p role="status" className="flex items-center gap-2 rounded-2xl border border-brand-green/30 bg-leaf-50 px-3.5 py-2.5 text-xs font-medium text-brand-green-dark sm:text-sm">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 sm:text-sm">
          {err}
        </p>
      )}

      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-3.5 rounded-2xl border border-ink-200 bg-ink-50/70 p-3.5 sm:p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-brand-black">
              {editingId ? 'Edit Temporary Schedule' : 'New Temporary Schedule'}
            </h3>
          </div>

          <Field label="Title / Reason" required>
            {(p) => (
              <Input
                {...p}
                value={label}
                maxLength={120}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Holy Week Closure, Fiesta Extended Hours"
              />
            )}
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Start Date" required>
              {(p) => (
                <Input
                  {...p}
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStartDate(next);
                    if (endDate < next) setEndDate(next);
                  }}
                />
              )}
            </Field>
            <Field label="End Date" required>
              {(p) => (
                <Input
                  {...p}
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              )}
            </Field>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-700">Schedule Status</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className={cn(
                  'rounded-xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm',
                  !isOpen
                    ? 'border-red-500 bg-red-50 text-red-700 ring-1 ring-red-500/20'
                    : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                Closed All Day
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(true)}
                className={cn(
                  'rounded-xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm',
                  isOpen
                    ? 'border-brand-green-dark bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green-dark/20'
                    : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                Custom Hours
              </button>
            </div>
          </div>

          {isOpen && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Opening Time" required>
                {(p) => <Input {...p} type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} />}
              </Field>
              <Field label="Closing Time" required>
                {(p) => <Input {...p} type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} />}
              </Field>
            </div>
          )}

          <Field label="Customer Note (Optional)" hint="Displayed on Visit & Checkout notice banners.">
            {(p) => (
              <Input
                {...p}
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Normal hours resume Monday at 9:00 AM"
              />
            )}
          </Field>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-brand-green/25 bg-white px-3.5 py-2.5">
            <input
              type="checkbox"
              checked={publishAnnouncement}
              onChange={(e) => setPublishAnnouncement(e.target.checked)}
              className="mt-0.5 size-4 rounded border-ink-300 text-brand-green-dark focus:ring-brand-green"
            />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-black sm:text-sm">
                <Megaphone className="size-3.5 text-brand-green-dark" aria-hidden />
                Also publish to News &amp; Announcements
              </p>
              <p className="text-[11px] text-ink-500">
                Creates an auto-expiring Schedule Update post and notifies subscribed customers immediately.
              </p>
            </div>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy}>
              {editingId ? 'Update Schedule' : 'Save Schedule'}
            </Button>
          </div>
        </form>
      )}

      {overrides.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/40 px-4 py-6 text-center text-xs text-ink-500">
          No temporary or holiday schedules configured. Regular weekly hours apply every day.
        </p>
      ) : (
        <ul className="space-y-2">
          {overrides.map((item) => {
            const isPast = item.end_date < todayIso;
            const isActiveToday = item.start_date <= todayIso && item.end_date >= todayIso;
            const hasOverlap = overlappingIds.has(item.id);
            const dateText = formatDateRangeLabel(item.start_date, item.end_date);
            const hoursText = item.is_open
              ? `${formatTime(item.open)} – ${formatTime(item.close)}`
              : 'Closed All Day';

            return (
              <li
                key={item.id}
                className={cn(
                  'flex flex-col justify-between gap-2.5 rounded-2xl border p-3 text-xs sm:flex-row sm:items-center sm:p-3.5 sm:text-sm',
                  isActiveToday
                    ? 'border-amber-300 bg-amber-50/70'
                    : isPast
                      ? 'border-ink-100 bg-ink-50/50 opacity-70'
                      : 'border-ink-100 bg-white',
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-brand-black">{item.label}</span>
                    <Badge
                      tone={isActiveToday ? 'green' : isPast ? 'muted' : 'dark'}
                      className={cn(
                        'px-2 py-0.5 text-[10px]',
                        isActiveToday && 'bg-amber-200 text-amber-900 ring-amber-300',
                      )}
                    >
                      {isActiveToday ? 'Active Today' : isPast ? 'Past' : 'Upcoming'}
                    </Badge>
                    {hasOverlap && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        <AlertTriangle className="size-3" aria-hidden /> Overlap
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-600">
                    <strong className="text-brand-black">{dateText}</strong> ·{' '}
                    <span className={cn(!item.is_open && 'font-semibold text-red-600')}>{hoursText}</span>
                  </p>
                  {item.note && <p className="text-[11px] text-ink-500">{item.note}</p>}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEdit(item)}
                    aria-label={`Edit ${item.label}`}
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 hover:bg-ink-50 hover:text-brand-black"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(item)}
                    aria-label={`Delete ${item.label}`}
                    className="inline-flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
