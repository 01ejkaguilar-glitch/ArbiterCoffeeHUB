<?php

namespace App\Services;

use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Audit Logging Service
 *
 * Provides centralized audit logging for security and compliance purposes.
 * Writes both structured log channel entries and persistent database records
 * in `audit_logs` for the System Administrator console.
 */
class AuditLogService
{
    /**
     * Persist a structured audit event into the database without ever breaking caller flow.
     *
     * @param array<string, mixed> $metadata
     */
    public function record(
        string $eventType,
        string $action,
        string $description,
        ?Request $request = null,
        mixed $actor = null,
        ?string $subjectType = null,
        string|int|null $subjectId = null,
        array $metadata = [],
        string $severity = 'info'
    ): void {
        try {
            $resolvedActor = $actor ?? Auth::user();
            $actorRole = null;
            if ($resolvedActor && method_exists($resolvedActor, 'getRoleNames')) {
                $actorRole = $resolvedActor->getRoleNames()->first();
            }

            AuditLog::create([
                'event_type' => $eventType,
                'action' => Str::limit($action, 80, ''),
                'severity' => in_array($severity, ['info', 'warning', 'error', 'critical'], true) ? $severity : 'info',
                'actor_id' => $resolvedActor->id ?? null,
                'actor_email' => $resolvedActor->email ?? ($metadata['attempted_email'] ?? null),
                'actor_role' => $actorRole,
                'subject_type' => $subjectType ? Str::limit($subjectType, 120, '') : null,
                'subject_id' => $subjectId !== null ? Str::limit((string) $subjectId, 64, '') : null,
                'description' => Str::limit($description, 500, ''),
                'metadata' => empty($metadata) ? null : $metadata,
                'ip_address' => $request?->ip(),
                'user_agent' => $request?->userAgent() ? Str::limit((string) $request->userAgent(), 500, '') : null,
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('Failed to persist audit log entry', [
                'action' => $action,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Log authentication events (login, logout, failed attempts).
     */
    public function logAuthEvent(string $event, Request $request, $user = null, bool $success = true): void
    {
        $context = [
            'event_type' => 'authentication',
            'auth_event' => $event,
            'success' => $success,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'request_id' => $request->header('X-Request-ID'),
            'endpoint' => $request->path(),
            'method' => $request->method(),
        ];

        $attemptedEmail = null;
        if ($user) {
            $context['user_id'] = $user->id;
            $context['user_email'] = $user->email ?? null;
            $context['user_type'] = get_class($user);
        } else {
            $attemptedEmail = $request->input('email');
            $context['attempted_email'] = $attemptedEmail;
        }

        if ($success) {
            Log::channel('security')->info("Authentication Success: {$event}", $context);
        } else {
            Log::channel('security')->warning("Authentication Failure: {$event}", $context);
        }

        $label = $user?->email ?? ($attemptedEmail ?: 'unknown user');
        $description = $success
            ? "Authentication succeeded ({$event}) for {$label}"
            : "Authentication failed ({$event}) for {$label}";

        $this->record(
            'authentication',
            $event,
            $description,
            $request,
            $user,
            $user ? get_class($user) : null,
            $user?->id,
            array_filter([
                'success' => $success,
                'endpoint' => $request->path(),
                'method' => $request->method(),
                'attempted_email' => $attemptedEmail,
            ], static fn ($v) => $v !== null),
            $success ? 'info' : 'warning'
        );
    }

    /**
     * Log authorization events (permission checks, role changes, access denials).
     */
    public function logAuthzEvent(string $event, Request $request, $user, ?string $resource = null, ?string $permission = null, bool $granted = true): void
    {
        $context = [
            'event_type' => 'authorization',
            'authz_event' => $event,
            'granted' => $granted,
            'user_id' => $user->id ?? null,
            'user_email' => $user->email ?? null,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'request_id' => $request->header('X-Request-ID'),
            'endpoint' => $request->path(),
            'method' => $request->method(),
        ];

        if ($resource) {
            $context['resource'] = $resource;
        }

        if ($permission) {
            $context['permission'] = $permission;
        }

        if ($granted) {
            Log::channel('security')->info("Authorization Granted: {$event}", $context);
        } else {
            Log::channel('security')->warning("Authorization Denied: {$event}", $context);
        }

        $this->record(
            'authorization',
            $event,
            ($granted ? 'Authorization granted' : 'Authorization denied') . ": {$event}" . ($resource ? " on {$resource}" : ''),
            $request,
            $user,
            $resource,
            null,
            array_filter([
                'granted' => $granted,
                'permission' => $permission,
                'endpoint' => $request->path(),
                'method' => $request->method(),
            ], static fn ($v) => $v !== null),
            $granted ? 'info' : 'warning'
        );
    }

    /**
     * Log data modification events (create, update, delete).
     */
    public function logDataChangeEvent(string $event, string $model, int $modelId, Request $request, $user = null, array $changes = []): void
    {
        $context = [
            'event_type' => 'data_change',
            'data_event' => $event,
            'model' => $model,
            'model_id' => $modelId,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'request_id' => $request->header('X-Request-ID'),
            'endpoint' => $request->path(),
            'method' => $request->method(),
        ];

        if ($user) {
            $context['user_id'] = $user->id;
            $context['user_email'] = $user->email ?? null;
        }

        if (!empty($changes)) {
            $context['changes'] = $changes;
        }

        $level = match ($event) {
            'created', 'updated' => 'info',
            'deleted' => 'warning',
            default => 'info',
        };

        Log::channel('business')->$level("Data {$event}: {$model} #{$modelId}", $context);

        $shortModel = class_basename($model);
        $this->record(
            'data_change',
            "{$shortModel}_{$event}",
            "{$shortModel} #{$modelId} {$event}",
            $request,
            $user,
            $model,
            $modelId,
            empty($changes) ? [] : ['changes' => $changes],
            $event === 'deleted' ? 'warning' : 'info'
        );
    }

    /**
     * Log security-related events (brute force attempts, suspicious activity, etc.).
     */
    public function logSecurityEvent(string $event, Request $request, string $description, int $severity = 3): void
    {
        $context = [
            'event_type' => 'security',
            'security_event' => $event,
            'description' => $description,
            'severity' => $severity,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'request_id' => $request->header('X-Request-ID'),
            'endpoint' => $request->path(),
            'method' => $request->method(),
        ];

        $level = match ($severity) {
            5 => 'emergency',
            4 => 'critical',
            3 => 'error',
            2 => 'warning',
            default => 'notice',
        };

        Log::channel('security')->$level("Security Alert: {$event}", $context);

        $dbSeverity = match (true) {
            $severity >= 4 => 'critical',
            $severity === 3 => 'error',
            $severity === 2 => 'warning',
            default => 'info',
        };

        $this->record(
            'security',
            $event,
            $description,
            $request,
            Auth::user(),
            'security',
            $event,
            [
                'severity_level' => $severity,
                'endpoint' => $request->path(),
                'method' => $request->method(),
            ],
            $dbSeverity
        );
    }
}
