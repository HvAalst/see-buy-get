/**
 * 2026-12-14 — A PRACTICE ROUND ON THE APP'S REAL SCREENS (the owner, on where a lesson's examples come from before anybody
 * has started: "we initiate on guided learning on real screens").
 *
 * An app opened with `?practice=<lesson>` in its address is the app itself, whole: its own screens, its own buttons, its own
 * words. What is put in place of the real thing is underneath it, and only there:
 *
 * - WHAT THE PHONE KEEPS. `localStorage` and `sessionStorage` are stand-ins held in memory for as long as the page is open,
 *   with an example sign-in in them. The real sign-in kept on the phone is never read, and nothing of the practice is ever
 *   written to the phone: no parcel waiting to be sent, no photograph, no remembered answer.
 * - THE SERVER. Every call the app makes to SeeBuyGet is answered here, by the lesson's own example world. None leaves the
 *   phone. A call the lesson has no answer for is refused in words (a write) or answered with nothing (a read), never sent on.
 *
 * FAILS CLOSED. This is the first thing the app's entry file imports, so it has happened before any other part of the app
 * exists. Where a browser will not let its storage be stood in for, the round does not start: `safe` is false, the app's
 * entry draws a notice instead of the app, and every call is refused.
 *
 * Nothing here imports any other part of the app: it must be able to run first.
 */

export interface PracticeCall {
  method: string;
  /** From `/v1/` on, without the query. */
  path: string;
  query: URLSearchParams;
  /** A JSON body, read; anything else is left out. */
  body: unknown;
}

export interface PracticeAnswer {
  status?: number;
  data?: unknown;
  /** A refusal, as the server writes one: the app shows `detail` as it shows the server's own. */
  refuse?: { status: number; code: string; detail: string };
}

/** A lesson's example world: what the server would have said. Nothing for a call it does not know. */
export type PracticeWorld = (call: PracticeCall) => PracticeAnswer | null | undefined;

/** A lesson as the round needs it: its world, and what a write it has no answer for is refused with, in the reader's words. */
export interface PracticeLesson {
  answer: PracticeWorld;
  notPart(): string;
}

export interface PracticeRun {
  lesson: string;
  /** What else the address said (the country and the money the examples are in). */
  asked: URLSearchParams;
  /** Every call the app made, in order. */
  calls: PracticeCall[];
  /** Told after each call is answered. Returns how to stop being told. */
  listen(fn: () => void): () => void;
  /** False where the stand-ins could not be put in place: the app must not be drawn. */
  safe: boolean;
}

export interface PracticeSetUp {
  /** The lessons this app has. An address that asks for any other is the app as it is every day. */
  lessons: readonly string[];
  /** The example sign-in, written into the stand-in storage before the app reads it. */
  seed(local: Storage, session: Storage, asked: URLSearchParams): void;
  /** The lesson, fetched only when a round is asked for: the app as it is every day does not carry it. */
  world(lesson: string, asked: URLSearchParams): Promise<PracticeLesson>;
}

/** Public reads that may go to the real server from a practice round: the words of the reader's language, and nothing else. */
const PUBLIC_READS = [/^\/v1\/sbg\/words\/[a-z-]{2,10}$/];

/** The reader's own settings the round starts with: the language they read in. Read once, never written back. */
const CARRIED_OVER = ['glos-locale'];

let current: PracticeRun | null = null;

/** The round this page is, or null in the app as it is every day. */
export function practiceRun(): PracticeRun | null {
  return current;
}

/** The lesson an address asks for, or null. Letters, digits and hyphens: nothing else is a lesson. */
export function lessonAsked(search: string = globalThis.location?.search ?? ''): string | null {
  let v: string | null = null;
  try {
    v = new URLSearchParams(search).get('practice');
  } catch {
    return null;
  }
  return v && /^[a-z][a-z0-9-]{0,39}$/.test(v) ? v : null;
}

/** Storage that lasts as long as the page: what `localStorage` is to the app, with nothing behind it. */
export class MemoryStorage implements Storage {
  private kept = new Map<string, string>();
  get length(): number {
    return this.kept.size;
  }
  key(index: number): string | null {
    return [...this.kept.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.kept.get(String(key)) ?? null;
  }
  setItem(key: string, value: string): void {
    this.kept.set(String(key), String(value));
  }
  removeItem(key: string): void {
    this.kept.delete(String(key));
  }
  clear(): void {
    this.kept.clear();
  }
  [name: string]: unknown;
}

function json(status: number, body: unknown, type = 'application/json'): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': type } });
}

