<?php

namespace App\Notifications;

use App\Models\Website;
use App\Notifications\Concerns\RespectsNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class SslCertificateExpiringNotification extends Notification
{
    use Queueable, RespectsNotificationPreferences;

    public function __construct(
        public Website $website,
        public int $daysRemaining,
        public ?string $validTo = null,
    ) {}

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return $this->channelsFor($notifiable, 'ssl_expiry');
    }

    public function toMail(object $notifiable): MailMessage
    {
        $when = $this->daysRemaining === 0
            ? 'today'
            : "in {$this->daysRemaining} day(s)";

        return (new MailMessage)
            ->subject("SSL certificate for {$this->website->domain} expires {$when}")
            ->greeting('SSL certificate expiry warning')
            ->line("The TLS certificate for {$this->website->domain} expires {$when}.")
            ->when($this->validTo, fn (MailMessage $message) => $message->line("Valid until: {$this->validTo}"))
            ->line('Renew or replace the certificate before it expires to avoid browser warnings and downtime.')
            ->action('View website', $this->frontendUrl('/websites/'.$this->website->id));
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'ssl_expiring',
            'title' => 'SSL certificate expiring soon',
            'message' => "The certificate for {$this->website->domain} expires in {$this->daysRemaining} day(s).",
            'website_id' => $this->website->id,
            'website' => $this->website->domain,
            'days_remaining' => $this->daysRemaining,
            'valid_to' => $this->validTo,
            'severity' => $this->daysRemaining <= 7 ? 'high' : 'medium',
            'url' => $this->frontendUrl('/websites/'.$this->website->id),
            'icon' => 'clock',
        ];
    }
}
