import { useEffect, useState } from 'react';
import { AlertTriangle, Megaphone, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, Select, Textarea } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useSystemFeatureFlags, useSystemMutations } from '@/lib/systemQueries';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';

const TONE_PREVIEW: Record<'amber' | 'red' | 'green', string> = {
  amber: 'border-amber-200/90 bg-amber-50 text-amber-950',
  red: 'border-red-200/90 bg-red-50 text-red-950',
  green: 'border-brand-green/25 bg-leaf-50 text-brand-green-dark',
};

export default function SystemControlsPage() {
  const { data: flags = [], isLoading } = useSystemFeatureFlags();
  const { updateFlag, clearCache } = useSystemMutations();

  const bannerFlag = flags.find((f) => f.name === 'maintenance_banner');
  const killSwitches = flags.filter((f) => f.name !== 'maintenance_banner');

  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');
  const [bannerTone, setBannerTone] = useState<'amber' | 'red' | 'green'>('amber');
  const [pendingDisable, setPendingDisable] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  useEffect(() => {
    if (!bannerFlag) return;
    setBannerEnabled(bannerFlag.enabled);
    setBannerMessage(String(bannerFlag.conditions?.message ?? 'Scheduled maintenance is in progress. Some services may be briefly unavailable.'));
    const rawTone = bannerFlag.conditions?.tone;
    setBannerTone(rawTone === 'red' || rawTone === 'green' ? rawTone : 'amber');
  }, [bannerFlag]);

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await updateFlag.mutateAsync({
        name: 'maintenance_banner',
        enabled: bannerEnabled,
        conditions: {
          message: bannerMessage.trim() || 'Scheduled maintenance is in progress. Some services may be briefly unavailable.',
          tone: bannerTone,
        },
      });
      setFeedback({ tone: 'green', text: 'Maintenance banner settings saved and applied live.' });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleToggleSwitch = async (name: string, label: string, nextEnabled: boolean) => {
    setFeedback(null);
    setPendingDisable(null);
    try {
      await updateFlag.mutateAsync({ name, enabled: nextEnabled });
      setFeedback({ tone: 'green', text: `${label} ${nextEnabled ? 'enabled' : 'paused'} successfully.` });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const handleClearCache = async () => {
    setFeedback(null);
    try {
      await clearCache.mutateAsync();
      setFeedback({ tone: 'green', text: 'Platform API, status, permission, and view caches cleared.' });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-64 rounded-3xl" />
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-3xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-5">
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

      {/* Maintenance Banner Editor */}
      <section className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 sm:size-10 sm:rounded-2xl">
              <Megaphone className="size-4 sm:size-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">Maintenance Notice Banner</h2>
              <p className="text-[11px] text-ink-500 sm:text-xs">Show a site-wide notice strip at the top of the public storefront.</p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={bannerEnabled}
            onClick={() => setBannerEnabled((v) => !v)}
            className={cn(
              'relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
              bannerEnabled ? 'bg-amber-500' : 'bg-ink-200',
            )}
          >
            <span
              className={cn(
                'pointer-events-none inline-block size-6 transform rounded-full bg-white shadow transition',
                bannerEnabled ? 'translate-x-5' : 'translate-x-0',
              )}
            />
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveBanner(e)} className="mt-3 space-y-3 sm:mt-5 sm:space-y-4">
          <div className="grid gap-3 sm:gap-4 md:grid-cols-[1fr_200px]">
            <Field label="Banner Message">
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  maxLength={280}
                  value={bannerMessage}
                  onChange={(e) => setBannerMessage(e.target.value)}
                  placeholder="Scheduled maintenance tonight from 11:00 PM to 11:30 PM..."
                />
              )}
            </Field>
            <Field label="Visual Tone">
              {(p) => (
                <Select
                  {...p}
                  value={bannerTone}
                  onChange={(e) => setBannerTone(e.target.value as 'amber' | 'red' | 'green')}
                >
                  <option value="amber">Amber Warning</option>
                  <option value="red">Red Urgent</option>
                  <option value="green">Green Notice</option>
                </Select>
              )}
            </Field>
          </div>

          {/* Live Preview */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Live Preview</p>
            <div className={cn('flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-1.5 text-center text-xs font-semibold sm:gap-2 sm:px-4 sm:py-2 sm:text-sm', TONE_PREVIEW[bannerTone])}>
              {bannerTone === 'green'
                ? <Megaphone className="size-3.5 shrink-0 sm:size-4" aria-hidden />
                : <AlertTriangle className="size-3.5 shrink-0 sm:size-4" aria-hidden />}
              <span className="leading-snug">{bannerMessage.trim() || 'Scheduled maintenance is in progress.'}</span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-ink-100 pt-3 sm:pt-4">
            <Badge tone={bannerEnabled ? 'dark' : 'green'}>{bannerEnabled ? 'Will display on save' : 'Hidden on save'}</Badge>
            <Button type="submit" size="sm" disabled={updateFlag.isPending}>
              <Save className="size-4" aria-hidden />
              {updateFlag.isPending ? 'Saving...' : 'Save Banner Settings'}
            </Button>
          </div>
        </form>
      </section>

      {/* Feature Kill Switches */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-brand-black">Feature Kill Switches</h2>
          <p className="text-xs text-ink-500">
            Immediately pause or resume critical platform capabilities without redeploying. Every toggle is audit-logged.
          </p>
        </div>

        {(
          [
            { title: 'Commerce & Checkout', categories: ['commerce'] },
            { title: 'VIP & Loyalty Programs', categories: ['loyalty'] },
            { title: 'Workforce & Operations', categories: ['workforce', 'operations'] },
            { title: 'Authentication & Experience', categories: ['auth', 'experience'] },
          ] as const
        ).map((group) => {
          const groupFlags = killSwitches.filter((f) =>
            (group.categories as readonly string[]).includes(f.category),
          );
          if (groupFlags.length === 0) return null;
          const pausedInGroup = groupFlags.filter((f) => !f.enabled).length;

          return (
            <div key={group.title} className="space-y-2.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-ink-600">
                  {group.title}
                </h3>
                <Badge
                  tone={pausedInGroup > 0 ? 'muted' : 'green'}
                  className={cn(
                    'px-2 py-0.5 text-[10px]',
                    pausedInGroup > 0 && 'bg-red-100 text-red-800 ring-red-200',
                  )}
                >
                  {pausedInGroup > 0 ? `${pausedInGroup} paused` : `${groupFlags.length} active`}
                </Badge>
              </div>
              <div className="grid gap-2.5 sm:gap-4 md:grid-cols-2">
                {groupFlags.map((flag) => {
                  const confirming = pendingDisable === flag.name;
                  return (
                    <article key={flag.name} className="rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:rounded-3xl sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <h4 className="font-display text-sm font-bold text-brand-black sm:text-base">{flag.label}</h4>
                            <Badge
                              tone={flag.enabled ? 'green' : 'muted'}
                              className={!flag.enabled ? 'bg-red-100 text-red-800 ring-red-200' : undefined}
                            >
                              {flag.enabled ? 'ACTIVE' : 'PAUSED'}
                            </Badge>
                          </div>
                          <p className="text-xs text-ink-500">{flag.description}</p>
                          <p className="font-mono text-[11px] text-ink-400">{flag.name}</p>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={flag.enabled}
                          aria-label={`Toggle ${flag.label}`}
                          disabled={updateFlag.isPending}
                          onClick={() => {
                            if (flag.enabled) {
                              setPendingDisable(flag.name);
                            } else {
                              void handleToggleSwitch(flag.name, flag.label, true);
                            }
                          }}
                          className={cn(
                            'relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50',
                            flag.enabled ? 'bg-brand-green-dark' : 'bg-ink-300',
                          )}
                        >
                          <span
                            className={cn(
                              'pointer-events-none inline-block size-6 transform rounded-full bg-white shadow transition',
                              flag.enabled ? 'translate-x-5' : 'translate-x-0',
                            )}
                          />
                        </button>
                      </div>

                      {confirming && (
                        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                            <div className="space-y-2">
                              <p className="font-semibold">Pause {flag.label} immediately?</p>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  className="bg-amber-600 text-white hover:bg-amber-700"
                                  disabled={updateFlag.isPending}
                                  onClick={() => void handleToggleSwitch(flag.name, flag.label, false)}
                                >
                                  Confirm Pause
                                </Button>
                                <Button type="button" size="sm" variant="outline" onClick={() => setPendingDisable(null)}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {/* Safe Cache Maintenance */}
      <section className="flex flex-col gap-3 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:rounded-3xl sm:p-5">
        <div className="flex items-start gap-2.5 sm:gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10 sm:rounded-2xl">
            <ShieldCheck className="size-4 sm:size-5" aria-hidden />
          </span>
          <div>
            <h3 className="font-display text-sm font-bold text-brand-black sm:text-base">Safe Cache Maintenance</h3>
            <p className="text-[11px] text-ink-500 sm:text-xs">
              Refreshes API response cache, platform status flags, Spatie role/permission cache, and compiled views without clearing user sessions.
            </p>
          </div>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void handleClearCache()} disabled={clearCache.isPending} className="shrink-0 self-start sm:self-auto">
          <Trash2 className="size-4" aria-hidden />
          {clearCache.isPending ? 'Clearing...' : 'Clear Platform Cache'}
        </Button>
      </section>
    </div>
  );
}
