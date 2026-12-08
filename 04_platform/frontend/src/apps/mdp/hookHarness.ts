import { saveDid, type MdpClient } from './api';
import { useMdpApp } from './useMdpApp';
import { runHook, standInServer as standIn, type Answer } from '../../shared/hookHarness';

/**
 * THE HUB APP, RUN WITH A STAND-IN SERVER — for the tests (2026-12-05 — the owner: "Improve as recommended": the Hub app gets
 * the way of being tested the Driver and Shop apps have, so what it does over time is run, not read from its source).
 *
 * The app's own hook runs whole: it opens for the hub kept on the phone, reads the hub and its floor as the app does, and
 * every call it makes to the server is written down and answered as the test says. The parts every app's harness shares are
 * in shared/hookHarness.ts; what is the Hub app's own is here.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle, type Answer, type Reply } from '../../shared/hookHarness';

/** A stand-in server for the Hub app's client. */
export function standInServer(answers: Record<string, Answer> = {}) {
  return standIn<MdpClient>(answers);
}

export const HUB = 'did:sbg:mdp:juja';
export const HUB_ID = 'mdp_juja';

/** The Hub app's hook, run as the app runs it, for the hub kept on this phone; `stop` closes the app. */
export async function runHubApp(server: ReturnType<typeof standInServer>, did = HUB) {
  saveDid(did);
  const run = await runHook(() => useMdpApp(server.make));
  return {
    did,
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    /** Do something as the person on the floor does, and let what it set going land. */
    act: (fn: (actions: ReturnType<typeof useMdpApp>['actions']) => unknown) => run.act((now) => fn(now.actions)),
    stop: () => run.stop(),
  };
}

/** The hub as the network lists it: approved, so its floor takes things in, in Kenya. */
export function hubRecord(over: Record<string, unknown> = {}) {
  return { mdpId: HUB_ID, did: HUB, name: 'Juja Hub', country: 'KE', zone: 'KE-NBO', vetting: { state: 'approved' }, ...over };
}

/** The server's answers for an approved hub with an empty floor. */
export function openHub(over: Record<string, Answer> = {}): Record<string, Answer> {
  return {
    mdps: { data: [hubRecord()] },
    floor: { data: { mdpId: HUB_ID, queue: [], total: 0, parcels: [], bags: [] } },
    arrivals: { data: { arrivals: [] } },
    handovers: { data: [] },
    moves: { data: { mdpId: HUB_ID, items: [] } },
    ...over,
  };
}
