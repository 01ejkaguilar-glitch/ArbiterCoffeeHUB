import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/primitives';
import { api, errorMessage, getData } from '@/lib/api';

type ReportType = 'attendance' | 'leave_ot' | 'task_completion' | 'bean_usage';

const ENDPOINTS: Record<ReportType, string> = {
  attendance: '/admin/reports/attendance',
  leave_ot: '/admin/reports/leave-ot',
  task_completion: '/admin/reports/task-completion',
  bean_usage: '/admin/reports/bean-usage',
};

function formatReportStatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') {
    const record = value as { name?: string; title?: string };
    return record.name ?? record.title ?? JSON.stringify(value);
  }
  return String(value);
}

export default function AdminReportsPage() {
  const [reportType, setReportType] = useState<ReportType>('attendance');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toLocaleDateString('en-CA');
  });
  const [endDate, setEndDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['manage', 'admin', 'report', reportType, startDate, endDate],
    queryFn: () =>
      getData<Record<string, unknown>>(ENDPOINTS[reportType], {
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      }),
  });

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
          // Fall back to default errorMessage below
        }
      }
      setExportError(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const stats = (data?.stats ?? data?.summary ?? null) as Record<string, unknown> | null;

  return (
    <div className="space-y-6">
      <Seo title="Reports & CSV Export" path="/manage/admin/reports" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">Admin Console</p>
          <h1 className="font-display text-3xl font-bold">Operational Reports & Export</h1>
        </div>
        <Button onClick={() => void handleExportCsv()} loading={exporting}>
          <Download className="size-4" aria-hidden /> Export CSV
        </Button>
      </div>

      <div className="grid gap-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:grid-cols-3">
        <Field label="Report Type">
          {(p) => (
            <Select {...p} value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)}>
              <option value="attendance">Attendance Report</option>
              <option value="leave_ot">Leave & Overtime Report</option>
              <option value="task_completion">Task Completion Report</option>
              <option value="bean_usage">Coffee Bean Usage Report</option>
            </Select>
          )}
        </Field>
        <Field label="Start Date">
          {(p) => <Input {...p} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}
        </Field>
        <Field label="End Date">
          {(p) => <Input {...p} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />}
        </Field>
      </div>

      {exportError && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{exportError}</div>}

      <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="size-5 text-brand-green-dark" aria-hidden />
          <h2 className="font-display text-xl font-bold capitalize">{reportType.replace('_', ' ')} Summary</h2>
        </div>

        {isLoading ? (
          <Skeleton className="mt-4 h-36 rounded-2xl" />
        ) : stats ? (
          <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(stats).map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-ink-50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wider text-ink-500">{k.replace(/_/g, ' ')}</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-brand-green-dark">{formatReportStatValue(v)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <pre className="mt-4 overflow-x-auto rounded-2xl bg-ink-50 p-4 text-xs text-ink-700">
            {JSON.stringify(data ?? {}, null, 2)}
          </pre>
        )}
      </section>
    </div>
  );
}
