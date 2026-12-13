import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n'; // English is the base catalog, so the real `t` yields the English literals
import {
  claimSentWords,
  unsentPapersOf,
  takeInTermsNotice,
  termsBlock,
  termsNeedTelling,
  putAwayAloud,
  putAwayList,
  BODY_HINTS,
  EMPTY_ACCEPT,
  EXCLUDABLE_BODIES,
  handoverRoute,
  VOID_WINDOW_MS,
  acceptMissing,
  bodyHintValue,
  bookFreightMissing,
  dangerousGoodsValue,
  canAccept,
  chooseBodyHint,
  consignmentProgress,
  destinationZones,
  DRIVER_ISSUE_LABELS,
  DURABLE_NATURES,
  excludedBodiesValue,
  gateNotice,
  PACKAGING_OPTIONS,
  packagingValue,
  gridDims,
  parseBudget,
  plannedPickupIso,
  handoverSummary,
  homeSummary,
  isVoidable,
  money,
  otpValid,
  parseDims,
  pointDistance,
  priceBand,
  releaseStage,
  roundMoney,
  selectablePoints,
  sizeMeta,
  papersReady,
  papersStep,
  papersWaitFor,
  setUpLeft,
  setUpOpens,
  toggleExcludedBody,
  voidCountdownLabel,
  voidRemainingMs,
  voidableParcels,
  bookedWithNoSignal,
  walkUpOffered,
  storeWeighed,
  type AcceptForm,
} from './logic';
import type { AgentView, Benchmark, CorridorRow, GateView, NetworkPoint, ParcelView } from './types';

const agent = (over: Partial<AgentView> = {}): AgentView => ({
  agentId: 'ag_1',
  did: 'did:glos:agent:1',
  shopName: 'Mama Njeri',
  zone: 'Z-A',
  openState: 'open',
  pricePerParcel: 1.5,
  status: 'ACTIVE',
  balance: 20,
  ...over,
});

const gate = (over: Partial<GateView> = {}): GateView => ({ ok: true, balance: 20, ...over });

describe('gateNotice', () => {
  it('is silent while the gate is open', () => {
    expect(gateNotice(agent(), gate(), t)).toBeNull();
  });

  it('a locked account outranks a thin wallet', () => {
    const n = gateNotice(agent({ status: 'LOCKED' }), gate({ ok: false, code: 'AGENT_LOCKED', balance: -3 }), t);
    expect(n?.tone).toBe('danger');
    expect(n?.title).toBe('Account locked');
  });

  it('a shop held over its national ID is told so — never to top up, which would open nothing', () => {
    // Said even on a shop the float has locked as well: the hold is the one that topping up cannot lift.
    const n = gateNotice(agent({ status: 'LOCKED' }), gate({ ok: false, code: 'ID_HELD', balance: -3, shortfall: 8 }), t);
    expect(n?.tone).toBe('danger');
    expect(n?.title).toBe('No new parcel can be started here for now');
    expect(n?.detail).toContain('put the number of your own ID card on record');
    expect(n?.detail).toContain('already booked to be handed in here');
    expect(n?.detail).toContain('go on as usual');
    expect(n?.detail).not.toMatch(/top up/i);
  });

  it('a shop stopped by SeeBuyGet staff is told why in their words — never who, never to top up; a hub’s counter is pointed to its hub', () => {
    // 2026-12-09 — the owner's S3. Said even on a shop the float has locked as well: topping up would not lift a stop.
    const n = gateNotice(agent({ status: 'LOCKED', stoppedByStaff: { reason: 'Codes were not checked', at: '2026-12-09T08:00:00.000Z' } }), gate({ ok: false, code: 'SHOP_STOPPED', balance: -3, shortfall: 8 }), t);
    expect(n?.tone).toBe('danger');
    expect(n?.title).toBe(t('agent.logic.gateStoppedTitle'));
    expect(n?.detail).toBe(t('agent.logic.gateStoppedDetail', { reason: 'Codes were not checked' }));
    expect(n?.detail).not.toMatch(/top up/i);
    const counter = gateNotice(agent(), gate({ ok: false, code: 'SHOP_STOPPED' }), t);
    expect(counter?.detail).toBe(t('agent.logic.gateHubStoppedDetail'));
    expect(counter?.detail).not.toMatch(/top up/i);
  });

  it('a hub’s counter stopped with its hub says the hub’s reason in the very words a walk-up there is refused with (S12)', () => {
    // 2026-12-09 (w2-shop S12) — one message in both places: the server sends the refusal's own sentence as `stopSaid`.
    const said = 'Bags are not taken in at Ruiru hub’s counter while SeeBuyGet staff have stopped Ruiru hub: Scales not checked. Checked again.';
    const counter = gateNotice(agent(), gate({ ok: false, code: 'SHOP_STOPPED', stopSaid: said, stoppedHub: 'Ruiru hub' }), t);
    expect(counter?.tone).toBe('danger');
    expect(counter?.detail).toBe(said);
    // The shop's own stop keeps its own sentence, which names the reason staff gave.
    const own = gateNotice(agent({ stoppedByStaff: { reason: 'Codes were not checked', at: '2026-12-09T08:00:00.000Z' } }), gate({ ok: false, code: 'SHOP_STOPPED', stopSaid: said }), t);
    expect(own?.detail).toBe(t('agent.logic.gateStoppedDetail', { reason: 'Codes were not checked' }));
    // A blank one falls back to pointing at the hub — never an empty notice.
    expect(gateNotice(agent(), gate({ ok: false, code: 'SHOP_STOPPED', stopSaid: '  ' }), t)?.detail).toBe(t('agent.logic.gateHubStoppedDetail'));
  });

  it('a thin wallet names the exact top-up needed', () => {
    const n = gateNotice(agent(), gate({ ok: false, code: 'WALLET_INSUFFICIENT', balance: 0.4, shortfall: 4.6 }), t);
    expect(n?.tone).toBe('warn');
    expect(n?.detail).toContain('4.60');
  });

  it('names the money the top-up is needed in — the shop’s company’s, as the gate says', () => {
    const n = gateNotice(agent(), gate({ ok: false, code: 'WALLET_INSUFFICIENT', balance: 0.4, shortfall: 4.6, currency: 'ETB' }), t);
    expect(n?.detail).toContain('ETB\u00a04.60');
  });

  it('a shop signed up before its country opened is told so — as the day to wait for, never to top up', () => {
    const n = gateNotice(agent({ status: 'ACTIVE' }), gate({ ok: false, code: 'COUNTRY_NOT_OPEN', balance: 0 }), t);
    expect(n?.tone).toBe('info');
    expect(n?.title).toBe('SeeBuyGet is not open in your country yet');
    expect(n?.detail).toContain('Parcels start the day SeeBuyGet opens here');
    expect(n?.detail).not.toMatch(/top up/i);
    expect(homeSummary(agent({ status: 'ACTIVE' }), gate({ ok: false, code: 'COUNTRY_NOT_OPEN', balance: 0 }), t)).toContain('SeeBuyGet is not open in your country yet');
  });

  it('canAccept follows the gate alone', () => {
    expect(canAccept(gate())).toBe(true);
    expect(canAccept(gate({ ok: false }))).toBe(false);
    expect(canAccept(null)).toBe(false);
  });
});

