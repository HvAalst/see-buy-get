import { saveCreds, type VendorClient } from './api';
import { useVendorApp } from './useVendorApp';
import { runHook, standInServer as standIn, type Answer } from '../../shared/hookHarness';

/**
 * THE STORE APP, RUN WITH A STAND-IN SERVER — for the tests (2026-12-24, as the Shop, Hub and Driver apps have it): the app's own hook
 * runs whole for the store kept on the phone, and every call it makes to the server is written down and answered as the test says. The
 * parts every app's harness shares are in shared/hookHarness.ts; what is the Store app's own is here.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle, type Answer, type Reply } from '../../shared/hookHarness';

export const STORE = 'ven_0f1e2d';

/** The store as its own sign-in reads it, in Kenya, with nothing of its own said yet. */
export function storeRecord(over: Record<string, unknown> = {}) {
  return {
    vendorId: STORE,
    did: 'did:sbg:vendor:duka',
    name: 'Duka Bora',
    country: 'KE',
    currency: 'KES',
    balance: 1200,
    hasAccount: true,
    shippingPolicy: { mode: 'capped', freeOverSubtotal: 5000, buyerContributionCap: 300 },
    createdAt: '2026-12-01T08:00:00.000Z',
    ...over,
  };
}

/** A stand-in server for the Store app's client: the store's record, no orders yet, and nothing else unless the test says so. */
export function standInServer(answers: Record<string, Answer> = {}) {
  return standIn<VendorClient>({ me: { data: storeRecord() }, orders: { data: { items: [], total: 0 } }, ...answers });
}

/** The Store app's hook, run as the app runs it, for the store kept on this phone; `stop` closes the app. */
export async function runVendorApp(server: ReturnType<typeof standInServer>) {
  saveCreds(STORE);
  const run = await runHook(() => useVendorApp(server.make));
  return {
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    /** Do something as the person at the store does, and let what it set going land. */
    act: (fn: (actions: ReturnType<typeof useVendorApp>['actions']) => unknown) => run.act((now) => fn(now.actions)),
    stop: () => run.stop(),
  };
}
