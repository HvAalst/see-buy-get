import { readerLocale, t } from '../../../shared/i18n';
export { wordsFirst } from '../../../shared/learn/practice-words';
import type { PracticeAnswer, PracticeCall, PracticeLesson } from '../../../shared/learn/practice-boot';
import { asDataUrl, exampleAt, exampleDay, examplePicture, examplePlace, practiceCountry, practiceCurrency } from '../../../shared/learn/practice-examples';
import { PRACTICE_HUB, PRACTICE_HUB_ID } from './boot';

/**
 * 2026-12-15 — THE EXAMPLE WORLD OF THE HUB APP'S PRACTICE ROUNDS: what SeeBuyGet's server would have said, for an example sort
 * hub with a bag arriving on its seal, parcels to sort and to weigh, a parcel from abroad waiting for customs, a closed bag to
 * load onto a driver, a store's delivery in bulk at the door, its fees and "What you earned and were paid". It answers the real
 * Hub app (shared/learn/practice-boot.ts puts it in the server's place), so each answer has the shape the server's own has.
 * Nothing here is kept beyond the page, and nothing is sent anywhere.
 *
 * The examples are in the money and the country of whoever practises (the address says them; a name never). Their numbers are
 * ones no real bag, parcel or badge has. Both lessons ("floor" and "fees") open the same example hub.
 */

/** The bag a bus driver hands in: its number, the check code under its QR code, and the number on its seal. */
export const BAG_IN = 'BAG-TRY1';
export const BAG_IN_CHECK = 'K7M 4PX';
export const BAG_IN_SEAL = '482913';
/** A misreading of that seal, one pair of digits turned round: what the round asks to be typed first. */
export const BAG_IN_MISREAD = '482931';
/** In it: two parcels to sort; the second is weighed. */
export const PARCEL_SORT = 'TRY101';
export const PARCEL_WEIGH = 'TRY102';
/** What the sender said the parcel to weigh weighs, and what the scale finds (the round says it). */
export const SAID_KG = 1.5;
export const FOUND_KG = 3.4;
/** A parcel from abroad, coming with its carrier, to the customs shelf. */
export const PARCEL_ABROAD = 'TRY103';
/** A closed bag for the hub further on, and the badge of the driver who takes it. */
export const BAG_OUT = 'BAG-TRY2';
export const BADGE = 'DRV-TRY7-205748';
const BADGE_ID = 'DRV-TRY7';
/** The bag the sorted parcels go into. */
export const BAG_SORT = 'BAG-TRY3';
/** The store's delivery in bulk: four cartons. */
export const ARRIVAL = 'arr_practice';
export const ARRIVAL_UNITS = 4;
/** How many wrong numbers in a row would hold a real bag (the server's SEAL_WRONG_TO_HOLD). */
const HOLDS_AT = 3;

/** A hub's sort fee and its fee for a whole bag passed on, in each money, as a hub sets them; any other money: the first. */
const FEES: Record<string, { sort: number; passOn: number; lower: number }> = {
  KES: { sort: 30, passOn: 20, lower: 25 },
  ETB: { sort: 25, passOn: 15, lower: 20 },
  UGX: { sort: 900, passOn: 600, lower: 800 },
  TZS: { sort: 650, passOn: 450, lower: 600 },
  RWF: { sort: 350, passOn: 250, lower: 300 },
  EUR: { sort: 0.6, passOn: 0.4, lower: 0.5 },
  BGN: { sort: 1.2, passOn: 0.8, lower: 1 },
  RON: { sort: 3, passOn: 2, lower: 2.5 },
};
/** The country's ceiling, as a multiple of its list figure (the server's HUB_FEE_CEILING_MULTIPLE). */
const CEILING = 1.5;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The fees the round speaks of: the hub's own, the ceiling, one under it and one over it. */
export function hubFees(currency: string): { sort: number; passOn: number; ceiling: number; passOnCeiling: number; lower: number; above: number; perCarton: number } {
  const f = FEES[currency] ?? FEES.KES;
  return { sort: f.sort, passOn: f.passOn, ceiling: round2(f.sort * CEILING), passOnCeiling: round2(f.passOn * CEILING), lower: f.lower, above: round2(f.sort * 2), perCarton: round2(f.sort * 2) };
}