describe('papersStep — where a shop stands before it can take a parcel, and whose move it is', () => {
  it('a shop that has sent nothing is the one to act: it sends its papers', () => {
    expect(papersStep({ status: 'DRAFT' })).toEqual({ kind: 'send' });
  });
  it('a shop whose papers came back is shown why, and sends them again', () => {
    expect(papersStep({ status: 'DRAFT', kycRejection: { reason: 'The licence is out of date' } })).toEqual({ kind: 'send', refusedWhy: 'The licence is out of date' });
    // It is quoted inside a sentence: the full stop its writer ended on is not carried into the quotation.
    expect(papersStep({ status: 'DRAFT', kycRejection: { reason: 'The licence is out of date. ' } })).toEqual({ kind: 'send', refusedWhy: 'The licence is out of date' });
    // A reason of nothing but spaces is not a reason to show.
    expect(papersStep({ status: 'DRAFT', kycRejection: { reason: '   ' } })).toEqual({ kind: 'send' });
  });
  it('papers with staff are staff’s move: nothing for the shop to send, least of all twice', () => {
    expect(papersStep({ status: 'KYC_PENDING' })).toEqual({ kind: 'with_staff' });
    // The reason for an earlier refusal is not carried into a second look.
    expect(papersStep({ status: 'KYC_PENDING', kycRejection: { reason: 'old' } })).toEqual({ kind: 'with_staff' });
  });
  it('an approved shop is told it is approved, and that the next step is its own again: paying in', () => {
    expect(papersStep({ status: 'APPROVED_UNFUNDED' })).toEqual({ kind: 'pay_in' });
  });
  it('a shop that is through, locked for money, or not read yet gets nothing here', () => {
    expect(papersStep({ status: 'ACTIVE' })).toBeNull();
    expect(papersStep({ status: 'LOCKED' })).toBeNull(); // locked is the gate's story
    expect(papersStep(null)).toBeNull();
    expect(papersStep(undefined)).toBeNull();
  });
});

describe('setUpLeft / papersWaitFor — what a shop has still to set (w2-shop)', () => {
  it('lists pin, hours and shelf in one order, whatever order the server sent', () => {
    expect(setUpLeft({ setUpLeft: ['shelf', 'pin', 'hours'] })).toEqual(['pin', 'hours', 'shelf']);
    expect(setUpLeft({ setUpLeft: ['hours'] })).toEqual(['hours']);
    expect(setUpLeft({ setUpLeft: [] })).toEqual([]);
    expect(setUpLeft({})).toEqual([]);
    expect(setUpLeft(null)).toEqual([]);
  });

  it('the papers wait for the hours and the shelf — never for the pin, which the address already placed', () => {
    expect(papersWaitFor({ setUpLeft: ['pin', 'hours', 'shelf'] })).toEqual(['hours', 'shelf']);
    expect(papersWaitFor({ setUpLeft: ['pin'] })).toEqual([]);
    expect(papersWaitFor({ setUpLeft: ['shelf'] })).toEqual(['shelf']);
  });

  it('each opens where it is set, in one tap: the pin the map, the hours their sheet, the shelf its screen', () => {
    expect(setUpOpens('pin')).toEqual({ sheet: 'location' });
    expect(setUpOpens('hours')).toEqual({ sheet: 'hours' });
    expect(setUpOpens('shelf')).toEqual({ screen: 'shelf' });
  });
});

describe('gateNotice — a shop that is not approved yet is not “locked”', () => {
  const lockedGate = { ok: false, code: 'AGENT_LOCKED', balance: 0, shortfall: 0 } as never;
  it('says nothing about money while the papers are still the next step, or being read, or just approved', () => {
    for (const status of ['DRAFT', 'KYC_PENDING', 'APPROVED_UNFUNDED'] as const) expect(gateNotice({ status }, lockedGate, t)).toBeNull();
  });
  it('still tells a shop that WAS open, and ran out, that it is locked', () => {
    expect(gateNotice({ status: 'LOCKED' }, lockedGate, t)).toMatchObject({ tone: 'danger' });
    expect(gateNotice({ status: 'ACTIVE' }, lockedGate, t)).toMatchObject({ tone: 'danger' });
  });
  it('and a shop held over its ID is told that, whatever else is true of it', () => {
    expect(gateNotice({ status: 'DRAFT' }, { ok: false, code: 'ID_HELD' } as never, t)).toMatchObject({ tone: 'danger' });
  });
});

describe('papersReady — nothing is sent until all three are there', () => {
  it('needs the ID, the licence and the shop’s photograph', () => {
    expect(papersReady({ idCopy: 'med_1', licence: 'med_2', shopFront: 'med_3' })).toBe(true);
    for (const missing of ['idCopy', 'licence', 'shopFront'] as const) expect(papersReady({ idCopy: 'med_1', licence: 'med_2', shopFront: 'med_3', [missing]: '' })).toBe(false);
  });
});

