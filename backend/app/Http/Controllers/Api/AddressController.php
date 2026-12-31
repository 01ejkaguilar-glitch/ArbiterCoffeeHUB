<?php

namespace App\Http\Controllers\Api;

use App\Models\Address;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AddressController extends BaseController
{
    /**
     * Get all addresses for authenticated user
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function index()
    {
        try {
            $user = Auth::user();
            $addresses = Address::where('user_id', $user->id)
                ->orderBy('is_default', 'desc')
                ->orderBy('created_at', 'desc')
                ->get();

            return $this->sendResponse($addresses, 'Addresses retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve addresses', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Create a new address
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function store(Request $request)
    {
        try {
            $pinRequired = app(\App\Services\PlatformStatusService::class)->isEnabled('delivery_map_pin_required', true);
            $coordRule = $pinRequired ? 'required|numeric' : 'nullable|numeric';

            $request->validate(
                [
                    'type' => 'required|in:home,work,other',
                    'street' => 'required|string|max:255',
                    'city' => 'required|string|max:100',
                    'province' => 'required|string|max:100',
                    'postal_code' => 'required|string|max:10',
                    'latitude' => "{$coordRule}|between:-90,90",
                    'longitude' => "{$coordRule}|between:-180,180",
                    'landmark' => 'nullable|string|max:255',
                    'is_default' => 'sometimes|boolean',
                ],
                [
                    'latitude.required' => 'Please pin your delivery location on the map.',
                    'longitude.required' => 'Please pin your delivery location on the map.',
                    'latitude.numeric' => 'Invalid map pin latitude.',
                    'longitude.numeric' => 'Invalid map pin longitude.',
                ]
            );

            $user = Auth::user();

            // If this is set as default, unset other defaults
            if ($request->boolean('is_default')) {
                Address::where('user_id', $user->id)
                    ->update(['is_default' => false]);
            }

            // If this is the first address, make it default
            $addressCount = Address::where('user_id', $user->id)->count();
            $isDefault = $addressCount === 0 ? true : $request->boolean('is_default');

            $landmark = $request->input('landmark');
            $landmark = is_string($landmark) && trim($landmark) !== '' ? trim($landmark) : null;

            $address = Address::create([
                'user_id' => $user->id,
                'type' => $request->input('type'),
                'street' => $request->input('street'),
                'city' => $request->input('city'),
                'province' => $request->input('province'),
                'postal_code' => $request->input('postal_code'),
                'latitude' => $request->filled('latitude') ? (float) $request->input('latitude') : null,
                'longitude' => $request->filled('longitude') ? (float) $request->input('longitude') : null,
                'landmark' => $landmark,
                'is_default' => $isDefault,
            ]);

            return $this->sendResponse($address, 'Address created successfully', 201);

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to create address', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update an existing address
     *
     * @param \Illuminate\Http\Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function update(Request $request, $id)
    {
        try {
            $request->validate(
                [
                    'type' => 'sometimes|in:home,work,other',
                    'street' => 'sometimes|string|max:255',
                    'city' => 'sometimes|string|max:100',
                    'province' => 'sometimes|string|max:100',
                    'postal_code' => 'sometimes|string|max:10',
                    'latitude' => 'sometimes|required|numeric|between:-90,90',
                    'longitude' => 'sometimes|required|numeric|between:-180,180',
                    'landmark' => 'sometimes|nullable|string|max:255',
                    'is_default' => 'sometimes|boolean',
                ],
                [
                    'latitude.required' => 'Please pin your delivery location on the map.',
                    'longitude.required' => 'Please pin your delivery location on the map.',
                ]
            );

            $user = Auth::user();

            $address = Address::where('user_id', $user->id)
                ->where('id', $id)
                ->first();

            if (!$address) {
                return $this->sendError('Address not found', 404);
            }

            $pinRequired = app(\App\Services\PlatformStatusService::class)->isEnabled('delivery_map_pin_required', true);
            $updatingDetails = $request->hasAny(['street', 'city', 'province', 'postal_code']);
            $hasCoordsInRequest = $request->filled('latitude') && $request->filled('longitude');
            if ($pinRequired && $updatingDetails && !$hasCoordsInRequest && ($address->latitude === null || $address->longitude === null)) {
                return $this->sendValidationError([
                    'latitude' => ['Please pin your delivery location on the map.'],
                    'longitude' => ['Please pin your delivery location on the map.'],
                ], 'Please pin your delivery location on the map.');
            }

            // If setting as default, unset other defaults
            if ($request->boolean('is_default')) {
                Address::where('user_id', $user->id)
                    ->where('id', '!=', $id)
                    ->update(['is_default' => false]);
            }

            $payload = $request->only([
                'type', 'street', 'city', 'province', 'postal_code', 'latitude', 'longitude', 'landmark', 'is_default'
            ]);
            if (array_key_exists('landmark', $payload)) {
                $payload['landmark'] = is_string($payload['landmark']) && trim($payload['landmark']) !== ''
                    ? trim($payload['landmark'])
                    : null;
            }
            if (array_key_exists('latitude', $payload) && $payload['latitude'] !== null) {
                $payload['latitude'] = (float) $payload['latitude'];
            }
            if (array_key_exists('longitude', $payload) && $payload['longitude'] !== null) {
                $payload['longitude'] = (float) $payload['longitude'];
            }

            $address->update($payload);

            return $this->sendResponse($address, 'Address updated successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update address', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Delete an address
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function destroy($id)
    {
        try {
            $user = Auth::user();

            $address = Address::where('user_id', $user->id)
                ->where('id', $id)
                ->first();

            if (!$address) {
                return $this->sendError('Address not found', 404);
            }

            $wasDefault = $address->is_default;
            $address->delete();

            // If deleted address was default, set another as default
            if ($wasDefault) {
                $newDefault = Address::where('user_id', $user->id)->first();
                if ($newDefault) {
                    $newDefault->update(['is_default' => true]);
                }
            }

            return $this->sendResponse(null, 'Address deleted successfully');

        } catch (\Exception $e) {
            return $this->sendError('Failed to delete address', 500, ['error' => $e->getMessage()]);
        }
    }
}
