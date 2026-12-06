<?php

namespace App\Http\Controllers\Api;

use App\Models\Order;
use App\Models\User;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use App\Http\Requests\AddFavoriteRequest;
use App\Http\Requests\ChangePasswordRequest;
use App\Http\Requests\DeactivateAccountRequest;
use App\Http\Requests\UpdateCustomerProfileRequest;
use App\Http\Requests\UpdateNotificationPreferencesRequest;
use App\Http\Requests\UpdateProfileRequest;
use App\Http\Requests\UpdateTastePreferencesRequest;
use App\Http\Requests\UploadProfilePictureRequest;

class CustomerController extends BaseController
{
    /**
     * Get customer dashboard data
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function dashboard()
    {
        try {
            /** @var User $user */
            /** @var User $user */
            $user = Auth::user();

            // Single query for all customer statistics instead of 4 separate queries
            $stats = Order::where('user_id', $user->id)
                ->selectRaw("
                    COUNT(*) as total_orders,
                    SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_orders,
                    SUM(CASE WHEN status IN ('pending','confirmed','preparing','ready') THEN 1 ELSE 0 END) as active_orders,
                    COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as total_spent
                ")
                ->first();

            $activeStatuses = ['pending', 'confirmed', 'preparing', 'ready'];

            // Get recent orders
            $recentOrders = Order::where('user_id', $user->id)
                ->with(['orderItems.product'])
                ->orderBy('created_at', 'desc')
                ->limit(5)
                ->get();

            // Get active order (most recent in-progress order)
            $activeOrder = Order::where('user_id', $user->id)
                ->whereIn('status', $activeStatuses)
                ->with(['orderItems.product'])
                ->latest()
                ->first();

            $dashboardData = [
                'statistics' => [
                    'total_orders' => (int) $stats->total_orders,
                    'completed_orders' => (int) $stats->completed_orders,
                    'active_orders' => (int) $stats->active_orders,
                    'total_spent' => round((float) $stats->total_spent, 2),
                ],
                'recent_orders' => $recentOrders,
                'active_order' => $activeOrder,
                'user' => [
                    'name' => $user->name,
                    'email' => $user->email,
                    'member_since' => $user->created_at->format('F Y'),
                ],
            ];

            return $this->sendResponse($dashboardData, 'Dashboard data retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve dashboard data', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get customer profile
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getProfile()
    {
        try {
            /** @var User $user */
            /** @var User $user */
            $user = Auth::user();
            $profile = $user->customerProfile;

            $profileData = [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $profile->phone ?? null,
                'birthday' => $profile->birthday ?? null,
                'address' => $profile->address ?? null,
                'taste_preferences' => $profile->taste_preferences ?? null,
                'profile_picture' => $profile->profile_picture ?? null,
                'created_at' => $user->created_at,
            ];

            return $this->sendResponse($profileData, 'Profile retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve profile', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update customer profile
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateProfile(UpdateProfileRequest $request)
    {
        try {
            $validated = $request->validated();

            /** @var User $user */
            /** @var User $user */
            $user = Auth::user();

            // Update user name if provided
            if ($request->has('name')) {
                $user->name = $validated['name'];
                $user->save();
            }

            // Prepare profile data (use array_key_exists so nullable fields can be cleared)
            $profileData = [];
            if (array_key_exists('phone', $validated)) $profileData['phone'] = $validated['phone'];
            if (array_key_exists('birthday', $validated)) $profileData['birthday'] = $validated['birthday'];
            if (array_key_exists('address', $validated)) $profileData['address'] = $validated['address'];

            // Merge taste_preferences with existing data to preserve nested keys
            // (notification_preferences, privacy_settings) when updating coffee prefs
            if (isset($validated['taste_preferences'])) {
                $existing = [];
                if ($profile = $user->customerProfile) {
                    $existing = $profile->taste_preferences ?? [];
                    if (is_string($existing)) {
                        $existing = json_decode($existing, true) ?? [];
                    }
                }
                $profileData['taste_preferences'] = array_merge($existing, $validated['taste_preferences']);
            }

            // Update or create customer profile only if there's data to update
            if (!empty($profileData)) {
                $user->customerProfile()->updateOrCreate(
                    ['user_id' => $user->id],
                    $profileData
                );
            }

            $user->refresh();
            $profile = $user->customerProfile;

            $responseData = [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $profile->phone ?? null,
                'birthday' => $profile->birthday ?? null,
                'address' => $profile->address ?? null,
                'taste_preferences' => $profile->taste_preferences ?? null,
                'profile_picture' => $profile->profile_picture ?? null,
            ];

            return $this->sendResponse($responseData, 'Profile updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update profile', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get customer taste profile
    /**
 * Get customer taste preferences
 /**
 * Get customer taste preferences
 *
 * @return \Illuminate\Http\JsonResponse
 */
public function getTastePreferences()
    {
        try {
            /** @var User $user */
            /** @var User $user */
            $user = Auth::user();
            $profile = $user->customerProfile;

            $tastePreferences = $profile ? ($profile->taste_preferences ?? []) : [];

            return $this->sendResponse([
                'taste_preferences' => $tastePreferences,
                'last_updated' => $profile ? $profile->updated_at : null,
            ], 'Taste preferences retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve taste preferences', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update customer taste preferences
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateTastePreferences(UpdateTastePreferencesRequest $request)
    {
        try {
            /** @var User $user */
            $user = Auth::user();
            $validated = $request->validated();
            $user->customerProfile()->updateOrCreate(
                ['user_id' => $user->id],
                ['taste_preferences' => $validated['taste_profile']]
            );

            return $this->sendResponse([
                'taste_preferences' => $request->validated('taste_profile'),
                'updated_at' => now(),
            ], 'Taste preferences updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update taste preferences', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get customer order analytics
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getOrderAnalytics()
    {
        try {
            /** @var User $user */
            $user = Auth::user();

            // Get order statistics
            $totalOrders = Order::where('user_id', $user->id)->count();
            $totalSpent = Order::where('user_id', $user->id)
                ->where('payment_status', 'paid')
                ->sum('total_amount');
            $averageOrderValue = $totalOrders > 0 ? $totalSpent / $totalOrders : 0;

            // Get favorite items (most ordered products)
            $favoriteItems = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id')
                ->join('products', 'order_items.product_id', '=', 'products.id')
                ->where('orders.user_id', $user->id)
                ->select(
                    'products.id',
                    'products.name',
                    'products.image_url',
                    DB::raw('SUM(order_items.quantity) as total_quantity'),
                    DB::raw('COUNT(DISTINCT orders.id) as order_count')
                )
                ->groupBy('products.id', 'products.name', 'products.image_url')
                ->orderBy('total_quantity', 'desc')
                ->limit(5)
                ->get();

            // Get most ordered category
            $mostOrderedCategory = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id')
                ->join('products', 'order_items.product_id', '=', 'products.id')
                ->join('categories', 'products.category_id', '=', 'categories.id')
                ->where('orders.user_id', $user->id)
                ->select(
                    'categories.id',
                    'categories.name',
                    DB::raw('COUNT(order_items.id) as item_count')
                )
                ->groupBy('categories.id', 'categories.name')
                ->orderBy('item_count', 'desc')
                ->first();

            // Get monthly order frequency
            $orderFrequency = DB::table('orders')
                ->where('user_id', $user->id)
                ->select(
                    DB::raw('DATE_FORMAT(created_at, "%Y-%m") as month'),
                    DB::raw('COUNT(*) as order_count')
                )
                ->groupBy('month')
                ->orderBy('month', 'desc')
                ->limit(12)
                ->get();

            return $this->sendResponse([
                'total_orders' => $totalOrders,
                'total_spent' => round($totalSpent, 2),
                'average_order_value' => round($averageOrderValue, 2),
                'favorite_items' => $favoriteItems,
                'most_ordered_category' => $mostOrderedCategory,
                'order_frequency' => $orderFrequency,
            ], 'Order analytics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve analytics', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Upload profile picture
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function uploadProfilePicture(UploadProfilePictureRequest $request)
    {
        try {
            $request->validate([
                'profile_picture' => 'required|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
            ]);

            /** @var User $user */
            $user = Auth::user();

            // Handle image upload
            if ($request->hasFile('profile_picture')) {
                $image = $request->file('profile_picture');
                $imageName = 'profile_' . $user->id . '_' . time() . '.' . $image->getClientOriginalExtension();
                $imagePath = $image->storeAs('profiles', $imageName, 'public');

                $profilePictureUrl = '/storage/' . $imagePath;

                // Update profile picture
                $user->customerProfile()->updateOrCreate(
                    ['user_id' => $user->id],
                    ['profile_picture' => $profilePictureUrl]
                );

                return $this->sendResponse([
                    'profile_picture' => $profilePictureUrl
                ], 'Profile picture uploaded successfully');
            }

            return $this->sendError('No file uploaded', 400);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to upload profile picture', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update notification preferences
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateNotificationPreferences(UpdateNotificationPreferencesRequest $request)
    {
        try {
            $request->validate([
                'email_notifications' => 'boolean',
                'sms_notifications' => 'boolean',
                'order_updates' => 'boolean',
                'promotional_offers' => 'boolean',
            ]);

            /** @var User $user */
            $user = Auth::user();

            $preferences = $request->validated();

            // Get current taste preferences
            $profile = $user->customerProfile;
            $tastePreferences = $profile ? ($profile->taste_preferences ?? []) : [];

            // Merge notification preferences with taste preferences
            $tastePreferences['notification_preferences'] = $preferences;

            $user->customerProfile()->updateOrCreate(
                ['user_id' => $user->id],
                ['taste_preferences' => $tastePreferences]
            );

            return $this->sendResponse($preferences, 'Notification preferences updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update notification preferences', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get user's favorite products
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getFavorites()
    {
        try {
            /** @var User $user */
            $user = Auth::user();

            // Get favorite products with full product details
            $favorites = DB::table('customer_favorites')
                ->join('products', 'customer_favorites.product_id', '=', 'products.id')
                ->leftJoin('categories', 'products.category_id', '=', 'categories.id')
                ->where('customer_favorites.user_id', $user->id)
                ->where('products.is_available', true)
                ->select(
                    'customer_favorites.id as favorite_id',
                    'products.id',
                    'products.name',
                    'products.description',
                    'products.price',
                    'products.image_url',
                    'products.category_id',
                    'categories.name as category_name',
                    'customer_favorites.created_at as favorited_at'
                )
                ->orderBy('customer_favorites.created_at', 'desc')
                ->get();

            // Format favorites to match frontend expectations
            $formattedFavorites = $favorites->map(function ($favorite) {
                return [
                    'id' => $favorite->favorite_id,
                    'product' => [
                        'id' => $favorite->id,
                        'name' => $favorite->name,
                        'description' => $favorite->description,
                        'price' => $favorite->price,
                        'image_url' => $favorite->image_url,
                        'category_id' => $favorite->category_id,
                        'category_name' => $favorite->category_name,
                    ],
                    'added_at' => $favorite->favorited_at,
                ];
            });

            return $this->sendResponse($formattedFavorites, 'Favorites retrieved successfully');

        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve favorites', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Add product to favorites
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function addFavorite(AddFavoriteRequest $request)
    {
        try {
            /** @var User $user */
            $user = Auth::user();
            $productId = $request->validated('product_id');

            // Check if product exists and is available
            $product = Product::where('id', $productId)
                ->where('is_available', true)
                ->first();

            if (!$product) {
                return $this->sendError('Product not found or unavailable', 404);
            }

            // Check if already favorited
            $exists = DB::table('customer_favorites')
                ->where('user_id', $user->id)
                ->where('product_id', $productId)
                ->exists();

            if ($exists) {
                return $this->sendError('Product already in favorites', 409);
            }

            // Add to favorites
            DB::table('customer_favorites')->insert([
                'user_id' => $user->id,
                'product_id' => $productId,
                'created_at' => now(),
                'updated_at' => now()
            ]);

            return $this->sendResponse([
                'product_id' => $productId,
                'is_favorited' => true
            ], 'Product added to favorites');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to add favorite', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Remove product from favorites
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function removeFavorite($id)
    {
        try {
            /** @var User $user */
            $user = Auth::user();

            $deleted = DB::table('customer_favorites')
                ->where('user_id', $user->id)
                ->where('product_id', $id)
                ->delete();

            if ($deleted === 0) {
                return $this->sendError('Favorite not found', 404);
            }

            return $this->sendResponse([
                'product_id' => (int) $id,
                'is_favorited' => false
            ], 'Product removed from favorites');

        } catch (\Exception $e) {
            return $this->sendError('Failed to remove favorite', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Change customer password
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function changePassword(ChangePasswordRequest $request)
    {
        try {
            /** @var User $user */
            $user = Auth::user();

            if (!Hash::check($request->validated('current_password'), $user->password)) {
                return $this->sendError('Current password is incorrect', 400);
            }

            $newPassword = $request->validated('password');
            if ($user->passwordIsInHistory($newPassword)) {
                return $this->sendValidationError([
                    'password' => ['You cannot reuse one of your recent passwords.'],
                ]);
            }

            $hashed = Hash::make($newPassword);
            $user->password = $hashed;
            $user->save();
            $user->addPasswordToHistory($hashed);

            return $this->sendResponse(null, 'Password changed successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to change password', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Deactivate customer account
     *
     * @param \Illuminate\Http\Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function deactivateAccount(DeactivateAccountRequest $request)
    {
        try {
            /** @var User $user */
            $user = Auth::user();

            // Verify password
            if (!Hash::check($request->validated('password'), $user->password)) {
                return $this->sendError('Invalid password', 400);
            }

            // Soft delete the user account
            $user->update([
                'email' => 'deactivated_' . time() . '_' . $user->email,
            ]);

            // Revoke all tokens for this user (Sanctum)
            $user->tokens()->delete();
            $user->delete();

            return $this->sendResponse(null, 'Account deactivated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to deactivate account', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get customer rewards and loyalty points
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function rewards()
    {
            try {
                /** @var User $user */
                $user = Auth::user();

                // Calculate loyalty points based on order history
                // 10 points per $1 spent (can be adjusted)
                $pointsPerDollar = 10;
                $totalSpent = Order::where('user_id', $user->id)
                    ->where('payment_status', 'paid')
                    ->sum('total_amount');
                $earnedPoints = floor((float) $totalSpent * $pointsPerDollar);
                $profilePrefs = $user->customerProfile?->taste_preferences ?? [];
                if (is_string($profilePrefs)) {
                    $profilePrefs = json_decode($profilePrefs, true) ?? [];
                }
                $redeemedPoints = (int) ($profilePrefs['redeemed_points'] ?? 0);
                $currentPoints = max(0, (int) ($earnedPoints - $redeemedPoints));

                // Define loyalty tiers
                $tiers = [
                    ['name' => 'Bronze', 'min' => 0, 'max' => 499, 'percent' => 0],
                    ['name' => 'Silver', 'min' => 500, 'max' => 1499, 'percent' => 20],
                    ['name' => 'Gold', 'min' => 1500, 'max' => 2999, 'percent' => 50],
                    ['name' => 'Platinum', 'min' => 3000, 'max' => null, 'percent' => 80], // No max for highest tier
                ];

                // Calculate progress to next tier
                $currentTier = null;
                $nextTier = null;
                $pointsToNextTier = 0;
                $progressPercent = 0;

                foreach ($tiers as $index => $tier) {
                    $tierMax = $tier['max'] ?? PHP_INT_MAX; // Use large number for unlimited tier
                    if ($currentPoints >= $tier['min'] && $currentPoints <= $tierMax) {
                        $currentTier = $tier;
                        // Check if there's a next tier
                        if (isset($tiers[$index + 1])) {
                            $nextTier = $tiers[$index + 1];
                            $tierRange = $nextTier['min'] - $tier['min'];
                            $progressInTier = $currentPoints - $tier['min'];
                            $progressPercent = ($progressInTier / $tierRange) * 100;
                            $pointsToNextTier = $nextTier['min'] - $currentPoints;
                        } else {
                            // Already at highest tier
                            $progressPercent = 100;
                            $pointsToNextTier = 0;
                        }
                        break;
                    }
                }

                // If no tier matched (shouldn't happen with our tiers), default to first tier
                if (!$currentTier) {
                    $currentTier = $tiers[0];
                    $nextTier = $tiers[1] ?? null;
                    $pointsToNextTier = $nextTier ? ($nextTier['min'] - $currentPoints) : 0;
                    $progressPercent = 0;
                }

                // Define available rewards
                $availableRewards = [
                    [
                        'id' => 1,
                        'name' => 'Free Cookie',
                        'description' => 'Enjoy a freshly baked cookie on us',
                        'points' => 100,
                        'image_url' => null, // Could be added later
                    ],
                    [
                        'id' => 2,
                        'name' => 'Free Pastry',
                        'description' => 'Choose any pastry from our display case',
                        'points' => 250,
                        'image_url' => null,
                    ],
                    [
                        'id' => 3,
                        'name' => 'Free Coffee',
                        'description' => 'Any regular coffee beverage (up to 16oz)',
                        'points' => 500,
                        'image_url' => null,
                    ],
                    [
                        'id' => 4,
                        'name' => 'Free Breakfast Sandwich',
                        'description' => 'Your choice of breakfast sandwich',
                        'points' => 1000,
                        'image_url' => null,
                    ],
                    [
                        'id' => 5,
                        'name' => 'Free Lunch',
                        'description' => 'Any sandwich or salad with drink',
                        'points' => 2000,
                        'image_url' => null,
                    ],
                ];

                // Filter to only show rewards the user can afford
                $affordableRewards = array_values(array_filter($availableRewards, fn($reward) => $currentPoints >= $reward['points']));

                // Calculate expiring points (simplified: points from orders older than 10 months)
                // In a real implementation, you'd track points expiration per transaction
                $expiringPoints = [];
                $tenMonthsAgo = now()->subMonths(10);
                $oldOrders = Order::where('user_id', $user->id)
                    ->where('payment_status', 'paid')
                    ->where('created_at', '<', $tenMonthsAgo)
                    ->get();

                if (!$oldOrders->isEmpty()) {
                    // Group expiring points by month for simplicity
                    $expiringByMonth = $oldOrders->groupBy(function ($order) {
                        return $order->created_at->format('Y-m');
                    })->map(function ($orders, $month) use ($pointsPerDollar) {
                        $points = floor((float) $orders->sum('total_amount') * $pointsPerDollar);
                        return [
                            'points' => $points,
                            'expiresAt' => now()->addMonths(2)->format('Y-m-01'),
                        ];
                    })->toArray();

                    $expiringPoints = array_values($expiringByMonth);
                }

                $expiringTotal = array_sum(array_column($expiringPoints, 'points'));

                $rewardsData = [
                    'points' => $currentPoints,
                    'total_points' => $currentPoints,
                    'current_tier' => $currentTier['name'],
                    'tier_benefits' => "Enjoy exclusive {$currentTier['name']} member perks and priority rewards.",
                    'tiers' => array_map(function ($tier) {
                        return [
                            'name' => $tier['name'],
                            'percent' => ($tier['min'] / 3000) * 100,
                        ];
                    }, $tiers),
                    'progressPercent' => min($progressPercent, 100),
                    'progress_percentage' => round(min($progressPercent, 100)),
                    'pointsToNextTier' => max($pointsToNextTier, 0),
                    'availableRewards' => $affordableRewards,
                    'available_rewards' => array_map(fn($r) => [
                        'id' => $r['id'],
                        'title' => $r['name'],
                        'name' => $r['name'],
                        'description' => $r['description'],
                        'cost' => $r['points'],
                        'points' => $r['points'],
                        'image_url' => $r['image_url'],
                    ], $affordableRewards),
                    'expiringPoints' => $expiringPoints,
                    'points_expiring_soon' => $expiringTotal > 0 ? $expiringTotal : null,
                ];

                return $this->sendResponse($rewardsData, 'Rewards data retrieved successfully');
            } catch (\Exception $e) {
                return $this->sendError('Failed to retrieve rewards data', 500, ['error' => $e->getMessage()]);
            }
        }

    /**
     * Redeem a loyalty reward by ID.
     */
    public function redeemReward(Request $request, $id)
    {
        try {
            /** @var User $user */
            $user = Auth::user();
            $catalog = [
                1 => ['id' => 1, 'name' => 'Free Cookie', 'points' => 100],
                2 => ['id' => 2, 'name' => 'Free Pastry', 'points' => 250],
                3 => ['id' => 3, 'name' => 'Free Coffee', 'points' => 500],
                4 => ['id' => 4, 'name' => 'Free Breakfast Sandwich', 'points' => 1000],
                5 => ['id' => 5, 'name' => 'Free Lunch', 'points' => 2000],
            ];

            $reward = $catalog[(int) $id] ?? null;
            if (!$reward) {
                return $this->sendError('Reward not found', 404);
            }

            $totalSpent = Order::where('user_id', $user->id)
                ->where('payment_status', 'paid')
                ->sum('total_amount');
            $earnedPoints = (int) floor((float) $totalSpent * 10);

            $profile = $user->customerProfile;
            $prefs = $profile?->taste_preferences ?? [];
            if (is_string($prefs)) {
                $prefs = json_decode($prefs, true) ?? [];
            }
            $redeemedPoints = (int) ($prefs['redeemed_points'] ?? 0);
            $balance = max(0, $earnedPoints - $redeemedPoints);

            if ($balance < $reward['points']) {
                return $this->sendError('Insufficient loyalty points', 400);
            }

            $prefs['redeemed_points'] = $redeemedPoints + $reward['points'];
            $history = $prefs['redeemed_rewards'] ?? [];
            $history[] = [
                'reward_id' => $reward['id'],
                'name' => $reward['name'],
                'points' => $reward['points'],
                'redeemed_at' => now()->toIso8601String(),
            ];
            $prefs['redeemed_rewards'] = $history;

            $user->customerProfile()->updateOrCreate(
                ['user_id' => $user->id],
                ['taste_preferences' => $prefs]
            );

            return $this->sendResponse([
                'reward' => $reward,
                'remaining_points' => $balance - $reward['points'],
            ], 'Reward redeemed successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to redeem reward', 500, ['error' => $e->getMessage()]);
        }
    }

    public function toggleFavorite(AddFavoriteRequest $request)
    {
        try {
            $user = Auth::user();

            if (!$user) {
                return response()->json([
                    'success' => false,
                    'message' => 'Authentication required'
                ], 401);
            }

            $productId = $request->validated('product_id');

            // Check if product exists and is available
            $product = Product::where('id', $productId)
                ->where('is_available', true)
                ->first();

            if (!$product) {
                return response()->json([
                    'success' => false,
                    'message' => 'Product not found or unavailable'
                ], 404);
            }

            // Check if already favorited
            $exists = DB::table('customer_favorites')
                ->where('user_id', $user->id)
                ->where('product_id', $productId)
                ->exists();

            if ($exists) {
                // Remove from favorites
                DB::table('customer_favorites')
                    ->where('user_id', $user->id)
                    ->where('product_id', $productId)
                    ->delete();

                return response()->json([
                    'success' => true,
                    'message' => 'Product removed from favorites',
                    'data' => [
                        'product_id' => $productId,
                        'is_favorited' => false
                    ]
                ]);
            } else {
                // Add to favorites
                DB::table('customer_favorites')->insert([
                    'user_id' => $user->id,
                    'product_id' => $productId,
                    'created_at' => \Carbon\Carbon::now(),
                    'updated_at' => \Carbon\Carbon::now()
                ]);

                return response()->json([
                    'success' => true,
                    'message' => 'Product added to favorites',
                    'data' => [
                        'product_id' => $productId,
                        'is_favorited' => true
                    ]
                ]);
            }

        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to toggle favorite',
                'error' => $e->getMessage()
            ], 500);
        }
    }
}