describe('destinationZones', () => {
  const corridors: CorridorRow[] = [
    { corridorId: 'c1', name: 'A→B', originZone: 'Z-A', destZone: 'Z-B', status: 'active' },
    { corridorId: 'c2', name: 'A→C', originZone: 'Z-A', destZone: 'Z-C', status: 'active' },
    { corridorId: 'c3', name: 'B→A', originZone: 'Z-B', destZone: 'Z-A', status: 'active' },
    { corridorId: 'c4', name: 'A→D', originZone: 'Z-A', destZone: 'Z-D', status: 'paused' },
    { corridorId: 'c5', name: 'A→B dup', originZone: 'Z-A', destZone: 'Z-B', status: 'active' },
  ];

  it('keeps only active corridors leaving my zone, deduplicated', () => {
    expect(destinationZones(corridors, 'Z-A')).toEqual(['Z-B', 'Z-C']);
  });

  it('is empty without corridors or a zone', () => {
    expect(destinationZones(null, 'Z-A')).toEqual([]);
    expect(destinationZones(corridors, undefined)).toEqual([]);
  });
});

describe('acceptMissing', () => {
  const dims = { l: '30', w: '20', h: '10', kg: '1.6' };
  it('walks the redesigned counter flow in order: sticker → measure → destination → photo → the goods we never carry', () => {
    expect(acceptMissing(EMPTY_ACCEPT, t)).toContain('sticker');
    expect(acceptMissing({ ...EMPTY_ACCEPT, parcelId: 'P-1' }, t)).toContain('Measure');
    expect(acceptMissing({ ...EMPTY_ACCEPT, parcelId: 'P-1', dims }, t)).toContain('going');
    expect(acceptMissing({ ...EMPTY_ACCEPT, parcelId: 'P-1', dims, destPudoDid: 'did:agent:b', destZone: 'Z-B' }, t)).toContain('photo');
    expect(acceptMissing({ ...EMPTY_ACCEPT, parcelId: 'P-1', dims, destPudoDid: 'did:agent:b', destZone: 'Z-B', photoRef: 'p.jpg' }, t)).toBe(t('agent.logic.acceptForbidden'));
    expect(acceptMissing({ ...EMPTY_ACCEPT, parcelId: 'P-1', dims, destPudoDid: 'did:agent:b', destZone: 'Z-B', photoRef: 'p.jpg', nothingForbidden: true }, t)).toBeNull();
  });

  it('an incomplete or sub-1mm measurement still blocks', () => {
    expect(acceptMissing({ ...EMPTY_ACCEPT, parcelId: 'P-1', dims: { l: '30', w: '20', h: '', kg: '1' }, destPudoDid: 'x', photoRef: 'p.jpg' }, t)).toContain('Measure');
    expect(acceptMissing({ ...EMPTY_ACCEPT, parcelId: 'P-1', dims: { l: '30', w: '20', h: '0.05', kg: '1' }, destPudoDid: 'x', photoRef: 'p.jpg' }, t)).toContain('Measure');
  });
});

describe('intake measure + destination helpers', () => {
  it('parseDims accepts a thin item + a decimal comma, down to the 1 mm floor', () => {
    expect(parseDims({ l: '30', w: '20', h: '10', kg: '1.6' })).toEqual({ l: 30, w: 20, h: 10, kg: 1.6 });
    expect(parseDims({ l: '21', w: '10', h: '0,5', kg: '0,02' })).toEqual({ l: 21, w: 10, h: 0.5, kg: 0.02 }); // comma + thin
    expect(parseDims({ l: '-30', w: '20', h: '10', kg: '1' })).toBeNull(); // a truthy negative must NOT slip through
    expect(parseDims({ l: '30', w: '20', h: '0.05', kg: '1' })).toBeNull(); // below the floor
  });

  it('sizeMeta gives a derived tier its plain words', () => {
    expect(sizeMeta('M', t).label).toBe('Medium');
    expect(sizeMeta('HEAVY', t).hint).toBe('Over 20 kg');
  });

  const pt = (over: Partial<NetworkPoint>): NetworkPoint => ({ did: 'd', shopName: 'Shop', zone: 'Z-A', openState: 'open', pricePerParcel: 1, ...over });

  it('selectablePoints excludes the accepting shop, puts open first, then nearest (with a ref) else A→Z', () => {
    const near = { lat: -1.3, lng: 36.84 };
    const pts = [
      pt({ did: 'far', shopName: 'Far', location: { lat: -1.2, lng: 36.7 } }),
      pt({ did: 'closed', shopName: 'AClosed', openState: 'closed', location: { lat: -1.301, lng: 36.841 } }),
      pt({ did: 'close', shopName: 'Close', location: { lat: -1.301, lng: 36.841 } }),
      pt({ did: 'self', shopName: 'MyOwnShop', location: { lat: -1.3, lng: 36.84 } }),
    ];
    // 'self' is the accepting shop → excluded even though it is the nearest of all.
    expect(selectablePoints(pts, 'self', near).map((p) => p.did)).toEqual(['close', 'far', 'closed']);
    expect(selectablePoints(pts, 'self').map((p) => p.shopName)).toEqual(['Close', 'Far', 'AClosed']); // no ref → open A→Z, then closed
    expect(pointDistance(pts[2], near)).toContain('away');
    expect(pointDistance(pt({ location: undefined }), near)).toBeNull();
  });
});

