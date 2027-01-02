import { practiceRun, registerInside, tellOutside } from './learn/practice-boot';
import { LAUNCH_BESIDE, LAUNCH_NAMES } from './launchNames';
import { tvCodeOf } from './tv/tvCode';
import { computerCodeOf } from './account/computerCode';

/**
 * 2026-11-02 — HOW THE APP WAS OPENED (the owner: "make it as native as today can be"; "it should show up in the share
 * list").
 *
 * An installed app is opened in more ways than its icon: a shortcut from holding the icon (`?go=<screen>`), something
 * shared to it from another app (`?share=1&title=…&text=…&url=…`), a tapped notification. With the manifest's
 * `launch_handler` set to focus the window already open, the browser does not load the page again: it hands the address
 * to `window.launchQueue` instead. Either way it arrives here, once, and is passed to whoever listens — the app's
 * navigation for `go`, the share sheet for `share` — and the address is put back clean, so a reload does not repeat it.
 */
export interface SharedIn {
  title?: string;
  text?: string;
  url?: string;
}

export interface LaunchIntent {
  /** A screen of this app, by its key, from a shortcut. Whether it is one is the app's to say. */
  go?: string;
  /** Text or a link shared to this app from another. */
  share?: SharedIn;
  /**
   * 2026-11-02 — PHOTOS shared to this app from the phone's gallery: the name they wait under on this phone (the service
   * worker received them — scripts/push-sw.js — and kept them in the app's cache, shared/sharedFiles.ts), or SHARE_LOST
   * when what was shared never reached the app. Filed to a load or parcel, never sent loose (the owner, 2026-11-02).
   */
  files?: string;
  /**
   * 2026-11-02 — WHAT A NOTICE POINTS AT (the owner: "on the notifications on the start screen I need a 'mark as read'
   * or 'respond' button"): a chat (`?chat=<conversation>`), a parcel (`?parcel=<id>`, the Send app's), an offer of a load
   * (`?offer=<id>`, the Driver app's). A tapped notification opens the app at its link; the bell's Reply or Open hands
   * the same link over inside the page (`followLink`), so both land in the same place.
   */
  chat?: string;
  parcel?: string;
  offer?: string;
  /** 2026-12-30 — an order on a seller's link (`?order=<id>`, beside `?go=orders`): the Store app opens that order. */
  order?: string;
  /**
   * 2026-11-02 — A LOAD, told to whoever posted it (the owner: "wire it in"): `?load=<freightId>&about=<part>`, the same
   * link for a shop, a store and a business — each opens that load where it reads its loads.
   */
  load?: LoadAsked;
  /**
   * 2026-11-02 — SPACE BOOKED ON A RUN (the owner: "we must reduce the tapping, so that's why it should open"):
   * `?run=<departureId>&booking=<bookingId>` — the run, and the booking where the notice names one. A shop and a
   * business book space; each opens its own booking on that run.
   */
  run?: RunAsked;
  /** 2026-11-02 — an export (`?export=<id>`) or an import (`?import=<id>`), opened under the Business app's Exports or Imports. */
  export?: string;
  import?: string;
  /** 2026-12-12 — a road load an agent clears at a border (`?clear=<freightId>`), opened from its Clearing desk in the Business app (part 7). */
  clear?: string;
  /** 2026-12-28 — clearing work a trader put out (`?clearjob=<id>`), opened on the agent's Clearing desk in the Business app. */
  clearjob?: string;
  /**
   * 2026-12-29 — AN AGENT ASKS ITS CLIENT FOR AN AUTHORISATION (`?authorise=<the agent's public name>`): the link a clearing agent sends
   * from its own phone. The Business app opens on Business details › Authorisations, with that agent chosen; an owner signs there.
   */
  authorise?: string;
  /** 2026-11-12 — a driver's saved trip (`?trip=<id>`): its bell opens its loads on the way (the Driver app's). */
  trip?: string;
  /**
   * 2026-11-02 — THE APP'S GUIDE to getting the most out of it (`?guide=1`): home screen, notifications, battery. The
   * bell's first notice opens it on one tap (the owner: "a tooltip on how to get more out of the app").
   */
  guide?: string;
  /**
   * 2026-11-26 — A PAGE OF SETTINGS (`?settings=payout` or `?settings=mollie`): where payouts go, or the carrier's own Mollie
   * account. A changed bank account's notice opens it on one tap, and so does the Driver app's board on a load paid upfront.
   */
  settings?: SettingsPage;
  /**
   * 2026-12-09 — ONE HUB, in the console (`?hub=<mdpId>`, beside `?go=network`): a staff notice about a hub stopped by staff
   * that has held bags more than a day opens that hub's card in one tap (w-stop 1).
   */
  hub?: string;
  /**
   * 2026-12-16 — ONE COUNTRY'S TICK LIST, in the console (`?checklist=<country>`, beside `?go=presence`): a staff notice of an answer
   * on it waiting for a second person opens that country's tick list in one tap.
   */
  checklist?: string;
  /**
   * 2026-12-09 — ONE VEHICLE, in the Fleet app (`?vehicle=<vehicleId>`, beside `?go=vehicles`): an office hand-over not confirmed
   * at the meeting opens the broken-down vehicle's upkeep sheet, where the hand-over is, in one tap (w4-console 1).
   */
  vehicle?: string;
  /**
   * 2026-12-14 — A LESSON (`?lesson=<moduleId>`, with `&practised=1` when its practice round was just walked through): the app's
   * Learn opens at that lesson. A practice round, which is the app opened with `?practice=…`, goes back to the app this way.
   */
  lesson?: LessonAsked;
  /**
   * 2026-12-17 (q4 2) — THE CLOSED BOXES A NOTICE IS ABOUT (`?box=<parcel>[,<parcel>…]`, beside the screen's own `?go=`): the driver's
   * `?go=loads`, the hub's `?go=drop`, the console's `?go=disposal`. The screen opens as its `go` says; the boxes are brought into
   * sight on it and marked "This one" (shared/soughtBox.tsx). Never alone: a box is always on a screen.
   */
  box?: string[];
  /**
   * 2026-12-17 (round 5, V1/V2) — THE LINE OF A RECORD CHECK A NOTICE IS ABOUT (`?record=<id>`, beside the screen's own `?go=`): in the Fleet
   * app a driver whose check is overdue (`?go=drivers&record=<driver>`), in the console a fleet office's line of missing declarations on
   * Approvals (`?go=approvals&record=<office>`), and one of our legal questions (`?go=legal&record=L01`, 12-30). As a box: the screen opens as its `go` says, the line is brought into sight and marked
   * "This one". Never alone: a line is always on a screen. (Not `driver`: the Driver app's sign-in hand-over reads that one.)
   */
  record?: string;
  /**
   * 2026-12-17 (y6) — A COMPANY'S TAKE-OUTS, in the console (`?takeouts=<company>`, beside `?go=money`): a staff notice of a night's look
   * that brought shops' take-outs in line opens Money at that company, its take-outs brought into sight and marked, in one tap.
   */
  takeouts?: string;
  /**
   * 2026-12-29 — ONE COMPANY, in the console (`?company=<company>`, beside `?go=companies`): a staff notice about a partner somebody looks
   * after opens that company's first page, in one tap.
   */
  company?: string;
  /**
   * 2026-12-29 — ONE MESSAGE, in the console (`?message=<reference>`, beside `?go=messages`): a staff notice about an email to a country's
   * address that waits for us opens Messages with that one open, in one tap.
   */
  message?: string;
  /**
   * 2026-12-31 — ONE COMPANY'S STEPS FOR ZONES AND PRICES, in the console (`?steps=<company>`, beside `?go=zoneprices`): a staff notice that
   * its price card waits for a second person opens them at the approval, in one tap.
   */
  steps?: string;
  /**
   * 2026-12-31 — ONE PARTNER'S MONEY, STEP BY STEP, in the console (`?partnermoney=<company>`, beside `?go=companies`): a staff notice that its
   * bank account or its payment key waits opens the steps at what waits, in one tap.
   */
  partnermoney?: string;
  /**
   * 2026-12-23 — THE INVOICES WE MAKE FOR WHOEVER WE PAY (`?invoices=…`, beside the screen's own `?go=`): in their own app `details`, what
   * the invoices carry, opened to fill in, or one invoice by its id, opened as its page; in the console, the company whose list of
   * details not complete a staff notice opens on Money. Never alone: they are always on a screen.
   */
  invoices?: string;
  /**
   * 2026-12-24 — ONE CURRENCY'S EXCHANGE RATE, in the console (`?rate=KES`, beside `?go=fxrates`): a staff notice of a rate that waits for a
   * second person, or that somebody should look at, opens it in one tap. Its three-letter code, and nothing else.
   */
  rate?: string;
  /**
   * 2027-01-01 — ONE TEXT UNDER TERMS AND NOTICES, in the console (`?doc=terms`, `?doc=terms@KE`, beside `?go=documents`): a staff notice of a
   * version that waits for a second person, or of what became of one, opens its steps in one tap. A document’s name, and a country’s two
   * letters where it is that country’s own. Not `text`: that is what somebody shares.
   */
  doc?: string;
  /**
   * 2027-01-01 — ONE NEW COLLEAGUE OF OURS, in the console (`?newcomer=<request>`, beside `?go=staff`): a staff notice of somebody asked for, or
   * of what became of them, opens their steps in one tap. The request’s own id, never a name or an address.
   */
  newcomer?: string;
  /**
   * 2027-01-01 — ONE STOP OF OURS, in the console (`?stop=driver~<id>`, beside `?go=stopped`): a staff notice of an answer to it, or of its day to
   * look again, opens it in one tap. Their kind and our own id of them, never a name or a badge.
   */
  stop?: string;
  /**
   * 2027-01-01 — SOMEBODY WHO ASKS TO JOIN, in the console (`?joining=shop~<id>`, beside `?go=approvals`): a staff notice that they wait, for one of
   * us or for a second person, opens their steps in one tap. Their kind and our own id of them, never a name.
   */
  joining?: string;
  /**
   * 2027-01-01 — A PAYMENT WITHOUT A NAME, in the console (`?naming=<payment>`, beside `?go=money`): a staff notice that it waits for whoever looks
   * whose it is, or for a second person, opens its steps in one tap. The payment's own id, never a name or a sum.
   */
  naming?: string;
  /** 2027-01-02 — A PAYMENT WE MADE, in the console (`?payout=<payment>`, beside `?go=money`): what became of it waits for a second person, or was answered. */
  payout?: string;
  /**
   * 2027-01-02 — AN ACCOUNT SOMEBODY WANTS MOVED, in the console (`?moving=<request>`, beside `?go=accountmoves`): a staff notice that it waits to be
   * checked, or for a second person, opens its steps.
   */
  moving?: string;
  /**
   * 2026-12-24 — THE CODE A TELEVISION SHOWS (`?screen=K7M2P9QX`), in the Hub and the Business app: its square code scanned with the
   * phone's own camera opens seebuyget.com/tv, which hands the code to the app its reader works with. Never connected by itself: the
   * app shows the code beside the screen's own, asks its name, and connects on a tap.
   */
  screen?: string;
  /**
   * 2026-12-26 — THE CODE A COMPUTER SHOWS beside an app's sign-in (`?computer=K7M2P9QX`): its square code scanned with the phone's own
   * camera opens that app, and Settings on "Connect a computer" with the code filled in (shared/account/useComputerAsked.ts).
   */
  computer?: string;
}

