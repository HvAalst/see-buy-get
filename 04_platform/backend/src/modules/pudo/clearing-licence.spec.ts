import { Test } from '@nestjs/testing';
import { EntityService } from '../../foundation/entity/entity.service';
import { DidService } from '../../foundation/did/did.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { EventBus } from '../../foundation/events/event-bus.service';
import { useRuleBook, type RuleState } from '../../foundation/national-rules/national-rules';
import { NotificationService } from './notification.service';
import { ClearingLicenceService } from './clearing-licence.service';

/*
 * 2026-12-11 — A CLEARING AGENT'S LICENCE, CHECKED (the clearing-agent plan, part 3; D1 and D4): recorded by the agent, checked by
 * two different members of staff against the authority's list, and what a new appointment, the public finder and the apps read.
 */
describe('a clearing agent’s licence, checked against the authority’s list', () => {
  let licences: ClearingLicenceService;
  let entities: EntityService;
  let rung: Array<{ did: string; title: string; body: string; link?: string; tag?: string }>;
  let agent: string;
  let states: Record<string, RuleState>;
  const NOW = Date.parse('2026-12-11T09:00:00Z');
  const anna = { name: 'Anna Wanjiru', key: 'operator:op-anna' };
  const dawit = { name: 'Dawit Bekele', key: 'operator:op-dawit' };
  const KRA = 'https://www.kra.go.ke/tax-experts/about-tax-experts/about-tax-experts/customs-tax-agents';
  const checkedBy2 = () => {
    licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2026-12-31' }, 'Juma Ali', NOW);
    licences.check(agent, 'KE', anna, { outcome: 'matches', source: KRA }, NOW);
    return licences.check(agent, 'KE', dawit, { outcome: 'matches', source: KRA }, NOW);
  };

  beforeEach(async () => {
    rung = [];
    states = {};
    useRuleBook({ stateOf: (id) => states[id] ?? 'enforced', numberOf: () => undefined });
    const moduleRef = await Test.createTestingModule({
      providers: [
        ClearingLicenceService,
        EntityService,
        DidService,
        LedgerService,
        EventBus,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        {
          provide: NotificationService,
          useValue: { notify: (did: string, p: { title: string; body: string; link?: string; tag?: string }) => (rung.push({ did, title: p.title, body: p.body, link: p.link, tag: p.tag }), Promise.resolve({})) },
        },
      ],
    }).compile();
    licences = moduleRef.get(ClearingLicenceService);
    entities = moduleRef.get(EntityService);
    entities.seed();
    agent = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Mombasa Clearing' }, 'Amina').entityId;
  });
  afterEach(() => useRuleBook(undefined));

  it('is asked where the country’s rule is in force or warns, by its own staff’s choice, and nowhere else', () => {
    expect(licences.asked('KE', NOW)).toBe('enforced');
    expect(licences.asked('nl', NOW)).toBe('enforced');
    expect(licences.asked('BG', NOW)).toBeUndefined();
    expect(licences.asked('RO', NOW)).toBeUndefined();
    states['ke-clearing-licence'] = 'warn';
    expect(licences.asked('KE', NOW)).toBe('warn');
    states['ke-clearing-licence'] = 'hold';
    expect(licences.asked('KE', NOW)).toBeUndefined();
    expect(licences.askedCountries(NOW).map((c) => c.country)).toEqual(['UG', 'TZ', 'ET', 'NL']);
    const nl = licences.askedCountries(NOW).find((c) => c.country === 'NL')!;
    expect(nl).toMatchObject({ authority: 'Douane', kind: 'eori', dated: false, rule: 'enforced' });
    expect(licences.askedCountries(NOW).find((c) => c.country === 'ET')!.list).toBeUndefined();
  });

  it('is recorded with its number and last valid day; an EORI number has no day; each refusal says what is missing', () => {
    expect(() => licences.declare(agent, { country: 'BG', number: 'X-1234' }, 'Juma', NOW)).toThrow(/records no clearing licence for Bulgaria/);
    expect(() => licences.declare(agent, { country: 'KE', number: ' 1 ', validUntil: '2026-12-31' }, 'Juma', NOW)).toThrow(/Give the licence number/);
    expect(() => licences.declare(agent, { country: 'KE', number: 'CA/2026/0042' }, 'Juma', NOW)).toThrow(/last day the licence is valid/);
    expect(() => licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2026-12-10' }, 'Juma', NOW)).toThrow(/from today, at most five years on/);
    expect(() => licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2032-01-01' }, 'Juma', NOW)).toThrow(/at most five years on/);
    expect(() => licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2026-02-30' }, 'Juma', NOW)).toThrow(/at most five years on/);
    const nl = licences.declare(agent, { country: 'nl', number: 'NL812345678', validUntil: '2027-01-01' }, 'Juma', NOW);
    expect(nl).toMatchObject({ country: 'NL', number: 'NL812345678', state: 'declared' });
    expect(nl.validUntil).toBeUndefined();
  });

  it('is checked by two different members of staff, each saying where they looked; never twice by one', () => {
    licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2026-12-31' }, 'Juma Ali', NOW);
    expect(() => licences.check(agent, 'KE', anna, { outcome: 'matches', source: '  ' }, NOW)).toThrow(/Say where you looked/);
    expect(licences.check(agent, 'KE', anna, { outcome: 'matches', source: KRA }, NOW).state).toBe('checking');
    expect(licences.runs(agent, 'KE', NOW)).toBe(false);
    expect(() => licences.check(agent, 'KE', anna, { outcome: 'matches', source: KRA }, NOW)).toThrow(/A second, different member of staff/);
    const done = licences.check(agent, 'KE', dawit, { outcome: 'matches', source: KRA }, NOW);
    expect(done).toMatchObject({ state: 'checked', checkedAt: '2026-12-11T09:00:00.000Z' });
    expect(licences.runs(agent, 'KE', NOW)).toBe(true);
    expect(() => licences.check(agent, 'KE', anna, { outcome: 'matches', source: KRA }, NOW)).toThrow(/already checked/);
    // The agent is told once, where it reads its licences.
    expect(rung).toHaveLength(1);
    expect(rung[0]).toMatchObject({ title: 'Your licence in Kenya is checked', link: '/?go=details' });
    expect(rung[0].body).toContain('found CA/2026/0042 on the list of Kenya Revenue Authority');
  });

  it('not found on the list: one member of staff is enough, and the agent is told to look at its number', () => {
    licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2026-12-31' }, 'Juma Ali', NOW);
    expect(licences.check(agent, 'KE', anna, { outcome: 'not_found', source: KRA }, NOW).state).toBe('not_found');
    expect(rung[0].title).toBe('CA/2026/0042 was not found on the list of Kenya Revenue Authority');
    expect(rung[0].body).toContain('Business details › Clearing licences');
    // A new number starts again, and what it said before is kept.
    const again = licences.declare(agent, { country: 'KE', number: 'CA/2026/0043', validUntil: '2026-12-31' }, 'Juma Ali', NOW);
    expect(again).toMatchObject({ state: 'declared', checks: [] });
    expect(again.earlier?.[0]).toMatchObject({ number: 'CA/2026/0042', state: 'not_found' });
    // The same again changes nothing.
    expect(licences.declare(agent, { country: 'KE', number: 'ca/2026/0043', validUntil: '2026-12-31' }, 'Juma Ali', NOW)).toBe(again);
  });

  it('gates a new appointment where the rule is in force, saying why; warn only or on hold lets it through', () => {
    const gate = (country = 'KE', now = NOW) => () => licences.assertMayClear(agent, country, now);
    expect(gate()).toThrow(/Mombasa Clearing has recorded no licence from Kenya Revenue Authority, so it cannot be appointed to clear in Kenya/);
    expect(gate('BG')).not.toThrow();
    licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2026-12-31' }, 'Juma Ali', NOW);
    expect(gate()).toThrow(/have not yet checked the licence/);
    licences.check(agent, 'KE', anna, { outcome: 'matches', source: KRA }, NOW);
    expect(gate()).toThrow(/have not yet checked the licence/);
    licences.check(agent, 'KE', dawit, { outcome: 'matches', source: KRA }, NOW);
    expect(gate()).not.toThrow();
    // The day after its last valid day: refused again, until the renewed one is recorded and checked.
    const january = Date.parse('2027-01-01T08:00:00Z');
    expect(gate('KE', january)).toThrow(/has run out/);
    expect(licences.view(licences.of(agent, 'KE')!, january).state).toBe('expired');
    expect(() => licences.check(agent, 'KE', anna, { outcome: 'matches', source: KRA }, january)).toThrow(/has run out/);
    states['ke-clearing-licence'] = 'warn';
    expect(gate('KE', january)).not.toThrow();
    states['ke-clearing-licence'] = 'hold';
    expect(gate('KE', january)).not.toThrow();
  });

  it('suspended by the authority: new appointments stop at once, it cannot be recorded over, and lifted it is what it was', () => {
    checkedBy2();
    expect(() => licences.suspend(agent, 'KE', anna, { source: 'KRA public notice 2412', reason: '' }, NOW)).toThrow(/Say why/);
    licences.suspend(agent, 'KE', anna, { source: 'KRA public notice 2412', reason: 'Licence suspended pending audit' }, NOW);
    expect(() => licences.assertMayClear(agent, 'KE', NOW)).toThrow(/Kenya Revenue Authority suspended the licence of Mombasa Clearing/);
    expect(() => licences.declare(agent, { country: 'KE', number: 'CA/2026/0099', validUntil: '2026-12-31' }, 'Juma', NOW)).toThrow(/once the suspension is lifted/);
    expect(() => licences.suspend(agent, 'KE', dawit, { source: 'x-notice', reason: 'again' }, NOW)).toThrow(/already recorded as suspended/);
    expect(rung.at(-1)!.title).toBe('Your licence in Kenya is recorded as suspended');
    const back = licences.lift(agent, 'KE', dawit, { source: 'KRA public notice 2415', reason: 'Audit closed' }, NOW);
    expect(back.state).toBe('checked');
    expect(back.lifted).toHaveLength(1);
    expect(() => licences.assertMayClear(agent, 'KE', NOW)).not.toThrow();
    expect(() => licences.lift(agent, 'KE', dawit, { source: 'x-notice', reason: 'again' }, NOW)).toThrow(/not recorded as suspended/);
  });

  it('what a trader and a stranger read: what was checked, when, against which list — never by whom; staff read the names', () => {
    expect(licences.shown(agent, 'KE', NOW)).toEqual({ country: 'KE', authority: 'Kenya Revenue Authority', kind: 'licence', state: 'not_checked' });
    expect(licences.listedPublicly(agent, 'KE', NOW)).toBe(false);
    expect(licences.listedPublicly(agent, 'BG', NOW)).toBe(true);
    expect(licences.shown(agent, 'BG', NOW)).toBeUndefined();
    checkedBy2();
    expect(licences.shown(agent, 'KE', NOW)).toEqual({
      country: 'KE',
      authority: 'Kenya Revenue Authority',
      kind: 'licence',
      number: 'CA/2026/0042',
      validUntil: '2026-12-31',
      checkedAt: '2026-12-11T09:00:00.000Z',
      list: KRA,
      state: 'checked',
    });
    expect(licences.listedPublicly(agent, 'KE', NOW)).toBe(true);
    const own = licences.listFor(agent, NOW);
    expect(JSON.stringify(own)).not.toContain('Anna');
    expect(own.items[0]).toMatchObject({ state: 'checked', mayClear: true, checks: [{ outcome: 'matches', source: KRA }, { outcome: 'matches', source: KRA }] });
    expect(licences.listFor(agent, NOW, true).items[0].checks.map((c) => c.by)).toEqual(['Anna Wanjiru', 'Dawit Bekele']);
  });

  it('tells staff of a licence to check, and of a second check to anybody but the first', () => {
    licences.declare(agent, { country: 'KE', number: 'CA/2026/0042', validUntil: '2026-12-31' }, 'Juma Ali', NOW);
    expect(licences.checksWaiting(NOW)).toEqual([expect.objectContaining({ country: 'KE', state: 'declared' })]);
    licences.check(agent, 'KE', anna, { outcome: 'matches', source: KRA }, NOW);
    expect(licences.checksWaiting(NOW)).toEqual([expect.objectContaining({ country: 'KE', state: 'checking', first: { name: 'Anna Wanjiru', key: 'operator:op-anna' } })]);
    expect(licences.staffList(NOW)[0]).toMatchObject({ name: 'Mombasa Clearing', firstBy: 'Anna Wanjiru' });
    licences.check(agent, 'KE', dawit, { outcome: 'matches', source: KRA }, NOW);
    expect(licences.checksWaiting(NOW)).toEqual([]);
  });
});
