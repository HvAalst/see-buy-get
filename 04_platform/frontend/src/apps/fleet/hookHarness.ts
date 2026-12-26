import { saveManager, type FleetClient } from './api';
import { useFleetApp } from './useFleetApp';
import { runHook, standInServer as standIn, type Answer } from '../../shared/hookHarness';

/**
 * THE FLEET APP, RUN WITH A STAND-IN SERVER — for the tests (2026-12-05 — the owner: "Improve as recommended": the Fleet
 * app's own hook is run, not read from its source, as the Shop, Driver and Hub apps' are; first for a driver's new badge
 * photo, whose refusal must leave the sheet open and say nothing as sent).
 *
 * The app's own hook runs whole: it opens for the fleet office kept on this computer, reads the office's console as the app
 * does, and every call it makes to the server is written down and answered as the test says. The parts every app's harness
 * shares are in shared/hookHarness.ts; what is the Fleet app's own is here.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle, type Answer, type Reply } from '../../shared/hookHarness';

/** A stand-in server for the Fleet app's client. */
export function standInServer(answers: Record<string, Answer> = {}) {
  return standIn<FleetClient>(answers);
}

export const OFFICE = 'did:sbg:fleet:tumaini';
export const COMPANY = 'Tumaini Haulage';

/** The Fleet app's hook, run as the app runs it, for the office kept on this computer; `stop` closes the app. */
export async function runFleetApp(server: ReturnType<typeof standInServer>, did = OFFICE) {
  saveManager(did, COMPANY);
  const run = await runHook(() => useFleetApp(server.make));
  return {
    did,
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    get formsBack() {
      return run.current.formsBack;
    },
    /** Do something as the fleet office does, and let what it set going land. */
    act: (fn: (actions: ReturnType<typeof useFleetApp>['actions']) => unknown) => run.act((now) => fn(now.actions)),
    stop: () => run.stop(),
  };
}

/** One of the office's drivers, as Drivers lists them. */
export function driverRow(over: Record<string, unknown> = {}) {
  return { did: 'did:sbg:driver:amos', displayName: 'Amos Kiprotich', status: 'active', ...over };
}

/** The server's answers for an office with one driver, and nothing else on the road. */
export function oneDriver(over: Record<string, Answer> = {}): Record<string, Answer> {
  return {
    drivers: { data: [driverRow()] },
    vehicles: { data: [] },
    assignments: { data: [] },
    corridors: { data: [] },
    truckSubtypes: { data: [] },
    departures: { data: { items: [] } },
    fleetOffers: { data: [] },
    ...over,
  };
}
