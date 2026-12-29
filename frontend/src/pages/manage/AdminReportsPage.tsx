import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CheckSquare, Coffee, Download, FileSpreadsheet, Users } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Skeleton } from '@/components/ui/primitives';
import { api, errorMessage, getData } from '@/lib/api';
import { cn } from '@/lib/utils';

type ReportType = 'attendance' | 'leave_ot' | 'task_completion' | 'bean_usage';
type DatePreset = 'week' | 'month' | 'last30' | 'custom';

const REPORT_CARDS: Array<{ id: ReportType; label: string; desc: string; Icon: typeof Users; endpoint: string }> = [
  { id: 'attendance', label: 'Attendance', desc: 'Present, late & hours', Icon: Users, endpoint: '/admin/reports/attendance' },
  { id: 'leave_ot', label: 'Leave & OT', desc: 'Approved & pending', Icon: CalendarDays, endpoint: '/admin/reports/leave-ot' },
  { id: 'task_completion', label: 'Tasks', desc: 'Staff completion rate', Icon: CheckSquare, endpoint: '/admin/reports/task-completion' },
  { id: 'bean_usage', label: 'Bean Usage', desc: 'Roasted bean stock', Icon: Coffee, endpoint: '/admin/reports/bean-usage' },
];

function formatReportStatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') {
    const record = value as { name?: string; title?: string };
    return record.name ?? record.title ?? JSON.stringify(value);
  }
  return String(value);
}

function isoDate(d: Date): string {
  return d.toLocaleDateString('en-CA');
}

export default function AdminReportsPage() {
  const [reportType, setReportType] = useState<ReportType>('attendance');
  const [preset, setPreset] = useState<DatePreset>('month');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return isoDate(d);
  });
  const [endDate, setEndDate] = useState(() => isoDate(new Date()));
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const activeCard = REPORT_CARDS.find((r) => r.id === reportType) ?? REPORT_CARDS[0];

  const { data, isLoading } = useQuery({
    queryKey: ['manage', 'admin', 'report', reportType, startDate, endDate],
    queryFn: () =>
      getData<Record<string, unknown>>(activeCard.endpoint, {
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      }),
  });

  const applyPreset = (nextPreset: Exclude<DatePreset, 'custom'>) => {
    const today = new Date();
    const start = new Date(today);
    if (nextPreset === 'week') {
      const day = today.getDay();
      start.setDate(today.getDate() - (day === 0 ? 6 : day - 1));
    } else if (nextPreset === 'month') {
      start.setDate(1);
    } else {
      start.setDate(today.getDate() - 29);
    }
    setPreset(nextPreset);
    setStartDate(isoDate(start));
    setEndDate(isoDate(today));
  };

  const handleExportCsv = async () => {
    setExportError(null);
    setExporting(true);
    try {
      const res = await api.get('/admin/reports/export', {
        params: {
          report_type: reportType,
          format: 'csv',
          ...(startDate ? { start_date: startDate } : {}),
          ...(endDate ? { end_date: endDate } : {}),
        },
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `arbiter-${reportType}-${startDate || 'all'}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (isAxiosError(err) && err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text) as { message?: string };
          if (parsed?.message) {
            setExportError(parsed.message);
            return;
          }
        } catch {
          // Fall back
        }
      }
      setExportError(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const stats = (data?.stats ?? data?.summary ?? null) as Record<string, unknown> | null;

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <Seo title="Reports & CSV Export" path="/manage/admin/reports" />

      {/* Compact Report Selector Cards */}
      <section className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {REPORT_CARDS.map(({ id, label, desc, Icon }) => {
          const active = reportType === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setReportType(id)}
              className={cn(
                'min-w-0 rounded-2xl border p-2.5 text-left transition-all sm:rounded-3xl sm:p-4',
                active
                  ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                  : 'border-ink-100 bg-white text-brand-black hover:border-brand-green/40',
              )}
            >
              <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-2">
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-lg sm:size-9 sm:rounded-xl',
                    active ? 'bg-white/15 text-white' : 'bg-leaf-50 text-brand-green-dark',
                  )}
                >
                  <Icon className="size-3.5 sm:size-4.5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-bold leading-tight sm:text-base">{label}</p>
                  <p className={cn('line-clamp-1 text-[10px] sm:text-[11px]', active ? 'text-white/75' : 'text-ink-500')}>
                    {desc}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Compact Date Filters + Presets + Export */}
      <section className="space-y-2.5 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <ScrollStrip fadeFrom="white" className="min-w-0 flex-1" contentClassName="gap-1.5">
            {(
              [
                ['week', 'This Week'],
                ['month', 'This Month'],
                ['last30', 'Last 30 Days'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPreset(k)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:py-1.5 sm:text-xs',
                  preset === k
                    ? 'bg-brand-black text-white'
                    : 'bg-ink-100 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                )}
              >
                {lbl}
              </button>
            ))}
          </ScrollStrip>

          <Button size="sm" onClick={() => void handleExportCsv()} loading={exporting} className="h-8 shrink-0 px-3 text-xs">
            <Download className="size-3.5" aria-hidden />
            <span>Export</span>
            <span className="hidden sm:inline">CSV</span>
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <Field label="Start Date" className="space-y-1 text-xs">
            {(p) => (
              <Input
                {...p}
                type="date"
                className="h-9 px-2.5 text-xs sm:h-10 sm:px-3 sm:text-sm"
                value={startDate}
                onChange={(e) => {
                  setPreset('custom');
                  setStartDate(e.target.value);
                }}
              />
            )}
          </Field>
          <Field label="End Date" className="space-y-1 text-xs">
            {(p) => (
              <Input
                {...p}
                type="date"
                className="h-9 px-2.5 text-xs sm:h-10 sm:px-3 sm:text-sm"
                value={endDate}
                onChange={(e) => {
                  setPreset('custom');
                  setEndDate(e.target.value);
                }}
              />
            )}
          </Field>
        </div>
      </section>

      {exportError && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{exportError}</div>}

      <section className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="size-4.5 text-brand-green-dark sm:size-5" aria-hidden />
          <h2 className="font-display text-base font-bold capitalize sm:text-xl">{activeCard.label} Summary</h2>
        </div>

        {isLoading ? (
          <Skeleton className="mt-3 h-32 rounded-2xl sm:mt-4 sm:h-36" />
        ) : stats ? (
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:gap-3 lg:grid-cols-4">
            {Object.entries(stats).map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-2xl bg-ink-50 p-3 sm:p-4">
                <dt className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500 sm:text-[11px]">
                  {k.replace(/_/g, ' ')}
                </dt>
                <dd className="mt-1 truncate font-display text-lg font-bold tabular-nums text-brand-green-dark sm:text-2xl">
                  {formatReportStatValue(v)}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <pre className="mt-3 max-h-96 overflow-auto rounded-2xl bg-brand-black p-4 text-xs text-leaf-100 sm:mt-4">
            {JSON.stringify(data ?? {}, null, 2)}
          </pre>
        )}
      </section>
    </div>
  );
}
