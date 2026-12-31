<?php

namespace App\Http\Requests;

use App\Http\Middleware\EnsureRolePermission;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;

class UpdateProductRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        $user = $this->user();
        return $user instanceof User && EnsureRolePermission::allows($user, ['manage products'], ['admin', 'super-admin']);
    }

    protected function prepareForValidation(): void
    {
        if (!$this->has('customization_options')) {
            return;
        }

        $raw = $this->input('customization_options');
        if (is_string($raw)) {
            $trimmed = trim($raw);
            if ($trimmed === '' || strtolower($trimmed) === 'null') {
                $this->merge(['customization_options' => null]);
            } else {
                $decoded = json_decode($trimmed, true);
                if (is_array($decoded)) {
                    $this->merge(['customization_options' => $decoded]);
                }
            }
        }
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            'name' => 'sometimes|required|string|max:255|min:2',
            'description' => 'sometimes|required|string|max:2000',
            'price' => 'sometimes|required|numeric|min:0|max:99999.99',
            'category_id' => 'sometimes|required|exists:categories,id',
            'image' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
            'is_available' => 'sometimes|boolean',
            'is_best_seller' => 'sometimes|boolean',
            'is_featured' => 'sometimes|boolean',
            'stock_quantity' => 'sometimes|nullable|integer|min:0',
            'preparation_time' => 'sometimes|nullable|integer|min:1|max:120', // minutes
            'ingredients' => 'sometimes|nullable|array',
            'ingredients.*' => 'string|max:100',
            'allergens' => 'sometimes|nullable|array',
            'allergens.*' => 'string|max:100',
            'calories' => 'sometimes|nullable|integer|min:0|max:5000',
            'caffeine_content' => 'sometimes|nullable|integer|min:0|max:1000', // mg
            'customization_options' => 'sometimes|nullable|array',
            'customization_options.size' => 'sometimes|array|max:12',
            'customization_options.size.*.label' => 'required_with:customization_options.size|string|max:60',
            'customization_options.size.*.price' => 'required_with:customization_options.size|numeric|min:0|max:99999.99',
            'customization_options.add_ons' => 'sometimes|array|max:20',
            'customization_options.add_ons.*.label' => 'required_with:customization_options.add_ons|string|max:80',
            'customization_options.add_ons.*.price_delta' => 'required_with:customization_options.add_ons|numeric|min:0|max:99999.99',
            'customization_options.temperature' => 'sometimes|array|max:6',
            'customization_options.temperature.*' => 'string|max:40',
            'customization_options.style' => 'sometimes|array|max:10',
            'customization_options.style.*' => 'string|max:40',
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Product name is required.',
            'name.min' => 'Product name must be at least 2 characters.',
            'description.required' => 'Product description is required.',
            'price.required' => 'Product price is required.',
            'price.min' => 'Price cannot be negative.',
            'price.max' => 'Price cannot exceed ₱99,999.99.',
            'category_id.required' => 'Product category is required.',
            'category_id.exists' => 'Selected category does not exist.',
            'image.image' => 'File must be an image.',
            'image.mimes' => 'Image must be in JPEG, PNG, JPG, GIF, or WebP format.',
            'image.max' => 'Image size cannot exceed 2MB.',
            'preparation_time.max' => 'Preparation time cannot exceed 120 minutes.',
        ];
    }
}