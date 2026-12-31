<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const OFFICIAL_BEST_SELLERS = [
        'build over ice',
        'iced matcha latte',
        'indigo',
        'ham & cheese fries',
        'ham and cheese fries',
        'kamaboko',
        'gyudon',
        'karaagedon',
        'spicy tantanmen',
    ];

    public function up(): void
    {
        if (!Schema::hasColumn('products', 'is_best_seller')) {
            Schema::table('products', function (Blueprint $table) {
                $table->boolean('is_best_seller')->default(false)->after('is_available')->index();
            });
        }

        // Backfill the 8 official best sellers from brand documentation
        $placeholders = implode(',', array_fill(0, count(self::OFFICIAL_BEST_SELLERS), '?'));
        DB::table('products')
            ->whereRaw("LOWER(TRIM(name)) IN ({$placeholders})", self::OFFICIAL_BEST_SELLERS)
            ->update(['is_best_seller' => true]);
    }

    public function down(): void
    {
        if (Schema::hasColumn('products', 'is_best_seller')) {
            Schema::table('products', function (Blueprint $table) {
                $table->dropIndex(['is_best_seller']);
                $table->dropColumn('is_best_seller');
            });
        }
    }
};
