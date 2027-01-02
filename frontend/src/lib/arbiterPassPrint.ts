import QRCode from 'qrcode';

export interface PrintablePassData {
  pass_number: string;
  card_number?: string | null;
  member_name: string;
  approved_at?: string | null;
  expires_at?: string | null;
}

const CARD_W = 713;
const CARD_H = 1091;
const MAX_CACHE_ENTRIES = 40;
const NAME_SUFFIXES = new Set(['JR', 'JR.', 'SR', 'SR.', 'II', 'III', 'IV', 'V']);

const bgImageCache = new Map<string, Promise<HTMLImageElement>>();
const renderedDataUrlCache = new Map<string, string>();
const inFlightDataUrls = new Map<string, Promise<string>>();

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

export function getArbiterPassRenderKey(pass: PrintablePassData, side: 'front' | 'back'): string {
  return [
    side,
    pass.pass_number.trim().toUpperCase(),
    (pass.card_number ?? '').trim().toUpperCase(),
    pass.member_name.trim().replace(/\s+/g, ' ').toUpperCase(),
    formatPassExpiryMmYyyy(pass.expires_at),
  ].join('|');
}

export function getCachedArbiterPassDataUrl(
  pass: PrintablePassData,
  side: 'front' | 'back',
): string | null {
  return renderedDataUrlCache.get(getArbiterPassRenderKey(pass, side)) ?? null;
}

function setBoundedCacheEntry(key: string, value: string): void {
  if (renderedDataUrlCache.has(key)) {
    renderedDataUrlCache.delete(key);
  } else if (renderedDataUrlCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = renderedDataUrlCache.keys().next().value;
    if (oldestKey !== undefined) {
      renderedDataUrlCache.delete(oldestKey);
    }
  }
  renderedDataUrlCache.set(key, value);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function generatePassQrDataUrl(passNumber: string, size = 480): Promise<string> {
  return QRCode.toDataURL(passNumber, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#07150d', light: '#ffffff' },
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function loadCachedImage(src: string): Promise<HTMLImageElement> {
  const existing = bgImageCache.get(src);
  if (existing) return existing;
  const promise = loadImage(src).catch((err) => {
    bgImageCache.delete(src);
    throw err;
  });
  bgImageCache.set(src, promise);
  return promise;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

async function ensureMontserratLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.allSettled([
      document.fonts.load('600 24px "Montserrat"'),
      document.fonts.load('700 18px "Montserrat"'),
      document.fonts.load('800 32px "Montserrat"'),
    ]);
    await document.fonts.ready;
  } catch {
    // Fallback to system fonts cleanly if font loading fails
  }
}

/**
 * Renders the personalized vertical CR80 Arbiter Pass (713 x 1091 px @ 300 DPI with ~3mm bleed).
 */
export async function renderArbiterPassCanvas(
  pass: PrintablePassData,
  side: 'front' | 'back',
): Promise<HTMLCanvasElement> {
  await ensureMontserratLoaded();

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const bgUrl =
    side === 'front'
      ? '/images/arbiter-pass/front-blank.png'
      : '/images/arbiter-pass/back-blank.png';

  try {
    const bgImg = await loadCachedImage(bgUrl);
    ctx.drawImage(bgImg, 0, 0, CARD_W, CARD_H);
  } catch {
    ctx.fillStyle = '#040e07';
    ctx.fillRect(0, 0, CARD_W, CARD_H);
  }

  if (side === 'front') {
    const maxWidth = 550;
    const { firstLine, lastLine } = splitMemberName(pass.member_name);
    const lines = lastLine ? [firstLine, lastLine] : [firstLine];

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 24px "Montserrat", "Inter", sans-serif';

    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest > maxWidth) {
      ctx.font = '600 21px "Montserrat", "Inter", sans-serif';
    }

    const startX = 79;
    const startY = 982;
    const lineHeight = 29;
    lines.forEach((line, idx) => {
      ctx.fillText(line, startX, startY + idx * lineHeight, maxWidth);
    });
  } else {
    // Opaque white rounded square covering the 3 gray placeholder squares
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, 285, 101, 291, 291, 14);
    ctx.fill();

    const qrUrl = await generatePassQrDataUrl(pass.pass_number, 480);
    const qrImg = await loadImage(qrUrl);
    ctx.drawImage(qrImg, 299, 115, 263, 263);

    // "SCAN AT COUNTER" centered inside bottom chin of QR card
    ctx.fillStyle = '#07150d';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.font = '700 18px "Montserrat", "Inter", sans-serif';
    ctx.fillText('SCAN AT COUNTER', 430.5, 431);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';

    // Card Number
    const cardNumberText = (pass.card_number || '').trim().toUpperCase();
    if (cardNumberText) {
      ctx.font = '800 31px "Montserrat", "Inter", sans-serif';
      ctx.fillText(cardNumberText, 208, 585, 460);
    }

    // Expiry Date (MM/YYYY)
    ctx.font = '800 31px "Montserrat", "Inter", sans-serif';
    ctx.fillText(formatPassExpiryMmYyyy(pass.expires_at), 295, 647, 370);

    // Arbiter Pass Number (QR token)
    ctx.font = '800 29px "Montserrat", "Inter", sans-serif';
    ctx.fillText(pass.pass_number.trim().toUpperCase(), 209, 733, 460);
  }

  return canvas;
}

