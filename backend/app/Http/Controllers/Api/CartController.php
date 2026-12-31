<?php

namespace App\Http\Controllers\Api;

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Product;
use App\Services\ProductCustomizationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CartController extends BaseController
{
    /**
     * Build a normalised cart response with items, subtotal, etc.
     */
    private function cartResponse(Cart $cart): array
    {
        $cartItems = CartItem::where('cart_id', $cart->id)
            ->whereHas('product')
            ->with('product.category')
            ->get();

        $custService = app(ProductCustomizationService::class);

        // Map items so every item carries effective unit_price (size + add-ons + combo surcharge)
        $items = $cartItems->map(function ($item) use ($custService) {
            $unitPrice = $custService->effectiveUnitPrice($item->product, is_array($item->customizations) ? $item->customizations : null);

            return [
                'id'                   => $item->id,
                'cart_id'              => $item->cart_id,
                'product_id'           => $item->product_id,
                'quantity'             => $item->quantity,
                'unit_price'           => $unitPrice,
                'customizations'       => $item->customizations,
                'special_instructions' => $item->customizations['special_instructions'] ?? null,
                'product'              => $item->product,
                'created_at'           => $item->created_at,
                'updated_at'           => $item->updated_at,
            ];
        });

        $subtotal = $items->sum(fn($i) => $i['unit_price'] * $i['quantity']);

        return [
            'cart_id'      => $cart->id,
            'items'        => $items->values(),
            'subtotal'     => round($subtotal, 2),
            'total_items'  => $items->sum('quantity'),
            'total_amount' => round($subtotal, 2),
        ];
    }

    /**
     * Get cart contents
     */
    public function index()
    {
        try {
            $user = Auth::user();

            $cart = Cart::firstOrCreate(
                ['user_id' => $user->id],
                ['user_id' => $user->id]
            );

            return $this->sendResponse($this->cartResponse($cart), 'Cart retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve cart', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Add item to cart
     */
    public function addItem(Request $request)
    {
        try {
            $request->validate([
                'product_id' => 'required|exists:products,id',
                'quantity' => 'required|integer|min:1',
                'customizations' => 'sometimes|array',
            ]);

            $user = Auth::user();

            $productId = $request->input('product_id');
            $product = Product::with('category')->findOrFail($productId);
            if (!$product->is_available) {
                return $this->sendError('Product is not available', 400);
            }

            $cart = Cart::firstOrCreate(
                ['user_id' => $user->id],
                ['user_id' => $user->id]
            );

            $custService = app(ProductCustomizationService::class);
            $rawCustomizations = $request->has('customizations') ? $request->input('customizations') : null;
            $resolved = $custService->resolveForProduct($product, is_array($rawCustomizations) ? $rawCustomizations : null);
            $incomingSig = $custService->lineSignature($resolved['normalized']);

            $allLinesForProduct = CartItem::where('cart_id', $cart->id)
                ->where('product_id', $productId)
                ->get();

            $existingItem = $allLinesForProduct->first(function (CartItem $line) use ($custService, $incomingSig): bool {
                return $custService->lineSignature(is_array($line->customizations) ? $line->customizations : null) === $incomingSig;
            });

            $quantity = (int) $request->input('quantity');
            $currentTotalForProduct = (int) $allLinesForProduct->sum('quantity');
            $newTotalForProduct = $currentTotalForProduct + $quantity;

            if ($product->stock_quantity !== null && $product->stock_quantity < $newTotalForProduct) {
                return $this->sendError('Requested quantity exceeds available stock', 422, [
                    'available_stock' => $product->stock_quantity,
                ]);
            }

            if ($existingItem) {
                $existingItem->quantity = $existingItem->quantity + $quantity;
                if ($resolved['normalized'] !== null) {
                    $existingItem->customizations = $resolved['normalized'];
                }
                $existingItem->save();
            } else {
                CartItem::create([
                    'cart_id' => $cart->id,
                    'product_id' => $productId,
                    'quantity' => $quantity,
                    'customizations' => $resolved['normalized'],
                ]);
            }

            return $this->sendResponse($this->cartResponse($cart), 'Item added to cart successfully', 201);

        } catch (ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to add item to cart', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update cart item
     */
    public function updateItem(Request $request, $id)
    {
        try {
            $request->validate([
                'quantity' => 'required|integer|min:1',
                'customizations' => 'sometimes|array',
            ]);

            $user = Auth::user();
            $cart = Cart::where('user_id', $user->id)->first();

            if (!$cart) {
                return $this->sendError('Cart not found', 404);
            }

            $cartItem = CartItem::where('cart_id', $cart->id)
                ->where('id', $id)
                ->with('product.category')
                ->first();

            if (!$cartItem) {
                return $this->sendError('Cart item not found', 404);
            }

            if (!$cartItem->product || !$cartItem->product->is_available) {
                return $this->sendError('Product is no longer available', 400);
            }

            $newQty = (int) $request->input('quantity');
            $otherQty = (int) CartItem::where('cart_id', $cart->id)
                ->where('product_id', $cartItem->product_id)
                ->where('id', '!=', $cartItem->id)
                ->sum('quantity');

            if ($cartItem->product->stock_quantity !== null && $cartItem->product->stock_quantity < ($otherQty + $newQty)) {
                return $this->sendError('Requested quantity exceeds available stock', 422, [
                    'available_stock' => $cartItem->product->stock_quantity,
                ]);
            }

            $nextCustomizations = $cartItem->customizations;
            if ($request->has('customizations')) {
                $rawCust = $request->input('customizations');
                $resolved = app(ProductCustomizationService::class)->resolveForProduct(
                    $cartItem->product,
                    is_array($rawCust) ? $rawCust : null,
                );
                $nextCustomizations = $resolved['normalized'];
            }

            $cartItem->update([
                'quantity' => $newQty,
                'customizations' => $nextCustomizations,
            ]);

            return $this->sendResponse($this->cartResponse($cart), 'Cart item updated successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update cart item', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Remove item from cart
     */
    public function removeItem($id)
    {
        try {
            $user = Auth::user();
            $cart = Cart::where('user_id', $user->id)->first();

            if (!$cart) {
                return $this->sendError('Cart not found', 404);
            }

            $cartItem = CartItem::where('cart_id', $cart->id)
                ->where('id', $id)
                ->first();

            if (!$cartItem) {
                return $this->sendError('Cart item not found', 404);
            }

            $cartItem->delete();

            return $this->sendResponse($this->cartResponse($cart), 'Item removed from cart successfully');

        } catch (\Exception $e) {
            return $this->sendError('Failed to remove item from cart', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Clear cart
     */
    public function clear()
    {
        try {
            $user = Auth::user();
            $cart = Cart::where('user_id', $user->id)->first();

            if ($cart) {
                CartItem::where('cart_id', $cart->id)->delete();
            }

            return $this->sendResponse(null, 'Cart cleared successfully');

        } catch (\Exception $e) {
            return $this->sendError('Failed to clear cart', 500, ['error' => $e->getMessage()]);
        }
    }
}
