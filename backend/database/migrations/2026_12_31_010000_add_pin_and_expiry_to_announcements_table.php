<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('announcements', function (Blueprint $table) {
            $table->boolean('is_pinned')->default(false)->after('is_published');
            $table->timestamp('expires_at')->nullable()->after('published_at');
            $table->index(['is_published', 'audience', 'is_pinned', 'expires_at'], 'announcements_feed_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('announcements', function (Blueprint $table) {
            $table->dropIndex('announcements_feed_idx');
            $table->dropColumn(['is_pinned', 'expires_at']);
        });
    }
};