describe('book freight (F2)', () => {
  const dims = { l: '120', w: '100', h: '100', kg: '200' };
  const now = Date.parse('2026-08-10T12:00:00Z');

  it('parseBudget takes a positive amount (comma ok) and rejects zero / negative / blank', () => {
    expect(parseBudget('40')).toBe(40);
    expect(parseBudget('12,5')).toBe(12.5); // decimal comma
    expect(parseBudget('0')).toBeNull();
    expect(parseBudget('-5')).toBeNull();
    expect(parseBudget('')).toBeNull();
    expect(parseBudget('abc')).toBeNull();
  });

  it('plannedPickupIso converts a datetime-local to an ISO instant with an offset, only when planned', () => {
    expect(plannedPickupIso({ freightWhen: 'now', freightDate: '2026-08-11T09:00' })).toBeUndefined();
    expect(plannedPickupIso({ freightWhen: 'planned', freightDate: '' })).toBeUndefined();
    expect(plannedPickupIso({ freightWhen: 'planned', freightDate: 'not-a-date' })).toBeUndefined();
    const iso = plannedPickupIso({ freightWhen: 'planned', freightDate: '2026-08-11T09:00' });
    expect(iso).toMatch(/Z$/); // canonical UTC (an offset the server's @Matches guard accepts)
    expect(Number.isNaN(Date.parse(iso!))).toBe(false);
  });

  it('bookFreightMissing gates dims, destination, a positive cash cap, packaging, and a future planned date', () => {
    const base = { ...EMPTY_ACCEPT, dims, destPudoDid: 'did:agent:b', budgetCap: '40', packaging: 'bagged' as const };
    expect(bookFreightMissing({ ...EMPTY_ACCEPT }, now, t)).toContain('Measure');
    expect(bookFreightMissing({ ...EMPTY_ACCEPT, dims }, now, t)).toContain('going');
    expect(bookFreightMissing({ ...EMPTY_ACCEPT, dims, destPudoDid: 'did:agent:b' }, now, t)).toContain('cash budget');
    expect(bookFreightMissing({ ...base, budgetCap: '0' }, now, t)).toContain('cash budget'); // a zero cap is no cap
    // FB5 — packaging is REQUIRED, unlike the body hint. Unanswered, the server would fall back to the
    // deployment default and stamp a body from it, turning a question nobody asked into a recorded fact.
    expect(bookFreightMissing({ ...base, packaging: '' }, now, t)).toContain('packed');
    // A ship-now booking with all fields is complete (no sticker, no photo — freight isn't shelved).
    expect(bookFreightMissing({ ...base, freightWhen: 'now' }, now, t)).toBeNull();
    // Planned needs a real, FUTURE date.
    expect(bookFreightMissing({ ...base, freightWhen: 'planned', freightDate: '' }, now, t)).toContain('planned pickup date');
    expect(bookFreightMissing({ ...base, freightWhen: 'planned', freightDate: '2026-08-09T09:00' }, now, t)).toContain('future'); // a past date
    expect(bookFreightMissing({ ...base, freightWhen: 'planned', freightDate: '2026-08-20T09:00' }, now, t)).toBeNull();
  });

  it('the gaps check: goods declared dangerous are booked only with their UN number, name and class; hazardous dust is not asked', () => {
    const base = { ...EMPTY_ACCEPT, dims, destPudoDid: 'did:agent:b', budgetCap: '40', packaging: 'bagged' as const, freightWhen: 'now' as const };
    expect(bookFreightMissing({ ...base, natureCode: 'HAZ-FLAM' }, now, t)).toBe(t('agent.logic.freightDangerous'));
    expect(bookFreightMissing({ ...base, natureCode: 'HAZ-FLAM', dgUn: '1075', dgName: 'Petroleum gases, liquefied', dgClass: '2.1' }, now, t)).toBeNull();
    expect(dangerousGoodsValue({ dgUn: 'un 1075', dgName: ' LPG ', dgClass: '2.1', dgGroup: '' })).toEqual({ unNumber: 'UN1075', properShippingName: 'LPG', hazardClass: '2.1' });
    expect(dangerousGoodsValue({ dgUn: '107', dgName: 'LPG', dgClass: '2.1', dgGroup: '' })).toBeUndefined();
    expect(bookFreightMissing({ ...base, natureCode: 'HAZ-DUST' }, now, t)).toBeNull();
  });
});

describe('how the load is packed (FB5)', () => {
  it('treats "Choose…" as an ABSENT answer, not an empty one', () => {
    // Same rule as the body hint: sending '' would post a packaging nobody named. The difference is that
    // this form refuses to submit until it IS named, because the fallback here is not "no opinion recorded"
    // — it is the deployment default silently deciding the body and the handling kit.
    expect(packagingValue('')).toBeUndefined();
    expect(packagingValue('bagged')).toBe('bagged');
    expect(packagingValue('loose')).toBe('loose');
  });

  it('starts a fresh booking with nothing assumed', () => {
    expect(EMPTY_ACCEPT.packaging).toBe('');
  });

  it('offers every packaging the API accepts, headed by the unanswered one', () => {
    // Unlike the body picker this list is NOT trimmed: each of these lifts and secures differently, and a
    // clerk can tell them apart by sight — there is no expertise here for a short list to protect them from.
    expect(PACKAGING_OPTIONS[0].value).toBe('');
    expect(PACKAGING_OPTIONS.slice(1).map((p) => p.value)).toEqual(['bagged', 'palletised', 'loose', 'drummed', 'baled', 'ibc', 'piece']);
  });
});

describe('consolidation lots (F3)', () => {
  it('DURABLE_NATURES excludes perishables (fresh/frozen) but keeps dry goods', () => {
    expect(DURABLE_NATURES).not.toContain('FOP'); // perishable → books freight directly, never consolidates
    expect(DURABLE_NATURES).toContain('FOD'); // dry food is durable
  });

  it('consignmentProgress reports accumulated vs target, clamped to 0–100%', () => {
    expect(consignmentProgress({ weightKg: 900, targetKg: 1000 })).toEqual({ pct: 90, label: '900 / 1000 kg' });
    expect(consignmentProgress({ weightKg: 1200, targetKg: 1000 }).pct).toBe(100); // an over-full lot clamps at 100
    expect(consignmentProgress({ weightKg: 0, targetKg: 0 }).pct).toBe(0); // no divide-by-zero
  });

});

describe('driver ratings (REP2)', () => {
  it('DRIVER_ISSUE_LABELS covers the movement-leg failings with plain words', () => {
    const keys = DRIVER_ISSUE_LABELS.map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(['LATE_PICKUP', 'KEPT_OVERNIGHT', 'AFTER_HOURS', 'EQUIPMENT_FAILURE']));
    expect(DRIVER_ISSUE_LABELS.every((i) => t(i.labelKey).length > 0)).toBe(true);
  });
});

