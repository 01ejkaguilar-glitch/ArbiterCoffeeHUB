<?php

namespace App\Notifications;

use App\Channels\FcmChannel;
use App\Channels\WebPushChannel;
use App\Models\Contact;
use App\Services\FcmService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class NewContactFormSubmission extends Notification implements ShouldQueue
{
    use Queueable;

    protected $contact;

    /**
     * Create a new notification instance.
     */
    public function __construct(Contact $contact)
    {
        $this->contact = $contact;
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
        $inboxUrl = rtrim((string) config('app.frontend_url'), '/') . '/manage/admin/operations';

        return (new MailMessage)
            ->subject('New Contact Form Submission - ' . $this->contact->subject)
            ->greeting('Hello Admin!')
            ->line('You have received a new contact form submission.')
            ->line('**Name:** ' . $this->contact->name)
            ->line('**Email:** ' . $this->contact->email)
            ->line('**Phone:** ' . ($this->contact->phone ?? 'Not provided'))
            ->line('**Inquiry Type:** ' . ucfirst(str_replace('_', ' ', $this->contact->inquiry_type)))
            ->line('**Subject:** ' . $this->contact->subject)
            ->line('**Message:**')
            ->line($this->contact->message)
            ->action('View in Dashboard', $inboxUrl)
            ->line('Please respond to this inquiry as soon as possible.');
    }

    /**
     * Get the database representation of the notification.
     */
    public function toDatabase($notifiable): array
    {
        return [
            'title' => 'New Contact Message',
            'message' => $this->contact->name . ': ' . ($this->contact->subject ?: 'Customer inquiry'),
            'type' => 'contact_submission',
            'data' => [
                'contact_id' => $this->contact->id,
                'name' => $this->contact->name,
                'email' => $this->contact->email,
                'subject' => $this->contact->subject,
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
        return [
            'title' => 'New Contact Message',
            'body' => $this->contact->name . ': ' . ($this->contact->subject ?: 'Customer inquiry'),
            'url' => '/manage/admin/operations',
            'tag' => 'contact-' . $this->contact->id,
        ];
    }

    /**
     * Get the FCM payload representation of the notification.
     */
    public function toFcm($notifiable): array
    {
        return array_merge($this->toWebPush($notifiable), [
            'type' => 'contact_submission',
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
