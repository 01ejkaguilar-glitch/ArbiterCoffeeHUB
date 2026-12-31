<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'arbiter_pass_id')) {
                $table->foreignId('arbiter_pass_id')
                    ->nullable()
                    ->after('user_id')
                    ->constrained('arbiter_passes')
                    ->nullOnDelete();
            }

            if (!Schema::hasColumn('orders', 'arbiter_pass_number')) {
                $table->string('arbiter_pass_number', 32)
                    ->nullable()
                    ->after('arbiter_pass_id')
                    ->index();
            }
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (Schema::hasColumn('orders', 'arbiter_pass_number')) {
                $table->dropIndex(['arbiter_pass_number']);
                $table->dropColumn('arbiter_pass_number');
            }

            if (Schema::hasColumn('orders', 'arbiter_pass_id')) {
                $table->dropConstrainedForeignId('arbiter_pass_id');
            }
        });
    }
};
