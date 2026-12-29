import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Flashlight,
  FlashlightOff,
  ImageUp,
  Loader2,
  SwitchCamera,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type FacingMode = 'environment' | 'user';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

const MAX_CANVAS_DIM = 720;
const SCAN_INTERVAL_MS = 180;

function friendlyCameraError(err: unknown): string {
  if (typeof DOMException !== 'undefined' && err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Camera permission was denied. Allow camera access in your browser settings or upload a QR photo below.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No camera was found on this device. You can upload a photo of the QR code below.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Your camera is already in use by another app or tab.';
    }
    if (err.name === 'SecurityError') {
      return 'Camera scanning requires a secure HTTPS connection.';
    }
  }
  return 'Could not start the camera. You can upload a QR photo below or type the card number manually.';
}

async function createNativeQrDetector(): Promise<BarcodeDetectorLike | null> {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null;
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!ctor) return null;
  try {
    if (typeof ctor.getSupportedFormats === 'function') {
      const formats = await ctor.getSupportedFormats();
      if (!formats.includes('qr_code')) return null;
    }
    return new ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

export interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (value: string) => void;
  title?: string;
  subtitle?: string;
}

export function QrScannerModal({
  open,
  onClose,
  onScan,
  title = 'Scan Loyalty QR',
  subtitle = 'Point the camera at the customer’s Loyalty QR Pass',
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handledRef = useRef(false);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);

  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [decoderMode, setDecoderMode] = useState<'native' | 'jsqr' | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [decodingFile, setDecodingFile] = useState(false);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const deliverResult = useCallback(
    (rawValue: string) => {
      if (handledRef.current) return;
      const trimmed = rawValue.trim();
      if (!trimmed) return;
      handledRef.current = true;
      stopCamera();
      onScanRef.current(trimmed);
    },
    [stopCamera],
  );

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, stopCamera]);

  // Camera lifecycle + continuous QR scanning
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    let cancelled = false;
    handledRef.current = false;
    setStatus('starting');
    setErrorMsg(null);
    setDecoderMode(null);

    const start = async () => {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg('Camera access is not available in this browser. Make sure you are on HTTPS or upload a QR photo below.');
        }
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (primaryErr) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch {
          if (!cancelled) {
            setStatus('error');
            setErrorMsg(friendlyCameraError(primaryErr));
          }
          return;
        }
      }

      if (cancelled) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // autoplay may resolve once loadedmetadata fires
        }
      }

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        try {
          const caps = videoTrack.getCapabilities() as TorchCapabilities;
          if (!cancelled) setTorchSupported(Boolean(caps.torch));
        } catch {
          if (!cancelled) setTorchSupported(false);
        }
      }

      const nativeDetector = await createNativeQrDetector();
      if (cancelled) return;

      let jsQrDecode: typeof import('jsqr').default | null = null;
      if (nativeDetector) {
        setDecoderMode('native');
      } else {
        try {
          const mod = await import('jsqr');
          jsQrDecode = mod.default;
          if (!cancelled) setDecoderMode('jsqr');
        } catch {
          if (!cancelled) {
            setStatus('error');
            setErrorMsg('QR decoder could not be loaded. Please type the card number manually.');
          }
          return;
        }
      }

      setStatus('scanning');

      const scanFrame = async () => {
        if (cancelled || handledRef.current) return;

        const el = videoRef.current;
        if (el && el.readyState >= 2 && el.videoWidth > 0 && el.videoHeight > 0) {
          if (nativeDetector) {
            try {
              const results = await nativeDetector.detect(el);
              const first = results.find((r) => r.rawValue && r.rawValue.trim().length > 0);
              if (first?.rawValue) {
                deliverResult(first.rawValue);
                return;
              }
            } catch {
              // ignore transient frame error
            }
          } else if (jsQrDecode) {
            const canvas = canvasRef.current ?? document.createElement('canvas');
            canvasRef.current = canvas;
            const scale = Math.min(1, MAX_CANVAS_DIM / Math.max(el.videoWidth, el.videoHeight));
            const width = Math.max(1, Math.round(el.videoWidth * scale));
            const height = Math.max(1, Math.round(el.videoHeight * scale));
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(el, 0, 0, width, height);
              const imageData = ctx.getImageData(0, 0, width, height);
              const code = jsQrDecode(imageData.data, width, height, {
                inversionAttempts: 'dontInvert',
              });
              if (code?.data) {
                deliverResult(code.data);
                return;
              }
            }
          }
        }

        if (!cancelled && !handledRef.current) {
          timerRef.current = window.setTimeout(() => {
            void scanFrame();
          }, SCAN_INTERVAL_MS);
        }
      };

      void scanFrame();
    };

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, stopCamera, deliverResult]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingFile(true);
    setErrorMsg(null);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image'));
        el.src = objectUrl;
      });

      const mod = await import('jsqr');
      const jsQrDecode = mod.default;

      const scale = Math.min(1, 1024 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = canvasRef.current ?? document.createElement('canvas');
      canvasRef.current = canvas;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const code = jsQrDecode(imageData.data, width, height, {
        inversionAttempts: 'attemptBoth',
      });

      if (code?.data) {
        deliverResult(code.data);
      } else {
        setErrorMsg('No QR code detected in that photo. Try a closer, clearer shot.');
      }
    } catch {
      setErrorMsg('Could not read that image file. Try another photo or enter the card number manually.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      setDecodingFile(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-brand-black text-white shadow-2xl ring-1 ring-white/15 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="qr-scanner-title" className="flex items-center gap-2 font-display text-base font-bold sm:text-lg">
              <Camera className="size-4 text-brand-green" aria-hidden />
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-white/60">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* Viewfinder */}
        <div className="space-y-3 p-4 pb-safe sm:p-5">
          <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black ring-1 ring-white/10">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={cn(
                'h-full w-full object-cover',
                facingMode === 'user' && 'scale-x-[-1]',
                status === 'error' && 'opacity-20',
              )}
            />

            {/* Corner Reticle */}
            {status !== 'error' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-10">
                <div className="relative h-full w-full max-h-60 max-w-60">
                  <span className="absolute top-0 left-0 size-7 rounded-tl-xl border-t-3 border-l-3 border-emerald-400" />
                  <span className="absolute top-0 right-0 size-7 rounded-tr-xl border-t-3 border-r-3 border-emerald-400" />
                  <span className="absolute bottom-0 left-0 size-7 rounded-bl-xl border-b-3 border-l-3 border-emerald-400" />
                  <span className="absolute bottom-0 right-0 size-7 rounded-br-xl border-b-3 border-r-3 border-emerald-400" />
                </div>
              </div>
            )}

            {/* Status Overlay */}
            {status === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-xs text-white/80">
                <Loader2 className="size-6 animate-spin text-brand-green" aria-hidden />
                <span>Starting camera...</span>
              </div>
            )}

            {status === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
                <Camera className="size-8 text-white/35" aria-hidden />
                <p className="text-xs leading-relaxed text-white/75">{errorMsg}</p>
              </div>
            )}

            {status === 'scanning' && (
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur-xs">
                Align QR inside the frame{decoderMode === 'native' ? ' · Auto' : ''}
              </span>
            )}
          </div>

          {errorMsg && status !== 'error' && (
            <p role="alert" className="rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
              {errorMsg}
            </p>
          )}

          {/* Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleFlipCamera}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/85 transition-colors hover:bg-white/10"
              >
                <SwitchCamera className="size-3.5" aria-hidden />
                <span>Flip</span>
              </button>

              {torchSupported && (
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
                    torchOn
                      ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                      : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10',
                  )}
                >
                  {torchOn ? <FlashlightOff className="size-3.5" aria-hidden /> : <Flashlight className="size-3.5" aria-hidden />}
                  <span>{torchOn ? 'Off' : 'Torch'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={decodingFile}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-brand-green/40 bg-brand-green/15 px-3 text-xs font-semibold text-emerald-200 transition-colors hover:bg-brand-green/25 disabled:opacity-60"
            >
              {decodingFile ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ImageUp className="size-3.5" aria-hidden />}
              <span>Photo QR</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handlePhotoUpload(e)}
              className="hidden"
              aria-hidden
            />
          </div>
        </div>
      </div>
    </div>
  );
}
