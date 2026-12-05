<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('websites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('domain')->index();
            $table->string('url');
            $table->text('description')->nullable();
            $table->string('verification_token', 64)->unique();
            $table->string('verification_method', 20)->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->timestamp('authorization_confirmed_at')->nullable();
            $table->foreignId('authorized_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('authorized_at')->nullable();
            $table->timestamp('last_scan_at')->nullable();
            $table->decimal('current_score', 5, 2)->nullable();
            $table->string('grade', 2)->nullable();
            $table->string('status', 20)->default('pending_verification');
            $table->json('meta')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['user_id', 'status']);
        });

        Schema::create('website_verifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('website_id')->constrained()->cascadeOnDelete();
            $table->string('method', 20);
            $table->string('status', 20)->default('pending');
            $table->string('token', 128);
            $table->json('details')->nullable();
            $table->timestamp('checked_at')->nullable();
            $table->timestamps();
            $table->index(['website_id', 'method']);
        });

        Schema::create('website_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('website_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('role', 20)->default('analyst');
            $table->timestamps();
            $table->unique(['website_id', 'user_id']);
        });

        Schema::create('team_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role', 20)->default('analyst');
            $table->string('status', 20)->default('active');
            $table->string('invited_email')->nullable();
            $table->timestamp('invited_at')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamps();
            $table->unique(['owner_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('team_members');
        Schema::dropIfExists('website_user');
        Schema::dropIfExists('website_verifications');
        Schema::dropIfExists('websites');
    }
};