/** A lesson a link names, and whether its practice round was just done. */
export interface LessonAsked {
  module: string;
  practised?: boolean;
}

/** 2026-11-26 — the pages of Settings a link may open. Anything else is no page: Settings is not opened. */
// 2026-12-07 — and `id`: the ID case of an account held for its ID (a driver's home screen opens it in one tap).
// 2026-12-26 — and `computer`: a computer connected from this phone.
export const SETTINGS_PAGES = ['payout', 'mollie', 'id', 'computer', 'email'] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

/** The part of a load a notice is about, where plain (backend notification.types.ts, loadLink). None: where the answer waits. */
export type LoadAbout = 'road' | 'seals' | 'claim' | 'clearing';
const LOAD_ABOUT: readonly LoadAbout[] = ['road', 'seals', 'claim', 'clearing'];

/** A load a notice names, and what part of it the notice is about. */
/** A run a notice names, and the booking on it where it names one. */
export interface RunAsked {
  run: string;
  booking?: string;
}

export interface LoadAsked {
  id: string;
  about?: LoadAbout;
}

/** What `share_files` says when the share reached the server instead of the app's own worker, or could not be read. */
export const SHARE_LOST = 'lost';

/** A record's own id, as a link may name it. */
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/;
/** The most closed boxes one link names (the server's BOX_LINK_MOST, closed-box.service.ts). */
export const BOX_MOST = 20;

