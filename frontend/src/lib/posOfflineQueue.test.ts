import { describe, expect, it } from 'vitest';
import { enqueuePosOrder, flushPosQueue, readPosQueue, removeQueuedPosOrder } from './posOfflineQueue';
import type { PosOrderPayload } from '@/types/api';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

const samplePayload: PosOrderPayload = {
  items: [{ product_id: 1, quantity: 2 }],
  order_type: 'dine-in',
  payment_method: 'cash',
  amount_tendered: 300,
};

describe('posOfflineQueue', () => {
  it('enqueues, reads, and removes orders', () => {
    const store = createMemoryStorage();
    expect(readPosQueue(store)).toEqual([]);

    const e1 = enqueuePosOrder(samplePayload, 240, store);
    const e2 = enqueuePosOrder({ ...samplePayload, order_type: 'take-out' }, 120, store);
    expect(readPosQueue(store)).toHaveLength(2);

    removeQueuedPosOrder(e1.localId, store);
    expect(readPosQueue(store).map((x) => x.localId)).toEqual([e2.localId]);
  });

  it('flushes FIFO and preserves remaining items on network failure', async () => {
    const store = createMemoryStorage();
    enqueuePosOrder(samplePayload, 240, store);
    const second = enqueuePosOrder({ ...samplePayload, order_type: 'take-out' }, 120, store);

    let calls = 0;
    const res = await flushPosQueue(async () => {
      calls += 1;
      if (calls === 2) {
        throw { isNetworkError: true };
      }
      return { ok: true };
    }, store);

    expect(res.synced).toBe(1);
    expect(res.failed).toBe(1);
    expect(readPosQueue(store).map((x) => x.localId)).toEqual([second.localId]);
  });
});
