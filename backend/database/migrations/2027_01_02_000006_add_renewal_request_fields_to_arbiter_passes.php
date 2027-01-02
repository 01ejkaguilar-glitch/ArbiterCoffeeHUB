<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('arbiter_passes', function (Blueprint $table) {
            if (!Schema::hasColumn('arbiter_passes', 'renewal_requested_at')) {
                $table->timestamp('renewal_requested_at')->nullable()->after('application_fee_amount');
            }
            if (!Schema::hasColumn('arbiter_passes', 'renewal_payment_method')) {
                $table->string('renewal_payment_method', 24)->nullable()->after('renewal_requested_at');
            }
            if (!Schema::hasColumn('arbiter_passes', 'renewal_payment_reference')) {
                $table->string('renewal_payment_reference', 120)->nullable()->after('renewal_payment_method');
            }
            if (!Schema::hasColumn('arbiter_passes', 'renewal_fee_amount')) {
                $table->decimal('renewal_fee_amount', 10, 2)->nullable()->after('renewal_payment_reference');
            }
        });
    }

    public function down(): void
    {
        Schema::table('arbiter_passes', function (Blueprint $table) {
            foreach ([
                'renewal_fee_amount',
                'renewal_payment_reference',
                'renewal_payment_method',
                'renewal_requested_at',
            ] as $col) {
                if (Schema::hasColumn('arbiter_passes', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
