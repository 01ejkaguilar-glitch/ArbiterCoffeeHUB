import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function formatPrice(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? Number.parseFloat(value) : (value ?? 0);
  return peso.format(Number.isFinite(n) ? n : 0);
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Manila',
  }).format(new Date(iso));
}

export function excerpt(text: string, max = 140): string {
  const plain = text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return plain.length > max ? `${plain.slice(0, max).trimEnd()}…` : plain;
}

export function elapsedMinutes(iso: string, nowMs: number = Date.now()): number {
  const ms = nowMs - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 60_000));
}

export const NOTIFICATION_SOUND_KEY = 'arbiter.notification_sound';

export function isNotificationSoundEnabled(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    return window.localStorage.getItem(NOTIFICATION_SOUND_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(NOTIFICATION_SOUND_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

let lastChimeAt = 0;
let sharedAudioCtx: AudioContext | null = null;
let audioUnlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/** Unlocks Web Audio on the first user gesture so background notification chimes can play reliably. */
export function initAudioUnlock(): void {
  if (typeof window === 'undefined' || audioUnlockBound) return;
  audioUnlockBound = true;

  const unlock = () => {
    try {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore browser autoplay / audio device errors
    }
  };

  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true, passive: true });
}

/** Plays a pleasant two-tone service bell chime via Web Audio API. */
export function playChime(force = false): void {
  if (!force && !isNotificationSoundEnabled()) return;
  const nowMs = Date.now();
  if (!force && nowMs - lastChimeAt < 1500) return;
  lastChimeAt = nowMs;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const scheduleTone = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      overtoneGain.gain.setValueAtTime(0.0001, now + startOffset);
      overtoneGain.gain.linearRampToValueAtTime(peakGain * 0.2, now + startOffset + 0.01);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration * 0.65);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      gain.connect(ctx.destination);
      overtoneGain.connect(ctx.destination);

      osc.start(now + startOffset);
      overtone.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
      overtone.stop(now + startOffset + duration + 0.02);
    };

    // Two-tone service bell (C6 -> E6)
    scheduleTone(1046.5, 0, 0.42, 0.14);
    scheduleTone(1318.5, 0.12, 0.52, 0.12);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 850);
  } catch {
    // Ignore autoplay / WebAudio restrictions
  }
}
