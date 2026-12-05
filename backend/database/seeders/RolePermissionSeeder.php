<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            ['name' => 'Manage users', 'slug' => 'users.manage'],
            ['name' => 'View all websites', 'slug' => 'websites.view_all'],
            ['name' => 'Manage all websites', 'slug' => 'websites.manage_all'],
            ['name' => 'View all scans', 'slug' => 'scans.view_all'],
            ['name' => 'Manage subscription plans', 'slug' => 'plans.manage'],
            ['name' => 'Manage security modules', 'slug' => 'modules.manage'],
            ['name' => 'Manage platform settings', 'slug' => 'settings.manage'],
            ['name' => 'View system logs', 'slug' => 'logs.view'],
            ['name' => 'View system health', 'slug' => 'system.health'],
            ['name' => 'Manage own websites', 'slug' => 'websites.manage_own'],
            ['name' => 'Run security scans', 'slug' => 'scans.run'],
            ['name' => 'View vulnerabilities', 'slug' => 'vulnerabilities.view'],
            ['name' => 'Update vulnerabilities', 'slug' => 'vulnerabilities.update'],
            ['name' => 'Create manual findings', 'slug' => 'vulnerabilities.create_manual'],
            ['name' => 'Generate reports', 'slug' => 'reports.generate'],
            ['name' => 'Use AI analysis', 'slug' => 'ai.use'],
            ['name' => 'Manage scheduled scans', 'slug' => 'scheduled_scans.manage'],
            ['name' => 'Manage team', 'slug' => 'team.manage'],
        ];

        foreach ($permissions as $permission) {
            Permission::updateOrCreate(['slug' => $permission['slug']], $permission);
        }

        $roles = [
            [
                'name' => 'Super Administrator',
                'slug' => 'super_admin',
                'description' => 'Full platform administration.',
                'permissions' => array_column($permissions, 'slug'),
            ],
            [
                'name' => 'Customer',
                'slug' => 'customer',
                'description' => 'Owns websites and runs authorized security scans.',
                'permissions' => [
                    'websites.manage_own',
                    'scans.run',
                    'vulnerabilities.view',
                    'reports.generate',
                    'ai.use',
                    'scheduled_scans.manage',
                    'team.manage',
                ],
            ],
            [
                'name' => 'Security Analyst',
                'slug' => 'security_analyst',
                'description' => 'Reviews assigned websites and manages findings.',
                'permissions' => [
                    'websites.view_all',
                    'vulnerabilities.view',
                    'vulnerabilities.update',
                    'vulnerabilities.create_manual',
                    'reports.generate',
                    'ai.use',
                ],
            ],
        ];

        foreach ($roles as $roleData) {
            $role = Role::updateOrCreate(['slug' => $roleData['slug']], [
                'name' => $roleData['name'],
                'description' => $roleData['description'],
            ]);
            $permissionIds = Permission::whereIn('slug', $roleData['permissions'])->pluck('id');
            $role->permissions()->sync($permissionIds);
        }
    }
}
