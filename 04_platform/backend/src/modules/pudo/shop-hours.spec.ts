import { AgentService } from './agent.service';
import { closedDaysWithin, dayOpenHours, fullDaysOf, hoursAsSet, hoursOnDay, hoursSayOpen, isOpenAt, meetsHoursRule, nextOpenAt, nextOpening, openNow, openUntil, publicWeek, shopClock, shopWeekOf } from './hours';
import { closureAt, closedDaysOf, closureCalledOff, closureDaysByYear, closurePlanned, closureShortened, closureSpan, closuresForgotten, closuresKept, closureYear, uncoveredMs, type ShopClosure } from './shop-closure';
import { ParcelService } from './parcel.service';
import { ShopHoursService, shopHoursWatch } from './shop-hours.service';
import { setUpLeftOf } from './shop-set-up';
import type { Agent, Parcel, WeeklyHours } from './pudo.types';

/*
 * 2026-12-15 — A SHOP'S HOURS AND THE CLOSURES IT PLANS (the owner, E6: "8 working hours for 5 days is also common but it should not
 * drop below it. Better practice would also be to plan vacation period in advance. never close automatically.").
 */
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-15T09:00:00Z'); // a Tuesday
const open = (o: string, c: string) => ({ open: o, close: c });
const FIVE_OF_EIGHT: WeeklyHours = { mon: open('08:00', '16:00'), tue: open('08:00', '16:00'), wed: open('08:00', '16:00'), thu: open('08:00', '16:00'), fri: open('08:00', '16:00'), sat: null, sun: null };
const SIX_DAYS: WeeklyHours = { mon: open('08:00', '18:00'), tue: open('08:00', '18:00'), wed: open('08:00', '18:00'), thu: open('08:00', '18:00'), fri: open('08:00', '18:00'), sat: open('08:00', '18:00'), sun: null };
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function errorOf(fn: () => unknown): { code?: string; text: string } | undefined {
  try {
    fn();
  } catch (e) {
    const body = (e as { getResponse?: () => { code?: string } }).getResponse?.();
    return { code: body?.code, text: (e as Error).message };
  }
  return undefined;
}

let seq = 0;
function shopIn(svc: AgentService, over: Partial<Agent> = {}): Agent {
  seq += 1;
  const a = {
    agentId: `agt_${seq}`,
    did: `did:glos:shop${seq}`,
    vaultRef: 'v',
    shopName: `Duka ${seq}`,
    zone: 'Nairobi',
    country: 'KE',
    location: { lat: -1.28, lng: 36.82 },
    locatedBy: 'pin',
    landmark: 'by the road',
    openState: 'open',
    openingHours: SIX_DAYS,
    shelf: { rows: 3, cols: 3 },
    pricePerParcel: 0.5,
    equipment: ['MAN'],
    deviceImei: `IMEI-${seq}`,
    requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    equipmentDepositPaid: false,
    status: 'ACTIVE',
    lastPingAt: new Date(NOW).toISOString(),
    createdAt: new Date(NOW).toISOString(),
    ...over,
  } as Agent;
  (svc as unknown as { agents: { set(k: string, v: Agent): void } }).agents.set(a.did, a);
  return a;
}

const agentService = () => new AgentService(...(Array.from({ length: 10 }, () => ({})) as unknown as ConstructorParameters<typeof AgentService>));

