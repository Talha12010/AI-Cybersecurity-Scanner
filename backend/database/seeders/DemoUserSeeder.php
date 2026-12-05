<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DemoUserSeeder extends Seeder
{
    public function run(): void
    {
        $password = env('SEED_DEMO_PASSWORD', 'Password123!');
        $accounts = [
            ['name' => 'Sentinel Administrator', 'email' => 'admin@sentinel.ai', 'role' => 'super_admin', 'plan' => 'enterprise'],
            ['name' => 'Alex Analyst', 'email' => 'analyst@sentinel.ai', 'role' => 'security_analyst', 'plan' => 'professional'],
            ['name' => 'Casey Customer', 'email' => 'customer@sentinel.ai', 'role' => 'customer', 'plan' => 'free'],
        ];

        foreach ($accounts as $account) {
            $user = User::updateOrCreate(
                ['email' => $account['email']],
                [
                    'name' => $account['name'],
                    'password' => Hash::make($password),
                    'email_verified_at' => now(),
                    'status' => 'active',
                    'timezone' => 'UTC',
                ]
            );

            $role = Role::where('slug', $account['role'])->first();
            if ($role) {
                $user->roles()->syncWithoutDetaching([$role->id]);
            }

            $plan = SubscriptionPlan::where('slug', $account['plan'])->first();
            if ($plan) {
                Subscription::updateOrCreate(
                    ['user_id' => $user->id, 'plan_id' => $plan->id],
                    [
                        'status' => 'active',
                        'starts_at' => now(),
                        'ends_at' => null,
                        'payment_provider' => 'seed',
                    ]
                );
            }
        }
    }
}
