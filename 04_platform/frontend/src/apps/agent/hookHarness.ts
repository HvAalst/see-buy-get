import { saveDid, type AgentClient } from './api';
import { useAgentApp } from './useAgentApp';
import { runHook, standInServer as standIn, type Answer } from '../../shared/hookHarness';

/**
 * THE SHOP APP, RUN WITH A STAND-IN SERVER — for the tests (2026-12-03 — the owner: "make the changes as recommended": the
 * apps whose order and timing were still checked by reading their source get the Driver app's way of being tested, the
 * Shop app first, as it had the most such checks).
 *
 * The app's own hook runs whole: it opens for the shop kept on the phone, reads the shop as the app does, and every call it
 * makes to the server is written down and answered as the test says. The parts every app's harness shares are in
 * shared/hookHarness.ts; what is the Shop app's own is here.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle, type Answer, type Reply } from '../../shared/hookHarness';

/** A stand-in server for the Shop app's client. */
export function standInServer(answers: Record<string, Answer> = {}) {
  return standIn<AgentClient>(answers);
}

/** The Shop app's hook, run as the app runs it, for the shop kept on this phone; `stop` closes the app. */
export async function runShopApp(server: ReturnType<typeof standInServer>, did = SHOP) {
  saveDid(did);
  const run = await runHook(() => useAgentApp(server.make));
  return {
    did,
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    get takeInBack() {
      return run.current.takeInBack;
    },
    /** Do something as the shopkeeper does, and let what it set going land. */
    act: (fn: (actions: ReturnType<typeof useAgentApp>['actions']) => unknown) => run.act((now) => fn(now.actions)),
    stop: () => run.stop(),
  };
}

export const SHOP = 'did:sbg:pudo:kilima';

/** The server's answers for a shop that is open and may take parcels in, in Kenya. */
export function openShop(over: Record<string, Answer> = {}): Record<string, Answer> {
  return {
    me: { data: { did: SHOP, displayName: 'Kilima Shop', status: 'active', country: 'KE', zone: 'KE-NBO' } },
    canTransact: { data: { canTransact: true } },
    funding: { data: { open: null } },
    ...over,
  };
}
