<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Models\Announcement;
use App\Models\CoffeeBean;
use App\Models\CustomerProfile;
use App\Models\DeviceToken;
use App\Models\Product;
use App\Models\PushSubscription;
use App\Models\SystemConfig;
use App\Services\AuditLogService;
use App\Services\FcmService;
use App\Services\PlatformStatusService;
use App\Services\WebPushService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class SystemControlController extends BaseController
{
    private const MANAGED_STORAGE_FOLDERS = ['products', 'profiles', 'coffee-beans', 'announcements', 'timeline'];
    private const LOG_TAIL_BYTES = 524288; // 512 KB

    private const PERMISSION_CATALOG = [
        // Staff Operations
        'use pos' => [
            'group' => 'Staff Operations',
            'label' => 'POS — Register & QR Scanner',
            'description' => 'Take walk-in sales, hold/resume, void, camera QR scan Loyalty & Arbiter Pass VIP, redeem birthday drinks, and view POS summary',
            'order' => 10,
        ],
        'use barista queue' => [
            'group' => 'Staff Operations',
            'label' => 'Barista Queue',
            'description' => 'Prepare drinks, view barista dashboard, manage bean stock, and checklist',
            'order' => 20,
        ],
        'use kitchen kds' => [
            'group' => 'Staff Operations',
            'label' => 'Kitchen KDS',
            'description' => 'Prepare food orders, view kitchen dashboard, and checklist',
            'order' => 30,
        ],

        // Workforce Manager
        'view employees' => [
            'group' => 'Workforce Manager',
            'label' => 'Overview, Shifts & Team — View',
            'description' => 'View Overview, Team & Approvals, Attendance, Shift Scheduler, and Tasks',
            'order' => 40,
        ],
        'manage employees' => [
            'group' => 'Workforce Manager',
            'label' => 'Overview, Shifts & Team — Manage',
            'description' => 'Schedule shifts, monitor GPS-geofenced attendance, assign tasks, approve leaves, and submit reviews',
            'order' => 50,
        ],
        'manage inventory' => [
            'group' => 'Workforce Manager',
            'label' => 'Inventory',
            'description' => 'View, add, edit, delete, and adjust stock items and view stock logs',
            'order' => 60,
        ],

        // Admin Console
        'view analytics' => [
            'group' => 'Admin Console',
            'label' => 'Analytics & Reports (CSV)',
            'description' => 'View Analytics dashboard, KPIs, and export Operational Reports',
            'order' => 70,
        ],
        'view orders' => [
            'group' => 'Admin Console',
            'label' => 'Orders (Admin) — View',
            'description' => 'View full order history and details in the Admin Console',
            'order' => 80,
        ],
        'manage orders' => [
            'group' => 'Admin Console',
            'label' => 'Orders (Admin) — Update Status',
            'description' => 'Advance, complete, or cancel orders in the Admin Console',
            'order' => 90,
        ],
        'view customers' => [
            'group' => 'Admin Console',
            'label' => 'Users — View',
            'description' => 'View Users & Roles directory and account statistics',
            'order' => 100,
        ],
        'manage customers' => [
            'group' => 'Admin Console',
            'label' => 'Users & Arbiter Pass VIP — Manage',
            'description' => 'Manage accounts & roles, deactivate/reactivate users, and approve, grant, print, reissue, or revoke Arbiter Pass VIPs',
            'order' => 110,
        ],
        'manage inbox' => [
            'group' => 'Admin Console',
            'label' => 'Inbox (Contacts & Inquiries)',
            'description' => 'View, reply, update, and delete customer contact messages and inquiries',
            'order' => 120,
        ],
        'view products' => [
            'group' => 'Admin Console',
            'label' => 'Catalog — View',
            'description' => 'View Menu items, categories, and coffee beans',
            'order' => 130,
        ],
        'manage products' => [
            'group' => 'Admin Console',
            'label' => 'Catalog CRUD — Edit & Upload',
            'description' => "Add/edit/delete products (crop/rotate upload & Best Seller pin), categories, beans, and Today's Origin",
            'order' => 140,
        ],
        'manage announcements' => [
            'group' => 'Admin Console',
            'label' => 'Announcements',
            'description' => 'Create, edit, publish, and delete multi-photo news, promos, events, and VIP-only announcements',
            'order' => 150,
        ],
        'manage settings' => [
            'group' => 'Admin Console',
            'label' => 'System Settings',
            'description' => 'Edit contact info, hours, delivery fee, GCash account, Arbiter Pass VIP rules, clock-in geofence, timeline, and team',
            'order' => 160,
        ],
    ];

    private function formatPermissionMeta(Permission $perm): array
    {
        $meta = self::PERMISSION_CATALOG[$perm->name] ?? null;

        return [
            'id' => $perm->id,
            'name' => $perm->name,
            'label' => $meta['label'] ?? ucwords(str_replace(['-', '_', '.'], ' ', $perm->name)),
            'group' => $meta['group'] ?? 'Custom Permissions',
            'description' => $meta['description'] ?? 'Custom permission',
            '_order' => $meta['order'] ?? 999,
        ];
    }

    /* ----------------------------------------------------------------------
     | RBAC Role & Permission Matrix
     | -------------------------------------------------------------------- */

    public function rbac(): JsonResponse
    {
        $userCounts = DB::table('model_has_roles')
            ->selectRaw('role_id, COUNT(*) as cnt')
            ->groupBy('role_id')
            ->pluck('cnt', 'role_id');

        /** @var Collection<int, Role> $roleModels */
        $roleModels = Role::with('permissions:id,name')
            ->orderBy('id')
            ->get();
        $roles = $roleModels
            ->map(fn (Role $role) => [
                'id' => $role->id,
                'name' => $role->name,
                'locked' => $role->name === 'super-admin',
                'users_count' => (int) ($userCounts[$role->id] ?? 0),
                'permissions' => $role->permissions->pluck('name')->sort()->values()->all(),
            ])
            ->values();

        /** @var Collection<int, Permission> $permissionModels */
        $permissionModels = Permission::orderBy('name')->get(['id', 'name']);
        $permissions = $permissionModels
            ->map(fn (Permission $perm) => $this->formatPermissionMeta($perm))
            ->sortBy([
                ['_order', 'asc'],
                ['name', 'asc'],
            ])
            ->map(function (array $item) {
                unset($item['_order']);
                return $item;
            })
            ->values();

        return $this->sendResponse([
            'roles' => $roles,
            'permissions' => $permissions,
        ], 'RBAC matrix retrieved');
    }

    public function updateRolePermissions(Request $request, int $id): JsonResponse
    {
        $role = Role::with('permissions:id,name')->find($id);
        if (!$role) {
            return $this->sendNotFound('Role not found');
        }

        if ($role->name === 'super-admin') {
            return $this->sendError('Super Admin always retains all permissions.', 422);
        }

        $validated = $request->validate([
            'permissions' => 'required|array',
            'permissions.*' => 'string|exists:permissions,name',
        ]);

        $before = $role->permissions->pluck('name')->sort()->values()->all();
        $role->syncPermissions($validated['permissions']);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $role->load('permissions:id,name');
        $after = $role->permissions->pluck('name')->sort()->values()->all();

        app(AuditLogService::class)->record(
            'authorization',
            'rbac_role_permissions_updated',
            "Updated permissions for role \"{$role->name}\" (" . count($before) . ' → ' . count($after) . ')',
            $request,
            $request->user(),
            Role::class,
            $role->id,
            [
                'role' => $role->name,
                'before' => $before,
                'after' => $after,
            ],
            'warning'
        );

        return $this->sendResponse([
            'id' => $role->id,
            'name' => $role->name,
            'locked' => false,
            'permissions' => $after,
        ], "Permissions updated for {$role->name}");
    }

    public function createPermission(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:2',
                'max:64',
                'regex:/^[a-z0-9][a-z0-9 _.-]*$/',
                'unique:permissions,name',
            ],
        ]);

        $name = trim($validated['name']);
        /** @var Role|null $superAdmin */
        $superAdmin = Role::where('name', 'super-admin')->first();
        $guardName = $superAdmin?->guard_name
            ?? (Permission::query()->value('guard_name') ?? config('auth.defaults.guard', 'web'));

        $permission = Permission::create([
            'name' => $name,
            'guard_name' => $guardName,
        ]);

        if ($superAdmin) {
            $superAdmin->givePermissionTo($permission);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        app(AuditLogService::class)->record(
            'authorization',
            'rbac_permission_created',
            "Created permission \"{$name}\" and granted to super-admin",
            $request,
            $request->user(),
            Permission::class,
            $permission->id,
            ['name' => $name],
            'info'
        );

        $formatted = $this->formatPermissionMeta($permission);
        unset($formatted['_order']);

        return $this->sendCreated($formatted, "Permission \"{$name}\" created");
    }

    /* ----------------------------------------------------------------------
     | Integrations Status & Test Bench (never exposes secret values)
     | -------------------------------------------------------------------- */

    public function integrations(Request $request, PlatformStatusService $platformStatus, WebPushService $webPush, FcmService $fcm): JsonResponse
    {
        $googleClientIdSet = trim((string) config('services.google.client_id')) !== '';
        $googleClientSecretSet = trim((string) config('services.google.client_secret')) !== '';
        $redirectUris = config('services.google.redirect_uris', []);
        $primaryRedirect = '';
        if (is_array($redirectUris)) {
            foreach ($redirectUris as $uri) {
                $candidate = trim((string) $uri);
                if ($candidate !== '') {
                    $primaryRedirect = $candidate;
                    break;
                }
            }
        }

        $mailer = (string) config('mail.default', 'log');
        $mailHost = $mailer === 'smtp' ? (string) config('mail.mailers.smtp.host', '') : null;
        $mailPort = $mailer === 'smtp' ? (int) config('mail.mailers.smtp.port', 0) : null;
        $mailConfigured = $mailer === 'smtp'
            ? trim((string) $mailHost) !== ''
            : !in_array($mailer, ['', 'log', 'array'], true);

        $since24h = now()->subHours(24);
        $payments24h = 0;
        $failedPayments24h = 0;
        try {
            $payments24h = DB::table('payments')->where('created_at', '>=', $since24h)->count();
            $failedPayments24h = DB::table('payments')
                ->where('created_at', '>=', $since24h)
                ->where('status', 'failed')
                ->count();
        } catch (\Throwable $e) {
            // Safe fallback if payments table is unavailable
        }

        $broadcastDriver = (string) config('broadcasting.default', 'null');
        $realtimeConfigured = match ($broadcastDriver) {
            'pusher' => trim((string) config('broadcasting.connections.pusher.key')) !== ''
                && trim((string) config('broadcasting.connections.pusher.secret')) !== ''
                && trim((string) config('broadcasting.connections.pusher.app_id')) !== '',
            'reverb' => trim((string) config('broadcasting.connections.reverb.key')) !== '',
            default => !in_array($broadcastDriver, ['', 'null', 'log'], true),
        };
        $realtimeCluster = $broadcastDriver === 'pusher'
            ? (string) config('broadcasting.connections.pusher.options.cluster', '')
            : null;

        return $this->sendResponse([
            'google_oauth' => [
                'configured' => $googleClientIdSet,
                'client_id_set' => $googleClientIdSet,
                'client_secret_set' => $googleClientSecretSet,
                'redirect_uri' => $primaryRedirect !== '' ? $primaryRedirect : null,
                'mode' => ($googleClientIdSet && $googleClientSecretSet && $primaryRedirect !== '') ? 'redirect' : 'popup',
                'kill_switch_enabled' => $platformStatus->isEnabled('google_oauth_enabled', true),
            ],
            'web_push' => [
                'configured' => $webPush->isConfigured(),
                'subject' => (string) config('services.vapid.subject', ''),
                'active_subscriptions_count' => $this->safePushSubscriptionCount(),
                'my_subscriptions_count' => $request->user()?->pushSubscriptions()->count() ?? 0,
            ],
            'fcm_push' => [
                'configured' => $fcm->isConfigured(),
                'project_id' => $fcm->getProjectId(),
                'active_devices_count' => $this->safeDeviceTokenCount(),
                'my_devices_count' => $this->safeMyDeviceTokenCount($request),
            ],
            'mail' => [
                'configured' => $mailConfigured,
                'mailer' => $mailer,
                'status_label' => $mailConfigured ? 'Configured' : 'Log / Local',
                'host' => $mailHost,
                'port' => $mailPort,
                'from_address' => (string) config('mail.from.address', ''),
                'from_name' => (string) config('mail.from.name', ''),
            ],
            'payments' => [
                'default_gateway' => (string) config('services.payment.default_gateway', 'gcash'),
                'gateways' => [
                    'cash' => ['enabled' => true, 'configured' => true],
                    'gcash' => [
                        'configured' => trim((string) config('services.gcash.api_key')) !== ''
                            && trim((string) config('services.gcash.merchant_id')) !== '',
                    ],
                    'paypal' => [
                        'configured' => trim((string) config('services.paypal.client_id')) !== ''
                            && trim((string) config('services.paypal.client_secret')) !== '',
                        'mode' => (string) config('services.paypal.mode', 'sandbox'),
                    ],
                    'stripe' => [
                        'configured' => trim((string) config('services.stripe.key')) !== ''
                            && trim((string) config('services.stripe.secret')) !== '',
                    ],
                    'maya' => [
                        'configured' => trim((string) config('services.maya.public_key')) !== ''
                            && trim((string) config('services.maya.secret_key')) !== '',
                    ],
                ],
                'payments_24h_count' => $payments24h,
                'failed_payments_24h_count' => $failedPayments24h,
            ],
            'realtime' => [
                'driver' => $broadcastDriver,
                'configured' => $realtimeConfigured,
                'cluster' => ($realtimeCluster !== null && $realtimeCluster !== '') ? $realtimeCluster : null,
            ],
        ], 'Integrations status retrieved');
    }

    public function sendTestEmail(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'to' => 'nullable|email|max:191',
        ]);

        $to = trim((string) ($validated['to'] ?? $request->user()?->email ?? ''));
        if ($to === '') {
            return $this->sendValidationError(['to' => ['Recipient email address is required.']]);
        }

        try {
            $body = "This is a diagnostic test email from Arbiter Coffee Shop System Administrator Console.\n\n"
                . 'Sent at: ' . now()->toDateTimeString() . "\n"
                . 'Environment: ' . config('app.env');

            Mail::raw($body, function ($message) use ($to) {
                $message->to($to)->subject('[Arbiter Coffee Shop] SMTP Diagnostic Test');
            });

            app(AuditLogService::class)->record(
                'system',
                'integration_test_email',
                "Sent diagnostic test email to {$to}",
                $request,
                $request->user(),
                'integration',
                'mail',
                ['to' => $to, 'mailer' => (string) config('mail.default', 'log')],
                'info'
            );

            return $this->sendResponse([
                'to' => $to,
                'mailer' => (string) config('mail.default', 'log'),
            ], "Test email sent to {$to}");
        } catch (\Throwable $e) {
            Log::error('System Admin test email failed', ['to' => $to, 'error' => $e->getMessage()]);

            app(AuditLogService::class)->record(
                'system',
                'integration_test_email_failed',
                "Failed to send diagnostic test email to {$to}",
                $request,
                $request->user(),
                'integration',
                'mail',
                ['to' => $to, 'mailer' => (string) config('mail.default', 'log')],
                'error'
            );

            return $this->sendError(
                config('app.debug')
                    ? 'Failed to send test email: ' . $e->getMessage()
                    : 'Failed to send test email. Check SMTP configuration and logs.',
                502
            );
        }
    }

    public function sendTestPush(Request $request, WebPushService $webPush, FcmService $fcm): JsonResponse
    {
        $validated = $request->validate([
            'channel' => 'nullable|in:all,web,native',
        ]);
        $channel = (string) ($validated['channel'] ?? 'all');

        $user = $request->user();
        $wantWeb = in_array($channel, ['all', 'web'], true);
        $wantNative = in_array($channel, ['all', 'native'], true);

        $webConfigured = $webPush->isConfigured();
        $fcmConfigured = $fcm->isConfigured();
        $hasWeb = $webConfigured && $user->pushSubscriptions()->exists();
        $hasNative = $fcmConfigured && $user->deviceTokens()->exists();

        if ($channel === 'web') {
            if (!$webConfigured) {
                return $this->sendError('Web Push VAPID keys are not configured on the server.', 503);
            }
            if (!$hasWeb) {
                return $this->sendError(
                    'No active Web Push subscription found on your account. Enable notifications first in My Account > Notifications.',
                    422
                );
            }
        } elseif ($channel === 'native') {
            if (!$fcmConfigured) {
                return $this->sendError('Firebase Cloud Messaging (FCM) is not configured on the server.', 503);
            }
            if (!$hasNative) {
                return $this->sendError(
                    'No active Android/iOS app device token found on your account. Open the Arbiter mobile app and enable push alerts first.',
                    422
                );
            }
        } else {
            if (!$webConfigured && !$fcmConfigured) {
                return $this->sendError('Neither Web Push nor FCM is configured on the server.', 503);
            }
            if (!$hasWeb && !$hasNative) {
                return $this->sendError(
                    'No active push subscription or mobile device token found on your account. Enable notifications first in My Account > Notifications.',
                    422
                );
            }
        }

        $stats = [
            'sent' => 0,
            'failed' => 0,
            'expired' => 0,
            'removed' => 0,
            'channel' => $channel,
        ];

        if ($wantWeb && $hasWeb) {
            $res = $webPush->sendToUser($user, [
                'title' => 'Arbiter Coffee Shop · SysAdmin Test',
                'body' => 'Web Push integration test succeeded!',
                'url' => '/system/integrations',
                'tag' => 'sysadmin-test-push',
                'type' => 'info',
            ]);
            $expired = (int) ($res['expired'] ?? $res['removed'] ?? 0);
            $stats['sent'] += (int) ($res['sent'] ?? 0);
            $stats['failed'] += (int) ($res['failed'] ?? 0);
            $stats['expired'] += $expired;
            $stats['removed'] += $expired;
        }

        if ($wantNative && $hasNative) {
            $res = $fcm->sendToUser($user, [
                'title' => 'Arbiter Coffee Shop · SysAdmin Test',
                'body' => 'Android/Mobile FCM integration test succeeded!',
                'url' => '/system/integrations',
                'tag' => 'sysadmin-test-push',
                'type' => 'info',
            ]);
            $expired = (int) ($res['expired'] ?? 0);
            $stats['sent'] += (int) ($res['sent'] ?? 0);
            $stats['failed'] += (int) ($res['failed'] ?? 0);
            $stats['expired'] += $expired;
            $stats['removed'] += $expired;
        }

        $entityId = $channel === 'native' ? 'fcm_push' : ($channel === 'web' ? 'web_push' : 'push');
        $description = match ($channel) {
            'native' => 'Sent diagnostic Android/Mobile FCM push test to own registered devices',
            'web' => 'Sent diagnostic Web Push test to own subscribed devices',
            default => 'Sent diagnostic push test across Web Push and FCM to own devices',
        };

        app(AuditLogService::class)->record(
            'system',
            'integration_test_push',
            $description,
            $request,
            $user,
            'integration',
            $entityId,
            $stats,
            'info'
        );

        return $this->sendResponse($stats, $stats['sent'] > 0
            ? 'Test push notification sent.'
            : 'Push attempted, but no device accepted it.');
    }

    /* ----------------------------------------------------------------------
     | Application Log Viewer
     | -------------------------------------------------------------------- */

    public function logs(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'file' => 'nullable|string|max:120',
            'level' => 'nullable|in:all,emergency,alert,critical,error,warning,notice,info,debug,error_plus',
            'search' => 'nullable|string|max:120',
            'limit' => 'nullable|integer|min:10|max:200',
        ]);

        $logDir = storage_path('logs');
        $rawFiles = is_dir($logDir) ? (glob($logDir . DIRECTORY_SEPARATOR . '*.log') ?: []) : [];
        $fileMap = [];
        $files = [];

        foreach ($rawFiles as $fullPath) {
            if (!is_file($fullPath)) {
                continue;
            }
            $name = basename($fullPath);
            $mtime = filemtime($fullPath) ?: 0;
            $fileMap[$name] = $fullPath;
            $files[] = [
                'name' => $name,
                'size_bytes' => (int) (filesize($fullPath) ?: 0),
                'modified_at' => $mtime > 0 ? gmdate('c', $mtime) : null,
                '_mtime' => $mtime,
            ];
        }

        usort($files, fn (array $a, array $b) => $b['_mtime'] <=> $a['_mtime']);
        $files = array_map(function (array $f) {
            unset($f['_mtime']);
            return $f;
        }, $files);

        $requestedFile = isset($validated['file']) && $validated['file'] !== '' ? (string) $validated['file'] : null;
        if ($requestedFile !== null) {
            if (!array_key_exists($requestedFile, $fileMap)) {
                return $this->sendNotFound('Log file not found');
            }
            $selectedFile = $requestedFile;
        } else {
            $selectedFile = $files[0]['name'] ?? null;
        }

        $entries = [];
        $truncatedTail = false;

        if ($selectedFile !== null) {
            $fullPath = $fileMap[$selectedFile];
            $fileSize = (int) (filesize($fullPath) ?: 0);
            $content = '';

            $fh = @fopen($fullPath, 'rb');
            if ($fh !== false) {
                if ($fileSize > self::LOG_TAIL_BYTES) {
                    $truncatedTail = true;
                    fseek($fh, -$this::LOG_TAIL_BYTES, SEEK_END);
                }
                $content = (string) stream_get_contents($fh);
                fclose($fh);
            }

            if ($truncatedTail) {
                $firstNewline = strpos($content, "\n");
                if ($firstNewline !== false) {
                    $content = substr($content, $firstNewline + 1);
                }
            }

            $lines = preg_split("/\r\n|\n|\r/", $content) ?: [];
            $pattern = '/^\[(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?)\]\s+([A-Za-z0-9_.-]+)\.([A-Z]+):\s(.*)$/';
            $parsed = [];
            $current = null;

            foreach ($lines as $line) {
                if (preg_match($pattern, $line, $m)) {
                    if ($current !== null) {
                        $current['context'] = mb_substr(trim($current['context']), 0, 3000);
                        $parsed[] = $current;
                    }
                    $current = [
                        'timestamp' => $m[1],
                        'channel' => $m[2],
                        'level' => strtolower($m[3]),
                        'message' => $m[4],
                        'context' => '',
                    ];
                } elseif ($current !== null && $line !== '') {
                    if (strlen($current['context']) < 3100) {
                        $current['context'] .= ($current['context'] === '' ? '' : "\n") . $line;
                    }
                }
            }

            if ($current !== null) {
                $current['context'] = mb_substr(trim($current['context']), 0, 3000);
                $parsed[] = $current;
            }

            $levelFilter = strtolower((string) ($validated['level'] ?? 'all'));
            $search = mb_strtolower(trim((string) ($validated['search'] ?? '')));
            $limit = (int) ($validated['limit'] ?? 80);

            $filtered = array_filter($parsed, function (array $entry) use ($levelFilter, $search): bool {
                if ($levelFilter === 'error_plus') {
                    if (!in_array($entry['level'], ['emergency', 'alert', 'critical', 'error'], true)) {
                        return false;
                    }
                } elseif ($levelFilter !== '' && $levelFilter !== 'all' && $entry['level'] !== $levelFilter) {
                    return false;
                }

                if ($search !== '') {
                    $haystack = mb_strtolower($entry['message'] . ' ' . $entry['context'] . ' ' . $entry['channel']);
                    if (!str_contains($haystack, $search)) {
                        return false;
                    }
                }

                return true;
            });

            $entries = array_slice(array_reverse(array_values($filtered)), 0, $limit);
        }

        return $this->sendResponse([
            'files' => $files,
            'selected_file' => $selectedFile,
            'entries' => $entries,
            'truncated_tail' => $truncatedTail,
        ], 'Application logs retrieved');
    }

    /* ----------------------------------------------------------------------
     | Failed Jobs Inspector
     | -------------------------------------------------------------------- */

    public function failedJobs(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'per_page' => 'nullable|integer|min:1|max:50',
        ]);

        $perPage = (int) ($validated['per_page'] ?? 20);
        $pendingCount = $this->safeTableCount('jobs');

        try {
            $paginator = DB::table('failed_jobs')
                ->orderByDesc('failed_at')
                ->orderByDesc('id')
                ->paginate($perPage);

            $paginator->getCollection()->transform(function ($row): array {
                $payload = json_decode((string) $row->payload, true);
                $exception = (string) ($row->exception ?? '');
                $firstLine = strtok($exception, "\r\n");

                return [
                    'id' => (int) $row->id,
                    'uuid' => (string) $row->uuid,
                    'connection' => (string) $row->connection,
                    'queue' => (string) $row->queue,
                    'job_name' => is_array($payload) ? (string) ($payload['displayName'] ?? 'Queued Job') : 'Queued Job',
                    'exception_summary' => $firstLine !== false ? mb_substr($firstLine, 0, 240) : 'Unknown error',
                    'exception_full' => mb_substr($exception, 0, 4000),
                    'failed_at' => (string) $row->failed_at,
                ];
            });

            $response = $paginator->toArray();
            $response['pending_jobs_count'] = $pendingCount;

            return $this->sendResponse($response, 'Failed jobs retrieved');
        } catch (\Throwable $e) {
            return $this->sendResponse([
                'data' => [],
                'current_page' => 1,
                'last_page' => 1,
                'per_page' => $perPage,
                'total' => 0,
                'pending_jobs_count' => $pendingCount,
            ], 'Failed jobs retrieved');
        }
    }

    public function retryFailedJob(Request $request, string $uuid): JsonResponse
    {
        $exists = DB::table('failed_jobs')->where('uuid', $uuid)->exists();
        if (!$exists) {
            return $this->sendNotFound('Failed job not found');
        }

        try {
            Artisan::call('queue:retry', ['id' => [$uuid]]);
        } catch (\Throwable $e) {
            Log::error('Failed to retry job', ['uuid' => $uuid, 'error' => $e->getMessage()]);
            return $this->sendError(config('app.debug') ? $e->getMessage() : 'Failed to retry job', 500);
        }

        app(AuditLogService::class)->record(
            'system',
            'failed_job_retried',
            "Queued retry for failed job {$uuid}",
            $request,
            $request->user(),
            'failed_job',
            $uuid,
            ['uuid' => $uuid],
            'warning'
        );

        return $this->sendResponse(['uuid' => $uuid], 'Failed job queued for retry');
    }

    public function retryAllFailedJobs(Request $request): JsonResponse
    {
        $count = $this->safeTableCount('failed_jobs');
        if ($count > 0) {
            try {
                Artisan::call('queue:retry', ['id' => ['all']]);
            } catch (\Throwable $e) {
                Log::error('Failed to retry all jobs', ['error' => $e->getMessage()]);
                return $this->sendError(config('app.debug') ? $e->getMessage() : 'Failed to retry jobs', 500);
            }
        }

        app(AuditLogService::class)->record(
            'system',
            'failed_jobs_retried_all',
            "Queued retry for all {$count} failed job(s)",
            $request,
            $request->user(),
            'failed_job',
            'all',
            ['count' => $count],
            'warning'
        );

        return $this->sendResponse(['retried_count' => $count], "Queued retry for {$count} failed job(s)");
    }

    public function deleteFailedJob(Request $request, string $uuid): JsonResponse
    {
        $deleted = DB::table('failed_jobs')->where('uuid', $uuid)->delete();
        if ($deleted === 0) {
            return $this->sendNotFound('Failed job not found');
        }

        app(AuditLogService::class)->record(
            'system',
            'failed_job_deleted',
            "Deleted failed job {$uuid}",
            $request,
            $request->user(),
            'failed_job',
            $uuid,
            ['uuid' => $uuid],
            'warning'
        );

        return $this->sendResponse(['uuid' => $uuid], 'Failed job deleted');
    }

    /* ----------------------------------------------------------------------
     | Storage & Media Hygiene
     | -------------------------------------------------------------------- */

    public function storageSummary(): JsonResponse
    {
        $scan = $this->scanPublicStorage();
        $scan['orphans'] = array_slice($scan['orphans'], 0, 200);

        return $this->sendResponse($scan, 'Storage summary retrieved');
    }

    public function cleanupOrphans(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'paths' => 'nullable|array|max:200',
            'paths.*' => 'string|max:255',
        ]);

        $scan = $this->scanPublicStorage();
        $orphanByPath = [];
        foreach ($scan['orphans'] as $orphan) {
            $orphanByPath[$orphan['path']] = $orphan;
        }

        if (!empty($validated['paths'])) {
            $targets = array_values(array_intersect(
                array_unique($validated['paths']),
                array_keys($orphanByPath)
            ));
        } else {
            $targets = array_keys($orphanByPath);
        }

        $freedBytes = 0;
        foreach ($targets as $path) {
            $freedBytes += (int) ($orphanByPath[$path]['size_bytes'] ?? 0);
        }

        if (!empty($targets)) {
            Storage::disk('public')->delete($targets);
        }

        app(AuditLogService::class)->record(
            'system',
            'storage_orphans_cleaned',
            'Deleted ' . count($targets) . ' orphaned media file(s)',
            $request,
            $request->user(),
            'storage',
            'public',
            [
                'deleted_count' => count($targets),
                'freed_bytes' => $freedBytes,
            ],
            'warning'
        );

        return $this->sendResponse([
            'deleted_count' => count($targets),
            'freed_bytes' => $freedBytes,
        ], 'Deleted ' . count($targets) . ' orphaned file(s)');
    }

    /**
     * Scan managed folders on `public` disk against active + soft-deleted database references.
     *
     * @return array<string, mixed>
     */
    private function scanPublicStorage(): array
    {
        $referenced = $this->collectReferencedStoragePaths();
        $disk = Storage::disk('public');

        $folders = [];
        $orphans = [];
        $totalFiles = 0;
        $totalBytes = 0;
        $totalOrphanBytes = 0;

        foreach (self::MANAGED_STORAGE_FOLDERS as $folder) {
            $folderFiles = 0;
            $folderBytes = 0;
            $folderOrphans = 0;
            $folderOrphanBytes = 0;

            try {
                $paths = $disk->allFiles($folder);
            } catch (\Throwable $e) {
                $paths = [];
            }

            foreach ($paths as $path) {
                $base = basename($path);
                if (str_starts_with($base, '.')) {
                    continue;
                }

                $size = 0;
                $modified = null;
                try {
                    $size = (int) $disk->size($path);
                    $ts = (int) $disk->lastModified($path);
                    $modified = $ts > 0 ? gmdate('c', $ts) : null;
                } catch (\Throwable $e) {
                    // Ignore unreadable file metadata
                }

                $folderFiles++;
                $folderBytes += $size;
                $totalFiles++;
                $totalBytes += $size;

                $normalized = ltrim(str_replace('\\', '/', $path), '/');
                if (!isset($referenced[$normalized])) {
                    $folderOrphans++;
                    $folderOrphanBytes += $size;
                    $totalOrphanBytes += $size;
                    $orphans[] = [
                        'path' => $normalized,
                        'folder' => $folder,
                        'size_bytes' => $size,
                        'last_modified' => $modified,
                    ];
                }
            }

            $folders[] = [
                'folder' => $folder,
                'file_count' => $folderFiles,
                'total_bytes' => $folderBytes,
                'orphan_count' => $folderOrphans,
                'orphan_bytes' => $folderOrphanBytes,
            ];
        }

        return [
            'total_files' => $totalFiles,
            'total_bytes' => $totalBytes,
            'orphan_count' => count($orphans),
            'orphan_bytes' => $totalOrphanBytes,
            'folders' => $folders,
            'orphans' => $orphans,
        ];
    }

    /**
     * @return array<string, true>
     */
    private function collectReferencedStoragePaths(): array
    {
        $rawUrls = [];

        try {
            $rawUrls = array_merge(
                $rawUrls,
                Product::withTrashed()->whereNotNull('image_url')->pluck('image_url')->all(),
                CoffeeBean::withTrashed()->whereNotNull('image_url')->pluck('image_url')->all(),
                Announcement::withTrashed()->whereNotNull('featured_image')->pluck('featured_image')->all(),
                CustomerProfile::whereNotNull('profile_picture')->pluck('profile_picture')->all()
            );

            $announcementGalleries = Announcement::withTrashed()->whereNotNull('images')->pluck('images')->all();
            foreach ($announcementGalleries as $gallery) {
                $list = is_string($gallery) ? json_decode($gallery, true) : $gallery;
                if (is_array($list)) {
                    foreach ($list as $imgUrl) {
                        if (is_string($imgUrl) && trim($imgUrl) !== '') {
                            $rawUrls[] = $imgUrl;
                        }
                    }
                }
            }

            $team = SystemConfig::getValue('team_members', []);
            if (is_array($team)) {
                foreach ($team as $member) {
                    if (!empty($member['photo_url']) && is_string($member['photo_url'])) {
                        $rawUrls[] = $member['photo_url'];
                    }
                }
            }

            $timeline = SystemConfig::getValue('company_timeline', []);
            if (is_array($timeline)) {
                foreach ($timeline as $entry) {
                    if (!empty($entry['image_url']) && is_string($entry['image_url'])) {
                        $rawUrls[] = $entry['image_url'];
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Partial reference scan during storage hygiene check', ['error' => $e->getMessage()]);
        }

        $set = [];
        foreach ($rawUrls as $url) {
            if (!is_string($url)) {
                continue;
            }
            $normalized = str_replace('\\', '/', trim($url));
            if ($normalized === '') {
                continue;
            }

            $pos = strpos($normalized, '/storage/');
            if ($pos !== false) {
                $rel = ltrim(substr($normalized, $pos + strlen('/storage/')), '/');
                if ($rel !== '') {
                    $set[$rel] = true;
                }
            } elseif (str_starts_with($normalized, 'storage/')) {
                $rel = ltrim(substr($normalized, strlen('storage/')), '/');
                if ($rel !== '') {
                    $set[$rel] = true;
                }
            }
        }

        return $set;
    }

    private function safeTableCount(string $table): int
    {
        try {
            return (int) DB::table($table)->count();
        } catch (\Throwable $e) {
            return 0;
        }
    }

    private function safePushSubscriptionCount(): int
    {
        try {
            return PushSubscription::count();
        } catch (\Throwable $e) {
            return 0;
        }
    }

    private function safeDeviceTokenCount(): int
    {
        try {
            return DeviceToken::count();
        } catch (\Throwable $e) {
            return 0;
        }
    }

    private function safeMyDeviceTokenCount(Request $request): int
    {
        try {
            return $request->user()?->deviceTokens()->count() ?? 0;
        } catch (\Throwable $e) {
            return 0;
        }
    }
}
