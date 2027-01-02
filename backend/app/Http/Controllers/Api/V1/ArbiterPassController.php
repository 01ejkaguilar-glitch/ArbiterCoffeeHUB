<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Models\ArbiterPass;
use App\Models\ArbiterPassPayment;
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
            'payment_method' => 'nullable|in:counter,gcash',
            'payment_reference' => 'nullable|string|max:100',
        ]);

        try {
            $pass = $passes->applyForUser(
                $request->user(),
                $validated['birthday'] ?? null,
                $validated['payment_method'] ?? null,
                $validated['payment_reference'] ?? null
            );
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot apply for Arbiter Pass.');
        }

        $feeHint = '';
        if ($pass->application_payment_method === 'gcash') {
            $feeHint = $pass->application_payment_reference
                ? " · GCash Ref: {$pass->application_payment_reference}"
                : ' · GCash payment';
        } elseif ($pass->application_payment_method === 'counter') {
            $feeHint = ' · Pay at Counter';
        }

        // Notify admins about the new Arbiter Pass application
        try {
            $admins = User::whereHas('roles', fn ($q) => $q->whereIn('name', ['admin', 'super-admin']))->get();
            $alert = new AppAlertNotification(
                title: 'New Arbiter Pass Application',
                message: "{$request->user()->name} applied for Arbiter Pass VIP Membership (₱" . number_format((float) $pass->qualifying_spend, 2) . " spend{$feeHint}).",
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

    public function adminLedger(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $report = $passes->getAdminFinancialReport(
            range: $request->input('range', 'all'),
            search: $request->input('search'),
            paymentMethod: $request->input('payment_method'),
            entryType: $request->input('entry_type'),
        );

        return $this->sendResponse($report, 'Arbiter Pass financial ledger retrieved successfully');
    }

    public function grant(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => 'required|integer|exists:users,id',
            'notes' => 'nullable|string|max:500',
            'fee_amount' => 'nullable|numeric|min:0|max:100000',
            'payment_method' => 'nullable|in:cash,gcash,bank_transfer,waived',
            'payment_reference' => 'nullable|string|max:100',
            'payment_notes' => 'nullable|string|max:500',
            'waive_fee' => 'nullable|boolean',
        ]);

        $target = User::findOrFail((int) $validated['user_id']);
        $pass = $passes->grantManualPass($target, $request->user(), $validated['notes'] ?? null, $validated);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_granted',
            "Manually granted Arbiter Pass {$pass->pass_number} to {$target->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $pass->id,
            [
                'pass_number' => $pass->pass_number,
                'card_number' => $pass->card_number,
                'target_user_id' => $target->id,
                'payment_method' => $validated['payment_method'] ?? 'waived',
                'fee_amount' => $validated['fee_amount'] ?? 0,
            ],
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
            'fee_amount' => 'nullable|numeric|min:0|max:100000',
            'payment_method' => 'nullable|in:cash,gcash,bank_transfer,waived',
            'payment_reference' => 'nullable|string|max:100',
            'payment_notes' => 'nullable|string|max:500',
            'waive_fee' => 'nullable|boolean',
        ]);

        $updated = $passes->approvePass($pass, $request->user(), $validated['notes'] ?? null, $validated);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_approved',
            "Approved Arbiter Pass {$updated->pass_number} for {$updated->user?->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $updated->id,
            [
                'pass_number' => $updated->pass_number,
                'card_number' => $updated->card_number,
                'expires_at' => $updated->expires_at?->toIso8601String(),
                'payment_method' => $validated['payment_method'] ?? null,
                'fee_amount' => $validated['fee_amount'] ?? null,
                'waive_fee' => (bool) ($validated['waive_fee'] ?? false),
            ],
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

        $validated = $request->validate([
            'fee_amount' => 'nullable|numeric|min:0|max:100000',
            'payment_method' => 'nullable|in:cash,gcash,bank_transfer,waived',
            'payment_reference' => 'nullable|string|max:100',
            'payment_notes' => 'nullable|string|max:500',
            'waive_fee' => 'nullable|boolean',
        ]);

        $updated = $passes->renewPass($pass, $request->user(), $validated);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_renewed',
            "Renewed Arbiter Pass {$updated->pass_number} for {$updated->user?->email}",
            $request,
            $request->user(),
            ArbiterPass::class,
            $updated->id,
            [
                'pass_number' => $updated->pass_number,
                'card_number' => $updated->card_number,
                'expires_at' => $updated->expires_at?->toIso8601String(),
                'payment_method' => $validated['payment_method'] ?? null,
                'fee_amount' => $validated['fee_amount'] ?? null,
                'waive_fee' => (bool) ($validated['waive_fee'] ?? false),
            ],
            'info'
        );

        return $this->sendResponse($passes->formatPass($updated), 'Arbiter Pass renewed for 1 year.');
    }

    public function recordPayment(Request $request, int $id, ArbiterPassService $passes): JsonResponse
    {
        $pass = ArbiterPass::with('user')->find($id);
        if (!$pass) {
            return $this->sendNotFound('Arbiter Pass not found');
        }

        $validated = $request->validate([
            'entry_type' => 'required|in:initial,renewal,reissue,adjustment',
            'amount' => 'required|numeric|min:0|max:100000',
            'payment_method' => 'required|in:cash,gcash,bank_transfer,waived',
            'reference_number' => 'nullable|string|max:100',
            'paid_at' => 'nullable|date',
            'notes' => 'nullable|string|max:500',
        ]);

        $payment = $passes->recordPayment($pass, $request->user(), $validated);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_payment_recorded',
            "Recorded {$payment->entry_type} fee (₱" . number_format((float) $payment->amount, 2) . ", {$payment->payment_method}) for {$pass->pass_number}",
            $request,
            $request->user(),
            ArbiterPassPayment::class,
            $payment->id,
            [
                'arbiter_pass_id' => $pass->id,
                'pass_number' => $pass->pass_number,
                'entry_type' => $payment->entry_type,
                'amount' => (float) $payment->amount,
                'payment_method' => $payment->payment_method,
                'reference_number' => $payment->reference_number,
            ],
            'info'
        );

        return $this->sendResponse($passes->formatPayment($payment), 'Membership fee entry recorded.', 201);
    }

    public function voidPayment(Request $request, int $paymentId, ArbiterPassService $passes): JsonResponse
    {
        $payment = ArbiterPassPayment::with(['arbiterPass', 'user'])->find($paymentId);
        if (!$payment) {
            return $this->sendNotFound('Membership fee entry not found');
        }

        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:255',
            'status' => 'nullable|in:voided,refunded',
        ]);

        try {
            $updated = $passes->voidPayment(
                $payment,
                $request->user(),
                $validated['reason'],
                $validated['status'] ?? ArbiterPassPayment::STATUS_VOIDED
            );
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot void entry.');
        }

        app(AuditLogService::class)->record(
            'security',
            'arbiter_pass_payment_voided',
            "Marked Arbiter Pass fee entry #{$updated->id} as {$updated->status} (₱" . number_format((float) $updated->amount, 2) . "): {$updated->void_reason}",
            $request,
            $request->user(),
            ArbiterPassPayment::class,
            $updated->id,
            [
                'arbiter_pass_id' => $updated->arbiter_pass_id,
                'status' => $updated->status,
                'amount' => (float) $updated->amount,
                'reason' => $updated->void_reason,
            ],
            'warning'
        );

        return $this->sendResponse($passes->formatPayment($updated), "Entry marked as {$updated->status}.");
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
