<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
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

    'scanner' => [
        'url' => rtrim(env('SCANNER_URL', 'http://127.0.0.1:8100'), '/'),
        'api_key' => env('SCANNER_API_KEY', ''),
        'callback_url' => env('SCANNER_CALLBACK_URL', env('APP_URL').'/api/v1/internal/scanner/callback'),
        'callback_token' => env('SCANNER_CALLBACK_TOKEN', ''),
        'timeout' => (int) env('SCANNER_TIMEOUT', 30),
    ],

    'ai' => [
        'provider' => env('AI_PROVIDER', 'none'),
        'api_key' => env('AI_API_KEY', ''),
        'base_url' => rtrim(env('AI_BASE_URL', 'https://api.openai.com/v1'), '/'),
        'model' => env('AI_MODEL', 'gpt-4o-mini'),
        'timeout' => (int) env('AI_TIMEOUT', 45),
        'max_tokens' => (int) env('AI_MAX_TOKENS', 1200),
    ],

];
