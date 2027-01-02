<?php

namespace App\Services;

use App\Http\Middleware\CacheResponse;
use App\Models\Announcement;
use App\Models\SystemConfig;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class OperatingHoursService
{
    public const WEEKLY_KEY = 'operating_hours';

    public const OVERRIDES_KEY = 'operating_hours_overrides';

    public const SHOP_TIMEZONE = 'Asia/Manila';

    /**
     * @return array<string, array{open: string, close: string, is_open: bool}>
     */
    public function getDefaultWeeklyHours(): array
    {
        return [
            'monday' => ['open' => '00:00', 'close' => '00:00', 'is_open' => false],
            'tuesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'wednesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'thursday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'friday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'saturday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'sunday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
        ];
    }

    /**
     * @return array<string, array{open: string, close: string, is_open: bool}>
     */
    public function getWeeklyHours(): array
    {
        $raw = SystemConfig::getValue(self::WEEKLY_KEY, $this->getDefaultWeeklyHours());
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        $defaults = $this->getDefaultWeeklyHours();
        if (!is_array($raw)) {
            return $defaults;
        }

        $out = [];
        foreach ($defaults as $day => $def) {
            $entry = isset($raw[$day]) && is_array($raw[$day]) ? $raw[$day] : $def;
            $out[$day] = [
                'open' => $this->normalizeTime($entry['open'] ?? $def['open']),
                'close' => $this->normalizeTime($entry['close'] ?? $def['close']),
                'is_open' => array_key_exists('is_open', $entry) ? (bool) $entry['is_open'] : $def['is_open'],
            ];
        }

        return $out;
    }

    /**
     * @return array<int, array{
     *     id: string,
     *     label: string,
     *     start_date: string,
     *     end_date: string,
     *     is_open: bool,
     *     open: string,
     *     close: string,
     *     note: string|null
     * }>
     */
    public function getOverrides(): array
    {
        $raw = null;
        try {
            $raw = SystemConfig::getValue(self::OVERRIDES_KEY, []);
        } catch (\Throwable) {
            $raw = [];
        }

        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : [];
        }

        return $this->normalizeOverrides(is_array($raw) ? $raw : []);
    }

    /**
     * @param  array<int, mixed>  $items
     * @return array<int, array{
     *     id: string,
     *     label: string,
     *     start_date: string,
     *     end_date: string,
     *     is_open: bool,
     *     open: string,
     *     close: string,
     *     note: string|null
     * }>
     */
    public function normalizeOverrides(array $items): array
    {
        $normalized = [];

        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }

            $label = trim((string) ($item['label'] ?? ''));
            $startDate = trim((string) ($item['start_date'] ?? ''));
            $endDate = trim((string) ($item['end_date'] ?? $startDate));

            if (
                $label === ''
                || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $startDate)
                || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $endDate)
            ) {
                continue;
            }

            if ($endDate < $startDate) {
                $endDate = $startDate;
            }

            $isOpen = (bool) ($item['is_open'] ?? false);
            $open = $isOpen ? $this->normalizeTime($item['open'] ?? '09:00') : '00:00';
            $close = $isOpen ? $this->normalizeTime($item['close'] ?? '21:00') : '00:00';

            $rawId = trim((string) ($item['id'] ?? ''));
            $id = $rawId !== '' ? substr($rawId, 0, 64) : (string) Str::uuid();

            $noteRaw = isset($item['note']) && is_string($item['note']) ? trim($item['note']) : '';
            $note = $noteRaw !== '' ? $noteRaw : null;

            $normalized[] = [
                'id' => $id,
                'label' => $label,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'is_open' => $isOpen,
                'open' => $open,
                'close' => $close,
                'note' => $note,
            ];
        }

        usort($normalized, static function (array $a, array $b): int {
            $cmp = strcmp($a['start_date'], $b['start_date']);
            if ($cmp !== 0) {
                return $cmp;
            }
            $cmpEnd = strcmp($a['end_date'], $b['end_date']);
            if ($cmpEnd !== 0) {
                return $cmpEnd;
            }

            return strcmp($a['label'], $b['label']);
        });

        return array_values($normalized);
    }

    /**
     * @param  array<int, mixed>  $overrides
     * @return array<int, array<string, mixed>>
     */
    public function saveOverrides(array $overrides): array
    {
        $normalized = $this->normalizeOverrides($overrides);

        SystemConfig::setValue(
            self::OVERRIDES_KEY,
            $normalized,
            'json',
            'Advance temporary & holiday operating hours schedule overrides (Asia/Manila)'
        );

        CacheResponse::invalidate();

        return $normalized;
    }

    /**
     * @return array{
     *     day: string,
     *     date: string,
     *     is_open: bool,
     *     open: string,
     *     close: string,
     *     override: array<string, mixed>|null
     * }
     */
    public function getEffectiveHoursForDate(string $dateString): array
    {
        $date = Carbon::parse($dateString, self::SHOP_TIMEZONE)->toDateString();
        $day = strtolower(Carbon::parse($date, self::SHOP_TIMEZONE)->format('l'));

        $matched = $this->findOverrideForDate($this->getOverrides(), $date);
        if ($matched !== null) {
            return [
                'day' => $day,
                'date' => $date,
                'is_open' => $matched['is_open'],
                'open' => $matched['open'],
                'close' => $matched['close'],
                'override' => $matched,
            ];
        }

        $weekly = $this->getWeeklyHours();
        $dayHours = $weekly[$day] ?? ['open' => '09:00', 'close' => '21:00', 'is_open' => $day !== 'monday'];

        return [
            'day' => $day,
            'date' => $date,
            'is_open' => (bool) $dayHours['is_open'],
            'open' => $dayHours['open'],
            'close' => $dayHours['close'],
            'override' => null,
        ];
    }

    /**
     * Public API payload keeping weekly day keys at top level for backward compatibility.
     *
     * @return array<string, mixed>
     */
    public function getPublicPayload(): array
    {
        return array_merge($this->getWeeklyHours(), [
            'temporary_schedules' => $this->getOverrides(),
        ]);
    }

    /**
     * Find the best matching override for a YYYY-MM-DD date.
     * If multiple overlap, prefers the narrowest date span, then the latest entry.
     *
     * @param  array<int, array<string, mixed>>  $overrides
     * @return array<string, mixed>|null
     */
    public function findOverrideForDate(array $overrides, string $date): ?array
    {
        $best = null;
        $bestSpan = PHP_INT_MAX;

        foreach ($overrides as $override) {
            if ($override['start_date'] <= $date && $override['end_date'] >= $date) {
                $span = Carbon::parse($override['start_date'], self::SHOP_TIMEZONE)
                    ->diffInDays(Carbon::parse($override['end_date'], self::SHOP_TIMEZONE));
                if ($best === null || $span <= $bestSpan) {
                    $best = $override;
                    $bestSpan = $span;
                }
            }
        }

        return $best;
    }

    /**
     * Publish a public Announcement and notify customers subscribed to shop updates.
     *
     * @param  array<string, mixed>  $override
     */
    public function publishAnnouncementForOverride(array $override, User $author): Announcement
    {
        $start = Carbon::parse($override['start_date'], self::SHOP_TIMEZONE);
        $end = Carbon::parse($override['end_date'], self::SHOP_TIMEZONE);
        $dateLabel = $override['start_date'] === $override['end_date']
            ? $start->format('M j, Y')
            : $start->format('M j') . ' – ' . $end->format('M j, Y');

        if (!empty($override['is_open'])) {
            $openLabel = Carbon::createFromFormat('H:i', $override['open'], self::SHOP_TIMEZONE)->format('g:i A');
            $closeLabel = Carbon::createFromFormat('H:i', $override['close'], self::SHOP_TIMEZONE)->format('g:i A');
            $hoursLine = "Special hours: {$openLabel} – {$closeLabel}.";
        } else {
            $hoursLine = 'The café will be closed all day.';
        }

        $contentParts = [
            "Date: {$dateLabel}",
            $hoursLine,
        ];
        if (!empty($override['note'])) {
            $contentParts[] = (string) $override['note'];
        }
        $contentParts[] = 'Regular weekly operating hours resume automatically afterward.';

        $appTz = (string) config('app.timezone', 'UTC');
        $expiresAt = $end->copy()->endOfDay()->setTimezone($appTz);

        $announcement = Announcement::create([
            'title' => "Schedule Update: {$override['label']}",
            'content' => implode("\n\n", $contentParts),
            'category' => 'update',
            'audience' => 'public',
            'is_published' => true,
            'is_pinned' => false,
            'published_at' => now(),
            'expires_at' => $expiresAt,
            'created_by' => $author->id,
        ]);

        CacheResponse::invalidate();

        try {
            $orderAlerts = app(OrderAlertService::class);
            $alert = new AppAlertNotification(
                title: "Schedule Update · {$override['label']}",
                message: "{$dateLabel}: {$hoursLine}",
                type: 'announcement',
                actionUrl: '/visit',
                actionLabel: 'View Hours',
                tag: 'schedule-update-' . $announcement->id,
                data: [
                    'announcement_id' => $announcement->id,
                    'override_id' => $override['id'],
                    'start_date' => $override['start_date'],
                    'end_date' => $override['end_date'],
                ],
            );

            User::whereHas('roles', function ($q): void {
                $q->where('name', 'customer');
            })->with('customerProfile')->chunkById(200, function ($users) use ($orderAlerts, $alert): void {
                foreach ($users as $user) {
                    if (!$user instanceof User) {
                        continue;
                    }
                    if (!$orderAlerts->getPreferencesForUser($user)['announcements_and_promos']) {
                        continue;
                    }
                    $user->notifyNow($alert);
                }
            });
        } catch (\Throwable $e) {
            Log::warning('Failed to notify customers of temporary schedule announcement', [
                'error' => $e->getMessage(),
                'override_id' => $override['id'],
            ]);
        }

        return $announcement;
    }

    private function normalizeTime(mixed $value): string
    {
        if (!is_string($value)) {
            return '09:00';
        }
        $trimmed = trim($value);
        if (preg_match('/^([01]\d|2[0-3]):([0-5]\d)/', $trimmed, $m)) {
            return "{$m[1]}:{$m[2]}";
        }

        return '09:00';
    }
}
