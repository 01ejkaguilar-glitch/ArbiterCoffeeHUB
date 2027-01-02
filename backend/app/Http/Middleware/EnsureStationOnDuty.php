<?php

namespace App\Http\Middleware;

use App\Models\Employee;
use App\Services\AuditLogService;
use App\Services\StationDutyGateService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class EnsureStationOnDuty
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next, string $station = 'pos'): Response
    {
        $user = $request->user();
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Authentication required.',
            ], 401);
        }

        $result = app(StationDutyGateService::class)->evaluate($user, $station);

        if ($result['allowed']) {
            return $next($request);
        }

        try {
            $cacheKey = sprintf('station_duty_audit:%d:%s:%s', $user->id, $result['station'], (string) $result['code']);
            if (Cache::add($cacheKey, 1, now()->addMinutes(5))) {
                app(AuditLogService::class)->record(
                    'security',
                    'station_off_duty_blocked',
                    "Blocked off-duty {$result['station']} access for {$user->email} ({$result['code']})",
                    $request,
                    $user,
                    Employee::class,
                    $user->id,
                    [
                        'station' => $result['station'],
                        'code' => $result['code'],
                        'mode' => $result['mode'],
                        'path' => $request->path(),
                    ],
                    'warning'
                );
            }
        } catch (\Throwable) {
            // Never mask the 403 gate denial if audit logging fails
        }

        return response()->json([
            'success' => false,
            'message' => $result['message'],
            'errors' => [
                'code' => $result['code'],
                'station' => $result['station'],
                'mode' => $result['mode'],
                'can_clock_in_to_unlock' => $result['can_clock_in_to_unlock'],
                'shift' => $result['shift'],
            ],
        ], 403);
    }
}
