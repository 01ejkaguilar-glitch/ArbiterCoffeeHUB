<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Models\ArbiterPass;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Services\ArbiterPassService;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class ArbiterPassController extends BaseController
{
    public function myPass(Request $request, ArbiterPassService $passes): JsonResponse
    {
        return $this->sendResponse(
            $passes->formatCustomerOverview($request->user()),
            'Arbiter Pass overview retrieved successfully'
        );
    }

    public function apply(Request $request, ArbiterPassService $passes): JsonResponse
    {
        if (!app(\App\Services\PlatformStatusService::class)->isEnabled('arbiter_pass_enabled', true)) {
            return $this->sendError('Arbiter Pass VIP applications are temporarily paused. Please check back soon.', 503);
        }

        $validated = $request->validate([
            'birthday' => 'nullable|date|before:today',
        ]);

        try {
            $pass = $passes->applyForUser($request->user(), $validated['birthday'] ?? null);
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot apply for Arbiter Pass.');
        }

        // Notify admins about the new Arbiter Pass application
        try {
            $admins = User::whereHas('roles', fn ($q) => $q->whereIn('name', ['admin', 'super-admin']))->get();
            $alert = new AppAlertNotification(
                title: 'New Arbiter Pass Application',
                message: "{$request->user()->name} applied for Arbiter Pass VIP Membership (₱" . number_format((float) $pass->qualifying_spend, 2) . ' spend).',
                type: 'arbiter_pass_application',
                actionUrl: '/manage/admin/arbiter-pass',
                actionLabel: 'Review Application',
                tag: 'arbiter-pass-app-' . $pass->id,
                data: ['pass_id' => $pass->id, 'user_id' => $request->user()->id],
            );
            foreach ($admins as $admin) {
                $admin->notifyNow($alert);
            }
        } catch (\Throwable $e) {
            Log::warning('Failed to notify admins of Arbiter Pass application', ['error' => $e->getMessage()]);
        }

        return $this->sendResponse(
            $passes->formatCustomerOverview($request->user()->fresh(['customerProfile'])),
            'Application submitted! Our team will review your Arbiter Pass shortly.',
            201
        );
    }

    public function adminIndex(Request $request, ArbiterPassService $passes): JsonResponse
    {
        // Sync expired passes in-place so counts & badges stay accurate
        ArbiterPass::where('status', ArbiterPass::STATUS_ACTIVE)
            ->whereNotNull('expires_at')
            ->where('expires_at', '<', now())
            ->update(['status' => ArbiterPass::STATUS_EXPIRED]);

        $query = ArbiterPass::with(['user.customerProfile', 'approvedBy'])->orderByDesc('updated_at');

        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', (string) $request->input('status'));
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('pass_number', 'like', "%{$search}%")
                    ->orWhere('card_number', 'like', "%{$search}%")
                    ->orWhereHas('user', function ($uq) use ($search) {
                        $uq->where('name', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%");
                    });
            });
        }

        /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPass> $rows */
        $rows = $query->limit(200)->get();
        $items = $rows->map(fn (ArbiterPass $p) => $passes->formatPass($p))->values();

        $summary = [
            'active' => ArbiterPass::where('status', ArbiterPass::STATUS_ACTIVE)->count(),
            'pending' => ArbiterPass::where('status', ArbiterPass::STATUS_PENDING)->count(),
            'expired' => ArbiterPass::where('status', ArbiterPass::STATUS_EXPIRED)->count(),
            'revoked' => ArbiterPass::whereIn('status', [ArbiterPass::STATUS_REVOKED, ArbiterPass::STATUS_DECLINED])->count(),
            'total' => ArbiterPass::count(),
        ];

        return $this->sendResponse([
            'items' => $items,
            'summary' => $summary,
            'config' => $passes->getConfig(),
        ], 'Arbiter Passes retrieved successfully');
    }

    public function grant(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => 'required|integer|exists:users,id',
            'notes' => 'nullable|string|max:500',
        ]);

        $target = User::findOrFail((int) $validated['user_id']);
        $pass = $passes->grantManualPass($target, $request->user(), $validated['notes'] ?? null);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_granted',
            "Manually granted Arbiter Pass {$pass->pass_number} to {$target->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $pass->id,
            ['pass_number' => $pass->pass_number, 'card_number' => $pass->card_number, 'target_user_id' => $target->id],
            'info'
        );

        return $this->sendResponse($passes->formatPass($pass), 'Arbiter Pass granted and activated.', 201);
    }

    public function approve(Request $request, int $id, ArbiterPassService $passes): JsonResponse
    {
        $pass = ArbiterPass::with('user')->find($id);
        if (!$pass) {
            return $this->sendNotFound('Arbiter Pass not found');
        }

        $validated = $request->validate([
            'notes' => 'nullable|string|max:500',
        ]);

        $updated = $passes->approvePass($pass, $request->user(), $validated['notes'] ?? null);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_approved',
            "Approved Arbiter Pass {$updated->pass_number} for {$updated->user?->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $updated->id,
            ['pass_number' => $updated->pass_number, 'card_number' => $updated->card_number, 'expires_at' => $updated->expires_at?->toIso8601String()],
            'info'
        );

        return $this->sendResponse($passes->formatPass($updated), 'Arbiter Pass approved for 1 year.');
    }

    public function decline(Request $request, int $id, ArbiterPassService $passes): JsonResponse
    {
        $pass = ArbiterPass::with('user')->find($id);
        if (!$pass) {
            return $this->sendNotFound('Arbiter Pass not found');
        }

        $validated = $request->validate(['notes' => 'nullable|string|max:500']);
        $updated = $passes->revokeOrDeclinePass($pass, $request->user(), ArbiterPass::STATUS_DECLINED, $validated['notes'] ?? null);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_declined',
            "Declined Arbiter Pass application {$updated->pass_number} for {$updated->user?->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $updated->id,
            ['pass_number' => $updated->pass_number],
            'warning'
        );

        return $this->sendResponse($passes->formatPass($updated), 'Application declined.');
    }

    public function renew(Request $request, int $id, ArbiterPassService $passes): JsonResponse
    {
        $pass = ArbiterPass::with('user')->find($id);
        if (!$pass) {
            return $this->sendNotFound('Arbiter Pass not found');
        }

        $updated = $passes->renewPass($pass, $request->user());

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_renewed',
            "Renewed Arbiter Pass {$updated->pass_number} for {$updated->user?->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $updated->id,
            ['pass_number' => $updated->pass_number, 'card_number' => $updated->card_number, 'expires_at' => $updated->expires_at?->toIso8601String()],
            'info'
        );

        return $this->sendResponse($passes->formatPass($updated), 'Arbiter Pass renewed for 1 year.');
    }

    public function revoke(Request $request, int $id, ArbiterPassService $passes): JsonResponse
    {
        $pass = ArbiterPass::with('user')->find($id);
        if (!$pass) {
            return $this->sendNotFound('Arbiter Pass not found');
        }

        $validated = $request->validate(['notes' => 'nullable|string|max:500']);
        $updated = $passes->revokeOrDeclinePass($pass, $request->user(), ArbiterPass::STATUS_REVOKED, $validated['notes'] ?? null);

        app(AuditLogService::class)->record(
            'security',
            'arbiter_pass_revoked',
            "Revoked Arbiter Pass {$updated->pass_number} for {$updated->user?->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $updated->id,
            ['pass_number' => $updated->pass_number],
            'warning'
        );

        return $this->sendResponse($passes->formatPass($updated), 'Arbiter Pass revoked.');
    }

    public function reissue(Request $request, int $id, ArbiterPassService $passes): JsonResponse
    {
        $pass = ArbiterPass::with('user')->find($id);
        if (!$pass) {
            return $this->sendNotFound('Arbiter Pass not found');
        }

        $oldNumber = $pass->pass_number;
        $updated = $passes->reissuePassNumber($pass, $request->user());

        app(AuditLogService::class)->record(
            'security',
            'arbiter_pass_reissued',
            "Reissued Arbiter Pass QR for {$updated->user?->email} ({$oldNumber} -> {$updated->pass_number})",
            $request,
            $request->user(),
            ArbiterPass::class,
            $updated->id,
            ['old_pass_number' => $oldNumber, 'new_pass_number' => $updated->pass_number],
            'warning'
        );

        return $this->sendResponse($passes->formatPass($updated), 'New pass QR code issued. Previous printed card is now invalid.');
    }

    public function posLookup(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $code = trim((string) $request->input('code', ''));
        if ($code === '') {
            return $this->sendError('Please enter or scan an Arbiter Pass code.', 422);
        }

        $pass = $passes->lookupByPassNumber($code);
        if (!$pass) {
            return $this->sendNotFound('Arbiter Pass not found.');
        }

        return $this->sendResponse(
            $passes->formatPosLookupPayload($pass),
            $pass->isActive() ? 'Active Arbiter Pass verified.' : 'Arbiter Pass is ' . $pass->status . '.'
        );
    }

    public function posRedeemBirthday(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $validated = $request->validate([
            'pass_id' => 'required|integer|exists:arbiter_passes,id',
        ]);

        $pass = ArbiterPass::findOrFail((int) $validated['pass_id']);

        try {
            $result = $passes->redeemBirthdayDrink($pass, $request->user());
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot redeem birthday drink.');
        }

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_birthday_redeemed',
            "Redeemed birthday drink for {$pass->pass_number} (Code: {$result['claim_code']})",
            $request,
            $request->user(),
            ArbiterPass::class,
            $pass->id,
            ['claim_code' => $result['claim_code'], 'pass_number' => $pass->pass_number],
            'info'
        );

        return $this->sendResponse($result, "Birthday complimentary drink redeemed! Code: {$result['claim_code']}");
    }
}
