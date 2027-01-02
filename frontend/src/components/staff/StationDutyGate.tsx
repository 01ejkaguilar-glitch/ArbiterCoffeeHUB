import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  Clock,
  LocateFixed,
  Lock,
  LogIn,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/primitives';
import { useClockIn, useStationDutyStatus } from '@/lib/staffQueries';
import { errorMessage } from '@/lib/api';
import {
  formatDistance,
  haversineDistanceMeters,
  requestCurrentPosition,
} from '@/lib/geofence';
import { cn } from '@/lib/utils';
import type { StationDutyStatus } from '@/types/api';

function reasonBadgeLabel(code: StationDutyStatus['code']): string {
  switch (code) {
    case 'NOT_CLOCKED_IN':
      return 'Off Duty';
    case 'ALREADY_CLOCKED_OUT':
      return 'Shift Ended';
    case 'OUTSIDE_SHIFT_HOURS':
      return 'Outside Shift Hours';
    case 'NO_SHIFT_TODAY':
      return 'No Shift Today';
    case 'NO_EMPLOYEE_PROFILE':
      return 'No Staff Profile';
    default:
      return 'Locked';
  }
}

export function StationDutyGate({
  station,
  title,
  children,
}: {
  station: 'pos' | 'barista' | 'kitchen';
  title: string;
  children: ReactNode;
}) {
  const { data: duty, isLoading, isFetching, refetch } = useStationDutyStatus(station);
  const clockIn = useClockIn();

  const [locating, setLocating] = useState(false);
  const [clockError, setClockError] = useState<string | null>(null);
  const [distanceNote, setDistanceNote] = useState<{
    distanceMeters: number;
    withinRange: boolean;
  } | null>(null);

  if (isLoading) {
    return (
      <div className="container-page space-y-4 py-8">
        <Skeleton className="h-24 rounded-3xl bg-white/10" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-56 rounded-3xl bg-white/10" />
          <Skeleton className="h-56 rounded-3xl bg-white/10" />
          <Skeleton className="h-56 rounded-3xl bg-white/10" />
        </div>
      </div>
    );
  }

  if (duty && !duty.allowed) {
    const geofence = duty.geofence;
    const radiusLabel = formatDistance(geofence.radius_meters);

    const handleQuickClockIn = async () => {
      setClockError(null);
      try {
        setLocating(true);
        const coords = await requestCurrentPosition();
        setLocating(false);
        const distanceMeters = Math.round(
          haversineDistanceMeters(
            coords.latitude,
            coords.longitude,
            geofence.shop_latitude,
            geofence.shop_longitude,
          ),
        );
        setDistanceNote({
          distanceMeters,
          withinRange: !geofence.enabled || distanceMeters <= geofence.radius_meters,
        });
        await clockIn.mutateAsync(coords);
        await refetch();
      } catch (err) {
        setLocating(false);
        setClockError(
          err instanceof Error && !('response' in err)
            ? err.message
            : errorMessage(err),
        );
      }
    };

    return (
      <div className="container-page flex min-h-[65vh] items-center justify-center py-8 sm:py-12">
        <section className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-amber-400/25 bg-linear-to-br from-[#16231a] via-brand-black to-brand-black p-5 shadow-2xl sm:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-amber-400/10 blur-3xl"
          />

          <div className="relative space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/15 text-amber-300">
                  <Lock className="size-5.5" aria-hidden />
                </span>
                <div>
                  <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-200">
                    {reasonBadgeLabel(duty.code)}
                  </span>
                  <h1 className="mt-1 font-display text-xl font-bold text-white sm:text-2xl">
                    {title} Locked
                  </h1>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
                disabled={isFetching}
                aria-label="Refresh duty status"
                className="size-9 shrink-0 border-white/15 bg-white/5 p-0 text-white hover:bg-white/10"
              >
                <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
              </Button>
            </div>

            <p className="text-sm leading-relaxed text-white/80">{duty.message}</p>

            {duty.shift && (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <CalendarClock className="size-4" aria-hidden />
                  Today’s Scheduled Shift
                </div>
                <p className="mt-1.5 font-display text-lg font-bold text-white tabular-nums">
                  {duty.shift.start_label} – {duty.shift.end_label}
                </p>
                <p className="mt-0.5 text-xs text-white/65">
                  Station access window: {duty.shift.window_start_label} – {duty.shift.window_end_label} (Asia/Manila)
                </p>
              </div>
            )}

            {duty.can_clock_in_to_unlock && (
              <div className="space-y-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/8 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/75">
                  {geofence.enabled ? (
                    <>
                      <MapPin className="size-3.5 shrink-0 text-emerald-300" aria-hidden />
                      <span>
                        GPS verification required within <strong className="text-white">{radiusLabel}</strong> of{' '}
                        <strong className="text-white">{geofence.shop_name}</strong>.
                      </span>
                    </>
                  ) : (
                    <>
                      <LocateFixed className="size-3.5 shrink-0 text-emerald-300" aria-hidden />
                      <span>Clock in now to start your shift and unlock {title}.</span>
                    </>
                  )}
                </div>

                {distanceNote && (
                  <p
                    className={cn(
                      'text-xs font-semibold',
                      distanceNote.withinRange ? 'text-emerald-300' : 'text-amber-200',
                    )}
                  >
                    Last GPS reading: {formatDistance(distanceNote.distanceMeters)} from shop{' '}
                    {distanceNote.withinRange ? '(within range)' : `(outside ${radiusLabel})`}
                  </p>
                )}

                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  loading={locating || clockIn.isPending}
                  onClick={() => void handleQuickClockIn()}
                >
                  <LogIn className="size-4" aria-hidden />
                  {locating ? 'Verifying Location...' : `Clock In to Unlock ${title}`}
                </Button>
              </div>
            )}

            {clockError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-100"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-300" aria-hidden />
                <span>{clockError}</span>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
              <Link
                to="/staff/me"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:text-emerald-200"
              >
                <Clock className="size-3.5" aria-hidden />
                Open My Shift &amp; Tasks
              </Link>
              <span className="text-[11px] text-white/45">
                Need help? Ask an Admin or Manager to adjust your shift.
              </span>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <>
      {duty && duty.minutes_until_lock !== null && duty.minutes_until_lock <= 30 && (
        <div
          role="status"
          className="border-b border-amber-400/30 bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-100"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0 text-amber-300" aria-hidden />
            Shift access window ends in <strong>{duty.minutes_until_lock} min</strong>
            {duty.shift?.window_end_label ? ` (${duty.shift.window_end_label})` : ''}. Finish open tickets or ask a manager to extend your shift.
          </span>
        </div>
      )}
      {children}
    </>
  );
}
