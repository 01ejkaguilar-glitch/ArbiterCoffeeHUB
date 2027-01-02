<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('arbiter_pass_perks', function (Blueprint $table) {
            if (!Schema::hasColumn('arbiter_pass_perks', 'max_uses_per_day')) {
                $table->unsignedSmallInteger('max_uses_per_day')->nullable()->after('max_uses');
            }
            if (!Schema::hasColumn('arbiter_pass_perks', 'min_order_amount')) {
                $table->decimal('min_order_amount', 10, 2)->default(0)->after('estimated_value');
            }
            if (!Schema::hasColumn('arbiter_pass_perks', 'verification_mode')) {
                $table->string('verification_mode', 24)->default('none')->after('dine_in_takeout_only');
            }
            if (!Schema::hasColumn('arbiter_pass_perks', 'require_proof_note')) {
                $table->boolean('require_proof_note')->default(false)->after('verification_mode');
            }
        });

        Schema::table('arbiter_pass_perk_redemptions', function (Blueprint $table) {
            if (!Schema::hasColumn('arbiter_pass_perk_redemptions', 'verification_method')) {
                $table->string('verification_method', 24)->nullable()->after('order_id');
            }
            if (!Schema::hasColumn('arbiter_pass_perk_redemptions', 'status')) {
                $table->string('status', 24)->default('redeemed')->index()->after('verification_method');
            }
            if (!Schema::hasColumn('arbiter_pass_perk_redemptions', 'voided_at')) {
                $table->timestamp('voided_at')->nullable()->after('notes');
            }
            if (!Schema::hasColumn('arbiter_pass_perk_redemptions', 'voided_by')) {
                $table->foreignId('voided_by')->nullable()->after('voided_at')->constrained('users')->nullOnDelete();
            }
            if (!Schema::hasColumn('arbiter_pass_perk_redemptions', 'void_reason')) {
                $table->string('void_reason', 255)->nullable()->after('voided_by');
            }
        });

        Schema::table('arbiter_passes', function (Blueprint $table) {
            if (!Schema::hasColumn('arbiter_passes', 'counter_otp_hash')) {
                $table->string('counter_otp_hash', 255)->nullable()->after('notes');
            }
            if (!Schema::hasColumn('arbiter_passes', 'counter_otp_expires_at')) {
                $table->timestamp('counter_otp_expires_at')->nullable()->after('counter_otp_hash');
            }
        });

        // Apply smart Option A security defaults to the 10 pre-loaded flyer perks
        $defaults = [
            'morning-rush' => [
                'max_uses_per_day' => 1,
                'min_order_amount' => 0.00,
                'verification_mode' => 'none',
                'require_proof_note' => false,
            ],
            'weekdays-happy-hour' => [
                'max_uses_per_day' => 1,
                'min_order_amount' => 0.00,
                'verification_mode' => 'none',
                'require_proof_note' => false,
            ],
            'teishoku-free-upsize' => [
                'max_uses_per_day' => 1,
                'min_order_amount' => 0.00,
                'verification_mode' => 'none',
                'require_proof_note' => false,
            ],
            'molecules-starters-off' => [
                'max_uses_per_day' => 1,
                'min_order_amount' => 0.00,
                'verification_mode' => 'none',
                'require_proof_note' => false,
            ],
            'buy-10-build-over-ice' => [
                'max_uses_per_day' => 1,
                'min_order_amount' => 0.00,
                'verification_mode' => 'otp_or_id',
                'require_proof_note' => false,
            ],
            'min-800-free-matcha' => [
                'max_uses_per_day' => 1,
                'min_order_amount' => 800.00,
                'verification_mode' => 'otp_or_id',
                'require_proof_note' => false,
            ],
            'bring-a-friend-deal' => [
                'max_uses_per_day' => 1,
                'min_order_amount' => 0.00,
                'verification_mode' => 'otp_or_id',
                'require_proof_note' => false,
            ],
            'tripadvisor-review' => [
                'max_uses_per_day' => null,
                'min_order_amount' => 0.00,
                'verification_mode' => 'otp_or_id',
                'require_proof_note' => true,
            ],
            'follow-and-share' => [
                'max_uses_per_day' => null,
                'min_order_amount' => 0.00,
                'verification_mode' => 'otp_or_id',
                'require_proof_note' => true,
            ],
            'google-review' => [
                'max_uses_per_day' => null,
                'min_order_amount' => 0.00,
                'verification_mode' => 'otp_or_id',
                'require_proof_note' => true,
            ],
        ];

        foreach ($defaults as $code => $values) {
            DB::table('arbiter_pass_perks')->where('code', $code)->update($values);
        }
    }

    public function down(): void
    {
        Schema::table('arbiter_passes', function (Blueprint $table) {
            foreach (['counter_otp_expires_at', 'counter_otp_hash'] as $col) {
                if (Schema::hasColumn('arbiter_passes', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('arbiter_pass_perk_redemptions', function (Blueprint $table) {
            if (Schema::hasColumn('arbiter_pass_perk_redemptions', 'voided_by')) {
                $table->dropConstrainedForeignId('voided_by');
            }
            foreach (['void_reason', 'voided_at', 'status', 'verification_method'] as $col) {
                if (Schema::hasColumn('arbiter_pass_perk_redemptions', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('arbiter_pass_perks', function (Blueprint $table) {
            foreach (['require_proof_note', 'verification_mode', 'min_order_amount', 'max_uses_per_day'] as $col) {
                if (Schema::hasColumn('arbiter_pass_perks', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
