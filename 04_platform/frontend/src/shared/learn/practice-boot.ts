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
 * - WHERE THE PHONE IS (2026-12-15). Never read, and never made up: a screen that asks is told no position is available
 *   (`noPosition`). Example vehicles and places in a lesson's world are the world's, not the phone's.
 * - A LINK OUT OF THE ROUND (2026-12-16). A link to another page or app — a link tapped, a window opened, a notice's link this app
 *   has no place for — would open the real thing, outside the round: it is not followed, and the coach says it is not part of this
 *   practice (`stayInRound`, `tellOutside`). A link to one of the app's own screens opens it in the round, as on any day.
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
  /**
   * 2026-12-30 — the round refused it, in words: it was asked, and nothing was done. A step about doing something leaves these out (a shift
   * the driver tried to end before the load was delivered passed the last step); a step whose lesson is the refusal counts them.
   */
  refused?: boolean;
}

export interface PracticeAnswer {
  status?: number;
  data?: unknown;
  /** A refusal, as the server writes one: the app shows `detail` as it shows the server's own, and reads `params` as its own. */
  refuse?: { status: number; code: string; detail: string; params?: Record<string, unknown> };
  /**
   * 2026-12-15 — a file in place of JSON: an example picture (a driver's licence card, drawn, that says it is an example), read
   * by the app as it reads the server's bytes. Only a picture, or a table as text (2026-12-30): nothing that runs.
   */
  raw?: { type: 'image/svg+xml' | 'text/csv'; body: string };
  /** 2026-12-30 — the reader's own photo, given back as this page holds it: whole, so that what is drawn from it is what they will get. */
  photo?: Blob;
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

function refusal(status: number, code: string, detail: string, params?: Record<string, unknown>): Response {
  return json(status, { type: 'about:blank', title: detail, status, code, detail, retryable: false, ...(params ? { params } : {}) }, 'application/problem+json');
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
    if (answer ? answer.refuse : method !== 'GET') call.refused = true;
    run.calls.push(call);
    queueMicrotask(() => told.forEach((fn) => fn()));
    if (answer?.refuse) return refusal(answer.refuse.status, answer.refuse.code, answer.refuse.detail, answer.refuse.params);
    if (answer?.photo) return new Response(answer.photo, { headers: { 'content-type': answer.photo.type } });
    if (answer?.raw) return new Response(answer.raw.body, { status: answer.status ?? 200, headers: { 'content-type': answer.raw.type } });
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

/** What a screen that asks for the phone's position is told in a round: none is available (the GeolocationPositionError's). */
export const NO_POSITION = { code: 2, message: 'Not available in a practice round', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as const;

/**
 * 2026-12-15 — THE PHONE'S POSITION IS NOT READ IN A ROUND, AND NONE IS MADE UP (the owner's rule: never a pretend position, not
 * even for practice). A screen that asks where the phone is is told, as a phone with no fix tells it, that no position is
 * available: it says so in its own words, and goes on without one. The real position is never read, and no other is given.
 * Where the browser will not let this be stood in for, the screen asks the phone as on any day: its own position, never a
 * made-up one.
 */
export function noPosition(): boolean {
  const nav = (globalThis as { navigator?: object }).navigator;
  if (!nav) return true;
  const none: Geolocation = {
    getCurrentPosition: (_ok, failed) => void setTimeout(() => failed?.(NO_POSITION as unknown as GeolocationPositionError), 0),
    watchPosition: (_ok, failed) => {
      setTimeout(() => failed?.(NO_POSITION as unknown as GeolocationPositionError), 0);
      return 0;
    },
    clearWatch: () => undefined,
  };
  try {
    Object.defineProperty(nav, 'geolocation', { value: none, configurable: true });
    return (nav as { geolocation?: Geolocation }).geolocation === none;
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
  noPosition();
  stayInRound();
  setUp.seed(local, session, asked);
  run.safe = true;
  return run;
}

/* ------------------------------------------------------------------------------- links out of the round -- */

const outsideHeard = new Set<(href: string) => void>();
let inside: ((href: string) => boolean) | null = null;

/** The coach hears of each link the round did not follow. Returns how to stop hearing. */
export function onOutside(fn: (href: string) => void): () => void {
  outsideHeard.add(fn);
  return () => void outsideHeard.delete(fn);
}

/** A link the round did not follow: the coach says it is not part of this practice. */
export function tellOutside(href: string): void {
  outsideHeard.forEach((fn) => fn(href));
}

/** How a link to one of the app's own screens is opened inside the page (shared/launch.ts registers its followLink). */
export function registerInside(fn: (href: string) => boolean): void {
  inside = fn;
}

/**
 * Whether following this address would leave the round: another scheme (a call, an email, another app), another site, or another
 * page of this one (another app of SeeBuyGet, a help page). The app's own page — the same path, whatever its query — does not; nor a
 * file the page made itself (`blob:`, `data:`).
 */
export function leavesRound(href: string, here: string = globalThis.location?.href ?? 'https://app.invalid/'): boolean {
  let u: URL;
  let at: URL;
  try {
    at = new URL(here);
    u = new URL(href, at);
  } catch {
    return true;
  }
  if (u.protocol === 'blob:' || u.protocol === 'data:') return false;
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
  return u.origin !== at.origin || u.pathname !== at.pathname;
}

/**
 * IN A ROUND, NOTHING OPENS THE REAL THING. A link tapped that leaves the round, or a window opened on an address, is not followed
 * and the coach says so; a link to the app's own page with something to open (`/?go=…`, `/?settings=…`) is opened inside the page,
 * as a notice's link is, rather than loading the page again without the round. A window opened empty (a label to print, written by
 * the app itself) opens as ever. And so does a page that is an example itself (`data-example`: the buyer's page of the Store app's round),
 * in a tab of its own: it asks no server for anything.
 */
export function stayInRound(): void {
  const doc = globalThis.document;
  doc?.addEventListener(
    'click',
    (e) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute('href') ?? '';
      if (!href || href.startsWith('#') || (a.target === '_blank' && a.hasAttribute('data-example'))) return;
      if (leavesRound(href)) {
        e.preventDefault();
        tellOutside(href);
        return;
      }
      const u = new URL(href, globalThis.location?.href ?? 'https://app.invalid/');
      if (!u.search) return;
      e.preventDefault();
      if (!inside?.(href)) tellOutside(href);
    },
    true,
  );
  const real = typeof globalThis.open === 'function' ? globalThis.open.bind(globalThis) : null;
  globalThis.open = ((url?: string | URL, ...rest: unknown[]) => {
    const href = url === undefined ? '' : String(url);
    if (!href || href === 'about:blank' || href.startsWith('blob:')) return real ? (real as (...a: unknown[]) => Window | null)(url, ...rest) : null;
    tellOutside(href);
    return null;
  }) as typeof globalThis.open;
}

/** For the tests: forget the round, as a page that was closed. The stand-ins are the test's own to take away. */
export function forgetPractice(): void {
  current = null;
  outsideHeard.clear();
}
