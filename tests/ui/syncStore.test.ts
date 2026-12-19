import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CACHE_STORAGE_KEY,
  CONFIG_STORAGE_KEY,
  OUTBOX_STORAGE_KEY,
  TaskBoardStore,
} from '../../src/services/syncStore';

describe('TaskBoardStore (optimistic cache & offline outbox)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loads demo seed synchronously and persists optimistic task mutations to localStorage cache', () => {
    const store = new TaskBoardStore();
    const initial = store.getSnapshot();
    expect(initial.syncStatus).toBe('demo');
    expect(initial.data.tasks.length).toBeGreaterThan(0);

    const created = store.upsertTask({
      type: 'self',
      title: '樂觀寫入測試項目',
      priority: 'high',
    });

    expect(store.getSnapshot().data.tasks.some((t) => t.id === created.id)).toBe(true);
    const cachedRaw = localStorage.getItem(CACHE_STORAGE_KEY);
    expect(cachedRaw).toContain('樂觀寫入測試項目');
  });

  it('blocks adding StatusLog to self tasks', () => {
    const store = new TaskBoardStore();
    const selfTask = store.upsertTask({ type: 'self', title: '自辦工作' });

    expect(() =>
      store.addStatusLog({
        target_type: 'task',
        target_id: selfTask.id,
        note: '不應成功',
      }),
    ).toThrow();
  });

  it('queues mutations in outbox when GAS network fails and flushes them on retry', async () => {
    localStorage.setItem(
      CONFIG_STORAGE_KEY,
      JSON.stringify({ mode: 'gas', gasUrl: 'https://script.google.com/macros/s/test/exec', token: 'tok' }),
    );

    let shouldFail = true;
    const mockFetch = vi.fn(async () => {
      if (shouldFail) {
        throw new Error('Network offline');
      }
      return new Response(
        JSON.stringify({ ok: true, data: { task: {} }, error: null, serverTime: '2026-12-13T20:00:00+08:00' }),
        { status: 200 },
      );
    });

    const store = new TaskBoardStore({ fetchImpl: mockFetch as unknown as typeof fetch });
    store.upsertTask({ type: 'self', title: '離線時建立的工作' });

    // Wait a microtask for async queue attempt
    await vi.waitFor(() => {
      expect(store.getSnapshot().syncStatus).toBe('error');
    });
    expect(store.getSnapshot().outboxCount).toBe(1);
    expect(JSON.parse(localStorage.getItem(OUTBOX_STORAGE_KEY) || '[]')).toHaveLength(1);

    // Recover network and retry
    shouldFail = false;
    const ok = await store.flushOutbox();
    expect(ok).toBe(true);
    expect(store.getSnapshot().syncStatus).toBe('synced');
    expect(store.getSnapshot().outboxCount).toBe(0);
    expect(JSON.parse(localStorage.getItem(OUTBOX_STORAGE_KEY) || '[]')).toHaveLength(0);
  });
});
