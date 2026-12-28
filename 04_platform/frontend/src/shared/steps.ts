import { useEffect, useRef } from 'preact/hooks';
import { countedHere } from './counting';

/**
 * 2026-12-27 — HOW FAR PEOPLE GET IN OUR APPS (slice 4 of analytics.html; the owner: "where they usually drop out against which devices and
 * geographic locations"). A refusal is seen by the server; somebody who closes the app at the price is seen by nobody. So the app counts, by itself:
 * how often a step came on screen, how often they went on from it, how long that took in five broad bands, and what went wrong while they were on it.
 *
 * SUMS LEAVE THE PHONE, NEVER A STORY. What is sent every few minutes is "step price: 3 reached, 2 went on", with nothing that says in what order,
 * by whom or in which visit. Nothing is written on the phone: a page that closes takes what it had not sent along.
 *
 * WHEN A STEP IS LEFT nobody can tell from inside a page that is being closed. So a step is counted the moment it is REACHED and again when they GO
 * ON; the difference is who stopped there. A step seen twice in one go is one step.
 *
 * Off where they turned it off (counting.ts), in a practice round (main.tsx does not start it), and in a country that does not count: the server says
 * so once and the app goes quiet until it is opened again.
 *
 * SLICE 5 — with the same message, and by the same rules, goes how the app itself does: the errors in our own code, by kind and place (faults.ts), and
 * how long people waited, for the app to open and for the server to answer.
 *
 * 2026-12-28 — and so do the visits to our site (visits.ts): how many came how far, by where they came from and what they tapped first.
 */

/** The paths and their steps, in the order they come on screen: the server's own list (use-days.types.ts USE_PATHS), held to it by steps.test.ts. */
export const PATHS = {
  /* Getting in: the number, PIN or password asked; a code to a device not known yet; a first account's number, code, PIN and email address. */
  'sign-in': ['ask', 'device', 'new', 'code', 'pin', 'mail'],
  /* Send app. */
  'send-parcel': ['parcel', 'from', 'to', 'price', 'book'],
  'person-load': ['what', 'places', 'people', 'send'],
  /* Shop app. */
  'take-in': ['size', 'where', 'photo', 'terms', 'pay'],
  'booked-in': ['check', 'pay'],
  'counter-load': ['price', 'load', 'people', 'day', 'check'],
  'hand-out': ['look', 'check'],
  'to-driver': ['pass', 'choose'],
  /* Driver app. */
  'shift': ['vehicle', 'where', 'check', 'start'],
  'load-pickup': ['check', 'photo', 'seals', 'ready'],
  'load-deliver': ['check', 'receiver', 'photo', 'seals', 'ready'],
  /* Hub app. */
  'hub-bag': ['look', 'receipt'],
  'hub-load': ['pass', 'bag', 'finish'],
  /* Store app. */
  'store-order': ['source', 'parcel', 'to', 'from', 'price'],
  /* Business app. */
  'set-up-business': ['business', 'activities', 'you'],
  'business-load': ['carrier', 'route', 'goods', 'when', 'value', 'day', 'check'],
  /* Fleet app. */
  'add-driver': ['name', 'number', 'licence', 'ready'],
  'add-vehicle': ['owner', 'kind', 'ready'],
} as const satisfies Record<string, readonly string[]>;
export type PathId = keyof typeof PATHS;
export type StepOf<P extends PathId> = (typeof PATHS)[P][number];

/** The bands a time falls in, in seconds: the server's USE_TOOK. */
export const TOOK = [10, 30, 60, 180] as const;
/** The bands a wait falls in, in milliseconds: the server's USE_WAIT. */
export const WAIT = [1000, 2500, 4000, 10_000] as const;
/** What people wait for: the app they opened, and the server's answer. */
export type WaitFor = 'open' | 'answer';
/** How often the sums are sent while the app is open; and whenever it goes out of sight. */
export const SEND_EVERY_MS = 5 * 60 * 1000;
/** Somebody back on the same path within this long goes on where they were: it is not begun twice. */
const SAME_GO_MS = 30 * 60 * 1000;
/** The most of one step the door takes at once (UseStepDto). */
const MOST = 50;
/** The most different errors one message holds, and of one error, and of one band of waits (UseReportDto). */
const FAULTS = 20;
const WAITS = 500;

interface Go {
  begun: number;
  at: string | null;
  since: number;
  reached: Set<string>;
  passed: Set<string>;
  wrong: Set<string>;
  shut: number | null;
  /** The screen that counts it now: only that one puts it aside (a form inside another screen, each with this path). */
  owner: object | null;
}
interface Sum {
  n: number;
  ok: number;
  took: number[];
  codes: string[];
}
export interface StepSender {
  baseUrl: string;
  clientId: string;
  /** The language the app is read in, as on every request. */
  headers: () => Record<string, string>;
  fetch?: typeof fetch;
}

