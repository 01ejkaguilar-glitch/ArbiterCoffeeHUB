import type Echo from 'laravel-echo';
import type Pusher from 'pusher-js';
import { API_ORIGIN } from '@/lib/api';

declare global {
  interface Window {
    Pusher?: typeof Pusher;
  }
}

export type RealtimeClient = Echo<'pusher'> | Echo<'reverb'>;

export function isRealtimeConfigured(): boolean {
  return Boolean(import.meta.env.VITE_PUSHER_APP_KEY || import.meta.env.VITE_REVERB_APP_KEY);
}

/** @deprecated Use `isRealtimeConfigured()` instead. */
export const isReverbConfigured = isRealtimeConfigured;

/**
 * Lazily loads laravel-echo & pusher-js and initializes a Pusher Channels client
 * (preferred on shared hosting) or a Reverb client when configured.
 * Returns null when neither is set so callers fall back cleanly to HTTP polling.
 */
export async function createEchoClient(token: string): Promise<RealtimeClient | null> {
  const pusherKey = import.meta.env.VITE_PUSHER_APP_KEY as string | undefined;
  const reverbKey = import.meta.env.VITE_REVERB_APP_KEY as string | undefined;
  if (!pusherKey && !reverbKey) return null;

  const [{ default: EchoClass }, { default: PusherClass }] = await Promise.all([
    import('laravel-echo'),
    import('pusher-js'),
  ]);

  window.Pusher = PusherClass;

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  if (pusherKey) {
    const cluster = (import.meta.env.VITE_PUSHER_APP_CLUSTER as string | undefined) || 'ap1';
    return new EchoClass<'pusher'>({
      broadcaster: 'pusher',
      key: pusherKey,
      cluster,
      forceTLS: true,
      authEndpoint: `${API_ORIGIN}/broadcasting/auth`,
      auth: { headers: authHeaders },
    });
  }

  const scheme = (import.meta.env.VITE_REVERB_SCHEME as string | undefined) ?? 'http';
  const port = Number(import.meta.env.VITE_REVERB_PORT ?? (scheme === 'https' ? 443 : 8080));
  const host = (import.meta.env.VITE_REVERB_HOST as string | undefined) ?? window.location.hostname;

  return new EchoClass<'reverb'>({
    broadcaster: 'reverb',
    key: reverbKey!,
    wsHost: host,
    wsPort: port,
    wssPort: port,
    forceTLS: scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint: `${API_ORIGIN}/broadcasting/auth`,
    auth: { headers: authHeaders },
  });
}
