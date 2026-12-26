<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('loyalty_cards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->string('card_number', 24)->unique();
            $table->string('status', 20)->default('active'); // active, completed, expired
            $table->unsignedTinyInteger('stamps_count')->default(0);
            $table->timestamp('issued_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('starter_claimed_at')->nullable();
            $table->foreignId('starter_claimed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('starter_claim_code', 20)->nullable();
            $table->timestamp('coffee_claimed_at')->nullable();
            $table->foreignId('coffee_claimed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('coffee_claim_code', 20)->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status']);
            $table->index('expires_at');
        });

        Schema::create('loyalty_stamps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loyalty_card_id')->constrained('loyalty_cards')->onDelete('cascade');
            $table->foreignId('order_id')->nullable()->unique()->constrained('orders')->nullOnDelete();
            $table->foreignId('stamped_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedTinyInteger('stamp_number');
            $table->decimal('order_amount', 10, 2)->nullable();
            $table->string('source', 30)->default('online_order'); // online_order, pos_order
            $table->string('notes', 255)->nullable();
            $table->timestamp('stamped_at');
            $table->timestamps();

            $table->index(['loyalty_card_id', 'stamp_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loyalty_stamps');
        Schema::dropIfExists('loyalty_cards');
    }
};
