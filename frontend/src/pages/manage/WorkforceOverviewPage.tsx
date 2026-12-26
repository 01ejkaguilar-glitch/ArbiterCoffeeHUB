import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Check, Clock, Users, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import {
  useAttendanceSummary,
  useEmployeeStatistics,
  useLowStockItems,
  useWorkforceLeaveRequests,
} from '@/lib/manageQueries';
import { errorMessage, putData } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export default function WorkforceOverviewPage() {
  const queryClient = useQueryClient();
  const { data: empStats, isLoading: loadingEmp } = useEmployeeStatistics();
  const { data: attSummary } = useAttendanceSummary();
  const { data: leaves = [], isLoading: loadingLeaves } = useWorkforceLeaveRequests();
  const { data: lowStock = [] } = useLowStockItems();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingLeaves = leaves.filter((l) => l.status === 'pending');

  const handleLeaveDecision = async (id: number, status: 'approved' | 'rejected') => {
    setError(null);
    setBusyId(id);
    try {
      await putData(`/workforce/leave-requests/${id}`, { status });
      await queryClient.invalidateQueries({ queryKey: ['manage', 'leave-requests'] });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <Seo title="Workforce Overview" path="/manage/workforce" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-xl font-bold sm:text-2xl lg:text-3xl">Team & Operations Overview</h1>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to="/manage/workforce/shifts" size="sm">Shift Scheduler</ButtonLink>
          <ButtonLink to="/manage/workforce/inventory" variant="outline" size="sm">Inventory</ButtonLink>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {loadingEmp ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl sm:h-28 sm:rounded-3xl" />)
        ) : (
          [
            { label: 'Total Employees', value: String(empStats?.total_employees ?? 0), Icon: Users },
            { label: 'Active Staff', value: String(empStats?.active_employees ?? 0), Icon: Users },
            { label: 'Pending Leave', value: String(pendingLeaves.length), Icon: Clock },
            { label: 'Low Stock Alerts', value: String(lowStock.length), Icon: AlertTriangle },
          ].map(({ label, value, Icon }) => (
            <div key={label} className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-500 sm:text-xs">{label}</span>
                <Icon className="size-3.5 shrink-0 text-brand-green sm:size-4" aria-hidden />
              </div>
              <p className="mt-1.5 font-display text-xl font-bold text-brand-black sm:mt-3 sm:text-3xl">{value}</p>
            </div>
          ))
        )}
      </div>

      {attSummary && Object.keys(attSummary).length > 0 && (
        <div className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6">
          <h2 className="font-display text-lg font-bold sm:text-xl">Attendance Summary</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {Object.entries(attSummary).slice(0, 4).map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-ink-50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wider text-ink-500">{k.replace(/_/g, ' ')}</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-brand-green-dark">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Pending Leave Requests */}
        <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Pending Leave Approvals</h2>
            <Link to="/manage/workforce/team" className="text-xs font-semibold text-brand-green-dark hover:text-brand-green">
              All team →
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {loadingLeaves ? (
              <Skeleton className="h-28 rounded-2xl" />
            ) : pendingLeaves.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-500">No pending leave requests.</p>
            ) : (
              pendingLeaves.slice(0, 5).map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-ink-50 p-4">
                  <div>
                    <p className="font-semibold text-brand-black">
                      {l.employee?.user?.name ?? `Employee #${l.employee_id ?? l.id}`}
                    </p>
                    <p className="text-xs text-ink-500 capitalize">
                      {l.type} · {formatDate(l.start_date)} – {formatDate(l.end_date)}
                    </p>
                    <p className="mt-1 text-xs text-ink-700">{l.reason}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      loading={busyId === l.id}
                      onClick={() => void handleLeaveDecision(l.id, 'approved')}
                    >
                      <Check className="size-3.5" aria-hidden /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={busyId === l.id}
                      onClick={() => void handleLeaveDecision(l.id, 'rejected')}
                      className="border-red-300 text-red-700 hover:bg-red-600 hover:text-white"
                    >
                      <X className="size-3.5" aria-hidden /> Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Low Stock Alerts */}
        <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Low Stock Inventory Alerts</h2>
            <Link to="/manage/workforce/inventory" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green-dark hover:text-brand-green">
              Restock <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {lowStock.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-500">All inventory items are above reorder levels.</p>
            ) : (
              lowStock.slice(0, 6).map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <div>
                    <p className="font-semibold text-brand-black">{item.name}</p>
                    <p className="text-xs text-amber-900 capitalize">{item.type} · Reorder at {item.reorder_level} {item.unit}</p>
                  </div>
                  <Badge tone="dark">{item.quantity} {item.unit}</Badge>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
