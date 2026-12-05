import { saveCreds, type TowerClient } from './api';
import { useTowerApp } from './useTowerApp';
import { runHook, standInServer as standIn, type Answer, type Reply } from '../../shared/hookHarness';

/**
 * THE CONSOLE, RUN WITH A STAND-IN SERVER — for the tests (2026-12-05 — the owner: "build in the order as recommended",
 * the second of the five: the console's own hook is run, not read from its source, as the Shop's, the Driver's, the Hub's
 * and the Fleet app's are; first for the acts whose answer passed through it untested — a badge photo decided, a fleet
 * registered).
 *
 * The console's hook runs whole: it opens for the member of staff signed in in this tab, asks the server who that is as the
 * console does (operators/me, a raw read), reads what their roles reach, and every call it makes is written down and
 * answered as the test says — an api call by its name, a raw read by its method and path ("GET /v1/sbg/operators/me").
 * The live view is a long read through fetch: the tests stub fetch, so it never opens.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle, type Answer, type Reply } from '../../shared/hookHarness';

type Raw = (path: string, init?: { body?: unknown; params?: unknown }) => Promise<Reply>;

/** A stand-in server for the console's client: its api by name, and the raw reads by method and path. */
export function standInServer(answers: Record<string, Answer> = {}) {
  const server = standIn<TowerClient>(answers);
  const client = server.make() as unknown as { client: Record<string, unknown>; seed: () => Promise<void> };
  const raw =
    (method: string): Raw =>
    (path, init) => {
      const name = `${method} ${path}`;
      const args = init?.body === undefined ? [] : [init.body];
      server.calls.push({ name, args });
      const a = answers[name];
      return Promise.resolve(typeof a === 'function' ? (a as (...x: unknown[]) => Reply | Promise<Reply>)(...args) : (a ?? {}));
    };
  const methods = { GET: raw('GET'), POST: raw('POST'), PUT: raw('PUT'), PATCH: raw('PATCH'), DELETE: raw('DELETE') };
  client.client.sbg = {
    request: async (fn: (r: typeof methods) => Promise<Reply>) => {
      const r = await fn(methods);
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
  client.client.session = { clear: () => undefined, getToken: async () => 'a-stand-in-token' };
  client.seed = async () => undefined;
  return server;
}

/** The member of staff signed in in this tab. */
export const STAFF = { name: 'Amina Otieno', email: 'ops1@sbg.test' };

/**
 * The console's hook, run as the console runs it, for a member of staff signed in in this tab: asked who they are, the
 * server says their name, roles and countries (every working role and every country, unless the test says). `stop` closes
 * the console.
 */
export async function runTowerApp(server: ReturnType<typeof standInServer>, who: { name?: string; roles?: string[]; countries?: string[] } = {}) {
  saveCreds({ mode: 'staff', email: STAFF.email });
  if (!('GET /v1/sbg/operators/me' in server.answers)) {
    server.answers['GET /v1/sbg/operators/me'] = { data: { name: who.name ?? STAFF.name, roles: who.roles ?? ['support', 'vetting', 'money', 'admin'], countries: who.countries ?? ['*'] } };
  }
  return openTowerApp(server);
}

/** The console's hook, run with whatever this tab holds: a member of staff, the setup key, a company, or nobody. */
export async function openTowerApp(server: ReturnType<typeof standInServer>) {
  const run = await runHook(() => useTowerApp(server.make));
  return {
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    /** Do something as the member of staff does, and let what it set going land. */
    act: <T>(fn: (actions: ReturnType<typeof useTowerApp>['actions']) => T | Promise<T>) => {
      let out: T | undefined;
      return run.act(async (now) => void (out = await fn(now.actions))).then(() => out as T);
    },
    stop: () => run.stop(),
  };
}