const clean = (v: string | null): string | undefined => {
  const s = v?.trim();
  return s ? s.slice(0, 4000) : undefined;
};

/** What an address asks for, or null when it asks for nothing. */
export function intentOf(href: string): LaunchIntent | null {
  let u: URL;
  try {
    u = new URL(href, 'https://app.invalid/');
  } catch {
    return null;
  }
  const p = u.searchParams;
  const go = clean(p.get('go'));
  // The share target's own fields (vite.config.ts): a GET share replaces the address's query with exactly these.
  // `?share=1&title=…&text=…&url=…` is read too, for a link made by hand.
  const marked = p.get('share') === '1';
  const field = (k: 'title' | 'text' | 'url') => clean(p.get(`share_${k}`)) ?? (marked ? clean(p.get(k)) : undefined);
  const share: SharedIn = { title: field('title'), text: field('text'), url: field('url') };
  for (const k of ['title', 'text', 'url'] as const) if (share[k] === undefined) delete share[k];
  const shared = share.title || share.text || share.url ? share : undefined;
  // A name the worker made (letters and digits), or SHARE_LOST — nothing else is a place photos wait. The share target's
  // own address with nothing after it is a share that arrived without what was shared (an open app handed the address,
  // not the photos): said, rather than nothing happening.
  const named = p.get('share_files')?.trim();
  const files = named && /^[a-z0-9]{1,40}$/i.test(named) ? named : /\/share-target\/?$/.test(u.pathname) ? SHARE_LOST : undefined;
  // What a notice points at: a record's own id, and nothing a hand-made address could slip past it.
  const id = (k: 'chat' | 'parcel' | 'offer' | 'order' | 'load' | 'run' | 'booking' | 'export' | 'import' | 'clear' | 'clearjob' | 'authorise' | 'trip' | 'hub' | 'vehicle' | 'lesson' | 'record' | 'takeouts' | 'company' | 'message' | 'steps' | 'partnermoney' | 'newcomer' | 'naming' | 'payout' | 'moving' | 'invoices') => {
    const v = p.get(k)?.trim();
    return v && ID.test(v) ? v : undefined;
  };
  const chat = id('chat');
  const parcel = id('parcel');
  const offer = id('offer');
  const order = id('order');
  const loadId = id('load');
  // A part not one of the load's own is no part: the load opens where its answer waits.
  const about = LOAD_ABOUT.find((a) => a === p.get('about'));
  const load: LoadAsked | undefined = loadId ? { id: loadId, ...(about ? { about } : {}) } : undefined;
  const runId = id('run');
  const booking = id('booking');
  const run: RunAsked | undefined = runId ? { run: runId, ...(booking ? { booking } : {}) } : undefined;
  const exported = id('export');
  const imported = id('import');
  const clear = id('clear');
  const clearjob = id('clearjob');
  const authorise = id('authorise');
  const guide = p.get('guide') === '1' ? '1' : undefined;
  const trip = id('trip');
  const settings = SETTINGS_PAGES.find((v) => v === p.get('settings'));
  const hub = id('hub');
  // A country's code (two letters), and nothing else: an address cannot open anything but a country's row.
  const checklist = /^[A-Za-z]{2}$/.test(p.get('checklist')?.trim() ?? '') ? p.get('checklist')!.trim().toUpperCase() : undefined;
  const vehicle = id('vehicle');
  const lessonId = id('lesson');
  const lesson: LessonAsked | undefined = lessonId ? { module: lessonId, ...(p.get('practised') === '1' ? { practised: true } : {}) } : undefined;
  // Each a record's own id, as any id above, and no more than a card holds (the server's BOX_LINK_MOST): anything else is no box.
  const boxIds = (p.get('box') ?? '').split(',').map((v) => v.trim()).filter(Boolean);
  const box = boxIds.length && boxIds.length <= BOX_MOST && boxIds.every((v) => ID.test(v)) ? [...new Set(boxIds)] : undefined;
  const record = id('record');
  const takeouts = id('takeouts');
  const company = id('company');
  const message = id('message');
  const steps = id('steps');
  const partnermoney = id('partnermoney');
  const invoices = id('invoices');
  const rate = /^[A-Za-z]{3}$/.test(p.get('rate')?.trim() ?? '') ? p.get('rate')!.trim().toUpperCase() : undefined;
  const doc = /^[a-z]{3,12}(@[A-Z]{2})?$/.test(p.get('doc')?.trim() ?? '') ? p.get('doc')!.trim() : undefined;
  const newcomer = id('newcomer');
  const stopped = p.get('stop')?.trim();
  const stop = stopped && /^(shop|hub|driver|fleet)~[\w:.-]{1,120}$/.test(stopped) ? stopped : undefined;
  const asks = p.get('joining')?.trim();
  const joining = asks && /^(shop|hub|driver)~[\w:.-]{1,120}$/.test(asks) ? asks : undefined;
  const naming = id('naming');
  const payout = id('payout');
  const moving = id('moving');
  const screen = tvCodeOf(p.get('screen')) ?? undefined;
  const computer = computerCodeOf(p.get('computer')) ?? undefined;
  if (!go && !shared && !files && !chat && !parcel && !offer && !order && !load && !run && !exported && !imported && !clear && !clearjob && !authorise && !guide && !trip && !settings && !hub && !checklist && !vehicle && !lesson && !box && !record && !takeouts && !company && !message && !steps && !partnermoney && !invoices && !rate && !doc && !newcomer && !stop && !joining && !naming && !payout && !moving && !screen && !computer) return null;
  return {
    ...(go ? { go } : {}),
    ...(shared ? { share: shared } : {}),
    ...(files ? { files } : {}),
    ...(chat ? { chat } : {}),
    ...(parcel ? { parcel } : {}),
    ...(offer ? { offer } : {}),
    ...(order ? { order } : {}),
    ...(load ? { load } : {}),
    ...(run ? { run } : {}),
    ...(exported ? { export: exported } : {}),
    ...(imported ? { import: imported } : {}),
    ...(clear ? { clear } : {}),
    ...(clearjob ? { clearjob } : {}),
    ...(authorise ? { authorise } : {}),
    ...(guide ? { guide } : {}),
    ...(trip ? { trip } : {}),
    ...(settings ? { settings } : {}),
    ...(hub ? { hub } : {}),
    ...(checklist ? { checklist } : {}),
    ...(vehicle ? { vehicle } : {}),
    ...(lesson ? { lesson } : {}),
    ...(box ? { box } : {}),
    ...(record ? { record } : {}),
    ...(takeouts ? { takeouts } : {}),
    ...(company ? { company } : {}),
    ...(message ? { message } : {}),
    ...(steps ? { steps } : {}),
    ...(partnermoney ? { partnermoney } : {}),
    ...(invoices ? { invoices } : {}),
    ...(rate ? { rate } : {}),
    ...(doc ? { doc } : {}),
    ...(newcomer ? { newcomer } : {}),
    ...(stop ? { stop } : {}),
    ...(joining ? { joining } : {}),
    ...(naming ? { naming } : {}),
    ...(payout ? { payout } : {}),
    ...(moving ? { moving } : {}),
    ...(screen ? { screen } : {}),
    ...(computer ? { computer } : {}),
  };
}

