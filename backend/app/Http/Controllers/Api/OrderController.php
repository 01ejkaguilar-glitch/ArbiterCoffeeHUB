<?php

namespace App\Http\Controllers\Api;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use App\Events\OrderCreated;
use App\Jobs\ProcessOrderNotification;
use App\Notifications\OrderStatusNotification;
use App\Http\Requests\StoreOrderRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Carbon\Carbon;
use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;

class OrderController extends BaseController
{
    use CacheTaggingTrait;

    // Cache TTL in seconds
    const CACHE_TTL = 180; // 3 minutes (orders change relatively frequently)

    /**
     * Create a new order
     *
     * @param StoreOrderRequest $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function store(StoreOrderRequest $request)
    {
        $platformStatus = app(\App\Services\PlatformStatusService::class);
        if (!$platformStatus->isEnabled('online_ordering_enabled', true)) {
            return $this->sendError('Online ordering is temporarily paused for maintenance. Please try again shortly.', 503);
        }
        if ($request->input('order_type') === 'delivery' && !$platformStatus->isEnabled('delivery_enabled', true)) {
            return $this->sendError('Delivery ordering is temporarily paused. Please select Dine-in or Take-out.', 503);
        }

        try {
            DB::beginTransaction();

            $user = Auth::user();

            // Calculate total amount
            $subtotal = 0;
            $orderItems = [];

            $items = $request->input('items', []);

            // Batch-load all products with pessimistic lock in deterministic order
            $productIds = array_unique(array_column($items, 'product_id'));
            sort($productIds);
            $products = Product::with('category')->whereIn('id', $productIds)->lockForUpdate()->get()->keyBy('id');
            $custService = app(\App\Services\ProductCustomizationService::class);
            $requestedTotals = [];

            foreach ($items as $item) {
                $product = $products->get($item['product_id']);

                if (!$product || !$product->is_available) {
                    DB::rollBack();
                    return $this->sendError('Product not available', 400, [
                        'product' => $product->name ?? 'Unknown'
                    ]);
                }

                $quantity = (int) $item['quantity'];
                $requestedTotals[$product->id] = ($requestedTotals[$product->id] ?? 0) + $quantity;

                if ($product->stock_quantity !== null && $product->stock_quantity < $requestedTotals[$product->id]) {
                    DB::rollBack();
                    return $this->sendError('Insufficient product stock', 422, [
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

            ksort($requestedTotals);
            foreach ($requestedTotals as $pid => $totalQty) {
                $product = $products->get($pid);
                if ($product && $product->stock_quantity !== null) {
                    $product->decrement('stock_quantity', $totalQty);
                }
            }

            // Calculate delivery fee if applicable
            $deliveryFee = 0;
            $orderType = $request->input('order_type');
            if ($orderType === 'delivery') {
                $configuredFee = \App\Models\SystemConfig::getValue('delivery_fee', 50.00);
                $deliveryFee = is_numeric($configuredFee) ? max(0.0, (float) $configuredFee) : 50.00;
            }

            $arbiterPassEnabled = $platformStatus->isEnabled('arbiter_pass_enabled', true);
            $activePass = app(\App\Services\ArbiterPassService::class)->getActivePassForUser($user);
            $discountType = null;
            $discountAmount = 0.0;
            $orderNotes = $request->input('notes');
            if ($activePass && $arbiterPassEnabled) {
                $passCfg = app(\App\Services\ArbiterPassService::class)->getConfig();
                $allowDeliveryVip = (bool) ($passCfg['apply_discount_on_delivery'] ?? true);
                $passPct = (float) $passCfg['discount_percent'];
                if ($passPct > 0 && ($orderType !== 'delivery' || $allowDeliveryVip)) {
                    $discountType = 'arbiter_pass';
                    $discountAmount = round($subtotal * ($passPct / 100), 2);
                    $passLabel = "Arbiter Pass ({$passPct}%): {$activePass->pass_number}";
                    $orderNotes = trim(implode(' | ', array_filter([$passLabel, $orderNotes])));
                }
            }

            $totalAmount = max(0, round($subtotal - $discountAmount + $deliveryFee, 2));

            // Generate order number
            $orderNumber = 'ORD-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -6));

            // Create order
            $order = Order::create([
                'user_id' => $user->id,
                'arbiter_pass_id' => $activePass?->id,
                'arbiter_pass_number' => $activePass?->pass_number,
                'order_number' => $orderNumber,
                'status' => 'pending',
                'order_type' => $orderType,
                'subtotal' => $subtotal,
                'discount_type' => $discountType,
                'discount_amount' => $discountAmount,
                'delivery_fee' => $deliveryFee,
                'total_amount' => $totalAmount,
                'payment_method' => $request->input('payment_method'),
                'payment_status' => 'pending',
                'delivery_address_id' => $request->input('delivery_address_id'),
                'scheduled_time' => $this->parseScheduledTime($request->input('pickup_time')),
                'notes' => $orderNotes,
                // 'coupon_code' => $request->input('coupon_code'),
            ]);

            // Create order items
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

            // Load relationships
            $order->load(['orderItems.product', 'user.arbiterPass', 'user.customerProfile']);

            try {
                // Dispatch event for real-time notification
                event(new OrderCreated($order));

                // Notify matching baristas, kitchen staff, and admins immediately
                app(\App\Services\OrderAlertService::class)->notifyStaffAndAdminsOfNewOrder($order, 'online', $user->id);

                // Queue customer notification job (staff/admin already alerted above)
                ProcessOrderNotification::dispatch($order, 'created', false);

                // Clear cache for user's orders when new order is created
                $this->clearTaggedCache(['orders']);
            } catch (\Throwable $sideEffectError) {
                Log::warning('Order post-commit side effect failed', [
                    'order_id' => $order->id,
                    'error' => $sideEffectError->getMessage(),
                ]);
            }

            return $this->sendResponse($order, 'Order created successfully', 201);
        } catch (\Throwable $e) {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            return $this->sendError('Failed to create order', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get customer's orders
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function index(Request $request)
    {
        try {
            $user = Auth::user();

            // Create cache key based on user ID and request parameters
            $cacheKey = 'user_orders_' . $user->id . '_' . md5(json_encode($request->all()));

            // Try to get from cache with hit/miss tracking
            $orders = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($request) {
                $user = Auth::user();

                $query = Order::where('user_id', $user->id)
                    ->with(['orderItems.product']);

                // Filter by status if provided
                $status = $request->input('status');
                if ($status !== null) {
                    $query->where('status', $status);
                }

                // Filter by order type
                $orderType = $request->input('order_type');
                if ($orderType !== null) {
                    $query->where('order_type', $orderType);
                }

                // Filter by date range
                if ($request->has('date_from')) {
                    $query->whereDate('created_at', '>=', $request->input('date_from'));
                }
                if ($request->has('date_to')) {
                    $query->whereDate('created_at', '<=', $request->input('date_to'));
                }

                // Search by order number or product name
                $search = $request->input('search');
                if ($search !== null) {
                    $query->where(function ($q) use ($search) {
                        $q->where('order_number', 'like', '%' . $search . '%')
                          ->orWhereHas('orderItems.product', function ($productQuery) use ($search) {
                              $productQuery->where('name', 'like', '%' . $search . '%');
                          });
                    });
                }

                // Sort by created_at descending
                $perPage = min(max((int) $request->input('per_page', 15), 1), 100);
                return $query->orderBy('created_at', 'desc')
                    ->paginate($perPage);
            }, ['orders']);

            return $this->sendResponse($orders, 'Orders retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve orders', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get order details
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function show($id)
    {
        try {
            $user = Auth::user();

            // Create cache key scoped to user to prevent cross-user IDOR
            $cacheKey = 'order_' . $id . '_user_' . $user->id;

            $order = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($user, $id) {
                return Order::where('user_id', $user->id)
                    ->where('id', $id)
                    ->with(['orderItems.product', 'user.arbiterPass', 'user.customerProfile', 'deliveryAddress'])
                    ->first();
            }, ['orders']);

            if (!$order) {
                return $this->sendError('Order not found', 404);
            }

            return $this->sendResponse($order, 'Order details retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve order details', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Reorder a previous order
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function reorder($id)
    {
        try {
            $user = Auth::user();

            // Get original order with eager loaded relationships
            $originalOrder = Order::where('user_id', $user->id)
                ->where('id', $id)
                ->with(['orderItems.product'])
                ->first();

            if (!$originalOrder) {
                return $this->sendError('Order not found', 404);
            }

            DB::beginTransaction();

            // Calculate new total and prepare order items
            $totalAmount = 0;
            $orderItems = [];

            // Get all product IDs first and lock rows in deterministic order
            $productIds = $originalOrder->orderItems->pluck('product_id')->unique()->sort()->values()->toArray();
            $products = Product::whereIn('id', $productIds)->lockForUpdate()->get()->keyBy('id');

            foreach ($originalOrder->orderItems as $item) {
                $product = $products->get($item->product_id);

                if (!$product || !$product->is_available) {
                    continue; // Skip unavailable products
                }

                $quantity = (int) $item->quantity;
                if ($product->stock_quantity !== null && $product->stock_quantity < $quantity) {
                    continue; // Skip out-of-stock products
                }

                $unitPrice = $product->price; // Use current price
                $totalAmount += $unitPrice * $quantity;

                $orderItems[] = [
                    'product_id' => $product->id,
                    'quantity' => $quantity,
                    'unit_price' => $unitPrice,
                    'special_instructions' => $item->special_instructions ?? null,
                ];

                if ($product->stock_quantity !== null) {
                    $product->decrement('stock_quantity', $quantity);
                }
            }

            if (empty($orderItems)) {
                DB::rollBack();
                return $this->sendError('No available products to reorder', 400);
            }

            // Generate new order number
            $orderNumber = 'ORD-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -6));

            // Create new order
            $newOrder = Order::create([
                'user_id' => $user->id,
                'order_number' => $orderNumber,
                'status' => 'pending',
                'order_type' => $originalOrder->order_type,
                'subtotal' => $totalAmount,
                'delivery_fee' => $originalOrder->delivery_fee ?? 0,
                'total_amount' => $totalAmount + ($originalOrder->delivery_fee ?? 0),
                'payment_method' => $originalOrder->payment_method,
                'payment_status' => 'pending',
                'delivery_address_id' => $originalOrder->delivery_address_id,
                'notes' => $originalOrder->notes,
            ]);

            // Create order items
            foreach ($orderItems as $item) {
                OrderItem::create([
                    'order_id' => $newOrder->id,
                    'product_id' => $item['product_id'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                    'special_instructions' => $item['special_instructions'] ?? null,
                ]);
            }

            DB::commit();

            // Load relationships
            $newOrder->load(['orderItems.product', 'user']);

            // Dispatch event and notification for reordered order
            event(new OrderCreated($newOrder));
            ProcessOrderNotification::dispatch($newOrder, 'created');

            // Clear cache for user's orders when reordering
            $this->clearTaggedCache(['orders']);

            return $this->sendResponse($newOrder, 'Order reordered successfully', 201);
        } catch (\Exception $e) {
            DB::rollBack();
            return $this->sendError('Failed to reorder', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Request order cancellation
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function requestCancellation($id)
    {
        try {
            $user = Auth::user();

            $order = Order::where('user_id', $user->id)
                ->where('id', $id)
                ->first();

            if (!$order) {
                return $this->sendError('Order not found', 404);
            }

            // Check if order can be cancelled
            $cancellableStatuses = ['pending', 'confirmed'];
            if (!in_array($order->status, $cancellableStatuses)) {
                return $this->sendError(
                    'Order cannot be cancelled at this stage. Only pending or confirmed orders can be cancelled.',
                    400
                );
            }

            // Check if cancellation already requested
            if ($order->status === 'cancellation_requested') {
                return $this->sendError('Cancellation request already submitted', 400);
            }

            // Update order status to cancellation_requested
            $order->status = 'cancellation_requested';
            $order->save();

            // In a real implementation, you would:
            // 1. Send notification to admin
            // 2. Log the cancellation request
            // 3. Create a cancellation record with reason

            // Clear cache for this specific order when cancellation is requested
            $this->clearTaggedCache(['orders']);

            return $this->sendResponse($order, 'Cancellation request submitted successfully. Please wait for admin confirmation.');
        } catch (\Exception $e) {
            return $this->sendError('Failed to request cancellation', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Confirm order (for cash payments)
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function confirm($id)
    {
        try {
            $user = Auth::user();

            $order = Order::where('user_id', $user->id)
                ->where('id', $id)
                ->first();

            if (!$order) {
                return $this->sendError('Order not found', 404);
            }

            if ($order->status !== 'pending') {
                return $this->sendError('Order cannot be confirmed', 400, [
                    'current_status' => $order->status
                ]);
            }

            // Confirm order while keeping payment_status pending until verified by staff or payment gateway
            $order->status = 'confirmed';
            $order->save();

            $order->load(['orderItems.product']);

            // Clear cache for this specific order and user's orders when confirmed
            $this->clearTaggedCache(['orders']);

            return $this->sendResponse($order, 'Order confirmed successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to confirm order', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Send order notification to customer
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function sendNotification(Request $request, $id)
    {
        try {
            $validated = $request->validate([
                'type' => 'required|in:order_created,status_update,order_ready,order_completed,order_cancelled',
            ]);

            /** @var User|null $user */
            $user = Auth::user();

