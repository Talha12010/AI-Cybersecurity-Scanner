<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Profile\UpdatePasswordRequest;
use App\Http\Requests\Api\V1\Profile\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProfileController extends Controller
{
    public function update(UpdateProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        if (isset($data['notification_preferences'])) {
            $data['notification_preferences'] = array_merge(
                $user->notification_preferences ?? [],
                $data['notification_preferences'],
            );
        }

        $user->fill($data)->save();

        AuditLogger::record('profile.updated', $user, 'Profile updated', [], $user);

        return $this->success(new UserResource($user->fresh()->load('roles')), 'Profile updated.');
    }

    public function updatePassword(UpdatePasswordRequest $request): JsonResponse
    {
        $user = $request->user();
        $user->forceFill(['password' => $request->string('password')->toString()])->save();

        $currentTokenId = $user->currentAccessToken()?->id;
        $user->tokens()->when($currentTokenId, fn ($query) => $query->where('id', '!=', $currentTokenId))->delete();

        AuditLogger::record('profile.password_changed', $user, 'Password changed', [], $user);

        return $this->success(null, 'Password updated. Other sessions have been signed out.');
    }

    public function destroy(Request $request): JsonResponse
    {
        $request->validate(['password' => ['required', 'string', 'current_password']]);
        $user = $request->user();

        $user->tokens()->delete();
        $user->delete();

        AuditLogger::record('profile.deleted', $user, 'Account deleted', [], $user);

        return $this->success(null, 'Your account has been deleted.');
    }
}
