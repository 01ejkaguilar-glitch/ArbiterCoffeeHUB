<?php

namespace App\Channels;

use App\Models\User;
use App\Services\WebPushService;
use Illuminate\Notifications\Notification;

class WebPushChannel
{
    public function __construct(private readonly WebPushService $webPush)
    {
    }

    public function send(object $notifiable, Notification $notification): void
    {
        if (!($notifiable instanceof User) || !method_exists($notification, 'toWebPush')) {
            return;
        }

        $payload = $notification->toWebPush($notifiable);

        if (is_array($payload) && $payload !== []) {
            $this->webPush->sendToUser($notifiable, $payload);
        }
    }
}
