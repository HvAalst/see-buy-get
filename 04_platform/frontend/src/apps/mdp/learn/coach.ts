import type { Translate } from '../../../shared/i18n';
import { mountCoach, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import type { PracticeCall, PracticeRun } from '../../../shared/learn/practice-boot';
import { practiceCurrency } from '../../../shared/learn/practice-examples';
import { PRACTICE_HUB_ID } from './boot';
import { ARRIVAL, ARRIVAL_UNITS, BADGE, BAG_IN, BAG_IN_CHECK, BAG_IN_MISREAD, BAG_IN_SEAL, BAG_OUT, FOUND_KG, PARCEL_ABROAD, PARCEL_SORT, PARCEL_WEIGH, hubFees } from './world';

/**
 * 2026-12-15 — THE STEPS OF THE HUB APP'S PRACTICE ROUNDS, said on the strip over the real screens (shared/learn/
 * PracticeCoach.tsx), following what each lesson teaches. A step is done once the app itself did what it asks: it shows the
 * screen named, or it asked the example server what the step is about. Reading is done by the reader's own tap.
 */

const HUB = `/v1/sbg/mdps/${PRACTICE_HUB_ID}`;
const norm = (s: unknown) => String(s ?? '').replace(/[\s-]/g, '').toUpperCase();
const asked = (calls: readonly PracticeCall[], method: string, path: string): boolean => calls.some((c) => c.method === method && decodeURIComponent(c.path).toUpperCase() === path.toUpperCase());
/** The bag's seal numbers the app sent, as typed. */
const sealsSent = (calls: readonly PracticeCall[]): string[] =>
  calls.filter((c) => c.method === 'POST' && decodeURIComponent(c.path) === `${HUB}/drop-bag`).map((c) => norm(((c.body as { receipt?: { sealNumber?: string } } | undefined)?.receipt ?? {}).sealNumber)).filter(Boolean);
/** The sort fees the app sent. */
const feesSent = (calls: readonly PracticeCall[]): number[] => calls.filter((c) => c.method === 'PATCH' && decodeURIComponent(c.path) === `${HUB}/pricing`).map((c) => Number((c.body as { price?: unknown } | undefined)?.price));

/** "Receiving and sending bags on the floor": a bag in on its seal, its parcels sorted and weighed, customs, a bag out to a driver. */
export function floorSteps(): PracticeStep[] {
  return [
    // The box a bag's number goes in is on "Drop a bag", and nowhere else.
    { id: 'open', say: (t: Translate) => t('mdp.practice.floor.open', { drop: t('mdp.home.dropBag') }), done: () => Boolean(globalThis.document?.getElementById('drop-code')) },
    { id: 'look', say: (t: Translate) => t('mdp.practice.floor.look', { bag: BAG_IN, check: BAG_IN_CHECK, look: t('mdp.drop.look') }), done: (calls) => asked(calls, 'GET', `/v1/sbg/totes/${BAG_IN}`) },
    // Any number read off the seal passes it: whoever types the right one at once is not held here.
    { id: 'misread', say: (t: Translate) => t('mdp.practice.floor.misread', { seal: BAG_IN_SEAL, wrong: BAG_IN_MISREAD, asClosed: t('common.bag.asClosed'), empty: t('mdp.drop.empty') }), done: (calls) => sealsSent(calls).length > 0 },
    { id: 'refused', say: (t: Translate) => t('mdp.practice.floor.refused') },
    { id: 'seal', say: (t: Translate) => t('mdp.practice.floor.seal', { seal: BAG_IN_SEAL, empty: t('mdp.drop.empty') }), done: (calls) => sealsSent(calls).includes(BAG_IN_SEAL) },
    { id: 'sort', say: (t: Translate) => t('mdp.practice.floor.sort', { start: t('mdp.drop.startSorting'), parcel: PARCEL_SORT, cta: t('mdp.sort.cta') }), done: (calls) => calls.some((c) => c.method === 'POST' && decodeURIComponent(c.path) === `${HUB}/sort` && norm((c.body as { parcelId?: string } | undefined)?.parcelId) === PARCEL_SORT) },
    { id: 'weigh', say: (t: Translate) => t('mdp.practice.floor.weigh', { weigh: t('mdp.weigh.open'), parcel: PARCEL_WEIGH, kg: FOUND_KG, save: t('mdp.weigh.save') }), done: (calls) => asked(calls, 'POST', `${HUB}/parcels/${PARCEL_WEIGH}/weight`) },
    { id: 'customs', say: (t: Translate) => t('mdp.practice.floor.customs', { card: t('mdp.abroad.title'), parcel: PARCEL_ABROAD, receive: t('mdp.abroad.receive'), released: t('mdp.abroad.released') }), done: (calls) => asked(calls, 'POST', `${HUB}/abroad/${PARCEL_ABROAD}/customs`) },
    { id: 'load', say: (t: Translate) => t('mdp.practice.floor.load', { tab: t('mdp.nav.bags'), badge: BADGE, bag: BAG_OUT, load: t('mdp.load.loadOnto', { code: BAG_OUT }) }), done: (calls) => asked(calls, 'POST', `/v1/sbg/totes/${BAG_OUT}/load`) },
    { id: 'person', say: (t: Translate) => t('mdp.practice.floor.person') },
  ];
}

/** "The hub's fees": the fee card, fees near you, a fee up to the ceiling and one above it, receiving in bulk, what was earned. */
export function feesSteps(asked0: URLSearchParams): PracticeStep[] {
  const currency = practiceCurrency(asked0);
  const fees = hubFees(currency);
  return [
    // "What you earned and were paid" reads what it shows as Hub settings opens: the owner's alone, as the fee is.
    { id: 'open', say: (t: Translate) => t('mdp.practice.fees.open', { settings: t('mdp.settings.title') }), done: (calls) => asked(calls, 'GET', `${HUB}/earnings`) },
    { id: 'card', say: (t: Translate) => t('mdp.practice.fees.card', { card: t('mdp.home.yourFee'), sort: fees.sort, passOn: fees.passOn, currency }) },
    { id: 'near', say: (t: Translate) => t('mdp.practice.fees.near', { near: t('mdp.home.feesNear') }), done: (calls) => asked(calls, 'GET', '/v1/sbg/pricing/near') },
    { id: 'lower', say: (t: Translate) => t('mdp.practice.fees.lower', { change: t('mdp.home.changeFee'), fee: fees.lower, currency, ceiling: fees.ceiling, save: t('mdp.home.feeSheetSave') }), done: (calls) => feesSent(calls).some((f) => f <= fees.ceiling) },
    { id: 'above', say: (t: Translate) => t('mdp.practice.fees.above', { change: t('mdp.home.changeFee'), fee: fees.above, currency, save: t('mdp.home.feeSheetSave') }), done: (calls) => feesSent(calls).some((f) => f > fees.ceiling) },
    { id: 'waits', say: (t: Translate) => t('mdp.practice.fees.waits', { card: t('mdp.home.yourFee') }) },
    { id: 'receive', say: (t: Translate) => t('mdp.practice.fees.receive', { tab: t('mdp.nav.arrivals'), units: ARRIVAL_UNITS, receive: t('mdp.arrival.receive') }), done: (calls) => asked(calls, 'POST', `${HUB}/arrivals/${ARRIVAL}/receive`) },
    { id: 'earned', say: (t: Translate) => t('mdp.practice.fees.earned', { settings: t('mdp.settings.title'), paid: t('mdp.paid.title') }), done: (calls) => asked(calls, 'GET', `${HUB}/earnings/lines`) },
  ];
}

const STEPS: Record<string, (asked: URLSearchParams) => PracticeStep[]> = { floor: floorSteps, fees: feesSteps };

/** Put the strip for this round's lesson over the app. */
export function startCoach(run: PracticeRun): void {
  const steps = STEPS[run.lesson];
  if (steps) mountCoach(run, steps(run.asked));
}
