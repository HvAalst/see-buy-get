// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFiles, keepFile, keptFile, keptFileMark } from '../../shared/keptFiles';
import { later, onShift, runDriverApp, settle, standInPhone, standInServer, type Reply } from './hookHarness';

/*
 * 2026-12-24 — A SENDER'S PACKING LIST OPENS WITH NO SIGNAL (the owner: "fix that weakness"). The note was kept on the phone and the list
 * attached to the same load was not. Held to here: it is fetched the moment the load is the driver's, once and not at every refresh — the
 * driver pays for the megabytes — and again when its sender changed it; it goes with the load, and at sign-out, also when it was still
 * coming then; and the note is kept as before while the list is on its way.
 */

/** The browser's store for files, as much of one as is used. */
function fakeCaches(broken = false) {
  const held = new Map<string, Response>();
  const at = (k: unknown) => new URL(typeof k === 'string' ? k : (k as Request).url, 'https://app.test').href;
  const cache = {
    put: async (k: unknown, r: Response) => {
      if (broken) throw new Error('QuotaExceededError');
      held.set(at(k), r);
    },
    match: async (k: unknown) => held.get(at(k))?.clone(),
    delete: async (k: unknown) => held.delete(at(k)),
    keys: async () => [...held.keys()].map((url) => ({ url })),
  };
  return { held, caches: { open: async () => cache } as unknown as CacheStorage };
}

const D = 'did:sbg:driver:amos';
const pdf = (words: string) => new Blob([words], { type: 'application/pdf' });
const read = async (owner: string, ref: string, c?: CacheStorage) => (await keptFile(owner, ref, c))?.blob.text();

describe('a file kept on the phone', () => {
  it('comes back as the file it was, with when it was kept and which one it is; another driver reads nothing of it', async () => {
    const { caches } = fakeCaches();
    expect(await keepFile(D, 'frt_1', pdf('list one'), 'mark-1', Date.parse('2026-12-24T10:00:00Z'), caches)).toBe(true);
    const kept = await keptFile(D, 'frt_1', caches);
    expect(kept?.keptAt).toBe('2026-12-24T10:00:00.000Z');
    expect(kept?.blob.type).toBe('application/pdf');
    expect(await kept?.blob.text()).toBe('list one');
    expect(await keptFileMark(D, 'frt_1', caches)).toBe('mark-1');
    expect(await keptFile('did:sbg:driver:other', 'frt_1', caches)).toBeNull();
  });

  it('is forgotten with its load, and only this driver’s', async () => {
    const { caches } = fakeCaches();
    for (const ref of ['frt_1', 'frt_2']) await keepFile(D, ref, pdf(ref), 'm', 0, caches);
    await keepFile('did:sbg:driver:amos2', 'frt_1', pdf('theirs'), 'm', 0, caches);
    await forgetFiles(D, ['frt_2'], caches);
    expect([await read(D, 'frt_1', caches), await read(D, 'frt_2', caches), await read('did:sbg:driver:amos2', 'frt_1', caches)]).toEqual([undefined, 'frt_2', 'theirs']);
  });

  it('a phone that is full, or has no such store, is no error: there is simply no copy', async () => {
    const { caches } = fakeCaches(true);
    expect(await keepFile(D, 'frt_1', pdf('x'), 'm', 0, caches)).toBe(false);
    expect(await keptFile(D, 'frt_1', caches)).toBeNull();
    const none = { open: async () => Promise.reject(new Error('blocked')) } as unknown as CacheStorage;
    expect(await keptFile(D, 'frt_1', none)).toBeNull();
    expect(await keptFileMark(D, 'frt_1', none)).toBeNull();
    await expect(forgetFiles(D, [], none)).resolves.toBeUndefined();
  });
});

describe('the Driver app, run', () => {
  let app: Awaited<ReturnType<typeof runDriverApp>> | null = null;
  const load = (over: Record<string, unknown> = {}) => ({ kind: 'freight', ref: 'frt_1', code: 'FRT-1', status: 'claimed', pickupLabel: 'A', destLabel: 'B', weightKg: 10, ownPackingList: { at: 'first', pdf: true }, ...over });
  let claims: unknown[] = [];
  const list = vi.fn<(ref: string) => Reply | Promise<Reply>>();

  const start = async () => {
    standInPhone();
    app = await runDriverApp(standInServer(onShift({ claims: () => ({ data: { claims, remainingCapacityKg: 800 } }), freightNote: () => ({ data: '<p>note</p>' }), freightPackingList: list })));
    await settle();
    return app;
  };
  const again = async () => {
    await app!.act((a) => a.refresh());
    await settle();
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.stubGlobal('caches', fakeCaches().caches);
    claims = [load()];
    list.mockReset().mockImplementation(() => ({ data: pdf('the list') }));
  });
  afterEach(async () => {
    await app?.stop();
    app = null;
    vi.unstubAllGlobals();
  });

  it('keeps the list of a load that is theirs, once — and the new one when its sender changed it', async () => {
    await start();
    expect(await read(D, 'frt_1')).toBe('the list');
    await again();
    expect(list).toHaveBeenCalledTimes(1);
    claims = [load({ ownPackingList: { at: 'second', pdf: true } })];
    list.mockImplementation(() => ({ data: pdf('the new list') }));
    await again();
    expect(list).toHaveBeenCalledTimes(2);
    expect(await read(D, 'frt_1')).toBe('the new list');
  });

  it('asks for none where none is attached, and lets the copy go when its sender took it off or the load is no longer theirs', async () => {
    claims = [load(), load({ ref: 'frt_2', ownPackingList: undefined })];
    await start();
    expect(list.mock.calls.map((c) => c[0])).toEqual(['frt_1']);
    claims = [load({ ownPackingList: undefined })];
    await again();
    expect(await keptFile(D, 'frt_1')).toBeNull();
  });

  it('while a large one is on its way it is not asked for twice, and the note is kept meanwhile', async () => {
    const slow = later<Reply>();
    list.mockImplementation(() => slow.promise);
    await start();
    await again();
    expect(list).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(`sbg-paper:${D}:frt_1`)).toContain('note');
    slow.resolve({ data: pdf('large') });
    await settle();
    expect(await read(D, 'frt_1')).toBe('large');
  });

  it('with no signal the copy stays, and one that did not come is asked for again', async () => {
    list.mockImplementation(() => ({ error: { code: 'NETWORK', status: 0, title: '', detail: '', retryable: true } as unknown as Reply['error'] }));
    await start();
    expect(await keptFile(D, 'frt_1')).toBeNull();
    list.mockImplementation(() => ({ data: pdf('at last') }));
    await again();
    expect(await read(D, 'frt_1')).toBe('at last');
  });

  it('signing out forgets what was kept', async () => {
    await start();
    expect(await read(D, 'frt_1')).toBe('the list');
    await app!.act((a) => a.signOut());
    await settle();
    expect(await keptFile(D, 'frt_1')).toBeNull();
  });

  it('nothing is left on the phone at sign-out: not what was kept, and not what was still coming', async () => {
    await start();
    expect(await read(D, 'frt_1')).toBe('the list');
    const slow = later<Reply>();
    list.mockImplementation(() => slow.promise);
    claims = [load(), load({ ref: 'frt_2' })];
    await again();
    await app!.act((a) => a.signOut());
    await settle();
    slow.resolve({ data: pdf('too late') });
    await settle();
    expect([await keptFile(D, 'frt_1'), await keptFile(D, 'frt_2')]).toEqual([null, null]);
  });
});
