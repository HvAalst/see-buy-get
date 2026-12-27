/**
 * THE OUTBOX — the handover that happens whether or not there is a signal.
 *
 * Everything in this network reduces to one event: did this parcel move from A's hands to B's, and can
 * both prove it. Until now that event needed connectivity. The apps showed "No signal — showing what we
 * last knew" and a scan simply failed, which is a reasonable answer for a page that is only reading and
 * an unreasonable one for the act the whole custody chain is built on. A shopkeeper in a dead spot and a
 * driver on the road between two towns are not edge cases here; they are the normal operating condition.
 *
 * So a queued write is COMPLETE from the person's point of view — they scanned it, it is recorded, they
 * can hand the box over — and settles with the server later. Three things make that honest rather than
 * merely optimistic:
 *
 *  - **The attempt is NAMED BEFORE IT IS FIRST SENT.** The failure we most fear is not "it did not go
 *    through", it is "it went through and the answer never came back". A key minted at enqueue time would
 *    not cover that case, because by then the server may already have done the work. So every queueable
 *    write carries an `Idempotency-Key` from its very first attempt, and every retry reuses it.
 *  - **Only the custody events queue.** Signing in, topping up and paying need an answer from the server
 *    to be worth anything; queueing them would be a promise this file cannot keep. The allowlist below is
 *    a policy, and it is short on purpose.
 *  - **It is FIFO and it stops at the first stuck item.** Shelving a parcel the server has not been told
 *    arrived would fail in a way nobody could read. Order is part of the meaning.
 */

import { forgetHeld, heldPhoto, heldRefsIn, withRefs } from './heldPhotos';
import type { MessageKey } from './i18n';

/** Where the queue lives. Versioned: a shape change must not try to replay yesterday's records. */
const STORE_KEY = 'sbg.outbox.v1';

/** How many times a single item is retried before it stops asking and waits for a person. */
export const MAX_ATTEMPTS = 8;

export type OutboxState = 'pending' | 'sending' | 'blocked';

/** A refusal as the server answered it (an RFC 9457 problem document), or as this phone found it itself (status 0). */
export interface OutboxRefusal {
  status: number;
  code?: string;
  /** The server's own words, where it wrote any: in the language the app asked in, where it was made as a phrase. */
  detail?: string;
  /** What was refused, where it was not the step: a photo it held, sent before it — said as a photo, never as a paper. */
  of?: 'photo';
  /**
   * The size and the most, where the server said them for a file too large: said with the numbers. 2026-12-17 (round 6) — and, for a
   * field the step left out that the person can give (a shift ended with bags aboard and no reason), which field, how many and which
   * things the server found: the app opens its own form on it with the server's count (`sendAgainWith`).
   */
  params?: { bytes?: number; maxBytes?: number; field?: string; count?: number; bags?: string[] };
}

export interface OutboxItem {
  id: string;
  /** The `Idempotency-Key` this attempt was named with, minted BEFORE the first send and never changed. */
  key: string;
  method: string;
  /** Origin-relative, so a queue survives the API base moving. */
  path: string;
  body?: unknown;
  /** What a person should see in a list of unsent work — never an id, never a URL. */
  label: string;
  at: string;
  attempts: number;
  state: OutboxState;
  /**
   * Why it is stuck, once it has stopped trying: the refusal as the server answered it — its status, its code and its own
   * words — or what this phone found itself (`PHOTO_GONE`, `PHOTO_NOT_TAKEN`, status 0). Said in the reader's language
   * where it is shown (`whyStuck`, shared/outboxWhy.ts): the server's sentence where it wrote one for the person, else the
   * app's line for its code. 2026-12-08 — it was kept as a sentence, which was the server's English title or "Error 409"
   * where the server wrote none, and English for what this phone found itself.
   */
  refusal?: OutboxRefusal;
  /** Why it is stuck, as an older version of the app kept it: a sentence, said as it was kept. */
  error?: string;
  /** Who did it, on a phone several people sign in on — sent only under their own sign-in (`setOutboxActor`). */
  by?: OutboxActor;
}

/**
 * WHO IS SIGNED IN ON THIS PHONE, for a phone several people use: a shop's counter, where the owner and the people they
 * added each sign in as themselves (the user, 2026-10-18: "who is at the counter"). Every write queued here is stamped
 * with who made it, and goes only under that same sign-in — never under whoever happens to be signed in when the signal
 * comes back, which would put one person's act under another's name (or, before, under another SHOP's).
 *
 * The queue stays in order: it stops at the first act that is somebody else's, as it stops at a stuck one, because a
 * parcel shelved by the owner after Wanjiru took it in cannot reach the server before her take-in does. Whoever is signed
 * in is told whose acts are waiting, and may send them under their own name — recorded as theirs, by their choice.
 *
 * An app that never says who is signed in (one person to a phone) stamps nothing and sends everything, as before.
 */
