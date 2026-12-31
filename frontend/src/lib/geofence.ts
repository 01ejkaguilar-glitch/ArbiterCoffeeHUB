export const ARBITER_SHOP_COORDS = {
  latitude: 12.7515873,
  longitude: 121.4825682,
} as const;

export const DEFAULT_CLOCK_IN_RADIUS_METERS = 1000;

const EARTH_RADIUS_METERS = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance in meters using the Haversine formula. */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaPhi = toRad(lat2 - lat1);
  const deltaLambda = toRad(lng2 - lng1);

  const a =
    Math.sin(deltaPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  return EARTH_RADIUS_METERS * c;
}

export function formatDistance(meters: number): string {
  const rounded = Math.max(0, Math.round(meters));
  if (rounded === 1000) return '1 km';
  if (rounded >= 1000) return `${(rounded / 1000).toFixed(2)} km`;
  return `${rounded} m`;
}

export interface GpsPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export function requestCurrentPosition(timeoutMs = 12_000): Promise<GpsPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(
        new Error(
          'Location services are not available on this device or browser. Please use a GPS-enabled device to clock in.',
        ),
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy ?? 0),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject(
            new Error(
              'Location permission was denied. Please allow location access in your browser/device settings to clock in.',
            ),
          );
          return;
        }
        if (err.code === 2) {
          reject(
            new Error(
              'Unable to determine your location. Please turn on GPS/location services and try again.',
            ),
          );
          return;
        }
        if (err.code === 3) {
          reject(
            new Error(
              'Location request timed out. Move to an area with better GPS signal and try again.',
            ),
          );
          return;
        }
        reject(new Error('Could not verify your location. Please enable GPS and try again.'));
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 15_000,
      },
    );
  });
}
