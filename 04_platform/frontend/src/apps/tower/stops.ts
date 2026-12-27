import type { MessageKey } from '../../shared/i18n';
import { GUIDE_APPS } from '../../shared/guide/articles';
import type { PathId, StepOf } from '../../shared/steps';

/*
 * 2026-12-27 — WHERE PEOPLE STOP IN OUR APPS, as the console reads it (backend use-days.types.ts; the owner: "I also want to know where the user
 * faces friction, where they usually drop out against which devices and geographic locations"). Counts with nobody in them; a number under ten is
 * not sent, and said as "fewer than 10". Slice 3 of analytics.html: what the server refused. Slice 4: how far people get, step by step, as the apps
 * count it themselves (shared/steps.ts).
 */

export const STOP_SPANS = [7, 30, 90] as const;
export type StopSpan = (typeof STOP_SPANS)[number];

export const STOP_CUTS = ['device', 'lang', 'version', 'town'] as const;
export type StopCut = (typeof STOP_CUTS)[number];

/** One part of a count: a kind of device, a language, a version or a town. */
export interface StopPart {
  name: string;
  from?: string;
  asked?: number;
  refused?: number;
}

export interface StopRow {
  country: string;
  app: string;
  act: string;
  asked?: number;
  refused?: number;
  read?: boolean;
  reasons: Array<{ code: string; times?: number }>;
  device: StopPart[];
  lang: StopPart[];
  version: StopPart[];
  town: StopPart[];
}

export interface StopsView {
  since: string;
  days: number;
  least: number;
  countingIn: string[];
  items: StopRow[];
}

/** The apps by the names they go by to people. The Send app calls itself `genesis` to the server. */
export const STOP_APPS: Record<string, MessageKey> = {
  driver: GUIDE_APPS.driver,
  agent: GUIDE_APPS.agent,
  mdp: GUIDE_APPS.mdp,
  fleet: GUIDE_APPS.fleet,
  vendor: GUIDE_APPS.vendor,
  business: GUIDE_APPS.business,
  genesis: GUIDE_APPS.send,
  home: GUIDE_APPS.home,
  partner: GUIDE_APPS.partner,
};

/**
 * What people were doing, by the route that refused them. The ones met every day have a name; any other is said by its own words (`plainAct`),
 * because a new act has to be readable the day it is made. stops.test.ts holds each of these to a route the server has.
 */
