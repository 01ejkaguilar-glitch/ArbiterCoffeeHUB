export interface ParsedSentryDsn {
  endpoint: string;
  publicKey: string;
}

export function parseSentryDsn(dsn: string | undefined | null): ParsedSentryDsn | null {
  if (!dsn) return null;
  try {
    const url = new URL(dsn.trim());
    if (!url.username || !url.host) return null;
    const segments = url.pathname.split('/').filter(Boolean);
    const projectId = segments.pop();
    if (!projectId) return null;
    const prefix = segments.length > 0 ? `/${segments.join('/')}` : '';
    return {
      endpoint: `${url.protocol}//${url.host}${prefix}/api/${projectId}/envelope/`,
      publicKey: url.username,
    };
  } catch {
    return null;
  }
}

export function normalizeError(err: unknown): { name: string; message: string; stack?: string } {
  if (err instanceof Error) {
    return { name: err.name, message: err.message, stack: err.stack };
  }
  if (typeof err === 'string') {
    return { name: 'Error', message: err };
  }
  return { name: 'UnknownError', message: 'An unexpected error occurred.' };
}

export function captureException(error: unknown, context?: Record<string, unknown>): void {
  const normalized = normalizeError(error);

  if (import.meta.env.DEV) {
    console.error('[Arbiter Monitoring]', normalized, context);
  }

  const parsed = parseSentryDsn(import.meta.env.VITE_SENTRY_DSN as string | undefined);
  if (!parsed || typeof fetch !== 'function') return;

  const eventId = crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : String(Date.now());
  const header = JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn: import.meta.env.VITE_SENTRY_DSN });
  const itemHeader = JSON.stringify({ type: 'event' });
  const payload = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: 'javascript',
    environment: import.meta.env.MODE,
    exception: {
      values: [{ type: normalized.name, value: normalized.message }],
    },
    extra: { ...context, stack: normalized.stack },
  });

  void fetch(parsed.endpoint, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/x-sentry-envelope' },
    body: `${header}\n${itemHeader}\n${payload}`,
  }).catch(() => {
    // Never throw inside error reporter
  });
}

let handlersInstalled = false;

export function initGlobalErrorHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    captureException(event.error ?? event.message, {
      source: event.filename,
      line: event.lineno,
      column: event.colno,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    captureException(event.reason, { type: 'unhandledrejection' });
  });
}
