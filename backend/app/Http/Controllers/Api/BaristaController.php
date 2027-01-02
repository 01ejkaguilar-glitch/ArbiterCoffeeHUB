<?php

namespace App\Http\Controllers\Api;

use App\Models\CoffeeBean;
use App\Models\DailyFeaturedOrigin;
use App\Models\Order;
use App\Models\Payment;
use App\Http\Middleware\CacheResponse;
use Carbon\Carbon;
use App\Services\AuditLogService;
use App\Services\BestSellerService;
use App\Services\EmployeeRoleSyncService;
use App\Services\OrderStockService;
use App\Events\OrderStatusUpdated;
use App\Notifications\OrderStatusNotification;
use App\Http\Requests\UpdateOrderStatusRequest;
use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;
use App\Http\Requests\StoreCoffeeBeanByBaristaRequest;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class BaristaController extends BaseController
{
    use CacheTaggingTrait;
    /**
     * Get active orders queue
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getOrderQueue()
    {
        try {
            $orders = Order::whereIn('status', ['pending', 'confirmed', 'preparing', 'ready', 'cancellation_requested'])
                ->where('order_number', 'NOT LIKE', 'HOLD-%')
                ->with(['orderItems.product', 'user.arbiterPass', 'user.customerProfile', 'deliveryAddress'])
                ->orderBy('created_at', 'asc')
                ->get();

            $queueData = [
                'pending_orders' => $orders->where('status', 'pending')->values()->toArray(),
                'confirmed_orders' => $orders->where('status', 'confirmed')->values()->toArray(),
                'preparing_orders' => $orders->where('status', 'preparing')->values()->toArray(),
                'ready_orders' => $orders->where('status', 'ready')->values()->toArray(),
                'cancellation_requested_orders' => $orders->where('status', 'cancellation_requested')->values()->toArray(),
                'total_queue' => $orders->count(),
            ];

            return $this->sendResponse($queueData, 'Order queue retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve order queue', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update order status
     *
     * @param UpdateOrderStatusRequest $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateOrderStatus(UpdateOrderStatusRequest $request, $id)
    {
        try {
            $newStatus = (string) $request->input('status');
            $validTransitions = [
                'pending'   => ['confirmed', 'preparing', 'cancelled'],
                'confirmed' => ['preparing', 'cancelled'],
                'preparing' => ['ready', 'completed', 'cancelled'],
                'ready'     => ['completed'],
                'cancellation_requested' => ['cancelled', 'preparing', 'ready'],
                'completed' => [],
                'cancelled' => [],
            ];

            $result = DB::transaction(function () use ($request, $id, $newStatus, $validTransitions) {
                $order = Order::where('id', $id)->lockForUpdate()->firstOrFail();

                $allowed = $validTransitions[$order->status] ?? [];
                if (!in_array($newStatus, $allowed, true)) {
                    return [
                        'invalid' => true,
                        'current_status' => $order->status,
                        'requested_status' => $newStatus,
                    ];
                }

                $oldStatus = $order->status;
                $order->status = $newStatus;
                if (!$order->barista_id) {
                    $order->barista_id = Auth::id();
                }

                // Set timestamps based on status
                if ($newStatus === 'preparing' && !$order->prepared_at) {
                    $order->prepared_at = now();
                } elseif ($newStatus === 'ready' && !$order->completed_at) {
                    // ready is not a terminal state — leave completed_at unset
                } elseif (in_array($newStatus, ['completed', 'cancelled'], true) && !$order->completed_at) {
                    $order->completed_at = now();
                }

                if ($newStatus === 'completed' && !in_array($order->payment_status, ['paid', 'refunded'], true)) {
                    $order->payment_status = 'paid';
                    Payment::where('order_id', $order->id)
                        ->where('status', 'pending')
                        ->update(['status' => 'paid', 'paid_at' => now()]);
                }

                if ($request->input('notes')) {
                    $order->notes = $request->input('notes');
                }

                if ($request->input('estimated_completion_time')) {
                    $order->estimated_completion_time = $request->input('estimated_completion_time');
                }

                $order->save();

                if ($newStatus === 'cancelled' && $oldStatus !== 'cancelled') {
                    app(OrderStockService::class)->restoreStock($order);
                }

                return [
                    'invalid' => false,
                    'order' => $order,
                    'old_status' => $oldStatus,
                ];
            });

            if ($result['invalid']) {
                return $this->sendError('Invalid status transition', 400, [
                    'current_status' => $result['current_status'],
                    'requested_status' => $result['requested_status'],
                ]);
            }

            /** @var Order $order */
            $order = $result['order'];
            $oldStatus = $result['old_status'];

            $this->clearTaggedCache(['orders']);
            BestSellerService::invalidate();
            CacheResponse::invalidate();

            app(AuditLogService::class)->record(
                'data_change',
                'barista_order_status_updated',
                "Barista updated {$order->order_number} status: {$oldStatus} → {$order->status}",
                $request,
                Auth::user(),
                Order::class,
                $order->id,
                ['order_number' => $order->order_number, 'from' => $oldStatus, 'to' => $order->status],
                $order->status === 'cancelled' ? 'warning' : 'info'
            );

            $order->load(['orderItems.product', 'user']);

            // Broadcast real-time event and send notification to customer
            try {
                event(new OrderStatusUpdated($order, $oldStatus, $newStatus, Auth::user()));

                if ($order->user) {
                    $notifType = match ($newStatus) {
                        'preparing' => 'status_update',
                        'ready'     => 'order_ready',
                        'completed' => 'order_completed',
                        'cancelled' => 'order_cancelled',
                        default     => 'status_update',
                    };
                    $order->user->notify(new OrderStatusNotification($order, $notifType));
                }
            } catch (\Throwable $notifyError) {
                Log::warning('Order status notification failed', [
                    'order_id' => $order->id,
                    'error' => $notifyError->getMessage(),
                ]);
            }

            return $this->sendResponse($order, 'Order status updated successfully');
        } catch (ModelNotFoundException) {
            return $this->sendNotFound('Order not found');
        } catch (\Throwable $e) {
            return $this->sendError('Failed to update order status', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get completed orders
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getCompletedOrders(Request $request)
    {
        try {
            $query = Order::where('status', 'completed')
                ->with(['orderItems.product', 'user.arbiterPass', 'user.customerProfile', 'deliveryAddress']);

            // Filter by completed_at date if provided
            if ($request->has('date') && $request->input('date')) {
                $query->whereDate('completed_at', $request->input('date'));
            }

            $orders = $query->orderBy('completed_at', 'desc')
                ->paginate(20);

            return $this->sendResponse($orders, 'Completed orders retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve completed orders', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get barista dashboard statistics
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getDashboard()
    {
        try {
            $appTz = (string) config('app.timezone', 'UTC');
            $manilaNow = Carbon::now('Asia/Manila');
            $todayStart = $manilaNow->copy()->startOfDay()->setTimezone($appTz);
            $todayEnd = $manilaNow->copy()->endOfDay()->setTimezone($appTz);

            $completedTodayOrders = Order::where('status', 'completed')
                ->where('order_number', 'NOT LIKE', 'HOLD-%')
                ->whereBetween('updated_at', [$todayStart, $todayEnd])
                ->get();

            $prepMinutes = [];
            foreach ($completedTodayOrders as $order) {
                $finishedAt = $order->prepared_at ?? $order->completed_at;
                if ($finishedAt && $order->created_at) {
                    $prepMinutes[] = max(0, (int) round(abs($order->created_at->diffInMinutes($finishedAt))));
                }
            }
            $avgPrepLabel = count($prepMinutes) > 0
                ? round(array_sum($prepMinutes) / count($prepMinutes)) . ' min'
                : 'No data yet';

            $settledTodayRevenue = Order::settledSales()
                ->whereBetween('updated_at', [$todayStart, $todayEnd])
                ->where('status', 'completed')
                ->sum('total_amount');

            $stats = [
                'pending_orders' => Order::where('status', 'pending')
                    ->where('order_number', 'NOT LIKE', 'HOLD-%')
                    ->count(),
                'preparing_orders' => Order::where('status', 'preparing')->count(),
                'completed_today' => $completedTodayOrders->count(),
                'total_revenue_today' => (float) $settledTodayRevenue,
                'average_preparation_time' => $avgPrepLabel,
            ];

            return $this->sendResponse($stats, 'Dashboard statistics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve dashboard', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * List coffee beans (for barista management)
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function listCoffeeBeans()
    {
        try {
            $beans = CoffeeBean::orderBy('name', 'asc')->get();

            return $this->sendResponse($beans, 'Coffee beans retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve coffee beans', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update coffee bean stock
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateBeanStock(Request $request, $id)
    {
        try {
            $request->validate([
                'stock_quantity' => 'required|numeric|min:0',
            ]);

            $bean = CoffeeBean::findOrFail($id);
            $oldStock = $bean->stock_quantity;
            $bean->stock_quantity = $request->input('stock_quantity');
            $bean->save();

            app(AuditLogService::class)->record(
                'data_change',
                'barista_bean_stock_updated',
                "Updated bean stock \"{$bean->name}\": {$oldStock} → {$bean->stock_quantity}",
                $request,
                Auth::user(),
                CoffeeBean::class,
                $bean->id,
                ['name' => $bean->name, 'from' => $oldStock, 'to' => $bean->stock_quantity],
                'info'
            );

            return $this->sendResponse($bean, 'Coffee bean stock updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update coffee bean stock', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Add a new coffee bean to inventory (barista access)
     *
     * @param StoreCoffeeBeanByBaristaRequest $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function addCoffeeBean(StoreCoffeeBeanByBaristaRequest $request)
    {
        try {
            $request->validate([
                'image' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
            ]);

            $imageUrl = null;
            if ($request->hasFile('image')) {
                $image = $request->file('image');
                $ext = $image->extension() ?: (strtolower($image->getClientOriginalExtension()) ?: 'jpg');
                $filename = time() . '_' . Str::random(12) . '.' . $ext;
                $imagePath = $image->storeAs('coffee-beans', $filename, 'public');
                $imageUrl = '/storage/' . $imagePath;
            }

            $bean = CoffeeBean::create([
                'name' => $request->input('name'),
                'origin_country' => $request->input('origin_country'),
                'region' => $request->input('region'),
                'elevation' => $request->input('elevation'),
                'processing_method' => $request->input('processing_method'),
                'variety' => $request->input('variety'),
                'tasting_notes' => $request->input('tasting_notes'),
                'producer' => $request->input('producer'),
                'stock_quantity' => $request->input('stock_quantity', 0),
                'is_featured' => $request->input('is_featured', false),
                'image_url' => $imageUrl,
            ]);

            return $this->sendResponse($bean, 'Coffee bean added successfully', 201);
        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to add coffee bean', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Archive a coffee bean (soft delete)
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function archiveCoffeeBean($id)
    {
        try {
            $bean = CoffeeBean::findOrFail($id);
            $name = $bean->name;
            $bean->delete(); // Soft delete

            app(AuditLogService::class)->record(
                'data_change',
                'barista_bean_archived',
                "Archived coffee bean \"{$name}\"",
                request(),
                Auth::user(),
                CoffeeBean::class,
                $id,
                ['name' => $name],
                'warning'
            );

            return $this->sendResponse(null, 'Coffee bean archived successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to archive coffee bean', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get barista performance metrics
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getPerformance(Request $request)
    {
        try {
            $user = Auth::user();
            $period = $request->input('period', 'today');

            $query = Order::where('barista_id', $user->id);

            if ($period === 'today') {
                $query->whereDate('created_at', today());
            } elseif ($period === 'week') {
                $query->whereBetween('created_at', [now()->startOfWeek(), now()->endOfWeek()]);
            } elseif ($period === 'month') {
                $query->whereMonth('created_at', now()->month);
            }

            $totalOrders = $query->count();
            $completedOrders = (clone $query)->where('status', 'completed')->get();

            // Calculate average preparation time from timestamps
            $avgPrepTime = 0;
            if ($completedOrders->count() > 0) {
                $prepTimes = [];
                foreach ($completedOrders as $order) {
                    if ($order->prepared_at && $order->created_at) {
                        $prepTime = abs($order->created_at->diffInMinutes($order->prepared_at));
                        $prepTimes[] = $prepTime;
                    }
                }
                $avgPrepTime = count($prepTimes) > 0 ? array_sum($prepTimes) / count($prepTimes) : 0;
            }

            $baristaUser = Auth::user();
            $customerRating = null;
            $employeeId = app(EmployeeRoleSyncService::class)->resolveForUser($baristaUser)?->id;
            if ($employeeId) {
                $avgReview = \App\Models\PerformanceReview::where('employee_id', $employeeId)
                    ->whereNotNull('overall_score')
                    ->avg('overall_score');
                if ($avgReview !== null) {
                    $customerRating = round((float) $avgReview, 1);
                }
            }

            if ($customerRating === null) {
                $feedbackRows = \App\Models\Contact::where('inquiry_type', 'feedback')
                    ->get(['subject', 'message']);
                $ratings = [];
                foreach ($feedbackRows as $row) {
                    $text = ($row->subject ?? '') . ' ' . ($row->message ?? '');
                    if (preg_match('/\b([1-5])\/5\b/', $text, $matches) === 1) {
                        $ratings[] = (int) $matches[1];
                    }
                }
                if (count($ratings) > 0) {
                    $customerRating = round(array_sum($ratings) / count($ratings), 1);
                }
            }

            $stats = [
                'orders_completed' => $completedOrders->count(),
                'total_orders' => $totalOrders,
                'avg_preparation_time' => round($avgPrepTime, 1), // in minutes
                'customer_ratings' => $customerRating,
                'period' => $period,
            ];

            return $this->sendResponse($stats, 'Performance metrics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve performance metrics', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get current shift information for barista
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getCurrentShift()
    {
        try {
            $user = Auth::user();
            $today = today();
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);

            // Get today's shift for this barista
            $shift = \App\Models\Shift::where('employee_id', $employee?->id)
                ->where('date', $today)
                ->whereIn('status', ['scheduled', 'confirmed'])
                ->first();

            if (!$shift) {
                return $this->sendResponse(null, 'No active shift found for today');
            }

            $now = now();
            $shiftStart = $shift->start_time;
            $shiftEnd = $shift->end_time;

            $elapsedHours = $shiftStart && $now->isAfter($shiftStart)
                ? $shiftStart->diffInHours($now, true)
                : 0;

            $remainingHours = $shiftEnd && $now->isBefore($shiftEnd)
                ? $now->diffInHours($shiftEnd, true)
                : 0;

            $shiftData = [
                'id' => $shift->id,
                'date' => $shift->date->format('Y-m-d'),
                'start_time' => $shift->start_time?->format('H:i:s'),
                'end_time' => $shift->end_time?->format('H:i:s'),
                'position' => $shift->position,
                'role' => $shift->role,
                'status' => $shift->status,
                'notes' => $shift->notes,
                'elapsed_hours' => round($elapsedHours, 2),
                'remaining_hours' => round($remainingHours, 2),
                'breaks' => [] // TODO: Add break schedule if implemented
            ];

            return $this->sendResponse($shiftData, 'Current shift information retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve shift information', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get today's assigned tasks for barista
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getTodaysTasks()
    {
        try {
            $user = Auth::user();
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);

            $tasks = \App\Models\Task::where('assigned_to', $employee?->id)
                ->whereDate('due_date', today())
                ->orderBy('priority', 'desc')
                ->orderBy('created_at', 'asc')
                ->get();

            return $this->sendResponse($tasks, 'Today\'s tasks retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve today\'s tasks', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * List all featured origins
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function listFeaturedOrigins()
    {
        try {
            $featuredOrigins = DailyFeaturedOrigin::with('coffeeBean')
                ->orderBy('feature_date', 'desc')
                ->orderBy('created_at', 'desc')
                ->get();

            return $this->sendResponse($featuredOrigins, 'Featured origins retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve featured origins', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Create a new featured origin
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function createFeaturedOrigin(Request $request)
    {
        try {
            $request->validate([
                'coffee_bean_id' => 'required|exists:coffee_beans,id',
                'feature_date' => 'required|date|after_or_equal:today',
                'start_time' => 'nullable|date_format:H:i',
                'end_time' => 'nullable|date_format:H:i',
                'special_notes' => 'nullable|string|max:1000',
                'promotion_text' => 'nullable|string|max:500',
                'is_active' => 'boolean'
            ]);

            // Check if there's already a featured origin for this date (regardless of active status)
            $existing = DailyFeaturedOrigin::where('feature_date', $request->feature_date)
                ->first();

            if ($existing) {
                return $this->sendError('A featured origin is already scheduled for this date. Please edit the existing one.', 422);
            }

            $featuredOrigin = DailyFeaturedOrigin::create([
                'coffee_bean_id' => $request->coffee_bean_id,
                'feature_date' => $request->feature_date,
                'start_time' => $request->start_time,
                'end_time' => $request->end_time,
                'special_notes' => $request->special_notes,
                'promotion_text' => $request->promotion_text,
                'is_active' => $request->is_active ?? true,
                'created_by' => Auth::id(),
            ]);

            $featuredOrigin->load('coffeeBean');

            return $this->sendResponse($featuredOrigin, 'Featured origin created successfully', 201);
        } catch (\Exception $e) {
            return $this->sendError('Failed to create featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update a featured origin
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateFeaturedOrigin(Request $request, $id)
    {
        try {
            $featuredOrigin = DailyFeaturedOrigin::findOrFail($id);

            $request->validate([
                'coffee_bean_id' => 'sometimes|exists:coffee_beans,id',
                'feature_date' => 'sometimes|date',
                'start_time' => 'nullable|date_format:H:i',
                'end_time' => 'nullable|date_format:H:i',
                'special_notes' => 'nullable|string|max:1000',
                'promotion_text' => 'nullable|string|max:500',
                'is_active' => 'boolean'
            ]);

            // Check for conflicts if date is being changed
            if ($request->has('feature_date') && $request->feature_date !== $featuredOrigin->getRawOriginal('feature_date')) {
                $existing = DailyFeaturedOrigin::where('feature_date', $request->feature_date)
                    ->where('id', '!=', $id)
                    ->first();

                if ($existing) {
                    return $this->sendError('A featured origin is already scheduled for this date. Please edit the existing one.', 422);
                }
            }

            $featuredOrigin->update($request->only([
                'coffee_bean_id',
                'feature_date',
                'start_time',
                'end_time',
                'special_notes',
                'promotion_text',
                'is_active'
            ]));

            $featuredOrigin->load('coffeeBean');

            return $this->sendResponse($featuredOrigin, 'Featured origin updated successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to update featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Delete a featured origin
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function deleteFeaturedOrigin($id)
    {
        try {
            $featuredOrigin = DailyFeaturedOrigin::findOrFail($id);
            $featuredOrigin->delete();

            return $this->sendResponse(null, 'Featured origin deleted successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to delete featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get available coffee beans for featuring
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getAvailableBeans()
    {
        try {
            $beans = CoffeeBean::where('stock_quantity', '>', 0)
                ->select('id', 'name', 'origin_country', 'region', 'tasting_notes', 'stock_quantity')
                ->orderBy('name')
                ->get();

            return $this->sendResponse($beans, 'Available coffee beans retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve available beans', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get today's featured origin
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getTodaysFeaturedOrigin()
    {
        try {
            $featuredOrigin = DailyFeaturedOrigin::activeToday()
                ->with('coffeeBean')
                ->first();

            if (!$featuredOrigin) {
                return $this->sendResponse(null, 'No featured origin set for today');
            }

            return $this->sendResponse($featuredOrigin, 'Today\'s featured origin retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve today\'s featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get featured origin by date
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getFeaturedOriginByDate(Request $request)
    {
        try {
            $request->validate([
                'date' => 'required|date'
            ]);

            $featuredOrigin = DailyFeaturedOrigin::byDate($request->date)
                ->with('coffeeBean')
                ->first();

            if (!$featuredOrigin) {
                return $this->sendResponse(null, 'No featured origin found for this date');
            }

            return $this->sendResponse($featuredOrigin, 'Featured origin retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve featured origin', 500, ['error' => $e->getMessage()]);
        }
    }
}
