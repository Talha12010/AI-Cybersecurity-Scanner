<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\TwoFactorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class TwoFactorController extends Controller
{
    public function enable(Request $request, TwoFactorService $twoFactor): JsonResponse
    {
        $user = $request->user();

        if ($user->hasEnabledTwoFactor()) {
            return $this->error('Two-factor authentication is already enabled.', 422, 'two_factor_already_enabled');
        }

        $secret = $twoFactor->generateSecret();
        $recoveryCodes = $twoFactor->generateRecoveryCodes();

        $user->forceFill([
            'two_factor_secret' => $secret,
            'two_factor_recovery_codes' => $twoFactor->hashRecoveryCodes($recoveryCodes),
            'two_factor_confirmed_at' => null,
        ])->save();

        AuditLogger::record('auth.two_factor_enabled', $user, 'Two-factor setup initiated', [], $user);

        return $this->success([
            'secret' => $secret,
            'provisioning_uri' => $twoFactor->provisioningUri($user, $secret),
            'recovery_codes' => $recoveryCodes,
        ], 'Scan the QR code with your authenticator app, then confirm with a code.');
    }

    public function confirm(Request $request, TwoFactorService $twoFactor): JsonResponse
    {
        $validated = $request->validate(['code' => ['required', 'string', 'max:10']]);
        $user = $request->user();

        if ($user->hasEnabledTwoFactor()) {
            return $this->error('Two-factor authentication is already enabled.', 422, 'two_factor_already_enabled');
        }

        if (! $user->two_factor_secret) {
            return $this->error('Start two-factor setup before confirming.', 422, 'two_factor_not_started');
        }

        if (! $twoFactor->verify($user->two_factor_secret, $validated['code'])) {
            return $this->error('The authentication code is invalid.', 422, 'invalid_two_factor_code');
        }

        $user->forceFill(['two_factor_confirmed_at' => now()])->save();

        AuditLogger::record('auth.two_factor_confirmed', $user, 'Two-factor authentication enabled', [], $user);

        return $this->success(null, 'Two-factor authentication enabled.');
    }

    public function disable(Request $request, TwoFactorService $twoFactor): JsonResponse
    {
        $request->validate(['password' => ['required', 'string']]);
        $user = $request->user();

        if (! Hash::check($request->string('password')->toString(), $user->password)) {
            return $this->error('The password is incorrect.', 422, 'invalid_password');
        }

        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        AuditLogger::record('auth.two_factor_disabled', $user, 'Two-factor authentication disabled', [], $user);

        return $this->success(null, 'Two-factor authentication disabled.');
    }

    public function recoveryCodes(Request $request, TwoFactorService $twoFactor): JsonResponse
    {
        $request->validate(['password' => ['required', 'string']]);
        $user = $request->user();

        if (! Hash::check($request->string('password')->toString(), $user->password)) {
            return $this->error('The password is incorrect.', 422, 'invalid_password');
        }

        if (! $user->hasEnabledTwoFactor()) {
            return $this->error('Enable two-factor authentication first.', 422, 'two_factor_not_enabled');
        }

        $codes = $twoFactor->generateRecoveryCodes();
        $user->forceFill([
            'two_factor_recovery_codes' => $twoFactor->hashRecoveryCodes($codes),
        ])->save();

        AuditLogger::record('auth.two_factor_recovery_codes', $user, 'Recovery codes regenerated', [], $user);

        return $this->success(['recovery_codes' => $codes], 'New recovery codes generated. Store them securely.');
    }
}