export interface OutboxActor {
  key: string;
  name: string;
}

let actor: OutboxActor | null = null;

export function setOutboxActor(next: OutboxActor | null): void {
  if (actor?.key === next?.key && actor?.name === next?.name) return;
  actor = next;
  announce();
}

export function outboxActor(): OutboxActor | null {
  return actor;
}

/** Whether this queued write may go under the sign-in there is now: one stamped by nobody, or by whoever is signed in. */
export function goesNow(item: Pick<OutboxItem, 'by'>): boolean {
  return !item.by || item.by.key === actor?.key;
}

/**
 * The acts made here by somebody else, still waiting, in order and by who made them — what the outbox note shows.
 */
export function waitingForOthers(): Array<{ by: OutboxActor; items: OutboxItem[] }> {
  const out: Array<{ by: OutboxActor; items: OutboxItem[] }> = [];
  for (const item of read()) {
    if (item.state === 'blocked' || goesNow(item) || !item.by) continue;
    const group = out.find((g) => g.by.key === item.by!.key);
    if (group) group.items.push(item);
    else out.push({ by: item.by, items: [item] });
  }
  return out;
}

/** Send somebody else's waiting acts under the sign-in there is now: they are recorded as that person's, by their choice. */
export function sendAsMine(fromKey: string): void {
  if (!actor) return;
  const mine = actor;
  write(read().map((i) => (i.by?.key === fromKey && i.state !== 'blocked' ? { ...i, by: mine } : i)));
  announce();
  // Now, not on the next tick: the person who chose this is looking at the note.
  if (loop) void drain(loop);
}

/**
 * 2026-12-27 — a parcel paid by phone or QR code to our own company (a payment's number begins with `cp_`) is taken in with a signal
 * only: a payment nobody took a parcel in for goes back by itself after some hours, and one kept on a phone overnight would be refused.
 */
function paidHere(body: unknown): boolean {
  const id = body && typeof body === 'object' ? (body as { paymentId?: unknown }).paymentId : undefined;
  return typeof id === 'string' && id.startsWith('cp_');
}

/**
 * The writes that may be completed without a server.
 *
 * Every one of them is a CUSTODY event — a statement about where a physical thing is, which the person
 * making it can see with their own eyes and does not need us to confirm. Nothing that moves money on its
 * own, nothing that grants access, and nothing whose answer the person is waiting to read.
 */
