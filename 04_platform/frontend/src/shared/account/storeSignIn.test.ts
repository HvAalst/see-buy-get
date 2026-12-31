// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { leaveStoreSignIn, storeSignInFor, takeStoreSignIn } from './storeSignIn';

/* 2026-12-31 — a computer's sign-in left for the Store app by another page of the site: taken once, by the half it is for, within a minute. */
const seller = { signIn: { seller: true, did: 'did:hana', token: { access_token: 't' } }, device: 'dvc_x', who: '+254712345678' };
const store = { signIn: { vendorId: 'ven_1', token: { access_token: 't' } } };
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('a sign-in left for the Store app', () => {
  it('is taken once, by the half it is for', () => {
    expect([storeSignInFor(), takeStoreSignIn('seller')]).toEqual([null, null]);
    expect(leaveStoreSignIn(seller)).toBe(true);
    expect([storeSignInFor(), takeStoreSignIn('store'), storeSignInFor()]).toEqual(['seller', null, 'seller']);
    expect(takeStoreSignIn('seller')).toEqual(seller);
    expect([takeStoreSignIn('seller'), sessionStorage.length]).toEqual([null, 0]);
    leaveStoreSignIn(store);
    expect([storeSignInFor(), takeStoreSignIn('store')]).toEqual(['store', store]);
  });

  it('is nobody’s after a minute, nor what is not one, and nobody is sent on where a browser keeps nothing', () => {
    leaveStoreSignIn(seller, 1000);
    expect([storeSignInFor(61_000), takeStoreSignIn('seller', 61_000), sessionStorage.length]).toEqual([null, null, 0]);
    sessionStorage.setItem('sbg.store-signin', '{"at":');
    expect(takeStoreSignIn('store')).toBeNull();
    vi.stubGlobal('sessionStorage', { setItem: () => { throw new Error('full'); }, getItem: () => { throw new Error('no'); }, removeItem: () => { throw new Error('no'); } });
    expect([leaveStoreSignIn(store), storeSignInFor(), takeStoreSignIn('store')]).toEqual([false, null, null]);
  });
});
