<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Auth\ForgotPasswordRequest;
use App\Http\Requests\Api\V1\Auth\LoginRequest;
use App\Http\Requests\Api\V1\Auth\RegisterRequest;
use App\Http\Requests\Api\V1\Auth\ResetPasswordRequest;
use App\Http\Requests\Api\V1\Auth\TwoFactorChallengeRequest;
use App\Http\Resources\UserResource;
use App\Models\Role;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\TwoFactorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\RedirectResponse;

class AuthController extends Controller
{
    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = DB::transaction(function () use ($data): User {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'job_title' => $data['job_title'] ?? null,
                'timezone' => $data['timezone'] ?? 'UTC',
                'status' => 'active',
                'notification_preferences' => [
                    'email_notifications' => true,
                    'scan_completed' => true,
                    'critical_vulnerabilities' => true,
                    'ssl_expiry' => true,
                    'vulnerability_fixed' => true,
                ],
            ]);

            $role = Role::firstOrCreate(
                ['slug' => 'customer'],
                ['name' => 'Customer', 'description' => 'Customer account', 'is_system' => true],
            );
            $user->roles()->syncWithoutDetaching([$role->id]);

            $freePlan = SubscriptionPlan::where('slug', 'free')->first();
            if ($freePlan) {
                $user->subscriptions()->create([
                    'plan_id' => $freePlan->id,
                    'status' => 'active',
                    'starts_at' => now(),
                    'ends_at' => null,
                    'payment_provider' => 'free',
                ]);
            }

            return $user;
        });

        $user->sendEmailVerificationNotification();

        $token = $user->createToken($data['device_name'] ?? 'web')->plainTextToken;

        AuditLogger::record('auth.registered', $user, 'Account created', [], $user);

        return $this->success([
            'user' => new UserResource($user->load('roles')),
            'token' => $token,
            'token_type' => 'Bearer',
        ], 'Account created. Check your email to verify your address.', 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::where('email', $request->string('email'))->first();

        if (! $user || ! Hash::check($request->string('password')->toString(), $user->password)) {
            return $this->error('These credentials do not match our records.', 422, 'invalid_credentials');
        }

        if ($user->status !== 'active') {
            return $this->error('This account has been suspended. Please contact support.', 403, 'account_suspended');
        }

        if ($user->hasEnabledTwoFactor() && $user->two_factor_secret) {
            $challenge = Str::random(64);
            Cache::put(
                '2fa:challenge:'.hash('sha256', $challenge),
                $user->id,
                now()->addMinutes(10),
            );

            return $this->success([
                'two_factor_required' => true,
                'challenge_token' => $challenge,
            ], 'Two-factor authentication is required.');
        }

        return $this->issueToken($user, $request->string('device_name')->toString() ?: 'web');
    }

    public function twoFactorChallenge(TwoFactorChallengeRequest $request, TwoFactorService $twoFactor): JsonResponse
    {
        $key = '2fa:challenge:'.hash('sha256', $request->string('challenge_token')->toString());
        $userId = Cache::get($key);

        if (! $userId) {
            return $this->error('The authentication challenge has expired. Please sign in again.', 422, 'challenge_expired');
        }

        $user = User::find($userId);
        if (! $user || ! $user->hasEnabledTwoFactor() || ! $user->two_factor_secret) {
            Cache::forget($key);

            return $this->error('Two-factor authentication is not available for this account.', 422, 'two_factor_unavailable');
        }

        $code = $request->string('code')->toString();
        $valid = $twoFactor->verify($user->two_factor_secret, $code)
            || $twoFactor->verifyRecoveryCode($user, $code);

        if (! $valid) {
            return $this->error('The provided authentication code is invalid.', 422, 'invalid_two_factor_code');
        }

        Cache::forget($key);

        return $this->issueToken($user, $request->string('device_name')->toString() ?: 'web');
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $user?->currentAccessToken()?->delete();

        if ($user) {
            AuditLogger::record('auth.logout', $user, 'User signed out', [], $user);
        }

        return $this->success(null, 'Signed out.');
    }

    public function me(Request $request): JsonResponse
    {
        return $this->success(new UserResource($request->user()->load('roles')));
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        Password::sendResetLink($request->only('email'));

        return $this->success(null, 'If an account exists for that address, a password reset link has been sent.');
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password): void {
                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                ])->save();

                $user->tokens()->delete();

                AuditLogger::record('auth.password_reset', $user, 'Password reset', [], $user);
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            return $this->error(__($status), 422, 'password_reset_failed');
        }

        return $this->success(null, 'Your password has been reset. You can now sign in.');
    }

    public function verifyEmail(Request $request, int $id, string $hash): JsonResponse|RedirectResponse
    {
        $user = User::findOrFail($id);

        if (! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            if ($request->expectsJson()) {
                return $this->error('The verification link is invalid.', 403, 'invalid_verification_link');
            }

            return redirect()->away(rtrim((string) config('app.frontend_url'), '/').'/login?verified=0');
        }

        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
            AuditLogger::record('auth.email_verified', $user, 'Email address verified', [], $user);
        }

        if ($request->expectsJson()) {
            return $this->success(null, 'Email address verified.');
        }

        return redirect()->away(rtrim((string) config('app.frontend_url'), '/').'/login?verified=1');
    }

    public function resendVerification(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return $this->error('Your email address is already verified.', 422, 'already_verified');
        }

        $user->sendEmailVerificationNotification();

        return $this->success(null, 'A new verification link has been sent.');
    }

    private function issueToken(User $user, string $deviceName): JsonResponse
    {
        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken($deviceName)->plainTextToken;

        AuditLogger::record('auth.login', $user, 'User signed in', ['device' => $deviceName], $user);

        return $this->success([
            'user' => new UserResource($user->load('roles')),
            'token' => $token,
            'token_type' => 'Bearer',
        ], 'Signed in.');
    }
}
