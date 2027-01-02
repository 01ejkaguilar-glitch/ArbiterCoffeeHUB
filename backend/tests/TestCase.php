<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Foundation\Testing\Concerns\InteractsWithTestCaseLifecycle;
use Illuminate\Support\Facades\Schema;

abstract class TestCase extends BaseTestCase
{
    use InteractsWithTestCaseLifecycle;
    use TestHelpers;

    /**
     * Opt-in flag for tests that specifically verify StationDutyGate enforcement.
     */
    protected bool $enforceStationDutyGate = false;

    /**
     * Setup the test environment.
     */
    protected function setUp(): void
    {
        parent::setUp();


        // Ensure default auth guard during tests uses Sanctum to match route middleware
        config(['auth.defaults.guard' => 'sanctum']);

        // Reset cached roles and permissions for Spatie Permission when DB is migrated
        if (Schema::hasTable('roles')) {
            app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();
            $this->setupRolesAndPermissions();
        }

        if (!$this->enforceStationDutyGate && Schema::hasTable('system_configs')) {
            \App\Models\SystemConfig::setValue(
                'station_duty_gate',
                ['mode' => 'off'],
                'json',
                'Disabled by default in unrelated feature test fixtures'
            );
        }
    }

    /**
     * Check if the environment's image library can decode images.
     * This attempts to decode a small in-memory PNG using Intervention Image.
     */
    protected function canProcessImages(): bool
    {
        try {
            $managerClass = '\\Intervention\\Image\\ImageManager';
            if (!class_exists($managerClass)) {
                return false;
            }

            // Configure Intervention ImageManager to prefer Imagick if available
            $manager = extension_loaded('imagick')
                ? $managerClass::imagick()
                : $managerClass::gd();

            // 1x1 PNG base64
            $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAn8B9YJ7swAAAABJRU5ErkJggg==');
            $manager->read($png);

            return true;
        } catch (\Throwable $e) {
            return false;
        }
    }
}
