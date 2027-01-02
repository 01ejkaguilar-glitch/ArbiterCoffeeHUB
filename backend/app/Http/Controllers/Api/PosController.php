<?php

namespace App\Http\Controllers\Api;

use App\Events\OrderCreated;
use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;
use App\Http\Middleware\CacheResponse;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Payment;
use App\Models\Category;
use App\Models\LoyaltyCard;
use App\Models\LoyaltyStamp;
use App\Services\AuditLogService;
use App\Services\BestSellerService;
use App\Services\LoyaltyCardService;
use App\Services\OrderStockService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;

class PosController extends BaseController
{
    use CacheTaggingTrait;

    private const SHOP_TIMEZONE = 'Asia/Manila';

    /**
     * Compute today's business-day start/end in Asia/Manila, converted to the DB/app timezone.
     *
     * @return array{0: Carbon, 1: Carbon}
     */
    private function shopTodayRange(): array
    {
        $appTz = (string) config('app.timezone', 'UTC');
        $now = Carbon::now(self::SHOP_TIMEZONE);

        return [
            $now->copy()->startOfDay()->setTimezone($appTz),
            $now->copy()->endOfDay()->setTimezone($appTz),
        ];
    }
    /**
     * Get all available products grouped by category for the POS grid.
     */
    public function getProducts()
    {
        try {
            $categories = Category::where('is_active', true)
                ->orderBy('sort_order')
                ->with(['products' => function ($q) {
                    $q->where('is_available', true)
                      ->where(function ($sq) {
                          $sq->whereNull('stock_quantity')
                             ->orWhere('stock_quantity', '>', 0);
                      })
                      ->orderBy('name');
                }])
                ->get()
                ->map(function ($cat) {
                    return [
                        'id' => $cat->id,
                        'name' => $cat->name,
                        'products' => $cat->products->map(function ($p) {
                            return [
                                'id' => $p->id,
                                'name' => $p->name,
                                'price' => (float) $p->price,
                                'image_url' => $p->image_url,
                                'stock_quantity' => $p->stock_quantity,
                                'customization_options' => $p->customization_options,
                            ];
                        }),
                    ];
                });

            return $this->sendResponse($categories, 'Products loaded');
        } catch (\Exception $e) {
            return $this->sendError('Failed to load products', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Create a POS order (walk-in, no customer account required).
     */
    public function createOrder(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|integer|exists:products,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.special_instructions' => 'nullable|string|max:255',
            'items.*.customizations' => 'nullable|array',
            'order_type' => 'required|in:dine-in,take-out',
            'payment_method' => 'required|in:cash,gcash,card',
            'amount_tendered' => 'nullable|numeric|min:0',
            'reference_number' => 'nullable|string|max:100',
            'customer_name' => 'nullable|string|max:100',
            'loyalty_card_number' => 'nullable|string|max:32',
            'arbiter_pass_number' => 'nullable|string|max:32',
            'arbiter_pass_perks' => 'nullable|array|max:5',
            'arbiter_pass_perks.*.perk_id' => 'required|integer|exists:arbiter_pass_perks,id',
            'arbiter_pass_perks.*.verification_method' => 'nullable|in:none,otp,valid_id',
            'arbiter_pass_perks.*.counter_otp' => 'nullable|string|max:12',
            'arbiter_pass_perks.*.notes' => 'nullable|string|max:255',
            'discount_type' => 'nullable|in:senior,pwd,arbiter_pass',
            'discount_percent' => 'nullable|numeric|min:0|max:100',
            'notes' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        $loyaltyCard = null;
        $loyaltyCardNumber = trim((string) $request->input('loyalty_card_number', ''));
        if ($loyaltyCardNumber !== '') {
            $loyaltyCard = LoyaltyCard::with('user')
                ->whereRaw('UPPER(card_number) = ?', [strtoupper($loyaltyCardNumber)])
                ->first();
            if (!$loyaltyCard || !$loyaltyCard->user) {
                return $this->sendError('Loyalty card number not found.', 422);
            }
        }

        $arbiterPass = null;
        $arbiterPassNumber = trim((string) $request->input('arbiter_pass_number', ''));
        $passService = app(\App\Services\ArbiterPassService::class);
        if ($arbiterPassNumber !== '') {
            $arbiterPass = $passService->lookupByPassNumber($arbiterPassNumber);
            if (!$arbiterPass || !$arbiterPass->isActive()) {
                return $this->sendError('Arbiter Pass is invalid, expired, or revoked.', 422);
            }
        } elseif ($loyaltyCard?->user) {
            // Auto-link active Arbiter Pass when cashier only scanned the Loyalty Card
            $arbiterPass = $passService->getActivePassForUser($loyaltyCard->user);
        }
        $requestedPerksInput = $request->input('arbiter_pass_perks', []);
        if (!is_array($requestedPerksInput)) {
            $requestedPerksInput = [];
        }
        if (count($requestedPerksInput) > 0) {
            if (!app(\App\Services\PlatformStatusService::class)->isEnabled('arbiter_pass_enabled', true)) {
                return $this->sendError('Arbiter Pass VIP discounts are temporarily paused.', 503);
            }
            if (!$arbiterPass) {
                return $this->sendError('Please scan or enter an active Arbiter Pass to apply VIP perks.', 422);
            }
            if (in_array($request->input('discount_type'), ['senior', 'pwd'], true)) {
                return $this->sendError('Arbiter Pass perks cannot be combined with Senior/PWD discounts.', 422);
            }
            $perkIdsCheck = array_map(fn ($p) => (int) ($p['perk_id'] ?? 0), $requestedPerksInput);
            if (count($perkIdsCheck) !== count(array_unique($perkIdsCheck))) {
                return $this->sendError('Duplicate Arbiter Pass perks are not allowed on the same transaction.', 422);
            }
        }

        if ($request->input('discount_type') === 'arbiter_pass') {
            if (!app(\App\Services\PlatformStatusService::class)->isEnabled('arbiter_pass_enabled', true)) {
                return $this->sendError('Arbiter Pass VIP discounts are temporarily paused.', 503);
            }
            if (!$arbiterPass) {
                return $this->sendError('Please scan or enter an active Arbiter Pass to apply the VIP discount.', 422);
            }
        }

        try {
            DB::beginTransaction();

            $barista = Auth::user();
            $customerName = $request->input('customer_name') ?: $loyaltyCard?->user?->name ?: $arbiterPass?->user?->name;
            $items = $request->input('items');
            $subtotal = 0;
            $orderItems = [];
            $requestedTotals = [];

            // Batch-load all products with pessimistic lock in deterministic order
            $productIds = array_values(array_unique(array_map('intval', array_column($items, 'product_id'))));
            sort($productIds);
            $products = Product::with('category')->whereIn('id', $productIds)->lockForUpdate()->get()->keyBy('id');
            $custService = app(\App\Services\ProductCustomizationService::class);

            foreach ($items as $item) {
                $product = $products->get((int) $item['product_id']);
                if (!$product || !$product->is_available) {
                    DB::rollBack();
                    return $this->sendError('Product unavailable: ' . ($product->name ?? 'Unknown'), 400);
                }

                $quantity = (int) $item['quantity'];
                $requestedTotals[$product->id] = ($requestedTotals[$product->id] ?? 0) + $quantity;

                if ($product->stock_quantity !== null && $product->stock_quantity < $requestedTotals[$product->id]) {
                    DB::rollBack();
                    return $this->sendError("Insufficient stock for {$product->name}", 422, [
                        'product' => $product->name,
                        'available_stock' => $product->stock_quantity,
                    ]);
                }

                try {
                    $resolved = $custService->resolveForProduct(
                        $product,
                        isset($item['customizations']) && is_array($item['customizations']) ? $item['customizations'] : null,
                        $item['special_instructions'] ?? null,
                    );
                } catch (\Illuminate\Validation\ValidationException $ve) {
                    DB::rollBack();
                    return $this->sendValidationError($ve->errors());
                }

                $unitPrice = $resolved['unit_price'];
                $subtotal += $unitPrice * $quantity;

                $orderItems[] = [
                    'product_id' => $product->id,
                    'quantity' => $quantity,
                    'unit_price' => $unitPrice,
                    'special_instructions' => $item['special_instructions'] ?? null,
                    'customizations' => $resolved['normalized'],
                ];
            }

            // Decrement stock once per product in deterministic lock order
            ksort($requestedTotals);
            foreach ($requestedTotals as $productId => $totalQty) {
                $product = $products->get($productId);
                if ($product && $product->stock_quantity !== null) {
                    $product->decrement('stock_quantity', $totalQty);
                }
            }

            // Apply VIP/Statutory percentage discount + stacked fixed-peso Arbiter Pass perks
            $discountType = $request->input('discount_type');
            $discountPercent = (float) $request->input('discount_percent', 0);
            if ($discountType === 'arbiter_pass' && $arbiterPass) {
                $discountPercent = (float) $passService->getConfig()['discount_percent'];
            }
            $vipDiscountAmount = 0.0;
            if ($discountType && $discountPercent > 0) {
                $vipDiscountAmount = round($subtotal * ($discountPercent / 100), 2);
            }

            $orderCategoryIds = array_values(array_unique(array_filter(array_map(
                fn ($i) => (int) ($products->get((int) $i['product_id'])?->category_id ?? 0),
                $items
            ))));

            $perkModelsById = [];
            $rawPerkDiscount = 0.0;
            if (count($requestedPerksInput) > 0) {
                $reqIds = array_map(fn ($p) => (int) $p['perk_id'], $requestedPerksInput);
                $perkModels = \App\Models\ArbiterPassPerk::whereIn('id', $reqIds)->get()->keyBy('id');
                foreach ($requestedPerksInput as $entry) {
                    $pid = (int) $entry['perk_id'];
                    $pm = $perkModels->get($pid);
                    if (!$pm || (float) ($pm->discount_amount ?? 0) <= 0) {
                        DB::rollBack();
                        return $this->sendValidationError([
                            'arbiter_pass_perks' => ['One of the selected perks does not have a POS cash discount amount configured.'],
                        ]);
                    }
                    $perkModelsById[$pid] = $pm;
                    $rawPerkDiscount += (float) $pm->discount_amount;
                }
            }

            $perkDiscountAmount = min(
                max(0.0, round($subtotal - $vipDiscountAmount, 2)),
                round($rawPerkDiscount, 2)
            );
            if ($perkDiscountAmount > 0 && !$discountType) {
                $discountType = 'arbiter_pass';
            }

            $discountAmount = round($vipDiscountAmount + $perkDiscountAmount, 2);
            $totalAmount = max(0, round($subtotal - $discountAmount, 2));

            $perkNotesList = array_map(
                fn ($pm) => "{$pm->title} (-₱" . number_format((float) $pm->discount_amount, 2) . ')',
                array_values($perkModelsById)
            );

            // Generate POS-prefixed order number in shop timezone
            $orderNumber = 'POS-' . Carbon::now(self::SHOP_TIMEZONE)->format('Ymd') . '-' . strtoupper(substr(uniqid(), -6));

            $order = Order::create([
                'user_id' => $loyaltyCard?->user_id ?? $arbiterPass?->user_id,
                'arbiter_pass_id' => $arbiterPass?->id,
                'arbiter_pass_number' => $arbiterPass?->pass_number,
                'barista_id' => $barista->id,
                'order_number' => $orderNumber,
                'status' => 'preparing',
                'order_type' => $request->input('order_type'),
                'subtotal' => $subtotal,
                'discount_type' => $discountType ?: null,
                'discount_amount' => $discountAmount,
                'perk_discount_amount' => $perkDiscountAmount,
                'delivery_fee' => 0,
                'total_amount' => $totalAmount,
                'payment_method' => $request->input('payment_method'),
                'payment_status' => 'pending',
                'notes' => trim(implode(' | ', array_filter([
                    $customerName ? 'Customer: ' . $customerName : null,
                    $arbiterPass ? "Arbiter Pass: {$arbiterPass->pass_number}" : null,
                    $discountType && $vipDiscountAmount > 0 ? "Discount: {$discountType} ({$discountPercent}%)" : null,
                    count($perkNotesList) > 0 ? 'Perks: ' . implode(', ', $perkNotesList) : null,
                    $request->input('notes'),
                ]))),
                'special_instructions' => null,
            ]);

            foreach ($orderItems as $item) {
                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $item['product_id'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'special_instructions' => $item['special_instructions'],
                    'customizations' => $item['customizations'] ?? null,
                ]);
            }

            // Atomically validate & redeem stacked fixed-peso Arbiter Pass perks linked to this order
            $appliedPerksSummary = [];
            $deferredPerkEffects = [];
            if (count($requestedPerksInput) > 0 && $arbiterPass) {
                foreach ($requestedPerksInput as $entry) {
                    $pid = (int) $entry['perk_id'];
                    $pm = $perkModelsById[$pid];
                    try {
                        $redeemRes = $passService->redeemCatalogPerk(
                            $arbiterPass,
                            $pm,
                            $barista,
                            (float) $pm->discount_amount,
                            isset($entry['notes']) ? (string) $entry['notes'] : null,
                            [
                                'order_id' => $order->id,
                                'ticket_subtotal' => $subtotal,
                                'ticket_category_ids' => $orderCategoryIds,
                                'verification_method' => $entry['verification_method'] ?? 'none',
                                'counter_otp' => $entry['counter_otp'] ?? null,
                                'defer_side_effects' => true,
                            ]
                        );
                    } catch (\Illuminate\Validation\ValidationException $ve) {
                        DB::rollBack();
                        return $this->sendValidationError(
                            $ve->errors(),
                            collect($ve->errors())->flatten()->first() ?? 'Could not apply Arbiter Pass perk.'
                        );
                    }
                    $deferredPerkEffects[] = $redeemRes;
                    $appliedPerksSummary[] = [
                        'perk_id' => $pm->id,
                        'title' => $pm->title,
                        'claim_code' => $redeemRes['claim_code'],
                        'discount_amount' => round((float) $pm->discount_amount, 2),
                    ];
                }
            }

            // Process payment immediately for POS
            $paymentMethod = $request->input('payment_method');
            $payment = Payment::create([
                'order_id' => $order->id,
                'amount' => $totalAmount,
                'method' => $paymentMethod,
                'transaction_id' => $paymentMethod === 'cash'
                    ? 'CASH-' . strtoupper(substr(uniqid(), -8))
                    : ($request->input('reference_number') ?? strtoupper(substr(uniqid(), -8))),
                'status' => 'paid',
                'paid_at' => now(),
            ]);

            $order->update(['payment_status' => 'paid']);

            $loyaltyReceipt = null;
            if ($loyaltyCard && $loyaltyCard->user) {
                $loyaltyService = app(LoyaltyCardService::class);
                $stampRecord = LoyaltyStamp::where('order_id', $order->id)->first();
                if (!$stampRecord) {
                    $stampRecord = $loyaltyService->awardStampForOrder($order, $barista->id);
                } elseif ($stampRecord->stamped_by === null) {
                    $stampRecord->stamped_by = $barista->id;
                    $stampRecord->save();
                }

                $activeCard = $loyaltyService->getOrCreateActiveCard($loyaltyCard->user, false);
                $unlockedReward = null;
                if ($stampRecord && $stampRecord->stamp_number === LoyaltyCard::STARTER_MILESTONE) {
                    $unlockedReward = 'starter';
                } elseif ($stampRecord && $stampRecord->stamp_number === LoyaltyCard::COFFEE_MILESTONE) {
                    $unlockedReward = 'coffee';
                }

                $stampAwarded = $stampRecord !== null;
                $currentCount = $stampRecord ? $stampRecord->loyaltyCard->stamps_count : $activeCard->stamps_count;
                $expiresAt = $stampRecord ? $stampRecord->loyaltyCard->expires_at : $activeCard->expires_at;
                $displayCardNo = $stampRecord ? $stampRecord->loyaltyCard->card_number : $activeCard->card_number;

                $loyaltyReceipt = [
                    'card_number' => $displayCardNo,
                    'customer_name' => $loyaltyCard->user->name,
                    'stamp_awarded' => $stampAwarded,
                    'stamps_count' => $currentCount,
                    'max_stamps' => LoyaltyCard::MAX_STAMPS,
                    'unlocked_reward' => $unlockedReward,
                    'expires_at' => $expiresAt?->toIso8601String(),
                    'message' => $stampAwarded
                        ? ($unlockedReward === 'coffee'
                            ? '10th stamp earned! Complimentary Coffee unlocked.'
                            : ($unlockedReward === 'starter'
                                ? '5th stamp earned! Complimentary Starter unlocked.'
                                : "+1 Loyalty Stamp added ({$currentCount}/" . LoyaltyCard::MAX_STAMPS . ').'))
                        : 'Order below ₱' . number_format(LoyaltyCard::MIN_ORDER_AMOUNT, 0) . ' minimum — no stamp added.',
                ];
            }

            DB::commit();

            if (count($deferredPerkEffects) > 0) {
                $passService->dispatchDeferredPerkSideEffects($deferredPerkEffects);
            }

            // Build response
            $order->load('orderItems.product.category', 'user.arbiterPass', 'user.customerProfile');

            try {
                event(new OrderCreated($order));
            } catch (\Throwable $broadcastError) {
                Log::warning('POS order broadcast failed', [
                    'order_id' => $order->id,
                    'error' => $broadcastError->getMessage(),
                ]);
            }

            try {
                app(\App\Services\OrderAlertService::class)->notifyStaffAndAdminsOfNewOrder($order, 'pos', $barista->id);
            } catch (\Throwable $alertError) {
                Log::warning('POS order staff alert failed', [
                    'order_id' => $order->id,
                    'error' => $alertError->getMessage(),
                ]);
            }

            $change = 0;
            $amountTendered = $request->input('amount_tendered', 0);
            if ($paymentMethod === 'cash' && $amountTendered > 0) {
                $change = round($amountTendered - $totalAmount, 2);
            }

            $this->clearTaggedCache(['orders']);
            BestSellerService::invalidate();
            CacheResponse::invalidate();

            app(AuditLogService::class)->record(
                'data_change',
                'pos_order_created',
                "POS order {$order->order_number} created ({$order->order_type}, ₱" . number_format((float) $order->total_amount, 2) . ", {$paymentMethod})",
                $request,
                $barista,
                Order::class,
                $order->id,
                [
                    'order_number' => $order->order_number,
                    'order_type' => $order->order_type,
                    'subtotal' => (float) $order->subtotal,
                    'discount_amount' => (float) $discountAmount,
                    'total_amount' => (float) $order->total_amount,
                    'payment_method' => $paymentMethod,
                    'items_count' => $order->orderItems->count(),
                ],
                $discountAmount > 0 ? 'warning' : 'info'
            );

            $arbiterPassReceipt = null;
            if ($arbiterPass) {
                $arbiterPass->loadMissing('user.customerProfile');
                $bdayStatus = $arbiterPass->user
                    ? $passService->birthdayDrinkStatus($arbiterPass->user, $arbiterPass)
                    : null;
                $arbiterPassReceipt = [
                    'pass_number' => $arbiterPass->pass_number,
                    'member_name' => $arbiterPass->user?->name ?? $customerName ?? 'VIP Member',
                    'discount_applied' => $discountType === 'arbiter_pass' && $discountAmount > 0,
                    'discount_percent' => $discountType === 'arbiter_pass' ? $discountPercent : 0,
                    'discount_amount' => $discountType === 'arbiter_pass' ? $discountAmount : 0,
                    'vip_discount_amount' => $discountType === 'arbiter_pass' ? $vipDiscountAmount : 0,
                    'perk_discount_amount' => $perkDiscountAmount,
                    'applied_perks' => $appliedPerksSummary,
                    'expires_at' => $arbiterPass->expires_at?->toIso8601String(),
                    'birth_month_eligible' => (bool) ($bdayStatus['eligible_now'] ?? false),
                ];
            }

            return $this->sendResponse([
                'order' => [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'status' => $order->status,
                    'order_type' => $order->order_type,
                    'subtotal' => (float) $order->subtotal,
                    'discount_type' => $order->discount_type,
                    'discount_amount' => $discountAmount,
                    'perk_discount_amount' => (float) $perkDiscountAmount,
                    'is_vip_order' => (bool) $order->is_vip_order,
                    'arbiter_pass_number' => $order->arbiter_pass_number,
                    'total_amount' => (float) $order->total_amount,
                    'payment_method' => $order->payment_method,
                    'payment_status' => $order->payment_status,
                    'customer_name' => $customerName,
                    'barista_name' => $barista->name,
                    'items' => $order->orderItems->map(function ($oi) use ($custService) {
                        $cust = is_array($oi->customizations) ? $oi->customizations : null;
                        $baseName = $oi->product->name ?? 'Unknown';
                        $summary = $custService->formatModifierSummary($cust);
                        $displayName = $summary ? "{$baseName} ({$summary})" : $baseName;

                        return [
                            'product_name' => $displayName,
                            'quantity' => $oi->quantity,
                            'unit_price' => (float) $oi->unit_price,
                            'total' => (float) ($oi->quantity * $oi->unit_price),
                            'customizations' => $cust,
                        ];
                    }),
                    'created_at' => $order->created_at->toDateTimeString(),
                ],
                'payment' => [
                    'amount' => (float) $payment->amount,
                    'method' => $payment->method,
                    'amount_tendered' => (float) $amountTendered,
                    'change' => $change,
                    'reference' => $payment->transaction_id,
                ],
                'loyalty' => $loyaltyReceipt,
                'arbiter_pass' => $arbiterPassReceipt,
            ], 'Order created successfully', 201);
        } catch (\Throwable $e) {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            return $this->sendError('Failed to create order', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Hold/park an order for later (save cart state).
     */
    public function holdOrder(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|integer|exists:products,id',
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.special_instructions' => 'nullable|string|max:255',
            'items.*.customizations' => 'nullable|array',
            'order_type' => 'required|in:dine-in,take-out',
            'customer_name' => 'nullable|string|max:100',
            'notes' => 'nullable|string|max:500',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        try {
            DB::beginTransaction();

            $barista = Auth::user();
            $items = $request->input('items');
            $subtotal = 0;
            $orderItems = [];

            $custService = app(\App\Services\ProductCustomizationService::class);
            foreach ($items as $item) {
                $product = Product::with('category')->findOrFail($item['product_id']);
                try {
                    $resolved = $custService->resolveForProduct(
                        $product,
                        isset($item['customizations']) && is_array($item['customizations']) ? $item['customizations'] : null,
                        $item['special_instructions'] ?? null,
                    );
                } catch (\Illuminate\Validation\ValidationException $ve) {
                    DB::rollBack();
                    return $this->sendValidationError($ve->errors());
                }
                $unitPrice = $resolved['unit_price'];
                $quantity = $item['quantity'];
                $subtotal += $unitPrice * $quantity;

                $orderItems[] = [
                    'product_id' => $product->id,
                    'quantity' => $quantity,
                    'unit_price' => $unitPrice,
                    'special_instructions' => $item['special_instructions'] ?? null,
                    'customizations' => $resolved['normalized'],
                ];
            }

            $orderNumber = 'HOLD-' . Carbon::now(self::SHOP_TIMEZONE)->format('Ymd') . '-' . strtoupper(substr(uniqid(), -6));

            $order = Order::create([
                'user_id' => null,
                'barista_id' => $barista->id,
                'order_number' => $orderNumber,
                'status' => 'pending',
                'order_type' => $request->input('order_type'),
                'subtotal' => $subtotal,
                'delivery_fee' => 0,
                'total_amount' => $subtotal,
                'payment_method' => 'cash',
                'payment_status' => 'pending',
                'notes' => trim(implode(' | ', array_filter([
                    'HELD ORDER',
                    $request->input('customer_name') ? 'Customer: ' . $request->input('customer_name') : null,
                    $request->input('notes'),
                ]))),
            ]);

            foreach ($orderItems as $item) {
                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $item['product_id'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'special_instructions' => $item['special_instructions'],
                    'customizations' => $item['customizations'] ?? null,
                ]);
            }

            DB::commit();

            $order->load('orderItems.product');

            app(AuditLogService::class)->record(
                'data_change',
                'pos_order_held',
                "POS held order {$order->order_number} (₱" . number_format((float) $order->total_amount, 2) . ')',
                $request,
                Auth::user(),
                Order::class,
                $order->id,
                [
                    'order_number' => $order->order_number,
                    'total_amount' => (float) $order->total_amount,
                    'customer_name' => $request->input('customer_name'),
                ],
                'info'
            );

            return $this->sendResponse([
                'id' => $order->id,
                'order_number' => $order->order_number,
                'customer_name' => $request->input('customer_name'),
                'item_count' => $order->orderItems->count(),
                'total_amount' => (float) $order->total_amount,
                'created_at' => $order->created_at->toDateTimeString(),
            ], 'Order held successfully', 201);
        } catch (\Throwable $e) {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            return $this->sendError('Failed to hold order', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get all held/parked orders for today.
     */
    public function getHeldOrders()
    {
        try {
            $orders = Order::where('order_number', 'like', 'HOLD-%')
                ->where('status', 'pending')
                ->where('payment_status', 'pending')
                ->whereBetween('created_at', $this->shopTodayRange())
                ->with('orderItems.product')
                ->orderBy('created_at', 'desc')
                ->get()
                ->map(function ($order) {
                    $customerName = null;
                    if ($order->notes && preg_match('/Customer:\s*([^|]+)/', $order->notes, $m)) {
                        $customerName = trim($m[1]);
                    }
                    return [
                        'id' => $order->id,
                        'order_number' => $order->order_number,
                        'customer_name' => $customerName,
                        'order_type' => $order->order_type,
                        'items' => $order->orderItems->map(function ($oi) {
                            return [
                                'product_id' => $oi->product_id,
                                'product_name' => $oi->product->name ?? 'Unknown',
                                'quantity' => $oi->quantity,
                                'unit_price' => (float) $oi->unit_price,
                                'customizations' => $oi->customizations,
                            ];
                        }),
                        'total_amount' => (float) $order->total_amount,
                        'created_at' => $order->created_at->toDateTimeString(),
                    ];
                });

            return $this->sendResponse($orders, 'Held orders loaded');
        } catch (\Exception $e) {
            return $this->sendError('Failed to load held orders', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Resume a held order (return its data and delete the hold record).
     */
    public function resumeHeldOrder(int|string $id)
    {
        try {
            $order = Order::where('id', $id)
                ->where('order_number', 'like', 'HOLD-%')
                ->where('status', 'pending')
                ->with('orderItems.product')
                ->firstOrFail();

            $customerName = null;
            if ($order->notes && preg_match('/Customer:\s*([^|]+)/', $order->notes, $m)) {
                $customerName = trim($m[1]);
            }

            $data = [
                'order_type' => $order->order_type,
                'customer_name' => $customerName,
                'items' => $order->orderItems->map(function ($oi) {
                    return [
                        'product_id' => $oi->product_id,
                        'product_name' => $oi->product->name ?? 'Unknown',
                        'price' => (float) $oi->unit_price,
                        'quantity' => $oi->quantity,
                        'image_url' => $oi->product->image_url ?? null,
                        'special_instructions' => $oi->special_instructions,
                        'customizations' => $oi->customizations,
                    ];
                }),
            ];

            // Delete the held order so it's no longer listed
            $order->orderItems()->delete();
            $order->forceDelete();
            $this->clearTaggedCache(['orders']);
            BestSellerService::invalidate();
            CacheResponse::invalidate();

            return $this->sendResponse($data, 'Held order resumed');
        } catch (ModelNotFoundException) {
            return $this->sendNotFound('Held order not found');
        } catch (\Exception $e) {
            return $this->sendError('Failed to resume held order', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Void / cancel a POS order (requires reason).
     */
    public function voidOrder(Request $request, int|string $id)
    {
        $validator = Validator::make($request->all(), [
            'reason' => 'required|string|max:255',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        try {
            $reason = (string) $request->input('reason');
            $result = DB::transaction(function () use ($id, $reason) {
                $order = Order::where('id', $id)
                    ->where(function ($q) {
                        $q->where('order_number', 'like', 'POS-%')
                          ->orWhere('order_number', 'like', 'HOLD-%');
                    })
                    ->lockForUpdate()
                    ->first();

                if (!$order) {
                    return ['error' => 'not_found'];
                }

                if ($order->status === 'cancelled') {
                    return ['error' => 'already_cancelled'];
                }

                $notes = trim((string) $order->notes);
                $order->status = 'cancelled';
                if (!$order->completed_at) {
                    $order->completed_at = now();
                }
                $order->notes = $notes !== '' ? ($notes . ' | VOIDED: ' . $reason) : ('VOIDED: ' . $reason);

                // Restore stock for non-held orders that had stock decremented
                if (str_starts_with($order->order_number, 'POS-')) {
                    app(OrderStockService::class)->restoreStock($order);

                    // Mark payment as refunded
                    Payment::where('order_id', $order->id)->update(['status' => 'refunded']);
                    $order->payment_status = 'refunded';

                    // Reverse any Arbiter Pass perk redemptions linked to this POS order
                    $passService = app(\App\Services\ArbiterPassService::class);
                    $linkedRedemptions = \App\Models\ArbiterPassPerkRedemption::where('order_id', $order->id)
                        ->where('status', \App\Models\ArbiterPassPerkRedemption::STATUS_REDEEMED)
                        ->get();
                    foreach ($linkedRedemptions as $redemption) {
                        $passService->voidPerkRedemption(
                            $redemption,
                            Auth::user(),
                            "POS order {$order->order_number} voided: {$reason}"
                        );
                    }
                }

                $order->save();

                return ['order' => $order];
            });

            if (($result['error'] ?? null) === 'not_found') {
                return $this->sendNotFound('Order not found');
            }

            if (($result['error'] ?? null) === 'already_cancelled') {
                return $this->sendError('Order is already voided or cancelled.', 422);
            }

            /** @var Order $order */
            $order = $result['order'];

            $this->clearTaggedCache(['orders']);
            BestSellerService::invalidate();
            CacheResponse::invalidate();

            app(AuditLogService::class)->record(
                'data_change',
                'pos_order_voided',
                "POS voided {$order->order_number} (₱" . number_format((float) $order->total_amount, 2) . ') — Reason: ' . $reason,
                $request,
                Auth::user(),
                Order::class,
                $order->id,
                [
                    'order_number' => $order->order_number,
                    'total_amount' => (float) $order->total_amount,
                    'reason' => $reason,
                ],
                'warning'
            );

            return $this->sendResponse(null, 'Order voided successfully');
        } catch (\Throwable $e) {
            return $this->sendError('Failed to void order', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get daily POS sales summary for the current shift/day.
     */
    public function getDailySummary()
    {
        try {
            $todayRange = $this->shopTodayRange();
            $baristaId = Auth::id();

            $orders = Order::where('order_number', 'like', 'POS-%')
                ->whereBetween('created_at', $todayRange)
                ->where('status', '!=', 'cancelled')
                ->get();

            $myOrders = $orders->where('barista_id', $baristaId);

            // Payment method breakdown
            $paymentBreakdown = $orders->groupBy('payment_method')->map(function ($group, $method) {
                return [
                    'method' => $method,
                    'count' => $group->count(),
                    'total' => round($group->sum('total_amount'), 2),
                ];
            })->values();

            return $this->sendResponse([
                'total_orders' => $orders->count(),
                'total_sales' => round($orders->sum('total_amount'), 2),
                'my_orders' => $myOrders->count(),
                'my_sales' => round($myOrders->sum('total_amount'), 2),
                'average_order' => $orders->count() > 0
                    ? round($orders->sum('total_amount') / $orders->count(), 2)
                    : 0,
                'payment_breakdown' => $paymentBreakdown,
                'held_orders' => Order::where('order_number', 'like', 'HOLD-%')
                    ->where('status', 'pending')
                    ->whereBetween('created_at', $todayRange)
                    ->count(),
                'voided_orders' => Order::where('order_number', 'like', 'POS-%')
                    ->whereBetween('created_at', $todayRange)
                    ->where('status', 'cancelled')
                    ->count(),
            ], 'Daily summary loaded');
        } catch (\Exception $e) {
            return $this->sendError('Failed to load daily summary', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get recent POS transactions (last 20).
     */
    public function getRecentTransactions()
    {
        try {
            $transactions = Order::where('order_number', 'like', 'POS-%')
                ->whereBetween('created_at', $this->shopTodayRange())
                ->with('orderItems.product')
                ->orderBy('created_at', 'desc')
                ->limit(20)
                ->get()
                ->map(function ($order) {
                    return [
                        'id' => $order->id,
                        'order_number' => $order->order_number,
                        'status' => $order->status,
                        'order_type' => $order->order_type,
                        'total_amount' => (float) $order->total_amount,
                        'discount_type' => $order->discount_type,
                        'discount_amount' => (float) $order->discount_amount,
                        'is_vip_order' => (bool) $order->is_vip_order,
                        'arbiter_pass_number' => $order->arbiter_pass_number,
                        'payment_method' => $order->payment_method,
                        'payment_status' => $order->payment_status,
                        'item_count' => (int) $order->orderItems->sum('quantity'),
                        'created_at' => $order->created_at->toDateTimeString(),
                    ];
                });

            return $this->sendResponse($transactions, 'Recent transactions loaded');
        } catch (\Exception $e) {
            return $this->sendError('Failed to load transactions', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Look up a customer's 10-stamp loyalty card by card number or email.
     */
    public function lookupLoyaltyCard(Request $request, LoyaltyCardService $loyalty)
    {
        $query = trim((string) $request->query('q', ''));
        if ($query === '') {
            return $this->sendError('Please enter a loyalty card number or customer email.', 422);
        }

        $result = $loyalty->lookupByIdentifier($query);
        if (!$result) {
            return $this->sendError('No loyalty card or customer found for that lookup.', 404);
        }

        return $this->sendResponse($result, 'Loyalty card found');
    }

    /**
     * Mark a customer's unlocked loyalty reward ('starter' or 'coffee') as claimed at the POS.
     */
    public function claimLoyaltyReward(Request $request, LoyaltyCardService $loyalty)
    {
        $validator = Validator::make($request->all(), [
            'card_id' => 'required|integer|exists:loyalty_cards,id',
            'reward_type' => 'required|in:starter,coffee',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        try {
            $card = LoyaltyCard::findOrFail((int) $request->input('card_id'));
            $result = $loyalty->claimReward($card, (string) $request->input('reward_type'), Auth::user());

            app(AuditLogService::class)->record(
                'data_change',
                'loyalty_reward_claimed',
                "Claimed {$request->input('reward_type')} reward on loyalty card {$card->card_number}",
                $request,
                Auth::user(),
                LoyaltyCard::class,
                $card->id,
                [
                    'card_number' => $card->card_number,
                    'reward_type' => (string) $request->input('reward_type'),
                ],
                'info'
            );

            return $this->sendResponse($result, 'Loyalty reward claimed');
        } catch (\InvalidArgumentException $e) {
            return $this->sendError($e->getMessage(), 422);
        } catch (\Exception $e) {
            return $this->sendError('Failed to claim loyalty reward.', 500);
        }
    }
}
