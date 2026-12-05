<?php

namespace App\Notifications;

use App\Models\User;
use App\Notifications\Concerns\RespectsNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class TeamMemberAddedNotification extends Notification
{
    use Queueable, RespectsNotificationPreferences;

    public function __construct(public User $owner, public string $role) {}

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return $this->channelsFor($notifiable, 'team_updates');
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject("You were added to {$this->owner->name}'s team on Sentinel AI")
            ->greeting('You have team access')
            ->line("{$this->owner->name} added you to their Sentinel AI team as a {$this->role}.")
            ->line('You can now view and collaborate on their websites and security findings.')
            ->action('Open dashboard', $this->frontendUrl('/dashboard'));
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'team_member_added',
            'title' => 'Added to a team',
            'message' => "{$this->owner->name} added you to their team as a {$this->role}.",
            'owner_id' => $this->owner->id,
            'owner' => $this->owner->name,
            'role' => $this->role,
            'url' => $this->frontendUrl('/dashboard'),
            'icon' => 'users',
        ];
    }
}
