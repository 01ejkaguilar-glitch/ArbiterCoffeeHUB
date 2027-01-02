import { useEffect, useState } from 'react';
import { Bell, CreditCard, Globe, Mail, RefreshCw, Send, Smartphone, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { useSystemControlMutations, useSystemIntegrations } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function SystemIntegrationsPage() {
  const { user } = useAuth();
  const { data, isLoading, isFetching, refetch } = useSystemIntegrations();
  const { sendTestEmail, sendTestPush } = useSystemControlMutations();

  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingChannel, setTestingChannel] = useState<'web' | 'native' | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  useEffect(() => {
    if (!testEmailTo && user?.email) {
      setTestEmailTo(user.email);
    }
  }, [user?.email, testEmailTo]);

  const handleTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await sendTestEmail.mutateAsync(testEmailTo.trim());
      setFeedback({ tone: 'green', text: `Diagnostic email sent to ${res.data.to} via "${res.data.mailer}".` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleTestPush = async (channel: 'web' | 'native') => {
    setFeedback(null);
    setTestingChannel(channel);
    try {
      const res = await sendTestPush.mutateAsync(channel);
      const expired = res.data.expired ?? res.data.removed ?? 0;
      const label = channel === 'native' ? 'Android FCM push' : 'Web Push';
      setFeedback({
        tone: 'green',
        text: `${label} test complete: ${res.data.sent ?? 0} sent, ${res.data.failed ?? 0} failed, ${expired} expired removed.`,
      });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    } finally {
      setTestingChannel(null);
    }
  };

  if (isLoading || !data) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-3xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="flex items-start justify-between gap-2 sm:items-center sm:gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">External Integrations &amp; Test Bench</h2>
          <p className="text-[11px] text-ink-500 sm:text-xs">
            Status flags only — API keys, OAuth secrets, VAPID private keys, and SMTP passwords are never exposed.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Refresh integrations"
          className="size-8 shrink-0 p-0 sm:h-9 sm:w-auto sm:px-3.5"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={cn('size-3.5 sm:size-4', isFetching && 'animate-spin')} aria-hidden />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      {feedback && (
        <div
          className={cn(
            'rounded-2xl border px-4 py-3 text-sm font-medium',
            feedback.tone === 'green' ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark' : 'border-red-200 bg-red-50 text-red-700',
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* Integration Status Cards */}
      <div className="grid gap-2.5 sm:gap-4 md:grid-cols-2">
        {/* Google OAuth */}
        <article className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10 sm:rounded-2xl">
                <Globe className="size-4 sm:size-5" aria-hidden />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold sm:text-base">Google OAuth Sign-In</h3>
                <p className="text-[11px] text-ink-500 sm:text-xs">Mode: {data.google_oauth.mode}</p>
              </div>
            </div>
            <Badge tone={data.google_oauth.configured && data.google_oauth.kill_switch_enabled ? 'green' : 'muted'}>
              {!data.google_oauth.configured ? 'NOT SET' : data.google_oauth.kill_switch_enabled ? 'READY' : 'PAUSED'}
            </Badge>
          </div>
          <dl className="mt-2.5 space-y-1 text-xs text-ink-600 sm:mt-4 sm:space-y-1.5">
            <div className="flex justify-between"><dt>Client ID</dt><dd className="font-semibold text-brand-black">{data.google_oauth.client_id_set ? 'Configured' : 'Missing'}</dd></div>
            <div className="flex justify-between"><dt>Client Secret</dt><dd className="font-semibold text-brand-black">{data.google_oauth.client_secret_set ? 'Configured' : 'Missing'}</dd></div>
            <div className="flex justify-between"><dt>Kill Switch</dt><dd className="font-semibold text-brand-black">{data.google_oauth.kill_switch_enabled ? 'Enabled' : 'Disabled'}</dd></div>
            {data.google_oauth.redirect_uri && (
              <div className="pt-1 text-[11px] text-ink-500">
                Redirect URI: <span className="break-all font-mono text-ink-700">{data.google_oauth.redirect_uri}</span>
              </div>
            )}
          </dl>
        </article>

        {/* Realtime / Broadcasting */}
        <article className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10 sm:rounded-2xl">
                <Wifi className="size-4 sm:size-5" aria-hidden />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold sm:text-base">Realtime Broadcasting</h3>
                <p className="text-[11px] text-ink-500 sm:text-xs">
                  Driver: {data.realtime.driver}
                  {data.realtime.cluster ? ` (Cluster: ${data.realtime.cluster})` : ''}
                </p>
              </div>
            </div>
            <Badge tone={data.realtime.configured ? 'green' : 'muted'}>
              {data.realtime.configured ? 'LIVE' : 'POLLING'}
            </Badge>
          </div>
          <p className="mt-2.5 text-xs text-ink-600 sm:mt-4">
            {data.realtime.configured
              ? `Events broadcast through "${data.realtime.driver}".`
              : 'Broadcasting is disabled; staff consoles fall back cleanly to HTTP polling.'}
          </p>
        </article>

        {/* Web Push */}
        <article className="flex flex-col justify-between rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10 sm:rounded-2xl">
                  <Bell className="size-4 sm:size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold sm:text-base">Web Push (VAPID)</h3>
                  <p className="max-w-52 truncate text-[11px] text-ink-500 sm:text-xs">{data.web_push.subject || 'No subject set'}</p>
                </div>
              </div>
              <Badge tone={data.web_push.configured ? 'green' : 'muted'}>
                {data.web_push.configured ? 'READY' : 'NOT SET'}
              </Badge>
            </div>
            <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:mt-4">
              <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
                <dt className="text-[11px] text-ink-500 sm:text-xs">Active Devices</dt>
                <dd className="mt-0.5 font-display text-lg font-bold tabular-nums text-brand-black">
                  {data.web_push.active_subscriptions_count}
                </dd>
              </div>
              <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
                <dt className="text-[11px] text-ink-500 sm:text-xs">Your Devices</dt>
                <dd className="mt-0.5 font-display text-lg font-bold tabular-nums text-brand-green-dark">
                  {data.web_push.my_subscriptions_count}
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-3 border-t border-ink-100 pt-2.5 sm:mt-4 sm:pt-3">
            <Button
              type="button"
              size="sm"
              className="w-full"
              disabled={!data.web_push.configured || sendTestPush.isPending}
              onClick={() => void handleTestPush('web')}
            >
              <Send className="size-4" aria-hidden />
              {testingChannel === 'web' ? 'Sending...' : 'Send Test Web Push'}
            </Button>
          </div>
        </article>

        {/* Android Push (FCM v1) */}
        <article className="flex flex-col justify-between rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10 sm:rounded-2xl">
                  <Smartphone className="size-4 sm:size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold sm:text-base">Android Push (FCM v1)</h3>
                  <p className="max-w-52 truncate text-[11px] text-ink-500 sm:text-xs">
                    {data.fcm_push?.project_id ? `Project: ${data.fcm_push.project_id}` : 'Firebase service account not set'}
                  </p>
                </div>
              </div>
              <Badge tone={data.fcm_push?.configured ? 'green' : 'muted'}>
                {data.fcm_push?.configured ? 'READY' : 'NOT SET'}
              </Badge>
            </div>
            <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:mt-4">
              <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
                <dt className="text-[11px] text-ink-500 sm:text-xs">Active Android Devices</dt>
                <dd className="mt-0.5 font-display text-lg font-bold tabular-nums text-brand-black">
                  {data.fcm_push?.active_devices_count ?? 0}
                </dd>
              </div>
              <div className="rounded-xl bg-ink-50 p-2.5 sm:rounded-2xl sm:p-3">
                <dt className="text-[11px] text-ink-500 sm:text-xs">Your Android Devices</dt>
                <dd className="mt-0.5 font-display text-lg font-bold tabular-nums text-brand-green-dark">
                  {data.fcm_push?.my_devices_count ?? 0}
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-3 border-t border-ink-100 pt-2.5 sm:mt-4 sm:pt-3">
            <Button
              type="button"
              size="sm"
              className="w-full"
              disabled={!data.fcm_push?.configured || sendTestPush.isPending}
              onClick={() => void handleTestPush('native')}
            >
              <Send className="size-4" aria-hidden />
              {testingChannel === 'native' ? 'Sending...' : 'Send Test Android Push'}
            </Button>
          </div>
        </article>

        {/* Mail / SMTP */}
        <article className="flex flex-col justify-between rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10 sm:rounded-2xl">
                  <Mail className="size-4 sm:size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold sm:text-base">Email / SMTP</h3>
                  <p className="text-[11px] text-ink-500 sm:text-xs">
                    Mailer: {data.mail.mailer}
                    {data.mail.host ? ` · ${data.mail.host}:${data.mail.port}` : ''}
                  </p>
                </div>
              </div>
              <Badge tone={data.mail.configured ? 'green' : 'muted'}>{data.mail.status_label}</Badge>
            </div>
            <p className="mt-2 text-[11px] text-ink-500 sm:text-xs">
              From: <strong className="text-ink-700">{data.mail.from_name}</strong> &lt;{data.mail.from_address}&gt;
            </p>
          </div>

          <form onSubmit={(e) => void handleTestEmail(e)} className="mt-3 flex items-end gap-2 border-t border-ink-100 pt-2.5 sm:mt-4 sm:pt-3">
            <Field label="Diagnostic recipient" className="min-w-0 flex-1 space-y-1">
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  required
                  className="h-9 text-xs sm:h-10 sm:text-sm"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="you@arbitercoffeeshop.com"
                />
              )}
            </Field>
            <Button type="submit" size="sm" className="h-9 shrink-0 px-3 sm:h-10" disabled={sendTestEmail.isPending}>
              <Send className="size-3.5 sm:size-4" aria-hidden />
              <span className="sm:hidden">{sendTestEmail.isPending ? '...' : 'Send'}</span>
              <span className="hidden sm:inline">{sendTestEmail.isPending ? 'Sending...' : 'Send Test Email'}</span>
            </Button>
          </form>
        </article>
      </div>

      {/* Payment Gateways */}
      <section className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="size-4.5 text-brand-green-dark sm:size-5" aria-hidden />
            <h3 className="font-display text-sm font-bold sm:text-base">Payment Gateways</h3>
          </div>
          <span className="text-[11px] text-ink-500 tabular-nums sm:text-xs">
            24h: <strong className="text-brand-black">{data.payments.payments_24h_count}</strong> tx ·{' '}
            <strong className={cn(data.payments.failed_payments_24h_count > 0 ? 'text-red-600' : 'text-ink-700')}>
              {data.payments.failed_payments_24h_count} failed
            </strong>
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
          {Object.entries(data.payments.gateways).map(([name, info]) => {
            const configured = info.configured;
            const isDefault = data.payments.default_gateway === name;
            return (
              <div key={name} className="rounded-xl border border-ink-100 bg-ink-50 p-2.5 text-xs sm:rounded-2xl sm:p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold uppercase text-brand-black">{name}</span>
                  {isDefault && <span className="text-[10px] font-semibold text-brand-green-dark">Default</span>}
                </div>
                <div className="mt-2">
                  <Badge tone={configured ? 'green' : 'muted'}>
                    {configured ? 'Ready' : 'Not set'}
                  </Badge>
                </div>
                {'mode' in info && info.mode && (
                  <p className="mt-1.5 text-[11px] text-ink-500">Mode: {info.mode}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
