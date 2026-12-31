<?php

namespace App\Services;

use App\Models\SystemConfig;

class AttendanceGeofenceService
{
    public const DEFAULT_SHOP_NAME = 'Arbiter Coffee Shop';

    public const DEFAULT_SHOP_LATITUDE = 12.7515873;

    public const DEFAULT_SHOP_LONGITUDE = 121.4825682;

    public const DEFAULT_RADIUS_METERS = 1000;

    public const EARTH_RADIUS_METERS = 6371000.0;

    public const CONFIG_KEY = 'attendance_geofence';

    /**
     * @return array{enabled: bool, shop_name: string, shop_latitude: float, shop_longitude: float, radius_meters: int}
     */
    public function getConfig(): array
    {
        $raw = null;
        try {
            $raw = SystemConfig::getValue(self::CONFIG_KEY);
        } catch (\Throwable) {
            $raw = null;
        }

        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        $cfg = is_array($raw) ? $raw : [];

        $storedEnabled = array_key_exists('enabled', $cfg) ? (bool) $cfg['enabled'] : true;
        $globalKillSwitch = true;
        try {
            $globalKillSwitch = app(PlatformStatusService::class)->isEnabled('attendance_geofence_enabled', true);
        } catch (\Throwable) {
            $globalKillSwitch = true;
        }
        $enabled = $storedEnabled && $globalKillSwitch;
        $shopName = isset($cfg['shop_name']) && is_string($cfg['shop_name']) && trim($cfg['shop_name']) !== ''
            ? trim($cfg['shop_name'])
            : self::DEFAULT_SHOP_NAME;

        $lat = isset($cfg['shop_latitude']) && is_numeric($cfg['shop_latitude'])
            ? (float) $cfg['shop_latitude']
            : self::DEFAULT_SHOP_LATITUDE;
        $lng = isset($cfg['shop_longitude']) && is_numeric($cfg['shop_longitude'])
            ? (float) $cfg['shop_longitude']
            : self::DEFAULT_SHOP_LONGITUDE;

        $radius = isset($cfg['radius_meters']) && is_numeric($cfg['radius_meters'])
            ? max(50, (int) round((float) $cfg['radius_meters']))
            : self::DEFAULT_RADIUS_METERS;

        return [
            'enabled' => $enabled,
            'shop_name' => $shopName,
            'shop_latitude' => $lat,
            'shop_longitude' => $lng,
            'radius_meters' => $radius,
        ];
    }

    /**
     * @return array{enabled: bool, shop_name: string, shop_latitude: float, shop_longitude: float, radius_meters: int}
     */
    public function publicConfig(): array
    {
        return $this->getConfig();
    }

    /**
     * Compute great-circle distance in meters using the Haversine formula.
     */
    public function distanceMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $phi1 = deg2rad($lat1);
        $phi2 = deg2rad($lat2);
        $deltaPhi = deg2rad($lat2 - $lat1);
        $deltaLambda = deg2rad($lng2 - $lng1);

        $a = sin($deltaPhi / 2) ** 2
            + cos($phi1) * cos($phi2) * (sin($deltaLambda / 2) ** 2);
        $c = 2 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));

        return self::EARTH_RADIUS_METERS * $c;
    }

    public function formatDistance(int $meters): string
    {
        if ($meters === 1000) {
            return '1 km';
        }

        return $meters >= 1000
            ? number_format($meters / 1000, 2) . ' km'
            : "{$meters} m";
    }

    /**
     * @return array{
     *   allowed: bool,
     *   enforced: bool,
     *   distance_meters: int,
     *   radius_meters: int,
     *   shop_latitude: float,
     *   shop_longitude: float,
     *   shop_name: string,
     *   accuracy_meters: int|null
     * }
     */
    public function evaluate(float $latitude, float $longitude, ?float $accuracy = null): array
    {
        $cfg = $this->getConfig();
        $rawDistance = $this->distanceMeters(
            $latitude,
            $longitude,
            $cfg['shop_latitude'],
            $cfg['shop_longitude']
        );
        $distanceMeters = (int) round($rawDistance);

        return [
            'allowed' => !$cfg['enabled'] || $rawDistance <= $cfg['radius_meters'],
            'enforced' => $cfg['enabled'],
            'distance_meters' => $distanceMeters,
            'radius_meters' => $cfg['radius_meters'],
            'shop_latitude' => $cfg['shop_latitude'],
            'shop_longitude' => $cfg['shop_longitude'],
            'shop_name' => $cfg['shop_name'],
            'accuracy_meters' => $accuracy !== null ? (int) round(max(0.0, $accuracy)) : null,
        ];
    }
}
