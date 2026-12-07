import { AxiosError } from 'axios';
import type { PosOrderPayload } from '@/types/api';

const POS_QUEUE_KEY = 'arbiter.pos_offline_queue';

export interface QueuedPosOrder {
  localId: string;
  queuedAt: string;
  payload: PosOrderPayload;
  totalEstimate: number;
}

export interface FlushPosResult {
  synced: number;
  failed: number;
  errors: string[];
}

export function readPosQueue(storage: Storage | undefined = globalThis.localStorage): QueuedPosOrder[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(POS_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedPosOrder[]) : [];
  } catch {
    return [];
  }
}

function writePosQueue(queue: QueuedPosOrder[], storage: Storage | undefined = globalThis.localStorage) {
  if (!storage) return;
  try {
    if (queue.length === 0) storage.removeItem(POS_QUEUE_KEY);
    else storage.setItem(POS_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueuePosOrder(
  payload: PosOrderPayload,
  totalEstimate: number,
  storage: Storage | undefined = globalThis.localStorage,
): QueuedPosOrder {
  const entry: QueuedPosOrder = {
    localId: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    queuedAt: new Date().toISOString(),
    payload,
    totalEstimate,
  };
  const next = [...readPosQueue(storage), entry];
  writePosQueue(next, storage);
  return entry;
}

export function removeQueuedPosOrder(
  localId: string,
  storage: Storage | undefined = globalThis.localStorage,
): QueuedPosOrder[] {
  const next = readPosQueue(storage).filter((q) => q.localId !== localId);
  writePosQueue(next, storage);
  return next;
}

function isNetworkFailure(error: unknown): boolean {
  if (error instanceof AxiosError) {
    return !error.response;
  }
  if (error && typeof error === 'object' && 'isNetworkError' in error) {
    return Boolean((error as { isNetworkError?: boolean }).isNetworkError);
  }
  return error instanceof TypeError;
}

/**
 * Processes queued POS orders FIFO.
 * Keeps items that fail due to network loss; drops items that succeed or fail permanently (4xx).
 */
export async function flushPosQueue(
  submitFn: (payload: PosOrderPayload) => Promise<unknown>,
  storage: Storage | undefined = globalThis.localStorage,
): Promise<FlushPosResult> {
  const queue = readPosQueue(storage);
  if (queue.length === 0) return { synced: 0, failed: 0, errors: [] };

  let synced = 0;
  let failed = 0;
  const errors: string[] = [];
  const remaining: QueuedPosOrder[] = [];

  for (let i = 0; i < queue.length; i++) {
    const entry = queue[i];
    try {
      await submitFn(entry.payload);
      synced += 1;
    } catch (err) {
      if (isNetworkFailure(err)) {
        // Keep this entry and all subsequent entries in order for retry
        remaining.push(...queue.slice(i));
        failed += queue.length - i;
        errors.push('Still offline — remaining POS orders stay queued.');
        break;
      }
      // Permanent server rejection (e.g. insufficient stock / validation): drop from queue & report
      failed += 1;
      const msg =
        err instanceof AxiosError
          ? (err.response?.data?.message as string) || `Order rejected (${err.response?.status})`
          : 'Queued order rejected by server';
      errors.push(`${entry.localId}: ${msg}`);
    }
  }

  writePosQueue(remaining, storage);
  return { synced, failed, errors };
}
