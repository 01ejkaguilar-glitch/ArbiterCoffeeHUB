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
            if (!Schema::hasColumn('arbiter_pass_perks', 'discount_amount')) {
                $table->decimal('discount_amount', 10, 2)->default(0)->after('estimated_value');
            }
            if (!Schema::hasColumn('arbiter_pass_perks', 'applicable_category_ids')) {
                $table->json('applicable_category_ids')->nullable()->after('min_order_amount');
            }
        });

        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'perk_discount_amount')) {
                $table->decimal('perk_discount_amount', 10, 2)->default(0)->after('discount_amount');
            }
        });

        // Pre-populate flat peso POS discounts & best-effort category scoping on seeded perks
        $categories = DB::table('categories')->select('id', 'name')->get();

        $matchCategoryIds = function (array $keywords) use ($categories): ?array {
            $matched = [];
            foreach ($categories as $cat) {
                $lower = strtolower((string) $cat->name);
                foreach ($keywords as $kw) {
                    if (str_contains($lower, $kw)) {
                        $matched[] = (int) $cat->id;
                        break;
                    }
                }
            }
            $unique = array_values(array_unique($matched));

            return count($unique) > 0 ? $unique : null;
        };

        $defaults = [
            'morning-rush' => [
                'discount_amount' => 10.00,
                'keywords' => ['specialty'],
            ],
            'weekdays-happy-hour' => [
                'discount_amount' => 10.00,
                'keywords' => ['coffee', 'beverage', 'drink', 'tea', 'matcha'],
            ],
            'molecules-starters-off' => [
                'discount_amount' => 10.00,
                'keywords' => ['starter', 'snack'],
            ],
            'google-review' => [
                'discount_amount' => 10.00,
                'keywords' => ['rice bowl', 'noodle'],
            ],
            'follow-and-share' => [
                'discount_amount' => 20.00,
                'keywords' => ['coffee', 'beverage', 'drink', 'tea', 'matcha'],
            ],
        ];

        $now = now();
        foreach ($defaults as $code => $cfg) {
            $catIds = $matchCategoryIds($cfg['keywords']);
            DB::table('arbiter_pass_perks')
                ->where('code', $code)
                ->update([
                    'discount_amount' => $cfg['discount_amount'],
                    'applicable_category_ids' => $catIds !== null ? json_encode($catIds) : null,
                    'updated_at' => $now,
                ]);
        }
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (Schema::hasColumn('orders', 'perk_discount_amount')) {
                $table->dropColumn('perk_discount_amount');
            }
        });

        Schema::table('arbiter_pass_perks', function (Blueprint $table) {
            if (Schema::hasColumn('arbiter_pass_perks', 'applicable_category_ids')) {
                $table->dropColumn('applicable_category_ids');
            }
            if (Schema::hasColumn('arbiter_pass_perks', 'discount_amount')) {
                $table->dropColumn('discount_amount');
            }
        });
    }
};
