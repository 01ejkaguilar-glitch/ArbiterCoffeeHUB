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
            if (!Schema::hasColumn('arbiter_pass_perks', 'is_free_item')) {
                $table->boolean('is_free_item')->default(false)->after('discount_amount');
            }
            if (!Schema::hasColumn('arbiter_pass_perks', 'reward_product_id')) {
                $table->foreignId('reward_product_id')
                    ->nullable()
                    ->after('is_free_item')
                    ->constrained('products')
                    ->nullOnDelete();
            }
            if (!Schema::hasColumn('arbiter_pass_perks', 'reward_quantity')) {
                $table->unsignedSmallInteger('reward_quantity')->default(1)->after('reward_product_id');
            }
        });

        // Best-effort linking of seeded free-item flyer perks to live menu products
        $products = DB::table('products')->select('id', 'name')->get();

        $findProductId = function (array $keywords) use ($products): ?int {
            foreach ($keywords as $kw) {
                foreach ($products as $p) {
                    if (str_contains(strtolower((string) $p->name), $kw)) {
                        return (int) $p->id;
                    }
                }
            }

            return null;
        };

        $defaults = [
            'min-800-free-matcha' => [
                'reward_quantity' => 1,
                'keywords' => ['matcha latte', 'matcha'],
            ],
            'buy-10-build-over-ice' => [
                'reward_quantity' => 2,
                'keywords' => ['air fries', 'fries'],
            ],
            'bring-a-friend-deal' => [
                'reward_quantity' => 1,
                'keywords' => ['okinawan sundae', 'sundae'],
            ],
        ];

        $now = now();
        foreach ($defaults as $code => $cfg) {
            DB::table('arbiter_pass_perks')
                ->where('code', $code)
                ->update([
                    'is_free_item' => true,
                    'reward_product_id' => $findProductId($cfg['keywords']),
                    'reward_quantity' => $cfg['reward_quantity'],
                    'updated_at' => $now,
                ]);
        }
    }

    public function down(): void
    {
        Schema::table('arbiter_pass_perks', function (Blueprint $table) {
            if (Schema::hasColumn('arbiter_pass_perks', 'reward_product_id')) {
                $table->dropConstrainedForeignId('reward_product_id');
            }
            if (Schema::hasColumn('arbiter_pass_perks', 'reward_quantity')) {
                $table->dropColumn('reward_quantity');
            }
            if (Schema::hasColumn('arbiter_pass_perks', 'is_free_item')) {
                $table->dropColumn('is_free_item');
            }
        });
    }
};
