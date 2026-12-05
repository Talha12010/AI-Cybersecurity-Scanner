<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Team\StoreTeamMemberRequest;
use App\Http\Requests\Api\V1\Team\UpdateTeamMemberRequest;
use App\Http\Resources\TeamMemberResource;
use App\Models\TeamMember;
use App\Models\User;
use App\Notifications\TeamMemberAddedNotification;
use App\Services\AuditLogger;
use App\Services\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TeamController extends Controller
{
    public function index(Request $request, SubscriptionService $subscriptions): JsonResponse
    {
        $user = $request->user();

        $members = TeamMember::query()
            ->where('owner_id', $user->id)
            ->with('user')
            ->latest('created_at')
            ->get();

        $memberships = TeamMember::query()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->with('owner')
            ->latest('created_at')
            ->get();

        return $this->success([
            'members' => TeamMemberResource::collection($members),
            'memberships' => TeamMemberResource::collection($memberships),
            'limit' => $subscriptions->canInviteTeamMember($user),
        ]);
    }

    public function store(StoreTeamMemberRequest $request, SubscriptionService $subscriptions): JsonResponse
    {
        $user = $request->user();

        $limit = $subscriptions->canInviteTeamMember($user);
        if (! $limit['allowed']) {
            return $this->error($limit['message'], 422, 'plan_limit_reached', $limit);
        }

        $invited = User::where('email', $request->string('email'))->firstOrFail();

        if ($invited->id === $user->id) {
            return $this->error('You cannot add yourself to your team.', 422, 'cannot_invite_self');
        }

        $exists = TeamMember::query()
            ->where('owner_id', $user->id)
            ->where('user_id', $invited->id)
            ->exists();

        if ($exists) {
            return $this->error('This user is already a member of your team.', 422, 'already_team_member');
        }

        $member = TeamMember::create([
            'owner_id' => $user->id,
            'user_id' => $invited->id,
            'role' => $request->string('role')->toString(),
            'status' => 'active',
            'invited_email' => $invited->email,
            'invited_at' => now(),
            'accepted_at' => now(),
        ]);

        $invited->notify(new TeamMemberAddedNotification($user, $member->role));

        AuditLogger::record('team.member_added', $member, 'Team member added', [
            'user_id' => $invited->id,
            'role' => $member->role,
        ], $user);

        return $this->success(
            new TeamMemberResource($member->load('user')),
            'Team member added.',
            201,
        );
    }

    public function update(
        UpdateTeamMemberRequest $request,
        TeamMember $teamMember,
    ): JsonResponse {
        $this->ensureOwnedBy($request, $teamMember);

        $teamMember->update(['role' => $request->string('role')->toString()]);

        AuditLogger::record('team.member_updated', $teamMember, 'Team member role updated', [
            'role' => $teamMember->role,
        ], $request->user());

        return $this->success(
            new TeamMemberResource($teamMember->fresh()->load('user')),
            'Team member updated.',
        );
    }

    public function destroy(Request $request, TeamMember $teamMember): JsonResponse
    {
        $this->ensureOwnedBy($request, $teamMember);

        $teamMember->delete();

        AuditLogger::record('team.member_removed', $teamMember, 'Team member removed', [], $request->user());

        return $this->success(null, 'Team member removed.');
    }

    private function ensureOwnedBy(Request $request, TeamMember $teamMember): void
    {
        if (! $request->user()->isSuperAdmin() && $teamMember->owner_id !== $request->user()->id) {
            abort(403, 'You do not have permission to manage this team member.');
        }
    }
}
