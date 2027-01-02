import { beforeEach, describe, expect, it } from 'vitest';
import {
  getRealtimeConnected,
  pollingIntervalMs,
  setRealtimeConnected,
} from './realtimeState';

describe('realtimeState', () => {
  beforeEach(() => {
    setRealtimeConnected(false);
  });

  it('tracks realtime connection state cleanly', () => {
    expect(getRealtimeConnected()).toBe(false);
    setRealtimeConnected(true);
    expect(getRealtimeConnected()).toBe(true);
    setRealtimeConnected(false);
    expect(getRealtimeConnected()).toBe(false);
  });

  it('backs off polling interval when realtime WebSocket is connected', () => {
    expect(pollingIntervalMs(false, 10_000)).toBe(10_000);
    expect(pollingIntervalMs(true, 10_000)).toBe(60_000);
    expect(pollingIntervalMs(true, 90_000)).toBe(90_000);
  });
});
