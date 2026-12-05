<?php

namespace Database\Seeders;

use App\Models\SubscriptionPlan;
use Illuminate\Database\Seeder;

class SubscriptionPlanSeeder extends Seeder
{
    public function run(): void
    {
        $plans = [
            [
                'name' => 'Free',
                'slug' => 'free',
                'description' => 'Essential security checks for a single website.',
                'price_monthly' => 0,
                'price_yearly' => 0,
                'limits' => [
                    'max_websites' => 1,
                    'max_scans_per_month' => 5,
                    'max_scheduled_scans' => 0,
                    'max_team_members' => 0,
                    'max_concurrent_scans' => 1,
                    'modules' => ['ssl', 'headers', 'dns'],
                ],
                'features' => [
                    'ai_remediation' => false,
                    'pdf_reports' => false,
                    'scheduled_scans' => false,
                    'advanced_analytics' => false,
                    'client_reports' => false,
                    'priority_support' => false,
                    'api_access' => false,
                    'custom_integrations' => false,
                ],
                'sort_order' => 1,
            ],
            [
                'name' => 'Professional',
                'slug' => 'professional',
                'description' => 'Complete scanning modules, AI remediation and PDF reports.',
                'price_monthly' => 49,
                'price_yearly' => 490,
                'limits' => [
                    'max_websites' => 5,
                    'max_scans_per_month' => 50,
                    'max_scheduled_scans' => 10,
                    'max_team_members' => 1,
                    'max_concurrent_scans' => 2,
                    'modules' => ['ssl', 'headers', 'configuration', 'dependencies', 'vulnerabilities', 'dns'],
                ],
                'features' => [
                    'ai_remediation' => true,
                    'pdf_reports' => true,
                    'scheduled_scans' => true,
                    'advanced_analytics' => false,
                    'client_reports' => false,
                    'priority_support' => false,
                    'api_access' => false,
                    'custom_integrations' => false,
                ],
                'sort_order' => 2,
            ],
            [
                'name' => 'Business',
                'slug' => 'business',
                'description' => 'Advanced analytics, team members and client-ready reports.',
                'price_monthly' => 149,
                'price_yearly' => 1490,
                'limits' => [
                    'max_websites' => 25,
                    'max_scans_per_month' => 200,
                    'max_scheduled_scans' => 50,
                    'max_team_members' => 5,
                    'max_concurrent_scans' => 3,
                    'modules' => ['ssl', 'headers', 'configuration', 'dependencies', 'vulnerabilities', 'dns'],
                ],
                'features' => [
                    'ai_remediation' => true,
                    'pdf_reports' => true,
                    'scheduled_scans' => true,
                    'advanced_analytics' => true,
                    'client_reports' => true,
                    'priority_support' => true,
                    'api_access' => false,
                    'custom_integrations' => false,
                ],
                'sort_order' => 3,
            ],
            [
                'name' => 'Enterprise',
                'slug' => 'enterprise',
                'description' => 'Custom limits, API access and dedicated support.',
                'price_monthly' => 499,
                'price_yearly' => 4990,
                'limits' => [
                    'max_websites' => -1,
                    'max_scans_per_month' => -1,
                    'max_scheduled_scans' => -1,
                    'max_team_members' => -1,
                    'max_concurrent_scans' => 10,
                    'modules' => ['ssl', 'headers', 'configuration', 'dependencies', 'vulnerabilities', 'dns'],
                ],
                'features' => [
                    'ai_remediation' => true,
                    'pdf_reports' => true,
                    'scheduled_scans' => true,
                    'advanced_analytics' => true,
                    'client_reports' => true,
                    'priority_support' => true,
                    'api_access' => true,
                    'custom_integrations' => true,
                ],
                'sort_order' => 4,
            ],
        ];

        foreach ($plans as $plan) {
            SubscriptionPlan::updateOrCreate(['slug' => $plan['slug']], $plan);
        }
    }
}
