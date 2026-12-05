<?php

use App\Jobs\CheckSslExpiryJob;
use App\Jobs\RunScheduledScansJob;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::job(new RunScheduledScansJob)
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->onOneServer();

Schedule::job(new CheckSslExpiryJob)
    ->dailyAt('06:00')
    ->withoutOverlapping()
    ->onOneServer();

Schedule::command('scans:sync')
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->onOneServer();
