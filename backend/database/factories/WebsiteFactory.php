<?php

namespace Database\Factories;

use App\Models\User;
use App\Models\Website;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Website>
 */
class WebsiteFactory extends Factory
{
    public function definition(): array
    {
        $domain = fake()->unique()->domainName();

        return [
            'user_id' => User::factory(),
            'name' => fake()->company(),
            'domain' => $domain,
            'url' => 'https://'.$domain.'/',
            'description' => fake()->sentence(),
            'verification_token' => Str::random(40),
            'verified_at' => now(),
            'status' => 'active',
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn () => [
            'verified_at' => null,
            'status' => 'pending_verification',
        ]);
    }
}