let sender: StepSender | null = null;
let quiet = false;
let lastToken: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let hiddenAt: number | null = null;
let hiddenFor = 0;
const goes = new Map<PathId, Go>();
let sums = new Map<string, Sum>();
/** Errors by kind and place, `TypeError driver:1:20345`: how often. */
let faults = new Map<string, number>();
let waits = new Map<WaitFor, number[]>();
/** Visits to the site that came this far, each written out as it is sent: how many. */
let visits = new Map<string, number>();
/** The path on screen: what goes wrong is counted there. */
let current: PathId | null = null;

const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);
/** Time with the app in sight: a phone in a pocket is not a slow step. */
const seenFor = (): number => (hiddenAt ?? clock()) - hiddenFor;
export const listening = (): boolean => Boolean(sender) && !quiet && countedHere();

/** Called once as an app starts (main.tsx), and never in a practice round. */
export function startSteps(s: StepSender): void {
  sender = s;
  if (typeof document === 'undefined') return;
  if (document.visibilityState === 'hidden') hiddenAt ??= clock();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt ??= clock();
      void sendSteps();
    } else if (hiddenAt !== null) {
      hiddenFor += clock() - hiddenAt;
      hiddenAt = null;
    }
  });
  // A page left for another: some browsers never say that it went out of sight.
  globalThis.addEventListener?.('pagehide', () => void sendSteps());
}

/** The sign-in the app last spoke to the server with (lib/sbg/client.ts): read there for a country and a town, as with every other request. */
export function stepsSignedInAs(token: string | null): void {
  lastToken = token;
}

function sumOf(name: string): Sum {
  const known = sums.get(name);
  if (known) return known;
  const made: Sum = { n: 0, ok: 0, took: [], codes: [] };
  sums.set(name, made);
  soon();
  return made;
}

/** There is something to send: with the next message, five minutes from the first of it. */
function soon(): void {
  timer ??= setTimeout(() => {
    timer = null;
    void sendSteps();
  }, SEND_EVERY_MS);
}

/** An error in our own code (faults.ts): its kind and its place, never its words. It is also what went wrong on the step on screen. */
export function faultSeen(name: string, at?: string): void {
  if (!listening()) return;
  wentWrong('APP_FAULT');
  const key = at ? `${name} ${at}` : name;
  if (!faults.has(key) && faults.size >= FAULTS) return;
  faults.set(key, Math.min(MOST, (faults.get(key) ?? 0) + 1));
  soon();
}

/**
 * Somebody waits from now on; what is given back is called when it came. A wait with the app out of sight, for any part of it, is nobody's: a phone
 * in a pocket stops its clocks. `since`: when it began, where that was before this was called (0: when the page was asked for).
 */
export function waitFor(what: WaitFor, since: number = clock()): (never?: boolean) => void {
  const away = hiddenFor;
  const hidden = hiddenAt !== null;
  return (never) => {
    if (hidden || hiddenAt !== null || hiddenFor !== away || !listening()) return;
    const band = never ? -1 : WAIT.findIndex((ms) => clock() - since < ms);
    const sum = waits.get(what) ?? [0, 0, 0, 0, 0];
    const i = band < 0 ? WAIT.length : band;
    sum[i] = Math.min(WAITS, sum[i] + 1);
    waits.set(what, sum);
    soon();
  };
}

/** A visit to the site came this far (visits.ts): one more of them. */
export function visitCame(v: { at: string; from?: string; landed?: string; first?: string; as?: string }): void {
  if (!listening()) return;
  const key = JSON.stringify(v);
  visits.set(key, (visits.get(key) ?? 0) + 1);
  soon();
}

function took(sum: Sum, ms: number): void {
  const at = TOOK.findIndex((s) => ms < s * 1000);
  const band = at < 0 ? TOOK.length : at;
  for (let i = 0; i <= TOOK.length; i += 1) sum.took[i] ??= 0;
  sum.took[band] += 1;
}

/** This step is on screen now. */
export function stepSeen<P extends PathId>(path: P, step: StepOf<P>, owner: object | null = null): void {
  if (!listening()) return;
  current = path;
  let go = goes.get(path);
  if (go && go.shut !== null && clock() - go.shut > SAME_GO_MS) go = undefined;
  if (!go) {
    go = { begun: seenFor(), at: null, since: 0, reached: new Set(), passed: new Set(), wrong: new Set(), shut: null, owner };
    goes.set(path, go);
    sumOf(path).n += 1;
  }
  go.shut = null;
  go.owner = owner;
  if (go.at === step) return;
  const order = PATHS[path] as readonly string[];
  // Going back is not going on: only a later step passes the one before it.
  if (go.at && order.indexOf(step) > order.indexOf(go.at)) pass(path, go, go.at);
  go.at = step;
  go.since = seenFor();
  if (!go.reached.has(step)) {
    go.reached.add(step);
    sumOf(`${path}/${step}`).n += 1;
  }
}

function pass(path: PathId, go: Go, step: string): void {
  if (go.passed.has(step)) return;
  go.passed.add(step);
  const sum = sumOf(`${path}/${step}`);
  sum.ok += 1;
  if (go.at === step) took(sum, seenFor() - go.since);
}

