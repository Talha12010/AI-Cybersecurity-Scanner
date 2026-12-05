<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vulnerabilities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('website_id')->constrained()->cascadeOnDelete();
            $table->string('fingerprint', 64);
            $table->string('source', 20)->default('scan');
            $table->string('title');
            $table->string('category', 50);
            $table->string('module', 50)->nullable();
            $table->string('severity', 20);
            $table->string('status', 20)->default('open');
            $table->decimal('confidence', 3, 2)->default(1);
            $table->text('description');
            $table->text('impact')->nullable();
            $table->json('evidence')->nullable();
            $table->string('affected_url', 2048)->nullable();
            $table->text('remediation')->nullable();
            $table->json('references')->nullable();
            $table->string('cve_id', 30)->nullable();
            $table->decimal('cvss_score', 3, 1)->nullable();
            $table->string('package')->nullable();
            $table->string('detected_version', 50)->nullable();
            $table->string('fixed_version', 50)->nullable();
            $table->timestamp('first_detected_at')->nullable();
            $table->timestamp('last_detected_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->unique(['website_id', 'fingerprint']);
            $table->index(['website_id', 'severity', 'status']);
            $table->index(['cve_id']);
        });

        Schema::create('vulnerability_references', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vulnerability_id')->constrained()->cascadeOnDelete();
            $table->string('label')->nullable();
            $table->string('url', 2048);
            $table->timestamps();
        });

        Schema::create('scan_findings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('scan_module_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('vulnerability_id')->nullable()->constrained()->nullOnDelete();
            $table->string('fingerprint', 64);
            $table->string('title');
            $table->string('category', 50);
            $table->string('module', 50);
            $table->string('severity', 20);
            $table->decimal('confidence', 3, 2)->default(1);
            $table->text('description');
            $table->text('impact')->nullable();
            $table->json('evidence')->nullable();
            $table->string('affected_url', 2048)->nullable();
            $table->text('remediation')->nullable();
            $table->json('references')->nullable();
            $table->string('cve_id', 30)->nullable();
            $table->decimal('cvss_score', 3, 1)->nullable();
            $table->string('package')->nullable();
            $table->string('detected_version', 50)->nullable();
            $table->string('fixed_version', 50)->nullable();
            $table->timestamps();
            $table->index(['scan_id', 'severity']);
            $table->index(['vulnerability_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('scan_findings');
        Schema::dropIfExists('vulnerability_references');
        Schema::dropIfExists('vulnerabilities');
    }
};