export const ACT_LABEL: Record<string, MessageKey> = {
  'POST sbg/parcels/accept': 'tower.stops.act.takeIn',
  'POST sbg/parcels/:id/intake': 'tower.stops.act.takeInBooked',
  'GET sbg/parcels/:id/intake-preview': 'tower.stops.act.lookBooked',
  'GET sbg/parcels/:id': 'tower.stops.act.lookParcel',
  'POST sbg/parcels/:id/shelve': 'tower.stops.act.shelve',
  'POST sbg/parcels/collect': 'tower.stops.act.readCode',
  'POST sbg/parcels/:id/collect-confirm': 'tower.stops.act.handOut',
  'POST sbg/parcels/:id/pickup': 'tower.stops.act.handOut',
  'POST sbg/parcels/:id/refuse': 'tower.stops.act.refuse',
  'POST sbg/parcels/handover': 'tower.stops.act.toDriver',
  'POST sbg/parcels/phone-payment': 'tower.stops.act.phonePay',
  'POST sbg/fleet/badges/read': 'tower.stops.act.readPass',
  'POST sbg/agents/:did/totes/:code/seal': 'tower.stops.act.sealBag',
  'POST sbg/agents/:did/receive-bag': 'tower.stops.act.receiveBag',
  'POST sbg/totes/:code/load': 'tower.stops.act.loadBag',
  'POST sbg/mdps/:id/drop-bag': 'tower.stops.act.hubBag',
  'POST sbg/mdps/:id/sort': 'tower.stops.act.sort',
  'POST sbg/fleet/drivers/:did/start-session': 'tower.stops.act.startShift',
  'POST sbg/fleet/drivers/:did/end-session': 'tower.stops.act.endShift',
  'POST sbg/fleet/drivers/:did/vehicle-check': 'tower.stops.act.vehicleCheck',
  'POST sbg/dispatch/offers/:id/claim': 'tower.stops.act.takeLoad',
  'POST sbg/dispatch/freight/:id/pickup': 'tower.stops.act.pickLoad',
  'POST sbg/dispatch/freight/:id/deliver': 'tower.stops.act.deliverLoad',
  'POST sbg/dispatch/freight': 'tower.stops.act.postLoad',
  'POST sbg/dispatch/freight/:id/proposals': 'tower.stops.act.namePrice',
  'POST sbg/dispatch/freight/:id/pay': 'tower.stops.act.payLoad',
  'POST sbg/auth/phone/request': 'tower.stops.act.askCode',
  'POST sbg/auth/phone/verify': 'tower.stops.act.typeCode',
  'POST sbg/identity/email/verify': 'tower.stops.act.typeCode',
  'POST sbg/identity/login': 'tower.stops.act.signIn',
  'POST sbg/identity/email/login': 'tower.stops.act.signIn',
  'POST sbg/fleet/managers/login': 'tower.stops.act.signIn',
  'POST sbg/vendors/login': 'tower.stops.act.signIn',
  'POST sbg/identity/parcels': 'tower.stops.act.book',
  'POST sbg/vendors/:id/checkout': 'tower.stops.act.book',
  'POST sbg/business/me/parcels': 'tower.stops.act.book',
  'POST sbg/identity/parcels/:id/pay': 'tower.stops.act.payParcel',
  'POST sbg/identity/parcels/:id/cancel': 'tower.stops.act.callOff',
  'POST sbg/vendors/:id/orders/:parcelId/call-off': 'tower.stops.act.callOff',
  'POST sbg/identity/parcels/:id/return': 'tower.stops.act.sendBack',
  'POST sbg/media': 'tower.stops.act.photo',
  'POST sbg/media/paper': 'tower.stops.act.paper',
  'POST sbg/agents/:did/submit-kyc': 'tower.stops.act.sendPapers',
  'POST sbg/fleet/drivers/:did/submit-kyc': 'tower.stops.act.sendPapers',
  'POST sbg/fleet/managers/:did/submit-kyc': 'tower.stops.act.sendPapers',
  'POST sbg/ask': 'tower.stops.act.askHelp',
};

/** An act without a name of its own, by the words of its route: `POST sbg/fleet/drivers/:did/rest/answer` is "fleet › drivers › rest › answer". */
export function plainAct(act: string): string {
  return act.replace(/^[A-Z]+ (sbg\/)?/, '').split('/').filter((p) => p && !p.startsWith(':')).map((p) => p.replace(/-/g, ' ')).join(' › ');
}

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export function actName(act: string, t: Translate): string {
  const key = ACT_LABEL[act];
  return key ? t(key) : t('tower.stops.act.other', { act: plainAct(act) });
}

/** Of what was asked for, the part refused: 0 to 1. Nothing where either number is not said. */
export function refusedShare(row: { asked?: number; refused?: number }): number | null {
  return row.asked && row.refused !== undefined ? Math.min(1, row.refused / row.asked) : null;
}

/** The rows this console can read, of one app or all: an answer of another shape shows as none, never as an error. */
export function stopRows<R extends { app: string }>(view: { items: R[] } | null, app: string): R[] {
  const items = Array.isArray(view?.items) ? view.items : [];
  return items.filter((r) => r && (!app || r.app === app));
}

/* ---------- how far people get (slice 4) ---------- */

