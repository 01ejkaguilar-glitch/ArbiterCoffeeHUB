import { ARBITER_SHOP_COORDS, haversineDistanceMeters } from '@/lib/geofence';

export interface LatLng {
  latitude: number;
  longitude: number;
}

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Extracts exact latitude/longitude from common Google Maps URLs or plain "lat, lng" text.
 * Prioritizes `!3dLAT!4dLNG` (actual place pin) over `@LAT,LNG` (camera viewport center).
 */
export function parseGoogleMapsCoords(input: string): LatLng | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Exact Google Maps place pin (`!3d12.7515873!4d121.4825682`)
  const placeMatch = trimmed.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (placeMatch) {
    const lat = Number(placeMatch[1]);
    const lng = Number(placeMatch[2]);
    if (isValidCoord(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // 2. Query parameters (`?q=12.75,121.48`, `?query=`, `?ll=`, `?destination=`)
  const queryMatch = trimmed.match(
    /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C|\+|\s)+(-?\d+(?:\.\d+)?)/i,
  );
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lng = Number(queryMatch[2]);
    if (isValidCoord(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // 3. Camera viewport (`@12.7514714,121.4825866`)
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidCoord(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // 4. Plain coordinate pair (`12.7515873, 121.4825682`)
  const plainMatch = trimmed.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (isValidCoord(lat, lng)) return { latitude: lat, longitude: lng };
  }

  return null;
}

export function isShortGoogleMapsLink(input: string): boolean {
  return /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(input.trim());
}

export function googleMapsPinUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

export function googleMapsDirectionsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

export function addressDistanceFromShop(
  addr?: { latitude?: number | null; longitude?: number | null } | null,
): number | null {
  if (!addr || addr.latitude == null || addr.longitude == null) return null;
  if (!isValidCoord(Number(addr.latitude), Number(addr.longitude))) return null;
  return Math.round(
    haversineDistanceMeters(
      Number(addr.latitude),
      Number(addr.longitude),
      ARBITER_SHOP_COORDS.latitude,
      ARBITER_SHOP_COORDS.longitude,
    ),
  );
}
