<?php

use App\Models\SystemConfig;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $replace = static function (string $text): string {
            return str_replace(
                ['Zero Artificial', 'Zero artificial', 'zero artificial'],
                ['No Artificial', 'No artificial', 'no artificial'],
                $text
            );
        };

        if (Schema::hasTable('categories')) {
            DB::table('categories')
                ->select(['id', 'description'])
                ->whereNotNull('description')
                ->whereRaw('LOWER(description) LIKE ?', ['%zero artificial%'])
                ->get()
                ->each(function ($row) use ($replace): void {
                    $updated = $replace((string) $row->description);
                    if ($updated !== $row->description) {
                        DB::table('categories')
                            ->where('id', $row->id)
                            ->update(['description' => $updated]);
                    }
                });
        }

        if (Schema::hasTable('products')) {
            DB::table('products')
                ->select(['id', 'description'])
                ->whereNotNull('description')
                ->whereRaw('LOWER(description) LIKE ?', ['%zero artificial%'])
                ->get()
                ->each(function ($row) use ($replace): void {
                    $updated = $replace((string) $row->description);
                    if ($updated !== $row->description) {
                        DB::table('products')
                            ->where('id', $row->id)
                            ->update(['description' => $updated]);
                    }
                });
        }

        if (Schema::hasTable('system_configs')) {
            $config = SystemConfig::where('key', 'company_timeline')->first();
            if ($config && is_array($config->value)) {
                $changed = false;
                $items = array_map(function ($item) use ($replace, &$changed) {
                    if (is_array($item) && isset($item['description']) && is_string($item['description'])) {
                        $updated = $replace($item['description']);
                        if ($updated !== $item['description']) {
                            $item['description'] = $updated;
                            $changed = true;
                        }
                    }

                    return $item;
                }, $config->value);

                if ($changed) {
                    $config->value = $items;
                    $config->save();
                }
            }
        }
    }

    public function down(): void
    {
        // Intentionally a no-op: non-destructive brand copy normalization.
    }
};
