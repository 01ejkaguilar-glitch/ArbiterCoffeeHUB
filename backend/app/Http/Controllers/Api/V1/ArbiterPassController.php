<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Models\ArbiterPass;
use App\Models\ArbiterPassPayment;
use App\Models\ArbiterPassPerk;
use App\Models\ArbiterPassPerkRedemption;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Services\ArbiterPassService;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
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

    public function requestRenewal(Request $request, ArbiterPassService $passes): JsonResponse
    {
        if (!app(\App\Services\PlatformStatusService::class)->isEnabled('arbiter_pass_enabled', true)) {
            return $this->sendError('Arbiter Pass VIP renewals are temporarily paused. Please check back soon.', 503);
        }

        $validated = $request->validate([
            'payment_method' => 'nullable|in:counter,gcash',
            'payment_reference' => 'nullable|string|max:100',
        ]);

        try {
            $pass = $passes->requestRenewalForUser(
                $request->user(),
                $validated['payment_method'] ?? null,
                $validated['payment_reference'] ?? null
            );
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot submit renewal request.');
        }

        $feeHint = '';
        if ($pass->renewal_payment_method === 'gcash') {
            $feeHint = $pass->renewal_payment_reference
                ? " · GCash Ref: {$pass->renewal_payment_reference}"
                : ' · GCash payment';
        } else {
            $feeHint = ' · Pay at Counter';
        }

        try {
            $admins = User::whereHas('roles', fn ($q) => $q->whereIn('name', ['admin', 'super-admin']))->get();
            $alert = new AppAlertNotification(
                title: 'Arbiter Pass Renewal Request',
                message: "{$request->user()->name} requested renewal for {$pass->pass_number}{$feeHint}.",
                type: 'arbiter_pass_renewal_request',
                actionUrl: '/manage/admin/arbiter-pass',
                actionLabel: 'Review Renewal',
                tag: 'arbiter-pass-ren-' . $pass->id,
                data: ['pass_id' => $pass->id, 'user_id' => $request->user()->id],
            );
            foreach ($admins as $admin) {
                $admin->notifyNow($alert);
            }
        } catch (\Throwable $e) {
            Log::warning('Failed to notify admins of Arbiter Pass renewal request', ['error' => $e->getMessage()]);
        }

        return $this->sendResponse(
            $passes->formatCustomerOverview($request->user()->fresh(['customerProfile'])),
            'Renewal request submitted! Our team will verify your payment and extend your membership.'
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
        $statsByPass = $passes->batchLoadPassStats($rows);
        $items = $rows->map(fn (ArbiterPass $p) => $passes->formatPass($p, $statsByPass[$p->id] ?? null))->values();

        $summary = [
            'active' => ArbiterPass::where('status', ArbiterPass::STATUS_ACTIVE)->count(),
            'pending' => ArbiterPass::where('status', ArbiterPass::STATUS_PENDING)->count(),
            'expired' => ArbiterPass::where('status', ArbiterPass::STATUS_EXPIRED)->count(),
            'revoked' => ArbiterPass::whereIn('status', [ArbiterPass::STATUS_REVOKED, ArbiterPass::STATUS_DECLINED])->count(),
            'renewal_requested' => ArbiterPass::whereNotNull('renewal_requested_at')->count(),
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

    public function generateCounterOtp(Request $request, ArbiterPassService $passes): JsonResponse
    {
        try {
            $result = $passes->generateCounterOtp($request->user());
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot generate Counter Code.');
        }

        return $this->sendResponse($result, 'Counter verification code generated (valid for 2 minutes).');
    }

    public function adminPerksIndex(ArbiterPassService $passes): JsonResponse
    {
        /** @var \Illuminate\Database\Eloquent\Collection<int, ArbiterPassPerk> $rows */
        $rows = ArbiterPassPerk::with('rewardProduct:id,name,price')
            ->withCount([
                'redemptions' => fn ($q) => $q->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED),
            ])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $categoryNameMap = $passes->resolveCategoryNamesMap();

        return $this->sendResponse(
            $rows->map(fn (ArbiterPassPerk $p) => $passes->formatCatalogPerk($p, null, null, null, null, null, $categoryNameMap))->values(),
            'Arbiter Pass perks catalog retrieved successfully'
        );
    }

    public function adminPerksStore(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $validated = $request->validate([
            'title' => 'required|string|max:120',
            'reward_text' => 'required|string|max:160',
            'description' => 'nullable|string|max:500',
            'perk_kind' => 'required|in:voucher,time_window,order_perk,challenge',
            'campaign_month' => ['nullable', 'regex:/^\d{4}-\d{2}$/'],
            'campaign_label' => 'nullable|string|max:60',
            'max_uses' => 'nullable|integer|min:1|max:999',
            'max_uses_per_day' => 'nullable|integer|min:1|max:99',
            'target_count' => 'nullable|integer|min:1|max:100',
            'estimated_value' => 'nullable|numeric|min:0|max:10000',
            'discount_amount' => 'nullable|numeric|min:0|max:10000',
            'is_free_item' => 'nullable|boolean',
            'reward_product_id' => 'nullable|integer|exists:products,id',
            'reward_quantity' => 'nullable|integer|min:1|max:20',
            'min_order_amount' => 'nullable|numeric|min:0|max:100000',
            'applicable_category_ids' => 'nullable|array',
            'applicable_category_ids.*' => 'integer|exists:categories,id',
            'start_time' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'end_time' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'weekdays_only' => 'nullable|boolean',
            'dine_in_takeout_only' => 'nullable|boolean',
            'verification_mode' => 'nullable|in:none,otp_or_id',
            'require_proof_note' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'sort_order' => 'nullable|integer|min:0|max:999',
        ]);

        $baseCode = Str::slug(Str::limit($validated['title'], 36, ''));
        if ($baseCode === '') {
            $baseCode = 'perk';
        }
        $code = $baseCode;
        $n = 2;
        while (ArbiterPassPerk::where('code', $code)->exists()) {
            $code = Str::limit($baseCode, 40, '') . '-' . $n;
            $n++;
        }

        $normalizedCategoryIds = $passes->normalizeCategoryIds($validated['applicable_category_ids'] ?? null);
        $isFreeItem = (bool) ($validated['is_free_item'] ?? false);

        $perk = ArbiterPassPerk::create([
            'code' => $code,
            'title' => trim($validated['title']),
            'reward_text' => trim($validated['reward_text']),
            'description' => isset($validated['description']) ? trim($validated['description']) : null,
            'perk_kind' => $validated['perk_kind'],
            'campaign_month' => $validated['campaign_month'] ?? null,
            'campaign_label' => $validated['campaign_label'] ?? 'Monthly Perks',
            'max_uses' => $validated['max_uses'] ?? null,
            'max_uses_per_day' => $validated['max_uses_per_day'] ?? null,
            'target_count' => $validated['perk_kind'] === ArbiterPassPerk::KIND_CHALLENGE
                ? max(1, (int) ($validated['target_count'] ?? 10))
                : 1,
            'estimated_value' => round((float) ($validated['estimated_value'] ?? 0), 2),
            'discount_amount' => $isFreeItem ? 0.0 : round((float) ($validated['discount_amount'] ?? 0), 2),
            'is_free_item' => $isFreeItem,
            'reward_product_id' => $isFreeItem ? ($validated['reward_product_id'] ?? null) : null,
            'reward_quantity' => $isFreeItem ? max(1, (int) ($validated['reward_quantity'] ?? 1)) : 1,
            'min_order_amount' => round((float) ($validated['min_order_amount'] ?? 0), 2),
            'applicable_category_ids' => count($normalizedCategoryIds) > 0 ? $normalizedCategoryIds : null,
            'start_time' => $validated['start_time'] ?? null,
            'end_time' => $validated['end_time'] ?? null,
            'weekdays_only' => (bool) ($validated['weekdays_only'] ?? false),
            'dine_in_takeout_only' => array_key_exists('dine_in_takeout_only', $validated)
                ? (bool) $validated['dine_in_takeout_only']
                : true,
            'verification_mode' => $validated['verification_mode'] ?? ArbiterPassPerk::VERIFY_NONE,
            'require_proof_note' => (bool) ($validated['require_proof_note'] ?? false),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
            'sort_order' => (int) ($validated['sort_order'] ?? ((int) ArbiterPassPerk::max('sort_order') + 1)),
        ]);
        $perk->load('rewardProduct:id,name,price');
        $perk->loadCount([
            'redemptions' => fn ($q) => $q->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED),
        ]);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_perk_created',
            "Created Arbiter Pass perk '{$perk->title}'",
            $request,
            $request->user(),
            ArbiterPassPerk::class,
            $perk->id,
            ['code' => $perk->code, 'perk_kind' => $perk->perk_kind],
            'info'
        );

        return $this->sendResponse($passes->formatCatalogPerk($perk), 'Perk added to catalog.', 201);
    }

    public function adminPerksUpdate(Request $request, int $perkId, ArbiterPassService $passes): JsonResponse
    {
        $perk = ArbiterPassPerk::find($perkId);
        if (!$perk) {
            return $this->sendNotFound('Perk not found');
        }

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:120',
            'reward_text' => 'sometimes|required|string|max:160',
            'description' => 'nullable|string|max:500',
            'perk_kind' => 'sometimes|required|in:voucher,time_window,order_perk,challenge',
            'campaign_month' => ['nullable', 'regex:/^\d{4}-\d{2}$/'],
            'campaign_label' => 'nullable|string|max:60',
            'max_uses' => 'nullable|integer|min:1|max:999',
            'max_uses_per_day' => 'nullable|integer|min:1|max:99',
            'target_count' => 'nullable|integer|min:1|max:100',
            'estimated_value' => 'nullable|numeric|min:0|max:10000',
            'discount_amount' => 'nullable|numeric|min:0|max:10000',
            'is_free_item' => 'nullable|boolean',
            'reward_product_id' => 'nullable|integer|exists:products,id',
            'reward_quantity' => 'nullable|integer|min:1|max:20',
            'min_order_amount' => 'nullable|numeric|min:0|max:100000',
            'applicable_category_ids' => 'nullable|array',
            'applicable_category_ids.*' => 'integer|exists:categories,id',
            'start_time' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'end_time' => ['nullable', 'regex:/^\d{2}:\d{2}$/'],
            'weekdays_only' => 'nullable|boolean',
            'dine_in_takeout_only' => 'nullable|boolean',
            'verification_mode' => 'nullable|in:none,otp_or_id',
            'require_proof_note' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
            'sort_order' => 'nullable|integer|min:0|max:999',
        ]);

        if (array_key_exists('applicable_category_ids', $validated)) {
            $norm = $passes->normalizeCategoryIds($validated['applicable_category_ids']);
            $validated['applicable_category_ids'] = count($norm) > 0 ? $norm : null;
        }
        if (array_key_exists('discount_amount', $validated)) {
            $validated['discount_amount'] = round((float) ($validated['discount_amount'] ?? 0), 2);
        }

        $perk->fill($validated);
        if ($perk->is_free_item) {
            $perk->discount_amount = 0.0;
            $perk->reward_quantity = max(1, (int) ($perk->reward_quantity ?? 1));
        } else {
            $perk->reward_product_id = null;
            $perk->reward_quantity = 1;
        }
        if ($perk->perk_kind !== ArbiterPassPerk::KIND_CHALLENGE) {
            $perk->target_count = 1;
        }
        $perk->save();
        $perk->load('rewardProduct:id,name,price');
        $perk->loadCount([
            'redemptions' => fn ($q) => $q->where('status', ArbiterPassPerkRedemption::STATUS_REDEEMED),
        ]);

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_perk_updated',
            "Updated Arbiter Pass perk '{$perk->title}'",
            $request,
            $request->user(),
            ArbiterPassPerk::class,
            $perk->id,
            ['code' => $perk->code, 'is_active' => (bool) $perk->is_active],
            'info'
        );

        return $this->sendResponse($passes->formatCatalogPerk($perk), 'Perk updated.');
    }

    public function adminPerksDestroy(Request $request, int $perkId): JsonResponse
    {
        $perk = ArbiterPassPerk::find($perkId);
        if (!$perk) {
            return $this->sendNotFound('Perk not found');
        }

        $title = $perk->title;
        $code = $perk->code;
        $perk->delete();

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_perk_deleted',
            "Deleted Arbiter Pass perk '{$title}'",
            $request,
            $request->user(),
            ArbiterPassPerk::class,
            $perkId,
            ['code' => $code],
            'warning'
        );

        return $this->sendResponse(null, 'Perk removed from catalog. Past redemption logs are preserved.');
    }

    public function voidPerkRedemption(Request $request, int $redemptionId, ArbiterPassService $passes): JsonResponse
    {
        $redemption = ArbiterPassPerkRedemption::with(['arbiterPass', 'user'])->find($redemptionId);
        if (!$redemption) {
            return $this->sendNotFound('Perk redemption not found.');
        }

        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:255',
        ]);

        try {
            $updated = $passes->voidPerkRedemption($redemption, $request->user(), $validated['reason']);
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot void redemption.');
        }

        app(AuditLogService::class)->record(
            'security',
            'arbiter_pass_perk_voided',
            "Voided perk redemption '{$updated->title}' ({$updated->claim_code}): {$updated->void_reason}",
            $request,
            $request->user(),
            ArbiterPassPerkRedemption::class,
            $updated->id,
            ['claim_code' => $updated->claim_code, 'reason' => $updated->void_reason],
            'warning'
        );

        return $this->sendResponse($passes->formatPerkRedemption($updated), 'Perk redemption voided and reversed.');
    }

    public function posRedeemPerk(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $validated = $request->validate([
            'pass_id' => 'required|integer|exists:arbiter_passes,id',
            'perk_id' => 'required|integer|exists:arbiter_pass_perks,id',
            'estimated_value' => 'nullable|numeric|min:0|max:10000',
            'notes' => 'nullable|string|max:255',
            'verification_method' => 'nullable|in:none,otp,valid_id',
            'counter_otp' => 'nullable|string|max:12',
            'ticket_subtotal' => 'nullable|numeric|min:0|max:500000',
            'ticket_category_ids' => 'nullable|array',
            'ticket_category_ids.*' => 'integer',
            'order_id' => 'nullable|integer|exists:orders,id',
        ]);

        $pass = ArbiterPass::findOrFail((int) $validated['pass_id']);
        $perk = ArbiterPassPerk::findOrFail((int) $validated['perk_id']);

        try {
            $result = $passes->redeemCatalogPerk(
                $pass,
                $perk,
                $request->user(),
                isset($validated['estimated_value']) ? (float) $validated['estimated_value'] : null,
                $validated['notes'] ?? null,
                [
                    'verification_method' => $validated['verification_method'] ?? 'none',
                    'counter_otp' => $validated['counter_otp'] ?? null,
                    'ticket_subtotal' => $validated['ticket_subtotal'] ?? 0,
                    'ticket_category_ids' => $validated['ticket_category_ids'] ?? null,
                    'order_id' => $validated['order_id'] ?? null,
                ]
            );
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot redeem perk.');
        }

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_perk_redeemed',
            "Redeemed perk '{$perk->title}' for {$pass->pass_number} (Code: {$result['claim_code']})",
            $request,
            $request->user(),
            ArbiterPassPerk::class,
            $perk->id,
            [
                'pass_id' => $pass->id,
                'claim_code' => $result['claim_code'],
                'verification_method' => $validated['verification_method'] ?? 'none',
            ],
            'info'
        );

        return $this->sendResponse($result, "Perk redeemed! Code: {$result['claim_code']}");
    }

    public function posProgressPerk(Request $request, ArbiterPassService $passes): JsonResponse
    {
        $validated = $request->validate([
            'pass_id' => 'required|integer|exists:arbiter_passes,id',
            'perk_id' => 'required|integer|exists:arbiter_pass_perks,id',
            'delta' => 'nullable|integer|min:1|max:10',
        ]);

        $pass = ArbiterPass::findOrFail((int) $validated['pass_id']);
        $perk = ArbiterPassPerk::findOrFail((int) $validated['perk_id']);

        try {
            $result = $passes->incrementChallengePerk(
                $pass,
                $perk,
                $request->user(),
                (int) ($validated['delta'] ?? 1)
            );
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors(), collect($e->errors())->flatten()->first() ?? 'Cannot update perk progress.');
        }

        app(AuditLogService::class)->record(
            'data_change',
            'arbiter_pass_perk_progressed',
            "Updated progress: {$result['message']} ({$pass->pass_number})",
            $request,
            $request->user(),
            ArbiterPassPerk::class,
            $perk->id,
            ['pass_id' => $pass->id, 'current_count' => $result['perk']['current_count']],
            'info'
        );

        return $this->sendResponse($result, $result['message']);
    }
}