const QUEUEABLE: Array<{ method: string; test: RegExp; label: string; word: MessageKey; unless?: (body: unknown) => boolean }> = [
  // 2026-11-18 — …except a parcel abroad (parcels across a border, step 2b): its price, its route and its papers come from
  // SeeBuyGet while the sender stands there, so with no signal it is not taken in at all.
  { method: 'POST', test: /^\/v1\/sbg\/parcels\/accept$/, label: 'Parcel taken in at the counter', word: 'common.outbox.step.parcelTakenInCounter', unless: (body) => Boolean(body && typeof body === 'object' && 'abroad' in body) || paidHere(body) },
  // 2026-12-04 — PARCELS HANDED TO A DRIVER ARE NOT HERE (the owner: "a counter should wait for signal for handing a bag to a
  // driver", and on parcels: "I agree with your recommendation"): only the server can say the pass shown is this shift's
  // and the driver's, so a counter hands over only with signal, as release waits (below).
  { method: 'POST', test: /^\/v1\/sbg\/parcels\/[^/]+\/intake$/, label: 'Parcel taken in', word: 'common.outbox.step.parcelTakenIn', unless: paidHere },
  { method: 'POST', test: /^\/v1\/sbg\/parcels\/[^/]+\/arrive$/, label: 'Parcel arrived', word: 'common.outbox.step.parcelArrived' },
  { method: 'POST', test: /^\/v1\/sbg\/parcels\/[^/]+\/shelve$/, label: 'Parcel shelved', word: 'common.outbox.step.parcelShelved' },
  { method: 'POST', test: /^\/v1\/sbg\/totes\/[^/]+\/(fill|assign|release)$/, label: 'Bag moved', word: 'common.outbox.step.bagMoved' },
  // 2026-12-04 — A BAG ONTO A DRIVER: a counter loads it by the driver's pass only with signal (above); a driver's own load is
  // kept only when its QR code was scanned where the phone surely stood by the bag, as only that counts when it reaches the
  // server after the code on the holder's screen has changed (the owner: "I love the idea of point 1 and 2"). A number typed
  // with its check code, or a scan from a phone that cannot say where it is, waits for signal: only the server can say.
  { method: 'POST', test: /^\/v1\/sbg\/totes\/[^/]+\/load$/, label: 'Bag moved', word: 'common.outbox.step.bagMoved', unless: (body) => !ownLoadKeepable(body) },
  { method: 'POST', test: /^\/v1\/sbg\/agents\/[^/]+\/totes\/[^/]+\/(fill|seal)$/, label: 'Bag filled at the shop', word: 'common.outbox.step.bagFilledAtShop' },
  { method: 'POST', test: /^\/v1\/sbg\/dispatch\/freight\/[^/]+\/(pickup|deliver)$/, label: 'Freight moved', word: 'common.outbox.step.freightMoved' },
  // A cold-chain reading is taken on the road, which is exactly where the signal is worst — and a gap in
  // the record breaks the chain as surely as a breach does. It reports a measurement rather than asking
  // for a decision, so it is safe to complete without an answer.
  { method: 'POST', test: /^\/v1\/sbg\/dispatch\/freight\/[^/]+\/temperature$/, label: 'Temperature logged', word: 'common.outbox.step.temperatureLogged' },
  // A border post is where a phone loses its signal (round 14: "The driver, by a tap"). At the border, cleared it, at a
  // hub: each says where the load is, dated by the phone (`observedAt`), and asks nothing of anybody. The same step sent
  // twice is answered as it was, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/dispatch\/freight\/[^/]+\/passages$/, label: 'Border or hub said', word: 'common.outbox.step.passageSaid' },
  // Held by the police or customs, and let go: said at a checkpoint, where the signal may be gone, dated when said. The
  // same said again is the one already made, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/dispatch\/freight\/[^/]+\/(held|let-go)$/, label: 'Held or let go said', word: 'common.outbox.step.heldOrLetGo' },
  // 2026-12-23 — a load that should have arrived: when it comes, said on the road and dated when said. The same said again is the one
  // already made, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/dispatch\/freight\/[^/]+\/still-coming$/, label: 'When it comes, said', word: 'common.outbox.step.stillComing' },
  // Round 15 — a seal found broken on the road: what the driver sees, dated when seen; a second report of the same seal is
  // refused by the server, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/dispatch\/freight\/[^/]+\/seals\/[^/]+\/broken$/, label: 'Broken seal reported', word: 'common.outbox.step.brokenSeal' },
  // Round 35 — tampering found (the tamper protocol): a seal not as written, the seals not as the note says, a cut wrap —
  // what is in front of the person, dated when seen, with its photograph held on the phone. The same thing reported again
  // while it is held is the report already made, so a replay costs nothing; the hold is the server's, and stops the next
  // hand-over as soon as the server hears.
  { method: 'POST', test: /^\/v1\/sbg\/dispatch\/freight\/[^/]+\/tamper$/, label: 'Tampering reported', word: 'common.outbox.step.tampering' },
  { method: 'POST', test: /^\/v1\/sbg\/parcels\/[^/]+\/tamper$/, label: 'Tampering reported', word: 'common.outbox.step.tampering' },
  { method: 'POST', test: /^\/v1\/sbg\/mdps\/[^/]+\/parcels\/[^/]+\/tamper$/, label: 'Tampering reported', word: 'common.outbox.step.tampering' },
  // Round 36 — a bag closed for the road where it stands (its seal's photograph held on the phone), and a bag reported:
  // what the person did and sees, dated by the phone. A second closing of the same bag is refused, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/totes\/[^/]+\/close$/, label: 'Bag closed', word: 'common.outbox.step.bagClosed' },
  // 2026-12-08 — A PARCEL SORTED AT A HUB WITH NO SIGNAL, from its kept sort table (hub plan part 2; the owner, D2: "Yes, thin
  // + standard"): what the person did with the parcel in their hands — into the bag the table said, or set aside. Only a sort
  // that says so (`kept`) waits: an ordinary sort asks the server which bag, and with no signal the Hub app answers it from the
  // table and sends this one. The server never refuses a kept sort for its parcel (it asks a move, or to set it aside), so one
  // never stops the steps behind it; the same sort sent again is the one already made, by its key.
  { method: 'POST', test: /^\/v1\/sbg\/mdps\/[^/]+\/sort$/, label: 'Parcel sorted', word: 'common.outbox.step.parcelSorted', unless: (body) => !(body && typeof body === 'object' && 'kept' in body) },
  // …and a bag received at a hub with no signal: its photograph held on the phone, the number read off its seal, dated when it
  // was received; a wrong number holds it as soon as the server hears. A bag from another country waits for signal: it is
  // handed over by name, on the driver's pass, which only the server can check.
  { method: 'POST', test: /^\/v1\/sbg\/mdps\/[^/]+\/drop-bag$/, label: 'Bag received', word: 'common.outbox.step.bagReceived', unless: (body) => Boolean(body && typeof body === 'object' && ('driverBadgeId' in body || 'exceptions' in body)) },
  // 2026-12-08 — a move the server asked of a hub's floor, made with no signal (hub plan part 2): said done when it is back.
  { method: 'POST', test: /^\/v1\/sbg\/mdps\/[^/]+\/moves\/[^/]+\/done$/, label: 'Move made', word: 'common.outbox.step.moveDone' },
  { method: 'POST', test: /^\/v1\/sbg\/totes\/[^/]+\/tamper$/, label: 'Tampering reported', word: 'common.outbox.step.tampering' },
  // Round 37 — a driver reading the bag they carry: the number off its seal, its photograph held on the phone, dated when
  // read. The same driver's reading again is the one already made, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/totes\/[^/]+\/take$/, label: 'Bag’s seal read', word: 'common.outbox.step.bagSealRead' },
  // The vehicle is parked and the driver can see it. Ending twice is a no-op, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/fleet\/drivers\/[^/]+\/end-session$/, label: 'Shift ended', word: 'common.outbox.step.shiftEnded' },
  // WHAT THE DRIVER SEES ON THE ROAD (the user, 2026-10-18: "queue reports, rest online"). A breakdown and a road hazard
  // are said where the signal is worst, and both report what is in front of the driver rather than ask for a decision.
  // Each carries the moment it was made (`observedAt`), so it is dated then, not when the signal came back. A second
  // breakdown is refused by the server and a driver's word on a hazard is one word, so a replay costs nothing.
  { method: 'POST', test: /^\/v1\/sbg\/fleet\/drivers\/[^/]+\/breakdown$/, label: 'Breakdown reported', word: 'common.outbox.step.breakdown' },
  { method: 'POST', test: /^\/v1\/sbg\/route-constraints$/, label: 'Road hazard reported', word: 'common.outbox.step.hazardReported' },
  { method: 'POST', test: /^\/v1\/sbg\/route-constraints\/[^/]+\/(confirm|refute)$/, label: 'Road hazard answered', word: 'common.outbox.step.hazardAnswered' },
  // A CHAT MESSAGE (2026-11-01): written where the signal is worst, and it asks nothing of the server but to be passed on.
  // It carries when it was written (`writtenAt`), so the other side reads "written 10:02 with no signal" rather than a late
  // "On my way" dated as new; the same message sent again is the one already sent, by its key. A price, an agreement and a
  // voice message stay online: the first two are decisions, and a recording is too big to keep here.
  { method: 'POST', test: /^\/v1\/sbg\/conversations\/[^/]+\/messages$/, label: 'Message written', word: 'common.outbox.step.messageWritten' },
  // A PHOTO FILED from a chat to its load or parcel (2026-11-02): damage is photographed where it happened, which is where
  // the signal is worst. It says what is in front of the person and asks for no decision; its photo waits on the phone
  // with it (heldPhotos.ts, kind `filed`) and goes first. The same filing sent again is the one already sent, by its key.
  { method: 'POST', test: /^\/v1\/sbg\/conversations\/[^/]+\/photos$/, label: 'Photo filed', word: 'common.outbox.step.photoFiled' },
];

