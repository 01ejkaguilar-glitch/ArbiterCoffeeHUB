import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CheckSquare, Coffee, Download, FileSpreadsheet, Users } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/primitives';
import { api, errorMessage, getData } from '@/lib/api';
import { cn } from '@/lib/utils';

type ReportType = 'attendance' | 'leave_ot' | 'task_completion' | 'bean_usage';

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

  const applyPreset = (preset: 'week' | 'month' | 'last30') => {
    const today = new Date();
    const start = new Date(today);
    if (preset === 'week') {
      const day = today.getDay();
      start.setDate(today.getDate() - (day === 0 ? 6 : day - 1));
    } else if (preset === 'month') {
      start.setDate(1);
    } else {
      start.setDate(today.getDate() - 29);
    }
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
    <div className="space-y-4 sm:space-y-5">
      <Seo title="Reports & CSV Export" path="/manage/admin/reports" />

      {/* Interactive Report Selector Cards */}
      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
        {REPORT_CARDS.map(({ id, label, desc, Icon }) => {
          const active = reportType === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setReportType(id)}
              className={cn(
                'flex flex-col items-start rounded-2xl border p-4 text-left transition-all sm:rounded-3xl',
                active
                  ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                  : 'border-ink-100 bg-white text-brand-black hover:border-brand-green/40',
              )}
            >
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-xl',
                  active ? 'bg-white/15 text-white' : 'bg-leaf-50 text-brand-green-dark',
                )}
              >
                <Icon className="size-4.5" aria-hidden />
              </span>
              <span className="mt-2.5 font-display text-sm font-bold sm:text-base">{label}</span>
              <span className={cn('text-[11px]', active ? 'text-white/75' : 'text-ink-500')}>{desc}</span>
            </button>
          );
        })}
      </section>

      {/* Date Filters + Presets + Export */}
      <section className="space-y-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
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
                className="rounded-full bg-ink-100 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark"
              >
                {lbl}
              </button>
            ))}
          </div>

          <Button size="sm" onClick={() => void handleExportCsv()} loading={exporting}>
            <Download className="size-4" aria-hidden /> Export CSV
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Start Date">
            {(p) => <Input {...p} type="date" className="h-11" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}
          </Field>
          <Field label="End Date">
            {(p) => <Input {...p} type="date" className="h-11" value={endDate} onChange={(e) => setEndDate(e.target.value)} />}
          </Field>
        </div>
      </section>

      {exportError && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{exportError}</div>}

      <section className="rounded-3xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="size-5 text-brand-green-dark" aria-hidden />
          <h2 className="font-display text-lg font-bold capitalize sm:text-xl">{activeCard.label} Summary</h2>
        </div>

        {isLoading ? (
          <Skeleton className="mt-4 h-36 rounded-2xl" />
        ) : stats ? (
          <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Object.entries(stats).map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-ink-50 p-3.5 sm:p-4">
                <dt className="truncate text-[11px] font-semibold uppercase tracking-wider text-ink-500">{k.replace(/_/g, ' ')}</dt>
                <dd className="mt-1 font-display text-xl font-bold tabular-nums text-brand-green-dark sm:text-2xl">{formatReportStatValue(v)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <pre className="mt-4 max-h-96 overflow-auto rounded-2xl bg-brand-black p-4 text-xs text-leaf-100">
            {JSON.stringify(data ?? {}, null, 2)}
          </pre>
        )}
      </section>
    </div>
  );
}
