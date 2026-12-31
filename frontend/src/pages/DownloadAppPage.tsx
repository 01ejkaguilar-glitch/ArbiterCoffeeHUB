import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  QrCode,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/primitives';
import { usePwaInstall } from '@/lib/pwaInstall';
import { formatDate } from '@/lib/utils';

interface AndroidReleaseMeta {
  version: string;
  buildNumber?: number;
  apkUrl: string;
  sha256?: string;
  sizeBytes?: number;
  buildType?: string;
  releasedAt?: string;
}

const APP_PAGE_URL = 'https://arbitercoffeeshop.com/app';

function formatMegabytes(bytes?: number): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DownloadAppPage() {
  const { install, canInstall } = usePwaInstall();
  const [release, setRelease] = useState<AndroidReleaseMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    let active = true;
    void fetch(`/downloads/android-latest.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as AndroidReleaseMeta;
      })
      .then((data) => {
        if (active && data?.apkUrl) setRelease(data);
      })
      .catch(() => {
        // Direct APK not published yet — graceful fallback below
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });

    void QRCode.toDataURL(APP_PAGE_URL, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0c1f14', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const sizeLabel = formatMegabytes(release?.sizeBytes);

  return (
    <>
      <Seo
        title="Get the App"
        description="Download the free Arbiter Coffee Shop Android APK or install the iPhone & desktop web app for faster ordering, live updates, and your Arbiter Pass QR."
        path="/app"
      />

      <PageHero
        eyebrow="Mobile App · Free"
        title="Get the Arbiter Coffee App"
        description="Order ahead, track live orders, unlock your Arbiter Pass QR, and receive automatic over-the-air updates."
      />

      <section className="section pt-6 sm:pt-12">
        <div className="container-page space-y-6">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Android Direct APK Card */}
            <article className="flex flex-col rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:p-7 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-leaf-50 text-brand-green-dark">
                    <Smartphone className="size-6" aria-hidden />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold tracking-[0.16em] text-brand-green-dark uppercase">
                      Android · Direct Download
                    </p>
                    <h2 className="font-display text-xl font-bold text-brand-black sm:text-2xl">
                      Install Android App (.apk)
                    </h2>
                  </div>
                </div>
                <Badge tone={release ? 'green' : 'muted'}>
                  {release ? `v${release.version}` : loadingMeta ? 'Checking...' : 'Coming Soon'}
                </Badge>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-ink-600">
                Install once directly from <strong>arbitercoffeeshop.com</strong> — no Play Store
                account needed, 100% free, and future updates install automatically over-the-air.
              </p>

              {release ? (
                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={release.apkUrl}
                      download="arbiter-coffee.apk"
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand-green-dark px-6 text-sm font-semibold text-white shadow-soft transition-colors hover:bg-brand-green"
                    >
                      <Download className="size-4" aria-hidden />
                      Download Android App (.apk)
                    </a>
                    {sizeLabel && (
                      <span className="rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-700">
                        {sizeLabel}
                      </span>
                    )}
                    {release.releasedAt && (
                      <span className="text-xs text-ink-500">
                        Updated {formatDate(release.releasedAt)}
                      </span>
                    )}
                  </div>

                  {release.sha256 && (
                    <p className="flex items-center gap-1.5 font-mono text-[11px] text-ink-500 break-all">
                      <ShieldCheck className="size-3.5 shrink-0 text-brand-green-dark" aria-hidden />
                      SHA-256: {release.sha256.slice(0, 20)}…{release.sha256.slice(-8)}
                    </p>
                  )}

                  <ol className="space-y-2 rounded-2xl border border-ink-100 bg-ink-50/70 p-4 text-xs text-ink-700 sm:text-sm">
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                      <span>Tap <strong>Download Android App (.apk)</strong> and wait for it to finish.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                      <span>Open the file and allow <strong>Install unknown apps</strong> for Chrome once.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                      <span>Open <strong>Arbiter Coffee Shop</strong> and sign in — future updates arrive automatically!</span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="mt-5 space-y-3 rounded-2xl border border-dashed border-ink-200 bg-ink-50/60 p-4">
                  <p className="text-sm font-medium text-brand-black">
                    The signed Android APK is being prepared for its first release.
                  </p>
                  <p className="text-xs text-ink-500">
                    In the meantime, you can install the instant Web App (same features, offline menu &amp; alerts) right now:
                  </p>
                  {canInstall && (
                    <Button size="sm" onClick={() => void install()}>
                      <Download className="size-4" aria-hidden /> Install Web App Now
                    </Button>
                  )}
                </div>
              )}

              <div className="mt-auto pt-5">
                <div className="flex items-center gap-2 text-xs text-ink-500">
                  <RefreshCw className="size-3.5 text-brand-green-dark" aria-hidden />
                  Self-hosted live updates from <span className="font-mono">arbitercoffeeshop.com/ota</span>
                </div>
              </div>
            </article>

            {/* iOS & Counter QR Column */}
            <div className="space-y-5 lg:col-span-5">
              {/* iPhone / iPad PWA Card */}
              <article className="rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:p-6">
                <p className="text-[11px] font-bold tracking-[0.16em] text-brand-green-dark uppercase">
                  iPhone · iPad · Desktop
                </p>
                <h2 className="mt-1 font-display text-lg font-bold text-brand-black sm:text-xl">
                  Install via Safari (Free)
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-ink-600 sm:text-sm">
                  Apple does not allow free website downloads, so iPhone users get our full-screen
                  Home Screen app with push notifications and instant updates:
                </p>
                <ol className="mt-3 space-y-2 text-xs text-ink-700 sm:text-sm">
                  <li>1. Open <strong>arbitercoffeeshop.com</strong> in <strong>Safari</strong>.</li>
                  <li>
                    2. Tap <Share className="inline size-3.5 align-text-bottom text-brand-green-dark" aria-label="Share" /> <strong>Share</strong> at the bottom of the screen.
                  </li>
                  <li>3. Select <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
                </ol>
              </article>

              {/* Shop Counter QR Card */}
              <article className="flex items-center gap-4 rounded-3xl border border-brand-green/20 bg-leaf-50/70 p-5 shadow-soft">
                <div className="flex size-28 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-xs">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt="QR code for https://arbitercoffeeshop.com/app"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <QrCode className="size-10 text-ink-300" aria-hidden />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold tracking-[0.14em] text-brand-green-dark uppercase">
                    Scan at the Counter
                  </p>
                  <p className="mt-1 font-display text-base font-bold text-brand-black">
                    Share this page
                  </p>
                  <p className="mt-1 text-xs text-ink-600">
                    Scan with any phone camera to open <span className="font-mono font-semibold text-brand-black">arbitercoffeeshop.com/app</span>.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