/**
 * RELEASE IS DELIBERATELY NOT HERE, and it is the most important line in this file.
 *
 * Handing a parcel to the person collecting it is a custody event, but it is also an AUTHORISATION: the
 * release code lives with the sender and the receiver, the shop that hands the goods over never learns it,
 * and only the server can say whether the code offered is the right one. Queue that and a shop in a dead
 * spot gives somebody's parcel away on a code nobody checked, and finds out hours later that it was wrong
 * — by which time the goods are gone and the queue reports a failure nobody can act on.
 *
 * The rest of this list is safe precisely because none of it is a decision. Taking a parcel in, shelving
 * it, putting it on a bus: the person doing it can see that it happened and needs nothing confirmed.
 * Release is the one where the app is checking something on the network's behalf, so it waits for signal.
 */

/** 2026-12-04 — a position the server takes as surely at the bag: within 100 m, fixed within two minutes (handover-position.ts). */
const SURE_M = 100;
const SURE_AGE_MS = 2 * 60_000;

/**
 * Whether a bag's load may wait on this phone for signal: the driver's own, known by what only the driver's phone sends — the
 * seal read off the bag and photographed (`take`), its QR code scanned (a number typed with its check code carries none, and
 * waits for signal), and where the phone surely stood by the bag. A counter's load onto a driver's pass carries none of these (the Hub's is the pass and its time), so it
 * always waits for signal. The driver's own badge is in it too, as the Driver app sends it: the server refuses a load onto
 * another's, so a load kept on a shared phone never lands on whoever signs in next.
 */
export function ownLoadKeepable(body: unknown, now: number = Date.now()): boolean {
  if (!body || typeof body !== 'object') return false;
  const b = body as { take?: unknown; bagQr?: unknown; position?: { lat?: unknown; accuracyM?: unknown; fixAt?: unknown } };
  if (!b.take || typeof b.take !== 'object' || typeof b.bagQr !== 'string' || !b.bagQr) return false;
  const p = b.position;
  if (!p || typeof p.lat !== 'number' || typeof p.accuracyM !== 'number' || p.accuracyM > SURE_M || typeof p.fixAt !== 'string') return false;
  const fixAt = Date.parse(p.fixAt);
  return Number.isFinite(fixAt) && now - fixAt <= SURE_AGE_MS;
}

 /** Every pattern, for the contract-drift test. Exported so a wrong regex is a failing test rather than
  *  a feature that silently never queues anything — which is how the first version of this list shipped
  *  in my hands: half its paths did not exist. */
