import type { MessageKey } from '../../shared/i18n';
import { GUIDE_APPS } from '../../shared/guide/articles';

/*
 * 2026-12-27 — WHERE PEOPLE STOP IN OUR APPS, as the console reads it (backend use-days.types.ts; the owner: "I also want to know where the user
 * faces friction, where they usually drop out against which devices and geographic locations"). Counts with nobody in them; a number under ten is
 * not sent, and said as "fewer than 10". Slice 3 of analytics.html: what the server refused.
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
export function stopRows(view: StopsView | null, app: string): StopRow[] {
  const items = Array.isArray(view?.items) ? view.items : [];
  return items.filter((r) => r && (!app || r.app === app));
}
