import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SbgClient } from '../lib/sbg';
import { begunAt, hereUntilThere, type BegunStore } from './begunForms';
import type { FormStore } from './keptForm';

/*
 * 2026-12-26 — A FORM BEGUN, KEPT BY OUR SERVER (begunForms.ts; the owner: "fix the weaknesses and build the same for fleet"): one write at a
 * time and the newest wins; and for an app that works with no signal, on the phone until our server has it.
 */
const turn = () => new Promise((done) => setTimeout(done, 0));
afterEach(() => vi.useRealTimers());

/** Our server answering each call when the test says. */
function slowServer() {
  const open: Array<{ verb: string; path: string; body?: unknown; done: (r: { data?: unknown; error?: unknown }) => void; fail: () => void }> = [];
  const verb = (name: string) => (path: string, init: { params: { path: { kind: string } }; body?: { form: unknown } }) =>
    new Promise((done, no) => open.push({ verb: name, path: path.replace('{kind}', init.params.path.kind), body: init.body?.form, done: (r) => done({ data: null, error: null, ...r }), fail: () => no(new Error('no signal')) }));
  const raw = { GET: verb('GET'), PUT: verb('PUT'), DELETE: verb('DELETE') };
  return { open, sbg: { request: (fn: (c: never) => Promise<unknown>) => fn(raw as never) } as unknown as SbgClient };
}

describe('kept by our server', () => {
  it('each app at its own door', async () => {
    const { open, sbg } = slowServer();
    begunAt(sbg, 'fleet').keep('driver', { a: 1 });
    begunAt(sbg, 'business').drop('trade');
    expect(open.map((c) => `${c.verb} ${c.path}`)).toEqual(['PUT /v1/sbg/fleet/me/begun/driver', 'DELETE /v1/sbg/business/me/begun/trade']);
  });

  it('on a slow line only the newest waits, and nothing typed earlier arrives after it', async () => {
    const { open, sbg } = slowServer();
    const store = begunAt(sbg, 'fleet');
    store.keep('run', 'M');
    store.keep('run', 'Mo');
    store.keep('run', 'Mom');
    expect(open.map((c) => c.body)).toEqual(['M']);
    open[0].done({});
    await turn();
    expect(open.map((c) => c.body)).toEqual(['M', 'Mom']);
    // Another form is not held up by this one.
    store.keep('driver', 'A');
    expect(open).toHaveLength(3);
  });

  it('sent while a write was still on its way: it is dropped after it, never kept again by it', async () => {
    const { open, sbg } = slowServer();
    const store = begunAt(sbg, 'fleet');
    store.keep('run', 'M');
    store.keep('run', 'Mo');
    store.drop('run');
    open[0].fail();
    await turn();
    expect(open.map((c) => c.verb)).toEqual(['PUT', 'DELETE']);
  });

  it('a read waits for what is being written, says since when, and nothing where it could not be asked', async () => {
    const { open, sbg } = slowServer();
    const store = begunAt(sbg, 'fleet');
    store.keep('run', 'M');
    const read = store.saved('run');
    await turn();
    expect(open).toHaveLength(1);
    open[0].done({});
    await turn();
    expect(open[1].verb).toBe('GET');
    open[1].done({ data: { begun: { form: 'M', savedAt: '2026-12-26T09:00:00.000Z' } } });
    expect(await read).toEqual({ form: 'M', savedAt: '2026-12-26T09:00:00.000Z' });
    const lost = store.read('run');
    await turn();
    open[2].fail();
    expect(await lost).toBeNull();
  });

  it('says it is there only once our server took it', async () => {
    const { open, sbg } = slowServer();
    const store = begunAt(sbg, 'fleet');
    const there = vi.fn();
    store.put('run', 'M', there);
    open[0].done({ error: { code: 'NETWORK' } });
    await turn();
    expect(there).not.toHaveBeenCalled();
    store.put('run', 'Mo', there);
    open[1].done({});
    await turn();
    expect(there).toHaveBeenCalledTimes(1);
  });
});

