import type { DriverClient } from './api';
import { saveDid } from './storage';
import { useDriverApp } from './useDriverApp';
import { runHook, standInServer as standIn, type Answer } from '../../shared/hookHarness';

/**
 * THE DRIVER APP, RUN WITH A STAND-IN SERVER AND A STAND-IN PHONE — for the tests (2026-12-03 — the owner: "fix as
 * recommended", after the weakness that what the app does over time was checked by reading its source).
 *
 * The app's own hook runs whole: it signs in from the phone's kept driver, reads its shift, follows the phone, and every
 * call it makes to the server is written down and answered as the test says. The phone is asked where it is, and the test
 * answers — now, later, or not at all — so a reading that is old, one that comes after the search, and a driver who has
 * moved on in between are all things a test can make happen. The parts every app's harness shares are in
 * shared/hookHarness.ts; what is the Driver app's own is here.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle, standInPhone, type Reading, type Reply } from '../../shared/hookHarness';

/** A stand-in server for the Driver app's client. */
export function standInServer(answers: Record<string, Answer> = {}) {
  return standIn<DriverClient>(answers);
}

/**
 * The Driver app's hook, run as the app runs it, for the driver kept on this phone. Its state and actions as they are
 * now; `stop` unmounts it, as closing the app does.
 */
export async function runDriverApp(server: ReturnType<typeof standInServer>, did = 'did:sbg:driver:amos') {
  saveDid(did);
  const run = await runHook(() => useDriverApp(server.make));
  return {
    did,
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    /** Do something as the driver does, and let what it set going land. */
    act: (fn: (actions: ReturnType<typeof useDriverApp>['actions']) => unknown) => run.act((now) => fn(now.actions)),
    stop: () => run.stop(),
  };
}

/** The server's answers for a driver on shift in a van, with nothing set for near me yet. */
export function onShift(over: Record<string, Answer> = {}): Record<string, Answer> {
  return {
    me: { data: { did: 'did:sbg:driver:amos', displayName: 'Amos', status: 'active' } },
    session: { data: { active: true, currency: 'KES', vehicle: { vehicleId: 'veh_1', qr: 'Q1', plate: 'KDA 100A', vehicleClass: 'van', capacityKg: 800, pricePerKm: 40, maxParcelKg: 30, allowsFragile: true, coldChain: false, carriesBulk: false, verified: true }, assignment: { work: null } } },
    claims: { data: { claims: [], remainingCapacityKg: 800 } },
    ...over,
  };
}
