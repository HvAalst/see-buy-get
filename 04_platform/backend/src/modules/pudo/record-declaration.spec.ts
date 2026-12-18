import { AgentService } from './agent.service';
import { fleetTickCounts, recordKeepsWorking, ruleBookOf, useCountryRuleBook } from './country-checklist';
import { RecordDeclarationService } from './record-declaration.service';
import type { Agent } from './pudo.types';

/*
 * 2026-12-16 — A COUNTRY TURNS THE CRIMINAL RECORD ON AFTER PEOPLE WERE LET IN (E5). Re-screening practice: those already working are
 * asked, and listed for vetting staff, never stopped by the change itself; and nothing is kept where the law asks nothing.
 */
const NOW = Date.parse('2026-12-16T09:00:00Z');
const DAY = 86_400_000;
let seq = 0;
function shopIn(svc: AgentService, over: Partial<Agent> = {}): Agent {
  seq += 1;
  const a = {
    agentId: `agt_${seq}`,
    did: `did:glos:rec${seq}`,
    shopName: `Duka ${seq}`,
    zone: 'Nairobi',
    country: 'KE',
    openState: 'open',
    requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1' },
    status: 'ACTIVE',
    createdAt: new Date(NOW).toISOString(),
    ...over,
  } as Agent;
  (svc as unknown as { agents: { set(k: string, v: Agent): void } }).agents.set(a.did, a);
  return a;
}
const agentService = () => new AgentService(...(Array.from({ length: 10 }, () => ({})) as unknown as ConstructorParameters<typeof AgentService>));

type Drv = { did: string; displayName: string; managerDid?: string; clear?: boolean; recordAskedAt?: string; recordRemindedAt?: string; recordEscalatedAt?: string };
function setUp(ds: Drv[] = [{ did: 'did:glos:drv1', displayName: 'Baraka' }]) {
  const agents = agentService();
  const hubs = [{ mdpId: 'mdp_1', did: 'did:glos:hub1', name: 'Sort One', country: 'KE' }];
  const mdps = {
    list: () => hubs,
    recordMissing: (m: { recordAskedAt?: string; declared?: boolean }) => !m.declared,
    countryOf: (m: { country: string }) => m.country,
    noteRecordAsked: (id: string, now: number) => Object.assign(hubs.find((h) => h.mdpId === id)!, { recordAskedAt: new Date(now).toISOString() }),
    noteRecordReminded: (id: string, now: number) => Object.assign(hubs.find((h) => h.mdpId === id)!, { recordRemindedAt: new Date(now).toISOString() }),
    require: (id: string) => hubs.find((h) => h.mdpId === id)!,
    // 2026-12-18 (L95) — asked again, and held, read from the country's switches as MdpService reads them.
    recordAgain: () => false,
    recordHeld: (m: { declared?: boolean }) => !recordKeepsWorking('KE') && !m.declared,
  };
  const drivers = {
    list: () => ds,
    recordMissing: (d: Drv) => !d.clear,
    homeCountryOf: () => 'KE',
    noteRecordAsked: (did: string, now: number) => Object.assign(ds.find((d) => d.did === did)!, { recordAskedAt: new Date(now).toISOString() }),
    noteRecordReminded: (did: string, now: number) => Object.assign(ds.find((d) => d.did === did)!, { recordRemindedAt: new Date(now).toISOString() }),
    noteRecordEscalated: (did: string, now: number) => Object.assign(ds.find((d) => d.did === did)!, { recordEscalatedAt: new Date(now).toISOString() }),
    // 2026-12-18 (L95 (6), (7)) — the office ticks only where the country counts it; held where the country turned working off.
    officeTicks: (d: Drv) => Boolean(d.managerDid) && fleetTickCounts('KE'),
    recordAgain: () => false,
    recordHeld: (d: Drv) => !recordKeepsWorking('KE') && !d.clear,
  };
  const bell: Array<{ to: string; kind: string; title: string; body: string; link?: string }> = [];
  const notifications = { notify: async (to: string, n: { kind: string; title: string; body: string; link?: string }) => (bell.push({ to, kind: n.kind, title: n.title, body: n.body, link: n.link }), {}) };
  const fleets = { get: (did: string) => (did === 'did:glos:fleet1' ? { companyName: 'Haraka Fleet', contactPhone: '+254700000001' } : (() => { throw new Error('no fleet'); })()) };
  const svc = new RecordDeclarationService(agents, mdps as never, drivers as never, notifications as never, fleets as never);
  return { agents, svc, bell };
}

