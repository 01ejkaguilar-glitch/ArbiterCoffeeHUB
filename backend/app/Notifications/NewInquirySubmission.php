<?php

namespace App\Notifications;

use App\Channels\FcmChannel;
use App\Channels\WebPushChannel;
use App\Models\Inquiry;
use App\Services\FcmService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class NewInquirySubmission extends Notification implements ShouldQueue
{
    use Queueable;

    protected $inquiry;

    /**
     * Create a new notification instance.
     */
    public function __construct(Inquiry $inquiry)
    {
        $this->inquiry = $inquiry;
    }

    /**
     * Get the notification's delivery channels.
     */
    public function via($notifiable): array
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
     * Get the mail representation of the notification.
     */
    public function toMail($notifiable): MailMessage
    {
        $inquiryType = ucfirst(str_replace('_', ' ', $this->inquiry->type));
        
        $message = (new MailMessage)
            ->subject('New ' . $inquiryType . ' Inquiry')
            ->greeting('Hello Admin!')
            ->line('You have received a new ' . strtolower($inquiryType) . ' inquiry.')
            ->line('**Name:** ' . $this->inquiry->full_name)
            ->line('**Email:** ' . $this->inquiry->email)
            ->line('**Phone:** ' . $this->inquiry->phone);

        // Add type-specific details
        if ($this->inquiry->type === 'barista_training') {
            $details = $this->inquiry->details;
            $message->line('**Experience Level:** ' . ($details['experience_level'] ?? 'Not specified'))
                    ->line('**Preferred Schedule:** ' . ($details['preferred_schedule'] ?? 'Not specified'))
                    ->line('**Background:** ' . ($details['background'] ?? 'Not provided'))
                    ->line('**Motivation:** ' . ($details['motivation'] ?? 'Not provided'));
        } elseif ($this->inquiry->type === 'arbiter_express') {
            $details = $this->inquiry->details;
            $message->line('**Event Date:** ' . ($details['event_date'] ?? 'Not specified'))
                    ->line('**Event Time:** ' . ($details['event_time'] ?? 'Not specified'))
                    ->line('**Location:** ' . ($details['location'] ?? 'Not specified'))
                    ->line('**Guest Count:** ' . ($details['guest_count'] ?? 'Not specified'))
                    ->line('**Service Type:** ' . ($details['service_type'] ?? 'Not specified'))
                    ->line('**Budget Range:** ' . ($details['budget_range'] ?? 'Not provided'))
                    ->line('**Special Requests:** ' . ($details['special_requests'] ?? 'None'));
        }

        $inboxUrl = rtrim((string) config('app.frontend_url'), '/') . '/manage/admin/operations';
        $message->action('View in Dashboard', $inboxUrl)
                ->line('Please review and respond to this inquiry promptly.');

        return $message;
    }

    /**
     * Get the database representation of the notification.
     */
    public function toDatabase($notifiable): array
    {
        $inquiryType = ucfirst(str_replace('_', ' ', $this->inquiry->type));

        return [
            'title' => 'New ' . $inquiryType . ' Inquiry',
            'message' => $this->inquiry->full_name . ' submitted a ' . strtolower($inquiryType) . ' inquiry.',
            'type' => 'inquiry_submission',
            'data' => [
                'inquiry_id' => $this->inquiry->id,
                'type' => $this->inquiry->type,
                'name' => $this->inquiry->full_name,
                'email' => $this->inquiry->email,
            ],
            'action' => [
                'label' => 'Open Inbox',
                'url' => '/manage/admin/operations',
            ],
        ];
    }

    /**
     * Get the Web Push payload representation of the notification.
     */
    public function toWebPush($notifiable): array
    {
        $inquiryType = ucfirst(str_replace('_', ' ', $this->inquiry->type));

        return [
            'title' => 'New ' . $inquiryType . ' Inquiry',
            'body' => $this->inquiry->full_name . ' submitted a ' . strtolower($inquiryType) . ' inquiry.',
            'url' => '/manage/admin/operations',
            'tag' => 'inquiry-' . $this->inquiry->id,
        ];
    }

    /**
     * Get the FCM payload representation of the notification.
     */
    public function toFcm($notifiable): array
    {
        return array_merge($this->toWebPush($notifiable), [
            'type' => 'inquiry_submission',
        ]);
    }

    /**
     * Get the array representation of the notification.
     */
    public function toArray($notifiable): array
    {
        return $this->toDatabase($notifiable);
    }
}
