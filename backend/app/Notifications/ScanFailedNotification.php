<?php

namespace App\Notifications;

use App\Models\Scan;
use App\Notifications\Concerns\RespectsNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ScanFailedNotification extends Notification
{
    use Queueable, RespectsNotificationPreferences;

    public function __construct(public Scan $scan)
    {
        $this->scan->loadMissing('website');
    }

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return $this->channelsFor($notifiable, 'scan_completed');
    }

    public function toMail(object $notifiable): MailMessage
    {
        $domain = $this->scan->website?->domain ?? 'your website';

        return (new MailMessage)
            ->subject("Scan failed: {$domain}")
            ->greeting('A security scan could not be completed')
            ->line("Sentinel AI was unable to finish scanning {$domain}.")
            ->line('Reason: '.($this->scan->error ?: 'Unknown error.'))
            ->line('You can retry the scan from your dashboard. If the problem persists, contact support.')
            ->action('Open scan', $this->frontendUrl('/scans/'.$this->scan->id));
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $domain = $this->scan->website?->domain ?? 'your website';

        return [
            'type' => 'scan_failed',
            'title' => "Scan failed for {$domain}",
            'message' => $this->scan->error ?: 'The scan could not be completed.',
            'scan_id' => $this->scan->id,
            'website_id' => $this->scan->website_id,
            'website' => $domain,
            'url' => $this->frontendUrl('/scans/'.$this->scan->id),
            'icon' => 'alert-triangle',
        ];
    }
}
