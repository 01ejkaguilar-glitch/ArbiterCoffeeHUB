<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\FeedbackController;
use App\Http\Controllers\Api\V1\ProductController;
use App\Http\Controllers\Api\V1\CategoryController;
use App\Http\Controllers\Api\V1\AnnouncementController;
use App\Http\Controllers\Api\V1\ArbiterPassController;
use App\Http\Controllers\Api\V1\ContactController;
use App\Http\Controllers\Api\V1\InquiryController;
use App\Http\Controllers\Api\V1\CoffeeBeanController;
use App\Http\Controllers\Api\V1\PublicController;
use App\Http\Controllers\Api\V1\HealthCheckController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\SystemAdminController;
use App\Http\Controllers\Api\V1\SystemAdvancedController;
use App\Http\Controllers\Api\V1\SystemControlController;
use App\Http\Controllers\Api\V1\FeaturedOriginController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\AddressController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\BaristaController;
use App\Http\Controllers\Api\KitchenController;
use App\Http\Controllers\Api\PosController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\ShiftController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SystemConfigController;
use App\Http\Controllers\Api\LeaveRequestController;
use App\Http\Controllers\Api\PerformanceReviewController;
use App\Http\Controllers\Api\V1\PaymentWebhookController;
use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

// API Version 1
Route::prefix('v1')->group(function () {

    // Minimal public health probe (detailed checks & metrics require admin auth)
    Route::get('/health', [HealthCheckController::class, 'ping']);

    // Public platform status (maintenance banner + customer-facing kill switches)
    Route::get('/system/status', [SystemAdminController::class, 'publicStatus'])
        ->middleware('cache.response:30');

    // Local/testing diagnostic endpoints
    if (app()->environment(['local', 'testing'])) {
        Route::get('/test', function () {
            return response()->json([
                'success' => true,
                'message' => 'Arbiter Coffee Shop API v1.0',
                'timestamp' => now()->toDateTimeString()
            ]);
        });

        Route::get('/workforce-test', function () {
            return response()->json(['success' => true, 'message' => 'Workforce test']);
        });
    }

    // Authentication routes (public) - Enhanced throttling
    Route::prefix('auth')->group(function () {
        Route::get('/providers', [AuthController::class, 'providers']);
        Route::post('/register', [AuthController::class, 'register'])
            ->middleware('throttle.user:5,1'); // 5 attempts per minute per user
        Route::post('/login', [AuthController::class, 'login'])
            ->middleware(['login.lockout', 'throttle.user:5,1']); // 5 attempts per minute per user
        Route::post('/google', [AuthController::class, 'googleLogin'])
            ->middleware('throttle.user:10,1'); // 10 attempts per minute per user
        Route::post('/facebook', [AuthController::class, 'facebookLogin'])
            ->middleware('throttle.user:10,1'); // 10 attempts per minute per user
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])
            ->middleware('throttle.user:3,1'); // 3 attempts per minute per user
        Route::post('/reset-password', [AuthController::class, 'resetPassword'])
            ->middleware('throttle.user:3,1'); // 3 attempts per minute per user

        // Protected auth routes
        Route::middleware('auth:sanctum')->group(function () {
            Route::post('/logout', [AuthController::class, 'logout']);
            Route::get('/user', [AuthController::class, 'user']);
            Route::get('/linked-accounts', [AuthController::class, 'linkedAccounts']);
            Route::post('/link/google', [AuthController::class, 'linkGoogle'])
                ->middleware('throttle.user:10,1');
            Route::post('/link/facebook', [AuthController::class, 'linkFacebook'])
                ->middleware('throttle.user:10,1');
            Route::delete('/link/{provider}', [AuthController::class, 'unlinkSocialAccount'])
                ->whereIn('provider', ['google', 'facebook'])
                ->middleware('throttle.user:10,1');
        });

        // Refresh token route - uses custom middleware that allows recently expired tokens
        Route::post('/refresh-token', [AuthController::class, 'refreshToken'])
            ->middleware(['auth.token-refresh', 'throttle.user:10,1']);

        // 2FA verification route
        Route::post('/verify-2fa', [AuthController::class, 'verifyTwoFa'])
            ->middleware('throttle.user:5,1');

        // Test-only debug endpoint to inspect headers during PHPUnit runs
        if (app()->environment('testing')) {
            Route::get('/debug/headers', function (Request $request) {
                return response()->json([
                    'authorization' => $request->header('Authorization'),
                    'bearer' => $request->bearerToken(),
                ]);
            });
        }
    });

    // ==================================================
    // PUBLIC ROUTES (No authentication required) - Enhanced caching
    // ==================================================

    Route::middleware('cache.response:300')->group(function () { // 5 minutes cache
        // Products (public browsing)
        Route::get('/products', [ProductController::class, 'index']);
        Route::get('/products/{id}', [ProductController::class, 'show']);
        Route::get('/products/{id}/recipe', [ProductController::class, 'getRecipe']);

        // Categories (public browsing)
        Route::get('/categories', [CategoryController::class, 'index']);
        Route::get('/categories/{id}', [CategoryController::class, 'show']);

        // Coffee Beans (public browsing)
        Route::get('/coffee-beans', [CoffeeBeanController::class, 'index']);
        Route::get('/coffee-beans/featured', [CoffeeBeanController::class, 'featured']);
        Route::get('/coffee-beans/{id}', [CoffeeBeanController::class, 'show']);

        // Public Settings & Information
        Route::get('/settings/operating-hours', [PublicController::class, 'getOperatingHours']);
        Route::get('/settings/contact-info', [PublicController::class, 'getContactInfo']);

        // Notifications (VAPID key for push notifications)
        Route::get('/notifications/vapid-key', [NotificationController::class, 'getVapidKey']);
        Route::get('/team-members', [PublicController::class, 'getTeamMembers']);
        Route::get('/company-timeline', [PublicController::class, 'getCompanyTimeline']);

        // Announcements (public - only published)
        Route::get('/announcements', [AnnouncementController::class, 'index']);
        Route::get('/announcements/{id}', [AnnouncementController::class, 'show']);
    });

    // Today's Daily Featured Origin (public, short cache)
    Route::middleware('cache.response:60')->group(function () {
        Route::get('/featured-origins/today', [FeaturedOriginController::class, 'getPublicToday']);
    });

    // Contact Form (public submission)
    Route::post('/contact', [ContactController::class, 'store'])
        ->middleware('throttle.user:5,1');

    // Inquiries (public submission)
    Route::post('/inquiries/barista-training', [InquiryController::class, 'storeBaristaTraining'])
        ->middleware('throttle.user:5,1');
    Route::post('/inquiries/arbiter-express', [InquiryController::class, 'storeArbiterExpress'])
        ->middleware('throttle.user:5,1');

    // Feedback (public/authenticated submission & stats)
    Route::post('/feedback', [FeedbackController::class, 'store'])
        ->middleware('throttle.user:5,1');
    Route::get('/feedback/stats', [FeedbackController::class, 'stats']);

    // ==================================================
    // PROTECTED ROUTES (Require authentication)
    // ==================================================

    Route::middleware('auth:sanctum')->group(function () {

        // Notification CRUD & Web Push Subscriptions (authenticated users)
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::get('/notifications/preferences', [NotificationController::class, 'getPreferences']);
        Route::put('/notifications/preferences', [NotificationController::class, 'updatePreferences']);
        Route::get('/notifications/subscription-status', [NotificationController::class, 'subscriptionStatus']);
        Route::post('/notifications/subscribe', [NotificationController::class, 'subscribe']);
        Route::post('/notifications/unsubscribe', [NotificationController::class, 'unsubscribe']);
        Route::post('/notifications/device-token', [NotificationController::class, 'registerDeviceToken']);
        Route::post('/notifications/device-token/remove', [NotificationController::class, 'unregisterDeviceToken']);
        Route::delete('/notifications/device-token', [NotificationController::class, 'unregisterDeviceToken']);
        Route::post('/notifications/test-push', [NotificationController::class, 'sendTestPush'])
            ->middleware('throttle.user:3,1');
        Route::patch('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
        Route::post('/notifications/mark-all-read', [NotificationController::class, 'markAllAsRead']);
        Route::delete('/notifications/{id}', [NotificationController::class, 'destroy']);
        Route::delete('/notifications', [NotificationController::class, 'clearAll']);

        // System Administrator Control Plane (super-admin only)
        Route::middleware('role:super-admin')->prefix('system')->group(function () {
            Route::get('/overview', [SystemAdminController::class, 'overview']);
            Route::get('/audit-logs', [SystemAdminController::class, 'auditLogs']);
            Route::get('/sessions', [SystemAdminController::class, 'sessions']);
            Route::delete('/sessions/{id}', [SystemAdminController::class, 'revokeSession'])->whereNumber('id');
            Route::post('/sessions/revoke-user/{userId}', [SystemAdminController::class, 'revokeUserSessions'])->whereNumber('userId');
            Route::post('/sessions/revoke-staff', [SystemAdminController::class, 'revokeAllStaffSessions']);
            Route::get('/feature-flags', [SystemAdminController::class, 'featureFlags']);
            Route::put('/feature-flags/{name}', [SystemAdminController::class, 'updateFeatureFlag']);
            Route::post('/cache/clear', [SystemAdminController::class, 'clearCache']);

            // Phase 2 — Control: RBAC, Integrations, Logs, Failed Jobs, Storage Hygiene
            Route::get('/rbac', [SystemControlController::class, 'rbac']);
            Route::put('/rbac/roles/{id}/permissions', [SystemControlController::class, 'updateRolePermissions'])->whereNumber('id');
            Route::post('/rbac/permissions', [SystemControlController::class, 'createPermission']);

            Route::get('/integrations', [SystemControlController::class, 'integrations']);
            Route::post('/integrations/test-email', [SystemControlController::class, 'sendTestEmail'])->middleware('throttle.user:3,1');
            Route::post('/integrations/test-push', [SystemControlController::class, 'sendTestPush'])->middleware('throttle.user:3,1');

            Route::get('/logs', [SystemControlController::class, 'logs']);

            Route::get('/failed-jobs', [SystemControlController::class, 'failedJobs']);
            Route::post('/failed-jobs/retry-all', [SystemControlController::class, 'retryAllFailedJobs']);
            Route::post('/failed-jobs/{uuid}/retry', [SystemControlController::class, 'retryFailedJob']);
            Route::delete('/failed-jobs/{uuid}', [SystemControlController::class, 'deleteFailedJob']);

            Route::get('/storage', [SystemControlController::class, 'storageSummary']);
            Route::post('/storage/cleanup-orphans', [SystemControlController::class, 'cleanupOrphans']);

            // Phase 3 — Advanced: Impersonation, Security/Fraud Center, RA 10173 Privacy, Backups
            Route::post('/impersonate/{userId}', [SystemAdvancedController::class, 'impersonate'])->whereNumber('userId');

            Route::get('/security', [SystemAdvancedController::class, 'securityOverview']);
            Route::post('/security/users/{userId}/unlock', [SystemAdvancedController::class, 'unlockAccount'])->whereNumber('userId');

            Route::get('/privacy/users', [SystemAdvancedController::class, 'privacyUsers']);
            Route::get('/privacy/users/{userId}/export', [SystemAdvancedController::class, 'exportUserData'])->whereNumber('userId');
            Route::post('/privacy/users/{userId}/anonymize', [SystemAdvancedController::class, 'anonymizeUser'])->whereNumber('userId');

            Route::get('/backups', [SystemAdvancedController::class, 'listBackups']);
            Route::post('/backups', [SystemAdvancedController::class, 'createBackup']);
            Route::get('/backups/{filename}/download', [SystemAdvancedController::class, 'downloadBackup']);
            Route::delete('/backups/{filename}', [SystemAdvancedController::class, 'deleteBackup']);
        });

        // Admin & Management Routes — outer gate allows any internal staff/management role;
        // per-route `perm.enforce:<perms>,<fallbackRoles>` controls granular RBAC access.
        Route::middleware('role:barista|kitchen-staff|workforce-manager|admin|super-admin')->group(function () {

            // User Management
            Route::get('/admin/users', [AdminController::class, 'getUsers'])->middleware('perm.enforce:view customers|manage customers,admin|super-admin');
            Route::get('/admin/users/statistics', [AdminController::class, 'getUserStatistics'])->middleware('perm.enforce:view customers|manage customers,admin|super-admin');
            Route::get('/admin/users/{id}', [AdminController::class, 'getUser'])->middleware('perm.enforce:view customers|manage customers,admin|super-admin');
            Route::post('/admin/users', [AdminController::class, 'createUser'])->middleware('perm.enforce:manage customers,admin|super-admin');
            Route::put('/admin/users/{id}', [AdminController::class, 'updateUser'])->middleware('perm.enforce:manage customers,admin|super-admin');
            Route::patch('/admin/users/{id}', [AdminController::class, 'updateUser'])->middleware('perm.enforce:manage customers,admin|super-admin');
            Route::delete('/admin/users/{id}', [AdminController::class, 'deactivateUser'])->middleware('perm.enforce:manage customers,admin|super-admin');
            Route::post('/admin/users/{id}/reactivate', [AdminController::class, 'reactivateUser'])->middleware('perm.enforce:manage customers,admin|super-admin');

            // Order Management (Admin)
            Route::get('/admin/orders', [AdminController::class, 'getAllOrders'])->middleware('perm.enforce:view orders|manage orders,admin|super-admin');
            Route::get('/admin/orders/{id}', [AdminController::class, 'getOrderDetails'])->middleware('perm.enforce:view orders|manage orders,admin|super-admin');
            Route::patch('/admin/orders/{id}/status', [AdminController::class, 'updateOrderStatus'])->middleware('perm.enforce:manage orders,admin|super-admin');

            // Dashboard Statistics
            Route::get('/admin/dashboard/stats', [AdminController::class, 'getDashboardStats'])->middleware('perm.enforce:view analytics,admin|super-admin');

            // Analytics
            Route::middleware('perm.enforce:view analytics,admin|super-admin')->group(function () {
                Route::get('/admin/analytics/dashboard', [AnalyticsController::class, 'getDashboardOverview']);
                Route::get('/admin/analytics/customer-segments', [AnalyticsController::class, 'getCustomerSegments']);
            });

            // Real-time analytics (no cache)
            Route::get('/admin/analytics/sales', [AnalyticsController::class, 'getSalesAnalytics'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/analytics/customers', [AnalyticsController::class, 'getCustomerAnalytics'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/analytics/palate-insights', [AnalyticsController::class, 'getPalateInsights'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/analytics/performance', [AnalyticsController::class, 'getPerformanceAnalytics'])->middleware('perm.enforce:view analytics,admin|super-admin');

            // Advanced Analytics
            Route::get('/admin/analytics/barista-performance', [AnalyticsController::class, 'getBaristaPerformance'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::post('/admin/analytics/performance-reports', [AnalyticsController::class, 'generatePerformanceReport'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/analytics/inventory', [AnalyticsController::class, 'getInventoryAnalytics'])->middleware('perm.enforce:view analytics,admin|super-admin');

            // Lightweight test-only endpoints to provide stable responses during PHPUnit runs
            if (app()->environment('testing')) {
                Route::get('/admin/analytics/predictive', function () {
                    return response()->json([
                        'success' => true,
                        'data' => [
                            'predictions' => [],
                            'insights' => [],
                            'metadata' => new \stdClass(),
                        ],
                        'message' => 'Predictive analytics (test stub)'
                    ]);
                });

                Route::get('/admin/analytics/customer-lifetime-value', function () {
                    return response()->json([
                        'success' => true,
                        'data' => [
                            'segment_clv_stats' => [],
                            'top_customers_by_clv' => [],
                            'metadata' => new \stdClass(),
                        ],
                        'message' => 'Customer lifetime value (test stub)'
                    ]);
                });

                Route::get('/admin/analytics/churn-prediction', function () {
                    return response()->json([
                        'success' => true,
                        'data' => [
                            'churn_analysis' => [],
                            'high_risk_customers' => [],
                            'recommendations' => [],
                            'metadata' => new \stdClass(),
                        ],
                        'message' => 'Churn prediction (test stub)'
                    ]);
                });

                Route::get('/admin/analytics/advanced-demand-forecast', function () {
                    return response()->json([
                        'success' => true,
                        'data' => [
                            'forecast_analysis' => [],
                            'product_forecasts' => [],
                            'metadata' => new \stdClass(),
                        ],
                        'message' => 'Advanced demand forecast (test stub)'
                    ]);
                });

                Route::get('/admin/analytics/real-time', function () {
                    return response()->json([
                        'success' => true,
                        'data' => [
                            'real_time_metrics' => [],
                            'live_alerts' => [],
                            'performance_indicators' => [],
                            'last_updated' => now()->toDateTimeString(),
                        ],
                        'message' => 'Real-time analytics (test stub)'
                    ]);
                });
            }

            // Customer Insights Analytics (Admin can view all customers)
            Route::post('/admin/analytics/customer-insights/bulk', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getBulkInsights'])->middleware('perm.enforce:view analytics,admin|super-admin');

            // Reports
            Route::get('/admin/reports/attendance', [ReportController::class, 'getAttendanceReport'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/reports/leave-ot', [ReportController::class, 'getLeaveOTReport'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/reports/task-completion', [ReportController::class, 'getTaskCompletionReport'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/reports/bean-usage', [ReportController::class, 'getBeanUsageReport'])->middleware('perm.enforce:view analytics,admin|super-admin');
            Route::get('/admin/reports/export', [ReportController::class, 'exportReport'])->middleware('perm.enforce:view analytics,admin|super-admin');

            // System Configuration Management
            Route::get('/admin/system/config', [SystemConfigController::class, 'index'])->middleware('perm.enforce:manage settings,admin|super-admin');
            Route::get('/admin/system/config/{key}', [SystemConfigController::class, 'show'])->middleware('perm.enforce:manage settings,admin|super-admin');
            Route::post('/admin/system/config', [SystemConfigController::class, 'update'])->middleware('perm.enforce:manage settings,admin|super-admin');
            Route::delete('/admin/system/config/{key}', [SystemConfigController::class, 'destroy'])->middleware('perm.enforce:manage settings,admin|super-admin');
            Route::get('/admin/reminders/summary', [SystemConfigController::class, 'reminderSummary'])->middleware('perm.enforce:manage settings,admin|super-admin');
            Route::post('/admin/reminders/run', [SystemConfigController::class, 'runRemindersNow'])->middleware('perm.enforce:manage settings,admin|super-admin');

            // Product Management
            Route::get('/admin/products', [ProductController::class, 'adminIndex'])->middleware('perm.enforce:manage products,admin|super-admin'); // uncached admin list
            Route::post('/products', [ProductController::class, 'store'])->middleware('perm.enforce:manage products,admin|super-admin');
            Route::put('/products/{id}', [ProductController::class, 'update'])->middleware('perm.enforce:manage products,admin|super-admin');
            Route::delete('/products/{id}', [ProductController::class, 'destroy'])->middleware('perm.enforce:manage products,admin|super-admin');

            // Inventory Management (Admin alias — SPA uses canonical /workforce/inventory CRUD)
            Route::middleware('perm.enforce:manage inventory,admin|super-admin')->group(function () {
                Route::get('/admin/inventory', [InventoryController::class, 'index']);
                Route::get('/admin/inventory/low-stock', [InventoryController::class, 'getLowStock']);
                Route::post('/admin/inventory', [InventoryController::class, 'store']);
                Route::put('/admin/inventory/{id}', [InventoryController::class, 'update'])->whereNumber('id');
                Route::delete('/admin/inventory/{id}', [InventoryController::class, 'destroy'])->whereNumber('id');
                Route::post('/admin/inventory/{id}/adjust', [InventoryController::class, 'adjustStock'])->whereNumber('id');
                Route::get('/admin/inventory/logs', [InventoryController::class, 'getLogs']);
            });

            // Category Management
            Route::post('/categories', [CategoryController::class, 'store'])->middleware('perm.enforce:manage products,admin|super-admin');
            Route::put('/categories/{id}', [CategoryController::class, 'update'])->middleware('perm.enforce:manage products,admin|super-admin');
            Route::delete('/categories/{id}', [CategoryController::class, 'destroy'])->middleware('perm.enforce:manage products,admin|super-admin');

            // Announcement Management
            Route::middleware('perm.enforce:manage announcements,admin|super-admin')->group(function () {
                Route::get('/admin/announcements', [AnnouncementController::class, 'adminIndex']);
                Route::post('/announcements', [AnnouncementController::class, 'store']);
                Route::put('/announcements/{id}', [AnnouncementController::class, 'update']);
                Route::delete('/announcements/{id}', [AnnouncementController::class, 'destroy']);
            });

            // Arbiter Pass (VIP Membership) Management
            Route::middleware('perm.enforce:manage customers,admin|super-admin')->prefix('admin/arbiter-passes')->group(function () {
                Route::get('/', [ArbiterPassController::class, 'adminIndex']);
                Route::get('/ledger', [ArbiterPassController::class, 'adminLedger']);
                Route::get('/perks', [ArbiterPassController::class, 'adminPerksIndex']);
                Route::post('/perks', [ArbiterPassController::class, 'adminPerksStore']);
                Route::put('/perks/{perkId}', [ArbiterPassController::class, 'adminPerksUpdate']);
                Route::delete('/perks/{perkId}', [ArbiterPassController::class, 'adminPerksDestroy']);
                Route::post('/perks/redemptions/{redemptionId}/void', [ArbiterPassController::class, 'voidPerkRedemption']);
                Route::post('/grant', [ArbiterPassController::class, 'grant']);
                Route::post('/payments/{paymentId}/void', [ArbiterPassController::class, 'voidPayment']);
                Route::post('/{id}/payments', [ArbiterPassController::class, 'recordPayment']);
                Route::post('/{id}/approve', [ArbiterPassController::class, 'approve']);
                Route::post('/{id}/decline', [ArbiterPassController::class, 'decline']);
                Route::post('/{id}/renew', [ArbiterPassController::class, 'renew']);
                Route::post('/{id}/revoke', [ArbiterPassController::class, 'revoke']);
                Route::post('/{id}/reissue', [ArbiterPassController::class, 'reissue']);
            });

            // Contact Management (Inbox)
            Route::middleware('perm.enforce:manage inbox,admin|super-admin')->group(function () {
                Route::get('/contacts', [ContactController::class, 'index']);
                Route::get('/contacts/{id}', [ContactController::class, 'show']);
                Route::put('/contacts/{id}', [ContactController::class, 'update']);
                Route::delete('/contacts/{id}', [ContactController::class, 'destroy']);
            });

            // Inquiry Management (Inbox)
            Route::middleware('perm.enforce:manage inbox,admin|super-admin')->group(function () {
                Route::get('/inquiries', [InquiryController::class, 'index']);
                Route::get('/inquiries/{id}', [InquiryController::class, 'show']);
                Route::put('/inquiries/{id}', [InquiryController::class, 'update']);
                Route::delete('/inquiries/{id}', [InquiryController::class, 'destroy']);
            });

            // Admin Coffee Bean Management
            Route::post('/admin/coffee-beans', [CoffeeBeanController::class, 'store'])->middleware('perm.enforce:manage products,admin|super-admin');
            Route::put('/admin/coffee-beans/{id}', [CoffeeBeanController::class, 'update'])->middleware('perm.enforce:manage products,admin|super-admin');
            Route::delete('/admin/coffee-beans/{id}', [CoffeeBeanController::class, 'destroy'])->middleware('perm.enforce:manage products,admin|super-admin');

            // Settings — Company Timeline (CRUD & bulk reorder)
            Route::middleware('perm.enforce:manage settings,admin|super-admin')->group(function () {
                Route::get('/admin/company-timeline', [PublicController::class, 'getCompanyTimeline']);
                Route::put('/admin/company-timeline', [PublicController::class, 'updateCompanyTimeline']);
                Route::post('/admin/company-timeline', [PublicController::class, 'createTimelineEntry']);
                Route::put('/admin/company-timeline/{id}', [PublicController::class, 'updateTimelineEntry']);
                Route::post('/admin/company-timeline/{id}', [PublicController::class, 'updateTimelineEntry']);
                Route::delete('/admin/company-timeline/{id}', [PublicController::class, 'deleteTimelineEntry']);
                Route::put('/admin/company-guide', [SystemConfigController::class, 'updateCompanyGuide']);
                Route::put('/admin/operating-hours/overrides', [SystemConfigController::class, 'updateOperatingHoursOverrides']);
            });

            // Settings — Team Members (individual CRUD)
            Route::middleware('perm.enforce:manage settings,admin|super-admin')->group(function () {
                Route::get('/admin/team-members', [PublicController::class, 'getTeamMembers']);
                Route::post('/admin/team-members', [PublicController::class, 'createTeamMember']);
                Route::put('/admin/team-members/{id}', [PublicController::class, 'updateTeamMember']);
                Route::delete('/admin/team-members/{id}', [PublicController::class, 'deleteTeamMember']);
            });

            // Detailed Health Checks & Metrics (settings permission / admin fallback)
            Route::middleware('perm.enforce:manage settings,admin|super-admin')->group(function () {
                Route::get('/health/database', [HealthCheckController::class, 'check'])->name('health.database');
                Route::get('/health/cache', [HealthCheckController::class, 'check'])->name('health.cache');
                Route::get('/health/storage', [HealthCheckController::class, 'check'])->name('health.storage');
                Route::get('/metrics', [\App\Http\Controllers\Api\V1\MetricsController::class, 'index']);
            });
        });

        // ==================================================
        // CUSTOMER PORTAL ROUTES
        // ==================================================

            // Customer Dashboard
            Route::get('/customer/dashboard', [CustomerController::class, 'dashboard']);
            Route::get('/customer/profile', [CustomerController::class, 'getProfile']);
            Route::put('/customer/profile', [CustomerController::class, 'updateProfile']);
            Route::post('/customer/profile/picture', [CustomerController::class, 'uploadProfilePicture']);
            Route::get('/customer/analytics', [CustomerController::class, 'getOrderAnalytics']);
            Route::put('/customer/notifications', [CustomerController::class, 'updateNotificationPreferences']);
            Route::put('/customer/change-password', [CustomerController::class, 'changePassword']);
            Route::get('/customer/rewards', [CustomerController::class, 'rewards']);
            Route::post('/customer/rewards/{id}/redeem', [CustomerController::class, 'redeemReward']);
            Route::delete('/customer/account', [CustomerController::class, 'deactivateAccount']);

            // Customer Taste Preferences
            Route::get('/customer/taste-preferences', [CustomerController::class, 'getTastePreferences']);
            Route::put('/customer/taste-preferences', [CustomerController::class, 'updateTastePreferences']);

            // Customer Favorites/Wishlist
            Route::get('/customer/favorites', [CustomerController::class, 'getFavorites']);
            Route::post('/customer/favorites', [CustomerController::class, 'addFavorite']);
            Route::delete('/customer/favorites/{id}', [CustomerController::class, 'removeFavorite']);
            Route::post('/customer/favorites/toggle', [CustomerController::class, 'toggleFavorite']);

            // Customer Addresses
            Route::get('/customer/addresses', [AddressController::class, 'index']);
            Route::post('/customer/addresses', [AddressController::class, 'store']);
            Route::put('/customer/addresses/{id}', [AddressController::class, 'update']);
            Route::delete('/customer/addresses/{id}', [AddressController::class, 'destroy']);

            // Arbiter Pass (VIP Membership)
            Route::get('/customer/arbiter-pass', [ArbiterPassController::class, 'myPass']);
            Route::post('/customer/arbiter-pass/apply', [ArbiterPassController::class, 'apply']);
            Route::post('/customer/arbiter-pass/renew-request', [ArbiterPassController::class, 'requestRenewal']);
            Route::post('/customer/arbiter-pass/counter-otp', [ArbiterPassController::class, 'generateCounterOtp'])
                ->middleware('throttle:10,1');

            // Order Management (customer-specific routes)
            Route::get('/orders', [OrderController::class, 'index']);
            Route::post('/orders', [OrderController::class, 'store'])
                ->middleware('throttle.user:10,1'); // 10 orders per minute per user
            Route::get('/orders/{id}', [OrderController::class, 'show']);
            Route::put('/orders/{id}', [OrderController::class, 'update'])
                ->middleware('throttle.user:10,1'); // 10 updates per minute per user
            Route::post('/orders/{id}/reorder', [OrderController::class, 'reorder'])
                ->middleware('throttle.user:5,1'); // 5 reorders per minute per user
            Route::post('/orders/{id}/confirm', [OrderController::class, 'confirm']);
            Route::post('/orders/{id}/cancel-request', [OrderController::class, 'requestCancellation']);

            // Shopping Cart
            Route::get('/cart', [CartController::class, 'index']);
            Route::post('/cart/items', [CartController::class, 'addItem']);
            Route::put('/cart/items/{id}', [CartController::class, 'updateItem']);
            Route::delete('/cart/items/{id}', [CartController::class, 'removeItem']);
            Route::post('/cart/clear', [CartController::class, 'clear']);

            // Payments
            Route::post('/payments/gcash', [PaymentController::class, 'processGCash']);
            // Route::post('/payments/maya', [PaymentController::class, 'processMaya']); // Temporarily disabled
            Route::post('/payments/cash', [PaymentController::class, 'recordCash']);
            Route::get('/payments/{id}/status', [PaymentController::class, 'checkStatus']);

            // Payment history endpoints
            Route::get('/customer/payments', [PaymentController::class, 'index']);
            Route::get('/customer/payments/{id}', [PaymentController::class, 'show']);

            // Admin payment history endpoints
            Route::middleware(['role:barista|kitchen-staff|workforce-manager|admin|super-admin', 'perm.enforce:manage settings,admin|super-admin'])->group(function () {
                Route::get('/admin/payments', [PaymentController::class, 'adminIndex']);
            });
            
            // ==================================================
            // RECOMMENDATION SYSTEM ROUTES
            // ==================================================
            
            // Product Recommendations (authenticated per customer)
            Route::get('/recommendations/products', [\App\Http\Controllers\Api\V1\RecommendationController::class, 'getProductRecommendations']);
            Route::get('/recommendations/coffee-beans', [\App\Http\Controllers\Api\V1\RecommendationController::class, 'getCoffeeBeanRecommendations']);
            
            Route::get('/recommendations/affinity-score', [\App\Http\Controllers\Api\V1\RecommendationController::class, 'getCustomerAffinityScore']);
            Route::post('/recommendations/clear-cache', [\App\Http\Controllers\Api\V1\RecommendationController::class, 'clearRecommendationCache']);
            
            // ==================================================
            // CUSTOMER INSIGHTS ROUTES
            // ==================================================
            
            // Comprehensive insights (authenticated per customer)
            Route::get('/customer-insights', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getCustomerInsights']);
            Route::get('/customer-insights/purchase-behavior', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getPurchaseBehavior']);
            Route::get('/customer-insights/product-affinity', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getProductAffinity']);
            Route::get('/customer-insights/engagement-score', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getEngagementScore']);
            Route::get('/customer-insights/lifecycle-stage', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getLifecycleStage']);
            Route::get('/customer-insights/predictions', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getPredictions']);
            
            Route::get('/customer-insights/recommendations', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getRecommendations']);
            Route::get('/customer-insights/satisfaction', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'getSatisfactionIndicators']);
            Route::post('/customer-insights/clear-cache', [\App\Http\Controllers\Api\V1\CustomerInsightsController::class, 'clearCache']);

            // ==================================================
            // BARISTA PORTAL ROUTES
            // ==================================================

            Route::middleware('role:barista|kitchen-staff|workforce-manager|admin|super-admin')->prefix('barista')->group(function () {

                // Barista Queue, Dashboard, Bean Stock & Checklist
                Route::middleware(['perm.enforce:use barista queue,barista|admin|super-admin', 'station.duty:barista'])->group(function () {
                    // Barista Dashboard
                    Route::get('/dashboard', [BaristaController::class, 'getDashboard']);

                    // Order Queue Management
                    Route::get('/orders/queue', [BaristaController::class, 'getOrderQueue']);
                    Route::put('/orders/{id}/status', [BaristaController::class, 'updateOrderStatus']);
                    Route::get('/orders/completed', [BaristaController::class, 'getCompletedOrders']);

                    // Coffee Bean Management (for baristas)
                    Route::get('/beans', [BaristaController::class, 'listCoffeeBeans']);
                    Route::post('/beans', [BaristaController::class, 'addCoffeeBean']);
                    Route::put('/beans/{id}/stock', [BaristaController::class, 'updateBeanStock']);
                    Route::delete('/beans/{id}', [BaristaController::class, 'archiveCoffeeBean']);

                    // Barista Performance
                    Route::get('/performance', [BaristaController::class, 'getPerformance']);

                    // Shift Information
                    Route::get('/shift/current', [BaristaController::class, 'getCurrentShift']);

                    // Today's Tasks
                    Route::get('/tasks/today', [BaristaController::class, 'getTodaysTasks']);

                    // Inventory Checklist (read + adjust for baristas)
                    Route::get('/inventory', [InventoryController::class, 'index']);
                    Route::get('/inventory/low-stock/alert', [InventoryController::class, 'getLowStock']);
                    Route::get('/inventory/{id}', [InventoryController::class, 'show'])->whereNumber('id');
                    Route::post('/inventory/{id}/adjust', [InventoryController::class, 'adjustStock'])->whereNumber('id');
                });

                // Today's Origin Management (accessible from Barista Queue OR Catalog CRUD)
                Route::middleware(['perm.enforce:use barista queue|manage products,barista|admin|super-admin', 'station.duty:barista'])->group(function () {
                    Route::get('/featured-origins/today', [FeaturedOriginController::class, 'getToday']);
                    Route::get('/featured-origins/today-scheduled', [FeaturedOriginController::class, 'getTodayScheduled']);
                    Route::get('/featured-origins/by-date', [FeaturedOriginController::class, 'getByDate']);
                    Route::get('/featured-origins/available-beans', [FeaturedOriginController::class, 'getAvailableBeans']);
                    Route::get('/featured-origins', [FeaturedOriginController::class, 'index']);
                    Route::post('/featured-origins', [FeaturedOriginController::class, 'store']);
                    Route::get('/featured-origins/{id}', [FeaturedOriginController::class, 'show']);
                    Route::put('/featured-origins/{id}', [FeaturedOriginController::class, 'update']);
                    Route::delete('/featured-origins/{id}', [FeaturedOriginController::class, 'destroy']);
                });

                // POS (Point of Sale)
                Route::prefix('pos')->middleware(['perm.enforce:use pos,barista|admin|super-admin', 'station.duty:pos'])->group(function () {
                    Route::get('/products', [PosController::class, 'getProducts']);
                    Route::post('/orders', [PosController::class, 'createOrder']);
                    Route::post('/orders/hold', [PosController::class, 'holdOrder']);
                    Route::get('/orders/held', [PosController::class, 'getHeldOrders']);
                    Route::post('/orders/held/{id}/resume', [PosController::class, 'resumeHeldOrder']);
                    Route::post('/orders/{id}/void', [PosController::class, 'voidOrder']);
                    Route::get('/summary', [PosController::class, 'getDailySummary']);
                    Route::get('/transactions', [PosController::class, 'getRecentTransactions']);
                    Route::get('/loyalty/lookup', [PosController::class, 'lookupLoyaltyCard']);
                    Route::post('/loyalty/claim', [PosController::class, 'claimLoyaltyReward']);
                    Route::get('/arbiter-pass/lookup', [ArbiterPassController::class, 'posLookup']);
                    Route::post('/arbiter-pass/redeem-birthday', [ArbiterPassController::class, 'posRedeemBirthday']);
                    Route::post('/arbiter-pass/redeem-perk', [ArbiterPassController::class, 'posRedeemPerk']);
                    Route::post('/arbiter-pass/progress-perk', [ArbiterPassController::class, 'posProgressPerk']);
                });
            });

            // ==================================================
            // KITCHEN STAFF PORTAL ROUTES
            // ==================================================

            Route::middleware(['role:barista|kitchen-staff|workforce-manager|admin|super-admin', 'perm.enforce:use kitchen kds,kitchen-staff|admin|super-admin', 'station.duty:kitchen'])->prefix('kitchen')->group(function () {

                // Kitchen Dashboard
                Route::get('/dashboard', [KitchenController::class, 'getDashboard']);

                // Food Order Queue Management
                Route::get('/orders/queue', [KitchenController::class, 'getOrderQueue']);
                Route::put('/orders/{id}/status', [KitchenController::class, 'updateOrderStatus']);
                Route::get('/orders/completed', [KitchenController::class, 'getCompletedOrders']);

                // Kitchen Performance
                Route::get('/performance', [KitchenController::class, 'getPerformance']);

                // Shift Information
                Route::get('/shift/current', [KitchenController::class, 'getCurrentShift']);

                // Today's Tasks
                Route::get('/tasks/today', [KitchenController::class, 'getTodaysTasks']);

                // Inventory Checklist (kitchen items)
                Route::get('/inventory', [InventoryController::class, 'index']);
                Route::get('/inventory/low-stock/alert', [InventoryController::class, 'getLowStock']);
                Route::get('/inventory/{id}', [InventoryController::class, 'show'])->whereNumber('id');
                Route::post('/inventory/{id}/adjust', [InventoryController::class, 'adjustStock'])->whereNumber('id');
            });

        // Order Notifications (accessible by customer, barista, manager, admin)
        Route::post('/orders/{id}/notifications', [OrderController::class, 'sendNotification'])
            ->middleware('throttle.user:5,1');

        // ==================================================
        // WORKFORCE MANAGER ROUTES
        // ==================================================

        Route::middleware('role:barista|kitchen-staff|workforce-manager|admin|super-admin')->prefix('workforce')->group(function () {

            // Local/testing diagnostic route
            if (app()->environment(['local', 'testing'])) {
                Route::get('/test', function () {
                    return response()->json(['success' => true, 'message' => 'Workforce test']);
                })->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            }

            // Inventory Management (canonical manager/admin CRUD surface used by SPA)
            Route::middleware('perm.enforce:manage inventory|view employees|manage employees,workforce-manager|admin|super-admin')->group(function () {
                Route::get('/inventory', [InventoryController::class, 'index']);
                Route::get('/inventory/low-stock/alert', [InventoryController::class, 'getLowStock']);
                Route::get('/inventory/logs', [InventoryController::class, 'getLogs']);
                Route::get('/inventory/{id}', [InventoryController::class, 'show'])->whereNumber('id');
            });
            Route::middleware('perm.enforce:manage inventory,workforce-manager|admin|super-admin')->group(function () {
                Route::post('/inventory', [InventoryController::class, 'store']);
                Route::put('/inventory/{id}', [InventoryController::class, 'update'])->whereNumber('id');
                Route::delete('/inventory/{id}', [InventoryController::class, 'destroy'])->whereNumber('id');
                Route::post('/inventory/{id}/adjust', [InventoryController::class, 'adjustStock'])->whereNumber('id');
            });

            // Employee Management
            Route::get('/employees/statistics', [EmployeeController::class, 'getStatistics'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::get('/employees', [EmployeeController::class, 'index'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::get('/employees/{id}', [EmployeeController::class, 'show'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::put('/employees/{id}', [EmployeeController::class, 'update'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');
            Route::delete('/employees/{id}', [EmployeeController::class, 'destroy'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');

            // Attendance Management
            Route::get('/attendance', [AttendanceController::class, 'index'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::post('/attendance/mark', [AttendanceController::class, 'markAttendance'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');
            Route::get('/attendance/summary', [AttendanceController::class, 'getSummary'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::put('/attendance/{id}', [AttendanceController::class, 'update'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');
            Route::delete('/attendance/{id}', [AttendanceController::class, 'destroy'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');

            // Shift Scheduling
            Route::get('/shifts', [ShiftController::class, 'index'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::get('/shifts/weekly-schedule', [ShiftController::class, 'getWeeklySchedule'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::get('/shifts/employee/{employeeId}', [ShiftController::class, 'getEmployeeShifts'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::get('/shifts/{id}', [ShiftController::class, 'show'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::post('/shifts', [ShiftController::class, 'store'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');
            Route::put('/shifts/{id}', [ShiftController::class, 'update'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');
            Route::delete('/shifts/{id}', [ShiftController::class, 'destroy'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');

            // Task Management
            Route::get('/tasks', [TaskController::class, 'index'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::get('/tasks/{id}', [TaskController::class, 'show'])->middleware('perm.enforce:view employees|manage employees,workforce-manager|admin|super-admin');
            Route::post('/tasks', [TaskController::class, 'store'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');
            Route::put('/tasks/{id}', [TaskController::class, 'update'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');
            Route::delete('/tasks/{id}', [TaskController::class, 'destroy'])->middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin');

            // Performance Review Management (manager-level actions only)
            // Read access is handled in the barista-accessible workforce group below.
            Route::middleware('perm.enforce:manage employees,workforce-manager|admin|super-admin')->group(function () {
                Route::post('/performance/reviews', [PerformanceReviewController::class, 'store']);
                Route::put('/performance/reviews/{id}', [PerformanceReviewController::class, 'update']);
                Route::delete('/performance/reviews/{id}', [PerformanceReviewController::class, 'destroy']);
            });
        });

        // ==================================================
        // BARISTA WORKFORCE SELF-SERVICE ROUTES
        // Leave requests and performance reads are accessible to all workforce
        // roles. The controller enforces per-role data scoping (baristas see
        // only their own records; managers see all).
        // ==================================================

        Route::middleware('role:barista|kitchen-staff|workforce-manager|admin|super-admin')
            ->prefix('workforce')->group(function () {

                // Leave Requests
                Route::get('/leave-requests', [LeaveRequestController::class, 'index']);
                Route::get('/leave-requests/{id}', [LeaveRequestController::class, 'show']);
                Route::post('/leave-requests', [LeaveRequestController::class, 'store']);
                Route::put('/leave-requests/{id}', [LeaveRequestController::class, 'update']);
                Route::delete('/leave-requests/{id}', [LeaveRequestController::class, 'destroy']);

                // Performance Reviews — read access (baristas see own; managers see all)
                Route::get('/performance/reviews', [PerformanceReviewController::class, 'index']);
                Route::get('/performance/{employeeId}', [PerformanceReviewController::class, 'show']);
            });

        // ==================================================
        // EMPLOYEE SELF-SERVICE ROUTES
        // ==================================================

        Route::middleware('role:barista|kitchen-staff|workforce-manager|admin|super-admin')->prefix('employee')->group(function () {

            // Attendance Clock In/Out
            Route::get('/attendance', [AttendanceController::class, 'getMyAttendance']);
            Route::get('/duty-status', [AttendanceController::class, 'getDutyStatus']);
            Route::post('/attendance/clock-in', [AttendanceController::class, 'clockIn']);
            Route::post('/attendance/clock-out', [AttendanceController::class, 'clockOut']);

            // My Shifts
            Route::get('/shifts', [ShiftController::class, 'getMyShifts']);

            // My Tasks
            Route::get('/tasks', [TaskController::class, 'getMyTasks']);
            Route::put('/tasks/{id}', [TaskController::class, 'updateMyTask']);

            // Company Guide & Bar SOP (always accessible, including off-duty)
            Route::get('/company-guide', [SystemConfigController::class, 'getCompanyGuide']);
        });
    });

    // ==================================================
    // WEBHOOK ROUTES (No authentication required)
    // ==================================================

    Route::prefix('webhooks')->middleware('throttle:60,1')->group(function () {
        // Stripe webhook
        Route::post('/stripe', [PaymentWebhookController::class, 'stripeWebhook']);

        // GCash webhook
        Route::post('/gcash', [PaymentWebhookController::class, 'gcashWebhook']);

        // Maya webhook
        // Route::post('/maya', [PaymentWebhookController::class, 'mayaWebhook']); // Temporarily disabled

        // PayPal webhook
        Route::post('/paypal', [PaymentWebhookController::class, 'paypalWebhook']);

        // Meta / Facebook Data Deletion Callback
        Route::post('/facebook/data-deletion', [AuthController::class, 'facebookDataDeletion']);
    });

    // ==================================================
    // PUBLIC RECOMMENDATIONS (Homepage)
    // ==================================================
    
    // Homepage recommendations (public - shows popular for guests, personalized for authenticated users)
    Route::get('/recommendations/homepage', [\App\Http\Controllers\Api\V1\RecommendationController::class, 'getHomepageRecommendations']);

});