describe('releaseStage', () => {
  it('maps parcel status to the release step', () => {
    expect(releaseStage('On_Bus')).toBe('arrive');
    expect(releaseStage('Ready_For_Pickup')).toBe('otp');
    // If this ever returns 'blocked' the counter has become a way of refusing somebody their own parcel
    // for being late, which is the exact opposite of what the status exists to do.
    expect(releaseStage('Unclaimed')).toBe('otp');
    expect(releaseStage('Delivered')).toBe('rate');
    expect(releaseStage('At_MDP')).toBe('blocked');
    expect(releaseStage('Voided')).toBe('blocked');
  });
});

describe('otpValid', () => {
  it('accepts exactly four digits', () => {
    expect(otpValid('0042')).toBe(true);
    expect(otpValid(' 1234 ')).toBe(true);
    expect(otpValid('123')).toBe(false);
    expect(otpValid('12345')).toBe(false);
    expect(otpValid('12a4')).toBe(false);
  });
});

describe('priceBand', () => {
  const bm: Benchmark = { count: 8, median: 2, p25: 1.5, p75: 2.5, min: 1, max: 3 };

  it('needs a usable benchmark', () => {
    expect(priceBand(1.5, null, t, 'KES')).toBeNull();
    expect(priceBand(1.5, { ...bm, count: 0 }, t, 'KES')).toBeNull();
  });

  it('is not shown at all without the money the shops were compared in', () => {
    // A median that cannot say its money is a number about nothing — and the button beside it would set a price to it.
    expect(priceBand(1.5, bm, t)).toBeNull();
  });

  it('says every price in that money', () => {
    const b = priceBand(2.5, bm, t, 'ETB');
    expect(b?.detail).toBe('Your price ETB\u00a02.50 per parcel. Nearby shops charge ETB\u00a02.00 (ETB\u00a01.00–ETB\u00a03.00 across 8 shops).');
    expect(b?.matchLabel).toBe('Match ETB\u00a02.00');
  });

  it('reads above / below / at with a ±1% dead zone', () => {
    expect(priceBand(2.5, bm, t, 'KES')?.headline).toContain('25% more');
    expect(priceBand(1.5, bm, t, 'KES')?.headline).toContain('25% less');
    expect(priceBand(2.01, bm, t, 'KES')?.showMatch).toBe(false);
  });

  it('the match price is money-rounded exactly as it will be PATCHed', () => {
    const b = priceBand(3, { ...bm, median: 1.999 }, t, 'KES');
    expect(b?.matchPrice).toBe(2);
    expect(roundMoney(1.006)).toBe(1.01);
    expect(roundMoney(2.994)).toBe(2.99);
  });
});

describe('speaking', () => {
  it('money always carries two decimals', () => {
    expect(money(5, undefined)).toBe('5.00');
    expect(money(undefined, undefined)).toBe('0.00');
  });

  it('money says which money where the server named one', () => {
    expect(money(5, 'KES')).toBe('KES\u00a05.00');
    expect(money(1234.5, 'ETB')).toBe('ETB\u00a01,234.50');
  });

  it('home summary reads the gate and the closed state', () => {
    expect(homeSummary(agent({ balance: 12.5, openState: 'closed' }), gate({ ok: false }), t)).toBe(
      'Wallet balance 12.50. Top up to accept parcels. Your shop is marked closed.',
    );
    expect(homeSummary(agent({ balance: 12.5, currency: 'UGX' }), gate(), t)).toMatch(/^Wallet balance UGX\u00a012\.50\./);
  });

  it('handover summary counts the waiting and the chosen', () => {
    expect(handoverSummary(0, 0, 0, t)).toContain('No parcels');
    expect(handoverSummary(3, 2, 0, t)).toContain('3 parcels');
  });

  it('handover summary speaks the parcels still owed to the bus after the gate refuses (S25)', () => {
    const said = handoverSummary(3, 1, 2, t);
    expect(said).toContain('2 for this bus are still waiting');
    expect(said).toContain('leave them behind');
    // No missed → the plain "scan each parcel, then hand over" prompt, never the short-ship wording.
    expect(handoverSummary(3, 3, 0, t)).toContain('Scan each parcel on the list onto the bus');
    expect(handoverSummary(3, 3, 0, t)).not.toContain('still waiting');
  });
});

describe('void / reverse logistics', () => {
  const NOW = Date.parse('2026-07-23T10:00:00Z');
  const parcel = (over: Partial<ParcelView> = {}): ParcelView => ({
    parcelId: 'P-1',
    size: 'M',
    status: 'At_PUDO',
    destZone: 'Z-B',
    acceptedAt: new Date(NOW - 60_000).toISOString(), // accepted 1 min ago
    ...over,
  });

  it('remaining time counts down inside the window and clamps at zero', () => {
    expect(voidRemainingMs(new Date(NOW).toISOString(), NOW)).toBe(VOID_WINDOW_MS);
    expect(voidRemainingMs(new Date(NOW - 60_000).toISOString(), NOW)).toBe(VOID_WINDOW_MS - 60_000);
    expect(voidRemainingMs(new Date(NOW - 6 * 60_000).toISOString(), NOW)).toBe(0);
    expect(voidRemainingMs(undefined, NOW)).toBe(0);
    expect(voidRemainingMs('not-a-date', NOW)).toBe(0);
  });

  it('only an At_PUDO parcel still inside the window is voidable', () => {
    expect(isVoidable(parcel(), NOW)).toBe(true);
    expect(isVoidable(parcel({ acceptedAt: new Date(NOW - 6 * 60_000).toISOString() }), NOW)).toBe(false);
    expect(isVoidable(parcel({ status: 'On_Bus' }), NOW)).toBe(false);
    expect(isVoidable(parcel({ status: 'Delivered' }), NOW)).toBe(false);
  });

  it('voidableParcels keeps only the eligible, soonest-to-expire first', () => {
    const rows = [
      parcel({ parcelId: 'fresh', acceptedAt: new Date(NOW - 30_000).toISOString() }),
      parcel({ parcelId: 'expiring', acceptedAt: new Date(NOW - 4 * 60_000).toISOString() }),
      parcel({ parcelId: 'gone', acceptedAt: new Date(NOW - 10 * 60_000).toISOString() }),
      parcel({ parcelId: 'onbus', status: 'On_Bus' }),
    ];
    expect(voidableParcels(rows, NOW).map((p) => p.parcelId)).toEqual(['expiring', 'fresh']);
    expect(voidableParcels(null, NOW)).toEqual([]);
  });

  it('the countdown speaks plainly and never shows a bare number', () => {
    expect(voidCountdownLabel(VOID_WINDOW_MS, t)).toBe('5 min left to undo');
    expect(voidCountdownLabel(45_000, t)).toBe('45 sec left to undo');
    expect(voidCountdownLabel(0, t)).toBe('Window closed');
  });
});

