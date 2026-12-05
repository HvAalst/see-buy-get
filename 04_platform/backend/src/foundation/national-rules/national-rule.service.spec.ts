import { fiscalCodesDue, fiscalCodesFor, fiscalCountriesOf, fiscalPickupRefusal, fiscalRuleMarks, ruleMarkLines } from '../../modules/pudo/fiscal-codes';
import { NationalRuleService, HOLD_REVIEW_MAX_DAYS, HOLD_UNCONFIRMED_DAYS } from './national-rule.service';
import { NATIONAL_RULES, nationalRule, ruleAsked, ruleMarksOf, ruleNumber, ruleState, useRuleBook } from './national-rules';

/*
 * 2026-11-30 — THE REGISTER OF NATIONAL RULES (the owner: "all additional regulations that are country specific should
 * not interfere with the rest of the code that is general … When regulations change we should be able to 'On Hold' the
 * regulation via the country staff console"; then: "yes, build it on those conditions"). Three states, a reason, a
 * source and a review day, a second person within three days, some rules never held, numbers that follow the law.
 */
const NOW = Date.parse('2026-11-30T10:00:00Z');
const DAY = 86_400_000;
const amina = { name: 'Amina Otieno', key: 'operator:1' };
const boris = { name: 'Boris Petrov', key: 'operator:2' };
const why = { reason: 'The Minister withdrew the list this morning.', source: 'State Gazette 99/2026' };
const hold = { state: 'hold', ...why, reviewOn: '2026-12-20' };