/** One step of a path. In a `StopPart` of a step, "asked" is how many came to it and "refused" how many went no further. */
export interface StopStep {
  step: string;
  reached?: number;
  left?: number;
  /** The band of time the middle one took: `tower.stops.took.0` to `.4`. */
  took?: number;
  problems: Array<{ code: string; times?: number }>;
  device: StopPart[];
  lang: StopPart[];
  version: StopPart[];
  town: StopPart[];
}

export interface PathRow {
  country: string;
  app: string;
  path: string;
  begun?: number;
  finished?: number;
  took?: number;
  device: StopPart[];
  lang: StopPart[];
  version: StopPart[];
  town: StopPart[];
  steps: StopStep[];
}

export interface PathsView {
  since: string;
  days: number;
  least: number;
  countingIn: string[];
  items: PathRow[];
}

/** What people came to do, by the name the same act has further down this screen. */
export const PATH_LABEL: Record<PathId, MessageKey> = {
  'sign-in': 'tower.stops.act.signIn',
  'send-parcel': 'tower.stops.act.book',
  'person-load': 'tower.stops.act.postLoad',
  'take-in': 'tower.stops.act.takeIn',
  'booked-in': 'tower.stops.act.takeInBooked',
  'counter-load': 'tower.stops.path.counterLoad',
  'hand-out': 'tower.stops.act.handOut',
  'to-driver': 'tower.stops.act.toDriver',
  shift: 'tower.stops.act.startShift',
  'load-pickup': 'tower.stops.act.pickLoad',
  'load-deliver': 'tower.stops.act.deliverLoad',
  'hub-bag': 'tower.stops.act.hubBag',
  'hub-load': 'tower.stops.path.hubLoad',
  'store-order': 'tower.stops.path.storeOrder',
  'set-up-business': 'tower.stops.path.setUpBusiness',
  'business-load': 'tower.stops.act.postLoad',
  'add-driver': 'tower.stops.path.addDriver',
  'add-vehicle': 'tower.stops.path.addVehicle',
};

/** Each step of each path, by what is on the screen there. Typed by the paths themselves: a new step without a name does not compile. */
export const STEP_LABEL: { [P in PathId]: Record<StepOf<P>, MessageKey> } = {
  'sign-in': { ask: 'tower.stops.step.signAsk', device: 'tower.stops.step.signDevice', new: 'tower.stops.step.signNew', code: 'tower.stops.step.signCode', pin: 'tower.stops.step.signPin', mail: 'tower.stops.step.signMail' },
  'send-parcel': { parcel: 'tower.stops.step.parcel', from: 'tower.stops.step.from', to: 'tower.stops.step.to', price: 'tower.stops.step.price', book: 'tower.stops.step.book' },
  'person-load': { what: 'tower.stops.step.what', places: 'tower.stops.step.places', people: 'tower.stops.step.people', send: 'tower.stops.step.ready' },
  'take-in': { size: 'tower.stops.step.size', where: 'tower.stops.step.where', photo: 'tower.stops.step.photo', terms: 'tower.stops.step.terms', pay: 'tower.stops.step.pay' },
  'booked-in': { check: 'tower.stops.step.checkPhoto', pay: 'tower.stops.step.pay' },
  'counter-load': { price: 'tower.stops.step.price', load: 'tower.stops.step.load', people: 'tower.stops.step.people', day: 'tower.stops.step.day', check: 'tower.stops.step.lastLook' },
  'hand-out': { look: 'tower.stops.step.code', check: 'tower.stops.step.handOver' },
  'to-driver': { pass: 'tower.stops.step.pass', choose: 'tower.stops.step.choose' },
  shift: { vehicle: 'tower.stops.step.vehicle', where: 'tower.stops.step.today', check: 'tower.stops.act.vehicleCheck', start: 'tower.stops.step.pin' },
  'load-pickup': { check: 'tower.stops.step.ticks', photo: 'tower.stops.step.photo', seals: 'tower.stops.step.seals', ready: 'tower.stops.step.ready' },
  'load-deliver': { check: 'tower.stops.step.ticks', receiver: 'tower.stops.step.receiver', photo: 'tower.stops.step.photo', seals: 'tower.stops.step.seals', ready: 'tower.stops.step.ready' },
  'hub-bag': { look: 'tower.stops.step.bagCode', receipt: 'tower.stops.step.bagCame' },
  'hub-load': { pass: 'tower.stops.step.pass', bag: 'tower.stops.step.firstBag', finish: 'tower.stops.step.finish' },
  'store-order': { source: 'tower.stops.step.source', parcel: 'tower.stops.step.parcel', to: 'tower.stops.step.to', from: 'tower.stops.step.from', price: 'tower.stops.step.price' },
  'set-up-business': { business: 'tower.stops.step.company', activities: 'tower.stops.step.activities', you: 'tower.stops.step.you' },
  'business-load': { carrier: 'tower.stops.step.carrier', route: 'tower.stops.step.places', goods: 'tower.stops.step.what', when: 'tower.stops.step.when', value: 'tower.stops.step.value', day: 'tower.stops.step.onTheDay', check: 'tower.stops.step.lastLook' },
  'add-driver': { name: 'tower.stops.step.name', number: 'tower.stops.step.numbers', licence: 'tower.stops.step.licence', ready: 'tower.stops.step.ready' },
  'add-vehicle': { owner: 'tower.stops.step.owner', kind: 'tower.stops.step.kind', ready: 'tower.stops.step.ready' },
};

