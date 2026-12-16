import { CountryChecklistService } from './country-checklist.service';
import { criminalRecordAsked, criminalRecordCountries, ruleBookOf, unclaimedRuleOf, useCountryRuleBook } from './country-checklist';

/*
 * 2026-12-15 — A COUNTRY'S TICK LIST BEFORE IT IS SWITCHED ON (E8), and the two rules read from it: what is done with goods
 * nobody collects (E8), and whose criminal record the country's law asks (E5). Ticked by one member of staff with where the law
 * can be read, confirmed by a different one; nothing changes until then. Each item is a line of the country's company's
 * readiness, so a country is not raised to Established or Partnered before both are in force.
 */
const NOW = Date.parse('2026-12-15T10:00:00Z');
const amina = { name: 'Amina Otieno', key: 'operator:1' };
const boris = { name: 'Boris Petrov', key: 'operator:2' };
const rule = { keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub' };
const law = { source: 'Unclaimed Goods Act, s. 12' };

describe('a country’s tick list', () => {
  let checks: Array<(entity: { jurisdiction?: string }) => Array<{ key: string; met: boolean; vars?: Record<string, unknown> }>>;
  let list: CountryChecklistService;

  beforeEach(() => {
    checks = [];
    list = new CountryChecklistService({ also: (c: (typeof checks)[number]) => checks.push(c) } as never);
    (list as unknown as { entries: { clear(): void } }).entries.clear();
  });
  afterEach(() => list.onModuleDestroy());

  it('nothing is asked of anybody, and no rule is in force, until somebody ticks and a second person confirms', () => {
    expect(unclaimedRuleOf('KE')).toBeUndefined();
    expect(criminalRecordAsked('KE', 'shop')).toBe(false);
    const v = list.tick('ke', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    expect(v.items.find((i) => i.item === 'unclaimed_goods')).toMatchObject({ state: 'waiting', pending: { by: 'Amina Otieno', source: law.source, mine: true } });
    // Waiting changes nothing.
    expect(unclaimedRuleOf('KE')).toBeUndefined();
    // The one who ticked cannot confirm it.
    expect(() => list.confirm('KE', 'unclaimed_goods', amina, NOW)).toThrow(/not the one who ticked it/);
    const done = list.confirm('KE', 'unclaimed_goods', boris, NOW + 1000);
    expect(done.items.find((i) => i.item === 'unclaimed_goods')).toMatchObject({ state: 'done', current: { by: 'Amina Otieno', confirmedBy: 'Boris Petrov', value: rule } });
    expect(unclaimedRuleOf('KE')).toEqual(rule);
    // Another country is as it was.
    expect(unclaimedRuleOf('UG')).toBeUndefined();
    expect(done).toMatchObject({ done: 1, total: 2, complete: false });
  });

  it('a tick is refused before anything is written: every part said, and where the law can be read', () => {
    expect(() => list.tick('KE', 'unclaimed_goods', { value: { ...rule, keptDays: 0 }, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'unclaimed_goods', { value: { ...rule, after: 'burnt' }, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'unclaimed_goods', { value: rule, source: 'law' }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'criminal_record', { value: { asked: ['shop', 'nobody'] }, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('XX', 'unclaimed_goods', { value: rule, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'speed_limit', { value: rule, ...law }, amina, NOW)).toThrow();
    expect(list.view('KE').items.every((i) => i.state === 'open' && i.changes.length === 0)).toBe(true);
  });

  it('whose criminal record is asked is each role apart, read by one function; nobody where the law asks nobody', () => {
    list.tick('KE', 'criminal_record', { value: { asked: ['driver', 'shop'] }, ...law }, amina, NOW);
    list.confirm('KE', 'criminal_record', boris, NOW);
    expect(criminalRecordAsked('KE', 'shop')).toBe(true);
    expect(criminalRecordAsked('ke', 'driver')).toBe(true);
    expect(criminalRecordAsked('KE', 'hub')).toBe(false);
    expect(criminalRecordAsked(undefined, 'shop')).toBe(false);
    list.tick('UG', 'criminal_record', { value: { asked: [] }, ...law }, amina, NOW);
    list.confirm('UG', 'criminal_record', boris, NOW);
    expect(criminalRecordAsked('UG', 'shop')).toBe(false);
    // What the public read says: the countries that ask, and of whom, in the order the roles are listed.
    expect(criminalRecordCountries(['KE', 'UG', 'TZ'])).toEqual([{ country: 'KE', who: ['shop', 'driver'] }]);
  });

  it('a change waits for a second person while the answer in force stays; a decline keeps it, with a reason', () => {
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    const changing = list.tick('KE', 'unclaimed_goods', { value: { ...rule, keptDays: 60 }, ...law }, boris, NOW + 1000);
    expect(changing.items.find((i) => i.item === 'unclaimed_goods')?.state).toBe('changing');
    expect(unclaimedRuleOf('KE')?.keptDays).toBe(30);
    expect(() => list.decline('KE', 'unclaimed_goods', 'no', amina, NOW)).toThrow();
    const kept = list.decline('KE', 'unclaimed_goods', 'The Act says thirty days.', amina, NOW + 2000);
    expect(kept.items.find((i) => i.item === 'unclaimed_goods')).toMatchObject({ state: 'done' });
    expect(unclaimedRuleOf('KE')?.keptDays).toBe(30);
    expect(kept.items.find((i) => i.item === 'unclaimed_goods')?.changes.map((c) => c.kind)).toEqual(['declined', 'ticked', 'confirmed', 'ticked']);
    expect(() => list.confirm('KE', 'unclaimed_goods', boris, NOW)).toThrow();
  });

  it('each item is a line of the readiness of the country’s company, met only once it is in force', () => {
    expect(checks).toHaveLength(1);
    const lines = () => checks[0]({ jurisdiction: 'KE' });
    expect(lines().map((l) => [l.key, l.met])).toEqual([['checklist:unclaimed_goods', false], ['checklist:criminal_record', false]]);
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    expect(lines()[0].met).toBe(false);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(lines()[0]).toMatchObject({ met: true, vars: { country: 'KE' } });
    expect(checks[0]({})).toEqual([]);
  });

  it('staff of the country are told of an answer waiting, never the one who gave it', () => {
    list.tick('KE', 'criminal_record', { value: { asked: ['hub'] }, ...law }, amina, NOW);
    expect(list.staffWaiting()).toEqual([expect.objectContaining({ country: 'KE', first: amina })]);
    expect(list.summaries(['KE', 'UG'])).toEqual([{ country: 'KE', done: 0, total: 2, waiting: 1, unclaimed: false }, { country: 'UG', done: 0, total: 2, waiting: 0, unclaimed: false }]);
  });

  it('a country taking parcels with no rule for goods nobody collects is named until its rule is in force — waiting is not in force', () => {
    expect(list.withoutUnclaimedRule(['ug', 'KE', 'KE', 'XX'])).toEqual(['KE', 'UG']);
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    expect(list.withoutUnclaimedRule(['UG', 'KE'])).toEqual(['KE', 'UG']);
    expect(list.summaries(['KE']).find((x) => x.country === 'KE')).toMatchObject({ unclaimed: false, waiting: 1 });
    list.confirm('KE', 'unclaimed_goods', boris, NOW + 1000);
    expect(list.withoutUnclaimedRule(['UG', 'KE'])).toEqual(['UG']);
    expect(list.summaries(['KE']).find((x) => x.country === 'KE')).toMatchObject({ unclaimed: true, done: 1 });
  });

  it('a hand-built rule book, for specs that need a country’s rules without the service', () => {
    list.onModuleDestroy();
    useCountryRuleBook(ruleBookOf({ TZ: { criminal_record: { asked: ['hub'] }, unclaimed_goods: { keptDays: 7, notice: 'letter', after: 'sold', shopDoes: 'keep' } } }));
    expect(criminalRecordAsked('TZ', 'hub')).toBe(true);
    expect(unclaimedRuleOf('TZ')?.after).toBe('sold');
    useCountryRuleBook(undefined);
    expect(criminalRecordAsked('TZ', 'hub')).toBe(false);
  });
});
