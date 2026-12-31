<?php

namespace App\Http\Controllers\Api;

use App\Models\User;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Http\Middleware\CacheResponse;
use App\Services\AuditLogService;
use App\Services\BestSellerService;
use App\Services\EmployeeRoleSyncService;
use App\Services\OrderStockService;
use App\Events\OrderStatusUpdated;
use App\Notifications\OrderStatusNotification;
use App\Http\Controllers\Api\V1\Traits\CacheTaggingTrait;
use App\Http\Requests\GetUsersRequest;
use App\Http\Requests\GetAllOrdersRequest;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Role;

class AdminController extends BaseController
{
    use CacheTaggingTrait;
    /**
     * Get all users with pagination and filters
     *
     * @param GetUsersRequest $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getUsers(GetUsersRequest $request)
    {
        try {
            $query = User::with(['roles', 'arbiterPass', 'customerProfile']);

            // Include trashed users if filtering by inactive, otherwise only active
            if ($request->has('status') && $request->input('status') === 'inactive') {
                $query->onlyTrashed();
            } else {
                $query->whereNull('deleted_at');
            }

            // Filter by role
            if ($request->has('role')) {
                $roleName = $request->input('role');
                $query->whereHas('roles', function ($q) use ($roleName) {
                    $q->where('name', $roleName);
                });
            }

            // Search by name or email
            if ($request->has('search')) {
                $search = $request->input('search');
                $query->where(function($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                      ->orWhere('email', 'like', "%{$search}%");
                });
            }

            // Sort - uses validated sort_by and sort_order
            $sortBy = $request->validated('sort_by', 'created_at');
            $sortOrder = $request->validated('sort_order', 'desc');
            $query->orderBy($sortBy, $sortOrder);

            $users = $query->paginate($request->validated('per_page', 15));

            // Add status to each user
            $users->getCollection()->transform(function ($user) {
                $user->status = $user->trashed() ? 'inactive' : 'active';
                return $user;
            });

            return $this->sendResponse($users, 'Users retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve users', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get single user details
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function getUser($id)
    {
        try {
            $user = User::with([
                'roles',
                'customerProfile',
                'orders' => function ($query) {
                    $query->with(['orderItems.product:id,name,price'])
                          ->orderBy('created_at', 'desc')
                          ->limit(10); // Limit to prevent loading too many orders
                }
            ])->findOrFail($id);

            return $this->sendResponse($user, 'User details retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('User not found', 404, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Create new user
     *
     * @param Request $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function createUser(Request $request)
    {
        try {
            $request->validate([
                'name' => 'required|string|max:255',
                'email' => 'required|email|unique:users,email',
                'password' => ['required', 'string', 'min:8', 'regex:/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/'],
                'role' => 'required|in:customer,barista,kitchen-staff,workforce-manager,admin,super-admin',
            ], [
                'password.regex' => 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.',
            ]);

            /** @var User $actor */
            $actor = Auth::user();
            if ($request->input('role') === 'super-admin' && !$actor->hasRole('super-admin')) {
                return $this->sendForbidden('Only a super-admin can assign the super-admin role.');
            }

            $user = User::create([
                'name' => $request->input('name'),
                'email' => $request->input('email'),
                'password' => Hash::make($request->input('password')),
            ]);

            // Assign role
            $user->assignRole($request->input('role'));
            app(EmployeeRoleSyncService::class)->syncUser($user);

