<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Product;

class OrderStockService
{
    /**
     * Restore decremented product stock for a cancelled or voided order.
     *
     * Must be called inside an active database transaction so product row locks
     * (`lockForUpdate()`) are held until commit. Held orders (`HOLD-*`) never
     * decremented stock and are skipped. Products with `stock_quantity === null`
     * represent unlimited stock and are left unchanged.
     */
    public function restoreStock(Order $order): void
    {
        if (str_starts_with((string) $order->order_number, 'HOLD-')) {
            return;
        }

        $items = $order->orderItems()->get(['product_id', 'quantity']);
        if ($items->isEmpty()) {
            return;
        }

        $qtyByProduct = [];
        foreach ($items as $item) {
            $productId = (int) $item->product_id;
            $qtyByProduct[$productId] = ($qtyByProduct[$productId] ?? 0) + (int) $item->quantity;
        }

        ksort($qtyByProduct);

        $products = Product::whereIn('id', array_keys($qtyByProduct))
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        foreach ($qtyByProduct as $productId => $qty) {
            if ($qty <= 0) {
                continue;
            }

            $product = $products->get($productId);
            if ($product && $product->stock_quantity !== null) {
                $product->increment('stock_quantity', $qty);
            }
        }
    }
}
