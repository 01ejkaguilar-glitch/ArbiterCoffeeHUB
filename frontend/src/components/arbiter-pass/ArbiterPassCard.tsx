import { useEffect, useMemo, useState } from 'react';
import {
  formatPassExpiryMmYyyy,
  getArbiterPassRenderKey,
  getCachedArbiterPassDataUrl,
  renderArbiterPassDataUrl,
  splitMemberName,
} from '@/lib/arbiterPassPrint';
import { cn } from '@/lib/utils';

export { formatPassExpiryMmYyyy, splitMemberName };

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
  const pass = useMemo(
    () => ({
      pass_number: passNumber,
      card_number: cardNumber ?? null,
      member_name: memberName,
      expires_at: expiresAt ?? null,
    }),
    [passNumber, cardNumber, memberName, expiresAt],
  );

  const renderKey = useMemo(() => getArbiterPassRenderKey(pass, side), [pass, side]);
  const [rendered, setRendered] = useState<{ key: string; url: string } | null>(() => {
    const cached = getCachedArbiterPassDataUrl(pass, side);
    return cached ? { key: renderKey, url: cached } : null;
  });

  useEffect(() => {
    let active = true;
    const cached = getCachedArbiterPassDataUrl(pass, side);
    if (cached) {
      setRendered((prev) => (prev?.key === renderKey && prev.url === cached ? prev : { key: renderKey, url: cached }));
    } else {
      renderArbiterPassDataUrl(pass, side)
        .then((url) => {
          if (active) setRendered({ key: renderKey, url });
        })
        .catch(() => {
          // Leave blank template fallback visible cleanly if canvas rendering fails
        });
    }

    // Prefetch the opposite side so tapping to flip is instantaneous
    const oppositeSide: 'front' | 'back' = side === 'front' ? 'back' : 'front';
    if (!getCachedArbiterPassDataUrl(pass, oppositeSide)) {
      renderArbiterPassDataUrl(pass, oppositeSide).catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [pass, side, renderKey]);

  const activeUrl =
    rendered?.key === renderKey ? rendered.url : getCachedArbiterPassDataUrl(pass, side);
  const blankUrl =
    side === 'front'
      ? '/images/arbiter-pass/front-blank.png'
      : '/images/arbiter-pass/back-blank.png';
  const altText =
    side === 'front'
      ? `Arbiter Pass front for ${memberName}`
      : `Arbiter Pass back with QR code ${passNumber} for ${memberName}`;

  return (
    <div
      className={cn(
        'relative aspect-[713/1091] w-full overflow-hidden rounded-2xl bg-[#040e07] shadow-lift select-none',
        className,
      )}
    >
      {activeUrl ? (
        <img
          src={activeUrl}
          alt={altText}
          draggable={false}
          className="block h-full w-full object-cover"
        />
      ) : (
        <>
          <img
            src={blankUrl}
            alt={altText}
            draggable={false}
            className="block h-full w-full object-cover"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 animate-pulse bg-white/5"
          />
        </>
      )}
    </div>
  );
}