export const queueablePatterns = (): RegExp[] => QUEUEABLE.map((q) => q.test);

/**
 * 2026-12-09 — PATHS THAT WAIT FOR SIGNAL FOR NOW, though their kind may be kept (the owner's answer H2): a screen says so while it
 * is open — a sort centre's desk taking bags in — and says it no longer when it closes. A write to one of them with no signal is
 * answered "no signal", never kept on the phone; one kept before stays kept. Exact paths, as the server is asked them.
 */
const waitingForSignal = new Set<string>();
export function waitForSignalOn(path: string, on: boolean): void {
  if (on) waitingForSignal.add(path);
  else waitingForSignal.delete(path);
}

/** The label for a queueable request, or null when this one must not be queued. */
export function queueableLabel(method: string, path: string): string | null {
  const m = method.toUpperCase();
  return QUEUEABLE.find((q) => q.method === m && q.test.test(path))?.label ?? null;
}

/**
 * THE WORDS A KEPT STEP IS NAMED BY, in the reader's language (2026-12-08; the owner: "Still many weaknesses, fix them as
 * well"). Its `label` is kept in English with it, as older versions of the app kept it; the step is found again by what it
 * asks of the server, which every kept step carries, so one kept before this version is named in the reader's language too.
 * Said where it is shown (`stepSaid`, shared/outboxWhy.ts).
 */
export function queueableWord(method: string, path: string): MessageKey | null {
  const m = method.toUpperCase();
  return QUEUEABLE.find((q) => q.method === m && q.test.test(path))?.word ?? null;
}

/* ------------------------------------------------------------------ store -- */

function read(): OutboxItem[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const list = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    // A corrupt or unavailable store must not take the app down with it. An unsendable queue is bad; an
    // app that will not open because of one is worse.
    return [];
  }
}

function write(items: OutboxItem[]): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(items));
  } catch {
    /* private mode, or full. The in-flight drain still works; only durability is lost. */
  }
}

const listeners = new Set<() => void>();
function announce(): void {
  for (const l of listeners) l();
}

const sentListeners = new Set<(item: OutboxItem, answer: unknown) => void>();
/**
 * Be told when a queued write reaches the server, with the server's answer. A take-in made without a signal has things
 * only the server makes — its label, its release code — and this is when they exist.
 */
export function onOutboxSent(fn: (item: OutboxItem, answer: unknown) => void): () => void {
  sentListeners.add(fn);
  return () => sentListeners.delete(fn);
}

/** Re-render when the queue changes. Returns its own unsubscribe. */
export function onOutboxChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function outboxItems(): OutboxItem[] {
  return read();
}

/** How many pieces of work are waiting — the number a person sees in the bar. */
export function outboxCount(): number {
  return read().length;
}

/** Whether anything has stopped trying and needs a person to look at it. */
export function outboxBlocked(): OutboxItem[] {
  return read().filter((i) => i.state === 'blocked');
}

export function enqueue(item: Omit<OutboxItem, 'attempts' | 'state'>): void {
  const items = read();
  // A key is spent once. If this exact attempt is already queued (a double tap, a re-render), leave the
  // original in place rather than adding a twin that will replay the same name and be refused.
  if (items.some((i) => i.key === item.key)) return;
  items.push({ ...item, ...(actor && !item.by ? { by: actor } : {}), attempts: 0, state: 'pending' });
  write(items);
  announce();
}

/** Forget one — used by the operator-facing "give up on this" affordance, and by a successful send. */
export function discard(id: string): void {
  write(read().filter((i) => i.id !== id));
  announce();
}

/** Put a blocked item back in the queue for another go, after whatever blocked it has been dealt with. */
export function retry(id: string): void {
  write(read().map((i) => (i.id === id ? { ...i, state: 'pending', attempts: 0, refusal: undefined, error: undefined } : i)));
  announce();
}

/**
 * 2026-12-17 (round 6) — A REFUSED STEP SENT AGAIN WITH WHAT IT LACKED (the practice: a deferred write that fails is surfaced to its
 * author with the way to fix it). The person gives what the server asked — a shift ended with no signal and bags aboard: why they
 * stay — and the same step goes again: its body with what was given (a field given as undefined is taken out), its first name (its
 * Idempotency-Key: a refused attempt does not spend it) and the moment it was made, so it is done as it was then. Sent now where the
 * queue is running. False where there is no such step blocked any more.
 */