describe('shelf', () => {
  it('reads the grid dimensions back from its slots (max row/col), null when empty', () => {
    const slots = [
      { row: 1, col: 1 },
      { row: 3, col: 2 },
      { row: 2, col: 5 },
    ];
    expect(gridDims(slots)).toEqual({ rows: 3, cols: 5 });
    expect(gridDims([])).toBeNull();
    expect(gridDims(undefined)).toBeNull();
  });
});

describe('the counter’s freight facts (FB2c)', () => {
  it('treats "I don’t know" as an ABSENT hint, not an empty one', () => {
    // Sending '' would record a body nobody named, and it would then be counted in the market series as if a
    // clerk had asserted it. The whole value of the hint is that it is only there when someone meant it.
    expect(bodyHintValue('')).toBeUndefined();
    expect(bodyHintValue('flatbed')).toBe('flatbed');
    expect(bodyHintValue('lowboy')).toBe('lowboy');
  });

  it('offers a SHORT list of bodies a shop clerk would recognise', () => {
    // Not the full 25-body catalogue: a picker with twenty-five options invites a confident wrong answer
    // where "I don't know" was the honest one, and a wrong hint is worse than none.
    expect(BODY_HINTS.length).toBeLessThanOrEqual(9);
    expect(BODY_HINTS[0].value).toBe(''); // the honest default comes first
    // Every offered value must be one the API's enum accepts, or the form would post a body it rejects.
    for (const b of BODY_HINTS) expect(['', 'flatbed', 'box', 'curtain_side', 'refrigerated', 'tipper', 'lowboy', 'skeletal']).toContain(b.value);
  });

  it('starts a fresh booking with no opinion and nothing declared indivisible', () => {
    // Both default to the absence of an answer. A form that opened with "cannot be split" ticked would put
    // loads on low-loaders because nobody looked at the checkbox.
    expect(EMPTY_ACCEPT.indivisible).toBe(false);
    expect(EMPTY_ACCEPT.bodyHint).toBe('');
  });
});

describe('the customer’s excluded bodies (FB2d)', () => {
  const form = (over: Partial<AcceptForm> = {}): AcceptForm => ({ ...EMPTY_ACCEPT, ...over });

  it('starts a fresh booking with nothing ruled out, and sends nothing when nothing is', () => {
    // The ordinary walk-up has no exclusions at all. An empty array would post a shipper preference the
    // shipper never expressed — and this one REFUSES claims, so inventing it costs a driver a load.
    expect(EMPTY_ACCEPT.excludedBodies).toEqual([]);
    expect(excludedBodiesValue([])).toBeUndefined();
    expect(excludedBodiesValue(['flatbed'])).toEqual(['flatbed']);
  });

  it('cannot rule out "I don’t know", and offers exactly the bodies the hint picker does', () => {
    expect(EXCLUDABLE_BODIES.map((b) => b.value)).toEqual(BODY_HINTS.slice(1).map((b) => b.value));
    for (const b of EXCLUDABLE_BODIES) expect(b.value).not.toBe('');
  });

  it('toggles one body on and off again', () => {
    const on = toggleExcludedBody(form(), 'flatbed');
    expect(on.excludedBodies).toEqual(['flatbed']);
    expect(toggleExcludedBody(form(on), 'flatbed').excludedBodies).toEqual([]);
  });

  it('posts exclusions in the picker’s order, not the order they were tapped', () => {
    // Two clerks recording the same three refusals must produce the same freight, or the market series
    // counts them as different shapes of demand.
    let f = form();
    for (const b of ['tipper', 'flatbed', 'box'] as const) f = form(toggleExcludedBody(f, b));
    expect(f.excludedBodies).toEqual(['flatbed', 'box', 'tipper']);
  });

  it('lets the NEWEST answer win when the hint and an exclusion collide', () => {
    // A load cannot both be the kind that needs a flatbed and one the customer refuses to put on a flatbed.
    // The person is standing there revising what they said; silently keeping the older word argues with them.
    const excludedAfterHint = toggleExcludedBody(form({ bodyHint: 'flatbed' }), 'flatbed');
    expect(excludedAfterHint).toEqual({ excludedBodies: ['flatbed'], bodyHint: '' });

    const hintAfterExcluded = chooseBodyHint(form({ excludedBodies: ['flatbed', 'box'] }), 'flatbed');
    expect(hintAfterExcluded).toEqual({ excludedBodies: ['box'], bodyHint: 'flatbed' });
  });

  it('leaves an unrelated hint alone when a different body is ruled out', () => {
    expect(toggleExcludedBody(form({ bodyHint: 'lowboy' }), 'flatbed')).toEqual({ excludedBodies: ['flatbed'], bodyHint: 'lowboy' });
    // And clearing the hint back to "I don't know" never disturbs the exclusions.
    expect(chooseBodyHint(form({ excludedBodies: ['flatbed'], bodyHint: 'lowboy' }), '')).toEqual({ excludedBodies: ['flatbed'], bodyHint: '' });
  });
});