describe('a declaration missing (E5)', () => {
  afterEach(() => useCountryRuleBook(undefined));

  it('where the law asks nothing, nobody is listed, asked or let declare — and nothing is kept', () => {
    useCountryRuleBook(ruleBookOf({}));
    const { agents, svc, bell } = setUp();
    const shop = shopIn(agents);
    expect(svc.missing().filter((r) => r.kind === 'shop')).toEqual([]);
    expect(svc.shopMissing(shop.did)).toBe(false);
    expect(() => agents.declareRecord(shop.did, NOW)).toThrow(/asks no criminal record/);
    expect(agents.get(shop.did).recordDeclaredAt).toBeUndefined();
    expect(agents.get(shop.did).requirements?.criminalRecordClear).toBeUndefined();
    svc.ask(NOW);
    expect(bell.filter((b) => b.to === shop.did)).toEqual([]);
  });

  it('turned on: a shop let in before is listed and asked once on its bell, the notice opening its home; it keeps working', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub', 'driver'] } } as never }));
    const { agents, svc, bell } = setUp();
    const shop = shopIn(agents, { shopName: 'Amani Duka' });
    const clean = shopIn(agents, { requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL', criminalRecordClear: true } });
    const draft = shopIn(agents, { status: 'DRAFT' });
    const rows = svc.missing();
    expect(rows.map((r) => [r.kind, r.id])).toEqual([['shop', shop.did], ['hub', 'mdp_1'], ['driver', 'did:glos:drv1']]);
    expect(rows.map((r) => r.id)).not.toContain(clean.did);
    expect(rows.map((r) => r.id)).not.toContain(draft.did);
    expect(svc.shopMissing(shop.did)).toBe(true);
    expect(svc.ask(NOW)).toBe(2);
    expect(bell.map((b) => [b.to, b.kind, b.link])).toEqual([
      [shop.did, 'record_declaration', '/?go=home'],
      ['did:glos:hub1', 'record_declaration', '/?go=home'],
    ]);
    expect(bell[0].title).toBe('Your declaration of a clean criminal record');
    expect(svc.ask(NOW + 3_600_000)).toBe(0);
    expect(svc.missing()[0]).toMatchObject({ kind: 'shop', askedAt: new Date(NOW).toISOString() });
    // Never stopped by it.
    expect(agents.get(shop.did).status).toBe('ACTIVE');
    // Declared: off the list, kept with when.
    agents.declareRecord(shop.did, NOW + 1000);
    expect(svc.shopMissing(shop.did)).toBe(false);
    expect(agents.get(shop.did).recordDeclaredAt).toBe(new Date(NOW + 1000).toISOString());
    expect(svc.missing().map((r) => r.id)).not.toContain(shop.did);
  });

  it('2026-12-16 — whoever was asked and is silent is reminded once, 14 days after; missing over 30 days, staff are told', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub', 'driver'] } } as never }));
    const { agents, svc, bell } = setUp();
    const shop = shopIn(agents);
    expect(svc.ask(NOW)).toBe(2);
    expect(svc.ask(NOW + 13 * DAY)).toBe(0);
    expect(svc.ask(NOW + 14 * DAY)).toBe(2);
    expect(bell.slice(2).map((b) => [b.to, b.title, b.link])).toEqual([
      [shop.did, 'Reminder: your declaration of a clean criminal record', '/?go=home'],
      ['did:glos:hub1', 'Reminder: your declaration of a clean criminal record', '/?go=home'],
    ]);
    expect(svc.ask(NOW + 20 * DAY)).toBe(0);
    // The shop, the hub and the courier listed since the first sweep: told to staff once it is more than 30 days.
    expect(svc.overdue(NOW + 30 * DAY)).toEqual([]);
    expect(svc.overdue(NOW + 31 * DAY).map((r) => [r.kind, r.id])).toEqual([['shop', shop.did], ['hub', 'mdp_1'], ['driver', 'did:glos:drv1']]);
    agents.declareRecord(shop.did, NOW + 31 * DAY);
    expect(agents.get(shop.did).recordRemindedAt).toBeUndefined();
    expect(svc.overdue(NOW + 31 * DAY).map((r) => r.kind)).toEqual(['hub', 'driver']);
  });

  it('2026-12-16 (E12) — a fleet’s drivers are its office’s to check: off staff’s list, the office told once and reminded once', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'] } } as never }));
    const ds: Drv[] = [
      { did: 'did:glos:c1', displayName: 'Courier' },
      { did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:f2', displayName: 'Fleet Two', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:f3', displayName: 'Fleet Three', managerDid: 'did:glos:fleet1', clear: true },
    ];
    const { svc, bell } = setUp(ds);
    expect(svc.missing().filter((r) => r.kind === 'driver').map((r) => r.id)).toEqual(['did:glos:c1']);
    expect(svc.fleetDriverMissing(ds[1] as never)).toBe(true);
    expect(svc.fleetDriverMissing(ds[0] as never)).toBe(false);
    expect(svc.fleetDriverMissing(ds[3] as never)).toBe(false);
    // (The stub's hub is asked too: one notice for it, one for the fleet's office.)
    const office = () => bell.filter((b) => b.to === 'did:glos:fleet1');
    expect(svc.ask(NOW)).toBe(2);
    expect(office().map((b) => [b.to, b.kind, b.title, b.link])).toEqual([['did:glos:fleet1', 'record_declaration', '2 of your drivers need a record check', '/?go=drivers']]);
    expect(svc.missing().find((r) => r.id === 'did:glos:c1')?.missingSince).toBe(new Date(NOW).toISOString());
    expect(svc.ask(NOW + DAY)).toBe(0);
    ds[1].clear = true;
    expect(svc.ask(NOW + 14 * DAY)).toBe(2);
    expect(office()[1].title).toBe('Reminder: 1 of your drivers still needs a record check');
    expect(svc.ask(NOW + 15 * DAY)).toBe(0);
  });

  it('2026-12-17 (round 4) — a fleet office silent past the limit after it was asked is a line on staff’s list, and told to them; its drivers stay its own', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'] } } as never }));
    const ds: Drv[] = [
      { did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:f2', displayName: 'Fleet Two', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:g1', displayName: 'Other Fleet', managerDid: 'did:glos:fleet9' },
    ];
    const { svc } = setUp(ds);
    svc.ask(NOW);
    const fleetRows = (at: number) => svc.missing(at).filter((r) => r.kind === 'fleet');
    // Within the limit the office is the office's to chase itself: nothing on staff's list, nothing told.
    expect(fleetRows(NOW + 30 * DAY)).toEqual([]);
    expect(svc.overdue(NOW + 30 * DAY).filter((r) => r.kind === 'fleet')).toEqual([]);
    // Past it: one line an office, naming it, how many drivers, since when it was asked, and its number to call.
    // (By name: an office whose record cannot be read is named by its DID.)
    expect(fleetRows(NOW + 31 * DAY)).toEqual([
      { kind: 'fleet', id: 'did:glos:fleet9', name: 'did:glos:fleet9', country: 'KE', askedAt: new Date(NOW).toISOString(), missingSince: new Date(NOW).toISOString(), drivers: 1 },
      { kind: 'fleet', id: 'did:glos:fleet1', name: 'Haraka Fleet', country: 'KE', askedAt: new Date(NOW).toISOString(), missingSince: new Date(NOW).toISOString(), drivers: 2, phone: '+254700000001' },
    ]);
    expect(svc.overdue(NOW + 31 * DAY).filter((r) => r.kind === 'fleet').map((r) => r.id)).toEqual(['did:glos:fleet9', 'did:glos:fleet1']);
    // Never a driver's own line: staff do not tick a fleet's driver (E12).
    expect(svc.missing(NOW + 31 * DAY).filter((r) => r.kind === 'driver')).toEqual([]);
    // The office ticks one: the line counts the other; ticks both, it is gone.
    ds[0].clear = true;
    expect(fleetRows(NOW + 31 * DAY).find((r) => r.id === 'did:glos:fleet1')?.drivers).toBe(1);
    ds[1].clear = true;
    expect(fleetRows(NOW + 31 * DAY).map((r) => r.id)).toEqual(['did:glos:fleet9']);
  });

  it('2026-12-17 (round 4) — a country’s own waiting limits: reminded and told on its days, another country on the defaults', () => {
    const limits = { recordRemindDays: 7, recordOverdueDays: 14, boxAtShopDays: 7, boxWithDriverDays: 2 };
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub', 'driver'] }, waiting_limits: limits } as never }));
    const ds: Drv[] = [{ did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' }];
    const { agents, svc, bell } = setUp(ds);
    shopIn(agents);
    // The shop, the hub and the fleet's office asked.
    expect(svc.ask(NOW)).toBe(3);
    expect(svc.ask(NOW + 6 * DAY)).toBe(0);
    // Reminded on the 7th day, as Kenya set it — not the 14th.
    expect(svc.ask(NOW + 7 * DAY)).toBe(3);
    expect(bell.slice(3).every((b) => b.title.startsWith('Reminder'))).toBe(true);
    // Told to staff past 14 days, not 30: the shop, the hub, and the fleet's office.
    expect(svc.overdue(NOW + 14 * DAY)).toEqual([]);
    expect(svc.overdue(NOW + 15 * DAY).map((r) => r.kind)).toEqual(['shop', 'hub', 'fleet']);
  });

  it('2026-12-17 (round 5, V1) — escalated: the office is told once a driver, naming them, the bell opening that driver’s record check', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'] } } as never }));
    const ds: Drv[] = [
      { did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:f2', displayName: 'Fleet Two', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:c1', displayName: 'Courier' },
    ];
    const { svc, bell } = setUp(ds);
    svc.ask(NOW);
    const escalated = () => bell.filter((b) => b.title.startsWith('SeeBuyGet staff were told'));
    // At the limit, not past it: nothing yet (staff are not told either).
    svc.ask(NOW + 30 * DAY);
    expect(escalated()).toEqual([]);
    // One ticked before the line: only the other is escalated.
    ds[0].clear = true;
    svc.ask(NOW + 31 * DAY);
    expect(escalated().map((b) => [b.to, b.kind, b.title, b.link])).toEqual([['did:glos:fleet1', 'record_declaration', 'SeeBuyGet staff were told: Fleet Two’s record check is overdue', '/?go=drivers&record=did%3Aglos%3Af2']]);
    expect(ds[1].recordEscalatedAt).toBe(new Date(NOW + 31 * DAY).toISOString());
    // Once per driver: the next sweeps tell nothing more. A courier is never the office's.
    svc.ask(NOW + 32 * DAY);
    svc.ask(NOW + 60 * DAY);
    expect(escalated()).toHaveLength(1);
  });

  it('2026-12-17 (round 5, V3) — lower figures: how many open cases they would raise at once, per figure; read only', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub', 'driver'] } } as never }));
    const ds: Drv[] = [
      { did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:c1', displayName: 'Courier' },
    ];
    const { agents, svc, bell } = setUp(ds);
    shopIn(agents);
    // The shop, the hub, the fleet's driver and the courier asked (or listed) today.
    svc.ask(NOW);
    const sent = bell.length;
    const at = NOW + 20 * DAY;
    // In force: the defaults, 14 and 30. Day 20: everybody reminded already at 14 but the courier, who never is.
    svc.ask(NOW + 14 * DAY);
    expect(svc.limitImpact('KE', { recordRemindDays: 7, recordOverdueDays: 30 }, at)).toEqual({ recordRemindDays: 0, recordOverdueDays: 0 });
    // Told to staff after 18 days instead of 30: all four cross at once — the shop, the hub, the fleet's driver and the courier.
    expect(svc.limitImpact('KE', { recordRemindDays: 7, recordOverdueDays: 18 }, at)).toEqual({ recordRemindDays: 0, recordOverdueDays: 4 });
    // Higher figures raise nothing; another country has nobody.
    expect(svc.limitImpact('KE', { recordRemindDays: 30, recordOverdueDays: 60 }, at)).toEqual({ recordRemindDays: 0, recordOverdueDays: 0 });
    expect(svc.limitImpact('UG', { recordRemindDays: 7, recordOverdueDays: 14 }, at)).toEqual({ recordRemindDays: 0, recordOverdueDays: 0 });
    // Nobody was told and nothing noted by reading it.
    expect(bell.length).toBe(sent + 3);
    expect(svc.overdue(at)).toEqual([]);
  });

  it('2026-12-17 (round 5, V3) — a lower reminder figure: those asked and not yet reminded, but never a courier', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub', 'driver'] } } as never }));
    const ds: Drv[] = [
      { did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:c1', displayName: 'Courier' },
    ];
    const { agents, svc } = setUp(ds);
    shopIn(agents);
    svc.ask(NOW);
    // Day 10: reminded at 7 rather than 14 — the shop, the hub and the fleet's driver; the courier is staff's own check.
    expect(svc.limitImpact('KE', { recordRemindDays: 7, recordOverdueDays: 30 }, NOW + 10 * DAY)).toEqual({ recordRemindDays: 3, recordOverdueDays: 0 });
  });

  it('2026-12-17 (round 6, Z1) — and whom they reach at once, each once: a fleet office once for all its drivers, a courier’s own line', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub', 'driver'] } } as never }));
    const ds: Drv[] = [
      { did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:f2', displayName: 'Fleet Two', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:f3', displayName: 'Fleet Three', managerDid: 'did:glos:fleet2' },
      { did: 'did:glos:c1', displayName: 'Courier' },
    ];
    const { agents, svc, bell } = setUp(ds);
    shopIn(agents);
    shopIn(agents);
    svc.ask(NOW);
    const sent = bell.length;
    const none = { shops: 0, hubs: 0, offices: 0, drivers: 0 };
    // Day 10, reminded at 7: two shops, the hub, and two offices for three drivers — the courier is never reminded.
    const day10 = NOW + 10 * DAY;
    expect(svc.limitImpact('KE', { recordRemindDays: 7, recordOverdueDays: 30 }, day10)).toEqual({ recordRemindDays: 6, recordOverdueDays: 0 });
    expect(svc.limitTold('KE', { recordRemindDays: 7, recordOverdueDays: 30 }, day10)).toEqual({ recordRemindDays: { shops: 2, hubs: 1, offices: 2, drivers: 0 }, recordOverdueDays: none });
    // Day 20, reminded already, staff told at 18: the same shops, hub and offices, and the courier's own line.
    svc.ask(NOW + 14 * DAY);
    const day20 = NOW + 20 * DAY;
    expect(svc.limitImpact('KE', { recordRemindDays: 7, recordOverdueDays: 18 }, day20)).toEqual({ recordRemindDays: 0, recordOverdueDays: 7 });
    expect(svc.limitTold('KE', { recordRemindDays: 7, recordOverdueDays: 18 }, day20)).toEqual({ recordRemindDays: none, recordOverdueDays: { shops: 2, hubs: 1, offices: 2, drivers: 1 } });
    // One office's drivers ticked: that office is reached no more; higher figures, another country: nobody.
    ds[0].clear = true;
    ds[1].clear = true;
    expect(svc.limitTold('KE', { recordRemindDays: 7, recordOverdueDays: 18 }, day20).recordOverdueDays).toEqual({ shops: 2, hubs: 1, offices: 1, drivers: 1 });
    expect(svc.limitTold('KE', { recordRemindDays: 30, recordOverdueDays: 60 }, day20)).toEqual({ recordRemindDays: none, recordOverdueDays: none });
    expect(svc.limitTold('UG', { recordRemindDays: 7, recordOverdueDays: 14 }, day20)).toEqual({ recordRemindDays: none, recordOverdueDays: none });
    // Read only: only the sweep at day 14 told anybody (two shops, the hub, two offices).
    expect(bell.length).toBe(sent + 5);
  });

  it('a hub’s own counter is the hub’s: never asked as a shop', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'] } } as never }));
    const { agents, svc } = setUp();
    const counter = shopIn(agents, { hubCounterOf: 'mdp_1' } as Partial<Agent>);
    expect(svc.shopMissing(counter.did)).toBe(false);
    expect(() => agents.declareRecord(counter.did, NOW)).toThrow();
  });

  it('2026-12-18 (L95 (7)) — working meanwhile switched off: a shop held for its declaration takes nothing new, told why; declared, it works again', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub'], keepWorkingWhileOutstanding: false } } as never }));
    const { agents, svc, bell } = setUp();
    Object.assign(agents, { rest: undefined });
    const shop = shopIn(agents, { shopName: 'Amani Duka' });
    expect(agents.recordHeld(shop.did, NOW)).toBe(true);
    expect(agents.takesNew(agents.get(shop.did), NOW)).toBe(false);
    expect(() => agents.assertMayTakeIn(shop.did, NOW)).toThrow(/no new parcel is taken in here until you tick it on Home/);
    expect(() => agents.assertNamedAtMint(shop.did, NOW)).toThrow(/Amani Duka is not taking new parcels/);
    expect(svc.shopView(shop.did)).toEqual({ missing: true, holds: true });
    svc.ask(NOW);
    expect(bell.find((b) => b.to === shop.did)?.body).toMatch(/until you do, no new parcel is taken in or sent to you/);
    agents.declareRecord(shop.did, NOW + 1000);
    expect(agents.recordHeld(shop.did, NOW + 2000)).toBe(false);
    expect(agents.takesNew(agents.get(shop.did), NOW + 2000)).toBe(true);
    expect(() => agents.assertMayTakeIn(shop.did, NOW + 2000)).not.toThrow();
    expect(svc.shopView(shop.did)).toEqual({ missing: false });
  });

  it('2026-12-18 (L95 (7)) — on (the default, and an answer from before): the same shop keeps working, told so', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'] } } as never }));
    const { agents, svc, bell } = setUp();
    Object.assign(agents, { rest: undefined });
    const shop = shopIn(agents);
    expect(agents.recordHeld(shop.did, NOW)).toBe(false);
    expect(agents.takesNew(agents.get(shop.did), NOW)).toBe(true);
    expect(() => agents.assertMayTakeIn(shop.did, NOW)).not.toThrow();
    expect(svc.shopView(shop.did)).toEqual({ missing: true });
    svc.ask(NOW);
    expect(bell.find((b) => b.to === shop.did)?.body).toMatch(/your work goes on as before/);
  });

  it('2026-12-18 (L95 (5)) — a declaration falls due again at the months set: asked again, then cleared by declaring', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'], checkAgainMonths: 12 } } as never }));
    const { agents, svc, bell } = setUp();
    const shop = shopIn(agents, { requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL', criminalRecordClear: true }, recordDeclaredAt: '2026-01-10T09:00:00Z' } as Partial<Agent>);
    const at = (iso: string) => Date.parse(iso);
    expect(agents.recordMissing(agents.get(shop.did), at('2027-01-10T08:59:00Z'))).toBe(false);
    expect(agents.recordMissing(agents.get(shop.did), at('2027-01-10T09:00:00Z'))).toBe(true);
    expect(agents.recordAgain(agents.get(shop.did), at('2027-01-10T09:00:00Z'))).toBe(true);
    // Asked as a missing one is, said as again.
    svc.ask(at('2027-01-11T00:00:00Z'));
    expect(bell.filter((b) => b.to === shop.did).map((b) => b.title)).toEqual(['Your declaration of a clean criminal record, again']);
    expect(svc.missing(at('2027-01-11T00:00:00Z')).map((r) => r.id)).toContain(shop.did);
    agents.declareRecord(shop.did, at('2027-01-12T00:00:00Z'));
    expect(agents.recordMissing(agents.get(shop.did), at('2028-01-11T23:00:00Z'))).toBe(false);
    expect(agents.recordMissing(agents.get(shop.did), at('2028-01-12T00:00:00Z'))).toBe(true);
    // Its sign-up day where it declared then and never since; never where the country re-checks nothing.
    const signedUp = shopIn(agents, { requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL', criminalRecordClear: true }, createdAt: '2026-02-01T00:00:00Z' } as Partial<Agent>);
    expect(agents.recordMissing(agents.get(signedUp.did), at('2027-02-01T00:00:00Z'))).toBe(true);
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'] } } as never }));
    expect(agents.recordMissing(agents.get(signedUp.did), at('2040-02-01T00:00:00Z'))).toBe(false);
  });

  it('2026-12-18 (L95 (6)) — a fleet’s tick not counted: its drivers are on staff’s list as couriers are, the office neither asked nor chased', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'], fleetTickCounts: false } } as never }));
    const ds: Drv[] = [
      { did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' },
      { did: 'did:glos:c1', displayName: 'Courier' },
    ];
    const { svc, bell } = setUp(ds);
    expect(svc.missing(NOW).filter((r) => r.kind === 'driver').map((r) => r.id).sort()).toEqual(['did:glos:c1', 'did:glos:f1']);
    svc.ask(NOW);
    expect(bell.filter((b) => b.to === 'did:glos:fleet1')).toEqual([]);
    expect(svc.fleetDriverMissing(ds[0] as never)).toBe(false);
    // Past the limit: the drivers' own lines reach staff; no office line, no office told it was escalated.
    expect(svc.missing(NOW + 40 * DAY).filter((r) => r.kind === 'fleet')).toEqual([]);
    svc.ask(NOW + 40 * DAY);
    expect(bell.filter((b) => b.to === 'did:glos:fleet1')).toEqual([]);
    expect(svc.overdue(NOW + 40 * DAY).filter((r) => r.kind === 'driver').map((r) => r.id).sort()).toEqual(['did:glos:c1', 'did:glos:f1']);
  });

  it('2026-12-18 (L95 (7)) — an office whose drivers are kept off the road meanwhile is told so, not that they keep driving', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'], keepWorkingWhileOutstanding: false } } as never }));
    const ds: Drv[] = [{ did: 'did:glos:f1', displayName: 'Fleet One', managerDid: 'did:glos:fleet1' }];
    const { svc, bell } = setUp(ds);
    svc.ask(NOW);
    expect(bell.find((b) => b.to === 'did:glos:fleet1')?.body).toMatch(/until you do, they cannot start a shift/);
    svc.ask(NOW + 40 * DAY);
    expect(bell.filter((b) => b.to === 'did:glos:fleet1').pop()?.body).toMatch(/until then the driver cannot start a shift/);
  });
});
