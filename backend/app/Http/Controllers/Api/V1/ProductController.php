<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Models\Product;
use App\Services\AuditLogService;
use App\Services\BestSellerService;
use Illuminate\Http\Request;
use App\Http\Requests\StoreProductRequest;
use App\Http\Requests\UpdateProductRequest;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use App\Http\Resources\ProductResource;
use App\Http\Resources\ProductCollection;
use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;
use App\Http\Middleware\CacheResponse;
use App\Traits\HasCacheKeyGeneration;
use App\Traits\HasSorting;
use OpenApi\Attributes as OA;

class ProductController extends BaseController
{
    use CacheTaggingTrait, HasCacheKeyGeneration, HasSorting;

    // Cache TTL in seconds
    const CACHE_TTL = 300; // 5 minutes

    /**
     * @OA\Tag(
     *     name="Products",
     *     description="Product management endpoints"
     * )
     */


    /**
     * @OA\Get(
     *     path="/api/products",
     *     operationId="getProductsList",
     *     tags={"Products"},
     *     summary="Get list of products",
     *     description="Returns a paginated list of products with optional filtering",
     *     @OA\Parameter(
     *         name="category_id",
     *         in="query",
     *         description="Filter by category ID",
     *         required=false,
     *         @OA\Schema(type="integer")
     *     ),
     *     @OA\Parameter(
     *         name="is_available",
     *         in="query",
     *         description="Filter by availability status",
     *         required=false,
     *         @OA\Schema(type="boolean")
     *     ),
     *     @OA\Parameter(
     *         name="search",
     *         in="query",
     *         description="Search in product name",
     *         required=false,
     *         @OA\Schema(type="string")
     *     ),
     *     @OA\Parameter(
     *         name="sort_by",
     *         in="query",
     *         description="Sort by field",
     *         required=false,
     *         @OA\Schema(type="string", default="created_at")
     *     ),
     *     @OA\Parameter(
     *         name="sort_order",
     *         in="query",
     *         description="Sort order (asc or desc)",
     *         required=false,
     *         @OA\Schema(type="string", enum={"asc", "desc"}, default="desc")
     *     ),
     *     @OA\Parameter(
     *         name="per_page",
     *         in="query",
     *         description="Number of items per page",
     *         required=false,
     *         @OA\Schema(type="integer", default="15")
     *     ),
     *     @OA\Response(
     *         response=200,
     *         description="Successful operation",
     *         @OA\JsonContent(
     *             @OA\Property(property="success", type="boolean", example=true),
     *             @OA\Property(property="data", ref="#/components/schemas/ProductCollection"),
     *             @OA\Property(property="message", type="string", example="Products retrieved successfully")
     *         )
     *     ),
     *     @OA\Response(
     *         response=401,
     *         description="Unauthenticated",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=403,
     *         description="Forbidden",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     )
     * )
     */
    public function index(Request $request)
    {
        // Create cache key based on request parameters
        $cacheKey = $this->generateProductListCacheKey($request->all());

        $products = $this->rememberTagged($cacheKey, self::CACHE_TTL, function () use ($request) {
            $query = Product::with('category')
                ->whereHas('category', fn($q) => $q->where('is_active', true));

            // Filter by category
            $categoryId = $request->input('category_id');
            if ($categoryId !== null && is_numeric($categoryId)) {
                $query->where('category_id', (int) $categoryId);
            }

            // Filter by availability
            $isAvailable = $request->input('is_available');
            if ($isAvailable !== null) {
                $isAvailableValue = filter_var($isAvailable, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
                if ($isAvailableValue !== null) {
                    $query->where('is_available', $isAvailableValue ? 1 : 0);
                } else {
                    $query->where('is_available', (int) $isAvailable);
                }
            }

            // Search by name
            $search = $request->input('search');
            if ($search !== null) {
                $query->where('name', 'like', '%' . $search . '%');
            }

            // Apply sorting using trait with product-specific columns
            $this->applySorting($query, $request, ['id', 'name', 'price', 'created_at', 'updated_at', 'is_available', 'category_id']);

            // Bounded pagination
            $perPage = max(1, min((int) $request->input('per_page', 15), 100));

            return $query->paginate($perPage);
        }, ['products']);

        return $this->sendResponse(new ProductCollection($products), 'Products retrieved successfully');
    }

    /**
     * @OA\Get(
     *     path="/api/admin/products",
     *     operationId="getAdminProductsList",
     *     tags={"Products"},
     *     summary="Get admin list of products",
     *     description="Returns a paginated list of all products for admin use (bypasses cache)",
     *     security={{"sanctum":{}}},
     *     @OA\Parameter(
     *         name="category_id",
     *         in="query",
     *         description="Filter by category ID",
     *         required=false,
     *         @OA\Schema(type="integer")
     *     ),
     *     @OA\Parameter(
     *         name="is_available",
     *         in="query",
     *         description="Filter by availability status",
     *         required=false,
     *         @OA\Schema(type="boolean")
     *     ),
     *     @OA\Parameter(
     *         name="search",
     *         in="query",
     *         description="Search in product name",
     *         required=false,
     *         @OA\Schema(type="string")
     *     ),
     *     @OA\Parameter(
     *         name="sort_by",
     *         in="query",
     *         description="Sort by field",
     *         required=false,
     *         @OA\Schema(type="string", default="created_at")
     *     ),
     *     @OA\Parameter(
     *         name="sort_order",
     *         in="query",
     *         description="Sort order (asc or desc)",
     *         required=false,
     *         @OA\Schema(type="string", enum={"asc", "desc"}, default="desc")
     *     ),
     *     @OA\Parameter(
     *         name="per_page",
     *         in="query",
     *         description="Number of items per page",
     *         required=false,
     *         @OA\Schema(type="integer", default="100")
     *     ),
     *     @OA\Response(
     *         response=200,
     *         description="Successful operation",
     *         @OA\JsonContent(
     *             @OA\Property(property="success", type="boolean", example=true),
     *             @OA\Property(property="data", ref="#/components/schemas/ProductCollection"),
     *             @OA\Property(property="message", type="string", example="Products retrieved successfully")
     *         )
     *     ),
     *     @OA\Response(
     *         response=401,
     *         description="Unauthenticated",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=403,
     *         description="Forbidden",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     )
     * )
     */
    public function adminIndex(Request $request)
    {
        $query = Product::with('category');

        // Optional filters (same as public index)
        if ($request->filled('category_id')) {
            $query->where('category_id', $request->input('category_id'));
        }
        if ($request->filled('is_available')) {
            $query->where('is_available', $request->input('is_available'));
        }
        if ($request->filled('search')) {
            $query->where('name', 'like', '%' . $request->input('search').'%');
        }

        // Apply sorting using trait with product-specific columns
        $this->applySorting($query, $request, ['id', 'name', 'price', 'created_at', 'updated_at', 'is_available', 'category_id']);

        // Paginate with a larger default so the admin sees all products
        $perPage  = max(1, min((int) $request->input('per_page', 100), 200));
        $products = $query->paginate($perPage);

        $bestSellerService = app(BestSellerService::class);
        $autoIds = $bestSellerService->getAutoBestSellerIds();
        $products->getCollection()->transform(function (Product $product) use ($bestSellerService, $autoIds) {
            $meta = $bestSellerService->resolveForProduct($product, $autoIds);
            $product->setAttribute('is_best_seller', $meta['is_best_seller']);
            $product->setAttribute('is_auto_best_seller', $meta['is_auto_best_seller']);
            $product->setAttribute('is_effective_best_seller', $meta['is_effective_best_seller']);
            $product->setAttribute('best_seller_source', $meta['best_seller_source']);
            return $product;
        });

        return $this->sendResponse($products, 'Products retrieved successfully');
    }

    /**
     * @OA\Post(
     *     path="/api/products",
     *     operationId="createProduct",
     *     tags={"Products"},
     *     summary="Create a new product",
     *     description="Creates a new product with the provided data",
     *     security={{"sanctum":{}}},
     *     @OA\RequestBody(
     *         required=true,
     *         @OA\MediaType(
     *             mediaType="multipart/form-data",
     *             @OA\Schema(
     *                 ref="#/components/schemas/Product"
     *             )
     *         )
     *     ),
     *     @OA\Response(
     *         response=201,
     *         description="Product created successfully",
     *         @OA\JsonContent(
     *             @OA\Property(property="success", type="boolean", example=true),
     *             @OA\Property(property="data", ref="#/components/schemas/ProductResource"),
     *             @OA\Property(property="message", type="string", example="Product created successfully")
     *         )
     *     ),
     *     @OA\Response(
     *         response=400,
     *         description="Bad request",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=401,
     *         description="Unauthenticated",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=403,
     *         description="Forbidden",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     )
     * )
     */
    public function store(StoreProductRequest $request)
    {
        $this->authorize('create', Product::class);

        $productData = $request->except(['image', '_method']);
        if ($request->exists('customization_options')) {
            $productData['customization_options'] = app(\App\Services\ProductCustomizationService::class)
                ->sanitizeOptionsForStorage($request->input('customization_options'));
        }

        // Handle image upload
        if ($request->hasFile('image')) {
            $image = $request->file('image');
            $imageName = time() . '_' . uniqid() . '.' . $image->getClientOriginalExtension();
            $imagePath = $image->storeAs('products', $imageName, 'public');
            $productData['image_url'] = '/storage/' . $imagePath;
        }

        $product = Product::create($productData);
        $product->load('category');

        // Fire ProductCreated event to handle cache clearing
        event(new \App\Events\ProductCreated($product));
        BestSellerService::invalidate();
        CacheResponse::invalidate();

        app(AuditLogService::class)->record(
            'data_change',
            'product_created',
            "Created product \"{$product->name}\" (₱" . number_format((float) $product->price, 2) . ')',
            $request,
            $request->user(),
            Product::class,
            $product->id,
            ['name' => $product->name, 'price' => (float) $product->price, 'is_available' => (bool) $product->is_available],
            'info'
        );

        return $this->sendCreated(new ProductResource($product), 'Product created successfully');
    }

    /**
     * @OA\Get(
     *     path="/api/products/{id}",
     *     operationId="getProductById",
     *     tags={"Products"},
     *     summary="Get product details",
     *     description="Returns a single product by its ID",
     *     @OA\Parameter(
     *         name="id",
     *         in="path",
     *         required=true,
     *         description="Product ID",
     *         @OA\Schema(type="integer")
     *     ),
     *     @OA\Response(
     *         response=200,
     *         description="Successful operation",
     *         @OA\JsonContent(
     *             @OA\Property(property="success", type="boolean", example=true),
     *             @OA\Property(property="data", ref="#/components/schemas/ProductResource"),
     *             @OA\Property(property="message", type="string", example="Product retrieved successfully")
     *         )
     *     ),
     *     @OA\Response(
     *         response=401,
     *         description="Unauthenticated",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=403,
     *         description="Forbidden",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=404,
     *         description="Product not found",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     )
     * )
     */
    public function show(int|string $id)
    {
        $cacheKey = 'product_' . $id;

        $product = Cache::remember($cacheKey, self::CACHE_TTL, function () use ($id) {
            return Product::with('category')->find($id);
        });

        if (!$product) {
            return $this->sendNotFound('Product not found');
        }

        $this->authorize('view', $product);

        return $this->sendResponse(new ProductResource($product), 'Product retrieved successfully');
    }

    /**
     * @OA\Put(
     *     path="/api/products/{id}",
     *     operationId="updateProduct",
     *     tags={"Products"},
     *     summary="Update an existing product",
     *     description="Updates an existing product with the provided data",
     *     security={{"sanctum":{}}},
     *     @OA\Parameter(
     *         name="id",
     *         in="path",
     *         required=true,
     *         description="Product ID",
     *         @OA\Schema(type="integer")
     *     ),
     *     @OA\RequestBody(
     *         required=true,
     *         @OA\MediaType(
     *             mediaType="multipart/form-data",
     *             @OA\Schema(
     *                 ref="#/components/schemas/Product"
     *             )
     *         )
     *     ),
     *     @OA\Response(
     *         response=200,
     *         description="Product updated successfully",
     *         @OA\JsonContent(
     *             @OA\Property(property="success", type="boolean", example=true),
     *             @OA\Property(property="data", ref="#/components/schemas/ProductResource"),
     *             @OA\Property(property="message", type="string", example="Product updated successfully")
     *         )
     *     ),
     *     @OA\Response(
     *         response=400,
     *         description="Bad request",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=401,
     *         description="Unauthenticated",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=403,
     *         description="Forbidden",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=404,
     *         description="Product not found",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     )
     * )
     */
    public function update(UpdateProductRequest $request, int|string $id)
    {
        $product = Product::find($id);

        if (!$product) {
            return $this->sendNotFound('Product not found');
        }

        $this->authorize('update', $product);

        $productData = $request->except(['image', '_method']);
        if ($request->exists('customization_options')) {
            $productData['customization_options'] = app(\App\Services\ProductCustomizationService::class)
                ->sanitizeOptionsForStorage($request->input('customization_options'));
        }

        // Handle image upload
        if ($request->hasFile('image')) {
            // Delete old image from public disk if stored locally
            if ($product->image_url && str_starts_with($product->image_url, '/storage/')) {
                $oldPath = ltrim(substr($product->image_url, strlen('/storage/')), '/');
                if ($oldPath !== '') {
                    Storage::disk('public')->delete($oldPath);
                }
            }

            $image = $request->file('image');
            $imageName = time() . '_' . uniqid() . '.' . $image->getClientOriginalExtension();
            $imagePath = $image->storeAs('products', $imageName, 'public');
            $productData['image_url'] = '/storage/' . $imagePath;
        }

        $beforePrice = (float) $product->price;
        $beforeAvail = (bool) $product->is_available;
        $product->update($productData);
        $product->load('category');

        // Fire ProductUpdated event to handle cache clearing
        event(new \App\Events\ProductUpdated($product));
        BestSellerService::invalidate();
        CacheResponse::invalidate();

        $priceChanged = $beforePrice !== (float) $product->price;
        app(AuditLogService::class)->record(
            'data_change',
            $priceChanged ? 'product_price_changed' : 'product_updated',
            $priceChanged
                ? "Updated price for \"{$product->name}\": ₱" . number_format($beforePrice, 2) . ' → ₱' . number_format((float) $product->price, 2)
                : "Updated product \"{$product->name}\"",
            $request,
            $request->user(),
            Product::class,
            $product->id,
            [
                'name' => $product->name,
                'before_price' => $beforePrice,
                'after_price' => (float) $product->price,
                'before_available' => $beforeAvail,
                'after_available' => (bool) $product->is_available,
            ],
            $priceChanged ? 'warning' : 'info'
        );

        return $this->sendResponse(new ProductResource($product), 'Product updated successfully');
    }

    /**
     * @OA\Delete(
     *     path="/api/products/{id}",
     *     operationId="deleteProduct",
     *     tags={"Products"},
     *     summary="Delete a product",
     *     description="Deletes a product by its ID",
     *     security={{"sanctum":{}}},
     *     @OA\Parameter(
     *         name="id",
     *         in="path",
     *         required=true,
     *         description="Product ID",
     *         @OA\Schema(type="integer")
     *     ),
     *     @OA\Response(
     *         response=200,
     *         description="Product deleted successfully",
     *         @OA\JsonContent(
     *             @OA\Property(property="success", type="boolean", example=true),
     *             @OA\Property(property="data", type="boolean", example=true),
     *             @OA\Property(property="message", type="string", example="Product deleted successfully")
     *         )
     *     ),
     *     @OA\Response(
     *         response=401,
     *         description="Unauthenticated",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=403,
     *         description="Forbidden",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=404,
     *         description="Product not found",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     )
     * )
     */
    public function destroy(int|string $id)
    {
        $product = Product::find($id);

        if (!$product) {
            return $this->sendNotFound('Product not found');
        }

        $this->authorize('delete', $product);

        $name = $product->name;
        $product->delete();

        // Fire ProductDeleted event to handle cache clearing
        event(new \App\Events\ProductDeleted($product));
        BestSellerService::invalidate();
        CacheResponse::invalidate();

        app(AuditLogService::class)->record(
            'data_change',
            'product_deleted',
            "Deleted product \"{$name}\"",
            request(),
            request()->user(),
            Product::class,
            $id,
            ['name' => $name],
            'warning'
        );

        return $this->sendResponse(null, 'Product deleted successfully');
    }

    /**
     * @OA\Get(
     *     path="/api/products/{id}/recipe",
     *     operationId="getProductRecipe",
     *     tags={"Products"},
     *     summary="Get product recipe instructions",
     *     description="Returns brewing recipe instructions for a specific product",
     *     @OA\Parameter(
     *         name="id",
     *         in="path",
     *         required=true,
     *         description="Product ID",
     *         @OA\Schema(type="integer")
     *     ),
     *     @OA\Response(
     *         response=200,
     *         description="Successful operation",
     *         @OA\JsonContent(
     *             @OA\Property(property="success", type="boolean", example=true),
     *             @OA\Property(property="data", type="object"),
     *             @OA\Property(property="message", type="string", example="Recipe retrieved successfully")
     *         )
     *     ),
     *     @OA\Response(
     *         response=401,
     *         description="Unauthenticated",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=403,
     *         description="Forbidden",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=404,
     *         description="Product not found",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     ),
     *     @OA\Response(
     *         response=500,
     *         description="Internal server error",
     *         @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *     )
     * )
     */
    public function getRecipe(int|string $id)
    {
        try {
            $product = Product::find($id);

            if (!$product) {
                return $this->sendNotFound('Product not found');
            }

            $recipe = [
                'product_id' => $product->id,
                'name' => $product->name,
                'brewing_method' => $product->brewing_method,
                'recommended_water_temp' => $product->recommended_water_temp,
                'recommended_brew_time' => $product->recommended_brew_time,
                'coffee_to_water_ratio' => $product->coffee_to_water_ratio,
                'grind_size' => $product->grind_size,
                'steps' => $product->recipe_instructions ?? [],
            ];

            return $this->sendResponse($recipe, 'Recipe retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve recipe', 500, ['error' => $e->getMessage()]);
        }
    }
}