const refuse = (status: number, code: string, detail: string, params?: Record<string, unknown>): PracticeAnswer => ({ refuse: { status, code, detail, ...(params ? { params } : {}) } });
const same = (a: unknown, b: string) => typeof a === 'string' && a.replace(/[\s-]/g, '').toUpperCase() === b.replace(/[\s-]/g, '').toUpperCase();

/** The country's name in the reader's language, as a country is said on the app's own rows. */
function countryName(code: string): string {
  try {
    return new Intl.DisplayNames([readerLocale() ?? 'en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The Sunday a week starts on (the owner's rule: a week runs Sunday to Saturday), `back` weeks before this one. */
function weekFrom(back: number, now = Date.now()): string {
  const d = new Date(now);
  return exampleDay(-d.getUTCDay() - back * 7, now);
}

/** The lesson's world, for the country and the money the address named. */
export function hubWorld(asked: URLSearchParams): PracticeLesson['answer'] {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  const fees = hubFees(currency);
  const at = examplePlace(country);
  const hubPath = `/v1/sbg/mdps/${PRACTICE_HUB_ID}`;
  const opened = Date.now();

  // What changes as the round goes: the hub's fee, the bag received, the parcels sorted, the parcel from abroad, the bag loaded.
  let fee = { sort: fees.sort, passOn: fees.passOn };
  let feeAsked: { pricePerParcel?: number; passOnFee?: number; at: string } | undefined;
  let wrongSeals = 0;
  let received = false;
  const sorted = new Set<string>();
  let abroad: 'coming' | 'customs' | 'released' = 'coming';
  let loaded = false;
  let arrivalUnits: number | null = null;

  const hub = () => ({
    mdpId: PRACTICE_HUB_ID,
    did: PRACTICE_HUB,
    name: t('mdp.practice.world.hub'),
    town: t('mdp.practice.world.town'),
    zones: [`${country}-EXAMPLE`],
    location: at,
    locatedBy: 'pin',
    country,
    currency,
    pricePerParcel: fee.sort,
    passOnFee: fee.passOn,
    ...(feeAsked ? { feeAsked } : {}),
    feeCeiling: { sort: fees.ceiling, passOn: fees.passOnCeiling, multiple: CEILING, listSort: fees.sort, listPassOn: fees.passOn },
    vetting: { state: 'approved' },
    bagPlaces: 40,
    sortPerDay: 600,
  });

  const nextHub = { type: 'mdp' as const, id: 'mdp_practice_next', label: t('mdp.practice.world.nextHub'), zone: `${country}-EXAMPLE-2` };
  const shopNext = { type: 'pudo' as const, id: 'pudo_practice_next', label: t('mdp.practice.world.shop'), zone: `${country}-EXAMPLE` };
  const waiting = () => [...(received ? [PARCEL_SORT, PARCEL_WEIGH] : []), ...(abroad === 'released' ? [PARCEL_ABROAD] : [])].filter((id) => !sorted.has(id));
  const parcelRow = (parcelId: string) => ({ parcelId, size: 'M', status: 'At_MDP', destZone: `${country}-EXAMPLE`, atMdpId: PRACTICE_HUB_ID, ...(sorted.has(parcelId) ? { toteId: 'tote_try3' } : {}) });
  const bags = () => [
    ...(loaded ? [] : [{ toteId: 'tote_try2', code: BAG_OUT, status: 'available', locationId: PRACTICE_HUB_ID, destinationNodeId: nextHub.id, destinationLabel: nextHub.label, parcels: ['TRY201', 'TRY202', 'TRY203'], unitsUsed: 6, weightKg: 9, closedWith: 'seal' }]),
    { toteId: 'tote_try3', code: BAG_SORT, status: 'filling', locationId: PRACTICE_HUB_ID, destinationNodeId: shopNext.id, destinationLabel: shopNext.label, parcels: [...sorted], unitsUsed: sorted.size * 2, weightKg: sorted.size * 2 },
  ];
  const floor = () => {
    const here = [...(received ? [PARCEL_SORT, PARCEL_WEIGH] : []), ...(abroad === 'released' ? [PARCEL_ABROAD] : [])];
    return { mdpId: PRACTICE_HUB_ID, queue: waiting(), total: here.length, parcels: here.map(parcelRow), bags: bags() };
  };
  const abroadRow = () => ({
    parcelId: PARCEL_ABROAD,
    step: abroad === 'coming' ? 'coming' : 'customs',
    // From a neighbouring country of the example's: any other country than the hub's own.
    from: country === 'UG' ? 'KE' : 'UG',
    to: country,
    toName: countryName(country),
    carrier: t('mdp.practice.world.carrier'),
    departure: t('mdp.practice.world.border'),
    arrival: t('mdp.practice.world.hub'),
    seal: 'S-TRY-77',
    contents: t('mdp.practice.world.contents'),
    itemCount: 2,
    value: round2(fees.sort * 20),
    valueCurrency: currency,
    reference: 'EX-2026-0001',
  });
  const arrival = () => ({
    arrivalId: ARRIVAL,
    mdpId: PRACTICE_HUB_ID,
    hubName: t('mdp.practice.world.hub'),
    vendorId: 'vendor_practice',
    storeName: t('mdp.practice.world.store'),
    units: ARRIVAL_UNITS,
    unitKind: 'carton',
    expectedOn: exampleDay(0, opened),
    createdAt: exampleAt(-24 * 60, opened),
    scannedCount: 0,
    today: true,
    parcels: ['TRY301', 'TRY302', 'TRY303', 'TRY304'].map((parcelId) => ({ parcelId, destination: t('mdp.practice.world.shop'), scanned: false })),
    state: arrivalUnits === null ? 'expected' : 'receiving',
    fee: {
      perUnit: fees.perCarton,
      currency,
      charged: round2(fees.perCarton * ARRIVAL_UNITS),
      chargedUnits: ARRIVAL_UNITS,
      ...(arrivalUnits !== null ? { paid: round2(fees.perCarton * Math.min(arrivalUnits, ARRIVAL_UNITS)), paidUnits: Math.min(arrivalUnits, ARRIVAL_UNITS) } : {}),
    },
    ...(arrivalUnits !== null ? { received: { at: exampleAt(0), units: arrivalUnits } } : {}),
  });
  // What the hub earned this week and last, by its own fees: a few parcels, bags and deliveries, as a small hub has.
  const earnedKinds = (week: 'this' | 'last') => {
    const n = week === 'this' ? { sort: 42, pass_on: 3, receiving: 2 } : { sort: 118, pass_on: 9, receiving: 5 };
    return [
      { kind: 'sort', count: n.sort, amount: round2(n.sort * fees.sort) },
      { kind: 'pass_on', count: n.pass_on, amount: round2(n.pass_on * fees.passOn) },
      { kind: 'receiving', count: n.receiving, units: n.receiving * 4, amount: round2(n.receiving * 4 * fees.perCarton) },
    ];
  };
  const week = (name: 'this' | 'last') => {
    const kinds = earnedKinds(name);
    const from = weekFrom(name === 'this' ? 0 : 1, opened);
    return { week: name, from, to: exampleDay(6, Date.parse(`${from}T12:00:00Z`)), total: round2(kinds.reduce((s, k) => s + k.amount, 0)), kinds };
  };

  return (call: PracticeCall): PracticeAnswer | null => {
    const { method } = call;
    const path = decodeURIComponent(call.path);
    const body = (call.body ?? {}) as Record<string, unknown>;

    // The live view is not opened in a round: nothing would come down it.
    if (path === '/v1/sbg/live') return refuse(403, 'FORBIDDEN', '');

    if (method === 'GET') {
      if (path === '/v1/sbg/mdps') return { data: [hub()] };
      if (path === `${hubPath}/floor`) return { data: floor() };
      if (path === `${hubPath}/arrivals`) return { data: { arrivals: [arrival()] } };
      if (path === `${hubPath}/handovers`) return { data: [] };
      if (path === `${hubPath}/moves`) return { data: { mdpId: PRACTICE_HUB_ID, items: [] } };
      if (path === `${hubPath}/abroad`) return { data: { rows: abroad === 'released' ? [] : [abroadRow()] } };
      if (path === `${hubPath}/earnings`) {
        return {
          data: {
            mdpId: PRACTICE_HUB_ID,
            ours: true,
            currency,
            weeks: [week('this'), week('last')],
            pay: { stillOwed: week('this').total, onItsWay: 0, lastPayout: { amount: week('last').total, status: 'settled', at: exampleAt(-2 * 24 * 60, opened), reference: 'EX-PAY-0001' }, runsAt: '06:00' },
          },
        };
      }
      if (path === `${hubPath}/earnings/lines`) {
        const w = call.query.get('week') === 'last' ? 'last' : 'this';
        const kind = (['sort', 'pass_on', 'receiving'] as const).find((k) => k === call.query.get('kind')) ?? 'sort';
        const line = earnedKinds(w).find((k) => k.kind === kind)!;
        const shown = Math.min(5, line.count);
        const each = round2(line.amount / Math.max(1, line.count));
        const items = Array.from({ length: shown }, (_, i) => ({
          at: exampleAt(-(i + 1) * 95, opened),
          kind,
          reference: kind === 'sort' ? `TRY${400 + i}` : kind === 'pass_on' ? `BAG-TRY${5 + i}` : `EX-ARR-${i + 1}`,
          amount: kind === 'receiving' ? round2(4 * fees.perCarton) : each,
          ...(kind === 'receiving' ? { units: 4 } : {}),
        }));
        return { data: { week: w, kind, currency, items, total: line.count } };
      }
      if (path === '/v1/sbg/pricing/near') {
        const pins = [0.9, 1, 1.1, 1.25].map((m, i) => ({ id: `mdp_near_${i + 1}`, label: t('mdp.practice.world.nearHub', { n: i + 1 }), price: round2(fees.sort * m), km: [3, 6, 9, 14][i] }));
        const prices = pins.map((p) => p.price).sort((a, b) => a - b);
        return { data: { benchmark: { count: pins.length, median: round2((prices[1] + prices[2]) / 2), p25: prices[0], p75: prices[3], min: prices[0], max: prices[3] }, pins, radiusKm: 15, currency } };
      }
      const bag = /^\/v1\/sbg\/totes\/([^/]+)$/.exec(path);
      if (bag) {
        if (same(bag[1], BAG_IN)) return { data: received ? {} : { closedWith: 'seal' } };
        if (same(bag[1], BAG_OUT) && !loaded) return { data: { closedWith: 'seal' } };
        return refuse(404, 'NOT_FOUND', t('mdp.practice.world.noBag'));
      }
      if (path === '/v1/sbg/notifications/inbox') return { data: { items: [], unread: 0, total: 0 } };
      // A file for a label printer is made on a real floor only.
      if (path.endsWith('.zpl')) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
      return null;
    }

    if (method === 'POST' || method === 'PATCH') {
      if (path === '/v1/sbg/media') return { status: 201, data: { mediaId: 'practice-photo' } };

      if (path === `${hubPath}/drop-bag`) {
        if (!same(body.code, BAG_IN)) return refuse(404, 'NOT_FOUND', t('mdp.practice.world.noBag'));
        if (received) return refuse(409, 'INVALID_STATE', t('mdp.practice.world.dropped'));
        const receipt = (body.receipt ?? {}) as { sealNumber?: string; asClosed?: boolean };
        if (receipt.asClosed === false) return refuse(409, 'TAMPER_REPORT_FIRST', t('mdp.practice.world.reportFirst'));
        if (!same(receipt.sealNumber, BAG_IN_SEAL)) {
          // Counted as the server counts them. A real bag is held at the third in a row; the example bag is never held, so the
          // round can go on: the strip says what the third would have done.
          wrongSeals += 1;
          return refuse(409, 'SEAL_MISMATCH', t('mdp.practice.world.sealWrong'), { field: 'receipt.sealNumber', wrong: wrongSeals, holdsAt: HOLDS_AT });
        }
        received = true;
        return { status: 201, data: { mdpId: PRACTICE_HUB_ID, emptied: [PARCEL_SORT, PARCEL_WEIGH] } };
      }

      if (path === `${hubPath}/sort`) {
        const id = String(body.parcelId ?? '').toUpperCase();
        if (!waiting().includes(id)) return refuse(404, 'NOT_FOUND', t('mdp.practice.world.notHere'));
        sorted.add(id);
        return { status: 201, data: { parcelId: id, nextDestination: shopNext, toteCode: BAG_SORT, toteId: 'tote_try3', fillPct: Math.min(100, sorted.size * 20) } };
      }

      const weigh = /^\/v1\/sbg\/mdps\/[^/]+\/parcels\/([^/]+)\/weight$/.exec(path);
      if (weigh) {
        const id = weigh[1].toUpperCase();
        if (!received || (id !== PARCEL_SORT && id !== PARCEL_WEIGH)) return refuse(404, 'NOT_FOUND', t('mdp.practice.world.notHere'));
        const kg = Number(body.kg);
        return { status: 201, data: { parcelId: id, foundKg: kg, saidKg: SAID_KG, differs: Math.abs(kg - SAID_KG) > 0.1 } };
      }

      const abroadAct = /^\/v1\/sbg\/mdps\/[^/]+\/abroad\/([^/]+)\/(receive|customs)$/.exec(path);
      if (abroadAct && same(abroadAct[1], PARCEL_ABROAD)) {
        if (abroadAct[2] === 'receive' && abroad === 'coming') {
          abroad = 'customs';
          return { status: 201, data: {} };
        }
        if (abroadAct[2] === 'customs' && abroad === 'customs' && body.outcome === 'released') {
          abroad = 'released';
          return { status: 201, data: {} };
        }
        // Held by customs: what is asked to be paid, and its reference, is a real parcel's. Not part of this round.
        return null;
      }

      if (path === '/v1/sbg/fleet/badges/read') {
        if (!same(body.driverBadgeId, BADGE)) return refuse(404, 'NOT_FOUND', t('mdp.practice.world.badgeUnknown'));
        const photo = examplePicture([t('mdp.practice.world.photo')], t('mdp.practice.world.photo'), { person: true, width: 160, height: 200 });
        return { data: { badgeId: BADGE_ID, name: t('mdp.practice.world.driver'), plate: 'EX 123', photo: asDataUrl(photo) } };
      }

      const load = /^\/v1\/sbg\/totes\/([^/]+)\/load$/.exec(path);
      if (load) {
        if (!same(load[1], BAG_OUT) || loaded) return refuse(404, 'NOT_FOUND', t('mdp.practice.world.noBag'));
        if (!same(body.driverBadgeId, BADGE)) return refuse(404, 'NOT_FOUND', t('mdp.practice.world.badgeUnknown'));
        loaded = true;
        const moved = ['TRY201', 'TRY202', 'TRY203'];
        return { status: 201, data: { tote: { toteId: 'tote_try2', code: BAG_OUT, status: 'in_transit', locationId: PRACTICE_HUB_ID, destinationNodeId: nextHub.id, destinationLabel: nextHub.label, parcels: moved, unitsUsed: 6, weightKg: 9, closedWith: 'seal' }, moved } };
      }

      if (path === `${hubPath}/pricing` && method === 'PATCH') {
        const price = Number(body.price);
        const passOn = body.passOnFee === undefined ? fee.passOn : Number(body.passOnFee);
        if (!(price >= 0) || !(passOn >= 0)) return refuse(400, 'VALIDATION', t('mdp.practice.world.feeNumber'));
        // Up to the ceiling a fee is the hub's at once; above it, it waits for SeeBuyGet staff and the fee as it was stands.
        const sortWaits = price > fees.ceiling;
        const passOnWaits = passOn > fees.passOnCeiling;
        fee = { sort: sortWaits ? fee.sort : price, passOn: passOnWaits ? fee.passOn : passOn };
        feeAsked = sortWaits || passOnWaits ? { ...(sortWaits ? { pricePerParcel: price } : {}), ...(passOnWaits ? { passOnFee: passOn } : {}), at: exampleAt(0) } : undefined;
        return { data: hub() };
      }

      const take = /^\/v1\/sbg\/mdps\/[^/]+\/arrivals\/([^/]+)\/receive$/.exec(path);
      if (take && take[1] === ARRIVAL) {
        const units = Math.round(Number(body.units));
        if (!(units >= 1)) return refuse(400, 'VALIDATION', t('mdp.practice.world.unitsNumber'));
        // More than booked: a real store pays for the others first. The example store booked four, and four came.
        if (units > ARRIVAL_UNITS) return refuse(409, 'INVALID_STATE', t('mdp.practice.world.moreUnits', { units: ARRIVAL_UNITS }));
        arrivalUnits = units;
        return { status: 201, data: arrival() };
      }

      if (path.endsWith('/ping')) return { data: {} };
    }
    return null;
  };
}

/** The Hub app's lessons, by name. Both run in the same example hub. */
export function hubLesson(_lesson: string, asked: URLSearchParams): PracticeLesson {
  return { answer: hubWorld(asked), notPart: () => t('learn.practice.notPart') };
}
