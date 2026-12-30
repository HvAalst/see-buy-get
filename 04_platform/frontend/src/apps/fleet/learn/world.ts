import { formatDate, t } from '../../../shared/i18n';
export { wordsFirst } from '../../../shared/learn/practice-words';
import type { PracticeAnswer, PracticeCall, PracticeLesson } from '../../../shared/learn/practice-boot';
import { exampleAt, exampleDay, examplePicture, examplePlace, practiceCountry, practiceCurrency } from '../../../shared/learn/practice-examples';
import { haversineKm, type GeoPoint } from '../../../shared/geo';
import { PRACTICE_FLEET } from './boot';

/**
 * 2026-12-15 — THE EXAMPLE WORLD OF THE FLEET APP'S PRACTICE ROUND: what SeeBuyGet's server would have said, for an example fleet
 * office with five drivers and three vehicles: one driver on a shift with a load and a bag aboard, one off shift whose renewed licence
 * card waits to be read, one past the 13-hour limit, one resting after a working day; a vehicle whose insurance runs out within the week; a vehicle standing still; a load on the market;
 * and its earnings. It answers the real Fleet app (shared/learn/practice-boot.ts puts it in the server's place), so each answer
 * has the shape the server's own has. Nothing here is kept beyond the page, and nothing is sent anywhere.
 *
 * The examples are in the money and the country of whoever practises (the address says them; a name never). The example vehicles
 * stand at example places in that country: the world's, never the phone's position, which a round never reads.
 */

export const DRIVER_ON = 'did:sbg:driver:practice-a';
export const DRIVER_CARD = 'did:sbg:driver:practice-b';
export const DRIVER_TIRED = 'did:sbg:driver:practice-c';
export const DRIVER_RESTING = 'did:sbg:driver:practice-d';
/** 2026-12-30 — added by the office, and not in the Driver app yet: the one the round invites. */
export const DRIVER_NEW = 'did:sbg:driver:practice-e';
export const INVITE_CODE = 'EXAMP-LEFGH';
export const VEHICLE_ON = 'veh_practice_1';
export const VEHICLE_DUE = 'veh_practice_2';
export const VEHICLE_TIRED = 'veh_practice_3';
export const PLATE_ON = 'EX 101A';
export const PLATE_DUE = 'EX 202B';
export const PLATE_TIRED = 'EX 303C';
/** The renewed card's photograph, and the load on the market. */
export const CARD = 'practice-card';
export const LOAD = 'frt_practice_1';
export const LOAD_CODE = 'EX-LD-1';
/** 2026-12-30 — what is aboard already: Driver A's load and bag, Driver C's load. */
const ABOARD_CODE = 'EX-LD-5';
const BAG_CODE = 'EX-BAG-1';
const TIRED_CODE = 'EX-LD-9';
/** The case of the vehicle standing still. */
export const STILL_CASE = 'still_practice_1';

/** How far ahead the example dates lie, from the day the round opens. */
const CARD_DAYS = 3 * 365;
/** The driver misread the year: what they typed is a year after what the card says. */
const MISREAD_DAYS = CARD_DAYS + 365;
/** The new insurance paper of the vehicle whose insurance runs out. */
const NEW_INSURANCE_DAYS = 365;

/** The dates the round speaks of, as the server writes them (YYYY-MM-DD). */
export function fleetDates(now = Date.now()): { card: string; theirs: string; insurance: string; insuranceDue: string; licenceDue: string } {
  return { card: exampleDay(CARD_DAYS, now), theirs: exampleDay(MISREAD_DAYS, now), insurance: exampleDay(NEW_INSURANCE_DAYS, now), insuranceDue: exampleDay(6, now), licenceDue: exampleDay(5, now) };
}

/** A rate a km and a load's price in each money, as a small fleet charges; any other money: the first. */
const RATE: Record<string, number> = { KES: 120, ETB: 95, UGX: 3400, TZS: 2400, RWF: 1300, EUR: 1.6, BGN: 3.1, RON: 8 };