/** The address without what it asked for: the app's own address stays as it was. */
export function withoutIntent(href: string): string {
  const u = new URL(href);
  // 2026-12-17 (round 6, Z3) — the names are one list, beside this file (launchNames.ts). `about` is a load's part only beside a load:
  // the front page's contact form reads an `about` of its own; so with a run's booking and a lesson's `practised`.
  for (const [name, beside] of Object.entries(LAUNCH_BESIDE)) if (u.searchParams.has(beside)) u.searchParams.delete(name);
  for (const k of LAUNCH_NAMES) u.searchParams.delete(k);
  const q = u.searchParams.toString();
  return `${u.pathname}${q ? `?${q}` : ''}${u.hash}`;
}

/** What each kind of launch carries: a screen's key, what was shared, where shared photos wait, or what a notice points at. */
export interface LaunchKinds {
  go: string;
  share: SharedIn;
  files: string;
  chat: string;
  parcel: string;
  offer: string;
  order: string;
  load: LoadAsked;
  run: RunAsked;
  export: string;
  import: string;
  clear: string;
  clearjob: string;
  authorise: string;
  guide: string;
  trip: string;
  settings: SettingsPage;
  hub: string;
  checklist: string;
  vehicle: string;
  lesson: LessonAsked;
  box: string[];
  record: string;
  takeouts: string;
  company: string;
  message: string;
  steps: string;
  partnermoney: string;
  invoices: string;
  rate: string;
  doc: string;
  newcomer: string;
  stop: string;
  joining: string;
  naming: string;
  payout: string;
  moving: string;
  screen: string;
  computer: string;
}
type Kind = keyof LaunchKinds;
type Listener<K extends Kind> = (value: LaunchKinds[K]) => void;

