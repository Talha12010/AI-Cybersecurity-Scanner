<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\UpdateUserRequest;
use App\Http\Resources\UserResource;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AdminUserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(100, max(1, $request->integer('per_page', 20)));

        $query = User::query()->with('roles');

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($query) use ($search) {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($role = $request->string('role')->toString()) {
            $query->whereHas('roles', fn ($query) => $query->where('slug', $role));
        }

        if ($status = $request->string('status')->toString()) {
            $query->where('status', $status);
        }

        $users = $query->latest('created_at')->paginate($perPage);

        return $this->paginated($users, UserResource::class);
    }

    public function show(User $user): JsonResponse
    {
        return $this->success(new UserResource($user->load('roles')));
    }

    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $data = $request->validated();
        $currentUser = $request->user();

        if (isset($data['role'])) {
            $role = Role::where('slug', $data['role'])->firstOrFail();

            if ($user->id === $currentUser->id && $role->slug !== 'super_admin') {
                return $this->error('You cannot remove your own administrator role.', 422, 'cannot_demote_self');
            }

            if ($user->hasRole('super_admin') && $role->slug !== 'super_admin' && $this->superAdminCount() <= 1) {
                return $this->error('At least one active super administrator is required.', 422, 'last_super_admin');
            }

            $user->roles()->sync([$role->id]);
        }

        if (isset($data['status']) && $user->id === $currentUser->id && $data['status'] !== 'active') {
            return $this->error('You cannot suspend your own account.', 422, 'cannot_suspend_self');
        }

        if (isset($data['password']) && filled($data['password'])) {
            $data['password'] = Hash::make($data['password']);
        } else {
            unset($data['password']);
        }

        unset($data['role']);
        $user->update($data);

        if (($data['status'] ?? null) === 'suspended') {
            $user->tokens()->delete();
        }

        AuditLogger::record('admin.user_updated', $user, 'User updated by administrator', [
            'changed' => array_keys($request->validated()),
        ], $currentUser);

        return $this->success(new UserResource($user->fresh()->load('roles')), 'User updated.');
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $currentUser = $request->user();

        if ($user->id === $currentUser->id) {
            return $this->error('You cannot delete your own account from the admin panel.', 422, 'cannot_delete_self');
        }

        if ($user->hasRole('super_admin') && $this->superAdminCount() <= 1) {
            return $this->error('At least one active super administrator is required.', 422, 'last_super_admin');
        }

        $user->tokens()->delete();
        $user->delete();

        AuditLogger::record('admin.user_deleted', $user, 'User deleted by administrator', [], $currentUser);

        return $this->success(null, 'User deleted.');
    }

    private function superAdminCount(): int
    {
        return User::query()
            ->where('status', 'active')
            ->whereHas('roles', fn ($query) => $query->where('slug', 'super_admin'))
            ->count();
    }
}