/**
 * Renders and caches the actual 300-DPI print artwork as a PNG data URL.
 * Deduplicates concurrent requests and uses a bounded cache for instant Front/Back flips.
 */
export async function renderArbiterPassDataUrl(
  pass: PrintablePassData,
  side: 'front' | 'back',
): Promise<string> {
  const key = getArbiterPassRenderKey(pass, side);
  const cached = renderedDataUrlCache.get(key);
  if (cached) {
    // Refresh recency
    setBoundedCacheEntry(key, cached);
    return cached;
  }

  const inFlight = inFlightDataUrls.get(key);
  if (inFlight) return inFlight;

  const promise = renderArbiterPassCanvas(pass, side)
    .then((canvas) => {
      const dataUrl = canvas.toDataURL('image/png');
      setBoundedCacheEntry(key, dataUrl);
      return dataUrl;
    })
    .finally(() => {
      inFlightDataUrls.delete(key);
    });

  inFlightDataUrls.set(key, promise);
  return promise;
}

/**
 * Exports a 300-DPI vertical CR80 PNG (713 x 1091 px with ~3mm bleed) for PVC printers.
 */
export async function downloadArbiterPassPng(
  pass: PrintablePassData,
  side: 'front' | 'back',
): Promise<void> {
  const canvas = await renderArbiterPassCanvas(pass, side);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const fileBase = (pass.card_number || pass.pass_number).toLowerCase().replace(/\s+/g, '-');
  a.download = `${fileBase}-${side}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Opens a clean vertical CR80 print window (53.98mm x 85.6mm) for single card or A4 batch printing.
 */
export async function openArbiterPassPrintWindow(
  passes: PrintablePassData[],
  mode: 'single' | 'sheet' = 'sheet',
): Promise<void> {
  if (passes.length === 0) return;

  const rendered = await Promise.all(
    passes.map(async (p) => {
      const [front, back] = await Promise.all([
        renderArbiterPassDataUrl(p, 'front'),
        renderArbiterPassDataUrl(p, 'back'),
      ]);
      return {
        label: escapeHtml(p.card_number || p.pass_number),
        member: escapeHtml(p.member_name),
        front,
        back,
      };
    }),
  );

  const pairsHtml = rendered
    .map(
      (p) => `
      <div class="pair">
        <div class="card">
          <img src="${p.front}" alt="${p.member} Front (${p.label})" />
        </div>
        <div class="card">
          <img src="${p.back}" alt="${p.member} Back (${p.label})" />
        </div>
      </div>`,
    )
    .join('\n');

  const title =
    mode === 'single'
      ? escapeHtml(passes[0].card_number || passes[0].pass_number)
      : 'Arbiter Pass Batch Sheet';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Montserrat', system-ui, sans-serif;
      background: #f5f5f4;
      padding: 16mm;
      color: #111827;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10mm;
      gap: 12px;
    }
    .toolbar button {
      background: #006837;
      color: #fff;
      border: 0;
      border-radius: 999px;
      padding: 8px 18px;
      font-weight: 600;
      cursor: pointer;
    }
    .sheet {
      display: flex;
      flex-direction: column;
      gap: 8mm;
      align-items: flex-start;
    }
    .pair {
      display: flex;
      gap: 6mm;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .card {
      width: 53.98mm;
      height: 85.6mm;
      border-radius: 3.18mm;
      overflow: hidden;
      outline: 0.2mm dashed #9ca3af;
      outline-offset: 1mm;
      background: #040e07;
    }
    .card img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    @media print {
      body { background: #fff; padding: 8mm; }
      .toolbar { display: none; }
      @page { size: ${mode === 'single' ? 'auto' : 'A4 portrait'}; margin: 6mm; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>Arbiter Pass · Vertical CR80 (53.98mm × 85.6mm)</strong>
      <div style="font-size:12px;color:#6b7280">Print at 100% scale (Actual Size). Dashed outlines mark trim lines.</div>
    </div>
    <button onclick="window.print()">Print Now</button>
  </div>
  <div class="sheet">
    ${pairsHtml}
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
