import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Crown } from 'lucide-react';
import { cn, formatDate } from '@/lib/utils';

export function ArbiterPassCard({
  passNumber,
  memberName,
  expiresAt,
  side = 'front',
  discountPercent = 5,
  className,
}: {
  passNumber: string;
  memberName: string;
  expiresAt?: string | null;
  side?: 'front' | 'back';
  discountPercent?: number;
  className?: string;
}) {
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    if (side !== 'back' || !passNumber) return;
    let active = true;
    QRCode.toDataURL(passNumber, {
      width: 280,
      margin: 1,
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
  }, [passNumber, side]);

  return (
    <div
      className={cn(
        'relative aspect-[85.6/53.98] w-full overflow-hidden rounded-2xl bg-linear-to-br from-[#101411] via-[#141916] to-[#091810] p-4 text-white shadow-lift sm:p-5',
        className,
      )}
    >
      {/* Subtle gold inner border */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-2 rounded-xl border border-[#d9b15e]/55"
      />
      {/* Emerald radial accent */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full bg-brand-green/30 blur-2xl"
      />

      {side === 'front' ? (
        <div className="relative flex h-full flex-col justify-between p-1">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/mark-color.png"
              alt=""
              className="size-8 rounded-full bg-white object-contain p-1 sm:size-9"
            />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold leading-tight text-white sm:text-base">
                Arbiter Coffee
              </p>
              <p className="text-[9px] tracking-[0.14em] text-emerald-100/75 uppercase">
                Est. 2023 · Oriental Mindoro
              </p>
            </div>
          </div>

          <div>
            <p className="font-display text-2xl font-bold tracking-wide text-[#d9b15e] sm:text-3xl">
              ARBITER PASS
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.22em] text-[#e6c884] uppercase">
              <Crown className="size-3" aria-hidden /> VIP Member
            </p>
            <p className="mt-1 font-display text-[11px] italic text-white/75">
              Your Coffee. Your Community.
            </p>
          </div>

          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[9px] font-semibold tracking-[0.14em] text-[#d9b15e]/80 uppercase">
                Member
              </p>
              <p className="truncate text-xs font-bold text-white sm:text-sm">
                {memberName}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[9px] font-semibold tracking-[0.14em] text-[#d9b15e]/80 uppercase">
                Valid Until
              </p>
              <p className="font-mono text-[11px] font-semibold text-white">
                {expiresAt ? formatDate(expiresAt) : '1 Year'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative flex h-full items-center gap-3 p-1 sm:gap-4">
          <div className="flex h-full min-w-0 flex-1 flex-col justify-between">
            <div>
              <p className="font-display text-xs font-bold tracking-wide text-[#d9b15e] sm:text-sm">
                ARBITER PASS · VIP
              </p>
              <ul className="mt-2 space-y-1 text-[10px] leading-snug text-white/90 sm:text-[11px]">
                <li>• {discountPercent}% off entire order (POS &amp; Online)</li>
                <li>• 1 Free Drink in your birth month</li>
                <li>• Early coffee releases &amp; event invites</li>
              </ul>
            </div>
            <div className="rounded-lg border border-[#d9b15e]/45 bg-[#d9b15e]/12 px-2.5 py-1.5">
              <p className="text-[8px] font-bold tracking-[0.14em] text-[#e6c884] uppercase">
                Pass Number
              </p>
              <p className="truncate font-mono text-[11px] font-bold text-white sm:text-xs">
                {passNumber}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center rounded-xl bg-white p-1.5 text-center shadow-sm sm:p-2">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`QR code for ${passNumber}`}
                className="size-24 object-contain sm:size-28"
              />
            ) : (
              <div className="size-24 animate-pulse rounded bg-ink-100 sm:size-28" />
            )}
            <span className="mt-1 text-[8px] font-bold tracking-[0.14em] text-[#0c1f14]">
              SCAN AT POS
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
