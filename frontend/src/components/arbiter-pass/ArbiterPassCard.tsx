import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { cn } from '@/lib/utils';

export function formatPassExpiryMmYyyy(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(date.getTime())) {
    const fallback = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    const fm = String(fallback.getMonth() + 1).padStart(2, '0');
    return `${fm}/${fallback.getFullYear()}`;
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).formatToParts(date);
  const month = parts.find((p) => p.type === 'month')?.value ?? '12';
  const year = parts.find((p) => p.type === 'year')?.value ?? String(date.getFullYear());
  return `${month}/${year}`;
}

const NAME_SUFFIXES = new Set(['JR', 'JR.', 'SR', 'SR.', 'II', 'III', 'IV', 'V']);

export function splitMemberName(fullName: string): { firstLine: string; lastLine: string | null } {
  const parts = fullName.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstLine: 'MEMBER', lastLine: null };
  if (parts.length === 1) return { firstLine: parts[0], lastLine: null };
  if (parts.length >= 3 && NAME_SUFFIXES.has(parts[parts.length - 1])) {
    return {
      firstLine: parts.slice(0, -2).join(' '),
      lastLine: parts.slice(-2).join(' '),
    };
  }
  return {
    firstLine: parts.slice(0, -1).join(' '),
    lastLine: parts[parts.length - 1],
  };
}

export function ArbiterPassCard({
  passNumber,
  cardNumber,
  memberName,
  expiresAt,
  side = 'front',
  className,
}: {
  passNumber: string;
  cardNumber?: string | null;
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
      width: 480,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#07150d', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [passNumber, side]);

  const cardNumberText = (cardNumber || 'ARB 2026 1231 0001').toUpperCase();
  const expiryText = formatPassExpiryMmYyyy(expiresAt);

  return (
    <div
      className={cn(
        '@container relative aspect-[713/1091] w-full overflow-hidden rounded-2xl bg-[#040e07] text-white shadow-lift select-none',
        className,
      )}
      style={{ fontFamily: "'Montserrat', 'Inter', system-ui, sans-serif" }}
    >
      <img
        src={
          side === 'front'
            ? '/images/arbiter-pass/front-blank.png'
            : '/images/arbiter-pass/back-blank.png'
        }
        alt=""
        aria-hidden
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {side === 'front' ? (() => {
        const { firstLine, lastLine } = splitMemberName(memberName);
        return (
          <div
            className="absolute"
            style={{
              left: '11.1%',
              top: '87.6%',
              right: '11%',
            }}
          >
            <p
              className="font-semibold uppercase text-white"
              style={{
                fontSize: '3.35cqw',
                lineHeight: 1.2,
                letterSpacing: '0.03em',
              }}
            >
              <span className="block truncate">{firstLine}</span>
              {lastLine && <span className="block truncate">{lastLine}</span>}
            </p>
          </div>
        );
      })() : (
        <>
          {/* Opaque white QR container covering the 3 placeholder squares on back-blank.png */}
          <div
            className="absolute flex items-center justify-center rounded-[2.2cqw] bg-white p-[1.8cqw]"
            style={{
              left: '40.0%',
              top: '9.2%',
              width: '40.8%',
              height: '26.6%',
            }}
          >
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`QR code for ${passNumber}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="h-full w-full animate-pulse rounded bg-ink-100" />
            )}
          </div>

          {/* Scan at Counter label inside bottom chin of QR card */}
          <div
            className="absolute flex items-center justify-center"
            style={{
              left: '37.0%',
              width: '46.8%',
              top: '35.7%',
              height: '6.3%',
            }}
          >
            <span
              className="whitespace-nowrap font-bold uppercase text-[#07150d]"
              style={{
                fontSize: '2.45cqw',
                letterSpacing: '0.12em',
                lineHeight: 1,
              }}
            >
              SCAN AT COUNTER
            </span>
          </div>

          {/* Card Number */}
          <p
            className="absolute whitespace-nowrap font-extrabold text-white"
            style={{
              left: '29.1%',
              top: '51.0%',
              right: '6%',
              fontSize: '4.3cqw',
              lineHeight: 1,
              letterSpacing: '0.02em',
            }}
          >
            {cardNumberText}
          </p>

          {/* Expiry Date (MM/YYYY) */}
          <p
            className="absolute whitespace-nowrap font-extrabold text-white tabular-nums"
            style={{
              left: '41.3%',
              top: '56.8%',
              right: '6%',
              fontSize: '4.3cqw',
              lineHeight: 1,
              letterSpacing: '0.02em',
            }}
          >
            {expiryText}
          </p>

          {/* Arbiter Pass Number (QR verification token) */}
          <p
            className="absolute whitespace-nowrap font-extrabold uppercase text-white"
            style={{
              left: '29.2%',
              top: '64.8%',
              right: '6%',
              fontSize: '4.05cqw',
              lineHeight: 1,
              letterSpacing: '0.015em',
            }}
          >
            {passNumber}
          </p>
        </>
      )}
    </div>
  );
}
