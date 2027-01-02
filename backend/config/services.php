<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Payment Gateway Services
    |--------------------------------------------------------------------------
    */

    'gcash' => [
        'api_url' => env('GCASH_API_URL', 'https://api.gcash.com/v1'),
        'api_key' => env('GCASH_API_KEY'),
        'merchant_id' => env('GCASH_MERCHANT_ID'),
        'webhook_secret' => env('GCASH_WEBHOOK_SECRET'),
    ],

    'maya' => [
        'api_url' => env('MAYA_API_URL', 'https://pg-sandbox.paymaya.com'),
        'public_key' => env('MAYA_PUBLIC_KEY'),
        'secret_key' => env('MAYA_SECRET_KEY'),
        'webhook_secret' => env('MAYA_WEBHOOK_SECRET'),
    ],

    'paypal' => [
        'client_id' => env('PAYPAL_CLIENT_ID'),
        'client_secret' => env('PAYPAL_CLIENT_SECRET'),
        'mode' => env('PAYPAL_MODE', 'sandbox'), // sandbox or live
    ],

    'stripe' => [
        'key' => env('STRIPE_KEY'),
        'secret' => env('STRIPE_SECRET'),
        'webhook_secret' => env('STRIPE_WEBHOOK_SECRET'),
    ],

    'payment' => [
        'default_gateway' => env('PAYMENT_DEFAULT_GATEWAY', 'gcash'),
        'supported_gateways' => ['gcash', 'maya', 'stripe', 'paypal'],
    ],

    /*
    |--------------------------------------------------------------------------
    | Push Notification Services
    |--------------------------------------------------------------------------
    */

    'vapid' => [
        'public_key' => env('VAPID_PUBLIC_KEY'),
        'private_key' => env('VAPID_PRIVATE_KEY'),
        'subject' => env('VAPID_SUBJECT', 'mailto:admin@arbitercoffeeshop.com'),
    ],

    'fcm' => [
        'project_id' => env('FCM_PROJECT_ID'),
        'service_account_json' => env('FCM_SERVICE_ACCOUNT_JSON'),
        'service_account_base64' => env('FCM_SERVICE_ACCOUNT_BASE64'),
        'service_account_path' => env('FCM_SERVICE_ACCOUNT_PATH'),
    ],

    /*
    |--------------------------------------------------------------------------
    | OAuth / Google Sign-In Services
    |--------------------------------------------------------------------------
    */

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        // Allowed OAuth redirect URIs for the authorization-code (full-page redirect) flow.
        'redirect_uris' => array_values(array_filter(array_map(
            'trim',
            explode(',', (string) env(
                'GOOGLE_REDIRECT_URIS',
                rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/auth/google/callback'
            ))
        ))),
    ],

    'facebook' => [
        'client_id' => env('FACEBOOK_CLIENT_ID'),
        'client_secret' => env('FACEBOOK_CLIENT_SECRET'),
        'graph_version' => env('FACEBOOK_GRAPH_VERSION', 'v21.0'),
        'redirect_uris' => array_values(array_filter(array_map(
            'trim',
            explode(',', (string) env(
                'FACEBOOK_REDIRECT_URIS',
                rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/auth/facebook/callback'
            ))
        ))),
    ],

];