/**
 * One counter, and the code decides what happens next.
 *
 * The counter used to be two screens — "Collect an order" and "Hand to a customer" — so a shopkeeper had
 * to work out which kind of customer they were facing before they could serve them. A person holding a
 * code looks identical either way, and the app's first question was one only the SHOPKEEPER could
 * answer, about a parcel they had not found yet.
 *
 * Routing on the SHAPE of the code, not by trying a lookup and falling back, and the two shapes are
 * genuinely different things rather than two spellings of one thing.
 */
describe('handoverRoute', () => {
  it('reads an order code, which identifies a parcel by itself', () => {
    // COL- plus 8 hex is unique across the network, so it can BE the search.
    expect(handoverRoute('COL-3F9A2B71')).toBe('order');
    expect(handoverRoute('  col-3f9a2b71  ')).toBe('order'); // typed in lower case, with thumbs
  });

  it('reads a peer-send code, which identifies nothing', () => {
    // Four digits is 9000 possibilities against a shelf of nine parcels. It is a second factor checked
    // against a parcel already in hand — which is why that path still asks for the label afterwards.
    expect(handoverRoute('4821')).toBe('peer');
  });

  it('calls anything else unknown rather than guessing', () => {
    // A mistyped order code sent to a lookup comes back "no parcel for that code", which reads as the
    // parcel being missing — and sends a shopkeeper to search a shelf for something never lost.
    expect(handoverRoute('COL3F9A2B71')).toBe('unknown'); // missing the dash
    expect(handoverRoute('482')).toBe('unknown'); // one digit short
    expect(handoverRoute('48210')).toBe('unknown'); // one too many
    expect(handoverRoute('PUD-12')).toBe('unknown'); // a parcel sticker is not a customer's code
    expect(handoverRoute('')).toBe('unknown');
  });
});

describe('where each parcel out of a bag goes', () => {
  it('lists slot by slot in the order a shelf is walked: column by column, top row first', () => {
    const list = putAwayList([
      { parcelId: 'P-3', slot: 'Amber-1' },
      { parcelId: 'P-1', slot: 'Red-2' },
      { parcelId: 'P-2', slot: 'Red-1' },
      { parcelId: 'P-4', slot: 'Orange-10' },
      { parcelId: 'P-5', slot: 'Orange-2' },
    ]);
    expect(list.map((row) => row.slot)).toEqual(['Red-1', 'Red-2', 'Orange-2', 'Orange-10', 'Amber-1']);
    expect(list[0]).toEqual({ slot: 'Red-1', parcelIds: ['P-2'] });
  });

  it('puts small parcels that share a slot on one line, and drops none of them', () => {
    const list = putAwayList([
      { parcelId: 'L-1', slot: 'Red-1' },
      { parcelId: 'P-9', slot: 'Orange-1' },
      { parcelId: 'L-2', slot: 'Red-1' },
    ]);
    expect(list).toEqual([
      { slot: 'Red-1', parcelIds: ['L-1', 'L-2'] },
      { slot: 'Orange-1', parcelIds: ['P-9'] },
    ]);
  });

  it('is empty for a bag that named no slots, and leaves out a parcel given none', () => {
    expect(putAwayList([])).toEqual([]);
    expect(putAwayList([{ parcelId: 'P-1', slot: '' }])).toEqual([]);
  });

  it('reads out every slot and every parcel in it', () => {
    const aloud = putAwayAloud(putAwayList([{ parcelId: 'L-1', slot: 'Red-1' }, { parcelId: 'L-2', slot: 'Red-1' }, { parcelId: 'P-9', slot: 'Orange-1' }]), t);
    expect(aloud).toBe('Put each parcel in its slot. Red 1, A 1: L-1, L-2. Orange 1, B 1: P-9.');
  });
});

describe('what the counter says before it takes a parcel that nothing covers', () => {
  const terms = (over: Record<string, unknown> = {}) => ({ promise: 'ours', jurisdiction: 'KE', level: 'established', answeredBy: 'SeeBuyGet Kenya Ltd', coverLimit: 0, coverBasis: 'no-stated-limit', currency: 'KES', cashAccepted: true, paidOut: true, ...over }) as never;

  it('says, as a warning, that the company carries it and does not insure it — and what the customer gets instead', () => {
    expect(takeInTermsNotice(terms(), t)).toEqual({
      tone: 'warn',
      icon: 'warning',
      title: 'Carried by SeeBuyGet Kenya Ltd, and not insured by it',
      detail: 'SeeBuyGet Kenya Ltd carries it and records every hand it passes through. It pays no claim itself. If something goes wrong, the customer gets a damage claim report to take to their own insurer.',
    });
    // It no longer promises a decision nobody will make.
    expect(JSON.stringify(takeInTermsNotice(terms(), t))).not.toMatch(/Covered by|case by case/);
  });

  it('still says "covered" where the company has stated cover, with the figure', () => {
    expect(takeInTermsNotice(terms({ coverLimit: 300, coverBasis: 'free-limit' }), t)).toMatchObject({ tone: 'info', title: 'Covered by SeeBuyGet Kenya Ltd', detail: 'If it is lost or damaged in our care, SeeBuyGet Kenya Ltd pays up to 300.00 KES.' });
    expect(takeInTermsNotice(terms({ coverLimit: 6000, coverBasis: 'declared' }), t).detail).toBe('The sender declared its value: SeeBuyGet Kenya Ltd covers it up to 6000.00 KES.');
  });

  it('keeps saying the work is owed but cannot be paid out here, in the same breath', () => {
    expect(takeInTermsNotice(terms({ paidOut: false }), t).detail).toMatch(/pays no claim itself\..* /);
    expect(takeInTermsNotice(terms({ paidOut: false }), t).detail.length).toBeGreaterThan(takeInTermsNotice(terms(), t).detail.length);
  });

  it('makes the shopkeeper say they told the customer, before the goods change hands', () => {
    expect(termsNeedTelling(terms())).toBe(true);
    expect(termsNeedTelling(terms({ promise: 'theirs', coverBasis: 'none' }))).toBe(true);
    expect(termsNeedTelling(terms({ coverLimit: 300, coverBasis: 'free-limit' }))).toBe(false);
    expect(termsNeedTelling(terms({ coverLimit: 6000, coverBasis: 'declared' }))).toBe(false);
    expect(termsNeedTelling(null)).toBe(false);
    // Not ticked: the take-in may not be confirmed. Ticked: it may.
    expect(termsBlock(terms(), 'ready', false, t)).toBe(t('agent.accept.termsTickFirst'));
    expect(termsBlock(terms(), 'ready', true, t)).toBeNull();
    // A parcel the company has stated cover for needs no tick at all.
    expect(termsBlock(terms({ coverLimit: 300, coverBasis: 'free-limit' }), 'ready', false, t)).toBeNull();
  });
});

