import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { DEFAULT_HOURS, SITE, type DayKey, type OperatingHours } from '@/config/brand';
import { useOperatingHours } from '@/lib/queries';
import { formatTime } from '@/lib/hours';
import { errorMessage, postData, putData, validationErrors } from '@/lib/api';
import type { CoffeeBean, DailyFeaturedOrigin } from '@/types/api';

export function getShopTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SITE.timezone }).format(new Date());
}

function weekdayForIsoDate(isoDate: string): DayKey {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return 'tuesday';
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: SITE.timezone })
    .format(dt)
    .toLowerCase() as DayKey;
}

function getDayHours(hours: OperatingHours, isoDate: string) {
  const day = weekdayForIsoDate(isoDate);
  const entry = hours[day] ?? DEFAULT_HOURS[day];
  return {
    day,
    is_open: Boolean(entry?.is_open),
    open: (entry?.open || '09:00').slice(0, 5),
    close: (entry?.close || '21:00').slice(0, 5),
  };
}

export interface FeaturedOriginModalProps {
  open: boolean;
  onClose: () => void;
  beans: CoffeeBean[];
  editing?: DailyFeaturedOrigin | null;
  defaultBeanId?: number | null;
  defaultDate?: string;
}

export function FeaturedOriginModal({
  open,
  onClose,
  beans,
  editing = null,
  defaultBeanId = null,
  defaultDate,
}: FeaturedOriginModalProps) {
  const queryClient = useQueryClient();
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();
  const shopToday = useMemo(() => getShopTodayIso(), []);

  const [beanId, setBeanId] = useState('');
  const [featureDate, setFeatureDate] = useState(shopToday);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('21:00');
  const [promotionText, setPromotionText] = useState('');
  const [specialNotes, setSpecialNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [timesTouched, setTimesTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedDayHours = useMemo(() => getDayHours(hours, featureDate), [hours, featureDate]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      const dateStr = String(editing.feature_date).slice(0, 10);
      const dayH = getDayHours(hours, dateStr);
      setBeanId(String(editing.coffee_bean_id));
      setFeatureDate(dateStr);
      setStartTime(editing.start_time ? editing.start_time.slice(0, 5) : dayH.is_open ? dayH.open : '09:00');
      setEndTime(editing.end_time ? editing.end_time.slice(0, 5) : dayH.is_open ? dayH.close : '21:00');
      setPromotionText(editing.promotion_text ?? '');
      setSpecialNotes(editing.special_notes ?? '');
      setIsActive(Boolean(editing.is_active));
      setTimesTouched(true);
    } else {
      const targetDate = defaultDate && defaultDate >= shopToday ? defaultDate : shopToday;
      const dayH = getDayHours(hours, targetDate);
      setBeanId(defaultBeanId ? String(defaultBeanId) : beans[0]?.id ? String(beans[0].id) : '');
      setFeatureDate(targetDate);
      setStartTime(dayH.is_open ? dayH.open : '09:00');
      setEndTime(dayH.is_open ? dayH.close : '21:00');
      setPromotionText('');
      setSpecialNotes('');
      setIsActive(true);
      setTimesTouched(false);
    }
  }, [open, editing, defaultBeanId, defaultDate, beans, hours, shopToday]);

  const handleDateChange = (nextDate: string) => {
    setFeatureDate(nextDate);
    if (!editing && !timesTouched && nextDate) {
      const dayH = getDayHours(hours, nextDate);
      if (dayH.is_open) {
        setStartTime(dayH.open);
        setEndTime(dayH.close);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!beanId) {
      setError('Please select a coffee bean.');
      return;
    }
    if (!featureDate) {
      setError('Please choose a serving date.');
      return;
    }
    if (startTime && endTime && endTime <= startTime) {
      setError('End time must be after start time.');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        coffee_bean_id: Number(beanId),
        feature_date: featureDate,
        start_time: startTime || null,
        end_time: endTime || null,
        promotion_text: promotionText.trim() || null,
        special_notes: specialNotes.trim() || null,
        is_active: isActive,
      };

      if (editing) {
        await putData(`/barista/featured-origins/${editing.id}`, payload);
      } else {
        await postData('/barista/featured-origins', payload);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'featured-origins'] }),
        queryClient.invalidateQueries({ queryKey: ['featured-origins', 'today'] }),
        queryClient.invalidateQueries({ queryKey: ['coffee-beans', 'featured'] }),
      ]);
      onClose();
    } catch (err) {
      setError(Object.values(validationErrors(err))[0] ?? errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Daily Origin' : "Set Today's / Upcoming Origin"}
      subtitle="Shown on the Home Page during the serving hours."
      busy={busy}
      asForm
      onSubmit={handleSubmit}
      maxWidthClass="sm:max-w-lg"
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose} className="h-8 px-3 text-xs">
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={busy} className="h-9 px-4 text-xs sm:text-sm">
            <CalendarDays className="size-4" aria-hidden /> {editing ? 'Save Changes' : 'Schedule Origin'}
          </Button>
        </>
      }
    >
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 sm:text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Field label="Coffee Bean" required className="space-y-1 sm:col-span-2">
          {(p) => (
            <Select
              {...p}
              required
              value={beanId}
              onChange={(e) => setBeanId(e.target.value)}
              className="h-9 px-3 py-1.5 pr-8 text-sm sm:h-10"
            >
              <option value="">Select coffee bean...</option>
              {beans.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} — {b.origin_country}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Serving Date" required className="space-y-1 sm:col-span-2">
          {(p) => (
            <Input
              {...p}
              required
              type="date"
              min={shopToday}
              value={featureDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="h-9 px-3 py-1.5 text-sm sm:h-10"
            />
          )}
        </Field>

        {!selectedDayHours.is_open ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:col-span-2">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-amber-600" aria-hidden />
            <span className="capitalize">
              Shop is marked <strong>Closed</strong> on {selectedDayHours.day}s in Operating Hours. You can still set custom hours below.
            </span>
          </div>
        ) : (
          <div className="rounded-xl bg-leaf-50 px-3 py-1.5 text-[11px] font-medium text-brand-green-dark sm:col-span-2">
            Operating hours for <span className="capitalize">{selectedDayHours.day}</span>:{' '}
            <strong>
              {formatTime(selectedDayHours.open)} – {formatTime(selectedDayHours.close)}
            </strong>
          </div>
        )}

        <Field label="Start Time" className="space-y-1">
          {(p) => (
            <Input
              {...p}
              type="time"
              value={startTime}
              onChange={(e) => {
                setTimesTouched(true);
                setStartTime(e.target.value);
              }}
              className="h-9 px-3 py-1.5 text-sm sm:h-10"
            />
          )}
        </Field>

        <Field label="End Time" className="space-y-1">
          {(p) => (
            <Input
              {...p}
              type="time"
              value={endTime}
              onChange={(e) => {
                setTimesTouched(true);
                setEndTime(e.target.value);
              }}
              className="h-9 px-3 py-1.5 text-sm sm:h-10"
            />
          )}
        </Field>
      </div>

      <Field label="Serving Highlight (optional)" className="space-y-1">
        {(p) => (
          <Input
            {...p}
            maxLength={500}
            placeholder="e.g. Pour-over & Espresso · Limited batch"
            value={promotionText}
            onChange={(e) => setPromotionText(e.target.value)}
            className="h-9 px-3 py-1.5 text-sm sm:h-10"
          />
        )}
      </Field>

      <Field label="Barista Notes (optional)" className="space-y-1">
        {(p) => (
          <Textarea
            {...p}
            rows={2}
            maxLength={1000}
            placeholder="Brew recommendations or tasting callouts for guests..."
            value={specialNotes}
            onChange={(e) => setSpecialNotes(e.target.value)}
            className="min-h-[56px] px-3 py-2 text-sm"
          />
        )}
      </Field>

      <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/70 px-3 text-xs font-semibold text-ink-800 sm:h-10 sm:text-sm">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="size-4 rounded border-ink-300 text-brand-green-dark accent-brand-green-dark"
        />
        Active on Home Page
      </label>
    </Modal>
  );
}
