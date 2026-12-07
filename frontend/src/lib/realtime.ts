import type Echo from 'laravel-echo';
import type Pusher from 'pusher-js';
import { API_ORIGIN } from '@/lib/api';

declare global {
  interface Window {
    Pusher?: typeof Pusher;
  }
}

export type RealtimeClient = Echo<'reverb'>;

export function isReverbConfigured(): boolean {
  return Boolean(import.meta.env.VITE_REVERB_APP_KEY);
}

/**
 * Lazily loads laravel-echo & pusher-js and initializes a Reverb Echo client
 * ONLY when VITE_REVERB_APP_KEY is configured; returns null otherwise.
 */
export async function createEchoClient(token: string): Promise<RealtimeClient | null> {
  const key = import.meta.env.VITE_REVERB_APP_KEY as string | undefined;
  if (!key) return null;

  const [{ default: EchoClass }, { default: PusherClass }] = await Promise.all([
    import('laravel-echo'),
    import('pusher-js'),
  ]);

  window.Pusher = PusherClass;

  const scheme = (import.meta.env.VITE_REVERB_SCHEME as string | undefined) ?? 'http';
  const port = Number(import.meta.env.VITE_REVERB_PORT ?? (scheme === 'https' ? 443 : 8080));
  const host = (import.meta.env.VITE_REVERB_HOST as string | undefined) ?? window.location.hostname;

  return new EchoClass<'reverb'>({
    broadcaster: 'reverb',
    key,
    wsHost: host,
    wsPort: port,
    wssPort: port,
    forceTLS: scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint: `${API_ORIGIN}/broadcasting/auth`,
    auth: {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    },
  });
}
