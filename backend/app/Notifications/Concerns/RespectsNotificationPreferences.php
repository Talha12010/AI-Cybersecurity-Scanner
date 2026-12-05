<?php

namespace App\Notifications\Concerns;

trait RespectsNotificationPreferences
{
    /**
     * @return array<int, string>
     */
    protected function channelsFor(object $notifiable, string $preference): array
    {
        $channels = ['database'];
        $preferences = is_array($notifiable->notification_preferences ?? null)
            ? $notifiable->notification_preferences
            : [];

        $emailEnabled = (bool) ($preferences['email_notifications'] ?? true);
        $preferenceEnabled = (bool) ($preferences[$preference] ?? true);

        if ($emailEnabled && $preferenceEnabled) {
            $channels[] = 'mail';
        }

        return $channels;
    }

    protected function frontendUrl(string $path = ''): string
    {
        return rtrim((string) config('app.frontend_url'), '/').'/'.ltrim($path, '/');
    }
}
