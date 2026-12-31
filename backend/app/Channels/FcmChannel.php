<?php

namespace App\Channels;

use App\Models\User;
use App\Services\FcmService;
use Illuminate\Notifications\Notification;

class FcmChannel
{
    public function __construct(private readonly FcmService $fcm)
    {
    }

    public function send(object $notifiable, Notification $notification): void
    {
        if (!($notifiable instanceof User)) {
            return;
        }

        $payload = null;
        if (method_exists($notification, 'toFcm')) {
            $payload = $notification->toFcm($notifiable);
        } elseif (method_exists($notification, 'toWebPush')) {
            $payload = $notification->toWebPush($notifiable);
        }

        if (is_array($payload) && $payload !== []) {
            $this->fcm->sendToUser($notifiable, $payload);
        }
    }
}
