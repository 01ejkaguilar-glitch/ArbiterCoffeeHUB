<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            if (!Schema::hasColumn('attendances', 'clock_in_latitude')) {
                $table->decimal('clock_in_latitude', 10, 7)->nullable()->after('clock_in');
            }
            if (!Schema::hasColumn('attendances', 'clock_in_longitude')) {
                $table->decimal('clock_in_longitude', 10, 7)->nullable()->after('clock_in_latitude');
            }
            if (!Schema::hasColumn('attendances', 'clock_in_distance_meters')) {
                $table->unsignedInteger('clock_in_distance_meters')->nullable()->after('clock_in_longitude');
            }
            if (!Schema::hasColumn('attendances', 'clock_in_accuracy_meters')) {
                $table->unsignedInteger('clock_in_accuracy_meters')->nullable()->after('clock_in_distance_meters');
            }
        });
    }

    public function down(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            foreach ([
                'clock_in_accuracy_meters',
                'clock_in_distance_meters',
                'clock_in_longitude',
                'clock_in_latitude',
            ] as $column) {
                if (Schema::hasColumn('attendances', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