/**
 * Each kind waits for its own listener (the share helper's catch, 2026-11-02): a share made to a closed app arrives
 * before anybody listens, and must reach the share sheet when it mounts — not whichever listener came first.
 */
const listeners: { [K in Kind]: Set<Listener<K>> } = { go: new Set(), share: new Set(), files: new Set(), chat: new Set(), parcel: new Set(), offer: new Set(), order: new Set(), load: new Set(), run: new Set(), export: new Set(), import: new Set(), clear: new Set(), clearjob: new Set(), authorise: new Set(), guide: new Set(), trip: new Set(), settings: new Set(), hub: new Set(), checklist: new Set(), vehicle: new Set(), lesson: new Set(), box: new Set(), record: new Set(), takeouts: new Set(), company: new Set(), message: new Set(), steps: new Set(), partnermoney: new Set(), invoices: new Set(), rate: new Set(), doc: new Set(), newcomer: new Set(), stop: new Set(), joining: new Set(), naming: new Set(), payout: new Set(), moving: new Set(), screen: new Set(), computer: new Set() };
const pending: { [K in Kind]: Array<LaunchKinds[K]> } = { go: [], share: [], files: [], chat: [], parcel: [], offer: [], order: [], load: [], run: [], export: [], import: [], clear: [], clearjob: [], authorise: [], guide: [], trip: [], settings: [], hub: [], checklist: [], vehicle: [], lesson: [], box: [], record: [], takeouts: [], company: [], message: [], steps: [], partnermoney: [], invoices: [], rate: [], doc: [], newcomer: [], stop: [], joining: [], naming: [], payout: [], moving: [], screen: [], computer: [] };
let started = false;