const refuse = (status: number, code: string, detail: string): PracticeAnswer => ({ refuse: { status, code, detail } });
const round2 = (n: number) => Math.round(n * 100) / 100;

/** The example driver with this letter, in the reader's words. */
export const driverName = (letter: 'A' | 'B' | 'C' | 'D' | 'E'): string => t('fleet.practice.world.driver', { letter });

/** The lesson's world, for the country and the money the address named. */
export function fleetWorld(asked: URLSearchParams): PracticeLesson['answer'] {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  const rate = RATE[currency] ?? RATE.KES;
  const opened = Date.now();
  const dates = fleetDates(opened);
  const officePath = `/v1/sbg/fleet/managers/${PRACTICE_FLEET}`;
  const places = { a: examplePlace(country, 18, 6), c: examplePlace(country, -24, 12), still: examplePlace(country, 9, -14), pickup: examplePlace(country, 4, 2), drop: examplePlace(country, 70, 30) };

  // What changes as the round goes.
  let insurance = dates.insuranceDue;
  let licence: { expiresAt: string; recordedAt?: string; copyRef?: string } = { expiresAt: dates.licenceDue };
  let cardRead = false;
  let loadOn = false;
  let stillAnswer: { outcome: string; note?: string } | null = null;

  const paper = (kind: string, expiresAt: string) => {
    const daysLeft = Math.round((Date.parse(`${expiresAt}T12:00:00Z`) - opened) / 86_400_000);
    return { kind, state: daysLeft < 0 ? 'lapsed' : daysLeft <= 30 ? 'due' : 'ok', expiresAt, daysLeft };
  };
  // 2026-12-30 — the example shops and hub a line is drawn between, and the lines proposed in the round (shared/lineZones.ts).
  const towns = [
    { letter: 'A', at: examplePlace(country, 0, 0), shops: 3, hubs: 1 },
    { letter: 'B', at: examplePlace(country, 70, 30), shops: 2, hubs: 0 },
    { letter: 'C', at: examplePlace(country, -60, 45), shops: 1, hubs: 0 },
  ];
  const townName = (letter: string) => t('fleet.practice.world.town', { letter });
  const lineZones = {
    zones: towns.map((x) => ({ zone: townName(x.letter), country, centre: x.at, shops: x.shops, hubs: x.hubs })),
    places: towns.flatMap((x) => [
      ...Array.from({ length: x.shops }, (_, i) => ({ kind: 'shop' as const, name: t('fleet.practice.world.shop', { n: `${x.letter}${i + 1}` }), zone: townName(x.letter), location: { lat: x.at.lat + 0.01 * i, lng: x.at.lng + 0.012 * i } })),
      ...(x.hubs ? [{ kind: 'hub' as const, name: t('fleet.practice.world.hub'), zone: townName(x.letter), location: { lat: x.at.lat - 0.012, lng: x.at.lng } }] : []),
    ]),
  };
  const zoneAt = (point: GeoPoint) => {
    const near = lineZones.zones.map((z) => ({ ...z, km: Math.round(haversineKm(point, z.centre) * 10) / 10 })).sort((a, b) => a.km - b.km);
    const mine = near[0].km <= 10 ? near[0] : undefined;
    const others = near.filter((z) => z !== mine && z.km <= 60);
    return mine ? { ...mine, others } : { country, shops: 0, hubs: 0, others };
  };
  const lines: Array<Record<string, unknown>> = [];
  let invited: { until: string; lang?: string } | null = null;
  const portrait = { photoRef: 'practice-portrait', addedAt: exampleAt(-90 * 24 * 60, opened), checkedAt: exampleAt(-89 * 24 * 60, opened) };
  // 2026-12-30 — what is in each vehicle on a shift, still to collect, and the room left: every screen reads this one list.
  type Aboard = { kind: 'freight' | 'bag'; code: string; label: string; aboard: boolean; kg: number; from: string; m3?: number; parcels?: number; next: { what: 'pickup' | 'drop'; label: string; location: GeoPoint } };
  const onBoard = (did: string): Aboard[] => {
    const dest = t('fleet.practice.world.dest');
    const pickup = t('fleet.practice.world.pickup');
    const drop = { what: 'drop' as const, label: dest, location: places.drop };
    if (did === DRIVER_TIRED) return [{ kind: 'freight', code: TIRED_CODE, label: TIRED_CODE, aboard: true, kg: 6400, m3: 22, from: pickup, next: drop }];
    if (did !== DRIVER_ON) return [];
    return [
      { kind: 'freight', code: ABOARD_CODE, label: ABOARD_CODE, aboard: true, kg: 2400, from: pickup, next: drop },
      { kind: 'bag', code: BAG_CODE, label: BAG_CODE, aboard: true, kg: 24, parcels: 6, from: t('fleet.practice.world.shop', { n: 'A1' }), next: { what: 'drop', label: t('fleet.practice.world.hub'), location: { lat: towns[0].at.lat - 0.012, lng: towns[0].at.lng } } },
      ...(loadOn ? [{ kind: 'freight' as const, code: LOAD_CODE, label: LOAD_CODE, aboard: false, kg: 1200, from: pickup, next: { what: 'pickup' as const, label: pickup, location: places.pickup } }] : []),
    ];
  };
  const roomFor = (did: string) => {
    const all = onBoard(did);
    const kg = (of: Aboard[]) => of.reduce((n, x) => n + x.kg, 0);
    const capacityKg = did === DRIVER_ON ? 10_000 : 12_000;
    const bags = all.filter((x) => x.kind === 'bag').length;
    const space = did === DRIVER_TIRED ? { spaceM3: 45, freeM3: 45 - all.reduce((n, x) => n + (x.m3 ?? 0), 0) } : {};
    return { capacityKg, aboardKg: kg(all.filter((x) => x.aboard)), toCollectKg: kg(all.filter((x) => !x.aboard)), freeKg: capacityKg - kg(all), ...(bags ? { bagPlaces: 12, freeBagPlaces: 12 - bags } : {}), ...space };
  };
  const working = (did: string, shift: { vehicleId: string; startedAt: string }, over = false) => ({
    now: {
      state: 'working', vehicleId: shift.vehicleId, startedAt: shift.startedAt, dayFrom: shift.startedAt, limit: 13, ...(over ? { over: true } : {}),
      carrying: { aboard: onBoard(did).filter((x) => x.aboard).length, toCollect: onBoard(did).filter((x) => !x.aboard).length, room: roomFor(did) },
    },
  });
  const manifest = (did: string, letter: 'A' | 'C') => {
    const shift = assignments.find((a) => a.driverDid === did)!;
    const plate = did === DRIVER_ON ? PLATE_ON : PLATE_TIRED;
    const items = onBoard(did).map((x) => ({ kind: x.kind, ref: x.code, label: x.label, state: x.aboard ? 'aboard' : 'to_collect', from: x.from, to: x.kind === 'freight' ? t('fleet.practice.world.dest') : x.next.label, weightKg: x.kg, ...(x.parcels ? { parcels: x.parcels } : {}), flags: [] }));
    return { manifestId: `man_practice_${letter}`, vehicleId: shift.vehicleId, truckPlate: plate, driverDid: did, driverName: driverName(letter), shiftStartedAt: shift.startedAt, items, totalWeightKg: items.reduce((n, i) => n + i.weightKg, 0), room: roomFor(did), totalValue: [], flagged: 0, crossings: [], at: new Date().toISOString() };
  };
  const drivers = () => [
    { did: DRIVER_ON, displayName: driverName('A'), badgeId: 'DRV-TRYA', registry: 'heavy', status: 'ACTIVE', ...working(DRIVER_ON, assignments[0]), licence: { classes: ['truck'], number: 'EX-LIC-1', expiresAt: exampleDay(700, opened) }, papers: [paper('licence', exampleDay(700, opened))], portrait },
    {
      did: DRIVER_CARD,
      displayName: driverName('B'),
      badgeId: 'DRV-TRYB',
      registry: 'heavy',
      status: 'ACTIVE',
      now: { state: 'off' },
      licence: { classes: ['van', 'truck'], number: 'EX-LIC-2', ...licence },
      papers: [paper('licence', licence.expiresAt)],
      ...(cardRead ? {} : { licenceRenewal: { copyRef: CARD, expiresAt: dates.theirs, number: 'EX-LIC-2', sentAt: exampleAt(-20 * 60, opened) } }),
      portrait,
    },
    { did: DRIVER_TIRED, displayName: driverName('C'), badgeId: 'DRV-TRYC', registry: 'heavy', status: 'ACTIVE', ...working(DRIVER_TIRED, assignments[1], true), licence: { classes: ['truck'], number: 'EX-LIC-3', expiresAt: exampleDay(900, opened) }, papers: [paper('licence', exampleDay(900, opened))], portrait },
    { did: DRIVER_RESTING, displayName: driverName('D'), badgeId: 'DRV-TRYD', registry: 'heavy', status: 'ACTIVE', now: { state: 'resting', until: exampleAt(6 * 60, opened) }, licence: { classes: ['van', 'truck'], number: 'EX-LIC-4', expiresAt: exampleDay(500, opened) }, papers: [paper('licence', exampleDay(500, opened))], portrait },
    { did: DRIVER_NEW, displayName: driverName('E'), badgeId: 'DRV-TRYE', registry: 'heavy', status: 'ACTIVE', now: { state: 'off' }, start: invited ? { state: 'sent', until: invited.until } : { state: 'none' }, licence: { classes: ['van', 'truck'], number: 'EX-LIC-5', expiresAt: exampleDay(800, opened) }, papers: [paper('licence', exampleDay(800, opened))], portrait },
  ];
  const vehicle = (vehicleId: string, plate: string, vehicleClass: string, capacityKg: number, insuranceAt: string) => ({
    vehicleId,
    qr: `sbg:vehicle:${vehicleId}`,
    plate,
    vehicleClass,
    energy: 'diesel',
    capacityKg,
    equipment: ['MAN'],
    pricePerKm: rate,
    verified: true,
    status: 'ACTIVE',
    managerDid: PRACTICE_FLEET,
    documents: { insuranceRef: `EX-INS-${plate.slice(3, 6)}`, insuranceExpiresAt: insuranceAt, inspectionRef: `EX-INSP-${plate.slice(3, 6)}`, inspectionExpiresAt: exampleDay(200, opened) },
    papers: [paper('insurance', insuranceAt), paper('inspection', exampleDay(200, opened))],
  });
  const vehicles = () => [vehicle(VEHICLE_ON, PLATE_ON, 'truck', 10_000, exampleDay(300, opened)), vehicle(VEHICLE_DUE, PLATE_DUE, 'van', 1_500, insurance), vehicle(VEHICLE_TIRED, PLATE_TIRED, 'truck', 12_000, exampleDay(250, opened))];
  const assignments = [
    { assignmentId: 'asg_practice_a', driverDid: DRIVER_ON, vehicleId: VEHICLE_ON, startedAt: exampleAt(-270, opened) },
    { assignmentId: 'asg_practice_c', driverDid: DRIVER_TIRED, vehicleId: VEHICLE_TIRED, startedAt: exampleAt(-804, opened) },
  ];
  const sessions = () => [
    { driverDid: DRIVER_ON, driverName: driverName('A'), vehicleId: VEHICLE_ON, plate: PLATE_ON, vehicleClass: 'truck', hoursOnDuty: round2((Date.now() - Date.parse(assignments[0].startedAt)) / 3_600_000), location: places.a, lastLocatedAt: exampleAt(-2) },
    { driverDid: DRIVER_TIRED, driverName: driverName('C'), vehicleId: VEHICLE_TIRED, plate: PLATE_TIRED, vehicleClass: 'truck', hoursOnDuty: round2((Date.now() - Date.parse(assignments[1].startedAt)) / 3_600_000), overLimit: true, location: places.c, lastLocatedAt: exampleAt(-3) },
  ];
  const loadRow = () => ({
    freightId: LOAD,
    code: LOAD_CODE,
    description: t('fleet.practice.world.load'),
    pickupLabel: t('fleet.practice.world.pickup'),
    destLabel: t('fleet.practice.world.dest'),
    weightKg: 1200,
    cargoClass: 'general',
    commitMode: 'instant',
    deadheadKm: 6,
    loadedKm: 84,
    totalKm: 90,
    price: { total: round2(84 * rate) },
    earningsPerKm: round2((84 * rate) / 90),
    canTake: true,
    blockers: [],
  });
  const cargo = () =>
    ([['A', DRIVER_ON], ['C', DRIVER_TIRED]] as const).flatMap(([letter, did]) =>
      onBoard(did).map((x) => ({ ref: x.code, kind: x.kind === 'bag' ? 'tote' : 'freight', weightKg: x.kg, destLabel: x.next.label, driver: driverName(letter), driverDid: did, status: x.aboard ? 'in_transit' : 'claimed', ...(x.parcels ? { parcels: x.parcels } : {}), nextStop: x.next })),
    );
  const papersReport = () => {
    const due = [
      ...(Date.parse(insurance) - opened < 30 * 86_400_000 ? [{ subject: 'vehicle', id: VEHICLE_DUE, label: PLATE_DUE, kind: 'insurance', state: 'due', expiresAt: insurance, daysLeft: 6, onShift: false }] : []),
      ...(Date.parse(licence.expiresAt) - opened < 30 * 86_400_000 ? [{ subject: 'driver', id: DRIVER_CARD, label: driverName('B'), kind: 'licence', state: 'due', expiresAt: licence.expiresAt, daysLeft: 5, onShift: false, ...(cardRead ? {} : { cardSent: true }) }] : []),
    ];
    return { lapsed: [], due, inDate: 9 - due.length, unrecorded: 0 };
  };
  /** The vehicle standing still where it has no reason to: open until the office says how its call went. */
  let answeredAt = '';
  const stillCase = () => ({
    caseId: STILL_CASE,
    kind: 'standing',
    plate: PLATE_ON,
    driverDid: DRIVER_ON,
    driverName: driverName('A'),
    location: places.still,
    since: exampleAt(-48, opened),
    openedAt: exampleAt(-18, opened),
    minutes: 48,
    afterMin: 30,
    state: stillAnswer ? 'answered' : 'open',
    ...(stillAnswer ? { answer: { ...stillAnswer, by: t('fleet.practice.world.office'), at: answeredAt } } : {}),
  });
  const jobs = [
    { freightId: 'frt_done_1', code: 'EX-LD-7', description: t('fleet.practice.world.load'), destLabel: t('fleet.practice.world.dest'), status: 'delivered', cargoClass: 'general', weightKg: 900, earning: round2(70 * rate), currency, paid: true, deliveredAt: exampleAt(-3 * 24 * 60, opened), createdAt: exampleAt(-4 * 24 * 60, opened), driverDid: DRIVER_ON, driverName: driverName('A') },
    { freightId: 'frt_done_2', code: 'EX-LD-8', description: t('fleet.practice.world.load'), destLabel: t('fleet.practice.world.dest'), status: 'delivered', cargoClass: 'general', weightKg: 2100, earning: round2(110 * rate), currency, paid: true, deliveredAt: exampleAt(-24 * 60, opened), createdAt: exampleAt(-2 * 24 * 60, opened), driverDid: DRIVER_TIRED, driverName: driverName('C') },
    { freightId: 'frt_aboard_1', code: ABOARD_CODE, description: t('fleet.practice.world.load'), destLabel: t('fleet.practice.world.dest'), status: 'in_transit', cargoClass: 'general', weightKg: 2400, earning: round2(84 * rate), currency, paid: false, createdAt: exampleAt(-6 * 60, opened), driverDid: DRIVER_ON, driverName: driverName('A') },
    { freightId: 'frt_done_3', code: TIRED_CODE, description: t('fleet.practice.world.load'), destLabel: t('fleet.practice.world.dest'), status: 'in_transit', cargoClass: 'general', weightKg: 6400, earning: round2(150 * rate), currency, paid: false, createdAt: exampleAt(-14 * 60, opened), driverDid: DRIVER_TIRED, driverName: driverName('C') },
  ];

  return (call: PracticeCall): PracticeAnswer | null => {
    const { method } = call;
    const path = decodeURIComponent(call.path);
    const body = (call.body ?? {}) as Record<string, unknown>;

    // The live view is not opened in a round: nothing would come down it.
    if (path === '/v1/sbg/live') return refuse(403, 'FORBIDDEN', '');

    if (method === 'GET') {
      if (path === '/v1/sbg/fleet/dashboard') {
        const list = sessions();
        return {
          data: {
            vehicles: { total: 3, active: 3 },
            drivers: { total: 5, onShift: 2, offShift: 3 },
            sessions: { active: list.length, todayHours: round2(list.reduce((s, x) => s + x.hoursOnDuty, 0)), list },
            hours: { limit: 13, rest: 9 },
            cargo: { count: cargo().length, totalKg: cargo().reduce((s, c) => s + c.weightKg, 0), items: cargo() },
            papers: papersReport(),
            currency,
            country,
          },
        };
      }
      if (path === `${officePath}/live-map`) {
        // Both driving with the app open: the one place is a few seconds old, the other a minute.
        const how = [{ ago: 0.1, speedKmh: 46, heading: 80 }, { ago: 1, speedKmh: 0 }];
        return {
          data: {
            now: new Date().toISOString(),
            vehicles: sessions().map((x, i) => ({
              driverDid: x.driverDid,
              driverName: x.driverName,
              vehicleId: x.vehicleId,
              plate: x.plate,
              vehicleClass: x.vehicleClass,
              startedAt: assignments[i].startedAt,
              location: x.location,
              at: exampleAt(-how[i].ago),
              from: 'app',
              speedKmh: how[i].speedKmh,
              ...(how[i].heading === undefined ? {} : { heading: how[i].heading }),
              app: { state: 'open', at: exampleAt(-how[i].ago) },
            })),
          },
        };
      }
      // Its own record: the sign-in code card read "Reading…" for as long as the round was open.
      if (path === officePath) return { data: { did: PRACTICE_FLEET, companyName: t('fleet.practice.world.office'), status: 'ACTIVE', loginCode: 'EXAMPLE', createdAt: exampleAt(-120 * 24 * 60, opened) } };
      if (path === '/v1/sbg/vehicles') return { data: vehicles() };
      if (path === '/v1/sbg/fleet/drivers') return { data: drivers() };
      if (path === '/v1/sbg/fleet/assignments') return { data: assignments };
      // 2026-12-30 — what is aboard, and the room left (the owner: "it returns empty in the practice fleet").
      const wanted = /\/vehicles\/([^/]+)\/manifest(\/export)?$/.exec(path);
      if (wanted && path.startsWith(officePath)) {
        const m = wanted[1] === VEHICLE_ON ? manifest(DRIVER_ON, 'A') : wanted[1] === VEHICLE_TIRED ? manifest(DRIVER_TIRED, 'C') : null;
        if (!m) return refuse(404, 'NOT_FOUND', t('learn.practice.notPart'));
        if (!wanted[2]) return { data: m };
        return { raw: { type: 'text/csv', body: ['kind,reference,state,from,to,kg', ...m.items.map((i) => [i.kind, i.ref, i.state, i.from, i.to, i.weightKg].map((x) => `"${x}"`).join(','))].join('\r\n') } };
      }
      if (path === '/v1/sbg/corridors') return { data: lines };
      if (path === '/v1/sbg/line-zones') return { data: lineZones };
      if (path === '/v1/sbg/line-zones/at') return { data: zoneAt({ lat: Number(call.query.get('lat')), lng: Number(call.query.get('lng')) }) };
      if (path === '/v1/sbg/vehicles/truck-subtypes' || path === `${officePath}/offers`) return { data: [] };
      if (path === `${officePath}/departures`) return { data: { items: [], currency } };
      if (path === '/v1/sbg/route-constraints') return { data: { items: [] } };
      if (path === `${officePath}/standstill`) {
        return {
          data: {
            settings: { on: true, afterMin: 30, asStarted: true, silent: { on: true, afterMin: 60, asStarted: true } },
            cases: [stillCase()],
          },
        };
      }
      if (path === `${officePath}/dispatch`) {
        const chosen = call.query.get('driver');
        const view = {
          drivers: [{ did: DRIVER_ON, name: driverName('A'), vehicleId: VEHICLE_ON, plate: PLATE_ON, vehicleClass: 'truck', remainingKg: roomFor(DRIVER_ON).freeKg, location: places.a, lastLocatedAt: exampleAt(-2) }],
          driver: chosen || null,
          from: { ...places.a, source: 'driver' },
          rows: chosen && !loadOn ? [loadRow()] : [],
          total: chosen && !loadOn ? 1 : 0,
        };
        return { data: view };
      }
      if (path === `${officePath}/earnings`) return { data: { items: jobs, total: jobs.length } };
      if (path === `${officePath}/earnings/summary`) {
        const earned = round2(jobs.reduce((s, j) => s + (j.earning ?? 0), 0));
        const delivered = jobs.filter((j) => j.status === 'delivered');
        const paid = round2(delivered.reduce((s, j) => s + (j.earning ?? 0), 0));
        return {
          data: {
            earned,
            paid,
            unpaid: round2(earned - paid),
            delivered: delivered.length,
            count: jobs.length,
            byDriver: [driverName('A'), driverName('C')].map((name, i) => {
              const did = i === 0 ? DRIVER_ON : DRIVER_TIRED;
              const mine = jobs.filter((j) => j.driverDid === did);
              return { driverDid: did, driverName: name, earned: round2(mine.reduce((s, j) => s + (j.earning ?? 0), 0)), delivered: mine.filter((j) => j.status === 'delivered').length, count: mine.length };
            }),
            byMonth: [{ month: exampleDay(0, opened).slice(0, 7), earned, delivered: delivered.length, count: jobs.length }],
            // Booked as owed by the network, on its way, and paid out: three different things, the lesson's money page.
            settlement: { payeeDid: PRACTICE_FLEET, owed: round2(paid * 0.4), settled: round2(paid * 0.5), inFlight: round2(paid * 0.1), currency },
          },
        };
      }
      if (path === `/v1/sbg/fleet/drivers/${DRIVER_CARD}/licence-card/${CARD}`) {
        // The renewed card, drawn: it says it is an example, whose it is, and the date to be read off it.
        const svg = examplePicture(
          [t('fleet.practice.world.card'), driverName('B'), t('fleet.practice.world.cardExpires', { date: formatDate(`${dates.card}T12:00:00Z`) }), t('fleet.practice.world.cardNot')],
          t('fleet.practice.world.card'),
          { width: 420, height: 260 },
        );
        return { raw: { type: 'image/svg+xml', body: svg } };
      }
      if (path === '/v1/sbg/notifications/inbox') return { data: { items: [], unread: 0, total: 0 } };
      return null;
    }

    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      if (path === '/v1/sbg/media') return { status: 201, data: { mediaId: 'practice-photo' } };

      if (path === `/v1/sbg/vehicles/${VEHICLE_DUE}/documents` && method === 'POST') {
        const at = String(body.insuranceExpiresAt ?? '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(at)) insurance = at;
        return { status: 201, data: vehicles()[1] };
      }

      if (path === `/v1/sbg/fleet/drivers/${DRIVER_CARD}/licence`) {
        const at = String(body.expiresAt ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(at)) return refuse(400, 'VALIDATION', t('fleet.practice.world.dateWanted'));
        licence = { expiresAt: at, recordedAt: exampleAt(0), copyRef: CARD };
        cardRead = true;
        return { status: 201, data: drivers()[1] };
      }

      const asksIn = /^\/v1\/sbg\/fleet\/drivers\/([^/]+)\/invite$/.exec(path)?.[1];
      if (asksIn && drivers().some((d) => d.did === asksIn)) {
        // The code opens nothing: in a round the square code leads to the Driver app's own practice round (screens/InviteDriver.tsx).
        const lang = typeof body.lang === 'string' ? body.lang : invited?.lang;
        const until = exampleAt(14 * 24 * 60);
        if (asksIn === DRIVER_NEW) invited = { until, ...(lang ? { lang } : {}) };
        return { status: 201, data: { code: INVITE_CODE, ...(lang ? { lang } : {}), until, phoneEnding: '000', again: asksIn !== DRIVER_NEW } };
      }

      if (/^\/v1\/sbg\/fleet\/drivers\/[^/]+\/vehicle-for-today$/.test(path)) {
        // Says which vehicle; starts nothing: the driver starts the shift with their own PIN.
        return { status: 201, data: {} };
      }

      if (path === `${officePath}/dispatch`) {
        if (body.freightId !== LOAD || loadOn) return refuse(409, 'INVALID_STATE', t('fleet.practice.world.loadGone'));
        if (body.driverDid !== DRIVER_ON) return refuse(409, 'HOURS_EXCEEDED', t('fleet.practice.world.notThisDriver'));
        loadOn = true;
        return { status: 201, data: { freightId: LOAD, driverDid: DRIVER_ON } };
      }

      if (path === `${officePath}/standstill/${STILL_CASE}/answer`) {
        const outcome = String(body.outcome ?? '');
        if (!['all_well', 'no_answer', 'problem'].includes(outcome)) return refuse(400, 'VALIDATION', t('learn.practice.notPart'));
        stillAnswer = { outcome, ...(typeof body.note === 'string' && body.note ? { note: body.note } : {}) };
        answeredAt = exampleAt(0);
        return { status: 201, data: stillCase() };
      }

      if (path === '/v1/sbg/fleet/lines') {
        // Proposed, and waiting: nobody of SeeBuyGet publishes it in a round.
        const held = (zone: unknown) => lineZones.zones.find((z) => z.zone === zone);
        const end = (zone: unknown, pin: unknown) => ({ shops: held(zone)?.shops ?? 0, hubs: held(zone)?.hubs ?? 0, point: pin ?? held(zone)?.centre, mayChange: false });
        const line = {
          corridorId: `line_practice_${lines.length + 1}`,
          name: String(body.name || `${body.originZone} → ${body.destZone}`),
          originZone: String(body.originZone),
          destZone: String(body.destZone),
          status: 'proposed',
          owner: { kind: 'fleet', managerDid: PRACTICE_FLEET, company: t('fleet.practice.world.office') },
          ...(body.schedule ? { schedule: String(body.schedule) } : {}),
          reach: { origin: end(body.originZone, body.originPin), dest: end(body.destZone, body.destPin) },
        };
        lines.push(line);
        return { status: 201, data: line };
      }

      if (path.endsWith('/ping')) return { data: {} };
    }
    return null;
  };
}

/** The Fleet app's lessons, by name. */
export function fleetLesson(_lesson: string, asked: URLSearchParams): PracticeLesson {
  return { answer: fleetWorld(asked), notPart: () => t('learn.practice.notPart') };
}