describe('on the phone until our server has it', () => {
  const NOW = Date.parse('2026-12-26T09:00:00.000Z');
  const phone = (start: Record<string, unknown> = {}) => {
    const on = new Map<string, unknown>(Object.entries(start));
    return { on, store: { wait: 0, read: (k) => on.get(k) ?? null, keep: (k, f) => void on.set(k, f), drop: (k) => void on.delete(k) } as FormStore };
  };
  const server = (saved: { form: unknown; savedAt: string } | null = null) => {
    const puts: Array<{ kind: string; form: unknown; there?: () => void }> = [];
    const drops: string[] = [];
    const store = { wait: 0, saved: async () => saved, read: async () => saved?.form ?? null, keep: () => undefined, put: (kind, form, there) => void puts.push({ kind, form, there }), drop: (kind) => void drops.push(kind) } as BegunStore;
    return { puts, drops, store };
  };

  it('typed: here at once, and gone from here when our server says it has that very one', () => {
    const p = phone();
    const s = server();
    const both = hereUntilThere(p.store, s.store, () => NOW);
    both.keep('driver', { name: 'A' });
    expect(p.on.get('driver')).toEqual({ at: NOW, form: { name: 'A' } });
    both.keep('driver', { name: 'Am' });
    // The first one's answer comes in after more was typed: the copy here is newer, and stays.
    s.puts[0].there!();
    expect(p.on.size).toBe(1);
    s.puts[1].there!();
    expect(p.on.size).toBe(0);
  });

  it('nothing here: what our server has', async () => {
    expect(await hereUntilThere(phone().store, server({ form: { name: 'Amos' }, savedAt: new Date(NOW).toISOString() }).store).read('driver')).toEqual({ name: 'Amos' });
    expect(await hereUntilThere(phone().store, server().store).read('driver')).toBeNull();
  });

  it('both: the newer one, and the copy here is sent when it is that one', async () => {
    const here = { driver: { at: NOW, form: { name: 'here' } } };
    const later = server({ form: { name: 'there' }, savedAt: new Date(NOW + 1000).toISOString() });
    const p = phone(here);
    expect(await hereUntilThere(p.store, later.store).read('driver')).toEqual({ name: 'there' });
    expect([p.on.size, later.puts.length]).toEqual([0, 0]);

    const older = server({ form: { name: 'there' }, savedAt: new Date(NOW - 1000).toISOString() });
    const q = phone(here);
    expect(await hereUntilThere(q.store, older.store).read('driver')).toEqual({ name: 'here' });
    expect(older.puts.map((x) => x.form)).toEqual([{ name: 'here' }]);
    older.puts[0].there!();
    expect(q.on.size).toBe(0);
  });

  it('a copy from before today, which says no time, is older than anything our server has and is still sent where it has nothing', async () => {
    const old = { driver: { name: 'before' } };
    expect(await hereUntilThere(phone(old).store, server({ form: { name: 'there' }, savedAt: new Date(NOW).toISOString() }).store).read('driver')).toEqual({ name: 'there' });
    const s = server();
    expect(await hereUntilThere(phone(old).store, s.store).read('driver')).toEqual({ name: 'before' });
    expect(s.puts.map((x) => x.form)).toEqual([{ name: 'before' }]);
  });

  it('our server silent: the copy here is not held up by it', async () => {
    vi.useFakeTimers();
    const s = { ...server().store, saved: () => new Promise<null>(() => undefined) };
    const read = hereUntilThere(phone({ driver: { at: NOW, form: { name: 'here' } } }).store, s).read('driver');
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await read).toEqual({ name: 'here' });
  });

  it('sent or started again: gone from both, and an answer still on its way brings nothing back', () => {
    const p = phone();
    const s = server();
    const both = hereUntilThere(p.store, s.store, () => NOW);
    both.keep('driver', { name: 'A' });
    both.drop('driver');
    expect([p.on.size, s.drops]).toEqual([0, ['driver']]);
    both.keep('driver', { name: 'B' });
    s.puts[0].there!();
    expect(p.on.size).toBe(1);
  });
});