export function sendAgainWith(id: string, more: Record<string, unknown>): boolean {
  const items = read();
  const item = items.find((i) => i.id === id && i.state === 'blocked');
  if (!item) return false;
  const base = item.body && typeof item.body === 'object' ? (item.body as Record<string, unknown>) : {};
  const body: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(more)) {
    if (v === undefined) delete body[k];
    else body[k] = v;
  }
  write(items.map((i) => (i.id === id ? { ...i, body, state: 'pending', attempts: 0, refusal: undefined, error: undefined } : i)));
  announce();
  return true;
}

/* ------------------------------------------------------------------ drain -- */

export interface DrainDeps {
  baseUrl: string;
  token: () => Promise<string>;
  fetch?: typeof fetch;
  /**
   * 2026-12-08 — the headers every call carries for the reader (lib/sbg/client.ts `readerHeaders`): their language, so the
   * server writes a refusal of a kept step in it, as it does for every other call — the queue sent none, and was answered
   * in English. Read at each send: the language may have been changed since the step was kept.
   */
  headers?: () => Record<string, string>;
}

/**
 * Send what is waiting, oldest first, stopping at the first item that cannot go.
 *
 * The stop is the important part. These are custody events in sequence — taken in, handed over, shelved —
 * and pushing later ones past a stuck earlier one would ask the server to shelve a parcel it has never
 * been told arrived. It would fail in a way nobody could read, and the queue would look like it was
 * working. Head-of-line blocking is the correct behaviour here, not a limitation.
 *
 * ONE RUN AT A TIME, for the page. A second call while one is running joins it rather than reading the same items and
 * sending them again: the server's idempotency key would make the second send harmless, but every listener would be told
 * twice that it arrived (a late take-in's label shown twice). The driver app drains by itself before starting a shift,
 * which can meet the loop's own timed run.
 */
export function drain(deps: DrainDeps): Promise<{ sent: number; blocked: number }> {
  if (draining) return draining;
  draining = drainOnce(deps).finally(() => {
    draining = null;
  });
  return draining;
}

let draining: Promise<{ sent: number; blocked: number }> | null = null;

/**
 * 2026-12-08 — SEND WHAT IS WAITING NOW, before a step that needs it on the server (hub plan part 2: a bag is loaded only once
 * the sorts kept into it have reached the server). Through the loop already running; nothing where none runs.
 */
export function drainNow(): Promise<{ sent: number; blocked: number }> {
  if (!loop) return Promise.resolve({ sent: 0, blocked: read().filter((i) => i.state === 'blocked').length });
  return drain(loop);
}

