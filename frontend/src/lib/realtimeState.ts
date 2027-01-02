import { useSyncExternalStore } from 'react';

let realtimeConnected = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getRealtimeConnected(): boolean {
  return realtimeConnected;
}

export function setRealtimeConnected(next: boolean): void {
  if (realtimeConnected === next) return;
  realtimeConnected = next;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRealtimeConnected(): boolean {
  return useSyncExternalStore(subscribe, getRealtimeConnected, () => false);
}

/**
 * Returns a relaxed safety-net polling interval when Pusher WebSockets are live,
 * and falls back to responsive HTTP polling when disconnected.
 */
export function pollingIntervalMs(
  connected: boolean,
  fallbackMs: number,
  connectedSafetyNetMs = 60_000,
): number {
  return connected ? Math.max(connectedSafetyNetMs, fallbackMs) : fallbackMs;
}
