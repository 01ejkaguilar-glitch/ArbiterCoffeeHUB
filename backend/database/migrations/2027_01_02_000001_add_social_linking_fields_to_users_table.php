<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('google_email')->nullable()->after('google_id');
            $table->string('facebook_id')->nullable()->unique()->after('google_email');
            $table->string('facebook_email')->nullable()->after('facebook_id');
            $table->string('facebook_name')->nullable()->after('facebook_email');
            $table->boolean('has_password')->default(true)->after('password');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['facebook_id']);
            $table->dropColumn([
                'google_email',
                'facebook_id',
                'facebook_email',
                'facebook_name',
                'has_password',
            ]);
        });
    }
};