async function drainOnce(deps: DrainDeps): Promise<{ sent: number; blocked: number }> {
  const send = deps.fetch ?? fetch;
  // The reader's headers, never in the way of a send: a language that cannot be read is a send in the server's.
  const reader = (): Record<string, string> => {
    try {
      return deps.headers?.() ?? {};
    } catch {
      return {};
    }
  };
  let sent = 0;

  for (;;) {
    const items = read();
    const next = items.find((i) => i.state !== 'blocked');
    if (!next) break;
    // Somebody else's act, made on this phone: it waits for their sign-in, and everything after it waits with it.
    if (!goesNow(next)) break;

    let token = '';
    try {
      token = await deps.token();
    } catch {
      break; // no credential yet — this is not the item's fault, so nothing is marked blocked
    }

    // A photo held on this phone for this write (heldPhotos.ts) goes first, and the real one takes its place.
    const photos = await sendHeldPhotos(next, deps.baseUrl, token, send, reader);
    if (photos === 'offline') break;
    if (photos === 'blocked') continue;
    const body = read().find((i) => i.id === next.id)?.body ?? next.body;

    let response: Response;
    try {
      response = await send(`${deps.baseUrl}${next.path}`, {
        method: next.method,
        headers: {
          ...reader(),
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
          // The same name it was first sent with. This is what makes a replay free rather than a
          // second parcel, a second charge, or a second handover.
          'idempotency-key': next.key,
          // 2026-11-06 — and that it was done without a signal, when: what has already happened is recorded, never refused
          // for going another way than its plan (the server's offPlanSaid).
          'sbg-queued-at': next.at,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      // Still no network. Leave everything exactly as it is and try again on the next trigger — a
      // failed connection is not an attempt the item should be punished for.
      break;
    }

    if (response.ok) {
      discard(next.id);
      sent += 1;
      const answer = await response.clone().json().catch(() => undefined);
      for (const l of sentListeners) {
        try {
          l(next, answer);
        } catch {
          /* a listener's trouble is not the queue's */
        }
      }
      continue;
    }

    // 2026-12-04 — "too many for now" is a wait, not a fault (the second review of 12-04): some doors allow so many knocks a
    // quarter of an hour, and a queue that counted each wait as a try gave up on a kept step within minutes. Not counted;
    // the next trigger asks again.
    if (response.status === 429) break;
    // 2026-12-08 — a sign-in that has ended is not the step's fault either (hub plan part 2: a sign-in kept on the phone ends
    // after its hours): it waits for the next sign-in, uncounted, rather than stopping for a person to send it again.
    if (response.status === 401) break;
    // A 5xx is the server having a bad moment; keep the item and count the attempt. Anything
    // else is a refusal that will be refused again forever — a parcel already collected, a shop that has
    // been locked — so it stops asking and waits for a person, with the server's own words attached.
    const transient = response.status >= 500;
    const refusal = await problemOf(response);
    const attempts = next.attempts + 1;
    const stuck = !transient || attempts >= MAX_ATTEMPTS;
    write(read().map((i) => (i.id === next.id ? { ...i, attempts, state: stuck ? 'blocked' : 'pending', refusal, error: undefined } : i)));
    announce();
    if (!stuck) break; // a transient failure stops the run; the next trigger tries the same item again
  }

  return { sent, blocked: read().filter((i) => i.state === 'blocked').length };
}

/**
 * Upload the photos a queued write holds on this phone, one at a time, writing each real reference into the item the
 * moment it exists — so an answer lost after an upload never uploads the same photo twice. 'offline' leaves everything
 * as it was for the next trigger; 'blocked' means the item was marked for a person to look at.
 */
async function sendHeldPhotos(item: OutboxItem, baseUrl: string, token: string, send: typeof fetch, reader: () => Record<string, string>): Promise<'ok' | 'offline' | 'blocked'> {
  for (const ref of heldRefsIn(item.body)) {
    const photo = heldPhoto(ref);
    const block = (refusal: OutboxRefusal, attempts = item.attempts) => {
      write(read().map((i) => (i.id === item.id ? { ...i, attempts, state: 'blocked', refusal, error: undefined } : i)));
      announce();
      return 'blocked' as const;
    };
    // What this phone found itself is said where it is shown, in the reader's language (whyStuck).
    if (!photo) return block({ status: 0, code: 'PHOTO_GONE' });
    let up: Response;
    try {
      up = await send(`${baseUrl}/v1/sbg/media`, {
        method: 'POST',
        headers: { ...reader(), 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ kind: photo.kind, dataUrl: photo.dataUrl, ...(photo.thumbDataUrl ? { thumbDataUrl: photo.thumbDataUrl } : {}) }),
      });
    } catch {
      return 'offline';
    }
    if (!up.ok) {
      // 2026-12-04 — a wait, not a try (above).
      if (up.status === 429) return 'offline';
      const attempts = item.attempts + 1;
      const transient = up.status >= 500;
      if (transient && attempts < MAX_ATTEMPTS) {
        write(read().map((i) => (i.id === item.id ? { ...i, attempts } : i)));
        announce();
        return 'offline';
      }
      // The photo was refused, not the step: said as a photo, with its size and the most where the server gave them.
      return block(await problemOf(up, 'photo'), attempts);
    }
    const mediaId = ((await up.json().catch(() => ({}))) as { mediaId?: string }).mediaId;
    if (!mediaId) return block({ status: 0, code: 'PHOTO_NOT_TAKEN' });
    write(read().map((i) => (i.id === item.id ? { ...i, body: withRefs(i.body, { [ref]: mediaId }) } : i)));
    forgetHeld(ref);
  }
  return 'ok';
}

/**
 * The refusal as the server answered it: its status, and from an RFC 9457 problem document its code and its own words. Never
 * its title, the English name of the code, and never "Error 409": where the server wrote nothing, the app's line for the code
 * is said where it is shown (whyStuck).
 */
async function problemOf(response: Response, of?: 'photo'): Promise<OutboxRefusal> {
  const what = of ? { of } : {};
  try {
    const body = (await response.clone().json()) as { code?: unknown; detail?: unknown; message?: unknown; params?: unknown };
    const words = typeof body.detail === 'string' && body.detail.trim() ? body.detail.trim() : typeof body.message === 'string' && body.message.trim() ? body.message.trim() : undefined;
    const params = paramsKept(body.params);
    return { status: response.status, ...what, ...(typeof body.code === 'string' && body.code ? { code: body.code } : {}), ...(words ? { detail: words } : {}), ...(params ? { params } : {}) };
  } catch {
    return { status: response.status, ...what };
  }
}

/**
 * From a refusal's params, only what a person is told with: a file's size and the most; and (2026-12-17, round 6) the field a step
 * left out that the person can give, with how many and which things the server found (a shift ended with bags aboard: the bags' codes,
 * at most a few dozen). Nothing else kept.
 */
function paramsKept(raw: unknown): OutboxRefusal['params'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const p = raw as { bytes?: unknown; maxBytes?: unknown; field?: unknown; count?: unknown; bags?: unknown };
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
  const bytes = n(p.bytes);
  const maxBytes = n(p.maxBytes);
  const field = typeof p.field === 'string' && p.field.length <= 40 ? p.field : undefined;
  const count = field ? n(p.count) : undefined;
  const bags = field && Array.isArray(p.bags) ? p.bags.filter((b): b is string => typeof b === 'string').slice(0, 50) : undefined;
  const out = { ...(bytes ? { bytes } : {}), ...(maxBytes ? { maxBytes } : {}), ...(field ? { field } : {}), ...(count ? { count } : {}), ...(bags?.length ? { bags } : {}) };
  return Object.keys(out).length ? out : undefined;
}

/* ------------------------------------------------------------------ fetch -- */

/** A name for one attempt. Random, because it identifies an ACT, not the thing the act is about. */
function mintKey(): string {
  const rand = globalThis.crypto?.randomUUID?.();
  return rand ?? `k_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Wrap a fetch so that a queueable write survives having no signal.
 *
 * Two things happen here and both matter. Every queueable write gets an `Idempotency-Key` on its FIRST
 * attempt, so the server can recognise a replay of something it may already have done. And when the
 * request cannot leave the device at all, it is put in the outbox and answered with a synthetic 202 —
 * because from the person's point of view the parcel HAS moved, and telling them otherwise would be the
 * app arguing with something they can see in their hands.
 *
 * A 202 is deliberate: accepted, not completed. A caller that treats it as a finished 200 will show
 * stale data rather than a lie, and a caller that reads `queued` can say the honest thing.
 */
export function offlineFetch(base: typeof fetch, apiOrigin: () => string): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const path = pathOf(url, apiOrigin());
    const label = path ? queueableLabel(method, path) : null;

    if (!path || !label) return base(input, init);

    // Named before the first attempt — see the note at the top of this file.
    const key = mintKey();
    // …and its body read before it too. The generated client hands fetch a Request, and fetch spends a Request's body
    // whether or not the network answers: read afterwards, the copy throws, and a write with no signal was answered
    // "you are offline" instead of being queued.
    const body = await bodyOf(init, input);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set('idempotency-key', key);

    try {
      return await base(input, { ...init, headers });
    } catch (err) {
      if (QUEUEABLE.find((q) => q.method === method && q.test.test(path))?.unless?.(body)) throw err;
      // 2026-12-09 — a path a screen says waits for signal for now (the owner's answer H2).
      if (waitingForSignal.has(path)) throw err;
      // Only a genuine failure to reach the network queues. A refusal that arrived is an answer, and an
      // answer — even a bad one — must reach the caller rather than being quietly written to disk.
      enqueue({ id: `ob_${key}`, key, method, path, body, label, at: new Date().toISOString() });
      return new Response(JSON.stringify({ queued: true, id: `ob_${key}`, label }), {
        status: 202,
        headers: { 'content-type': 'application/json' },
      });
    }
  };
}

/** The origin-relative path, or null when the request is not going to our own API. */
function pathOf(url: string, origin: string): string | null {
  if (!url.startsWith(origin)) return null;
  const rest = url.slice(origin.length);
  return rest.split('?')[0] || '/';
}

async function bodyOf(init: RequestInit | undefined, input: RequestInfo | URL): Promise<unknown> {
  const raw = init?.body ?? (input instanceof Request ? await input.clone().text() : undefined);
  if (typeof raw !== 'string') return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/* ---------------------------------------------------------------- running -- */

let stopCurrent: (() => void) | null = null;
/** The loop that is keeping the queue moving now, for a send somebody asked for by hand. */
let loop: DrainDeps | null = null;

/**
 * Keep the queue moving, without anybody having to remember to ask.
 *
 * Three triggers, and each answers a different way a phone comes back to life: the browser saying the
 * network returned, the person opening the app again (which on a cheap Android is far more reliable than
 * the online event), and a slow tick for the case where neither fired because the radio never formally
 * dropped — it just stopped carrying anything, which is what a bad signal actually looks like.
 *
 * One loop per page. Calling this again replaces the previous one rather than stacking a second drain
 * that would race the first for the same items.
 */
export function startOutbox(deps: DrainDeps): () => void {
  stopCurrent?.();
  loop = deps;
  let running = false;
  const tick = async () => {
    if (running || typeof navigator !== 'undefined' && navigator.onLine === false) return;
    running = true;
    try {
      await drain(deps);
    } finally {
      running = false;
    }
  };

  const onFocus = () => void tick();
  const timer = setInterval(() => void tick(), 30_000);
  addEventListener('online', onFocus);
  addEventListener('focus', onFocus);
  void tick();

  const stop = () => {
    clearInterval(timer);
    removeEventListener('online', onFocus);
    removeEventListener('focus', onFocus);
    if (stopCurrent === stop) {
      stopCurrent = null;
      loop = null;
    }
  };
  stopCurrent = stop;
  return stop;
}
