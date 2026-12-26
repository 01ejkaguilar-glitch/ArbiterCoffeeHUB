<?php

namespace App\Jobs;

use App\Models\Order;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Notifications\OrderStatusNotification;
use Illuminate\Support\Facades\Log;

/**
 * Process order notifications (email + database logging) with exponential backoff retry.
 */
class ProcessOrderNotification extends BaseJob
{
    public $order;
    public $notificationType;

    /**
     * Create a new job instance.
     */
    public function __construct(Order $order, $notificationType = 'created')
    {
        $this->order = $order;
        $this->notificationType = $notificationType;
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

        // Notify baristas and kitchen staff about newly placed orders
        if ($this->notificationType === 'created') {
            try {
                $staff = User::whereHas('roles', function ($query) {
                    $query->whereIn('name', ['barista', 'kitchen-staff']);
                })->where('id', '!=', $order->user_id)->get();

                $alert = new AppAlertNotification(
                    title: 'New Order - ' . $order->order_number,
                    message: ucfirst($order->order_type) . ' order placed (₱' . number_format((float) $order->total_amount, 2) . ').',
                    type: 'new_order',
                    actionUrl: '/staff/barista',
                    actionLabel: 'Open Queue',
                    tag: 'new-order-' . $order->id,
                    data: ['order_id' => $order->id, 'order_number' => $order->order_number],
                );

                foreach ($staff as $member) {
                    $member->notify($alert);
                }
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
