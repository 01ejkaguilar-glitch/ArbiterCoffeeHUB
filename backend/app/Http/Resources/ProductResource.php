<?php

namespace App\Http\Resources;

use App\Services\BestSellerService;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @param  \Illuminate\Http\Request  $request
     * @return array
     */
    public function toArray($request)
    {
        $bestSeller = app(BestSellerService::class)->resolveForProduct($this->resource);

        return array_merge([
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'price' => $this->price,
            'image_url' => $this->image_url,
            'category_id' => $this->category_id,
            'category' => $this->category ? [
                'id' => $this->category->id,
                'name' => $this->category->name,
            ] : null,
            'stock_quantity' => $this->stock_quantity,
            'is_available' => $this->is_available,
            'customization_options' => $this->customization_options,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ], $bestSeller);
    }
}
