<?php

namespace App\Notifications;

use App\Channels\FcmChannel;
use App\Channels\WebPushChannel;
use App\Models\Order;
use App\Services\FcmService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class OrderStatusNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * The order instance.
     *
     * @var Order
     */
    public $order;

    /**
     * The notification type.
     *
     * @var string
     */
    public $notificationType;

    /**
     * Create a new notification instance.
     */
    public function __construct(Order $order, string $notificationType = 'status_update')
    {
        $this->order = $order;
        $this->notificationType = $notificationType;
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        $channels = ['database'];
        $mailer = config('mail.default');
        $smtpHost = config('mail.mailers.smtp.host');
        if ($mailer && !($mailer === 'smtp' && (empty($smtpHost) || $smtpHost === 'smtp.example.com'))) {
            $channels[] = 'mail';
        }

        if (
            config('services.vapid.public_key')
            && config('services.vapid.private_key')
            && method_exists($notifiable, 'pushSubscriptions')
            && $notifiable->pushSubscriptions()->exists()
        ) {
            $channels[] = WebPushChannel::class;
        }

        if (
            app(FcmService::class)->isConfigured()
            && method_exists($notifiable, 'deviceTokens')
            && $notifiable->deviceTokens()->exists()
        ) {
            $channels[] = FcmChannel::class;
        }

        return $channels;
    }

    /**
     * Get the Web Push payload representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toWebPush(object $notifiable): array
    {
        return [
            'title' => $this->getSubject(),
            'body' => $this->getStatusMessage(),
            'url' => '/orders/' . $this->order->id,
            'tag' => 'order-' . $this->order->id,
        ];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): MailMessage
    {
        $orderUrl = config('app.frontend_url') . '/orders/' . $this->order->id;

        $message = (new MailMessage)
            ->subject($this->getSubject())
            ->greeting('Hello ' . $notifiable->name . '!');

        switch ($this->notificationType) {
            case 'order_created':
                $message->line('Thank you for your order!')
                    ->line('Your order #' . $this->order->order_number . ' has been successfully placed.')
                    ->line('Order Details:')
                    ->line('- Order Type: ' . ucfirst($this->order->order_type))
                    ->line('- Total Amount: ₱' . number_format((float)$this->order->total_amount, 2))
                    ->line('- Payment Method: ' . strtoupper($this->order->payment_method))
                    ->line('We will notify you once your order is being prepared.');
                break;

            case 'status_update':
                $message->line('Your order status has been updated.')
                    ->line('Order #' . $this->order->order_number . ' is now: ' . strtoupper($this->order->status))
                    ->line($this->getStatusMessage());
                break;

            case 'order_ready':
                if ($this->order->order_type === 'delivery') {
                    $message->line('Great news! Your order is ready for delivery!')
                        ->line('Order #' . $this->order->order_number . ' is being dispatched to your delivery address.');
                } else {
                    $message->line('Great news! Your order is ready!')
                        ->line('Order #' . $this->order->order_number . ' is now ready for pickup.')
                        ->line('Please proceed to the counter to collect your order.');
                }
                break;

            case 'order_completed':
                $message->line('Your order has been completed!')
                    ->line('Thank you for choosing Arbiter Coffee Shop.')
                    ->line('We hope you enjoyed your coffee experience.')
                    ->line('Order #' . $this->order->order_number)
                    ->line('Total: ₱' . number_format((float)$this->order->total_amount, 2));
                break;

            case 'order_cancelled':
                $message->line('Your order has been cancelled.')
                    ->line('Order #' . $this->order->order_number . ' has been cancelled.')
                    ->line('If you did not request this cancellation, please contact us immediately.');
                break;

            default:
                $message->line('Your order #' . $this->order->order_number . ' has been updated.');
        }

        $message->action('View Order Details', $orderUrl)
            ->salutation('Best regards, Arbiter Coffee Shop Team');

        return $message;
    }

    /**
     * Get the subject line for the notification.
     *
     * @return string
     */
    protected function getSubject(): string
    {
        switch ($this->notificationType) {
            case 'order_created':
                return 'Order Confirmation - ' . $this->order->order_number;
            case 'order_ready':
                return 'Order Ready - ' . $this->order->order_number;
            case 'order_completed':
                return 'Order Completed - ' . $this->order->order_number;
            case 'order_cancelled':
                return 'Order Cancelled - ' . $this->order->order_number;
            default:
                return 'Order Status Update - ' . $this->order->order_number;
        }
    }

    /**
     * Get the status-specific message.
     *
     * @return string
     */
    protected function getStatusMessage(): string
    {
        switch ($this->order->status) {
            case 'pending':
                return 'Your order is waiting to be processed.';
            case 'preparing':
                return 'Our baristas are preparing your order with care.';
            case 'ready':
                return $this->order->order_type === 'delivery'
                    ? 'Your order is ready and being dispatched for delivery!'
                    : 'Your order is ready for pickup!';
            case 'completed':
                return 'Your order has been completed. Thank you!';
            case 'cancelled':
                return 'Your order has been cancelled.';
            default:
                return 'Your order status has changed.';
        }
    }

    /**
     * Get the database representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toDatabase(object $notifiable): array
    {
        return [
            'title' => $this->getSubject(),
            'message' => $this->getStatusMessage(),
            'type' => $this->notificationType === 'order_ready'
                ? 'order_ready'
                : 'order_status',
            'data' => [
                'order_id' => $this->order->id,
                'order_number' => $this->order->order_number,
                'status' => $this->order->status,
                'total_amount' => $this->order->total_amount,
            ],
            'action' => [
                'label' => 'View Order',
                'url' => '/orders/' . $this->order->id,
            ],
        ];
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return $this->toDatabase($notifiable);
    }
}
