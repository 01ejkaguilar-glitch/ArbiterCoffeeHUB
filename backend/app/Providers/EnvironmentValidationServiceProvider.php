<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class EnvironmentValidationServiceProvider extends ServiceProvider
{
    /**
     * Register services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap services.
     */
    public function boot(): void
    {
        // Skip validation in local environment
        if ($this->app->environment('local')) {
            return;
        }

        $connection = config('database.default');
        $dbConfig = config("database.connections.{$connection}", []);

        $data = [
            'DB_CONNECTION' => $connection,
            'APP_KEY' => config('app.key'),
        ];
        $required = [
            'DB_CONNECTION' => 'required',
            'APP_KEY' => 'required',
        ];

        if ($connection !== 'sqlite') {
            $data['DB_HOST'] = $dbConfig['host'] ?? null;
            $data['DB_PORT'] = $dbConfig['port'] ?? null;
            $data['DB_DATABASE'] = $dbConfig['database'] ?? null;
            $data['DB_USERNAME'] = $dbConfig['username'] ?? null;
            $data['DB_PASSWORD'] = $dbConfig['password'] ?? null;

            $required['DB_HOST'] = 'required';
            $required['DB_PORT'] = 'required|integer';
            $required['DB_DATABASE'] = 'required';
            $required['DB_USERNAME'] = 'required';
            $required['DB_PASSWORD'] = 'required';
        }

        $validator = Validator::make($data, $required);

        if ($validator->fails()) {
            throw new \RuntimeException(
                'Environment validation failed. Please check your .env file.' . PHP_EOL .
                implode(PHP_EOL, $validator->errors()->all())
            );
        }
    }
}
