<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Models\AuditLog;
use App\Models\Order;
use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SystemAdvancedController extends BaseController
{
    private const BACKUP_DIR = 'backups';
    private const BACKUP_SKIP_TABLES = [
        'cache',
        'cache_locks',
        'sessions',
        'personal_access_tokens',
        'password_reset_tokens',
    ];

    /* ----------------------------------------------------------------------
     | Audited "View As" Impersonation (15-minute scoped Sanctum token)
     | -------------------------------------------------------------------- */

    public function impersonate(Request $request, int $userId): JsonResponse
    {
        $validated = $request->validate([
            'reason' => 'required|string|min:5|max:200',
        ]);

        /** @var User $actor */
        $actor = $request->user();

        if ((int) $actor->id === $userId) {
            return $this->sendError('You are already signed in as yourself.', 422);
        }

        $target = User::with('roles:id,name')->find($userId);
        if (!$target) {
            return $this->sendNotFound('User not found or deactivated.');
        }

        if ($target->hasRole('super-admin')) {
            return $this->sendForbidden('Cannot impersonate another super-admin account.');
        }

        $cleanReason = trim(preg_replace('/\s+/', ' ', str_replace(':', ' ', $validated['reason'])) ?? '');
        $tokenName = 'impersonation:' . $actor->id . ':' . Str::limit($cleanReason, 80, '');
        $expiresAt = now()->addMinutes(15);

        $issued = $target->createToken($tokenName, ['impersonate'], $expiresAt);
        $roles = $target->getRoleNames()->values()->all();
        $primaryRole = $roles[0] ?? 'customer';

        app(AuditLogService::class)->record(
            'security',
            'impersonation_started',
            "Started audited View As session for {$target->email} — Reason: {$cleanReason}",
            $request,
            $actor,
            User::class,
            $target->id,
            [
                'target_id' => $target->id,
                'target_email' => $target->email,
                'target_roles' => $roles,
                'reason' => $cleanReason,
                'expires_at' => $expiresAt->toISOString(),
            ],
            'warning'
        );

        return $this->sendResponse([
            'token' => $issued->plainTextToken,
            'expires_at' => $expiresAt->toISOString(),
            'user' => [
                'id' => $target->id,
                'name' => $target->name,
                'email' => $target->email,
                'role' => $primaryRole,
                'roles' => $roles,
                'profile_picture' => $target->customerProfile?->profile_picture,
                'impersonation' => [
                    'active' => true,
                    'actor_id' => $actor->id,
                    'reason' => $cleanReason,
                    'expires_at' => $expiresAt->toISOString(),
                ],
            ],
        ], "Now viewing as {$target->name}");
    }

    /* ----------------------------------------------------------------------
     | Security & Fraud Anomaly Center
     | -------------------------------------------------------------------- */

    public function securityOverview(): JsonResponse
    {
        $since7d = now()->subDays(6)->startOfDay();
        $since30d = now()->subDays(30);

        // 7-day authentication heatmap
        $authLogs = AuditLog::query()
            ->where('event_type', 'authentication')
            ->where('created_at', '>=', $since7d)
            ->get(['action', 'severity', 'actor_email', 'ip_address', 'created_at']);

        $days = [];
        for ($i = 6; $i >= 0; $i--) {
            $date = now()->subDays($i)->toDateString();
            $days[$date] = ['date' => $date, 'succeeded' => 0, 'failed' => 0];
        }

        $ipCounts = [];
        $emailCounts = [];

        foreach ($authLogs as $log) {
            $date = $log->created_at?->toDateString();
            $isFailure = $log->severity !== 'info' || str_starts_with((string) $log->action, 'failed_');
            if ($date && isset($days[$date])) {
                if ($isFailure) {
                    $days[$date]['failed']++;
                } else {
                    $days[$date]['succeeded']++;
                }
            }
            if ($isFailure) {
                $ip = trim((string) ($log->ip_address ?? ''));
                if ($ip !== '') {
                    $ipCounts[$ip] = ($ipCounts[$ip] ?? 0) + 1;
                }
                $email = trim((string) ($log->actor_email ?? ''));
                if ($email !== '') {
                    $emailCounts[$email] = ($emailCounts[$email] ?? 0) + 1;
                }
            }
        }

        arsort($ipCounts);
        arsort($emailCounts);

        $topFailedIps = [];
        foreach (array_slice($ipCounts, 0, 10, true) as $ip => $count) {
            $topFailedIps[] = ['ip_address' => $ip, 'count' => $count];
        }

        $topTargetedEmails = [];
        foreach (array_slice($emailCounts, 0, 10, true) as $email => $count) {
            $topTargetedEmails[] = ['email' => $email, 'count' => $count];
        }

        // Locked accounts
        $lockedAccounts = User::query()
            ->whereNotNull('locked_until')
            ->where('locked_until', '>', now())
            ->orderByDesc('locked_until')
            ->get(['id', 'name', 'email', 'failed_login_attempts', 'locked_until'])
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'failed_login_attempts' => (int) $u->failed_login_attempts,
                'locked_until' => $u->locked_until?->toISOString(),
            ])
            ->values();

        // POS & Loyalty Fraud Detection Alerts (30d)
        $cancelledCount = 0;
        $cancelledTotal = 0.0;
        $thresholdCancellations = [];
        $staffVoidLeaders = [];
        $rapidStampCards = [];

        try {
            $cancelledQuery = Order::query()
                ->where('status', 'cancelled')
                ->where('created_at', '>=', $since30d);

            $cancelledCount = (clone $cancelledQuery)->count();
            $cancelledTotal = round((float) (clone $cancelledQuery)->sum('total_amount'), 2);

            $thresholdCancellations = (clone $cancelledQuery)
                ->with('user:id,name,email')
                ->where('total_amount', '>=', 600)
                ->orderByDesc('created_at')
                ->limit(15)
                ->get(['id', 'order_number', 'user_id', 'barista_id', 'order_type', 'total_amount', 'created_at'])
                ->map(fn (Order $o) => [
                    'id' => $o->id,
                    'order_number' => $o->order_number,
                    'order_type' => $o->order_type,
                    'total_amount' => round((float) $o->total_amount, 2),
                    'customer_email' => $o->user?->email,
                    'created_at' => $o->created_at?->toISOString(),
                ])
                ->all();

            $leaderRows = DB::table('orders')
                ->selectRaw('barista_id, COUNT(*) as void_count, SUM(total_amount) as void_amount')
                ->where('status', 'cancelled')
                ->whereNotNull('barista_id')
                ->where('created_at', '>=', $since30d)
                ->groupBy('barista_id')
                ->havingRaw('COUNT(*) >= 2')
                ->orderByDesc('void_count')
                ->limit(10)
                ->get();

            if ($leaderRows->isNotEmpty()) {
                $staffUsers = User::withTrashed()
                    ->whereIn('id', $leaderRows->pluck('barista_id'))
                    ->get(['id', 'name', 'email'])
                    ->keyBy('id');

                foreach ($leaderRows as $row) {
                    $u = $staffUsers->get($row->barista_id);
                    $staffVoidLeaders[] = [
                        'user_id' => (int) $row->barista_id,
                        'name' => $u?->name ?? "User #{$row->barista_id}",
                        'email' => $u?->email ?? '',
                        'void_count' => (int) $row->void_count,
                        'void_amount' => round((float) $row->void_amount, 2),
                    ];
                }
            }
        } catch (\Throwable $e) {
            Log::warning('POS fraud alert query warning', ['error' => $e->getMessage()]);
        }

        try {
            $stampRows = DB::table('loyalty_stamps')
                ->selectRaw('loyalty_card_id, DATE(stamped_at) as stamp_day, COUNT(*) as stamp_count')
                ->where('stamped_at', '>=', $since30d)
                ->groupBy('loyalty_card_id', DB::raw('DATE(stamped_at)'))
                ->havingRaw('COUNT(*) >= 3')
                ->orderByDesc('stamp_count')
                ->limit(10)
                ->get();

            if ($stampRows->isNotEmpty()) {
                $cards = DB::table('loyalty_cards')
                    ->join('users', 'loyalty_cards.user_id', '=', 'users.id')
                    ->whereIn('loyalty_cards.id', $stampRows->pluck('loyalty_card_id'))
                    ->get(['loyalty_cards.id', 'loyalty_cards.card_number', 'users.email'])
                    ->keyBy('id');

                foreach ($stampRows as $row) {
                    $card = $cards->get($row->loyalty_card_id);
                    $rapidStampCards[] = [
                        'loyalty_card_id' => (int) $row->loyalty_card_id,
                        'card_number' => $card->card_number ?? "#{$row->loyalty_card_id}",
                        'user_email' => $card->email ?? '',
                        'stamp_day' => (string) $row->stamp_day,
                        'stamp_count' => (int) $row->stamp_count,
                    ];
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Loyalty fraud alert query warning', ['error' => $e->getMessage()]);
        }

        return $this->sendResponse([
            'auth_heatmap_7d' => array_values($days),
            'top_failed_ips' => $topFailedIps,
            'top_targeted_emails' => $topTargetedEmails,
            'locked_accounts' => $lockedAccounts,
            'fraud_alerts' => [
                'cancelled_orders_30d' => $cancelledCount,
                'cancelled_amount_30d' => $cancelledTotal,
                'stamp_threshold_cancellations' => $thresholdCancellations,
                'staff_void_leaders' => $staffVoidLeaders,
                'rapid_stamp_cards' => $rapidStampCards,
            ],
        ], 'Security overview retrieved');
    }

    public function unlockAccount(Request $request, int $userId): JsonResponse
    {
        $user = User::withTrashed()->find($userId);
        if (!$user) {
            return $this->sendNotFound('User not found');
        }

        $user->resetFailedLoginAttempts();

        app(AuditLogService::class)->record(
            'security',
            'account_unlocked',
            "Manually unlocked account {$user->email}",
            $request,
            $request->user(),
            User::class,
            $user->id,
            ['target_email' => $user->email],
            'info'
        );

        return $this->sendResponse([
            'user_id' => $user->id,
            'email' => $user->email,
        ], "Unlocked account {$user->email}");
    }

    /* ----------------------------------------------------------------------
     | RA 10173 Data Privacy & Compliance Console (Philippine DPA)
     | -------------------------------------------------------------------- */

    public function privacyUsers(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'search' => 'nullable|string|max:120',
            'include_deleted' => 'nullable|boolean',
            'per_page' => 'nullable|integer|min:1|max:50',
        ]);

        $query = $request->boolean('include_deleted')
            ? User::withTrashed()
            : User::query();

        $query->with('roles:id,name')
            ->withCount(['orders', 'loyaltyCards']);

        if (!empty($validated['search'])) {
            $search = trim($validated['search']);
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        $paginator = $query->orderByDesc('created_at')->paginate((int) ($validated['per_page'] ?? 20));

        $paginator->getCollection()->transform(fn (User $u) => [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'roles' => $u->roles->pluck('name')->values()->all(),
            'orders_count' => (int) $u->orders_count,
            'loyalty_cards_count' => (int) $u->loyalty_cards_count,
            'is_deleted' => $u->trashed(),
            'is_anonymized' => str_ends_with(strtolower($u->email), '@anonymized.local'),
            'is_super_admin' => $u->roles->contains('name', 'super-admin'),
            'created_at' => $u->created_at?->toISOString(),
        ]);

        return $this->sendResponse($paginator, 'Privacy directory retrieved');
    }

    public function exportUserData(Request $request, int $userId): JsonResponse
    {
        $user = User::withTrashed()
            ->with([
                'roles:id,name',
                'customerProfile',
                'orders' => fn ($q) => $q->with('orderItems.product:id,name,price')->orderByDesc('created_at'),
                'loyaltyCards' => fn ($q) => $q->with('stamps')->orderByDesc('id'),
            ])
            ->find($userId);

        if (!$user) {
            return $this->sendNotFound('User not found');
        }

        $addresses = DB::table('addresses')->where('user_id', $user->id)->get()->all();
        $pushCount = $user->pushSubscriptions()->count();

        $profile = $user->customerProfile;
        $payload = [
            'exported_at' => now()->toISOString(),
            'legal_basis' => 'Republic Act No. 10173 (Philippine Data Privacy Act) — Data Portability Export',
            'account' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'email_verified_at' => $user->email_verified_at?->toISOString(),
                'roles' => $user->roles->pluck('name')->values()->all(),
                'google_linked' => $user->google_id !== null,
                'two_factor_enabled' => (bool) $user->two_factor_enabled,
                'created_at' => $user->created_at?->toISOString(),
                'deleted_at' => $user->deleted_at?->toISOString(),
            ],
            'profile' => $profile ? [
                'phone' => $profile->phone,
                'birthday' => $profile->birthday,
                'address' => $profile->address,
                'taste_preferences' => $profile->taste_preferences,
            ] : null,
            'addresses' => $addresses,
            'orders' => $user->orders->map(fn (Order $o) => [
                'id' => $o->id,
                'order_number' => $o->order_number,
                'order_type' => $o->order_type,
                'status' => $o->status,
                'payment_method' => $o->payment_method,
                'payment_status' => $o->payment_status,
                'subtotal' => (float) $o->subtotal,
                'delivery_fee' => (float) $o->delivery_fee,
                'total_amount' => (float) $o->total_amount,
                'notes' => $o->notes,
                'created_at' => $o->created_at?->toISOString(),
                'items' => $o->orderItems->map(fn ($item) => [
                    'product_name' => $item->product?->name,
                    'quantity' => (int) $item->quantity,
                    'unit_price' => (float) $item->unit_price,
                    'special_instructions' => $item->special_instructions,
                ])->all(),
            ])->all(),
            'loyalty_cards' => $user->loyaltyCards->map(fn ($card) => [
                'card_number' => $card->card_number,
                'status' => $card->status,
                'stamps_count' => (int) $card->stamps_count,
                'issued_at' => $card->issued_at?->toISOString(),
                'expires_at' => $card->expires_at?->toISOString(),
                'stamps' => $card->stamps->map(fn ($s) => [
                    'stamp_number' => (int) $s->stamp_number,
                    'order_amount' => (float) $s->order_amount,
                    'source' => $s->source,
                    'stamped_at' => $s->stamped_at?->toISOString(),
                ])->all(),
            ])->all(),
            'push_subscriptions_count' => $pushCount,
        ];

        app(AuditLogService::class)->record(
            'security',
            'dpa_data_exported',
            "Exported RA 10173 data package for user #{$user->id} ({$user->email})",
            $request,
            $request->user(),
            User::class,
            $user->id,
            ['orders_count' => count($payload['orders'])],
            'warning'
        );

        return $this->sendResponse($payload, 'User data export generated');
    }

    public function anonymizeUser(Request $request, int $userId): JsonResponse
    {
        $validated = $request->validate([
            'confirmation' => 'required|string|in:ANONYMIZE',
            'reason' => 'required|string|min:5|max:200',
        ]);

        /** @var User $actor */
        $actor = $request->user();
        if ((int) $actor->id === $userId) {
            return $this->sendError('You cannot anonymize your own account.', 422);
        }

        $target = User::withTrashed()->with('roles:id,name')->find($userId);
        if (!$target) {
            return $this->sendNotFound('User not found');
        }

        if ($target->hasRole('super-admin')) {
            return $this->sendForbidden('Cannot anonymize a super-admin account.');
        }

        if (str_ends_with(strtolower($target->email), '@anonymized.local')) {
            return $this->sendError('This account has already been anonymized.', 422);
        }

        $originalEmail = $target->email;
        $anonEmail = 'deleted-' . $target->id . '-' . now()->timestamp . '@anonymized.local';

        DB::transaction(function () use ($target, $anonEmail): void {
            $target->forceFill([
                'name' => 'Anonymized User #' . $target->id,
                'email' => $anonEmail,
                'google_id' => null,
                'email_verified_at' => null,
                'password' => Hash::make(Str::random(40)),
                'remember_token' => null,
                'failed_login_attempts' => 0,
                'locked_until' => null,
                'password_history' => null,
                'two_factor_secret' => null,
                'two_factor_enabled' => false,
                'two_factor_confirmed_at' => null,
                'recovery_codes' => null,
                'recovery_codes_updated_at' => null,
            ])->save();

            DB::table('customer_profiles')
                ->where('user_id', $target->id)
                ->update([
                    'phone' => null,
                    'birthday' => null,
                    'address' => null,
                    'profile_picture' => null,
                    'taste_preferences' => null,
                    'updated_at' => now(),
                ]);

            DB::table('addresses')->where('user_id', $target->id)->delete();
            $target->pushSubscriptions()->delete();
            $target->tokens()->delete();

            if (!$target->trashed()) {
                $target->delete();
            }
        });

        app(AuditLogService::class)->record(
            'security',
            'dpa_account_anonymized',
            "Anonymized account #{$target->id} (RA 10173 erasure) — Reason: {$validated['reason']}",
            $request,
            $actor,
            User::class,
            $target->id,
            [
                'original_email_hash' => hash('sha256', strtolower($originalEmail)),
                'anonymized_email' => $anonEmail,
                'reason' => $validated['reason'],
            ],
            'critical'
        );

        return $this->sendResponse([
            'user_id' => $target->id,
            'anonymized_email' => $anonEmail,
        ], 'Account anonymized while preserving financial order totals');
    }

    /* ----------------------------------------------------------------------
     | On-Demand Database Backups (Pure PHP, Hostinger-safe, private disk)
     | -------------------------------------------------------------------- */

    public function listBackups(): JsonResponse
    {
        $disk = Storage::disk('local');
        $files = [];

        try {
            $rawPaths = $disk->files(self::BACKUP_DIR);
        } catch (\Throwable $e) {
            $rawPaths = [];
        }

        foreach ($rawPaths as $path) {
            $name = basename($path);
            if (!str_ends_with($name, '.json.gz')) {
                continue;
            }
            $ts = 0;
            $size = 0;
            try {
                $size = (int) $disk->size($path);
                $ts = (int) $disk->lastModified($path);
            } catch (\Throwable $e) {
                // Skip metadata errors
            }

            $files[] = [
                'filename' => $name,
                'size_bytes' => $size,
                'created_at' => $ts > 0 ? gmdate('c', $ts) : null,
                '_ts' => $ts,
            ];
        }

        usort($files, fn (array $a, array $b) => $b['_ts'] <=> $a['_ts']);
        $files = array_map(function (array $f) {
            unset($f['_ts']);
            return $f;
        }, $files);

        return $this->sendResponse($files, 'Backups retrieved');
    }

    public function createBackup(Request $request): JsonResponse
    {
        $driver = DB::connection()->getDriverName();
        $tableNames = $this->discoverTables($driver);
        $createdAt = now()->toISOString();
        $filename = 'arbiter-backup-' . now()->format('Ymd-His') . '-' . Str::lower(Str::random(4)) . '.json.gz';
        $jsonFlags = JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE;

        $tmpPath = tempnam(sys_get_temp_dir(), 'arbiter_bk_');
        if ($tmpPath === false) {
            return $this->sendError('Failed to allocate temporary backup file.', 500);
        }

        $gz = null;
        $readStream = null;
        $tableCount = 0;
        $totalRows = 0;

        try {
            $gz = gzopen($tmpPath, 'wb6');
            if ($gz === false) {
                return $this->sendError('Failed to open compressed backup stream.', 500);
            }

            gzwrite($gz, '{"tables":{');

            foreach ($tableNames as $table) {
                if (in_array($table, self::BACKUP_SKIP_TABLES, true)) {
                    continue;
                }

                try {
                    $cursor = DB::table($table)->cursor();
                    $prefix = ($tableCount > 0 ? ',' : '') . json_encode($table, $jsonFlags) . ':[';
                    gzwrite($gz, $prefix);

                    $rowIdx = 0;
                    foreach ($cursor as $row) {
                        $encoded = json_encode((array) $row, $jsonFlags);
                        if ($encoded === false) {
                            continue;
                        }
                        gzwrite($gz, ($rowIdx > 0 ? ',' : '') . $encoded);
                        $rowIdx++;
                        $totalRows++;
                    }

                    gzwrite($gz, ']');
                    $tableCount++;
                } catch (\Throwable $e) {
                    Log::warning("Backup skipped table {$table}", ['error' => $e->getMessage()]);
                }
            }

            $meta = [
                'app' => 'Arbiter Coffee Shop',
                'environment' => (string) config('app.env'),
                'driver' => $driver,
                'created_at' => $createdAt,
                'table_count' => $tableCount,
                'row_count' => $totalRows,
                'skipped_tables' => self::BACKUP_SKIP_TABLES,
            ];

            gzwrite($gz, '},"meta":' . json_encode($meta, $jsonFlags) . '}');
            gzclose($gz);
            $gz = null;

            $sizeBytes = (int) (filesize($tmpPath) ?: 0);

            $readStream = fopen($tmpPath, 'rb');
            if ($readStream === false) {
                return $this->sendError('Failed to read generated backup snapshot.', 500);
            }

            Storage::disk('local')->writeStream(self::BACKUP_DIR . '/' . $filename, $readStream);
            fclose($readStream);
            $readStream = null;
        } catch (\Throwable $e) {
            Log::error('Failed to create database backup snapshot', ['error' => $e->getMessage()]);
            return $this->sendError('Failed to create database backup snapshot.', 500);
        } finally {
            if (is_resource($gz)) {
                gzclose($gz);
            }
            if (is_resource($readStream)) {
                fclose($readStream);
            }
            if (file_exists($tmpPath)) {
                @unlink($tmpPath);
            }
        }

        app(AuditLogService::class)->record(
            'system',
            'database_backup_created',
            "Created database snapshot {$filename} ({$tableCount} tables, {$totalRows} rows)",
            $request,
            $request->user(),
            'backup',
            $filename,
            [
                'filename' => $filename,
                'size_bytes' => $sizeBytes,
                'table_count' => $tableCount,
                'row_count' => $totalRows,
            ],
            'warning'
        );

        return $this->sendCreated([
            'filename' => $filename,
            'size_bytes' => $sizeBytes,
            'table_count' => $tableCount,
            'row_count' => $totalRows,
            'created_at' => $createdAt,
        ], 'Database snapshot created');
    }

    public function downloadBackup(Request $request, string $filename): StreamedResponse|JsonResponse
    {
        $path = $this->resolveBackupPath($filename);
        if ($path === null) {
            return $this->sendNotFound('Backup file not found');
        }

        app(AuditLogService::class)->record(
            'system',
            'database_backup_downloaded',
            "Downloaded database snapshot {$filename}",
            $request,
            $request->user(),
            'backup',
            $filename,
            ['filename' => $filename],
            'warning'
        );

        return Storage::disk('local')->download($path, $filename, [
            'Content-Type' => 'application/gzip',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function deleteBackup(Request $request, string $filename): JsonResponse
    {
        $path = $this->resolveBackupPath($filename);
        if ($path === null) {
            return $this->sendNotFound('Backup file not found');
        }

        Storage::disk('local')->delete($path);

        app(AuditLogService::class)->record(
            'system',
            'database_backup_deleted',
            "Deleted database snapshot {$filename}",
            $request,
            $request->user(),
            'backup',
            $filename,
            ['filename' => $filename],
            'warning'
        );

        return $this->sendResponse(['filename' => $filename], 'Backup deleted');
    }

    private function resolveBackupPath(string $filename): ?string
    {
        if (!preg_match('/^[a-zA-Z0-9._-]+\.json\.gz$/', $filename) || str_contains($filename, '..')) {
            return null;
        }

        $disk = Storage::disk('local');
        $allowed = array_map('basename', $disk->files(self::BACKUP_DIR));
        if (!in_array($filename, $allowed, true)) {
            return null;
        }

        return self::BACKUP_DIR . '/' . $filename;
    }

    /**
     * @return array<int, string>
     */
    private function discoverTables(string $driver): array
    {
        if ($driver === 'sqlite') {
            $rows = DB::select("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
            return array_values(array_map(fn ($r) => (string) $r->name, $rows));
        }

        $rows = DB::select('SHOW TABLES');
        $tables = [];
        foreach ($rows as $row) {
            $values = array_values((array) $row);
            if (!empty($values[0]) && is_string($values[0])) {
                $tables[] = $values[0];
            }
        }
        sort($tables);
        return $tables;
    }
}