            // Allow both customer and staff to send notifications
            // Customer can only send for their own orders
            // Staff (barista, manager, admin) can send for any order
            $isStaff = $user && $user->hasAnyRole(['barista', 'kitchen-staff', 'manager', 'workforce-manager', 'admin', 'super-admin']);

            if (!$isStaff && !in_array($validated['type'], ['order_created', 'order_cancelled'], true)) {
                return $this->sendForbidden('Only staff members can send this notification type.');
            }

            $query = Order::query();

            if (!$isStaff) {
                $query->where('user_id', $user->id);
            }

            $order = $query->where('id', $id)->first();

            if (!$order) {
                return $this->sendError('Order not found', 404);
            }

            // Load the order's user relationship
            $order->load('user');

            if (!$order->user) {
                return $this->sendError('Order has no associated customer account', 400);
            }

            // Send notification to the customer
            $order->user->notify(new OrderStatusNotification($order, $validated['type']));

            return $this->sendResponse([
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'notification_type' => $validated['type'],
                'sent_to' => $order->user->email,
            ], 'Notification sent successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to send notification', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update order details
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function update(Request $request, $id)
    {
        try {
            $user = Auth::user();

            // Find order - customer can only update their own orders
            $order = Order::where('user_id', $user->id)
                ->where('id', $id)
                ->first();

            if (!$order) {
                return $this->sendError('Order not found', 404);
            }

            // Only allow updates for pending or preparing orders
            if (!in_array($order->status, ['pending', 'preparing'])) {
                return $this->sendError('Order can only be updated when pending or preparing', 400);
            }

            // Validate input
            $validated = $request->validate([
                'delivery_address_id' => 'sometimes|exists:addresses,id',
                'special_instructions' => 'sometimes|string|max:500',
                'scheduled_time' => 'sometimes|date_format:H:i|after_or_equal:now',
            ]);

            // Update fields if provided
            if ($request->has('delivery_address_id')) {
                // Verify address belongs to user
                $addressBelongsToUser = \App\Models\Address::where('id', $request->input('delivery_address_id'))
                    ->where('user_id', $user->id)
                    ->exists();

                if (!$addressBelongsToUser) {
                    return $this->sendError('Address does not belong to user', 403);
                }

                $order->delivery_address_id = $request->input('delivery_address_id');
            }

            if ($request->has('special_instructions')) {
                $order->special_instructions = $request->input('special_instructions');
            }

            if ($request->has('scheduled_time')) {
                $order->scheduled_time = $this->parseScheduledTime($request->input('scheduled_time'));
            }

            $order->save();

            // Load relationships for response
            $order->load(['orderItems.product', 'user', 'deliveryAddress']);

            // Clear cache for this specific order and user's orders when updated
            $this->clearTaggedCache(['orders']);

            return $this->sendResponse($order, 'Order updated successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update order', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Convert frontend pickup/schedule strings (e.g., "asap", "30min", "H:i", ISO) into a Carbon timestamp.
     */
    protected function parseScheduledTime(?string $value): ?Carbon
    {
        if (!$value) {
            return null;
        }

        $normalized = strtolower(trim($value));

        switch ($normalized) {
            case 'asap':
                return now()->addMinutes(15);
            case '30min':
                return now()->addMinutes(30);
            case '1hour':
                return now()->addHour();
            case 'tomorrow_morning':
                return now('Asia/Manila')->addDay()->setTime(8, 0, 0)->utc();
        }

        if (preg_match('/^\d{2}:\d{2}$/', $normalized)) {
            return Carbon::today('Asia/Manila')->setTimeFromTimeString($normalized)->utc();
        }

        try {
            return Carbon::parse($value);
        } catch (\Exception $e) {
            return null;
        }
    }
}