import { describe, expect, it } from 'vitest';
import {
  addressDistanceFromShop,
  googleMapsDirectionsUrl,
  googleMapsPinUrl,
  isShortGoogleMapsLink,
  parseGoogleMapsCoords,
} from './googleMaps';

describe('googleMaps helpers', () => {
  it('prioritizes exact !3d!4d pin over @lat,lng viewport in Google Maps place URLs', () => {
    const url =
      'https://www.google.com/maps/place/Arbiter+Coffee+Shop/@12.7514714,121.4825866,174m/data=!3m1!1e3!4m14!1m7!3m6!1s0x33bb51b11a6eb23f:0x5610274f1348d7cd!2sArbiter+Coffee+Shop!8m2!3d12.7515873!4d121.4825682!16s%2Fg%2F11scn7dcsf';
    expect(parseGoogleMapsCoords(url)).toEqual({
      latitude: 12.7515873,
      longitude: 121.4825682,
    });
  });

  it('parses @lat,lng, query params, and plain coordinate pairs', () => {
    expect(parseGoogleMapsCoords('https://www.google.com/maps/@12.755,121.483,18z')).toEqual({
      latitude: 12.755,
      longitude: 121.483,
    });
    expect(parseGoogleMapsCoords('https://www.google.com/maps/search/?api=1&query=12.756%2C121.484')).toEqual({
      latitude: 12.756,
      longitude: 121.484,
    });
    expect(parseGoogleMapsCoords('https://maps.google.com/?q=12.757,121.485')).toEqual({
      latitude: 12.757,
      longitude: 121.485,
    });
    expect(parseGoogleMapsCoords('https://www.google.com/maps/dir/?api=1&destination=12.758,121.486')).toEqual({
      latitude: 12.758,
      longitude: 121.486,
    });
    expect(parseGoogleMapsCoords('12.759, 121.487')).toEqual({
      latitude: 12.759,
      longitude: 121.487,
    });
  });

  it('rejects invalid text and detects short Google Maps links', () => {
    expect(parseGoogleMapsCoords('Bongabong Oriental Mindoro')).toBeNull();
    expect(parseGoogleMapsCoords('99, 200')).toBeNull();
    expect(parseGoogleMapsCoords('https://maps.app.goo.gl/AbCdEf123')).toBeNull();
    expect(isShortGoogleMapsLink('https://maps.app.goo.gl/AbCdEf123')).toBe(true);
    expect(isShortGoogleMapsLink('https://www.google.com/maps/@12.75,121.48,17z')).toBe(false);
  });

  it('builds Google Maps pin & directions URLs and computes distance from shop', () => {
    expect(googleMapsPinUrl(12.7515873, 121.4825682)).toBe(
      'https://www.google.com/maps/search/?api=1&query=12.7515873,121.4825682',
    );
    expect(googleMapsDirectionsUrl(12.752, 121.483)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=12.752,121.483',
    );
    expect(addressDistanceFromShop({ latitude: 12.7515873, longitude: 121.4825682 })).toBe(0);
    expect(addressDistanceFromShop({ latitude: null, longitude: null })).toBeNull();
  });
});
