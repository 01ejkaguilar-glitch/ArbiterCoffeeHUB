<?php

use Carbon\Carbon;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('arbiter_passes', function (Blueprint $table) {
            $table->string('card_number', 32)->nullable()->unique()->after('pass_number');
        });

        // Backfill sequential permanent card numbers for existing approved/active passes
        $rows = DB::table('arbiter_passes')
            ->whereNull('card_number')
            ->where(function ($q): void {
                $q->where('status', 'active')->orWhereNotNull('approved_at');
            })
            ->orderBy('id')
            ->get(['id', 'approved_at', 'created_at']);

        $seq = 1;
        foreach ($rows as $row) {
            $date = Carbon::parse($row->approved_at ?? $row->created_at ?? now())->timezone('Asia/Manila');
            $cardNumber = 'ARB ' . $date->format('Y md') . ' ' . str_pad((string) $seq, 4, '0', STR_PAD_LEFT);
            DB::table('arbiter_passes')->where('id', $row->id)->update(['card_number' => $cardNumber]);
            $seq++;
        }
    }

    public function down(): void
    {
        Schema::table('arbiter_passes', function (Blueprint $table) {
            $table->dropUnique(['card_number']);
            $table->dropColumn('card_number');
        });
    }
};