function refusal(status: number, code: string, detail: string): Response {
  return json(status, { type: 'about:blank', title: detail, status, code, detail, retryable: false }, 'application/problem+json');
}

async function bodyOf(input: RequestInfo | URL, init: RequestInit | undefined): Promise<unknown> {
  try {
    const raw = typeof init?.body === 'string' ? init.body : input instanceof Request ? await input.clone().text() : '';
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The stand-in for `fetch`. A call to the server (`/v1/…`) is answered by the world and written down; a file of the app itself
 * (a read of anything else) is fetched as ever; a write to anywhere else is refused.
 */
export function practiceFetch(run: PracticeRun, world: Promise<PracticeLesson | null>, real: typeof fetch, told: ReadonlySet<() => void>): typeof fetch {
  return async (input, init) => {
    const request = typeof Request === 'function' && input instanceof Request ? input : null;
    const url = new URL(request ? request.url : String(input), globalThis.location?.href ?? 'https://app.invalid/');
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    const at = url.pathname.indexOf('/v1/');
    if (at < 0) {
      if (method === 'GET' && run.safe) return real(input, init);
      return refusal(403, 'FORBIDDEN', '');
    }
    const path = url.pathname.slice(at);
    if (!run.safe) return refusal(503, 'INTERNAL', '');
    if (method === 'GET' && PUBLIC_READS.some((p) => p.test(path))) return real(input, init);
    const call: PracticeCall = { method, path, query: url.searchParams, body: await bodyOf(input, init) };
    const lesson = await world;
    // The lesson itself did not arrive (no signal as the round opened): nothing is answered, and nothing is sent.
    if (!lesson) return refusal(503, 'INTERNAL', '');
    const answer = lesson.answer(call);
    run.calls.push(call);
    queueMicrotask(() => told.forEach((fn) => fn()));
    if (answer?.refuse) return refusal(answer.refuse.status, answer.refuse.code, answer.refuse.detail);
    if (answer) return json(answer.status ?? 200, answer.data === undefined ? null : answer.data);
    // Not part of the lesson: a read is answered with nothing, as a quiet server; a write is refused in words.
    if (method === 'GET') return json(200, null);
    return refusal(409, 'INVALID_STATE', lesson.notPart());
  };
}

function standIn(name: 'localStorage' | 'sessionStorage', store: Storage): boolean {
  try {
    Object.defineProperty(globalThis, name, { value: store, configurable: true, writable: false });
    return (globalThis as unknown as Record<string, unknown>)[name] === store;
  } catch {
    return false;
  }
}

/**
 * Put the stand-ins in place, when the address asks for a round. Called once, by the first import of an app's entry file.
 * Returns the round, or null in the app as it is every day (where nothing at all is changed).
 */
export function startPractice(setUp: PracticeSetUp): PracticeRun | null {
  const lesson = lessonAsked();
  if (current) return current;
  if (!lesson || !setUp.lessons.includes(lesson)) return null;
  const asked = new URLSearchParams(globalThis.location?.search ?? '');
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson,
    asked,
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: false,
  };
  current = run;

  const local = new MemoryStorage();
  const session = new MemoryStorage();
  for (const key of CARRIED_OVER) {
    try {
      const v = globalThis.localStorage?.getItem(key);
      if (v != null) local.setItem(key, v);
    } catch {
      /* the phone keeps nothing: the round starts in the phone's own language */
    }
  }
  const real = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : ((() => Promise.reject(new Error('no fetch'))) as typeof fetch);
  // The server first: from here on no call leaves the phone, whatever happens to the storage below.
  const world: Promise<PracticeLesson | null> = setUp.world(lesson, asked).catch(() => null);
  globalThis.fetch = practiceFetch(run, world, real, told);
  const swapped = standIn('localStorage', local) && standIn('sessionStorage', session);
  if (!swapped) return run;
  setUp.seed(local, session, asked);
  run.safe = true;
  return run;
}

/** For the tests: forget the round, as a page that was closed. The stand-ins are the test's own to take away. */
export function forgetPractice(): void {
  current = null;
}
