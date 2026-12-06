<?php

return [
    App\Providers\AppServiceProvider::class,
    App\Providers\RouteServiceProvider::class,
    App\Providers\EventServiceProvider::class,
    App\Providers\AuthServiceProvider::class,
    App\Providers\EnvironmentValidationServiceProvider::class,
    App\Providers\FeatureFlagServiceProvider::class,
    Illuminate\Broadcasting\BroadcastServiceProvider::class,
    Laravel\Sanctum\SanctumServiceProvider::class,
];