            return $this->sendResponse($user->load('roles'), 'User created successfully', 201);

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to create user', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update user
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateUser(Request $request, $id)
    {
        try {
            $request->validate([
                'name' => 'sometimes|string|max:255',
                'email' => 'sometimes|email|unique:users,email,' . $id,
                'password' => ['sometimes', 'string', 'min:8', 'regex:/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/'],
                'role' => 'sometimes|in:customer,barista,kitchen-staff,workforce-manager,admin,super-admin',
            ], [
                'password.regex' => 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.',
            ]);

            /** @var User $actor */
            $actor = Auth::user();
            $user = User::findOrFail($id);

            if ($user->hasRole('super-admin') && !$actor->hasRole('super-admin')) {
                return $this->sendForbidden('Only a super-admin can modify a super-admin account.');
            }

            if ($request->input('role') === 'super-admin' && !$actor->hasRole('super-admin')) {
                return $this->sendForbidden('Only a super-admin can assign the super-admin role.');
            }

            if ($request->has('role') && $user->id === $actor->id && !$user->hasRole($request->input('role'))) {
                return $this->sendForbidden('You cannot change your own role.');
            }

            if (
                $user->hasRole('super-admin')
                && $request->has('role')
                && $request->input('role') !== 'super-admin'
                && User::role('super-admin')->whereNull('deleted_at')->count() <= 1
            ) {
                return $this->sendError('Cannot demote the last active super-admin account.', 422);
            }

            $passwordChanged = $request->has('password');
            $previousRoles = $user->getRoleNames()->sort()->values()->all();

            // Update basic info
            if ($request->has('name')) {
                $user->name = $request->input('name');
            }

            if ($request->has('email')) {
                $user->email = $request->input('email');
            }

            if ($passwordChanged) {
                $user->password = Hash::make($request->input('password'));
            }

            $user->save();

            // Update role if provided
            $roleChanged = false;
            if ($request->has('role')) {
                $newRole = $request->input('role');
                $user->syncRoles([$newRole]);
                $roleChanged = $previousRoles !== [$newRole];
            }

            app(EmployeeRoleSyncService::class)->syncUser($user);

            // Revoke active Sanctum tokens when credentials or role change
            if ($passwordChanged || ($roleChanged && $user->id !== $actor->id)) {
                $user->tokens()->delete();
            }

            $newRoles = $user->getRoleNames()->sort()->values()->all();
            app(AuditLogService::class)->record(
                $roleChanged ? 'authorization' : 'data_change',
                $roleChanged ? 'user_role_changed' : ($passwordChanged ? 'user_password_reset' : 'user_updated'),
                $roleChanged
                    ? "Changed role for {$user->email} from [" . implode(', ', $previousRoles) . "] to [" . implode(', ', $newRoles) . "]"
                    : ($passwordChanged ? "Reset password for {$user->email}" : "Updated profile for {$user->email}"),
                $request,
                $actor,
                User::class,
                $user->id,
                array_filter([
                    'target_email' => $user->email,
                    'previous_roles' => $roleChanged ? $previousRoles : null,
                    'new_roles' => $roleChanged ? $newRoles : null,
                    'password_changed' => $passwordChanged ?: null,
                ], static fn ($v) => $v !== null),
                ($roleChanged || $passwordChanged) ? 'warning' : 'info'
            );

            return $this->sendResponse($user->load('roles'), 'User updated successfully');

        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (\Exception $e) {
            return $this->sendError('Failed to update user', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Deactivate user (soft delete)
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function deactivateUser($id)
    {
        try {
            /** @var User $actor */
            $actor = Auth::user();
            $user = User::findOrFail($id);

            // Prevent self-deactivation
            if ($user->id === $actor->id) {
                return $this->sendError('Cannot deactivate your own account', 403);
            }

            if ($user->hasRole('super-admin') && !$actor->hasRole('super-admin')) {
                return $this->sendForbidden('Only a super-admin can deactivate a super-admin account.');
            }

            if ($user->hasRole('super-admin') && User::role('super-admin')->whereNull('deleted_at')->count() <= 1) {
                return $this->sendError('Cannot deactivate the last active super-admin account.', 422);
            }

            // Revoke all active Sanctum tokens on deactivation
            $user->tokens()->delete();
            $user->delete();
            app(EmployeeRoleSyncService::class)->syncUser($user);

            app(AuditLogService::class)->record(
                'authorization',
                'user_deactivated',
                "Deactivated account {$user->email} and revoked active sessions",
                request(),
                $actor,
                User::class,
                $user->id,
                ['target_email' => $user->email],
                'warning'
            );

            return $this->sendResponse(null, 'User deactivated successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to deactivate user', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Reactivate user
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function reactivateUser($id)
    {
        try {
            /** @var User $actor */
            $actor = Auth::user();
            $user = User::withTrashed()->findOrFail($id);

            if ($user->hasRole('super-admin') && !$actor->hasRole('super-admin')) {
                return $this->sendForbidden('Only a super-admin can reactivate a super-admin account.');
            }

            $user->restore();
            app(EmployeeRoleSyncService::class)->syncUser($user);

            app(AuditLogService::class)->record(
                'authorization',
                'user_reactivated',
                "Reactivated account {$user->email}",
                request(),
                $actor,
                User::class,
                $user->id,
                ['target_email' => $user->email],
                'info'
            );

            return $this->sendResponse($user, 'User reactivated successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to reactivate user', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get user statistics
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getUserStatistics()
    {
        try {
            // Single query for user counts (active/total/trashed)
            $userCounts = DB::selectOne("
                SELECT
                    COUNT(*) as total_users,
                    SUM(CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END) as active_users,
                    SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) as inactive_users,
                    SUM(CASE WHEN deleted_at IS NULL AND DATE(created_at) = ? THEN 1 ELSE 0 END) as new_users_today,
                    SUM(CASE WHEN deleted_at IS NULL AND created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) as new_users_this_week,
                    SUM(CASE WHEN deleted_at IS NULL AND MONTH(created_at) = ? AND YEAR(created_at) = ? THEN 1 ELSE 0 END) as new_users_this_month
                FROM users
            ", [
                today()->toDateString(),
                now()->startOfWeek()->toDateTimeString(),
                now()->endOfWeek()->toDateTimeString(),
                now()->month,
                now()->year,
            ]);

            // Single query for all role counts
            $roleCounts = DB::table('model_has_roles')
                ->join('roles', 'model_has_roles.role_id', '=', 'roles.id')
                ->join('users', 'model_has_roles.model_id', '=', 'users.id')
                ->whereNull('users.deleted_at')
                ->whereIn('roles.name', ['customer', 'barista', 'kitchen-staff', 'workforce-manager', 'admin', 'super-admin'])
                ->selectRaw('roles.name, COUNT(*) as count')
                ->groupBy('roles.name')
                ->pluck('count', 'name');

            $stats = [
                'total_users'   => (int) $userCounts->total_users,
                'active_users'  => (int) $userCounts->active_users,
                'inactive_users'=> (int) $userCounts->inactive_users,
                'by_role' => [
                    'customers'         => (int) ($roleCounts['customer'] ?? 0),
                    'baristas'          => (int) ($roleCounts['barista'] ?? 0),
                    'kitchen_staff'     => (int) ($roleCounts['kitchen-staff'] ?? 0),
                    'workforce_managers'=> (int) ($roleCounts['workforce-manager'] ?? 0),
                    'managers'          => (int) ($roleCounts['workforce-manager'] ?? 0),
                    'admins'            => (int) (($roleCounts['admin'] ?? 0) + ($roleCounts['super-admin'] ?? 0)),
                ],
                'new_users_today'      => (int) $userCounts->new_users_today,
                'new_users_this_week'  => (int) $userCounts->new_users_this_week,
                'new_users_this_month' => (int) $userCounts->new_users_this_month,
            ];

            return $this->sendResponse($stats, 'User statistics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve statistics', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get all orders (Admin access)
     *
     * @param GetAllOrdersRequest $request
     * @return \Illuminate\Http\JsonResponse
     */
    public function getAllOrders(GetAllOrdersRequest $request)
    {
        try {
            $query = Order::with(['user.arbiterPass', 'user.customerProfile', 'orderItems.product', 'deliveryAddress']);

            // Filter by status
            if ($request->has('status')) {
                $query->where('status', $request->input('status'));
            }

            // Filter by payment status
            if ($request->has('payment_status')) {
                $query->where('payment_status', $request->input('payment_status'));
            }

            // Filter by order type
            if ($request->has('order_type')) {
                $query->where('order_type', $request->input('order_type'));
            }

            // Filter VIP (Arbiter Pass) transactions
            if ($request->boolean('vip')) {
                $query->where(function ($q) {
                    $q->whereNotNull('arbiter_pass_id')
                        ->orWhereNotNull('arbiter_pass_number')
                        ->orWhere('discount_type', 'arbiter_pass');
                });
            }

            // Search by order number, pass number, or customer name
            if ($request->has('search')) {
                $search = $request->input('search');
                $query->where(function($q) use ($search) {
                    $q->where('order_number', 'like', "%{$search}%")
                      ->orWhere('arbiter_pass_number', 'like', "%{$search}%")
                      ->orWhereHas('user', function($userQuery) use ($search) {
                          $userQuery->where('name', 'like', "%{$search}%")
                                    ->orWhere('email', 'like', "%{$search}%");
                      });
                });
            }

            // Date range filter
            if ($request->has('start_date')) {
                $query->whereDate('created_at', '>=', $request->input('start_date'));
            }
            if ($request->has('end_date')) {
                $query->whereDate('created_at', '<=', $request->input('end_date'));
            }

            // Sort - uses validated sort_by and sort_order
            $sortBy = $request->validated('sort_by', 'created_at');
            $sortOrder = $request->validated('sort_order', 'desc');
            $query->orderBy($sortBy, $sortOrder);

            $orders = $query->paginate($request->validated('per_page', 15));

            return $this->sendResponse($orders, 'Orders retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve orders', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get order details (Admin access)
     *
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function getOrderDetails($id)
    {
        try {
            $order = Order::with(['user.arbiterPass', 'user.customerProfile', 'orderItems.product', 'deliveryAddress'])
                ->findOrFail($id);

            return $this->sendResponse($order, 'Order details retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Order not found', 404, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update order status (Admin access)
     *
     * @param Request $request
     * @param int $id
     * @return \Illuminate\Http\JsonResponse
     */
    public function updateOrderStatus(Request $request, $id)
    {
        try {
            $validator = Validator::make($request->all(), [
                'status' => 'required|in:pending,confirmed,preparing,ready,completed,cancelled',
            ]);

            if ($validator->fails()) {
                return $this->sendValidationError($validator->errors()->toArray());
            }

            $newStatus = (string) $request->input('status');

            [$order, $oldStatus] = DB::transaction(function () use ($id, $newStatus) {
                $order = Order::where('id', $id)->lockForUpdate()->firstOrFail();
                $oldStatus = $order->status;

                $order->status = $newStatus;

                // Set completed_at timestamp when status is completed or cancelled
                if ($newStatus === 'completed' && $oldStatus !== 'completed') {
                    $order->completed_at = now();
                    if (!in_array($order->payment_status, ['paid', 'refunded'], true)) {
                        $order->payment_status = 'paid';
                        Payment::where('order_id', $order->id)
                            ->where('status', 'pending')
                            ->update(['status' => 'paid', 'paid_at' => now()]);
                    }
                } elseif ($newStatus === 'cancelled' && !$order->completed_at) {
                    $order->completed_at = now();
                }

                // Set prepared_at timestamp when status is ready
                if ($newStatus === 'ready' && $oldStatus !== 'ready') {
                    $order->prepared_at = now();
                }

                $order->save();

                if ($newStatus === 'cancelled' && $oldStatus !== 'cancelled') {
                    app(OrderStockService::class)->restoreStock($order);
                }

                return [$order, $oldStatus];
            });

            // Create status history entry (store as JSON in a note or just log it)
            $statusHistory = [
                'from' => $oldStatus,
                'to' => $newStatus,
                'timestamp' => now()->toIso8601String(),
                'updated_by' => Auth::user()?->name ?? 'Admin'
            ];

            Log::info('Order status changed', $statusHistory);

            $this->clearTaggedCache(['orders']);
            BestSellerService::invalidate();
            CacheResponse::invalidate();

            app(AuditLogService::class)->record(
                'data_change',
                'order_status_updated',
                "Order {$order->order_number} status changed from {$oldStatus} to {$newStatus}",
                $request,
                Auth::user(),
                Order::class,
                $order->id,
                [
                    'order_number' => $order->order_number,
                    'from' => $oldStatus,
                    'to' => $newStatus,
                ],
                $newStatus === 'cancelled' ? 'warning' : 'info'
            );

            // Broadcast real-time event and send notification to customer
            try {
                event(new OrderStatusUpdated($order, $oldStatus, $newStatus, Auth::user()));

                if ($order->user) {
                    $notifType = match ($newStatus) {
                        'preparing' => 'status_update',
                        'ready'     => 'order_ready',
                        'completed' => 'order_completed',
                        'cancelled' => 'order_cancelled',
                        default     => 'status_update',
                    };
                    $order->user->notify(new OrderStatusNotification($order, $notifType));
                }
            } catch (\Throwable $notifyError) {
                Log::warning('Order status notification failed', [
                    'order_id' => $order->id,
                    'error' => $notifyError->getMessage(),
                ]);
            }

            return $this->sendResponse($order->load(['user', 'orderItems.product']), 'Order status updated successfully');
        } catch (\Illuminate\Validation\ValidationException $e) {
            return $this->sendValidationError($e->errors());
        } catch (ModelNotFoundException) {
            return $this->sendNotFound('Order not found');
        } catch (\Throwable $e) {
            return $this->sendError('Failed to update order status', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get dashboard statistics
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function getDashboardStats()
    {
        try {
            // Exclude parked HOLD-% POS drafts and cancelled orders from live store totals
            $settledSql = Order::settledSalesSql();
            $orderStats = Order::where('order_number', 'not like', 'HOLD-%')
                ->where('status', '!=', 'cancelled')
                ->selectRaw("
                    COUNT(*) as total_orders,
                    SUM(CASE WHEN {$settledSql} THEN total_amount ELSE 0 END) as total_revenue
                ")
                ->first();

            $stats = [
                'totalOrders' => (int) $orderStats->total_orders,
                'totalUsers' => User::count(),
                'totalProducts' => Product::count(),
                'totalRevenue' => (float) ($orderStats->total_revenue ?? 0),
            ];

            // Get recent orders (excluding parked HOLD-% drafts)
            $recentOrders = Order::with(['user', 'orderItems'])
                ->where('order_number', 'not like', 'HOLD-%')
                ->orderBy('created_at', 'desc')
                ->limit(10)
                ->get();

            $data = [
                'stats' => $stats,
                'recentOrders' => $recentOrders,
            ];

            return $this->sendResponse($data, 'Dashboard statistics retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve dashboard statistics', 500, ['error' => $e->getMessage()]);
        }
    }
}
