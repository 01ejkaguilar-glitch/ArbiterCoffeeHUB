import QRCode from 'qrcode';

export interface PrintablePassData {
  pass_number: string;
  member_name: string;
  approved_at?: string | null;
  expires_at?: string | null;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
}

export async function generatePassQrDataUrl(passNumber: string, size = 360): Promise<string> {
  return QRCode.toDataURL(passNumber, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0c1f14', light: '#ffffff' },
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

/**
 * Renders a 300-DPI CR80 card (1011 x 638 px, 85.6mm x 53.98mm) to PNG and triggers download.
 */
export async function downloadArbiterPassPng(pass: PrintablePassData, side: 'front' | 'back'): Promise<void> {
  const W = 1011;
  const H = 638;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Base Matte Black gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#101411');
  bg.addColorStop(0.55, '#141916');
  bg.addColorStop(1, '#091810');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle emerald ambient glow
  const glow = ctx.createRadialGradient(W - 120, 120, 40, W - 120, 120, 460);
  glow.addColorStop(0, 'rgba(0, 146, 69, 0.34)');
  glow.addColorStop(1, 'rgba(0, 146, 69, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Gold foil corner ribbon accent
  ctx.strokeStyle = 'rgba(217, 177, 94, 0.65)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 30);
  ctx.stroke();

  if (side === 'front') {
    // Decorative emerald & gold waves on right edge
    ctx.fillStyle = '#006837';
    ctx.beginPath();
    ctx.moveTo(W, 250);
    ctx.quadraticCurveTo(W - 120, 410, W - 30, H);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#d9b15e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(W - 15, 290);
    ctx.quadraticCurveTo(W - 115, 430, W - 55, H);
    ctx.stroke();

    // Try loading brand mark
    try {
      const logo = await loadImage('/icons/mark-color.png');
      ctx.save();
      ctx.beginPath();
      ctx.arc(105, 118, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.clip();
      ctx.drawImage(logo, 67, 80, 76, 76);
      ctx.restore();
    } catch {
      // Skip logo if image unavailable
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px Georgia, serif';
    ctx.fillText('Arbiter Coffee', 172, 114);
    ctx.fillStyle = '#c8d6cc';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText('EST. 2023  ·  ORIENTAL MINDORO', 172, 146);

    // Main title
    ctx.fillStyle = '#d9b15e';
    ctx.font = '700 92px Georgia, serif';
    ctx.fillText('ARBITER PASS', 68, 326);

    ctx.fillStyle = '#e6c884';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText('—   V I P   M E M B E R   —', 72, 376);

    ctx.fillStyle = '#d1d5db';
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillText('Your Coffee. Your Community.', 72, 424);

    // Member info footer
    ctx.fillStyle = 'rgba(217, 177, 94, 0.78)';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('MEMBER', 72, 514);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px system-ui, sans-serif';
    ctx.fillText(pass.member_name.slice(0, 26), 72, 554);

    ctx.fillStyle = 'rgba(217, 177, 94, 0.78)';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('VALID UNTIL', 590, 514);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 26px monospace';
    ctx.fillText(shortDate(pass.expires_at), 590, 552);
  } else {
    // Back side with large crisp QR code
    const qrUrl = await generatePassQrDataUrl(pass.pass_number, 420);
    const qrImg = await loadImage(qrUrl);

    ctx.fillStyle = '#d9b15e';
    ctx.font = '700 30px Georgia, serif';
    ctx.fillText('ARBITER PASS · VIP', 64, 96);

    ctx.fillStyle = '#d1d5db';
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillText('Scan at POS before payment to enjoy:', 64, 152);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('•  5% off entire order (POS & Online)', 64, 212);
    ctx.fillText('•  1 Free Drink during your birth month', 64, 254);
    ctx.fillText('•  Early access to coffee releases & events', 64, 296);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '400 17px system-ui, sans-serif';
    ctx.fillText('Non-transferable. Cannot be combined with', 64, 378);
    ctx.fillText('Senior/PWD or other promotional discounts.', 64, 404);
    ctx.fillText('If lost, contact Arbiter Coffee Shop to reissue.', 64, 430);

    // Pass code pill
    ctx.fillStyle = 'rgba(217, 177, 94, 0.16)';
    drawRoundedRect(ctx, 64, 488, 420, 74, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 177, 94, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#e6c884';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('PASS NUMBER', 86, 514);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px monospace';
    ctx.fillText(pass.pass_number, 86, 548);

    // White QR card on right
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, 598, 120, 344, 392, 26);
    ctx.fill();
    ctx.drawImage(qrImg, 622, 144, 296, 296);

    ctx.fillStyle = '#0c1f14';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SCAN AT COUNTER', 770, 480);
    ctx.textAlign = 'left';
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${pass.pass_number.toLowerCase()}-${side}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Opens a clean CR80 print window (85.6mm x 53.98mm) for single card or A4 batch sheet printing.
 */
export async function openArbiterPassPrintWindow(
  passes: PrintablePassData[],
  mode: 'single' | 'sheet' = 'sheet',
): Promise<void> {
  if (passes.length === 0) return;

  const cardsWithQr = await Promise.all(
    passes.map(async (p) => ({
      ...p,
      qr: await generatePassQrDataUrl(p.pass_number, 320),
    })),
  );

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const rowsHtml = cardsWithQr
    .map(
      (p) => `
      <div class="pair">
        <div class="card front">
          <div class="wave"></div>
          <div class="brand">
            <img src="${origin}/icons/mark-color.png" alt="" onerror="this.style.display='none'" />
            <div>
              <div class="brand-name">Arbiter Coffee</div>
              <div class="brand-sub">EST. 2023 · ORIENTAL MINDORO</div>
            </div>
          </div>
          <div class="hero">
            <div class="title">ARBITER PASS</div>
            <div class="subtitle">— VIP MEMBER —</div>
            <div class="tagline">Your Coffee. Your Community.</div>
          </div>
          <div class="meta">
            <div>
              <div class="lbl">MEMBER</div>
              <div class="val">${escapeHtml(p.member_name)}</div>
            </div>
            <div style="text-align:right">
              <div class="lbl">VALID UNTIL</div>
              <div class="val mono">${escapeHtml(shortDate(p.expires_at))}</div>
            </div>
          </div>
        </div>
        <div class="card back">
          <div class="back-info">
            <div class="back-title">ARBITER PASS · VIP</div>
            <ul>
              <li>5% off entire order (POS &amp; Online)</li>
              <li>1 Free Drink during your birth month</li>
              <li>Early access to coffee releases &amp; events</li>
            </ul>
            <div class="fine">Non-transferable · Cannot stack with Senior/PWD or promos. If lost, contact staff to reissue.</div>
            <div class="code-box">
              <div class="lbl">PASS NUMBER</div>
              <div class="code">${escapeHtml(p.pass_number)}</div>
            </div>
          </div>
          <div class="qr-box">
            <img src="${p.qr}" alt="QR Code for ${escapeHtml(p.pass_number)}" />
            <span>SCAN AT POS</span>
          </div>
        </div>
      </div>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${mode === 'single' ? escapeHtml(passes[0].pass_number) : 'Arbiter Pass Batch Sheet'}</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 14mm; font-family: system-ui, -apple-system, sans-serif; background: #f3f4f6; color: #111; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10mm; padding: 10px 14px; background: #fff; border-radius: 12px; border: 1px solid #e5e7eb; }
    .toolbar button { background: #006837; color: #fff; border: 0; padding: 8px 16px; border-radius: 999px; font-weight: 700; cursor: pointer; }
    .sheet { display: flex; flex-direction: column; gap: 6mm; align-items: center; }
    .pair { display: flex; gap: 4mm; page-break-inside: avoid; break-inside: avoid; }
    .card {
      position: relative;
      width: 85.6mm;
      height: 53.98mm;
      border-radius: 3.18mm;
      overflow: hidden;
      background: linear-gradient(135deg, #101411 0%, #141916 55%, #091810 100%);
      color: #fff;
      border: 0.3mm dashed rgba(156, 163, 175, 0.7);
      padding: 4.5mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .card::before {
      content: "";
      position: absolute;
      inset: 1.8mm;
      border-radius: 2.2mm;
      border: 0.35mm solid rgba(217, 177, 94, 0.65);
      pointer-events: none;
    }
    .wave {
      position: absolute;
      right: -14mm;
      bottom: -14mm;
      width: 36mm;
      height: 44mm;
      border-radius: 999px;
      background: radial-gradient(circle, rgba(0, 146, 69, 0.5), rgba(0, 104, 55, 0.15) 70%);
      border-left: 0.8mm solid rgba(217, 177, 94, 0.7);
      transform: rotate(18deg);
    }
    .brand { display: flex; align-items: center; gap: 2.2mm; position: relative; z-index: 1; }
    .brand img { width: 8mm; height: 8mm; border-radius: 999px; background: #fff; padding: 0.6mm; object-fit: contain; }
    .brand-name { font-family: Georgia, serif; font-weight: 700; font-size: 3.5mm; }
    .brand-sub { font-size: 1.55mm; color: #c8d6cc; letter-spacing: 0.08em; }
    .hero { position: relative; z-index: 1; }
    .title { font-family: Georgia, serif; font-weight: 700; font-size: 6.4mm; color: #d9b15e; letter-spacing: 0.04em; line-height: 1.05; }
    .subtitle { font-size: 2.15mm; letter-spacing: 0.22em; color: #e6c884; margin-top: 1mm; font-weight: 600; }
    .tagline { font-family: Georgia, serif; font-style: italic; font-size: 2.15mm; color: #d1d5db; margin-top: 1.2mm; }
    .meta { display: flex; justify-content: space-between; align-items: flex-end; position: relative; z-index: 1; }
    .lbl { font-size: 1.45mm; color: rgba(217, 177, 94, 0.85); letter-spacing: 0.12em; font-weight: 700; }
    .val { font-size: 2.75mm; font-weight: 700; color: #fff; }
    .mono { font-family: monospace; font-size: 2.35mm; }
    .back { flex-direction: row; align-items: center; gap: 3mm; }
    .back-info { flex: 1; display: flex; flex-direction: column; justify-content: space-between; height: 100%; position: relative; z-index: 1; }
    .back-title { font-family: Georgia, serif; font-weight: 700; font-size: 2.8mm; color: #d9b15e; }
    .back ul { margin: 2mm 0 0; padding-left: 3mm; font-size: 1.85mm; line-height: 1.5; color: #f3f4f6; }
    .fine { font-size: 1.45mm; color: #9ca3af; line-height: 1.3; margin-top: 1.5mm; }
    .code-box { margin-top: 2mm; padding: 1.4mm 2mm; border-radius: 1.6mm; background: rgba(217, 177, 94, 0.14); border: 0.25mm solid rgba(217, 177, 94, 0.55); }
    .code { font-family: monospace; font-size: 2.3mm; font-weight: 700; color: #fff; letter-spacing: 0.05em; }
    .qr-box { width: 29mm; height: 34mm; background: #fff; border-radius: 2.4mm; padding: 1.5mm; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1mm; flex-shrink: 0; position: relative; z-index: 1; }
    .qr-box img { width: 26mm; height: 26mm; display: block; }
    .qr-box span { font-size: 1.45mm; font-weight: 800; color: #0c1f14; letter-spacing: 0.1em; }
    @page { size: A4 portrait; margin: 10mm; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>Arbiter Pass CR80 Print Sheet</strong> (${passes.length} card${passes.length === 1 ? '' : 's'} · 85.6mm × 53.98mm)
    </div>
    <button onclick="window.print()">Print Cards</button>
  </div>
  <div class="sheet">${rowsHtml}</div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=960,height=780');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
