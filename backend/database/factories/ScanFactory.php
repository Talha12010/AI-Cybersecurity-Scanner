<?php

namespace Database\Factories;

use App\Models\Scan;
use App\Models\User;
use App\Models\Website;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Scan>
 */
class ScanFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'website_id' => Website::factory(),
            'status' => 'completed',
            'progress' => 100,
            'started_at' => now()->subMinutes(2),
            'finished_at' => now(),
            'duration_ms' => 120000,
            'overall_score' => 82.5,
            'grade' => 'B',
            'severity_counts' => ['critical' => 0, 'high' => 1, 'medium' => 2, 'low' => 1, 'info' => 2],
            'category_scores' => [],
            'triggered_by' => 'manual',
        ];
    }
}
