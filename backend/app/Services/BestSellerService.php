<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Product;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class BestSellerService
{
    public const LOOKBACK_DAYS = 30;
    public const MIN_UNITS_THRESHOLD = 5;
    public const MAX_AUTO_BEST_SELLERS = 6;
    public const CACHE_KEY = 'products:auto_best_seller_ids';
    private const CACHE_TTL_SECONDS = 300;
    private const SHOP_TIMEZONE = 'Asia/Manila';

    /**
     * Return product IDs that automatically qualify as Best Sellers from settled sales
     * over the rolling 30-day Asia/Manila window.
     *
     * @return int[]
     */
    public function getAutoBestSellerIds(): array
    {
        return Cache::remember(self::CACHE_KEY, self::CACHE_TTL_SECONDS, function (): array {
            $appTz = (string) config('app.timezone', 'UTC');
            $windowStart = Carbon::now(self::SHOP_TIMEZONE)
                ->subDays(self::LOOKBACK_DAYS - 1)
                ->startOfDay()
                ->setTimezone($appTz);

            $query = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id')
                ->join('products', 'order_items.product_id', '=', 'products.id')
                ->join('categories', 'products.category_id', '=', 'categories.id')
                ->where('orders.created_at', '>=', $windowStart)
                ->where('products.is_available', true)
                ->whereNull('products.deleted_at')
                ->where('categories.is_active', true)
                ->whereNull('categories.deleted_at');

            Order::applySettledSalesFilter($query, 'orders');

            return $query
                ->select('order_items.product_id')
                ->groupBy('order_items.product_id')
                ->havingRaw('SUM(order_items.quantity) >= ?', [self::MIN_UNITS_THRESHOLD])
                ->orderByRaw('SUM(order_items.quantity) DESC')
                ->orderByRaw('SUM(order_items.quantity * order_items.unit_price) DESC')
                ->limit(self::MAX_AUTO_BEST_SELLERS)
                ->pluck('order_items.product_id')
                ->map(fn ($id) => (int) $id)
                ->values()
                ->all();
        });
    }

    /**
     * Resolve hybrid best-seller metadata for a single product.
     *
     * @return array{is_best_seller: bool, is_auto_best_seller: bool, is_effective_best_seller: bool, best_seller_source: string|null}
     */
    public function resolveForProduct(Product $product, ?array $autoIds = null): array
    {
        $ids = $autoIds ?? $this->getAutoBestSellerIds();
        $isPinned = (bool) $product->is_best_seller;
        $isAuto = in_array((int) $product->id, $ids, true);

        return [
            'is_best_seller' => $isPinned,
            'is_auto_best_seller' => $isAuto,
            'is_effective_best_seller' => $isPinned || $isAuto,
            'best_seller_source' => $isPinned ? 'pinned' : ($isAuto ? 'sales' : null),
        ];
    }

    /**
     * Clear cached auto best-seller IDs after product or order changes.
     */
    public static function invalidate(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