describe('a shop’s hours: at least 5 days a week, at least 8 hours on each (E6)', () => {
  it('counts only the days open 8 hours or more: a short day never makes up for a missing one', () => {
    expect(fullDaysOf(FIVE_OF_EIGHT)).toBe(5);
    expect(meetsHoursRule(FIVE_OF_EIGHT)).toBe(true);
    expect(meetsHoursRule({ ...FIVE_OF_EIGHT, fri: open('08:00', '15:59') })).toBe(false);
    // Four long days and three short ones: 4 days of 8 hours.
    expect(fullDaysOf({ mon: open('06:00', '20:00'), tue: open('06:00', '20:00'), wed: open('06:00', '20:00'), thu: open('06:00', '20:00'), fri: open('09:00', '13:00'), sat: open('09:00', '13:00'), sun: open('09:00', '13:00') })).toBe(4);
    // The old loophole: one long day a week averaged 10 hours "on the days it opens".
    expect(meetsHoursRule({ mon: open('08:00', '18:00') })).toBe(false);
    expect(meetsHoursRule(undefined)).toBe(false);
  });

  it('is what a shop has still to set, and what its papers and staff’s approval are held to', () => {
    const svc = agentService();
    expect(setUpLeftOf({ locatedBy: 'pin', openingHours: { mon: open('08:00', '18:00') }, shelf: { rows: 3, cols: 3 } })).toEqual(['hours']);
    expect(setUpLeftOf({ locatedBy: 'pin', openingHours: FIVE_OF_EIGHT, shelf: { rows: 3, cols: 3 } })).toEqual([]);
    const unmet = svc.unmetRequirements({ shelf: { rows: 3, cols: 3 }, openingHours: { mon: open('08:00', '18:00') }, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL', criminalRecordClear: true } });
    expect(unmet).toEqual(['must open at least 5 days a week, at least 8 hours on each']);
    expect(svc.unmetRequirements({ shelf: { rows: 3, cols: 3 }, openingHours: FIVE_OF_EIGHT, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL', criminalRecordClear: true } })).toEqual([]);
  });

  it('once approved, hours below it are refused before anything is written, saying what is needed; before, any hours are kept', () => {
    const svc = agentService();
    const draft = shopIn(svc, { status: 'DRAFT', openingHours: {} });
    expect(svc.setHours(draft.did, { mon: open('08:00', '10:00') }).openingHours).toEqual({ mon: open('08:00', '10:00') });
    const shop = shopIn(svc);
    const three = { mon: open('08:00', '18:00'), tue: open('08:00', '18:00'), wed: open('08:00', '18:00'), thu: open('08:00', '12:00') };
    const e = errorOf(() => svc.setHours(shop.did, three));
    expect(e?.code).toBe('REQUIREMENTS_NOT_MET');
    expect(e?.text).toBe('Your shop must stay open at least 5 days a week, at least 8 hours on each of them. These hours have 3 such days: open 2 more days for 8 hours or more. To close for a holiday, plan a closure in Shop settings instead.');
    expect(svc.get(shop.did).openingHours).toBe(SIX_DAYS);
    svc.get(shop.did).hoursShortToldFor = 'old';
    expect(svc.setHours(shop.did, FIVE_OF_EIGHT).openingHours).toEqual(FIVE_OF_EIGHT);
    expect(svc.get(shop.did).hoursShortToldFor).toBeUndefined();
  });

  /*
   * 2026-12-17 — HOURS AS A SHOP SETS THEM ARE A WEEK (a public page now shows them day by day): any object was kept before.
   */
  it('keeps only the seven days, HH:MM, each closing after it opens; anything else is refused before it is written', () => {
    const svc = agentService();
    const shop = shopIn(svc);
    const refusedWith = (hours: unknown) => {
      const e = errorOf(() => svc.setHours(shop.did, hours as WeeklyHours));
      expect(svc.get(shop.did).openingHours).toBe(SIX_DAYS);
      return e;
    };
    expect(refusedWith({ ...SIX_DAYS, monday: open('08:00', '18:00') })).toEqual({ code: 'INVALID_INPUT', text: 'Opening hours are, for a day of the week, up to three periods, each a time to open and a time to close written HH:MM.' });
    expect(refusedWith({ ...SIX_DAYS, sun: open('8:00', '18:00') })?.code).toBe('INVALID_INPUT');
    expect(refusedWith({ ...SIX_DAYS, sun: open('08:00', '24:00') })?.code).toBe('INVALID_INPUT');
    expect(refusedWith({ ...SIX_DAYS, sun: { open: '08:00' } })?.code).toBe('INVALID_INPUT');
    expect(refusedWith({ ...SIX_DAYS, sun: open('<b>', '18:00') })?.code).toBe('INVALID_INPUT');
    expect(refusedWith(['mon'])?.code).toBe('INVALID_INPUT');
    expect(refusedWith({ ...SIX_DAYS, sun: open('18:00', '18:00') })).toEqual({ code: 'INVALID_INPUT', text: 'A period of opening hours closes at another time than it opens. To be open all day, open at 00:00 and close at 23:59.' });
    expect(refusedWith({ ...SIX_DAYS, sun: { ...open('08:00', '10:00'), more: [open('11:00', '12:00'), open('13:00', '14:00'), open('15:00', '16:00')] } })?.text).toBe('A day has three periods of opening hours at most.');
    expect(refusedWith({ ...SIX_DAYS, sun: { ...open('08:00', '13:00'), more: [open('12:00', '18:00')] } })?.text).toMatch(/^Periods of opening hours may not overlap/);
    // A day left closed stays closed; extra fields on a day are not kept.
    const kept = svc.setHours(shop.did, { ...SIX_DAYS, sun: { open: '00:00', close: '23:59', note: 'x' } as never }).openingHours;
    expect(kept).toEqual({ ...SIX_DAYS, sun: open('00:00', '23:59') });
  });
});

describe('a closure a shop plans (E6)', () => {
  const plan = (from: number, to: number, existing: ShopClosure[] = [], reason?: string) => closurePlanned(existing, { from: ymd(from), to: ymd(to), reason }, NOW);

  it('two weeks ahead or more is planned; sooner is taken all the same, marked short notice', () => {
    const ahead = plan(NOW + 14 * DAY, NOW + 20 * DAY, [], '  Family holiday ');
    expect([ahead.from, ahead.to, ahead.reason, ahead.shortNotice]).toEqual(['2026-12-29', '2027-01-04', 'Family holiday', undefined]);
    expect(plan(NOW, NOW + 2 * DAY).shortNotice).toBe(true);
    expect(plan(NOW + 13 * DAY, NOW + 13 * DAY).shortNotice).toBe(true);
  });

  it('is refused, nothing kept: in the past, ending before it starts, longer than 21 days, more than a year ahead, a reason too long, not a day', () => {
    expect(errorOf(() => plan(NOW - DAY, NOW + DAY))?.text).toBe('A closure starts today or later.');
    expect(errorOf(() => plan(NOW + 5 * DAY, NOW + 4 * DAY))?.text).toBe('The last day closed cannot come before the first.');
    expect(errorOf(() => plan(NOW + 20 * DAY, NOW + 40 * DAY))).toBeUndefined();
    expect(errorOf(() => plan(NOW + 20 * DAY, NOW + 41 * DAY))?.text).toBe('A closure lasts 21 days at most. To close for longer, write to SeeBuyGet from the help.');
    expect(errorOf(() => plan(NOW + 366 * DAY, NOW + 367 * DAY))?.text).toBe('A closure can be planned up to 365 days ahead.');
    expect(errorOf(() => plan(NOW + 20 * DAY, NOW + 21 * DAY, [], 'x'.repeat(201)))?.code).toBe('INVALID_INPUT');
    expect(errorOf(() => closurePlanned([], { from: '2026-02-30', to: '2026-03-01' }, NOW))?.text).toBe('Choose the day from the calendar.');
  });

  it('never overlaps, nor follows straight on from, one still to come: that would be one closure longer than the most', () => {
    const first = plan(NOW + 20 * DAY, NOW + 30 * DAY);
    expect(errorOf(() => plan(NOW + 25 * DAY, NOW + 35 * DAY, [first]))?.text).toBe('You already planned to be closed from 4 Jan 2027 to 14 Jan 2027: a closure cannot overlap it or follow straight on from it. Change that closure instead.');
    expect(errorOf(() => plan(NOW + 31 * DAY, NOW + 35 * DAY, [first]))?.code).toBe('INVALID_STATE');
    expect(errorOf(() => plan(NOW + 32 * DAY, NOW + 35 * DAY, [first]))).toBeUndefined();
    // One called off frees its days.
    expect(errorOf(() => plan(NOW + 25 * DAY, NOW + 35 * DAY, [closureCalledOff(first, NOW)]))).toBeUndefined();
  });

  it('2026-12-16 (E11) — closures fewer than 7 open days apart are one stretch: 21 closed days in it at most', () => {
    const first = plan(NOW + 20 * DAY, NOW + 30 * DAY); // 11 days
    // Two open days between, then 11 more: 22 days closed in one stretch.
    expect(errorOf(() => plan(NOW + 33 * DAY, NOW + 43 * DAY, [first]))?.text).toBe('Closures with fewer than 7 open days between them count as one: with this one you would be closed 22 days in a row, and 21 is the most. Plan it later, or shorter.');
    expect(errorOf(() => plan(NOW + 33 * DAY, NOW + 42 * DAY, [first]))).toBeUndefined();
    // Six open days between: still one stretch. A full week open between: a new one.
    expect(errorOf(() => plan(NOW + 37 * DAY, NOW + 47 * DAY, [first]))?.code).toBe('INVALID_INPUT');
    expect(errorOf(() => plan(NOW + 38 * DAY, NOW + 48 * DAY, [first]))).toBeUndefined();
    // Before it counts too; one called off before it started counts nothing.
    expect(errorOf(() => plan(NOW + 8 * DAY, NOW + 18 * DAY, [first]))?.code).toBe('INVALID_INPUT');
    expect(errorOf(() => plan(NOW + 8 * DAY, NOW + 18 * DAY, [closureCalledOff(first, NOW)]))).toBeUndefined();
  });

  it('2026-12-16 (E11) — 42 days a calendar year at most, a closure across New Year counted in each year; what is left is said', () => {
    const feb = closurePlanned([], { from: '2027-02-01', to: '2027-02-21' }, NOW);
    const apr = closurePlanned([feb], { from: '2027-04-01', to: '2027-04-21' }, NOW);
    expect(closureYear('2027', [feb, apr])).toEqual({ year: '2027', closedDays: 42, left: 0, most: 42 });
    const e = errorOf(() => closurePlanned([feb, apr], { from: '2027-06-01', to: '2027-06-01' }, NOW));
    expect([e?.code, e?.text]).toEqual(['INVALID_INPUT', 'A shop is closed 42 days a year at most. 2027 has no closed day left.']);
    // Called off before it started, its days are free again.
    expect(errorOf(() => closurePlanned([feb, closureCalledOff(apr, NOW)], { from: '2027-06-01', to: '2027-06-10' }, NOW))).toBeUndefined();
    // Across New Year: 30 and 31 December in 2026, 1 and 2 January in 2027.
    expect(closureDaysByYear({ from: '2026-12-30', to: '2027-01-02' })).toEqual({ '2026': 2, '2027': 2 });
    expect(errorOf(() => closurePlanned([], { from: '2026-12-30', to: '2027-01-02' }, NOW, { '2026': 40 }))).toBeUndefined();
    expect(errorOf(() => closurePlanned([], { from: '2026-12-29', to: '2027-01-02' }, NOW, { '2026': 40 }))?.text).toBe('A shop is closed 42 days a year at most. 2026 has 2 closed days left.');
  });

  it('2026-12-16 (E11) — a closure forgotten after 90 days leaves its days counted for its year; a year over is forgotten too', () => {
    const svc = agentService();
    const shop = shopIn(svc);
    svc.planClosure(shop.did, { from: ymd(NOW), to: ymd(NOW + DAY), reason: 'Ill' }, NOW);
    expect(svc.forgetOldClosures(NOW + 93 * DAY)).toBe(1);
    expect([svc.get(shop.did).closures, svc.get(shop.did).closureDaysTaken]).toEqual([undefined, { '2026': 2 }]);
    // Planning again within the year counts them.
    expect(closuresForgotten(undefined, { '2026': 2 }, NOW + 93 * DAY)).toEqual({ kept: [], taken: { '2026': 2 } });
    svc.forgetOldClosures(Date.parse('2028-01-02T00:00:00Z'));
    expect(svc.get(shop.did).closureDaysTaken).toBeUndefined();
  });

  it('is shortened only, never before today once started; called off before it starts closes nothing, during it ends now', () => {
    const c = plan(NOW + 20 * DAY, NOW + 30 * DAY);
    expect(closureShortened(c, ymd(NOW + 25 * DAY), NOW).to).toBe(ymd(NOW + 25 * DAY));
    expect(errorOf(() => closureShortened(c, ymd(NOW + 31 * DAY), NOW))?.text).toBe('A closure can only be made shorter. To close for longer, call this one off and plan the closure you need.');
    expect(errorOf(() => closureShortened(c, ymd(NOW + 19 * DAY), NOW))?.code).toBe('INVALID_INPUT');
    const going = plan(NOW, NOW + 5 * DAY);
    expect(errorOf(() => closureShortened(going, ymd(NOW - DAY), NOW + DAY))?.text).toBe('The last day closed cannot come before the first.');
    expect(errorOf(() => closureShortened(going, ymd(NOW), NOW + DAY))?.text).toBe('The last day closed cannot be before today.');
    const before = closureCalledOff(c, NOW);
    expect([before.cancelledAt, closureSpan(before)]).toEqual([new Date(NOW).toISOString(), undefined]);
    const during = closureCalledOff(going, NOW + 2 * DAY);
    expect(closureSpan(during)?.end).toBe(NOW + 2 * DAY);
    expect(closedDaysOf([during], NOW)).toEqual([{ from: ymd(NOW), to: ymd(NOW + 2 * DAY) }]);
  });

  it('one over or called off is kept 90 days, with its reason, then forgotten', () => {
    const over = closurePlanned([], { from: ymd(NOW), to: ymd(NOW + DAY), reason: 'Ill' }, NOW);
    expect(closuresKept([over], NOW + 91 * DAY)).toEqual([over]);
    expect(closuresKept([over], NOW + 93 * DAY)).toEqual([]);
  });

  it('the shop-hours sweep forgets a closure 90 days after it ended, its reason with it', () => {
    const svc = agentService();
    const shop = shopIn(svc);
    svc.planClosure(shop.did, { from: ymd(NOW), to: ymd(NOW + DAY), reason: 'Ill' }, NOW);
    expect(svc.forgetOldClosures(NOW + 91 * DAY)).toBe(0);
    expect(svc.forgetOldClosures(NOW + 93 * DAY)).toBe(1);
    expect(svc.get(shop.did).closures).toBeUndefined();
  });

  it('a day it planned to be closed is not open, and a parcel is ready the first day it opens after', () => {
    const c = closurePlanned([], { from: '2026-12-21', to: '2026-12-23' }, NOW); // Monday to Wednesday
    expect(isOpenAt(SIX_DAYS, new Date('2026-12-21T10:00:00Z'))).toBe(true);
    expect(isOpenAt(SIX_DAYS, new Date('2026-12-21T10:00:00Z'), [c])).toBe(false);
    expect(nextOpenAt(SIX_DAYS, new Date('2026-12-20T19:00:00Z'), [c]).toISOString()).toBe('2026-12-24T08:00:00.000Z');
    expect(nextOpenAt(SIX_DAYS, new Date('2026-12-20T19:00:00Z')).toISOString()).toBe('2026-12-21T08:00:00.000Z');
  });
});

describe('the shop plans it; a new parcel is not sent to it while it is closed (E6)', () => {
  it('a shop not approved has nothing to close; an approved one plans, shortens and calls off its own', () => {
    const svc = agentService();
    const draft = shopIn(svc, { status: 'DRAFT' });
    expect(errorOf(() => svc.planClosure(draft.did, { from: ymd(NOW + 20 * DAY), to: ymd(NOW + 22 * DAY) }, NOW))?.text).toBe('Your shop is not approved yet: there is nothing to close.');
    const shop = shopIn(svc);
    const told: string[] = [];
    svc.registerOnClosure((_did, c, how) => told.push(`${how} ${c.from}..${c.to}`));
    const c = svc.planClosure(shop.did, { from: ymd(NOW + 20 * DAY), to: ymd(NOW + 22 * DAY) }, NOW);
    svc.shortenClosure(shop.did, c.closureId, ymd(NOW + 21 * DAY), NOW);
    svc.callOffClosure(shop.did, c.closureId, NOW);
    expect(told).toEqual(['planned 2027-01-04..2027-01-06', 'shortened 2027-01-04..2027-01-05', 'calledOff 2027-01-04..2027-01-05']);
    expect(errorOf(() => svc.callOffClosure(shop.did, c.closureId, NOW))?.code).toBe('NOT_FOUND');
  });

  it('closed now, its shelf’s free days stop; closed within a day, no new parcel names it — with its days, never why', () => {
    const svc = agentService();
    const shop = shopIn(svc);
    svc.planClosure(shop.did, { from: ymd(NOW + 1 * DAY), to: ymd(NOW + 3 * DAY), reason: 'Burial of my aunt' }, NOW);
    expect(svc.closedNow(shop.did, NOW)).toBe(false);
    expect(svc.closedNow(shop.did, NOW + DAY)).toBe(true);
    expect(svc.closedSoon(svc.get(shop.did), NOW)).toBe(true);
    const e = errorOf(() => svc.assertNamedAtMint(shop.did, NOW));
    expect(e?.text).toBe(`${shop.shopName} is closed from 16 Dec 2026 to 18 Dec 2026. Choose another shop.`);
    expect(e?.text).not.toContain('aunt');
    // A closure further off is asked where the journey is planned (RoutingService: closed on arrival), not here.
    expect(errorOf(() => svc.assertNamedAtMint(shop.did, NOW - 3 * DAY))).toBeUndefined();
    expect(errorOf(() => svc.assertNamedAtMint(shop.did, NOW + 5 * DAY))).toBeUndefined();
  });
});

describe('who is told (E6)', () => {
  function setUp() {
    const agents = agentService();
    const shop = shopIn(agents);
    const parcels: Parcel[] = [
      { parcelId: 'p1', destAgentDid: shop.did, status: 'Ready_For_Pickup', readyAt: new Date(NOW - DAY).toISOString(), buyerEmail: 'amina@example.com', buyerLang: 'sw', receiverPhoneHash: 'h-amina' },
      { parcelId: 'p2', destAgentDid: shop.did, status: 'Unclaimed', buyerEmail: 'AMINA@example.com', receiverPhoneHash: 'h-amina' },
      { parcelId: 'p3', destAgentDid: shop.did, status: 'Ready_For_Pickup', receiverPhoneHash: 'h-otieno' },
      { parcelId: 'p4', destAgentDid: shop.did, status: 'On_Bus', receiverPhoneHash: 'h-wanjiru' },
    ] as Parcel[];
    const given: Array<[string, number, number]> = [];
    const parcelStub = {
      list: () => parcels,
      registerOnPlan: () => undefined,
      noteClosureTold: (p: Parcel, id: string) => void (p.closureToldFor = [...(p.closureToldFor ?? []), id]),
      receiverOf: (p: Parcel) => ({ hash: p.receiverPhoneHash }),
      giveClosedTimeBack: (id: string, since: number, at: number) => {
        given.push([id, since, at]);
        return id === 'p3' ? 0 : at - since;
      },
    };
    const persons = { findByDid: () => undefined, findByHash: (h: string) => ({ personDid: `did:person:${h}` }) };
    const bell: Array<{ to: string; kind: string; title: string; body: string; link?: string }> = [];
    const notifications = { notify: async (to: string, n: { kind: string; title: string; body: string; link?: string }) => (bell.push({ to, kind: n.kind, title: n.title, body: n.body, link: n.link }), {}) };
    const mails: Array<{ template: string; to: string; lang?: string; params: Record<string, unknown> }> = [];
    const mail = { send: async (template: string, to: { address: string; lang?: string }, params: Record<string, unknown>) => (mails.push({ template, to: to.address, lang: to.lang, params }), undefined) };
    const hours = new ShopHoursService(agents, parcelStub as never, persons as never, notifications as never, mail as never);
    return { agents, shop, hours, bell, mails, given };
  }

  it('the receivers of its shelf, on their bell and by email, once each — never a text; and again when it changes or is called off', () => {
    const { agents, shop, bell, mails } = setUp();
    const c = agents.planClosure(shop.did, { from: '2027-01-04', to: '2027-01-06' }, NOW);
    expect(bell.map((b) => [b.to, b.kind, b.title, b.link])).toEqual([
      ['did:person:h-amina', 'parcel_shop_closure', `${shop.shopName} is closed from 4 Jan 2027 to 6 Jan 2027`, '/?parcel=p1'],
      ['did:person:h-otieno', 'parcel_shop_closure', `${shop.shopName} is closed from 4 Jan 2027 to 6 Jan 2027`, '/?parcel=p3'],
    ]);
    expect(bell[0].body).toContain('Your free days to collect it do not run while the shop is closed.');
    expect(mails).toEqual([{ template: 'shop-closed-dates', to: 'amina@example.com', lang: 'sw', params: { shop: shop.shopName, from: '2027-01-04', to: '2027-01-06', openUrl: expect.stringContaining('parcel=p1') } }]);
    agents.shortenClosure(shop.did, c.closureId, '2027-01-05', NOW);
    expect(bell[2].title).toBe(`New dates: ${shop.shopName} is closed from 4 Jan 2027 to 5 Jan 2027`);
    expect(mails[1].params).toMatchObject({ from: '2027-01-04', to: '2027-01-05' });
    agents.callOffClosure(shop.did, c.closureId, NOW);
    expect(bell[4].title).toBe(`${shop.shopName} stays open`);
    expect(mails[2].params).toMatchObject({ calledOff: true });
  });

  it('2026-12-16 — on its way and due while it is closed: told that it goes to an open shop near it instead; due after, not told', () => {
    // A plan arriving later is told at the clock's time (tellPlanned's default): the clock held at this test's own day, so the
    // closure of 4–6 January 2027 is still to come whenever the test runs.
    const clock = jest.spyOn(Date, 'now').mockReturnValue(NOW);
    try {
      onItsWayAndDue();
    } finally {
      clock.mockRestore();
    }
  });

  function onItsWayAndDue(): void {
    const agents = agentService();
    const shop = shopIn(agents);
    const due = (iso: string) => ({ expectedAt: iso }) as Parcel['plan'];
    const parcels: Parcel[] = [
      { parcelId: 'w1', destAgentDid: shop.did, status: 'On_Bus', receiverPhoneHash: 'h-baraka', buyerEmail: 'baraka@example.com', plan: due('2027-01-05T10:00:00Z') },
      { parcelId: 'w2', destAgentDid: shop.did, status: 'At_MDP', receiverPhoneHash: 'h-neema', plan: due('2027-01-08T10:00:00Z') },
      { parcelId: 'w3', destAgentDid: 'did:glos:another', status: 'On_Bus', receiverPhoneHash: 'h-juma', plan: due('2027-01-05T10:00:00Z') },
      { parcelId: 'w4', destAgentDid: shop.did, status: 'Collected', receiverPhoneHash: 'h-zawadi', plan: due('2027-01-05T10:00:00Z') },
    ] as Parcel[];
    let onPlan: ((p: Parcel) => void) | undefined;
    const parcelStub = {
      list: () => parcels,
      registerOnPlan: (fn: (p: Parcel) => void) => void (onPlan = fn),
      noteClosureTold: (p: Parcel, id: string) => void (p.closureToldFor = [...(p.closureToldFor ?? []), id]),
      receiverOf: (p: Parcel) => ({ hash: p.receiverPhoneHash }),
      giveClosedTimeBack: () => 0,
    };
    const persons = { findByDid: () => undefined, findByHash: (h: string) => ({ personDid: `did:person:${h}` }) };
    const bell: Array<{ to: string; title: string; body: string; link?: string }> = [];
    const notifications = { notify: async (to: string, n: { title: string; body: string; link?: string }) => (bell.push({ to, title: n.title, body: n.body, link: n.link }), {}) };
    const mails: Array<{ template: string; to: string; params: Record<string, unknown> }> = [];
    const mail = { send: async (template: string, to: { address: string }, params: Record<string, unknown>) => (mails.push({ template, to: to.address, params }), undefined) };
    new ShopHoursService(agents, parcelStub as never, persons as never, notifications as never, mail as never);
    // A parcel on its way with no plan date yet: nobody can say it is due while the shop is closed.
    const later = { parcelId: 'w5', destAgentDid: shop.did, status: 'At_PUDO', receiverPhoneHash: 'h-imani' } as Parcel;
    parcels.push(later);
    const c = agents.planClosure(shop.did, { from: '2027-01-04', to: '2027-01-06' }, NOW);
    // 2026-12-16 — its plan, made later, says a day it is closed: its receiver told then, once per closure; w1, told already, not again.
    expect(bell.map((b) => b.link)).toEqual(['/?parcel=w1']);
    later.plan = due('2027-01-05T12:00:00Z');
    onPlan!(later);
    onPlan!(later);
    onPlan!(parcels[0]);
    expect(bell.map((b) => [b.to, b.link, b.title])).toEqual([
      ['did:person:h-baraka', '/?parcel=w1', `${shop.shopName} is closed from 4 Jan 2027 to 6 Jan 2027`],
      ['did:person:h-imani', '/?parcel=w5', `${shop.shopName} is closed from 4 Jan 2027 to 6 Jan 2027`],
    ]);
    expect(later.closureToldFor).toEqual([c.closureId]);
    bell.splice(1);
    mails.splice(1);
    parcels.splice(parcels.indexOf(later), 1);
    expect(bell.map((b) => [b.to, b.link])).toEqual([['did:person:h-baraka', '/?parcel=w1']]);
    expect(bell[0].body).toBe(`Your parcel is due at ${shop.shopName} while it is closed, from 4 Jan 2027 to 6 Jan 2027. If it gets there while the shop is closed, it is taken to an open shop near it instead, and you are told where to collect it.`);
    expect(mails).toEqual([{ template: 'shop-closed-dates', to: 'baraka@example.com', params: expect.objectContaining({ shop: shop.shopName, from: '2027-01-04', to: '2027-01-06', onTheWay: true }) }]);
    // Called off: those it was told to are told it goes there as planned — the closure as it stood, not as it is now.
    agents.callOffClosure(shop.did, c.closureId, NOW);
    expect(bell.map((b) => b.link)).toEqual(['/?parcel=w1', '/?parcel=w1']);
    expect(bell[1].body).toBe(`${shop.shopName} called off its closure: your parcel goes there as planned.`);
    expect(mails[1].params).toMatchObject({ calledOff: true, onTheWay: true });
  }

  it('2026-12-16 — a moment closed is given back once: "Close for now" during a planned closure never gives the same days twice', () => {
    expect(uncoveredMs(0, 10, [])).toBe(10);
    expect(uncoveredMs(0, 10, [{ from: new Date(2).toISOString(), to: new Date(5).toISOString() }])).toBe(7);
    expect(uncoveredMs(0, 10, [{ from: new Date(0).toISOString(), to: new Date(20).toISOString() }])).toBe(0);
    expect(uncoveredMs(0, 10, [{ from: new Date(1).toISOString(), to: new Date(4).toISOString() }, { from: new Date(3).toISOString(), to: new Date(6).toISOString() }])).toBe(5);
    const readyAt = Date.parse('2027-01-01T09:00:00Z');
    const parcel = { parcelId: 'p9', status: 'Ready_For_Pickup', readyAt: new Date(readyAt).toISOString() } as Parcel;
    const svc = Object.create(ParcelService.prototype) as ParcelService;
    Object.assign(svc, { require: () => parcel, scan: () => undefined });
    const H = 3_600_000;
    // The planned closure: day 2 to day 4 given back when it is over (48 hours).
    expect(svc.giveClosedTimeBack('p9', readyAt + 24 * H, readyAt + 72 * H)).toBe(48 * H);
    // "Close for now" said on day 3 and opened on day 5: only the day after the planned closure is new.
    expect(svc.giveClosedTimeBack('p9', readyAt + 48 * H, readyAt + 96 * H)).toBe(24 * H);
    expect(Date.parse(parcel.readyAt!)).toBe(readyAt + 72 * H);
    // The same span again gives nothing.
    expect(svc.giveClosedTimeBack('p9', readyAt + 24 * H, readyAt + 96 * H)).toBe(0);
  });

  it('when it is over, the days it covered go to its shelf’s free days, its receivers told how many — once', () => {
    const { agents, shop, hours, bell, given } = setUp();
    const c = agents.planClosure(shop.did, { from: ymd(NOW), to: ymd(NOW + 2 * DAY) }, NOW);
    bell.length = 0;
    expect(hours.giveDaysBack(NOW + DAY)).toBe(0); // still going on
    // 2026-12-17 — its days from midnight on the shop's clock (Nairobi, UTC+3), not midnight in UTC.
    const start = Date.parse(`${ymd(NOW)}T00:00:00+03:00`);
    expect(hours.giveDaysBack(start + 3 * DAY)).toBe(2);
    expect(given).toEqual([['p1', start, start + 3 * DAY], ['p2', start, start + 3 * DAY], ['p3', start, start + 3 * DAY]]);
    expect(bell.map((b) => b.title)).toEqual([`${shop.shopName} is open again`, `${shop.shopName} is open again`]);
    expect(bell[0].body).toBe(`${shop.shopName} is open again. 3 days were added to your time to collect your parcel, for the days it was closed.`);
    expect(agents.closuresOf(shop.did, NOW).find((x) => x.closureId === c.closureId)?.timeGivenAt).toBeDefined();
    expect(hours.giveDaysBack(start + 4 * DAY)).toBe(0);
  });

  it('a shop whose hours fell below the least: told on its bell once for those hours, its hours a tap away — never closed', () => {
    const { agents, shop, hours, bell } = setUp();
    agents.get(shop.did).openingHours = { mon: open('08:00', '18:00'), tue: open('08:00', '18:00') };
    expect(hours.tellHoursShort()).toBe(1);
    expect(hours.tellHoursShort()).toBe(0);
    expect(bell).toEqual([{ to: shop.did, kind: 'shop_hours', title: 'Your opening hours are below what a shop keeps', body: 'A shop on SeeBuyGet is open at least 5 days a week, at least 8 hours on each of them. Your hours have 2 such days. Set your hours in Shop settings. SeeBuyGet staff are told too; your shop keeps working.', link: '/?go=hours' }]);
    agents.get(shop.did).openingHours = { mon: open('08:00', '18:00') };
    expect(hours.tellHoursShort()).toBe(1);
    expect(agents.get(shop.did).status).toBe('ACTIVE');
  });

  it('vetting staff: each shop below the least, and each closure still to come or going on — why in its own words, short notice marked', () => {
    const agents = agentService();
    const low = shopIn(agents, { openingHours: { mon: open('08:00', '18:00') }, country: 'NL' });
    const away = shopIn(agents);
    const draft = shopIn(agents, { status: 'DRAFT', openingHours: {} });
    agents.planClosure(away.did, { from: ymd(NOW), to: ymd(NOW + DAY), reason: 'Ill' }, NOW);
    agents.planClosure(away.did, { from: ymd(NOW + 20 * DAY), to: ymd(NOW + 22 * DAY) }, NOW);
    const rows = shopHoursWatch(agents, NOW + 1000);
    expect(rows.map((r) => r.did)).toEqual([low.did, away.did]);
    expect(rows.map((r) => r.did)).not.toContain(draft.did);
    expect(rows[0]).toEqual({ did: low.did, shopName: low.shopName, country: 'NL', fullDays: 1, leastDays: 5, leastDayHours: 8, closures: [], year: { year: '2026', closedDays: 0, left: 42, most: 42 } });
    // 2026-12-16 (E11) — with its closed days this year: 15 and 16 December (the January closure is next year's).
    expect(rows[1].year).toEqual({ year: '2026', closedDays: 2, left: 40, most: 42 });
    expect(rows[1].closures.map((c) => [c.from, c.to, c.reason, c.shortNotice, c.now])).toEqual([
      [ymd(NOW), ymd(NOW + DAY), 'Ill', true, true],
      [ymd(NOW + 20 * DAY), ymd(NOW + 22 * DAY), undefined, undefined, undefined],
    ]);
    expect(shopHoursWatch(agents, NOW + 30 * DAY).map((r) => r.did)).toEqual([low.did]);
  });
});

/*
 * 2026-12-17 — A SHOP'S HOURS ON ITS OWN CLOCK (the coordinator, from the front page's "near you"): "08:00" is eight on the shop's
 * wall, three hours before 08:00 UTC in Nairobi. Read in UTC only where no one clock can be said for the shop.
 */
describe('a shop’s hours are read on its own clock', () => {
  const NAIROBI: WeeklyHours = { mon: { open: '08:00', close: '17:00' } };
  const nairobi = shopClock('KE', { lat: -1.2864, lng: 36.8172 }, Date.parse('2026-12-21T05:00:00Z'));

  it('a Nairobi shop that opens at 08:00 is open at 08:30 its time (05:30 UTC), and not at 17:30 its time', () => {
    expect(nairobi).toBe('Africa/Nairobi');
    expect(isOpenAt(NAIROBI, new Date('2026-12-21T05:30:00Z'), undefined, nairobi)).toBe(true);
    expect(isOpenAt(NAIROBI, new Date('2026-12-21T14:30:00Z'), undefined, nairobi)).toBe(false);
    // Without a clock, the old reading in UTC stands.
    expect(isOpenAt(NAIROBI, new Date('2026-12-21T05:30:00Z'))).toBe(false);
  });

  it('a parcel arriving at 06:00 its time is ready at 08:00 its time; after closing, the next day it opens', () => {
    expect(nextOpenAt(NAIROBI, new Date('2026-12-21T03:00:00Z'), undefined, nairobi).toISOString()).toBe('2026-12-21T05:00:00.000Z');
    expect(nextOpenAt(NAIROBI, new Date('2026-12-21T15:00:00Z'), undefined, nairobi).toISOString()).toBe('2026-12-28T05:00:00.000Z');
    // Open already: the very moment.
    expect(nextOpenAt(NAIROBI, new Date('2026-12-21T06:00:00Z'), undefined, nairobi).toISOString()).toBe('2026-12-21T06:00:00.000Z');
    // A Monday it planned to be closed, by its own days: the Monday after.
    const c = closurePlanned([], { from: '2026-12-21', to: '2026-12-21' }, NOW);
    expect(nextOpenAt(NAIROBI, new Date('2026-12-21T03:00:00Z'), [c], nairobi).toISOString()).toBe('2026-12-28T05:00:00.000Z');
  });

  it('no clock where a country keeps several and nothing says which; a country of one clock gives it', () => {
    expect(shopClock('CD', undefined, NOW)).toBeUndefined();
    expect(shopClock('KE', undefined, NOW)).toBe('Africa/Nairobi');
    expect(shopClock(undefined, undefined, NOW)).toBeUndefined();
  });

  it('open now, the one rule: its switch AND its hours; where the hours cannot say, its switch', () => {
    const shop = { openState: 'open', openingHours: NAIROBI };
    const at0830 = Date.parse('2026-12-21T05:30:00Z');
    const at2000 = Date.parse('2026-12-21T17:00:00Z');
    expect(openNow(shop, nairobi, at0830)).toBe(true);
    expect(openNow(shop, nairobi, at2000)).toBe(false); // the switch says open, the hours closed: not open
    expect(hoursSayOpen(shop, nairobi, at2000)).toBe(false);
    expect(openNow({ ...shop, openState: 'closed' }, nairobi, at0830)).toBe(false); // the hours say open, the switch closed
    expect(hoursSayOpen(shop, nairobi, at0830)).toBe(true);
    expect(openNow(shop, undefined, at2000)).toBe(true); // no clock: the switch
    expect(hoursSayOpen(shop, undefined, at2000)).toBeUndefined();
    expect(openNow({ openState: 'open', openingHours: {} }, nairobi, at2000)).toBe(true); // no hours kept yet: the switch
  });
});

/*
 * 2026-12-17 — A SHOP'S WHOLE WEEK, AS THE PUBLIC READS IT (the coordinator: "Showing the whole week of hours would be clearer").
 */
describe('a shop’s week on a public card', () => {
  const closure = (from: string, to: string, over: Partial<ShopClosure> = {}): ShopClosure => ({ closureId: `clo_${from}`, from, to, plannedAt: '2026-12-01T00:00:00Z', ...over });

  it('runs Sunday to Saturday, a closed day with no span, as the shop set it; nothing where it set no hours', () => {
    const week = publicWeek({ ...FIVE_OF_EIGHT, sat: open('09:00', '13:00') });
    expect(week).toEqual([[], [['08:00', '16:00']], [['08:00', '16:00']], [['08:00', '16:00']], [['08:00', '16:00']], [['08:00', '16:00']], [['09:00', '13:00']]]);
    // 2026-12-17 — a period closing at or before it opens closes after midnight: said on the day it opens. A lunch break says two.
    expect(publicWeek({ mon: open('18:00', '02:00') })?.[1]).toEqual([['18:00', '02:00']]);
    expect(publicWeek({ mon: { ...open('14:00', '18:00'), more: [open('08:00', '12:00')] } })?.[1]).toEqual([['08:00', '12:00'], ['14:00', '18:00']]);
    expect(publicWeek({})).toBeUndefined();
    expect(publicWeek({ mon: null, sun: null })).toBeUndefined();
    expect(publicWeek(undefined)).toBeUndefined();
  });

  it('says the closures going on or starting within a fortnight, on the shop’s clock, days only', () => {
    const nairobi = 'Africa/Nairobi';
    const kept = [closure('2026-12-24', '2026-12-26', { reason: 'Family' }), closure('2026-12-29', '2027-01-02'), closure('2026-12-20', '2026-12-21', { cancelledAt: '2026-12-01T00:00:00Z' })];
    expect(closedDaysWithin(kept, nairobi, NOW)).toEqual([{ from: '2026-12-24', to: '2026-12-26' }]);
    // A day later, the second starts on the 14th day counted from today: said.
    expect(closedDaysWithin(kept, nairobi, NOW + 1 * DAY).map((c) => c.from)).toEqual(['2026-12-24', '2026-12-29']);
    // One going on is said; one over is not.
    expect(closedDaysWithin([closure('2026-12-14', '2026-12-16')], nairobi, NOW)).toEqual([{ from: '2026-12-14', to: '2026-12-16' }]);
    expect(closedDaysWithin([closure('2026-12-10', '2026-12-12')], nairobi, NOW)).toEqual([]);
  });

  it('on a card: its week and the clock it is read on only where it set hours; its closures where it has any; never why', () => {
    const shop = { openingHours: FIVE_OF_EIGHT, closures: [closure('2026-12-24', '2026-12-26', { reason: 'Family' })], location: { lat: -1.28, lng: 36.82 } };
    const card = shopWeekOf(shop, 'KE', NOW);
    expect(card).toEqual({ week: publicWeek(FIVE_OF_EIGHT), clock: 'Africa/Nairobi', closedDays: [{ from: '2026-12-24', to: '2026-12-26' }] });
    expect(JSON.stringify(card)).not.toContain('Family');
    expect(shopWeekOf({ ...shop, closures: [] }, 'KE', NOW)).toEqual({ week: publicWeek(FIVE_OF_EIGHT), clock: 'Africa/Nairobi' });
    expect(shopWeekOf({ ...shop, openingHours: {} }, 'KE', NOW)).toEqual({ closedDays: [{ from: '2026-12-24', to: '2026-12-26' }] });
    expect(shopWeekOf({ openingHours: {}, location: shop.location }, 'KE', NOW)).toEqual({});
    // No one clock can be said: the week, and no clock.
    expect(shopWeekOf({ openingHours: FIVE_OF_EIGHT }, undefined, NOW)).toEqual({ week: publicWeek(FIVE_OF_EIGHT) });
    // A card that carries the closures its own way (the shop picker's `closures`) asks for the week alone.
    expect(shopWeekOf(shop, 'KE', NOW, false)).toEqual({ week: publicWeek(FIVE_OF_EIGHT), clock: 'Africa/Nairobi' });
  });

  it('says what the shop set in the Shop app, day for day: a weekday it closes is closed, Sunday first', () => {
    const svc = agentService();
    const shop = shopIn(svc);
    // As the Shop app sends them: every day, Sunday first, a day unticked as null — here closed on Wednesday and Sunday.
    const set = { sun: null, mon: open('08:00', '18:00'), tue: open('07:30', '17:30'), wed: null, thu: open('08:00', '18:00'), fri: open('08:00', '18:00'), sat: open('09:00', '17:00') };
    svc.setHours(shop.did, set);
    const card = shopWeekOf(svc.get(shop.did), 'KE', NOW);
    expect(card.week).toEqual([[], [['08:00', '18:00']], [['07:30', '17:30']], [], [['08:00', '18:00']], [['08:00', '18:00']], [['09:00', '17:00']]]);
    expect(card.clock).toBe('Africa/Nairobi');
  });
});

/*
 * 2026-12-17 — A LUNCH BREAK AND HOURS PAST MIDNIGHT (the coordinator, by the common practice of Google Business Profile and
 * OpenStreetMap's opening_hours): up to three periods a day; a close after midnight belongs to the day it opened.
 */
describe('a shop’s periods: a lunch break, and hours past midnight', () => {
  const nairobi = 'Africa/Nairobi';
  // Monday 21 December 2026 on Nairobi's clock (UTC+3): at(h, m) is that hour there, as an instant.
  const at = (day: number, h: number, m = 0) => Date.UTC(2026, 11, day, h - 3, m);
  const LUNCH: WeeklyHours = { mon: { open: '08:00', close: '12:00', more: [{ open: '13:00', close: '17:00' }] } };
  const NIGHT: WeeklyHours = { fri: { open: '18:00', close: '02:00' }, sat: { open: '10:00', close: '14:00' } };

  /**
   * THE SAME CASES THE SHOP APP MARKS A ROW BY (frontend shared/hours-problem.test.ts: same names, same answers). null: kept; else the
   * refusal's phrase.
   */
  const CASES: Array<[string, unknown, string | null]> = [
    ['one period', { mon: open('08:00', '17:00') }, null],
    ['a lunch break', { mon: { ...open('08:00', '12:00'), more: [open('13:00', '17:00')] } }, null],
    ['three periods', { mon: { ...open('07:00', '10:00'), more: [open('11:00', '14:00'), open('15:00', '19:00')] } }, null],
    ['periods out of order', { mon: { ...open('13:00', '17:00'), more: [open('08:00', '12:00')] } }, null],
    ['periods that touch', { mon: { ...open('08:00', '12:00'), more: [open('12:00', '17:00')] } }, null],
    ['past midnight', { fri: open('18:00', '02:00') }, null],
    ['until midnight', { fri: open('18:00', '00:00') }, null],
    ['past midnight, the next day opening after', { fri: open('18:00', '02:00'), sat: open('02:00', '06:00') }, null],
    ['all day', { mon: open('00:00', '23:59') }, null],
    ['closes when it opens', { mon: open('08:00', '08:00') }, 'refuse.agent.hoursSameTime'],
    ['four periods', { mon: { ...open('06:00', '07:00'), more: [open('08:00', '09:00'), open('10:00', '11:00'), open('12:00', '13:00')] } }, 'refuse.agent.hoursTooMany'],
    ['periods that overlap', { mon: { ...open('08:00', '13:00'), more: [open('12:00', '17:00')] } }, 'refuse.agent.hoursOverlap'],
    ['past midnight before a later period', { mon: { ...open('20:00', '02:00'), more: [open('22:00', '23:00')] } }, 'refuse.agent.hoursOverlap'],
    ['past midnight into the next day’s hours', { fri: open('18:00', '03:00'), sat: open('02:00', '06:00') }, 'refuse.agent.hoursOverlap'],
    ['past midnight on Saturday into Sunday’s', { sat: open('20:00', '01:00'), sun: open('00:30', '05:00') }, 'refuse.agent.hoursOverlap'],
    ['not a time', { mon: open('8:00', '17:00') }, 'refuse.agent.hoursNotAWeek'],
    ['a later period not a time', { mon: { ...open('08:00', '12:00'), more: [{ open: '13:00' }] } }, 'refuse.agent.hoursNotAWeek'],
  ];
  it.each(CASES)('%s', (_name, input, key) => {
    let got: string | null = null;
    try {
      hoursAsSet(input);
    } catch (e) {
      got = (e as { said?: { key?: string } }).said?.key ?? 'not said';
    }
    expect(got).toBe(key);
  });

  it('keeps the periods in order of opening, the first as open/close and the others after it', () => {
    expect(hoursAsSet({ mon: { ...open('13:00', '17:00'), more: [open('08:00', '12:00')] } })).toEqual({ mon: { ...open('08:00', '12:00'), more: [open('13:00', '17:00')] } });
    expect(hoursAsSet({ mon: { ...open('08:00', '17:00'), more: [] } })).toEqual({ mon: open('08:00', '17:00') });
  });

  it('counts a day’s periods together toward its hours, past midnight to its close', () => {
    expect(dayOpenHours(LUNCH.mon)).toBe(8);
    expect(dayOpenHours(NIGHT.fri)).toBe(8);
    expect(fullDaysOf({ ...LUNCH, tue: LUNCH.mon, wed: LUNCH.mon, thu: LUNCH.mon, fri: NIGHT.fri })).toBe(5);
    // Hours kept before (one period, the same day) read as they did.
    expect(dayOpenHours(open('08:00', '16:00'))).toBe(8);
  });

  it('a lunch break: closed in it, open after; a parcel arriving in it is ready when it opens again', () => {
    expect(isOpenAt(LUNCH, new Date(at(21, 11)), undefined, nairobi)).toBe(true);
    expect(isOpenAt(LUNCH, new Date(at(21, 12, 30)), undefined, nairobi)).toBe(false);
    expect(isOpenAt(LUNCH, new Date(at(21, 13, 30)), undefined, nairobi)).toBe(true);
    expect(nextOpenAt(LUNCH, new Date(at(21, 12, 30)), undefined, nairobi).getTime()).toBe(at(21, 13));
    expect(openUntil({ openingHours: LUNCH }, nairobi, at(21, 11))).toBe('12:00');
    expect(nextOpening({ openingHours: LUNCH }, nairobi, at(21, 12, 30))).toEqual({ day: 'mon', at: '13:00', today: true });
    expect(hoursOnDay({ openingHours: LUNCH }, nairobi, at(21, 9), 0)).toEqual({ day: 'mon', periods: [['08:00', '12:00'], ['13:00', '17:00']] });
  });

  it('past midnight: Friday’s period runs into Saturday on the shop’s clock, and belongs to Friday', () => {
    // Friday 25 December 23:00, Saturday 01:30: open; Saturday 02:30: closed until Saturday 10:00.
    expect(isOpenAt(NIGHT, new Date(at(25, 23)), undefined, nairobi)).toBe(true);
    expect(isOpenAt(NIGHT, new Date(at(26, 1, 30)), undefined, nairobi)).toBe(true);
    expect(isOpenAt(NIGHT, new Date(at(26, 2, 30)), undefined, nairobi)).toBe(false);
    expect(nextOpenAt(NIGHT, new Date(at(26, 2, 30)), undefined, nairobi).getTime()).toBe(at(26, 10));
    expect(openUntil({ openingHours: NIGHT }, nairobi, at(26, 1, 30))).toBe('02:00');
    // Read in UTC it would be another hour: 02:30 in Nairobi is 23:30 on Friday in UTC, open by that reading. The shop's clock decides.
    expect(isOpenAt(NIGHT, new Date(at(26, 2, 30)))).toBe(true);
    // A Friday it planned to be closed: its night is closed too, past midnight; a closed Saturday leaves Friday's night open.
    const friday = closurePlanned([], { from: '2026-12-25', to: '2026-12-25' }, NOW, undefined, nairobi);
    const saturday = closurePlanned([], { from: '2026-12-26', to: '2026-12-26' }, NOW, undefined, nairobi);
    expect(isOpenAt(NIGHT, new Date(at(26, 1, 30)), [friday], nairobi)).toBe(false);
    expect(isOpenAt(NIGHT, new Date(at(26, 1, 30)), [saturday], nairobi)).toBe(true);
    expect(isOpenAt(NIGHT, new Date(at(26, 11)), [saturday], nairobi)).toBe(false);
  });

  it('a closure’s days are the shop’s own: from midnight on its clock, not midnight in UTC', () => {
    const c = closurePlanned([], { from: '2026-12-24', to: '2026-12-24' }, NOW, undefined, nairobi);
    // 00:30 on the 24th in Nairobi is 21:30 on the 23rd in UTC: closed on the shop's clock, not in UTC.
    expect(closureAt([c], at(24, 0, 30), nairobi)?.closureId).toBe(c.closureId);
    expect(closureAt([c], at(24, 0, 30))).toBeUndefined();
    // 23:30 on the 24th there is 20:30 UTC, still the 24th: closed; 00:30 on the 25th there is open again.
    expect(closureAt([c], at(24, 23, 30), nairobi)).toBeDefined();
    expect(closureAt([c], at(25, 0, 30), nairobi)).toBeUndefined();
    expect(closureSpan(c, nairobi)).toEqual({ start: at(24, 0), end: at(25, 0) });
    // The shop's service reads them on its clock too: a Nairobi shop is closed at 00:30 on its first day.
    const svc = agentService();
    const shop = shopIn(svc, { closures: [c] });
    expect(svc.closedNow(shop.did, at(24, 0, 30))).toBe(true);
    expect(svc.closedNow(shop.did, at(25, 0, 30))).toBe(false);
  });

  it('a closure’s first day is weighed against today on the shop’s clock: at 01:00 in Nairobi (22:00 UTC the day before)', () => {
    // 22:00 UTC on 20 December is 01:00 on 21 December in Nairobi: a closure from the 21st starts today, not tomorrow.
    const late = Date.UTC(2026, 11, 20, 22);
    expect(closurePlanned([], { from: '2026-12-21', to: '2026-12-21' }, late, undefined, nairobi).shortNotice).toBe(true);
    // Its day the 20th is over on the shop's clock: refused as in the past.
    expect(errorOf(() => closurePlanned([], { from: '2026-12-20', to: '2026-12-20' }, late, undefined, nairobi))?.code).toBe('INVALID_INPUT');
    expect(errorOf(() => closurePlanned([], { from: '2026-12-20', to: '2026-12-20' }, late))).toBeUndefined();
  });
});
