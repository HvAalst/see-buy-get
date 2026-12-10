import { useHomeApp } from './useHomeApp';
import { runHook } from '../../shared/hookHarness';

/**
 * THE FRONT DOOR'S HOOK, RUN WITH A STAND-IN SERVER — for the tests (2026-12-10 — the coordinator, after the finder's results
 * began to follow each choice: an older answer that comes late must never overwrite a newer one, and that was checked only by
 * reading the hook). The front door asks the server through public calls, not through a client the hook is handed, so the stand-in
 * is the page's own `fetch`: every call written down by its path and query, and answered as the test says — now, or later.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle } from '../../shared/hookHarness';

/** An answer to one call: the body, and the status (200 unless said). A promise is an answer that comes when the test lets it. */
export type FetchReply = { body?: unknown; status?: number };
export type FetchAnswer = FetchReply | Promise<FetchReply> | ((path: string, query: URLSearchParams) => FetchReply | Promise<FetchReply>);

/**
 * A stand-in for the page's `fetch`, answering by the path asked (`/v1/sbg/agents/find`), the first answer listed for it whose
 * path the asked one ends with; unanswered calls hang, as a quiet server's. `calls` are the paths and queries, in order.
 */
export function standInFetch(answers: Array<[path: string, answer: FetchAnswer]> = []) {
  const calls: Array<{ path: string; query: URLSearchParams }> = [];
  const queue = [...answers];
  const fetch = (input: string | URL | Request): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://stand-in.test');
    calls.push({ path: url.pathname, query: url.searchParams });
    const at = queue.findIndex(([p]) => url.pathname.endsWith(p));
    if (at < 0) return new Promise<Response>(() => undefined);
    const [, a] = queue.splice(at, 1)[0];
    const reply = typeof a === 'function' ? a(url.pathname, url.searchParams) : a;
    return Promise.resolve(reply).then((r) => new Response(JSON.stringify(r.body ?? null), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } }));
  };
  return {
    fetch,
    calls,
    /** The queries of every call to one path. */
    asked: (path: string) => calls.filter((c) => c.path.endsWith(path)).map((c) => Object.fromEntries(c.query.entries())),
    /** Answer the next call to `path` (after those already listed). */
    answer: (path: string, a: FetchAnswer) => void queue.push([path, a]),
  };
}

/** The front door's hook, run as the page runs it; `stop` closes the page. */
export async function runHomeApp() {
  const run = await runHook(() => useHomeApp());
  return {
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    /** Do something as the visitor does, and let what it set going land. */
    act: (fn: (actions: ReturnType<typeof useHomeApp>['actions']) => unknown) => run.act((now) => fn(now.actions)),
    stop: () => run.stop(),
  };
}