function deliverKind<K extends Kind>(kind: K, value: LaunchKinds[K] | undefined): void {
  if (value === undefined) return;
  const set = listeners[kind] as Set<Listener<K>>;
  // Nobody listening for this kind yet (the app is still signing in): kept for the first who does.
  if (set.size === 0) (pending[kind] as Array<LaunchKinds[K]>).push(value);
  else set.forEach((l) => l(value));
}

function deliver(intent: LaunchIntent | null): void {
  if (!intent) return;
  deliverKind('go', intent.go);
  deliverKind('share', intent.share);
  deliverKind('files', intent.files);
  deliverKind('chat', intent.chat);
  deliverKind('parcel', intent.parcel);
  deliverKind('offer', intent.offer);
  deliverKind('order', intent.order);
  deliverKind('load', intent.load);
  deliverKind('run', intent.run);
  deliverKind('export', intent.export);
  deliverKind('import', intent.import);
  deliverKind('clear', intent.clear);
  deliverKind('clearjob', intent.clearjob);
  deliverKind('authorise', intent.authorise);
  deliverKind('guide', intent.guide);
  deliverKind('trip', intent.trip);
  deliverKind('settings', intent.settings);
  deliverKind('hub', intent.hub);
  deliverKind('checklist', intent.checklist);
  deliverKind('vehicle', intent.vehicle);
  deliverKind('lesson', intent.lesson);
  deliverKind('box', intent.box);
  deliverKind('record', intent.record);
  deliverKind('takeouts', intent.takeouts);
  deliverKind('company', intent.company);
  deliverKind('message', intent.message);
  deliverKind('steps', intent.steps);
  deliverKind('partnermoney', intent.partnermoney);
  deliverKind('invoices', intent.invoices);
  deliverKind('rate', intent.rate);
  deliverKind('doc', intent.doc);
  deliverKind('newcomer', intent.newcomer);
  deliverKind('stop', intent.stop);
  deliverKind('joining', intent.joining);
  deliverKind('naming', intent.naming);
  deliverKind('payout', intent.payout);
  deliverKind('moving', intent.moving);
  deliverKind('screen', intent.screen);
  deliverKind('computer', intent.computer);
}