/** What they came for is done: every step they had reached is behind them. The next time is a new go. */
export function pathDone(path: PathId): void {
  const go = goes.get(path);
  if (!go || !listening()) return;
  for (const step of go.reached) pass(path, go, step);
  const sum = sumOf(path);
  sum.ok += 1;
  took(sum, seenFor() - go.begun);
  goes.delete(path);
  if (current === path) current = null;
}

/** The screen of this path is gone: finished, left, or put aside for a moment. */
export function pathShut(path: PathId, owner: object | null = null): void {
  const go = goes.get(path);
  if (go && go.owner !== owner) return;
  if (go) go.shut = clock();
  if (current === path) current = null;
}

/** Something went wrong — a refusal, no signal, a camera that will not open — by its code, never its words. Once per step per go. */
export function wentWrong(code: string | undefined): void {
  if (!code || !current || !listening() || !/^[A-Z][A-Z0-9_]{1,39}$/.test(code)) return;
  const go = goes.get(current);
  if (!go?.at || go.wrong.has(`${go.at}|${code}`)) return;
  go.wrong.add(`${go.at}|${code}`);
  const { codes } = sumOf(`${current}/${go.at}`);
  if (codes.length < 40) codes.push(code);
}

/** What was added up since the last time, on its way. It is put back where it could not leave the phone, and sent with the next. */
export async function sendSteps(): Promise<void> {
  if (!sender || !(sums.size || faults.size || waits.size || visits.size)) return;
  const [going, broke, waited, visited] = [sums, faults, waits, visits];
  if (listening() && globalThis.navigator?.onLine === false) return soon();
  [sums, faults, waits, visits] = [new Map(), new Map(), new Map(), new Map()];
  if (!listening()) return;
  if (timer) clearTimeout(timer);
  timer = null;
  const steps = [...going].slice(0, 80).map(([step, s]) => ({
    step,
    n: Math.min(MOST, s.n),
    ok: Math.min(MOST, s.ok),
    ...(s.took.length ? { took: s.took.map((n) => Math.min(MOST, n)) } : {}),
    ...(s.codes.length ? { codes: s.codes } : {}),
  }));
  try {
    const res = await (sender.fetch ?? fetch)(`${sender.baseUrl}/v1/sbg/use/report`, {
      method: 'POST',
      // The page may be closing: the browser finishes sending it.
      keepalive: true,
      headers: { ...sender.headers(), 'content-type': 'application/json', 'X-SBG-Client': sender.clientId, ...(lastToken ? { authorization: `Bearer ${lastToken}` } : {}) },
      body: JSON.stringify({
        ...(steps.length ? { steps } : {}),
        ...(broke.size ? { faults: [...broke].map(([key, n]) => ({ name: key.split(' ')[0], ...(key.includes(' ') ? { at: key.split(' ')[1] } : {}), n })) } : {}),
        ...(waited.size ? { waits: [...waited].map(([what, took]) => ({ what, took })) } : {}),
        ...(visited.size ? { visits: [...visited].slice(0, 40).map(([v, n]) => ({ ...(JSON.parse(v) as object), n: Math.min(20, n) })) } : {}),
      }),
    });
    if (!res.ok) return; // refused at the door: these sums are dropped, never sent again and again
    const said = (await res.json().catch(() => null)) as { counting?: boolean } | null;
    if (said?.counting === false) quiet = true;
  } catch {
    for (const [name, s] of going) {
      const into = sumOf(name);
      into.n += s.n;
      into.ok += s.ok;
      s.took.forEach((n, i) => (into.took[i] = (into.took[i] ?? 0) + n));
      into.codes.push(...s.codes.slice(0, 40 - into.codes.length));
    }
    for (const [key, n] of broke) if (faults.has(key) || faults.size < FAULTS) faults.set(key, Math.min(MOST, (faults.get(key) ?? 0) + n));
    for (const [what, took] of waited) waits.set(what, took.map((n, i) => Math.min(WAITS, n + (waits.get(what)?.[i] ?? 0))));
    for (const [v, n] of visited) visits.set(v, n + (visits.get(v) ?? 0));
    soon();
  }
}

/** The step on screen, counted as it changes; nothing (null) while there is none, and the path is put aside. */
export function useStep<P extends PathId>(path: P, step: StepOf<P> | null | undefined | false): void {
  const me = useRef(null);
  useEffect(() => {
    if (step) stepSeen(path, step, me);
    else pathShut(path, me);
  }, [path, step]);
  useEffect(() => () => pathShut(path, me), [path]);
}

/** Why a camera did not open, as a code: they said no, there is none, or it would not start. */
export function cameraWrong(e: unknown): string {
  const name = (e as { name?: string } | null)?.name;
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'CAMERA_DENIED' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'CAMERA_NONE' : 'CAMERA_FAILED';
}

/** For a test: as when the app was just opened. */
export function forgetSteps(): void {
  sender = null;
  quiet = false;
  lastToken = null;
  if (timer) clearTimeout(timer);
  timer = null;
  hiddenAt = null;
  hiddenFor = 0;
  goes.clear();
  [sums, faults, waits, visits] = [new Map(), new Map(), new Map(), new Map()];
  current = null;
}
