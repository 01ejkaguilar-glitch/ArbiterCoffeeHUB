<?php

namespace App\Events;

use App\Models\Order;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class OrderCreated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public Order $order;

    /**
     * Create a new event instance.
     */
    public function __construct(Order $order)
    {
        $this->order = $order->load(['user', 'orderItems.product']);
    }

    /**
     * Get the channels the event should broadcast on.
     *
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        $channels = [
            new PrivateChannel('barista-orders'),
            new PrivateChannel('kitchen-orders'),
        ];

        if ($this->order->user_id) {
            $channels[] = new PrivateChannel('user-orders-' . $this->order->user_id);
        }

        return $channels;
    }

    /**
     * The event's broadcast name.
     *
     * @return string
     */
    public function broadcastAs(): string
    {
        return 'order.created';
    }

    /**
     * Get the data to broadcast.
     *
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'order_id' => $this->order->id,
            'order_number' => $this->order->order_number,
            'customer_name' => $this->order->user?->name ?? 'Walk-in Customer',
            'items' => $this->order->orderItems->map(function ($item) {
                return [
                    'product' => $item->product?->name ?? 'Item',
                    'quantity' => $item->quantity,
                ];
            }),
            'order_type' => $this->order->order_type,
            'total_amount' => $this->order->total_amount,
            'timestamp' => now()->toISOString(),
        ];
    }
}
