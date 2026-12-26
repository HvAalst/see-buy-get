// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runVendorApp, standInServer, storeRecord, type Answer } from './hookHarness';

/*
 * 2026-12-26 — IN THE STORE APP, an order half filled in is back (shared/keptForm.ts): when the phone closed the app, and when somebody looked
 * at another screen in between, which emptied it before. A sent one is gone, and another order starts empty.
 */
const CHECKOUT = { id: 'chk_1', destAgentDid: 'did:shop:b', buyerEmail: 'asha@example.com', externalOrderId: '1001', status: 'open' };
const OTHER = { ...CHECKOUT, id: 'chk_2', externalOrderId: '1002' };
/** A session the server ended, as the session's own client tells it. */
const ENDED = { code: 'UNAUTHORIZED', status: 401, title: 'Signed out', detail: 'Your session has ended.', retryable: false, params: { source: 'mint' } } as never;
const pause = () => new Promise((done) => setTimeout(done, 350));
const kept = () => Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:'));
const server = (over: Record<string, Answer> = {}) => standInServer({ me: { data: storeRecord() }, checkouts: { data: [CHECKOUT, OTHER] }, ...over });
let app: Awaited<ReturnType<typeof runVendorApp>> | null = null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(async () => {
  await app?.stop();
  app = null;
  vi.unstubAllGlobals();
});

describe('an order half filled in', () => {
  it('is back after the phone closed the app, from the ship tab: said so, and "Start again" empties it', async () => {
    app = await runVendorApp(server());
    await app.act((a) => a.startMint(CHECKOUT as never));
    await pause();
    expect(kept()).toEqual([]); // opened only: what the checkout filled in is not something they typed
    await app.act((a) => a.setForm({ l: '30', w: '20', h: '10', kg: '2', photoRef: 'med_1', noGoodsWithOwnRules: true }));
    await pause();
    expect(kept()).toHaveLength(1);
    await app.stop();

    app = await runVendorApp(server());
    await app.act((a) => a.resumeMint());
    expect(app.state).toMatchObject({ screen: 'mint', mintStep: 'parcel', mintBack: true, form: { checkoutId: 'chk_1', l: '30', photoRef: 'med_1', buyerEmail: 'asha@example.com', noGoodsWithOwnRules: false } });
    await app.act((a) => a.startMint(CHECKOUT as never, true));
    expect(app.state).toMatchObject({ mintBack: false, form: { checkoutId: 'chk_1', l: '', photoRef: '', buyerEmail: 'asha@example.com' } });
    await pause();
    expect(kept()).toEqual([]);
  });

  it('stays while they look at another screen; another order starts empty', async () => {
    app = await runVendorApp(server());
    await app.act((a) => a.startMint());
    await app.act((a) => a.setForm({ l: '30', buyerName: 'Asha' }));
    await app.act((a) => a.go('orders'));
    await app.act((a) => a.resumeMint());
    expect(app.state).toMatchObject({ mintBack: true, form: { l: '30', buyerName: 'Asha' } });
    await app.act((a) => a.startMint(OTHER as never));
    expect(app.state).toMatchObject({ mintBack: false, form: { checkoutId: 'chk_2', l: '', buyerName: '' } });
  });

  it('is still there when the sign-in ran out, once the store is signed in again', async () => {
    app = await runVendorApp(server());
    await app.act((a) => a.startMint());
    await app.act((a) => a.setForm({ l: '30' }));
    await pause();
    await app.stop();
    app = await runVendorApp(server({ me: { error: ENDED } }));
    expect([app.state.phase, app.state.form.l, kept().length]).toEqual(['signin', '', 1]);
    await pause();
    await app.stop();
    app = await runVendorApp(server());
    expect(app.state.form.l).toBe('30');
  });

  it('is gone once it is sent, and at sign-out', async () => {
    app = await runVendorApp(server({ mint: { data: { parcel: { parcelId: 'PUD-9' }, paid: true } } }));
    await app.act((a) => a.startMint(CHECKOUT as never));
    await app.act((a) => a.setForm({ l: '30', w: '20', h: '10', kg: '2', photoRef: 'med_1', originDid: 'did:shop:a' }));
    await pause();
    await app.act((a) => a.submitMint());
    await pause();
    expect(app.state.mintStep).toBe('label');
    expect(kept()).toEqual([]);
    await app.act((a) => a.resumeMint());
    expect(app.state).toMatchObject({ mintBack: false, form: { checkoutId: null, l: '' } });

    await app.act((a) => a.setForm({ l: '44' }));
    await pause();
    expect(kept()).toHaveLength(1);
    await app.act((a) => a.signOut());
    await pause();
    expect(kept()).toEqual([]);
  });
});
