import { describe, expect, it } from 'vitest';
import { normalizeError, parseSentryDsn } from './monitoring';

describe('monitoring helpers', () => {
  it('parses standard Sentry DSN URLs into an envelope endpoint', () => {
    expect(parseSentryDsn('https://abc123@o450000.ingest.sentry.io/4500001')).toEqual({
      endpoint: 'https://o450000.ingest.sentry.io/api/4500001/envelope/',
      publicKey: 'abc123',
    });

    expect(parseSentryDsn('https://key@sentry.example.com/sub/99')).toEqual({
      endpoint: 'https://sentry.example.com/sub/api/99/envelope/',
      publicKey: 'key',
    });
  });

  it('returns null for missing or malformed DSNs', () => {
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn(undefined)).toBeNull();
    expect(parseSentryDsn('not-a-url')).toBeNull();
  });

  it('normalizes Error objects, strings, and unknown values', () => {
    expect(normalizeError(new TypeError('Bad input')).message).toBe('Bad input');
    expect(normalizeError('Oops')).toEqual({ name: 'Error', message: 'Oops' });
    expect(normalizeError(null)).toEqual({
      name: 'UnknownError',
      message: 'An unexpected error occurred.',
    });
  });
});