/** Read the address the app was opened at, and the launch queue, once per page. */
function start(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const here = window.location?.href;
  if (here) {
    const intent = intentOf(here);
    if (intent) {
      try {
        window.history.replaceState(window.history.state, '', withoutIntent(here));
      } catch {
        /* an address that cannot be rewritten still opens the right thing */
      }
      deliver(intent);
    }
  }
  const queue = (window as unknown as { launchQueue?: { setConsumer(cb: (p: { targetURL?: string }) => void): void } }).launchQueue;
  queue?.setConsumer((params) => {
    if (params.targetURL && params.targetURL !== here) deliver(intentOf(params.targetURL));
  });
}

/**
 * 2026-12-26 — WHETHER THIS PAGE WAS OPENED FOR SOMETHING — a notice, a shortcut, a computer's code — that nobody has taken yet. Read and
 * left where it is, for whoever listens for it: the Partner app shows a visitor its landing page only where the answer is no.
 */
export function openedForSomething(): boolean {
  start();
  return Object.values(pending).some((held) => held.length > 0);
}

/**
 * Listen for one kind of launch: 'go' (a screen's key, from a shortcut) or 'share' (what another app shared).
 * Whatever of that kind came before its first listener is handed to it at once. Returns the way to stop listening.
 */
export function onLaunch<K extends Kind>(kind: K, listener: Listener<K>): () => void {
  start();
  const set = listeners[kind] as Set<Listener<K>>;
  set.add(listener);
  const held = pending[kind] as Array<LaunchKinds[K]>;
  if (held.length) {
    const now = held.splice(0, held.length);
    now.forEach((v) => listener(v));
  }
  return () => void set.delete(listener);
}

/**
 * 2026-11-02 — WHAT A NOTICE'S LINK CAN LEAD TO INSIDE THE APP: a chat, a parcel, an offer, a load, a booking on a run,
 * an export, an import, a screen — never a share or photos, which only another app hands over. A chat first: a message
 * notice is answered there.
 */