/** A path or a step a newer server knows and this console does not yet: by its own words, never as an error. */
export function pathName(path: string, t: Translate): string {
  const key = PATH_LABEL[path as PathId];
  return key ? t(key) : path.replace(/-/g, ' ');
}

export function stepName(path: string, step: string, t: Translate): string {
  const key = (STEP_LABEL[path as PathId] as Record<string, MessageKey> | undefined)?.[step];
  return key ? t(key) : step.replace(/-/g, ' ');
}

/** What the phone itself said no to: a camera, a file, a code of another kind; and an error of the app's own (slice 5). The server never saw these, so no refusal has words for them. */
export const PHONE_CODE: Record<string, MessageKey> = {
  CAMERA_DENIED: 'tower.stops.code.CAMERA_DENIED',
  CAMERA_NONE: 'tower.stops.code.CAMERA_NONE',
  CAMERA_FAILED: 'tower.stops.code.CAMERA_FAILED',
  CAMERA_NO_READER: 'tower.stops.code.CAMERA_NO_READER',
  SCANNED_ANOTHER_CODE: 'tower.stops.code.SCANNED_ANOTHER_CODE',
  FILE_TOO_BIG: 'tower.stops.code.FILE_TOO_BIG',
  FILE_WRONG_TYPE: 'tower.stops.code.FILE_WRONG_TYPE',
  FILE_UNREADABLE: 'tower.stops.code.FILE_UNREADABLE',
  FILE_EMPTY: 'tower.stops.code.FILE_EMPTY',
  FILE_NOT_READ: 'tower.stops.code.FILE_NOT_READ',
  APP_FAULT: 'tower.stops.code.APP_FAULT',
};

const TOOK_LABEL: readonly MessageKey[] = ['tower.stops.took.0', 'tower.stops.took.1', 'tower.stops.took.2', 'tower.stops.took.3', 'tower.stops.took.4'];

export function tookWords(band: number | undefined, t: Translate): string | null {
  const key = band === undefined ? undefined : TOOK_LABEL[band];
  return key ? t(key) : null;
}

/** The step most of them stop at. Nothing while no step has enough of them to be a number. */
export function mostStopAt(row: PathRow): StopStep | null {
  return row.steps.reduce<StopStep | null>((most, s) => (s.left !== undefined && s.left > (most?.left ?? 0) ? s : most), null);
}
