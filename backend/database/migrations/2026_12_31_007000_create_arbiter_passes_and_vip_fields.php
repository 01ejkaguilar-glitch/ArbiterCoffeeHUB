<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('arbiter_passes')) {
            Schema::create('arbiter_passes', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
                $table->string('pass_number', 32)->unique();
                $table->string('status', 24)->default('pending')->index();
                $table->string('qualification_basis', 24)->default('spend');
                $table->decimal('qualifying_spend', 12, 2)->default(0);
                $table->timestamp('applied_at')->nullable();
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('approved_at')->nullable();
                $table->timestamp('expires_at')->nullable()->index();
                $table->timestamp('revoked_at')->nullable();
                $table->unsignedSmallInteger('birthday_drink_claimed_year')->nullable();
                $table->timestamp('birthday_drink_claimed_at')->nullable();
                $table->foreignId('birthday_drink_claimed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('birthday_drink_claim_code', 24)->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'discount_type')) {
                $table->string('discount_type', 32)->nullable()->after('subtotal');
            }
            if (!Schema::hasColumn('orders', 'discount_amount')) {
                $table->decimal('discount_amount', 10, 2)->default(0)->after('discount_type');
            }
        });

        Schema::table('announcements', function (Blueprint $table) {
            if (!Schema::hasColumn('announcements', 'audience')) {
                $table->string('audience', 24)->default('public')->after('category')->index();
            }
        });
    }

    public function down(): void
    {
        Schema::table('announcements', function (Blueprint $table) {
            if (Schema::hasColumn('announcements', 'audience')) {
                $table->dropColumn('audience');
            }
        });

        Schema::table('orders', function (Blueprint $table) {
            foreach (['discount_amount', 'discount_type'] as $column) {
                if (Schema::hasColumn('orders', $column)) {
                    $table->dropColumn($column);
                }
            }
        });

        Schema::dropIfExists('arbiter_passes');
    }
};