// 2026-12-09 — a hub before its screen: `?go=network&hub=<id>` opens the hub's card, which opens the screen it is on.
// 2026-12-09 — and a vehicle before its screen: `?go=vehicles&vehicle=<id>` opens its upkeep sheet in the Fleet app (w4-console 1).
// 2026-12-16 — and a country's tick list before its screen: `?go=presence&checklist=<country>` opens that country's row in the console.
// 2026-12-17 (y6) — and a company's take-outs before their screen: `?go=money&takeouts=<company>` opens Money at that company's take-outs.
// 2026-12-29 — and a company before the list of them: `?go=companies&company=<company>` opens its pages.
// 2026-12-29 — and a message before the list of them: `?go=messages&message=<reference>` opens that one.
// 2026-12-31 — and a company's steps before the page they are on: `?go=zoneprices&steps=<company>` opens them at that company.
// 2026-12-31 — and a partner's money before the list of companies: `?go=companies&partnermoney=<company>` opens its steps.
// 2027-01-01 — and one text before the page of them: `?go=documents&doc=terms@KE` opens its steps.
// 2027-01-01 — and one new colleague before the list of staff: `?go=staff&newcomer=<request>` opens their steps.
// 2027-01-01 — and one stop before the list of them: `?go=stopped&stop=driver~<id>` opens it.
// 2027-01-01 — and somebody who asks to join before the page they stand on: `?go=approvals&joining=shop~<id>` opens their steps.
// 2027-01-01 — and a payment without a name before the page of money: `?go=money&naming=<payment>` opens its steps.
// 2027-01-02 — and a payment we made, before that page too: `?go=money&payout=<payment>` opens what became of it.
// 2027-01-02 — and an account somebody wants moved before the page of them: `?go=accountmoves&moving=<request>` opens its steps.
const LINK_KINDS = ['chat', 'parcel', 'offer', 'load', 'run', 'export', 'import', 'clear', 'clearjob', 'authorise', 'guide', 'trip', 'settings', 'hub', 'checklist', 'vehicle', 'lesson', 'takeouts', 'company', 'message', 'steps', 'partnermoney', 'doc', 'newcomer', 'stop', 'joining', 'naming', 'payout', 'moving', 'go'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/**
 * Where a notice's link leads in THIS app: the kind of place it names, when something here opens that kind — or null.
 * Null for a link to the app's home ('/', where the bell already is), to a page outside the app, or to a kind of place
 * this app does not have (a parcel's link in the Shop app): nothing is offered that would go nowhere.
 */
export function linkLeadsTo(link: string | undefined): LinkKind | null {
  if (!link) return null;
  const intent = intentOf(link);
  if (!intent) return null;
  return LINK_KINDS.find((k) => intent[k] !== undefined && listeners[k].size > 0) ?? null;
}

/**
 * Follow a notice's link inside the page, as a tapped notification arrives (scripts/push-sw.js opens the app at the same
 * link): handed to whoever opens that kind of place here, with no page loaded again. False when it leads nowhere here.
 * 2026-12-16 — in a practice round, a link that leads nowhere in this app would be the real thing outside the round: the coach
 * says it is not part of this practice (practice-boot.ts tellOutside). A link to one of this app's own places opens as ever.
 */
export function followLink(link: string | undefined): boolean {
  const kind = linkLeadsTo(link);
  const value = kind ? intentOf(link!)?.[kind] : undefined;
  if (!kind || value === undefined) {
    if (link && practiceRun()?.safe) tellOutside(link);
    return false;
  }
  withBoxes(kind, link!);
  deliverKind<LinkKind>(kind, value);
  return true;
}

/**
 * 2026-12-17 (q4 2) — A BOX RIDES WITH ITS SCREEN: a link that opens a screen (`go`) and names boxes on it hands the boxes over first,
 * to the card that lists them — at once where it is drawn, else kept for it until the screen it is on draws it. One tap: the screen
 * and the box together.
 */
// 2026-12-17 (round 5, V1/V2) — and so does a record check's line (`record`): the driver's in the Fleet app, the office's in the console.
function withBoxes(kind: LinkKind, link: string): void {
  if (kind !== 'go') return;
  deliverKind('box', intentOf(link)?.box);
  // 2026-12-27 — and the load a driver's notice is about (`?go=loads&load=<id>`), opened on its sheet once My loads is drawn.
  deliverKind('load', intentOf(link)?.load);
  deliverKind('record', intentOf(link)?.record);
  // 2026-12-30 — and the order a seller's notice is about (`?go=orders&order=<id>`).
  deliverKind('order', intentOf(link)?.order);
  // 2026-12-23 — and the invoices we make for whoever we pay: what on them, or whose, once their screen draws them.
  deliverKind('invoices', intentOf(link)?.invoices);
  // 2026-12-24 — and the currency a notice of an exchange rate is about.
  deliverKind('rate', intentOf(link)?.rate);
}

// A link to the app's own page tapped in a practice round is opened here, inside the page, rather than loading it again.
registerInside((href) => {
  const kind = linkLeadsTo(href);
  const value = kind ? intentOf(href)?.[kind] : undefined;
  if (!kind || value === undefined) return false;
  withBoxes(kind, href);
  deliverKind<LinkKind>(kind, value);
  return true;
});

/** Tests only: forget every listener and everything waiting, as a fresh page would. */
export function resetLaunchForTests(): void {
  for (const k of Object.keys(listeners) as Kind[]) {
    listeners[k].clear();
    pending[k].length = 0;
  }
  started = false;
}
