<?php

namespace App\Notifications;

use App\Models\Scan;
use App\Notifications\Concerns\RespectsNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ScanCompletedNotification extends Notification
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
        $counts = $this->scan->severity_counts ?? [];

        return (new MailMessage)
            ->subject("Scan completed: {$domain} scored {$this->scan->overall_score}/100")
            ->greeting('Your security scan is ready')
            ->line("Sentinel AI finished scanning {$domain}.")
            ->line("Overall security score: {$this->scan->overall_score}/100 (grade {$this->scan->grade}).")
            ->line(sprintf(
                'Findings: %d critical, %d high, %d medium, %d low.',
                $counts['critical'] ?? 0,
                $counts['high'] ?? 0,
                $counts['medium'] ?? 0,
                $counts['low'] ?? 0,
            ))
            ->action('View scan results', $this->frontendUrl('/scans/'.$this->scan->id))
            ->line('You can generate a PDF report from the scan page.');
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $domain = $this->scan->website?->domain ?? 'your website';

        return [
            'type' => 'scan_completed',
            'title' => "Scan completed for {$domain}",
            'message' => "Security score {$this->scan->overall_score}/100 (grade {$this->scan->grade}).",
            'scan_id' => $this->scan->id,
            'website_id' => $this->scan->website_id,
            'website' => $domain,
            'score' => $this->scan->overall_score,
            'grade' => $this->scan->grade,
            'severity_counts' => $this->scan->severity_counts,
            'url' => $this->frontendUrl('/scans/'.$this->scan->id),
            'icon' => 'shield-check',
        ];
    }
}
