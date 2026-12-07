<?php

namespace App\Listeners;

use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;
use App\Models\Product;
use Illuminate\Contracts\Queue\ShouldQueue;

class ClearProductCache implements ShouldQueue
{
    use CacheTaggingTrait;

    /**
     * Handle the event.
     */
    public function handle($event)
    {
        // Clear all cache entries tagged with 'products' (safe on non-taggable stores)
        $this->clearTaggedCache(['products']);

        // Warm up critical product data to prevent cache stampede
        $this->warmCriticalProducts();
    }

    /**
     * Warm up the main products list (without filters)
     */
    protected function warmCriticalProducts(): void
    {
        // Warm up the main products list (without filters)
        $mainProductsKey = 'products_list_' . md5(json_encode([]));
        if (!$this->hasTagged($mainProductsKey, ['products'])) {
            $this->rememberTagged($mainProductsKey, 300, function () {
                return Product::with('category')
                    ->where('is_available', true)
                    ->orderBy('created_at', 'desc')
                    ->take(20)
                    ->get();
            }, ['products']);
        }
    }
}