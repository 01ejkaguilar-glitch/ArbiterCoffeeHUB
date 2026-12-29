<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Http\Middleware\CacheResponse;
use App\Models\CoffeeBean;
use App\Services\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use App\Http\Requests\StoreCoffeeBeanRequest;
use App\Http\Requests\UpdateCoffeeBeanRequest;
use App\Traits\HasSorting;

class CoffeeBeanController extends BaseController
{
    use HasSorting;
    /**
     * Display a listing of coffee beans.
     */
    public function index(Request $request)
    {
        $query = CoffeeBean::query();

        // Filter by featured status
        if ($request->has('is_featured')) {
            $query->where('is_featured', $request->boolean('is_featured'));
        }

        // Filter by origin country
        if ($request->has('origin_country') && $request->input('origin_country')) {
            $query->where('origin_country', $request->input('origin_country'));
        }

        // Filter by stock status
        if ($request->has('stock_status')) {
            switch ($request->input('stock_status')) {
                case 'out_of_stock':
                    $query->where('stock_quantity', 0);
                    break;
                case 'low_stock':
                    $query->where('stock_quantity', '>', 0)->where('stock_quantity', '<', 10);
                    break;
                case 'in_stock':
                    $query->where('stock_quantity', '>=', 10);
                    break;
            }
        }

        // Search
        if ($request->has('search') && $request->input('search')) {
            $search = $request->input('search');
            $query->where(function($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('origin_country', 'like', "%{$search}%")
                  ->orWhere('region', 'like', "%{$search}%");
            });
        }

        // Sorting
        $this->applySorting($query, $request, ['id', 'name', 'origin_country', 'region', 'stock_quantity', 'is_featured', 'created_at', 'updated_at']);

        // Pagination
        $perPage = $request->input('per_page', 15);
        $beans = $query->paginate($perPage);

        return $this->sendResponse($beans, 'Coffee beans retrieved successfully');
    }

    /**
     * Get today's featured coffee beans (public).
     */
    public function featured()
    {
        $featuredBeans = CoffeeBean::featured()
            ->take(3)
            ->get();

        return $this->sendResponse($featuredBeans, 'Featured coffee beans retrieved successfully');
    }

    /**
     * Store a newly created coffee bean.
     */
    public function store(StoreCoffeeBeanRequest $request)
    {
        $validated = $request->validated();

        // Handle file upload
        if ($request->hasFile('image')) {
            $image = $request->file('image');
            $imageName = time() . '_' . uniqid() . '.' . $image->getClientOriginalExtension();
            $imagePath = $image->storeAs('coffee-beans', $imageName, 'public');
            $validated['image_url'] = '/storage/' . $imagePath;
        }

        // Remove the image field from validated data as we don't store it directly
        unset($validated['image']);

        $bean = CoffeeBean::create($validated);
        CacheResponse::invalidate();

        app(AuditLogService::class)->record(
            'data_change',
            'coffee_bean_created',
            "Created coffee bean \"{$bean->name}\"",
            $request,
            $request->user(),
            CoffeeBean::class,
            $bean->id,
            ['name' => $bean->name, 'origin_country' => $bean->origin_country],
            'info'
        );

        return $this->sendCreated($bean, 'Coffee bean created successfully');
    }

    /**
     * Display the specified coffee bean.
     */
    public function show(int|string $id)
    {
        $bean = CoffeeBean::find($id);

        if (!$bean) {
            return $this->sendNotFound('Coffee bean not found');
        }

        return $this->sendResponse($bean, 'Coffee bean retrieved successfully');
    }

    /**
     * Update the specified coffee bean.
     */
    public function update(UpdateCoffeeBeanRequest $request, int|string $id)
    {
        $bean = CoffeeBean::find($id);

        if (!$bean) {
            return $this->sendNotFound('Coffee bean not found');
        }

        $validated = $request->validated();

        // Handle file upload
        if ($request->hasFile('image')) {
            // Delete old image from public disk if stored locally
            if ($bean->image_url && str_starts_with($bean->image_url, '/storage/')) {
                $oldPath = ltrim(substr($bean->image_url, strlen('/storage/')), '/');
                if ($oldPath !== '') {
                    Storage::disk('public')->delete($oldPath);
                }
            }

            $image = $request->file('image');
            $imageName = time() . '_' . uniqid() . '.' . $image->getClientOriginalExtension();
            $imagePath = $image->storeAs('coffee-beans', $imageName, 'public');
            $validated['image_url'] = '/storage/' . $imagePath;
        }

        // Remove the image field from validated data as we don't store it directly
        unset($validated['image']);

        $bean->update($validated);
        CacheResponse::invalidate();

        app(AuditLogService::class)->record(
            'data_change',
            'coffee_bean_updated',
            "Updated coffee bean \"{$bean->name}\"",
            $request,
            $request->user(),
            CoffeeBean::class,
            $bean->id,
            ['name' => $bean->name, 'stock_quantity' => (float) $bean->stock_quantity],
            'info'
        );

        return $this->sendResponse($bean, 'Coffee bean updated successfully');
    }

    /**
     * Remove the specified coffee bean.
     */
    public function destroy(int|string $id)
    {
        $bean = CoffeeBean::find($id);

        if (!$bean) {
            return $this->sendNotFound('Coffee bean not found');
        }

        $name = $bean->name;
        if ($bean->image_url && str_starts_with($bean->image_url, '/storage/')) {
            $oldPath = ltrim(substr($bean->image_url, strlen('/storage/')), '/');
            if ($oldPath !== '') {
                Storage::disk('public')->delete($oldPath);
            }
        }
        $bean->delete();
        CacheResponse::invalidate();

        app(AuditLogService::class)->record(
            'data_change',
            'coffee_bean_deleted',
            "Deleted coffee bean \"{$name}\"",
            request(),
            request()->user(),
            CoffeeBean::class,
            $id,
            ['name' => $name],
            'warning'
        );

        return $this->sendResponse(null, 'Coffee bean deleted successfully');
    }
}
