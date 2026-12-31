<?php

namespace App\Jobs;

use App\Models\Order;
use App\Notifications\OrderStatusNotification;
use App\Services\OrderAlertService;
use Illuminate\Support\Facades\Log;

/**
 * Process order notifications (email + database logging) with exponential backoff retry.
 */
class ProcessOrderNotification extends BaseJob
{
    public $order;
    public $notificationType;
    public bool $notifyStaff;

    /**
     * Create a new job instance.
     */
    public function __construct(Order $order, $notificationType = 'created', bool $notifyStaff = true)
    {
        $this->order = $order;
        $this->notificationType = $notificationType;
        $this->notifyStaff = $notifyStaff;
    }

    /**
     * Execute the job logic.
     */
    protected function handleJob(): void
    {
        $order = $this->order->load(['user', 'orderItems.product']);

        // Log the notification
        Log::channel('business')->info("Order notification sent", [
            'order_id' => $order->id,
            'order_number' => $order->order_number,
            'type' => $this->notificationType,
            'customer' => $order->user->email,
        ]);

        // Send notification (writes to database + sends email)
        $notifType = match ($this->notificationType) {
            'created'   => 'order_created',
            'ready'     => 'order_ready',
            'completed' => 'order_completed',
            'cancelled' => 'order_cancelled',
            default     => 'status_update',
        };
        $order->user->notify(new OrderStatusNotification($order, $notifType));

        // Notify matching baristas, kitchen staff, and admins when dispatched directly
        // (OrderController::store passes notifyStaff=false since it alerts synchronously post-commit).
        if ($this->notificationType === 'created' && $this->notifyStaff) {
            try {
                app(OrderAlertService::class)->notifyStaffAndAdminsOfNewOrder($order, 'online', $order->user_id);
            } catch (\Throwable $e) {
                Log::warning('Failed to dispatch staff new-order alert', [
                    'order_id' => $order->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }
    }

    /**
     * Handle a job failure (called after max attempts exceeded).
     */
    public function failed(\Throwable $exception): void
    {
        Log::error("Order notification job failed permanently", [
            'order_id' => $this->order->id,
            'error' => $exception->getMessage(),
        ]);
    }
}
