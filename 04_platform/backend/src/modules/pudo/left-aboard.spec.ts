import { LeftAboardService, nextMorning } from './left-aboard.service';
import { MonitorService } from './monitor.service';
import { sayEnglish, type Said } from './notice-words/say';
import { CARGO_AFTER_SHIFT_MIN } from './pudo.config';
import type { Tote } from './pudo.types';
import { momentAt } from './fleet-clock';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';

/**
 * 2026-12-17 — BAGS KEPT ABOARD WHEN A SHIFT ENDS (E13, the owner: "answer b, allowed with a reason"; left-aboard.service.ts). The
 * driver's door asks why in one tap, refused in words before anything ends; each parcel's trail says why; each bag's next shop or hub
 * is told once, opening where the bag is expected; and a bag on a local run still aboard the next morning is a line for staff, while
 * a run over several days waits for its planned arrival.
 */
describe('bags kept aboard when a shift ends (E13)', () => {
  const HOUR = 3_600_000;
  const DRIVER = 'did:glos:driver-amos';
  // Ended at 19:00 in Nairobi (UTC+3), on 2026-12-17.
  const ENDED = '2026-12-17T16:00:00.000Z';
  let bags: Tote[];
  let notes: Array<{ ids: readonly string[]; by: string; note: Said; why: string; at: string }>;
  let notify: jest.Mock;
  let handlers: Map<string, (e: { payload: unknown }) => void>;
  let plans: Record<string, { pickupReadyAt?: string; expectedAt?: string }>;
  let service: LeftAboardService;
  let hubAsk: ((toteId: string) => unknown) | undefined;

  const bag = (over: Partial<Tote> = {}): Tote =>
    ({ toteId: `tote_${over.code ?? 'BAG-A1'}`, code: 'BAG-A1', status: 'in_transit', carriedBy: DRIVER, locationId: 'bus:B-1', destinationNodeId: 'mdp_kisumu', parcels: ['P-1', 'P-2'], unitsUsed: 2, weightKg: 3, ...over }) as Tote;

  beforeEach(() => {
    bags = [bag()];
    notes = [];
    plans = {};
    hubAsk = undefined;
    notify = jest.fn(async () => ({}));
    handlers = new Map();
    const totes = {
      heldBy: (did: string) => bags.filter((t) => t.carriedBy === did || t.claimedBy === did),
      byIdMaybe: (id: string) => bags.find((t) => t.toteId === id),
    };
    const parcels = {
      noteLeftAboard: (ids: readonly string[], by: string, note: Said, why: string, at: string) => {
        notes.push({ ids, by, note, why, at });
        return ids.length;
      },
      get: (id: string) => ({ parcelId: id, plan: plans[id] }),
    };
    const fleet = { get: (id: string) => ({ assignmentId: id, endedAt: ENDED }) };
    const drivers = { find: () => ({ did: DRIVER, displayName: 'Amos', badgeId: 'B-1' }), byBadge: (b: string) => (b === 'B-1' ? { did: DRIVER } : undefined) };
    const agents = { find: (id: string) => (id === 'did:glos:shop-cbd' ? { did: id, shopName: 'CBD Shop' } : undefined), countryOf: () => 'KE' };
    const mdps = {
      find: (id: string) => (id === 'mdp_kisumu' ? { mdpId: id, did: 'did:glos:hub-kisumu', name: 'Kisumu Sort' } : undefined),
      countryOf: () => 'KE',
      registerLeftAboard: (fn: (toteId: string) => unknown) => (hubAsk = fn),
    };
    const events = { subscribe: (type: string, fn: (e: { payload: unknown }) => void) => handlers.set(type, fn) };
    service = new LeftAboardService(totes as never, parcels as never, fleet as never, drivers as never, agents as never, mdps as never, { notify } as never, events as never);
    service.onApplicationBootstrap();
  });

  it('no bag aboard: nothing is asked, whatever was sent', () => {
    bags = [];
    expect(() => service.assertReason(DRIVER)).not.toThrow();
    expect(service.record(DRIVER, { assignmentId: 'asg_1', endedAt: ENDED }, { why: 'breakdown' })).toEqual([]);
  });

  it('bags aboard and no reason: refused in words, with the bags, before anything is written', () => {
    expect(() => service.assertReason(DRIVER)).toThrow('Bag BAG-A1 is still aboard. Say why it stays with you before you end your shift.');
    bags.push(bag({ toteId: 'tote_2', code: 'BAG-B2' }));
    expect(() => service.assertReason(DRIVER, 'because')).toThrow('2 bags are still aboard (BAG-A1, BAG-B2)');
    // Another reason takes a few words.
    expect(() => service.assertReason(DRIVER, 'other', ' x ')).toThrow('Say in a few words why the bags stay aboard');
    expect(() => service.assertReason(DRIVER, 'other', 'Flat tyre, no spare')).not.toThrow();
    expect(() => service.assertReason(DRIVER, 'breakdown')).not.toThrow();
    // A bag only claimed, not yet aboard, asks nothing.
    bags = [bag({ status: 'claimed', carriedBy: undefined, claimedBy: DRIVER })];
    expect(() => service.assertReason(DRIVER)).not.toThrow();
    expect(notes).toEqual([]);
  });

  it('each parcel’s step says why, by the driver who said it; the driver’s own words stay off it', () => {
    const kept = service.record(DRIVER, { assignmentId: 'asg_1', endedAt: ENDED }, { why: 'other', words: '  Road flooded at Ahero  ' });
    expect(kept).toEqual([expect.objectContaining({ code: 'BAG-A1', why: 'other', words: 'Road flooded at Ahero', next: expect.objectContaining({ kind: 'hub', name: 'Kisumu Sort' }) })]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ ids: ['P-1', 'P-2'], by: 'Amos', why: 'other', at: ENDED });
    expect(sayEnglish(notes[0].note)).toBe('kept aboard its vehicle when the shift ended: another reason the driver gave');
    expect(sayEnglish(notes[0].note)).not.toContain('Ahero');
    // Once for a shift: asked again, nothing more is written.
    expect(service.record(DRIVER, { assignmentId: 'asg_1', endedAt: ENDED }, { why: 'breakdown' })).toEqual([]);
    expect(notes).toHaveLength(1);
  });

  it('each bag’s next hub or shop is told once, opening where the bag is expected', async () => {
    bags.push(bag({ toteId: 'tote_2', code: 'BAG-B2', destinationNodeId: 'did:glos:shop-cbd' }), bag({ toteId: 'tote_3', code: 'BAG-C3' }));
    service.record(DRIVER, { assignmentId: 'asg_1', endedAt: ENDED }, { why: 'breakdown' });
    const calls = notify.mock.calls as Array<[string, { kind: string; link: string; tag: string; title: string; body: string }]>;
    expect(calls.map(([did, n]) => [did, n.kind, n.link])).toEqual([
      ['did:glos:hub-kisumu', 'bag_left_aboard', '/?go=home'],
      ['did:glos:shop-cbd', 'bag_left_aboard', '/?go=receivebag'],
    ]);
    const hub = calls[0][1];
    expect(hub.title).toBe('2 bags for you stay on their vehicle');
    expect(hub.body).toBe('Amos ended their shift with BAG-A1 and BAG-C3 still aboard: a breakdown. Expect them on a later shift.');
    expect(hub.tag).toBe('left-aboard:mdp_kisumu:asg_1');
    // The hub's Coming in reads it while the bag is still aboard; once it moves on, no more.
    expect(hubAsk?.('tote_BAG-A1')).toEqual({ why: 'breakdown', at: ENDED });
    bags[0] = { ...bags[0], status: 'free', carriedBy: undefined };
    expect(hubAsk?.('tote_BAG-A1')).toBeUndefined();
  });

  it('staff are told the next morning on the bag’s country’s clock; a run over several days not before its planned arrival', () => {
    const morning = momentAt('2026-12-18', 8 * 60, 'Africa/Nairobi');
    expect(nextMorning(Date.parse(ENDED), 'Africa/Nairobi')).toBe(morning);
    // Ended after midnight and before the morning: that same morning.
    expect(nextMorning(Date.parse('2026-12-17T23:30:00.000Z'), 'Africa/Nairobi')).toBe(morning);
    expect(service.chaseFrom('breakdown', ENDED, 'KE')).toBe(morning);
    // A run over several days: from its planned arrival, where that is later than the morning…
    const arrival = '2026-12-20T09:00:00.000Z';
    expect(service.chaseFrom('several_days', ENDED, 'KE', arrival)).toBe(Date.parse(arrival));
    // …and from the morning where it has passed already.
    expect(service.chaseFrom('several_days', ENDED, 'KE', '2026-12-17T10:00:00.000Z')).toBe(morning);
    // No reason given — ended by staff, or for the driver: chased as every day's end with cargo aboard always was.
    expect(service.chaseFrom('staff', ENDED, 'KE')).toBe(Date.parse(ENDED) + CARGO_AFTER_SHIFT_MIN * 60_000);
    // On a bag claimed on a road route, its parcels' earliest due time is its planned arrival.
    plans = { 'P-1': { pickupReadyAt: '2026-12-21T09:00:00.000Z' }, 'P-2': { pickupReadyAt: '2026-12-22T09:00:00.000Z', expectedAt: '2026-12-20T12:00:00.000Z' } };
    bags = [bag({ roadClaimedOn: { from: 'NL', to: 'BG', hubMdpId: 'mdp_sofia', hubName: 'Sofia', fleetDid: 'did:f', fleetName: 'Balkan Line' } })];
    const [kept] = service.record(DRIVER, { assignmentId: 'asg_2', endedAt: ENDED }, { why: 'several_days' });
    expect(kept).toMatchObject({ severalDays: true, plannedArrival: '2026-12-20T12:00:00.000Z', chaseFrom: '2026-12-20T12:00:00.000Z' });
  });

  it('the morning line: the case opens from the morning for a local run, not half an hour after the shift', () => {
    service.record(DRIVER, { assignmentId: 'asg_1', endedAt: ENDED }, { why: 'closed' });
    const monitor = new MonitorService(
      { find: () => undefined } as never,
      { list: () => [] } as never,
      {} as never,
      {} as never,
      {} as never,
      { list: () => bags } as never,
      undefined,
      undefined,
      { list: () => [{ driverDid: DRIVER, endedAt: ENDED, status: 'ended' }], activeForDriver: () => undefined } as never,
      { get: () => ({ displayName: 'Amos', badgeId: 'B-1' }) } as never,
      undefined,
      service,
    );
    const cargo = (now: number) => (monitor as unknown as { cargoAfterShift(now: number): Array<{ subject: string; detail: string }> }).cargoAfterShift(now);
    const morning = momentAt('2026-12-18', 8 * 60, 'Africa/Nairobi');
    // The evening, and the night: nothing for staff.
    expect(cargo(Date.parse(ENDED) + 2 * HOUR)).toEqual([]);
    expect(cargo(morning - 60_000)).toEqual([]);
    // The morning, still aboard: a line, with why.
    expect(cargo(morning)).toEqual([expect.objectContaining({ subject: 'B-1', detail: expect.stringContaining('1 bag aboard · kept aboard: the hub or shop was closed') })]);
    // The case lists the bag: why, where it goes, from when staff were told.
    expect(service.rowsOf('B-1')).toEqual([expect.objectContaining({ code: 'BAG-A1', why: 'closed', next: 'Kisumu Sort', nextKind: 'hub', chaseFrom: new Date(morning).toISOString() })]);
    // A bag nobody said anything of is chased as before, half an hour after.
    bags.push(bag({ toteId: 'tote_9', code: 'BAG-Z9' }));
    expect(cargo(Date.parse(ENDED) + 2 * HOUR)).toEqual([expect.objectContaining({ detail: expect.stringContaining('1 bag aboard') })]);
  });

  /* 2026-12-17 (round 5) — an app that listed no bag gets the server's count in the refusal, and asks why in the same sheet. */
  it('the refusal carries how many bags the server found, and their codes', () => {
    bags.push(bag({ toteId: 'tote_2', code: 'BAG-B2' }), bag({ toteId: 'tote_3', code: 'BAG-C3' }));
    let caught: unknown;
    try {
      service.assertReason(DRIVER);
    } catch (e) {
      caught = e;
    }
    expect((caught as { params?: unknown }).params).toEqual({ field: 'leftAboard', count: 3, bags: ['BAG-A1', 'BAG-B2', 'BAG-C3'] });
  });

  /* 2026-12-17 (round 5) — a driver's shifts of the last 30 days ended with bags aboard, by reason: a count, kept no longer than read. */
  it('counts a driver’s shifts of the last 30 days ended with bags aboard, by reason, and forgets older ones', () => {
    const DAY = 86_400_000;
    const now = Date.parse(ENDED);
    const at = (daysAgo: number) => new Date(now - daysAgo * DAY).toISOString();
    service.record(DRIVER, { assignmentId: 'asg_old', endedAt: at(40) }, { why: 'closed' }, now - 40 * DAY);
    // Thirty and a half days ago: still kept (a day past the window), not counted.
    service.record(DRIVER, { assignmentId: 'asg_edge', endedAt: at(30.5) }, { why: 'closed' }, now - 30.5 * DAY);
    service.record(DRIVER, { assignmentId: 'asg_a', endedAt: at(20) }, { why: 'breakdown' }, now - 20 * DAY);
    service.record(DRIVER, { assignmentId: 'asg_b', endedAt: at(5) }, { why: 'breakdown' }, now - 5 * DAY);
    service.record(DRIVER, { assignmentId: 'asg_c', endedAt: at(1) }, { why: 'staff' }, now - DAY);
    // Once for a shift: the same shift asked again counts once.
    service.record(DRIVER, { assignmentId: 'asg_c', endedAt: at(1) }, { why: 'other', words: 'again and again' }, now - DAY);
    expect(service.patternOf(DRIVER, now)).toEqual({ days: 30, shifts: 3, reasons: { breakdown: 2, staff: 1 } });
    expect(service.patternOfSubject('B-1', now)).toEqual(service.patternOf(DRIVER, now));
    expect(service.patternOfSubject('nobody', now)).toBeUndefined();
    // Another driver's: nothing of this one's.
    expect(service.patternOf('did:glos:driver-other', now)).toEqual({ days: 30, shifts: 0, reasons: {} });
    // A shift with no bag aboard is no shift ended with bags aboard.
    bags = [];
    service.record(DRIVER, { assignmentId: 'asg_empty', endedAt: at(0) }, { why: 'breakdown' }, now);
    expect(service.patternOf(DRIVER, now).shifts).toBe(3);
    // The one 40 days old was forgotten when a later one was written: kept no longer than the count reads.
    const kept = (service as unknown as { shifts: Map<string, unknown> }).shifts;
    expect(kept.has('asg_old')).toBe(false);
    expect(kept.has('asg_edge')).toBe(true);
  });

  /* 2026-12-17 (round 6) — a driver's count read through their own index: never every driver's shifts, never every bag. */
  it('reads a driver’s count and a shift’s record by their own lookups, not by reading every shift or bag', () => {
    const DAY = 86_400_000;
    const now = Date.parse(ENDED);
    const others = 'did:glos:driver-other';
    service.record(DRIVER, { assignmentId: 'asg_a', endedAt: new Date(now - 2 * DAY).toISOString() }, { why: 'closed' }, now - 2 * DAY);
    bags = [bag({ carriedBy: others })];
    service.record(others, { assignmentId: 'asg_o', endedAt: ENDED }, { why: 'breakdown' }, now);
    const inside = service as unknown as { shifts: { values: () => unknown }; kept: { values: () => unknown } };
    const shiftsRead = jest.spyOn(inside.shifts, 'values');
    const keptRead = jest.spyOn(inside.kept, 'values');
    expect(service.patternOf(DRIVER, now)).toEqual({ days: 30, shifts: 1, reasons: { closed: 1 } });
    expect(service.patternOf(others, now)).toEqual({ days: 30, shifts: 1, reasons: { breakdown: 1 } });
    // Recorded already: asked of the shift alone.
    expect(service.record(others, { assignmentId: 'asg_o', endedAt: ENDED }, { why: 'closed' }, now)).toEqual([]);
    expect(shiftsRead).not.toHaveBeenCalled();
    expect(keptRead).not.toHaveBeenCalled();
    // Every driver's old shifts are still forgotten, at most once an hour: a driver who stopped driving too.
    bags = [bag({ toteId: 'tote_later', code: 'BAG-L1' })];
    service.record(DRIVER, { assignmentId: 'asg_b', endedAt: new Date(now + 40 * DAY).toISOString() }, { why: 'closed' }, now + 40 * DAY);
    const kept = (service as unknown as { shifts: Map<string, unknown> }).shifts;
    expect(kept.has('asg_o')).toBe(false);
    expect(kept.has('asg_b')).toBe(true);
  });

  /* 2026-12-17 (round 6) — an end the phone dated before work done since is not applied over it: refused, with when they worked. */
  it('refuses an end dated before a load, a bag or a parcel the driver worked since; a position is not work; ended now asks nothing', () => {
    const now = Date.parse(ENDED);
    const MIN = 60_000;
    const iso = (ms: number) => new Date(ms).toISOString();
    const shift: { startedAt: string; lastLocatedAt?: string } = { startedAt: iso(now - 180 * MIN) };
    let parcelAct: string | undefined;
    let held: Tote[] = [];
    const asked: Array<{ ids: readonly string[]; since: number }> = [];
    const check = new LeftAboardService(
      { heldBy: () => held } as never,
      // As the parcels answer it: the first act after `since`, or nothing.
      { riderActedSince: (ids: readonly string[], since: number) => (asked.push({ ids, since }), parcelAct && Date.parse(parcelAct) > since ? parcelAct : undefined) } as never,
      { activeForDriver: (did: string) => (did === DRIVER ? shift : undefined) } as never,
      { find: () => ({ did: DRIVER, badgeId: 'B-1' }), countryOfWork: () => 'KE' } as never,
      {} as never,
      { registerLeftAboard: () => undefined } as never,
    );
    const parked = iso(now - 120 * MIN);
    // As the loads answer it: the load's act where it is after `since`, or nothing.
    const loadAt = (when: string) => (since: number) => (Date.parse(when) > since ? when : undefined);
    const refusal = (fn: () => void): { message?: string; params?: unknown } | undefined => {
      try {
        fn();
      } catch (e) {
        return e as { message?: string; params?: unknown };
      }
      return undefined;
    };
    // Nothing done since: nothing asked. The ids asked are their account and their pass.
    expect(refusal(() => check.assertNotWorkedSince(DRIVER, parked, undefined, now))).toBeUndefined();
    expect(asked[0]).toEqual({ ids: [DRIVER, 'B-1'], since: now - 120 * MIN + MIN });
    // Within a minute of the end (two clocks): not work after it.
    parcelAct = iso(now - 120 * MIN + 30_000);
    expect(refusal(() => check.assertNotWorkedSince(DRIVER, parked, undefined, now))).toBeUndefined();
    // A parcel scanned onto them, or off them, an hour after: refused, with the first of what they did since.
    parcelAct = iso(now - 60 * MIN);
    held = [bag({ claimedAt: iso(now - 90 * MIN) } as Partial<Tote>)];
    const r = refusal(() => check.assertNotWorkedSince(DRIVER, parked, loadAt(iso(now - 30 * MIN)), now));
    expect(r?.params).toEqual({ field: 'observedAt', workedAt: iso(now - 90 * MIN) });
    expect(String(r?.message)).toContain('Your shift went on after you ended it');
    // A load alone: refused too.
    parcelAct = undefined;
    held = [];
    expect((refusal(() => check.assertNotWorkedSince(DRIVER, parked, loadAt(iso(now - 30 * MIN)), now))?.params as { workedAt: string }).workedAt).toBe(iso(now - 30 * MIN));
    // The phone was heard from after the work: the end is dated then, after it — not over it.
    shift.lastLocatedAt = iso(now - 10 * MIN);
    expect(refusal(() => check.assertNotWorkedSince(DRIVER, parked, loadAt(iso(now - 30 * MIN)), now))).toBeUndefined();
    delete shift.lastLocatedAt;
    // Ended now (no moment from the phone, or this moment), or not on a shift: nothing to ask.
    expect(refusal(() => check.assertNotWorkedSince(DRIVER, undefined, loadAt(iso(now - 30 * MIN)), now))).toBeUndefined();
    expect(refusal(() => check.assertNotWorkedSince(DRIVER, iso(now), loadAt(iso(now - 30 * MIN)), now))).toBeUndefined();
    expect(refusal(() => check.assertNotWorkedSince('did:glos:nobody', parked, loadAt(iso(now - 30 * MIN)), now))).toBeUndefined();
  });

  it('a shift ended another way (a stop, a lapsed paper) records its bags too, as ended for the driver', async () => {
    handlers.get('pudo.driver_uncoupled')?.({ payload: { assignmentId: 'asg_7', driverDid: DRIVER } });
    expect(notes).toEqual([]);
    await Promise.resolve();
    expect(notes).toEqual([expect.objectContaining({ by: 'SeeBuyGet', why: 'system' })]);
    // The door that ended it with a reason wrote first: the event then writes nothing.
    service.record(DRIVER, { assignmentId: 'asg_8', endedAt: ENDED }, { why: 'breakdown' });
    handlers.get('pudo.driver_uncoupled')?.({ payload: { assignmentId: 'asg_8', driverDid: DRIVER } });
    await Promise.resolve();
    expect(notes.map((n) => n.why)).toEqual(['system', 'breakdown']);
  });

  describe('2026-12-18 (L97) — the country’s rule for bags kept aboard overnight', () => {
    const inKenya = () => Object.assign((service as unknown as { drivers: Record<string, unknown> }).drivers, { countryOfWork: () => 'KE' });
    afterEach(() => useCountryRuleBook(undefined));

    it('not allowed: the end is refused with the bags and what to do, whatever reason is given', () => {
      inKenya();
      useCountryRuleBook(ruleBookOf({ KE: { bags_overnight: { allowed: false, askWhereKept: false } } }));
      expect(() => service.assertReason(DRIVER, 'breakdown')).toThrow('Bag BAG-A1 is still aboard. In this country bags may not stay aboard overnight: hand them in at a hub or a shop, then end your shift.');
      let caught: unknown;
      try {
        service.assertReason(DRIVER, 'several_days');
      } catch (e) {
        caught = e;
      }
      expect((caught as { params?: unknown }).params).toMatchObject({ field: 'bagsOvernight', count: 1, bags: ['BAG-A1'] });
      // No bag aboard: nothing is asked.
      bags = [];
      expect(() => service.assertReason(DRIVER)).not.toThrow();
      // Another country (the defaults): allowed with a reason, as before.
      bags = [bag()];
      useCountryRuleBook(ruleBookOf({ UG: { bags_overnight: { allowed: false, askWhereKept: false } } }));
      expect(() => service.assertReason(DRIVER, 'breakdown')).not.toThrow();
    });

    it('asked where they are kept: refused without one of the places; kept on the bag and the shift, never on a parcel’s step', () => {
      inKenya();
      useCountryRuleBook(ruleBookOf({ KE: { bags_overnight: { allowed: true, askWhereKept: true } } }));
      expect(() => service.assertReason(DRIVER, 'closed')).toThrow('Say where the bags are kept overnight before you end your shift');
      expect(() => service.assertReason(DRIVER, 'closed', undefined, 'garage')).toThrow('Say where the bags are kept overnight');
      expect(() => service.assertReason(DRIVER, 'closed', undefined, 'vehicle_home')).not.toThrow();
      const kept = service.record(DRIVER, { assignmentId: 'asg_w', endedAt: ENDED }, { why: 'closed', keptWhere: 'vehicle_home' }, Date.parse(ENDED));
      expect(kept[0].keptWhere).toBe('vehicle_home');
      expect(service.rowsOf(DRIVER)[0].keptWhere).toBe('vehicle_home');
      expect(service.patternOf(DRIVER, Date.parse(ENDED) + 1000).kept).toEqual({ vehicle_home: 1 });
      expect(sayEnglish(notes[0].note)).not.toMatch(/home/);
    });

    it('not asked (the default): where they are kept is neither asked nor kept, whatever is sent; staff ending asks nothing', () => {
      inKenya();
      expect(() => service.assertReason(DRIVER, 'closed')).not.toThrow();
      const kept = service.record(DRIVER, { assignmentId: 'asg_n', endedAt: ENDED }, { why: 'closed', keptWhere: 'indoors' });
      expect(kept[0].keptWhere).toBeUndefined();
      expect(service.patternOf(DRIVER, Date.parse(ENDED) + 1000).kept).toBeUndefined();
      useCountryRuleBook(ruleBookOf({ KE: { bags_overnight: { allowed: true, askWhereKept: true } } }));
      bags = [bag({ toteId: 'tote_s', code: 'BAG-S1' })];
      expect(service.record(DRIVER, { assignmentId: 'asg_s', endedAt: ENDED }, { why: 'staff', keptWhere: 'indoors' })[0].keptWhere).toBeUndefined();
    });
  });
});
