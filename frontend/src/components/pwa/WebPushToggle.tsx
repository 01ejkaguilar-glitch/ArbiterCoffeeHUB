import { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  fetchPushStatus,
  getBrowserPushSubscription,
  isPushSupported,
  subscribeToWebPush,
  unsubscribeFromWebPush,
} from '@/lib/webPush';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export function WebPushToggle({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const supported = isPushSupported();
  const [subscribed, setSubscribed] = useState(false);
  const [otherDeviceSubscribed, setOtherDeviceSubscribed] = useState(false);
  const [vapidConfigured, setVapidConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [status, browserSub] = await Promise.all([
          fetchPushStatus(),
          getBrowserPushSubscription(),
        ]);
        if (!active) return;
        setVapidConfigured(status.vapid_configured);
        setSubscribed(Boolean(browserSub));
        setOtherDeviceSubscribed(!browserSub && status.subscribed);
      } catch {
        // Ignore initial status failure when offline
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleToggle = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      if (subscribed) {
        await unsubscribeFromWebPush();
        setSubscribed(false);
        setMessage('Browser push alerts turned off.');
      } else {
        await subscribeToWebPush();
        setSubscribed(true);
        setMessage('Browser push alerts enabled!');
      }
    } catch (err) {
      setError(err instanceof Error && !('response' in err) ? err.message : errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const isDark = variant === 'dark';

  return (
    <div
      className={cn(
        'rounded-3xl border p-5 sm:p-6',
        isDark ? 'border-white/10 bg-white/5 text-white' : 'border-ink-100 bg-white text-brand-black shadow-soft',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              isDark ? 'bg-brand-green/20 text-brand-green' : 'bg-leaf-50 text-brand-green-dark',
            )}
          >
            {subscribed ? <Bell className="size-5" aria-hidden /> : <BellOff className="size-5" aria-hidden />}
          </span>
          <div>
            <h3 className="font-display text-lg font-bold">Browser Push Alerts</h3>
            <p className={cn('text-sm', isDark ? 'text-white/65' : 'text-ink-500')}>
              {!supported
                ? 'Push notifications are not supported by this browser.'
                : !vapidConfigured
                  ? 'Push keys are not configured on the server yet.'
                  : subscribed
                    ? 'Active on this device for order updates and shift alerts.'
                    : otherDeviceSubscribed
                      ? 'Enabled on another device. Click Enable Push to activate this browser.'
                      : 'Get notified even when the tab is in the background.'}
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant={subscribed ? (isDark ? 'secondary' : 'outline') : 'primary'}
          disabled={!supported || !vapidConfigured || loading}
          loading={busy}
          onClick={() => void handleToggle()}
        >
          {subscribed ? 'Disable Push' : 'Enable Push'}
        </Button>
      </div>

      {message && (
        <p role="status" className={cn('mt-3 flex items-center gap-1.5 text-xs font-medium', isDark ? 'text-brand-green' : 'text-brand-green-dark')}>
          <CheckCircle2 className="size-4" /> {message}
        </p>
      )}
      {error && (
        <p role="alert" className={cn('mt-3 text-xs', isDark ? 'text-red-300' : 'text-red-600')}>{error}</p>
      )}
    </div>
  );
}
