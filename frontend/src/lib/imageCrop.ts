export type CropAspectKey = '4:3' | '1:1';

export interface CropAspectPreset {
  label: string;
  shortLabel: string;
  ratio: number;
  outputWidth: number;
  outputHeight: number;
}

export const CROP_ASPECT_PRESETS: Record<CropAspectKey, CropAspectPreset> = {
  '4:3': {
    label: '4:3 Menu Card',
    shortLabel: '4:3',
    ratio: 4 / 3,
    outputWidth: 1200,
    outputHeight: 900,
  },
  '1:1': {
    label: '1:1 Square',
    shortLabel: '1:1',
    ratio: 1,
    outputWidth: 1000,
    outputHeight: 1000,
  },
};

export interface BaseCoverResult {
  baseScale: number;
  displayWidth: number;
  displayHeight: number;
  effectiveWidth: number;
  effectiveHeight: number;
}

export function normalizeRotation(rotationDeg: number): number {
  return ((rotationDeg % 360) + 360) % 360;
}

export function isQuarterTurn(rotationDeg: number): boolean {
  const norm = normalizeRotation(rotationDeg);
  return norm === 90 || norm === 270;
}

function cleanZero(value: number): number {
  return Math.abs(value) < 1e-9 ? 0 : value;
}

export function computeBaseCoverSize(
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
  rotationDeg = 0,
): BaseCoverResult {
  if (naturalWidth <= 0 || naturalHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) {
    return {
      baseScale: 1,
      displayWidth: 0,
      displayHeight: 0,
      effectiveWidth: 0,
      effectiveHeight: 0,
    };
  }

  const rad = (normalizeRotation(rotationDeg) * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));

  // Minimum image-axis extents required so all 4 frame corners stay inside the rotated photo
  const reqW = frameWidth * absCos + frameHeight * absSin;
  const reqH = frameWidth * absSin + frameHeight * absCos;
  const baseScale = Math.max(reqW / naturalWidth, reqH / naturalHeight);

  const rotated = isQuarterTurn(rotationDeg);
  const effectiveWidth = rotated ? naturalHeight : naturalWidth;
  const effectiveHeight = rotated ? naturalWidth : naturalHeight;

  return {
    baseScale,
    displayWidth: naturalWidth * baseScale,
    displayHeight: naturalHeight * baseScale,
    effectiveWidth,
    effectiveHeight,
  };
}

export function clampPanOffset(
  panX: number,
  panY: number,
  naturalWidth: number,
  naturalHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: number,
  rotationDeg = 0,
): { panX: number; panY: number; maxOffsetX: number; maxOffsetY: number } {
  const { baseScale } = computeBaseCoverSize(
    naturalWidth,
    naturalHeight,
    frameWidth,
    frameHeight,
    rotationDeg,
  );
  const rad = (normalizeRotation(rotationDeg) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const absCos = Math.abs(cos);
  const absSin = Math.abs(sin);
  const totalScale = baseScale * Math.max(1, zoom);

  // Allowed translation bounds along the image's own (unrotated) axes
  const maxU = Math.max(0, (naturalWidth * totalScale - (frameWidth * absCos + frameHeight * absSin)) / 2);
  const maxV = Math.max(0, (naturalHeight * totalScale - (frameWidth * absSin + frameHeight * absCos)) / 2);

  // Transform screen-space pan (panX, panY) into image-local axes (u, v) via inverse rotation (-theta)
  const u = panX * cos + panY * sin;
  const v = -panX * sin + panY * cos;

  const cu = Math.min(maxU, Math.max(-maxU, u));
  const cv = Math.min(maxV, Math.max(-maxV, v));

  // Transform clamped (cu, cv) back into screen/frame space via forward rotation (+theta)
  const clampedX = cu * cos - cv * sin;
  const clampedY = cu * sin + cv * cos;

  return {
    panX: cleanZero(clampedX),
    panY: cleanZero(clampedY),
    maxOffsetX: cleanZero(maxU),
    maxOffsetY: cleanZero(maxV),
  };
}

export function formatFileSizeKb(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch (err) {
      reject(err);
    }
  });
}

function sanitizeBaseName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'product-image';
}

export interface RenderCropOptions {
  aspect: CropAspectKey;
  zoom: number;
  panX: number;
  panY: number;
  rotationDeg: number;
  frameWidth: number;
  frameHeight: number;
  fileName: string;
  maxBytes?: number;
}

export async function renderCroppedImageFile(
  image: HTMLImageElement,
  options: RenderCropOptions,
): Promise<File> {
  const {
    aspect,
    zoom,
    panX,
    panY,
    rotationDeg,
    frameWidth,
    frameHeight,
    fileName,
    maxBytes = 2 * 1024 * 1024,
  } = options;

  const preset = CROP_ASPECT_PRESETS[aspect];
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;

  if (naturalWidth <= 0 || naturalHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) {
    throw new Error('Image dimensions are not ready for cropping.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = preset.outputWidth;
  canvas.height = preset.outputHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering is unavailable in this browser.');
  }

  const { baseScale } = computeBaseCoverSize(
    naturalWidth,
    naturalHeight,
    frameWidth,
    frameHeight,
    rotationDeg,
  );
  const clamped = clampPanOffset(
    panX,
    panY,
    naturalWidth,
    naturalHeight,
    frameWidth,
    frameHeight,
    zoom,
    rotationDeg,
  );
  const outputScale = preset.outputWidth / frameWidth;
  const totalScale = baseScale * Math.max(1, zoom) * outputScale;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(
    canvas.width / 2 + clamped.panX * outputScale,
    canvas.height / 2 + clamped.panY * outputScale,
  );
  ctx.rotate((normalizeRotation(rotationDeg) * Math.PI) / 180);
  ctx.scale(totalScale, totalScale);
  ctx.drawImage(image, -naturalWidth / 2, -naturalHeight / 2);
  ctx.restore();

  const qualities = [0.88, 0.78, 0.68, 0.56];
  const mimeCandidates: Array<{ mime: string; ext: string }> = [
    { mime: 'image/webp', ext: 'webp' },
    { mime: 'image/jpeg', ext: 'jpg' },
  ];

  let chosenBlob: Blob | null = null;
  let chosenExt = 'webp';

  for (const candidate of mimeCandidates) {
    for (const q of qualities) {
      const blob = await canvasToBlobAsync(canvas, candidate.mime, q);
      if (!blob) break; // Browser cannot encode this MIME type; try next format
      chosenBlob = blob;
      chosenExt = candidate.ext;
      if (blob.size <= maxBytes) {
        return new File([blob], `${sanitizeBaseName(fileName)}-cropped.${chosenExt}`, {
          type: blob.type || candidate.mime,
          lastModified: Date.now(),
        });
      }
    }
  }

  if (!chosenBlob) {
    throw new Error('Could not export cropped image.');
  }

  return new File([chosenBlob], `${sanitizeBaseName(fileName)}-cropped.${chosenExt}`, {
    type: chosenBlob.type || 'image/jpeg',
    lastModified: Date.now(),
  });
}
