<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('arbiter_pass_perks')) {
            Schema::create('arbiter_pass_perks', function (Blueprint $table) {
                $table->id();
                $table->string('code', 48)->unique();
                $table->string('title', 120);
                $table->string('reward_text', 160);
                $table->text('description')->nullable();
                $table->string('perk_kind', 24)->default('order_perk')->index();
                $table->string('campaign_month', 7)->nullable()->index();
                $table->string('campaign_label', 60)->nullable();
                $table->unsignedSmallInteger('max_uses')->nullable();
                $table->unsignedSmallInteger('target_count')->default(1);
                $table->decimal('estimated_value', 10, 2)->default(0);
                $table->string('start_time', 5)->nullable();
                $table->string('end_time', 5)->nullable();
                $table->boolean('weekdays_only')->default(false);
                $table->boolean('dine_in_takeout_only')->default(true);
                $table->boolean('is_active')->default(true)->index();
                $table->unsignedSmallInteger('sort_order')->default(0);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('arbiter_pass_perk_progress')) {
            Schema::create('arbiter_pass_perk_progress', function (Blueprint $table) {
                $table->id();
                $table->foreignId('arbiter_pass_id')->constrained('arbiter_passes')->cascadeOnDelete();
                $table->foreignId('perk_id')->constrained('arbiter_pass_perks')->cascadeOnDelete();
                $table->unsignedSmallInteger('current_count')->default(0);
                $table->unsignedSmallInteger('completed_cycles')->default(0);
                $table->foreignId('last_incremented_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('last_incremented_at')->nullable();
                $table->timestamps();
                $table->unique(['arbiter_pass_id', 'perk_id']);
            });
        }

        Schema::table('arbiter_pass_perk_redemptions', function (Blueprint $table) {
            if (!Schema::hasColumn('arbiter_pass_perk_redemptions', 'perk_id')) {
                $table->foreignId('perk_id')
                    ->nullable()
                    ->after('user_id')
                    ->constrained('arbiter_pass_perks')
                    ->nullOnDelete();
            }
        });

        // Pre-load the 10 Arbiter Pass flyer perks as active (editable anytime in Admin)
        $now = now();
        $seedPerks = [
            [
                'code' => 'buy-10-build-over-ice',
                'title' => 'BUY 10 Build Over Ice',
                'reward_text' => 'Get FREE 2 orders of Air Fries',
                'description' => 'Collect 10 Build Over Ice drink purchases to unlock 2 complimentary orders of Air Fries.',
                'perk_kind' => 'challenge',
                'max_uses' => null,
                'target_count' => 10,
                'estimated_value' => 200.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 1,
            ],
            [
                'code' => 'morning-rush',
                'title' => 'Morning Rush (9AM - 11AM)',
                'reward_text' => '₱10 OFF on all Specialty Beverages',
                'description' => 'Enjoy ₱10 off every Specialty Beverage ordered between 9:00 AM and 11:00 AM.',
                'perk_kind' => 'time_window',
                'max_uses' => null,
                'target_count' => 1,
                'estimated_value' => 10.00,
                'start_time' => '09:00',
                'end_time' => '11:00',
                'weekdays_only' => false,
                'sort_order' => 2,
            ],
            [
                'code' => 'tripadvisor-review',
                'title' => 'Write a TripAdvisor Review',
                'reward_text' => '16oz Drink for only ₱130',
                'description' => 'Show your published TripAdvisor review at the counter to claim a 16oz drink for ₱130.',
                'perk_kind' => 'voucher',
                'max_uses' => 1,
                'target_count' => 1,
                'estimated_value' => 30.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 3,
            ],
            [
                'code' => 'teishoku-free-upsize',
                'title' => 'Order a TEISHOKU SET',
                'reward_text' => 'FREE Upsize on your drinks',
                'description' => 'Receive a complimentary drink upsize when ordering any Teishoku Set.',
                'perk_kind' => 'order_perk',
                'max_uses' => null,
                'target_count' => 1,
                'estimated_value' => 25.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 4,
            ],
            [
                'code' => 'molecules-starters-off',
                'title' => 'Get a MOLECULES Selection Beverage',
                'reward_text' => 'Enjoy ₱10 OFF on any Starters',
                'description' => 'Pair any Molecules Selection beverage with a starter for ₱10 off.',
                'perk_kind' => 'order_perk',
                'max_uses' => null,
                'target_count' => 1,
                'estimated_value' => 10.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 5,
            ],
            [
                'code' => 'weekdays-happy-hour',
                'title' => 'Weekdays Happy Hour (2PM - 4PM)',
                'reward_text' => '₱10 OFF on any drinks of your choice',
                'description' => 'Available Monday to Friday from 2:00 PM to 4:00 PM on any drink.',
                'perk_kind' => 'time_window',
                'max_uses' => null,
                'target_count' => 1,
                'estimated_value' => 10.00,
                'start_time' => '14:00',
                'end_time' => '16:00',
                'weekdays_only' => true,
                'sort_order' => 6,
            ],
            [
                'code' => 'follow-and-share',
                'title' => 'FOLLOW & SHARE our Page',
                'reward_text' => 'Get ₱20 OFF on any drinks',
                'description' => 'Follow and share the official Arbiter Coffee Shop page and show staff to claim once.',
                'perk_kind' => 'voucher',
                'max_uses' => 1,
                'target_count' => 1,
                'estimated_value' => 20.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 7,
            ],
            [
                'code' => 'min-800-free-matcha',
                'title' => 'Minimum ₱800 Purchase',
                'reward_text' => 'FREE 1 Matcha Latte',
                'description' => 'Spend at least ₱800 in a single dine-in or take-out transaction to receive 1 free Matcha Latte.',
                'perk_kind' => 'order_perk',
                'max_uses' => null,
                'target_count' => 1,
                'estimated_value' => 150.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 8,
            ],
            [
                'code' => 'google-review',
                'title' => 'Write a Google Review',
                'reward_text' => '₱10 OFF on any RICE BOWLS & NOODLES',
                'description' => 'Show your published Google review at the counter for ₱10 off any Rice Bowl or Noodle order.',
                'perk_kind' => 'voucher',
                'max_uses' => 1,
                'target_count' => 1,
                'estimated_value' => 10.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 9,
            ],
            [
                'code' => 'bring-a-friend-deal',
                'title' => 'Bring a FRIEND DEAL',
                'reward_text' => 'Order a GROUP MEAL for 4 pax (Food & Drinks) → FREE Scoop of Okinawan Sundae',
                'description' => 'Enjoy a complimentary scoop of Okinawan Sundae when ordering a group meal for 4 guests.',
                'perk_kind' => 'order_perk',
                'max_uses' => null,
                'target_count' => 1,
                'estimated_value' => 80.00,
                'start_time' => null,
                'end_time' => null,
                'weekdays_only' => false,
                'sort_order' => 10,
            ],
        ];

        foreach ($seedPerks as $row) {
            if (!DB::table('arbiter_pass_perks')->where('code', $row['code'])->exists()) {
                DB::table('arbiter_pass_perks')->insert([
                    ...$row,
                    'campaign_month' => null,
                    'campaign_label' => 'Monthly Perks',
                    'dine_in_takeout_only' => true,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('arbiter_pass_perk_redemptions', function (Blueprint $table) {
            if (Schema::hasColumn('arbiter_pass_perk_redemptions', 'perk_id')) {
                $table->dropConstrainedForeignId('perk_id');
            }
        });

        Schema::dropIfExists('arbiter_pass_perk_progress');
        Schema::dropIfExists('arbiter_pass_perks');
    }
};