/* 2026-11-04 — the owner: "I uploaded my passport image, but after signing in it did not indicate that the picture was saved. So where did it go?" */
describe('the papers uploaded and not sent', () => {
  const now = Date.parse('2026-11-04T12:00:00Z');
  const at = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const until = (h: number) => new Date(now + h * 3_600_000).toISOString();
  it('finds the newest of each kind that nothing uses and is still kept, and the first moment one is deleted', () => {
    const found = unsentPapersOf(
      [
        { mediaId: 'med_old_id', kind: 'kyc_id', status: 'active', createdAt: at(30), unusedUntil: until(18) },
        { mediaId: 'med_new_id', kind: 'kyc_id', status: 'active', createdAt: at(2), unusedUntil: until(46) },
        { mediaId: 'med_sent_licence', kind: 'kyc_licence', status: 'active', createdAt: at(3), link: { type: 'agent', id: 'x' }, unusedUntil: until(45) },
        { mediaId: 'med_gone_front', kind: 'shop', status: 'active', createdAt: at(49), unusedUntil: until(-1) },
        { mediaId: 'med_avatar', kind: 'avatar', status: 'active', createdAt: at(1), unusedUntil: until(47) },
      ],
      now,
    );
    expect(found).toEqual({ idCopy: 'med_new_id', until: until(46) });
    expect(unsentPapersOf([], now)).toEqual({});
  });
});

describe('what the shop is told the moment its claim is sent (2026-12-01)', () => {
  it('the report was made and nobody decides it, where the claim closed itself; a member of staff decides, where cover was stated', () => {
    expect(claimSentWords({ decision: 'report_only' })).toBe('agent.freight.claimToastReport');
    expect(claimSentWords({})).toBe('agent.freight.claimToastDetail');
    expect(claimSentWords(undefined)).toBe('agent.freight.claimToastDetail');
    // The words: never "an operator", and the report's are the line's own under the load.
    expect(t('agent.freight.claimToastDetail')).toMatch(/^A member of staff decides it, up to the cover stated/);
    expect(t('agent.freight.claimToastReport')).toMatch(/^The damage claim report was made/);
    expect(t('agent.freight.claimToastReport')).toContain('Nobody of the network decides it');
    expect(t('agent.freight.claimReportLine', { kind: 'x', when: 'y' })).toContain(t('agent.freight.claimToastReport').slice(4));
  });
});

describe('bookedWithNoSignal — a booked parcel at the counter while the network is down', () => {
  const down = { state: 'error' as const, error: { status: 0 } };
  const expected = [{ parcelId: 'SBG-ABC123' }, { parcelId: 'SBG-XYZ789' }];
  it('is true only when the look-up failed for no signal and the parcel is on today\'s expected list', () => {
    expect(bookedWithNoSignal(down, expected, 'SBG-ABC123')).toBe(true);
    expect(bookedWithNoSignal(down, expected, ' sbg-abc123 ')).toBe(true);
  });
  it('is false for a parcel not expected, an empty id, or no list kept', () => {
    expect(bookedWithNoSignal(down, expected, 'SBG-NOTHERE')).toBe(false);
    expect(bookedWithNoSignal(down, expected, '  ')).toBe(false);
    expect(bookedWithNoSignal(down, undefined, 'SBG-ABC123')).toBe(false);
  });
  it('is false when the server answered (a refusal is said as it is) or nothing was asked yet', () => {
    expect(bookedWithNoSignal({ state: 'error', error: { status: 404 } }, expected, 'SBG-ABC123')).toBe(false);
    expect(bookedWithNoSignal({ state: 'idle', error: null }, expected, 'SBG-ABC123')).toBe(false);
    expect(bookedWithNoSignal({ state: 'ready', error: null }, expected, 'SBG-ABC123')).toBe(false);
    expect(bookedWithNoSignal({ state: 'loading', error: null }, expected, 'SBG-ABC123')).toBe(false);
  });
});

describe('walkUpOffered — the walk-up form at the take-in', () => {
  it('shows for a fresh sticker or a look-up that blipped, never while it resolves or once it is read', () => {
    expect(walkUpOffered('idle', false)).toBe(true);
    expect(walkUpOffered('error', false)).toBe(true);
    expect(walkUpOffered('loading', false)).toBe(false);
    expect(walkUpOffered('ready', false)).toBe(false);
  });
  it('never shows for a booked parcel set aside with no signal', () => {
    expect(walkUpOffered('error', true)).toBe(false);
    expect(walkUpOffered('idle', true)).toBe(false);
  });
});

describe('storeWeighed — a store’s order weighed at the counter', () => {
  it('sends a weight only for a store’s order on a scale that counts, as typed', () => {
    expect(storeWeighed({ kind: 'vendor_order', weighs: true }, '3,6')).toBe(3.6);
    expect(storeWeighed({ kind: 'vendor_order', weighs: true }, '')).toBeUndefined();
    expect(storeWeighed({ kind: 'vendor_order', weighs: true }, '0')).toBeUndefined();
    expect(storeWeighed({ kind: 'vendor_order', weighs: true }, '2000')).toBeUndefined();
    expect(storeWeighed({ kind: 'vendor_order', weighs: false }, '3')).toBeUndefined();
    expect(storeWeighed({ kind: 'peer_send', weighs: true }, '3')).toBeUndefined();
  });
});
