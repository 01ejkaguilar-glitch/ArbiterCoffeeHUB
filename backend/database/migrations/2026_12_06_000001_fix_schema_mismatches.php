<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE payments MODIFY COLUMN status ENUM('pending','paid','failed','refunded','cancelled','reversed') NOT NULL DEFAULT 'pending'");
            DB::statement("ALTER TABLE payments MODIFY COLUMN method ENUM('cash','card','paypal','gcash','maya','stripe') NOT NULL");
            DB::statement("ALTER TABLE orders MODIFY COLUMN payment_status ENUM('pending','paid','failed','refunded','cancelled','reversed') NOT NULL DEFAULT 'pending'");
        }

        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'recovery_codes')) {
                $table->text('recovery_codes')->nullable()->change();
            }
        });

        Schema::table('products', function (Blueprint $table) {
            if (Schema::hasColumn('products', 'coffee_to_water_ratio')) {
                $table->string('coffee_to_water_ratio', 20)->nullable()->change();
            }
        });

        // Ensure unique cart per user (only add index if duplicates don't exist or after cleanup)
        if (DB::getDriverName() !== 'sqlite') {
            $indexes = DB::select("SHOW INDEX FROM carts WHERE Column_name = 'user_id' AND Non_unique = 0");
            if (empty($indexes)) {
                Schema::table('carts', function (Blueprint $table) {
                    $table->unique('user_id');
                });
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE payments MODIFY COLUMN status ENUM('pending','paid','failed','refunded') NOT NULL DEFAULT 'pending'");
            DB::statement("ALTER TABLE payments MODIFY COLUMN method ENUM('cash','card','paypal','gcash','stripe') NOT NULL");
            DB::statement("ALTER TABLE orders MODIFY COLUMN payment_status ENUM('pending','paid','failed') NOT NULL DEFAULT 'pending'");
        }

        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'recovery_codes')) {
                $table->string('recovery_codes', 255)->nullable()->change();
            }
        });

        Schema::table('products', function (Blueprint $table) {
            if (Schema::hasColumn('products', 'coffee_to_water_ratio')) {
                $table->decimal('coffee_to_water_ratio', 4, 2)->nullable()->change();
            }
        });
    }
};
