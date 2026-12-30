import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Crop, Minus, Plus, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  CROP_ASPECT_PRESETS,
  clampPanOffset,
  computeBaseCoverSize,
  normalizeRotation,
  renderCroppedImageFile,
  type CropAspectKey,
} from '@/lib/imageCrop';
import { cn } from '@/lib/utils';

interface ImageCropModalProps {
  open: boolean;
  sourceUrl: string | null;
  sourceFileName: string;
  allowUseOriginal?: boolean;
  onCancel: () => void;
  onApply: (croppedFile: File, preset: { width: number; height: number }) => void;
  onUseOriginal?: () => void;
}

export function ImageCropModal({
  open,
  sourceUrl,
  sourceFileName,
  allowUseOriginal = false,
  onCancel,
  onApply,
  onUseOriginal,
}: ImageCropModalProps) {
  const [aspect, setAspect] = useState<CropAspectKey>('4:3');
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [baseRotationDeg, setBaseRotationDeg] = useState(0);
  const [straightenDeg, setStraightenDeg] = useState(0);
  const [isStraightening, setIsStraightening] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const totalRotationDeg = baseRotationDeg + straightenDeg;
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [applying, setApplying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
  } | null>(null);

  const isLocalBlob = Boolean(sourceUrl?.startsWith('blob:') || sourceUrl?.startsWith('data:'));

  // Reset crop controls whenever a new crop session opens
  useEffect(() => {
    if (!open) return;
    setAspect('4:3');
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setBaseRotationDeg(0);
    setStraightenDeg(0);
    setIsStraightening(false);
    setLoadError(null);
    setApplying(false);
    setNaturalSize({ width: 0, height: 0 });
  }, [open, sourceUrl]);

  // Keep crop frame pixel dimensions in sync across mobile/desktop & aspect ratio switches
  useEffect(() => {
    if (!open) return;
    const node = frameRef.current;
    if (!node) return;
    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, aspect]);

  // Clamp pan whenever frame, image, zoom, or rotation changes
  useEffect(() => {
    if (naturalSize.width <= 0 || frameSize.width <= 0) return;
    const clamped = clampPanOffset(
      panX,
      panY,
      naturalSize.width,
      naturalSize.height,
      frameSize.width,
      frameSize.height,
      zoom,
      totalRotationDeg,
    );
    if (Math.abs(clamped.panX - panX) > 0.5) setPanX(clamped.panX);
    if (Math.abs(clamped.panY - panY) > 0.5) setPanY(clamped.panY);
  }, [naturalSize, frameSize, zoom, totalRotationDeg, panX, panY]);

  const baseCover = useMemo(
    () =>
      computeBaseCoverSize(
        naturalSize.width,
        naturalSize.height,
        frameSize.width,
        frameSize.height,
        totalRotationDeg,
      ),
    [naturalSize, frameSize, totalRotationDeg],
  );

  const imageReady = naturalSize.width > 0 && frameSize.width > 0 && !loadError;
  const preset = CROP_ASPECT_PRESETS[aspect];

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageReady) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: panX,
      originPanY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const nextX = drag.originPanX + (e.clientX - drag.startX);
    const nextY = drag.originPanY + (e.clientY - drag.startY);
    const clamped = clampPanOffset(
      nextX,
      nextY,
      naturalSize.width,
      naturalSize.height,
      frameSize.width,
      frameSize.height,
      zoom,
      totalRotationDeg,
    );
    setPanX(clamped.panX);
    setPanY(clamped.panY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!imageReady) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setZoom((prev) => Math.min(3, Math.max(1, Number((prev + delta).toFixed(2)))));
  };

  const handleRotate = () => {
    setBaseRotationDeg((prev) => normalizeRotation(prev + 90));
    setPanX(0);
    setPanY(0);
  };

  const handleReset = () => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setBaseRotationDeg(0);
    setStraightenDeg(0);
  };

  const handleStraightenStep = (delta: number) => {
    setStraightenDeg((prev) => {
      const next = Math.min(45, Math.max(-45, Number((prev + delta).toFixed(1))));
      return next === 0 ? 0 : next;
    });
  };

  const handleApply = async () => {
    const img = imgRef.current;
    if (!img || !imageReady) return;
    setApplying(true);
    setLoadError(null);
    try {
      const cropped = await renderCroppedImageFile(img, {
        aspect,
        zoom,
        panX,
        panY,
        rotationDeg: totalRotationDeg,
        frameWidth: frameSize.width,
        frameHeight: frameSize.height,
        fileName: sourceFileName || 'product-image',
      });
      onApply(cropped, { width: preset.outputWidth, height: preset.outputHeight });
    } catch (err) {
      const isSecurity = err instanceof DOMException && err.name === 'SecurityError';
      setLoadError(
        isSecurity
          ? 'This existing image cannot be re-cropped due to browser security restrictions. Please upload a fresh image file.'
          : err instanceof Error
            ? err.message
            : 'Failed to crop image.',
      );
    } finally {
      setApplying(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Crop Product Image"
      subtitle="Drag to reposition, scroll or slide to zoom, or rotate for crisp menu cards."
      zIndexClass="z-60"
      busy={applying}
      maxWidthClass="sm:max-w-lg"
      footer={
        <>
          <Button type="button" variant="ghost" size="sm" disabled={applying} onClick={onCancel}>
            Cancel
          </Button>
          {allowUseOriginal && onUseOriginal && (
            <Button type="button" variant="outline" size="sm" disabled={applying} onClick={onUseOriginal}>
              Use Original
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            loading={applying}
            disabled={!imageReady}
            onClick={() => void handleApply()}
          >
            <Crop className="size-3.5" aria-hidden /> Apply Crop
          </Button>
        </>
      }
    >
      {/* Aspect Ratio Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-xs font-semibold">
          {(['4:3', '1:1'] as const).map((key) => {
            const p = CROP_ASPECT_PRESETS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setAspect(key)}
                className={cn(
                  'rounded-full px-3 py-1 transition-colors',
                  aspect === key
                    ? 'bg-brand-green-dark text-white shadow-xs'
                    : 'text-ink-600 hover:text-brand-black',
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-medium text-ink-500 tabular-nums">
          Output: {preset.outputWidth} × {preset.outputHeight} px
        </span>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {loadError}
        </div>
      )}

      {/* Interactive Crop Frame */}
      <div className="flex justify-center rounded-2xl bg-brand-black/95 p-3 sm:p-4">
        <div
          ref={frameRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onWheel={handleWheel}
          className={cn(
            'relative w-full max-w-sm overflow-hidden rounded-xl bg-brand-black ring-2 ring-white/25 touch-none select-none',
            aspect === '4:3' ? 'aspect-4/3' : 'aspect-square',
            imageReady ? 'cursor-grab active:cursor-grabbing' : 'cursor-default',
          )}
        >
          {sourceUrl && !loadError && (
            <img
              ref={imgRef}
              src={sourceUrl}
              alt="Crop preview"
              crossOrigin={isLocalBlob ? undefined : 'anonymous'}
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                setNaturalSize({
                  width: target.naturalWidth,
                  height: target.naturalHeight,
                });
                setLoadError(null);
              }}
              onError={() => {
                setLoadError(
                  isLocalBlob
                    ? 'Could not load this image file. Please try another photo.'
                    : 'Could not load existing image for cropping. Please upload a fresh image file.',
                );
              }}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: naturalSize.width > 0 ? `${naturalSize.width}px` : 'auto',
                height: naturalSize.height > 0 ? `${naturalSize.height}px` : 'auto',
                maxWidth: 'none',
                maxHeight: 'none',
                transformOrigin: 'center center',
                transform: `translate(-50%, -50%) translate(${panX}px, ${panY}px) rotate(${totalRotationDeg}deg) scale(${baseCover.baseScale * zoom})`,
                opacity: imageReady ? 1 : 0,
              }}
              className="pointer-events-none select-none"
            />
          )}

          {/* Subtle Rule-of-Thirds Grid & Corner Guides (+ Fine Horizon Grid while straightening) */}
          {imageReady && (
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {isStraightening ? (
                <>
                  <div className="absolute inset-y-0 left-1/6 w-px bg-white/25" />
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
                  <div className="absolute inset-y-0 left-1/2 w-px bg-emerald-300/75" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
                  <div className="absolute inset-y-0 left-5/6 w-px bg-white/25" />
                  <div className="absolute inset-x-0 top-1/6 h-px bg-white/25" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
                  <div className="absolute inset-x-0 top-1/2 h-px bg-emerald-300/75" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
                  <div className="absolute inset-x-0 top-5/6 h-px bg-white/25" />
                </>
              ) : (
                <>
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/30" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/30" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/30" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/30" />
                </>
              )}
              <span className="absolute top-1.5 left-1.5 size-4 border-t-2 border-l-2 border-white/90" />
              <span className="absolute top-1.5 right-1.5 size-4 border-t-2 border-r-2 border-white/90" />
              <span className="absolute bottom-1.5 left-1.5 size-4 border-b-2 border-l-2 border-white/90" />
              <span className="absolute right-1.5 bottom-1.5 size-4 border-r-2 border-b-2 border-white/90" />
            </div>
          )}

          {!imageReady && !loadError && (
            <div className="flex h-full w-full items-center justify-center text-xs text-white/65">
              Loading image…
            </div>
          )}
        </div>
      </div>

      {/* Zoom, Straighten, Rotate & Reset Controls */}
      <div className="space-y-2.5 rounded-2xl border border-ink-100 bg-ink-50/70 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={!imageReady || zoom <= 1}
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.1).toFixed(2))))}
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-leaf-50 disabled:opacity-40"
          >
            <ZoomOut className="size-3.5" aria-hidden />
          </button>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            disabled={!imageReady}
            aria-label="Zoom level"
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-1.5 min-w-28 flex-1 cursor-pointer accent-brand-green-dark disabled:opacity-40"
          />
          <button
            type="button"
            aria-label="Zoom in"
            disabled={!imageReady || zoom >= 3}
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))}
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-leaf-50 disabled:opacity-40"
          >
            <ZoomIn className="size-3.5" aria-hidden />
          </button>
          <span className="min-w-10 text-right text-[11px] font-semibold text-ink-600 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              disabled={!imageReady}
              onClick={handleRotate}
              aria-label="Rotate 90 degrees clockwise"
              title="Rotate 90°"
              className="inline-flex h-7 items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-leaf-50 disabled:opacity-40"
            >
              <RotateCw className="size-3" aria-hidden /> Rotate
            </button>
            <button
              type="button"
              disabled={
                !imageReady ||
                (zoom === 1 && panX === 0 && panY === 0 && baseRotationDeg === 0 && straightenDeg === 0)
              }
              onClick={handleReset}
              aria-label="Reset crop adjustments"
              title="Reset all"
              className="flex size-7 items-center justify-center rounded-full bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-leaf-50 disabled:opacity-40"
            >
              <RotateCcw className="size-3" aria-hidden />
            </button>
          </div>
        </div>

        {/* Fine Straighten Control (-45° to +45°) */}
        <div className="flex flex-wrap items-center gap-2 border-t border-ink-200/70 pt-2">
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-ink-600">
            <Compass className="size-3.5 text-brand-green-dark" aria-hidden />
            Straighten
          </span>
          <button
            type="button"
            aria-label="Rotate counter-clockwise 1 degree"
            disabled={!imageReady || straightenDeg <= -45}
            onClick={() => handleStraightenStep(-1)}
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-leaf-50 disabled:opacity-40"
          >
            <Minus className="size-3.5" aria-hidden />
          </button>
          <div className="relative flex min-w-28 flex-1 items-center">
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-ink-400/70"
            />
            <input
              type="range"
              min={-45}
              max={45}
              step={0.5}
              value={straightenDeg}
              disabled={!imageReady}
              aria-label="Straighten angle in degrees"
              onChange={(e) => setStraightenDeg(Number(e.target.value))}
              onPointerDown={() => setIsStraightening(true)}
              onPointerUp={() => setIsStraightening(false)}
              onPointerCancel={() => setIsStraightening(false)}
              onBlur={() => setIsStraightening(false)}
              className="relative z-10 h-1.5 w-full cursor-pointer accent-brand-green-dark disabled:opacity-40"
            />
          </div>
          <button
            type="button"
            aria-label="Rotate clockwise 1 degree"
            disabled={!imageReady || straightenDeg >= 45}
            onClick={() => handleStraightenStep(1)}
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-leaf-50 disabled:opacity-40"
          >
            <Plus className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            disabled={!imageReady || straightenDeg === 0}
            onClick={() => setStraightenDeg(0)}
            title={straightenDeg === 0 ? 'Level (0°)' : 'Reset straighten to 0°'}
            className={cn(
              'min-w-12 rounded-full px-2 py-0.5 text-center text-[11px] font-semibold tabular-nums transition-colors',
              straightenDeg === 0
                ? 'text-ink-500'
                : 'bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/30 hover:bg-leaf-100',
            )}
          >
            {straightenDeg > 0 ? `+${straightenDeg.toFixed(1)}°` : `${straightenDeg === 0 ? '0' : straightenDeg.toFixed(1)}°`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
