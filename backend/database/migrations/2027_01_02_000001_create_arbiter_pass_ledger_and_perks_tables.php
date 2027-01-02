<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('arbiter_passes', function (Blueprint $table) {
            if (!Schema::hasColumn('arbiter_passes', 'application_payment_method')) {
                $table->string('application_payment_method', 24)->nullable()->after('qualifying_spend');
            }
            if (!Schema::hasColumn('arbiter_passes', 'application_payment_reference')) {
                $table->string('application_payment_reference', 100)->nullable()->after('application_payment_method');
            }
            if (!Schema::hasColumn('arbiter_passes', 'application_fee_amount')) {
                $table->decimal('application_fee_amount', 10, 2)->nullable()->after('application_payment_reference');
            }
        });

        if (!Schema::hasTable('arbiter_pass_payments')) {
            Schema::create('arbiter_pass_payments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('arbiter_pass_id')->constrained('arbiter_passes')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('entry_type', 24)->default('initial')->index();
                $table->decimal('amount', 10, 2)->default(0);
                $table->string('payment_method', 24)->default('cash')->index();
                $table->string('reference_number', 100)->nullable();
                $table->string('status', 24)->default('paid')->index();
                $table->boolean('is_legacy')->default(false);
                $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('paid_at')->nullable()->index();
                $table->timestamp('period_start')->nullable();
                $table->timestamp('period_end')->nullable();
                $table->text('notes')->nullable();
                $table->timestamp('voided_at')->nullable();
                $table->foreignId('voided_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('void_reason', 255)->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('arbiter_pass_perk_redemptions')) {
            Schema::create('arbiter_pass_perk_redemptions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('arbiter_pass_id')->constrained('arbiter_passes')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('perk_type', 32)->index();
                $table->string('title', 120);
                $table->string('claim_code', 32)->nullable()->index();
                $table->decimal('estimated_value', 10, 2)->default(0);
                $table->foreignId('order_id')->nullable()->constrained('orders')->nullOnDelete();
                $table->foreignId('redeemed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('redeemed_at')->index();
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        // Backfill existing approved/active/expired passes as grandfathered Legacy / Waived (₱0)
        $now = now();
        $existingPasses = DB::table('arbiter_passes')
            ->where(function ($q) {
                $q->whereNotNull('approved_at')
                    ->orWhereIn('status', ['active', 'expired']);
            })
            ->get();

        foreach ($existingPasses as $pass) {
            $hasPayment = DB::table('arbiter_pass_payments')
                ->where('arbiter_pass_id', $pass->id)
                ->exists();

            if (!$hasPayment) {
                DB::table('arbiter_pass_payments')->insert([
                    'arbiter_pass_id' => $pass->id,
                    'user_id' => $pass->user_id,
                    'entry_type' => 'initial',
                    'amount' => 0.00,
                    'payment_method' => 'waived',
                    'reference_number' => null,
                    'status' => 'paid',
                    'is_legacy' => true,
                    'received_by' => $pass->approved_by,
                    'paid_at' => $pass->approved_at ?? $pass->created_at ?? $now,
                    'period_start' => $pass->approved_at,
                    'period_end' => $pass->expires_at,
                    'notes' => 'Legacy / Pre-Fee VIP (grandfathered)',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // Backfill existing birthday drink redemptions into immutable perk history
        $claimedPasses = DB::table('arbiter_passes')
            ->whereNotNull('birthday_drink_claimed_at')
            ->get();

        foreach ($claimedPasses as $pass) {
            $query = DB::table('arbiter_pass_perk_redemptions')
                ->where('arbiter_pass_id', $pass->id)
                ->where('perk_type', 'birthday_drink');

            if (!empty($pass->birthday_drink_claim_code)) {
                $query->where('claim_code', $pass->birthday_drink_claim_code);
            } else {
                $query->where('redeemed_at', $pass->birthday_drink_claimed_at);
            }

            if (!$query->exists()) {
                DB::table('arbiter_pass_perk_redemptions')->insert([
                    'arbiter_pass_id' => $pass->id,
                    'user_id' => $pass->user_id,
                    'perk_type' => 'birthday_drink',
                    'title' => 'Complimentary Birthday Drink',
                    'claim_code' => $pass->birthday_drink_claim_code,
                    'estimated_value' => 0.00,
                    'order_id' => null,
                    'redeemed_by' => $pass->birthday_drink_claimed_by,
                    'redeemed_at' => $pass->birthday_drink_claimed_at,
                    'notes' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('arbiter_pass_perk_redemptions');
        Schema::dropIfExists('arbiter_pass_payments');

        Schema::table('arbiter_passes', function (Blueprint $table) {
            foreach (['application_fee_amount', 'application_payment_reference', 'application_payment_method'] as $column) {
                if (Schema::hasColumn('arbiter_passes', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
