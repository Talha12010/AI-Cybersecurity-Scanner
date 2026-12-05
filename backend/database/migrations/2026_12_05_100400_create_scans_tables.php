<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('scans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('website_id')->constrained()->cascadeOnDelete();
            $table->string('status', 20)->default('queued');
            $table->unsignedTinyInteger('progress')->default(0);
            $table->string('current_module', 50)->nullable();
            $table->json('modules')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->unsignedInteger('duration_ms')->nullable();
            $table->decimal('overall_score', 5, 2)->nullable();
            $table->decimal('previous_score', 5, 2)->nullable();
            $table->string('grade', 2)->nullable();
            $table->json('category_scores')->nullable();
            $table->json('severity_counts')->nullable();
            $table->unsignedInteger('requests_made')->nullable();
            $table->text('error')->nullable();
            $table->string('triggered_by', 20)->default('manual');
            $table->timestamp('authorized_at')->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();
            $table->index(['website_id', 'status']);
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('scan_modules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scan_id')->constrained()->cascadeOnDelete();
            $table->string('module', 50);
            $table->string('name');
            $table->string('category', 50);
            $table->string('status', 20)->default('pending');
            $table->decimal('score', 5, 2)->nullable();
            $table->text('summary')->nullable();
            $table->text('error')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->unsignedInteger('duration_ms')->nullable();
            $table->timestamps();
            $table->unique(['scan_id', 'module']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('scan_modules');
        Schema::dropIfExists('scans');
    }
};