describe('the register of national rules', () => {
  let told: Array<{ country: string; what: unknown }>;
  let rules: NationalRuleService;

  beforeEach(() => {
    told = [];
    rules = new NationalRuleService({ tellAdministratorsOf: (country: string, what: unknown) => told.push({ country, what }) } as never);
    for (const name of ['holds', 'numbers', 'changes']) (rules as unknown as Record<string, { clear(): void }>)[name].clear();
  });
  afterEach(() => rules.onModuleDestroy());

  it('every rule is enforced until somebody sets it aside, and is one country’s alone', () => {
    for (const r of NATIONAL_RULES) expect(ruleState(r.id, NOW)).toBe('enforced');
    expect(rules.view(undefined, NOW).rules.map((r) => [r.id, r.country, r.state])).toEqual(NATIONAL_RULES.map((r) => [r.id, r.country, 'enforced']));
    expect(new Set(NATIONAL_RULES.map((r) => r.id)).size).toBe(NATIONAL_RULES.length);
    // A rule's own code names its rule: a slip in the name is said at once, never read as "enforced".
    expect(() => nationalRule('bg-nothing')).toThrow(/No national rule/);
    expect(() => ruleState('bg-nothing' as never, NOW)).toThrow(/No national rule/);
    // Under another country's name a rule is not found: a Kenyan administrator's door does not reach Bulgaria's rule.
    expect(() => rules.hold('KE', 'bg-utn', hold, amina, NOW)).toThrow(/No such national rule/);
    expect(ruleState('bg-utn', NOW)).toBe('enforced');
  });

  it('one administrator sets a rule aside at once, with a reason, a source and a review day; every administrator of the country is told', () => {
    const v = rules.hold('BG', 'bg-utn', hold, amina, NOW);
    expect(v).toMatchObject({ state: 'hold', hold: { by: 'Amina Otieno', reason: why.reason, source: why.source, reviewOn: '2026-12-20', mine: true, lapsesAt: new Date(NOW + HOLD_UNCONFIRMED_DAYS * DAY).toISOString() } });
    expect(v.hold).not.toHaveProperty('byKey');
    expect(ruleState('bg-utn', NOW)).toBe('hold');
    expect(ruleAsked('bg-utn', NOW)).toBe(false);
    // Another country's rule is as it was.
    expect(ruleState('ro-uit', NOW)).toBe('enforced');
    expect(told).toHaveLength(1);
    expect(told[0].country).toBe('BG');
    expect(v.changes[0]).toMatchObject({ kind: 'held', by: 'Amina Otieno', rule: 'bg-utn', country: 'BG', reason: why.reason, source: why.source, reviewOn: '2026-12-20' });
    // Somebody else reading the list is not told it is theirs.
    expect(rules.view(boris, NOW).rules.find((r) => r.id === 'bg-utn')!.hold!.mine).toBe(false);
  });

  it('refuses before it writes: no reason, no source, no review day, one too far or not after today, a state the rule cannot be in', () => {
    const bad: Array<[Record<string, unknown>, RegExp]> = [
      [{ ...hold, reason: 'because' }, /Say why/],
      [{ ...hold, source: '' }, /where the change of the law can be read/],
      [{ ...hold, reviewOn: '' }, /Give the day/],
      [{ ...hold, reviewOn: '2026-11-31' }, /Give the day/],
      [{ ...hold, reviewOn: '2026-11-30' }, /after today/],
      [{ ...hold, reviewOn: '2027-01-15' }, new RegExp(`at most ${HOLD_REVIEW_MAX_DAYS} days`)],
      [{ ...hold, state: 'enforced' }, /can be set to/],
      [{ ...hold, state: 'off' }, /can be set to/],
    ];
    for (const [input, said] of bad) expect(() => rules.hold('BG', 'bg-utn', input, amina, NOW)).toThrow(said);
    // The Romania watch and eTIMS are watched or not: they cannot "warn only".
    expect(() => rules.hold('RO', 'ro-gps-watch', { ...hold, state: 'warn' }, amina, NOW)).toThrow(/can be set to: hold/);
    expect(() => rules.hold('KE', 'ke-etims', { ...hold, state: 'warn' }, amina, NOW)).toThrow(/can be set to: hold/);
    // A tax rate is changed in a release, never held.
    expect(() => rules.hold('NL', 'nl-fee-vat', hold, amina, NOW)).toThrow(/cannot be set aside/);
    // Nor is keeping a Dutch citizen service number out (2026-12-05): set aside, it would let one in.
    expect(() => rules.hold('NL', 'nl-no-bsn', { ...hold, state: 'warn' }, amina, NOW)).toThrow(/cannot be set aside/);
    for (const r of NATIONAL_RULES) expect(ruleState(r.id, NOW)).toBe('enforced');
    expect(told).toEqual([]);
    expect(rules.view(undefined, NOW).rules.flatMap((r) => r.changes)).toEqual([]);
  });

  it('a second, different administrator confirms within three days, or the rule is enforced again by itself', () => {
    rules.hold('BG', 'bg-utn', hold, amina, NOW);
    expect(() => rules.confirm('BG', 'bg-utn', amina, NOW + DAY)).toThrow(/second, different administrator/);
    // Not confirmed: the last moment before three days it still holds, at three days it does not.
    expect(ruleState('bg-utn', NOW + HOLD_UNCONFIRMED_DAYS * DAY - 1)).toBe('hold');
    expect(ruleState('bg-utn', NOW + HOLD_UNCONFIRMED_DAYS * DAY)).toBe('enforced');
    // The sweep writes it down and tells the country, once.
    expect(rules.sweep(NOW + HOLD_UNCONFIRMED_DAYS * DAY)).toBe(1);
    expect(rules.sweep(NOW + HOLD_UNCONFIRMED_DAYS * DAY)).toBe(0);
    expect(rules.view(undefined, NOW + 4 * DAY).rules.find((r) => r.id === 'bg-utn')!.changes[0]).toMatchObject({ kind: 'lapsed_unconfirmed', by: 'the system' });
    expect(told).toHaveLength(2);
    expect(() => rules.confirm('BG', 'bg-utn', boris, NOW + 4 * DAY)).toThrow(/nothing to confirm/);

    // Confirmed in time: it stays past three days, until its review day.
    rules.hold('BG', 'bg-utn', hold, amina, NOW);
    const v = rules.confirm('BG', 'bg-utn', boris, NOW + DAY);
    expect(v.hold).toMatchObject({ confirmedBy: 'Boris Petrov', by: 'Amina Otieno' });
    expect(v.hold).not.toHaveProperty('lapsesAt');
    expect(() => rules.confirm('BG', 'bg-utn', boris, NOW + DAY)).toThrow(/confirmed it already/);
    expect(ruleState('bg-utn', NOW + 10 * DAY)).toBe('hold');
  });

  it('on its review day it still holds; the day after, the rule is enforced again unless it was set again', () => {
    rules.hold('BG', 'bg-utn', hold, amina, NOW);
    rules.confirm('BG', 'bg-utn', boris, NOW + DAY);
    expect(ruleState('bg-utn', Date.parse('2026-12-20T23:59:59Z'))).toBe('hold');
    expect(ruleState('bg-utn', Date.parse('2026-12-21T00:00:00Z'))).toBe('enforced');
    expect(rules.sweep(Date.parse('2026-12-21T00:05:00Z'))).toBe(1);
    expect(rules.view(undefined, Date.parse('2026-12-21T00:06:00Z')).rules.find((r) => r.id === 'bg-utn')!.changes[0].kind).toBe('lapsed_review');
    // Set again while it holds: it starts afresh, and needs confirming afresh.
    rules.hold('BG', 'bg-utn', { ...hold, reviewOn: '2026-12-10' }, amina, NOW);
    rules.confirm('BG', 'bg-utn', boris, NOW + DAY);
    const again = rules.hold('BG', 'bg-utn', { ...hold, reviewOn: '2026-12-30' }, boris, NOW + 5 * DAY);
    expect(again.hold).toMatchObject({ by: 'Boris Petrov', reviewOn: '2026-12-30' });
    expect(again.hold).not.toHaveProperty('confirmedBy');
  });

  it('three days before its review day the country’s administrators are told, once — never of a hold that ends sooner because nobody confirmed it', () => {
    rules.hold('BG', 'bg-utn', hold, amina, NOW);
    rules.confirm('BG', 'bg-utn', boris, NOW + DAY);
    told = [];
    // The review day is 20 December: it ends at the start of the 21st. Four days before, nothing; three days before, told.
    expect(rules.sweep(Date.parse('2026-12-16T23:00:00Z'))).toBe(0);
    expect(told).toHaveLength(0);
    expect(rules.sweep(Date.parse('2026-12-18T00:00:00Z'))).toBe(0);
    expect(told).toHaveLength(1);
    expect(JSON.stringify(told[0].what)).toContain('mail.national-rule-news.reviewSoon.what');
    rules.sweep(Date.parse('2026-12-19T00:00:00Z'));
    expect(told).toHaveLength(1);
    // It still holds, and is still confirmed: the notice changed nothing of it.
    expect(rules.view(undefined, Date.parse('2026-12-19T00:00:00Z')).rules.find((r) => r.id === 'bg-utn')!.hold).toMatchObject({ confirmedBy: 'Boris Petrov', reviewOn: '2026-12-20' });
    // Set again, it is told again before its new review day.
    rules.hold('BG', 'bg-utn', { ...hold, reviewOn: '2026-12-30' }, amina, Date.parse('2026-12-19T08:00:00Z'));
    rules.confirm('BG', 'bg-utn', boris, Date.parse('2026-12-19T09:00:00Z'));
    told = [];
    rules.sweep(Date.parse('2026-12-28T12:00:00Z'));
    expect(told).toHaveLength(1);
    // An unconfirmed hold of Romania's rule, review day far off: it goes back after three days, and no review notice is sent for it.
    rules.hold('RO', 'ro-uit', { ...hold, reviewOn: '2026-12-04' }, amina, NOW);
    told = [];
    // 2 December, noon: its review day ends within three days, but it goes back on 3 December, 10:00, unconfirmed.
    rules.sweep(Date.parse('2026-12-02T12:00:00Z'));
    expect(told.filter((x) => x.country === 'RO')).toHaveLength(0);
    // Unconfirmed, with a review day that comes BEFORE the three days are up: it lasts to that day, and is told.
    rules.hold('RO', 'ro-gps-watch', { ...hold, reviewOn: '2026-12-02' }, amina, NOW);
    told = [];
    rules.sweep(NOW + 3_600_000);
    expect(told.filter((x) => x.country === 'RO')).toHaveLength(1);
  });

  it('one administrator enforces it again at once, with a reason; nothing to enforce is said so', () => {
    expect(() => rules.enforce('BG', 'bg-utn', { reason: 'The list is back in force.' }, amina, NOW)).toThrow(/enforced already/);
    rules.hold('BG', 'bg-utn', { ...hold, state: 'warn' }, amina, NOW);
    expect(ruleState('bg-utn', NOW)).toBe('warn');
    expect(ruleAsked('bg-utn', NOW)).toBe(true);
    expect(() => rules.enforce('BG', 'bg-utn', { reason: 'no' }, amina, NOW)).toThrow(/Say why/);
    expect(ruleState('bg-utn', NOW)).toBe('warn');
    // The one who set it aside may take it back alone: going back to the law waits for nobody.
    const v = rules.enforce('BG', 'bg-utn', { reason: 'The list is back in force.' }, amina, NOW + 1000);
    expect(v.state).toBe('enforced');
    expect(v).not.toHaveProperty('hold');
    expect(v.changes.map((c) => c.kind)).toEqual(['enforced', 'warned']);
    expect(ruleState('bg-utn', NOW + 1000)).toBe('enforced');
  });

  it('a rule’s numbers follow the law: within their bounds, with a reason and a source, kept in the changes', () => {
    expect(ruleNumber('bg-utn', 'days')).toBe(14);
    expect(() => rules.setNumber('BG', 'bg-utn', { key: 'days', value: 0, ...why }, amina, NOW)).toThrow(/whole number from 1 to 60/);
    expect(() => rules.setNumber('BG', 'bg-utn', { key: 'days', value: 7.5, ...why }, amina, NOW)).toThrow(/whole number/);
    expect(() => rules.setNumber('BG', 'bg-utn', { key: 'weeks', value: 2, ...why }, amina, NOW)).toThrow(/no such number/);
    expect(() => rules.setNumber('BG', 'bg-utn', { key: 'days', value: 10, reason: '', source: why.source }, amina, NOW)).toThrow(/Say why/);
    expect(() => rules.setNumber('BG', 'bg-utn', { key: 'days', value: 14, ...why }, amina, NOW)).toThrow(/already/);
    expect(ruleNumber('bg-utn', 'days')).toBe(14);
    const v = rules.setNumber('BG', 'bg-utn', { key: 'days', value: 10, ...why }, amina, NOW);
    expect(ruleNumber('bg-utn', 'days')).toBe(10);
    expect(v.numbers).toEqual([{ key: 'days', value: 10, written: 14, min: 1, max: 60, unit: 'days' }]);
    expect(v.changes[0]).toMatchObject({ kind: 'number', number: { key: 'days', from: 14, to: 10 }, by: 'Amina Otieno' });
    // Romania's own days are untouched; a number nobody wrote is a slip in the code.
    expect(ruleNumber('ro-uit', 'days')).toBe(5);
    expect(ruleNumber('ro-uit', 'acquisitionDays')).toBe(15);
    expect(() => ruleNumber('bg-utn', 'weeks')).toThrow(/has no number/);
    // A code of 1 December counts ten days now: its last day is the 10th.
    const [code] = fiscalCodesFor({ bg: { code: 'BG1234567', from: '2026-12-01' } }, { pickupCountry: 'NL', destCountry: 'BG', weightKg: 100 }, { now: NOW });
    expect(code.validThrough).toBe('2026-12-10');
  });

  describe('what a load is asked while its country’s rule is set aside', () => {
    const toBG = { pickupCountry: 'NL', destCountry: 'BG', weightKg: 100 };
    const both = { pickupCountry: 'RO', destCountry: 'BG', weightKg: 100 };
    const said = { now: NOW, by: 'Anna' };

    it('on hold: not asked, not read, not refused at the taking over, nobody told it runs out — and the other country as ever', () => {
      rules.hold('BG', 'bg-utn', hold, amina, NOW);
      expect(fiscalCountriesOf('NL', 'BG', NOW)).toEqual([]);
      expect(fiscalCodesFor(undefined, toBG, said)).toEqual([]);
      expect(fiscalCodesFor({ bg: { code: 'BG1234567', from: '2026-11-29' } }, toBG, said)).toEqual([]);
      // Romania's code is still asked of a load that touches both.
      expect(fiscalCountriesOf('RO', 'BG', NOW)).toEqual(['RO']);
      expect(() => fiscalCodesFor(undefined, both, said)).toThrow(/Romania/);
      // A code kept from before the hold, now past its day: the driver is not stopped for it, and nobody is told.
      const old = [{ country: 'BG' as const, kind: 'UTN' as const, code: 'BG1234567', from: '2026-11-01', validThrough: '2026-11-14', saidAt: '2026-11-01T08:00:00Z' }];
      expect(fiscalPickupRefusal(old, NOW)).toBeUndefined();
      expect(fiscalCodesDue(old, [], NOW)).toEqual([]);
      rules.enforce('BG', 'bg-utn', { reason: 'The list is back in force.' }, amina, NOW + 1);
      expect(fiscalPickupRefusal(old, NOW + 1)).toMatch(/ran out/);
      expect(fiscalCodesDue(old, [], NOW + 1)).toHaveLength(1);
    });

    it('warn only: asked, and nothing refused — a missing code is let through, a good one kept, one that does not read dropped', () => {
      rules.hold('BG', 'bg-utn', { ...hold, state: 'warn' }, amina, NOW);
      expect(fiscalCountriesOf('NL', 'BG', NOW)).toEqual(['BG']);
      expect(fiscalCodesFor(undefined, toBG, said)).toEqual([]);
      expect(fiscalCodesFor({ bg: { code: 'BG1234567', from: '2026-11-29' } }, toBG, said)).toMatchObject([{ country: 'BG', code: 'BG1234567', validThrough: '2026-12-12' }]);
      expect(fiscalCodesFor({ bg: { code: '!!', from: '2026-11-29' } }, toBG, said)).toEqual([]);
      expect(fiscalCodesFor({ bg: { code: 'BG1234567', from: '2026-10-01' } }, toBG, said)).toEqual([]);
      // Enforced, each of those three is refused.
      rules.enforce('BG', 'bg-utn', { reason: 'The list is back in force.' }, amina, NOW + 1);
      const later = { now: NOW + 1, by: 'Anna' };
      expect(() => fiscalCodesFor(undefined, toBG, later)).toThrow(/Bulgaria/);
      expect(() => fiscalCodesFor({ bg: { code: '!!', from: '2026-11-29' } }, toBG, later)).toThrow(/6 to 40/);
      expect(() => fiscalCodesFor({ bg: { code: 'BG1234567', from: '2026-10-01' } }, toBG, later)).toThrow(/ran out/);
    });

    it('what was accepted meanwhile is marked, and its note says so', () => {
      expect(fiscalRuleMarks('NL', 'BG', NOW)).toEqual([]);
      rules.hold('BG', 'bg-utn', hold, amina, NOW);
      rules.hold('RO', 'ro-uit', { ...hold, state: 'warn' }, amina, NOW);
      const at = new Date(NOW).toISOString();
      expect(fiscalRuleMarks('ro', 'BG', NOW)).toEqual([
        { rule: 'ro-uit', country: 'RO', state: 'warn', at },
        { rule: 'bg-utn', country: 'BG', state: 'hold', at },
      ]);
      // A load that touches neither country carries no mark of their rules.
      expect(fiscalRuleMarks('NL', 'DE', NOW)).toEqual([]);
      expect(ruleMarksOf(['ke-etims'], NOW)).toEqual([]);
      const lines = ruleMarkLines(fiscalRuleMarks('RO', 'BG', NOW), (iso) => iso.slice(0, 10));
      expect(lines[0]).toMatch(/^Romania, RO e-Transport: SeeBuyGet only warned for this rule when the load was accepted \(2026-11-30\); a missing or unreadable UIT code was let through$/);
      expect(lines[1]).toMatch(/^Bulgaria, goods with high fiscal risk: SeeBuyGet had this rule on hold when the load was accepted \(2026-11-30\); no UTN code was asked$/);
      expect(ruleMarkLines(undefined, String)).toEqual([]);
    });
  });

  it('with no register (a rule’s own unit test) every rule is enforced with its numbers as written', () => {
    rules.hold('BG', 'bg-utn', hold, amina, NOW);
    rules.setNumber('BG', 'bg-utn', { key: 'days', value: 10, ...why }, amina, NOW);
    useRuleBook(undefined);
    expect(ruleState('bg-utn', NOW)).toBe('enforced');
    expect(ruleNumber('bg-utn', 'days')).toBe(14);
  });
});
