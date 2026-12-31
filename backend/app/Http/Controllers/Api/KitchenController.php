<?php

namespace App\Http\Controllers\Api;

use App\Models\Order;
use App\Models\Payment;
use App\Http\Middleware\CacheResponse;
use App\Services\AuditLogService;
use App\Services\BestSellerService;
use App\Services\EmployeeRoleSyncService;
use App\Services\OrderStockService;
use App\Events\OrderStatusUpdated;
use App\Notifications\OrderStatusNotification;
use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;
use App\Http\Requests\UpdateOrderStatusRequest;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class KitchenController extends BaseController
{
    use CacheTaggingTrait;
    /**
     * Get kitchen dashboard statistics
     */
    public function getDashboard()
    {
        try {
            $today = now()->startOfDay();

            // Get food category IDs once (non-beverage categories)
            $foodCategoryIds = \App\Models\Category::where('name', 'NOT LIKE', '%coffee%')
                ->where('name', 'NOT LIKE', '%tea%')
                ->where('name', 'NOT LIKE', '%beverage%')
                ->where('name', 'NOT LIKE', '%drink%')
                ->pluck('id');

            // Get food order IDs in a single query
            $foodOrderIds = \App\Models\OrderItem::whereHas('product', function ($q) use ($foodCategoryIds) {
                $q->whereIn('category_id', $foodCategoryIds);
            })->pluck('order_id')->unique();

            // Single query with conditional counts instead of 4 separate queries
            $counts = Order::whereIn('id', $foodOrderIds)
                ->where('order_number', 'NOT LIKE', 'HOLD-%')
                ->selectRaw("
                    SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_orders,
                    SUM(CASE WHEN status = 'preparing' THEN 1 ELSE 0 END) as preparing_orders,
                    SUM(CASE WHEN status = 'completed' AND DATE(updated_at) = ? THEN 1 ELSE 0 END) as completed_today,
                    SUM(CASE WHEN DATE(created_at) = ? THEN 1 ELSE 0 END) as total_food_orders_today
                ", [$today->toDateString(), $today->toDateString()])
                ->first();

            $completedFoodToday = Order::whereIn('id', $foodOrderIds)
                ->where('order_number', 'NOT LIKE', 'HOLD-%')
                ->where('status', 'completed')
                ->whereDate('updated_at', $today)
                ->get(['created_at', 'prepared_at', 'completed_at']);

            $prepMinutes = [];
            foreach ($completedFoodToday as $order) {
                $finishedAt = $order->prepared_at ?? $order->completed_at;
                if ($finishedAt && $order->created_at) {
                    $prepMinutes[] = max(0, (int) round(abs($order->created_at->diffInMinutes($finishedAt))));
                }
            }
            $avgPrepLabel = count($prepMinutes) > 0
                ? round(array_sum($prepMinutes) / count($prepMinutes)) . ' min'
                : 'No data yet';

            $stats = [
                'pending_orders' => (int) ($counts->pending_orders ?? 0),
                'preparing_orders' => (int) ($counts->preparing_orders ?? 0),
                'completed_today' => (int) ($counts->completed_today ?? 0),
                'total_food_orders_today' => (int) ($counts->total_food_orders_today ?? 0),
                'average_preparation_time' => $avgPrepLabel,
            ];

            return $this->sendResponse($stats, 'Kitchen dashboard statistics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve dashboard', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get food order queue (orders containing food items)
     */
    public function getOrderQueue()
    {
        try {
            // Filter food orders at the database level instead of loading all + filtering in PHP
            $foodOrders = Order::whereIn('status', ['pending', 'confirmed', 'preparing', 'ready'])
                ->where('order_number', 'NOT LIKE', 'HOLD-%')
                ->whereHas('orderItems.product.category', function ($q) {
                    $q->where('name', 'NOT LIKE', '%coffee%')
                      ->where('name', 'NOT LIKE', '%tea%')
                      ->where('name', 'NOT LIKE', '%beverage%')
                      ->where('name', 'NOT LIKE', '%drink%');
                })
                ->with(['orderItems.product.category', 'user.arbiterPass', 'user.customerProfile'])
                ->orderBy('created_at', 'asc')
                ->get();

            $queueData = [
                'pending_orders' => $foodOrders->where('status', 'pending')->values()->toArray(),
                'confirmed_orders' => $foodOrders->where('status', 'confirmed')->values()->toArray(),
                'preparing_orders' => $foodOrders->where('status', 'preparing')->values()->toArray(),
                'ready_orders' => $foodOrders->where('status', 'ready')->values()->toArray(),
                'total_queue' => $foodOrders->count(),
            ];

            return $this->sendResponse($queueData, 'Kitchen order queue retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve order queue', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update order status
     */
    public function updateOrderStatus(UpdateOrderStatusRequest $request, int|string $id)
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

                if ($newStatus === 'preparing' && !$order->prepared_at) {
                    $order->prepared_at = now();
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
                'kitchen_order_status_updated',
                "Kitchen updated {$order->order_number} status: {$oldStatus} → {$order->status}",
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
     * Get completed food orders
     */
    public function getCompletedOrders(Request $request)
    {
        try {
            $query = Order::where('status', 'completed')
                ->whereHas('orderItems.product.category', function ($q) {
                    $q->where('name', 'NOT LIKE', '%coffee%')
                      ->where('name', 'NOT LIKE', '%tea%')
                      ->where('name', 'NOT LIKE', '%beverage%')
                      ->where('name', 'NOT LIKE', '%drink%');
                })
                ->with(['orderItems.product.category', 'user.arbiterPass', 'user.customerProfile']);

            if ($request->has('date') && $request->input('date')) {
                $query->whereDate('completed_at', $request->input('date'));
            }

            $orders = $query->orderBy('completed_at', 'desc')->paginate(20);

            return $this->sendResponse($orders, 'Completed orders retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve completed orders', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get kitchen performance metrics
     */
    public function getPerformance(Request $request)
    {
        try {
            $user = Auth::user();
            $period = $request->input('period', 'today');

            $query = Order::whereHas('orderItems.product.category', function ($q) {
                $q->where('name', 'NOT LIKE', '%coffee%')
                  ->where('name', 'NOT LIKE', '%tea%')
                  ->where('name', 'NOT LIKE', '%beverage%')
                  ->where('name', 'NOT LIKE', '%drink%');
            });

            if ($period === 'today') {
                $query->whereDate('created_at', today());
            } elseif ($period === 'week') {
                $query->whereBetween('created_at', [now()->startOfWeek(), now()->endOfWeek()]);
            } elseif ($period === 'month') {
                $query->whereMonth('created_at', now()->month);
            }

            $totalOrders = $query->count();
            $completedOrders = (clone $query)->where('status', 'completed')->count();

            $stats = [
                'orders_completed' => $completedOrders,
                'total_orders' => $totalOrders,
                'period' => $period,
            ];

            return $this->sendResponse($stats, 'Kitchen performance metrics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve performance metrics', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get current shift for logged-in kitchen staff
     */
    public function getCurrentShift()
    {
        try {
            $user = Auth::user();
            $today = today();
            $employee = app(EmployeeRoleSyncService::class)->resolveForUser($user);

            $shift = \App\Models\Shift::where('employee_id', $employee?->id)
                ->where('date', $today)
                ->whereIn('status', ['scheduled', 'confirmed'])
                ->first();

            if (!$shift) {
                return $this->sendResponse(null, 'No active shift found for today');
            }

            $shiftData = [
                'id' => $shift->id,
                'date' => $shift->date->format('Y-m-d'),
                'start_time' => $shift->start_time?->format('H:i:s'),
                'end_time' => $shift->end_time?->format('H:i:s'),
                'position' => $shift->position,
                'role' => $shift->role,
                'status' => $shift->status,
            ];

            return $this->sendResponse($shiftData, 'Current shift information retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve shift information', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get today's tasks for kitchen staff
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
}
