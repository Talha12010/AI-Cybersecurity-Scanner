<?php

namespace Database\Factories;

use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            'status' => 'active',
            'timezone' => 'UTC',
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }

    public function admin(): static
    {
        return $this->afterCreating(function (User $user) {
            $user->roles()->syncWithoutDetaching(
                Role::where('slug', 'super_admin')->pluck('id')
            );
        });
    }

    public function customer(): static
    {
        return $this->afterCreating(function (User $user) {
            $user->roles()->syncWithoutDetaching(
                Role::where('slug', 'customer')->pluck('id')
            );
            $plan = SubscriptionPlan::where('slug', 'free')->first();
            if ($plan) {
                $user->subscriptions()->create([
                    'plan_id' => $plan->id,
                    'status' => 'active',
                    'starts_at' => now(),
                ]);
            }
        });
    }

    public function analyst(): static
    {
        return $this->afterCreating(function (User $user) {
            $user->roles()->syncWithoutDetaching(
                Role::where('slug', 'security_analyst')->pluck('id')
            );
        });
    }
}
