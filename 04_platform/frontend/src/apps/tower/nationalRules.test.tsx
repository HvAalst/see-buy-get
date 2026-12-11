import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { fiscalCardWords, fiscalCountriesOf, fiscalFigures, fiscalReady, fiscalWarnOnly, setFiscalAsked } from '../../shared/fiscal-codes';
import { readFiscalAsked } from '../../shared/fiscalAsked';
import { FiscalCodes } from '../../shared/ui/FiscalCodes';
import { KNOWN_RULES, STATE_WORDS, rulesAside, holdReady, numberName, numberReady, reviewBounds, ruleAsks, ruleChangeLine, ruleName, type NationalRuleRow, type NationalRules } from './nationalRules';
import { RegulationsBody, RegulationsScreen, RulesAsideNote } from './screens/RegulationsScreen';
import { offered } from './staffRoles';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-11-30 — REGULATIONS ON THE STAFF CONSOLE (the owner: "When regulations change we should be able to 'On Hold' the
 * regulation via the country staff console"; "yes, build it on those conditions"). Each national rule with its state; an
 * administrator sets it aside with a reason, a source and a review day; a second confirms; numbers follow the law.
 */
const NOW = Date.parse('2026-11-30T10:00:00Z');
const utn: NationalRuleRow = {
  id: 'bg-utn',
  country: 'BG',
  authority: 'National Revenue Agency',
  law: 'Tax and Social Insurance Procedure Code art. 127i',
  can: ['warn', 'hold'],
  state: 'enforced',
  numbers: [{ key: 'days', value: 14, written: 14, min: 1, max: 60, unit: 'days' }],
  changes: [],
};
const held: NationalRuleRow = {
  ...utn,
  state: 'hold',
  hold: { state: 'hold', reason: 'The Minister withdrew the list this morning.', source: 'State Gazette 99/2026', since: '2026-11-30T09:00:00.000Z', by: 'Amina Otieno', reviewOn: '2026-12-20', lapsesAt: '2026-12-03T09:00:00.000Z', mine: false },
  numbers: [{ key: 'days', value: 10, written: 14, min: 1, max: 60, unit: 'days' }],
  changes: [
    { id: 'c2', rule: 'bg-utn', country: 'BG', at: '2026-11-30T09:00:00.000Z', by: 'Amina Otieno', kind: 'held', reason: 'The Minister withdrew the list this morning.', source: 'State Gazette 99/2026', reviewOn: '2026-12-20' },
    { id: 'c1', rule: 'bg-utn', country: 'BG', at: '2026-11-29T09:00:00.000Z', by: 'Boris Petrov', kind: 'number', reason: 'The ordinance now gives ten days.', source: 'State Gazette 98/2026', number: { key: 'days', from: 14, to: 10 } },
  ],
};
const vat: NationalRuleRow = { id: 'nl-fee-vat', country: 'NL', authority: 'Belastingdienst', law: 'Wet op de omzetbelasting 1968', can: [], state: 'enforced', numbers: [], changes: [] };
const viewOf = (...rules: NationalRuleRow[]): NationalRules => ({ rules, unconfirmedDays: 3, reviewMaxDays: 30 });
const nameOf = (c: string) => ({ BG: 'Bulgaria', NL: 'Netherlands' })[c] ?? c;
const nothing = () => undefined;
const body = (view: NationalRules, writer = true) => renderToString(<RegulationsBody view={view} writer={writer} busy={null} now={NOW} nameOf={nameOf} onHold={nothing} onConfirm={nothing} onEnforce={nothing} onNumber={nothing} />);

describe('national rules, as the console reads them', () => {
  it('names a rule and what it asks in the reader’s words; one this app does not know yet by its id', () => {
    expect(ruleName('bg-utn', t)).toBe(t('tower.rules.name.bg-utn'));
    expect(ruleAsks('ke-etims', t)).toBe(t('tower.rules.asks.ke-etims'));
    expect(ruleName('xx-new-rule', t)).toBe('xx-new-rule');
    expect(ruleAsks('xx-new-rule', t)).toBe('');
    expect(numberName('days', t)).toBe(t('tower.rules.number.days'));
    expect(numberName('unknownNumber', t)).toBe('unknownNumber');
    expect(Object.keys(STATE_WORDS)).toEqual(['enforced', 'warn', 'hold']);
  });

  it('every rule this app knows has its name and what it asks, in words — and the two new numbers of Romania’s rule', () => {
    // 2026-12-05 — the fourteenth: no Dutch citizen service number, a rule nobody may set aside.
    // 2026-12-11 — and five more: a clearing agent's licence in Kenya, Uganda, Tanzania and Ethiopia, and a customs
    // representative's EORI number in the Netherlands (the clearing-agent plan, part 3), each a rule staff may warn or hold.
    expect(KNOWN_RULES).toHaveLength(19);
    expect(ruleName('nl-no-bsn', t)).toBe('Netherlands: no citizen service number (BSN)');
    expect(ruleName('ke-clearing-licence', t)).toBe('Kenya: a clearing agent’s licence, checked before it is appointed');
    expect(ruleName('nl-customs-representative', t)).toMatch(/^Netherlands: a customs representative’s EORI number/);
    for (const id of KNOWN_RULES) {
      expect(ruleName(id, t)).not.toBe(`tower.rules.name.${id}`);
      expect(ruleName(id, t).length).toBeGreaterThan(8);
      expect(ruleAsks(id, t)).not.toBe(`tower.rules.asks.${id}`);
      expect(ruleAsks(id, t).length).toBeGreaterThan(20);
    }
    expect(numberName('weightKg', t)).toBe(t('tower.rules.number.weightKg'));
    expect(numberName('valueRon', t)).toBe(t('tower.rules.number.valueRon'));
    // A figure of five or six digits can be typed and sent.
    const ron = { key: 'valueRon', value: 10_000, written: 10_000, min: 1, max: 10_000_000, unit: 'RON' };
    expect(numberReady(ron, { value: '25000', reason: 'The ordinance raised the value.', source: 'Monitorul Oficial 1/2027' })).toBe(true);
  });

  it('a review day runs from tomorrow to the furthest the server allows; a set-aside needs a reason, a source and a day in between', () => {
    const bounds = reviewBounds(NOW, 30);
    expect(bounds).toEqual({ min: '2026-12-01', max: '2026-12-30' });
    const good = { reason: 'The Minister withdrew the list.', source: 'State Gazette 99/2026', reviewOn: '2026-12-20' };
    expect(holdReady(good, bounds)).toBe(true);
    expect(holdReady({ ...good, reason: 'because' }, bounds)).toBe(false);
    expect(holdReady({ ...good, source: '' }, bounds)).toBe(false);
    expect(holdReady({ ...good, reviewOn: '' }, bounds)).toBe(false);
    expect(holdReady({ ...good, reviewOn: '2026-11-30' }, bounds)).toBe(false);
    expect(holdReady({ ...good, reviewOn: '2026-12-31' }, bounds)).toBe(false);
  });

  it('a new number is whole, within the rule’s bounds, not what it is already, with a reason and a source', () => {
    const n = utn.numbers[0];
    const why = { reason: 'The ordinance now gives ten days.', source: 'State Gazette 98/2026' };
    expect(numberReady(n, { value: '10', ...why })).toBe(true);
    for (const value of ['', '14', '0', '61', '7.5', 'ten']) expect(numberReady(n, { value, ...why })).toBe(false);
    expect(numberReady(n, { value: '10', reason: '', source: why.source })).toBe(false);
    expect(numberReady(n, { value: '10', reason: why.reason, source: '' })).toBe(false);
  });

  it('says each change as who did what, and why', () => {
    expect(ruleChangeLine(held.changes[0], t)).toBe(t('tower.rules.change.held', { by: 'Amina Otieno', reason: 'The Minister withdrew the list this morning.' }));
    expect(ruleChangeLine(held.changes[1], t)).toBe(t('tower.rules.change.number', { by: 'Boris Petrov', what: t('tower.rules.number.days'), from: 14, to: 10, reason: 'The ordinance now gives ten days.' }));
    expect(ruleChangeLine({ ...held.changes[0], kind: 'lapsed_unconfirmed', by: 'the system' }, t)).toBe(t('tower.rules.change.lapsedUnconfirmed'));
    expect(ruleChangeLine({ ...held.changes[0], kind: 'confirmed', by: 'Boris Petrov' }, t)).toBe(t('tower.rules.change.confirmed', { by: 'Boris Petrov' }));
  });

  it('is administration’s screen, in the Setup group', () => {
    expect(offered('rules', ['admin'])).toBe(true);
    expect(offered('rules', ['support'])).toBe(false);
  });
});

describe('the Regulations screen', () => {
  const state = { who: { mode: 'operator', roles: ['admin'], name: 'Boris Petrov' }, apiBase: 'https://seebuyget.com' } as unknown as TowerState;
  const actions = { client: () => null } as unknown as TowerActions;

  it('renders its title and lede before the rules arrive', () => {
    const html = renderToString(<RegulationsScreen state={state} actions={actions} />);
    expect(html).toContain(t('tower.rules.title'));
    expect(html).toContain(t('tower.rules.lede').slice(0, 40));
  });

  it('an enforced rule: its country, authority and law, what the state means, and both ways to set it aside', () => {
    const html = body(viewOf(utn));
    expect(html).toContain(t('tower.rules.name.bg-utn'));
    expect(html).toContain('Bulgaria');
    expect(html).toContain('National Revenue Agency');
    expect(html).toContain(`>${t('tower.rules.state.enforced')}<`);
    expect(html).toContain(t('tower.rules.means.enforced'));
    expect(html).toContain(`>${t('tower.rules.setHold')}<`);
    expect(html).toContain(`>${t('tower.rules.setWarn')}<`);
    expect(html).not.toContain(`>${t('tower.rules.enforce')}<`);
    expect(html).not.toContain(`>${t('tower.rules.confirm')}<`);
    expect(html).toContain(t('tower.rules.noChanges'));
  });

  it('a rule on hold: who, why, the source, the review day, when it goes back by itself — and Confirm for a second administrator, never for the one who set it', () => {
    const html = body(viewOf(held));
    expect(html).toContain(`>${t('tower.rules.state.hold')}<`);
    expect(html).toContain(t('tower.rules.means.hold'));
    expect(html).toContain('Amina Otieno');
    expect(html).toContain('The Minister withdrew the list this morning.');
    expect(html).toContain('State Gazette 99/2026');
    expect(html).toContain('2026-12-20');
    expect(html).toContain(`>${t('tower.rules.confirm')}<`);
    expect(html).toContain(`>${t('tower.rules.enforce')}<`);
    // The state it is in is not offered again; the other one is.
    expect(html).not.toContain(`>${t('tower.rules.setHold')}<`);
    expect(html).toContain(`>${t('tower.rules.setWarn')}<`);
    // A number staff changed says what the rule was written with.
    expect(html).toContain(t('tower.rules.number.written', { written: 14 }));
    expect(html).toContain(t('tower.rules.change.held', { by: 'Amina Otieno', reason: 'The Minister withdrew the list this morning.' }));
    const own = body(viewOf({ ...held, hold: { ...held.hold!, mine: true } }));
    expect(own).not.toContain(`>${t('tower.rules.confirm')}<`);
    expect(own).toContain(t('tower.rules.confirmOwn'));
    // Confirmed: nothing left to confirm, and no "goes back" line.
    const confirmed = body(viewOf({ ...held, hold: { ...held.hold!, lapsesAt: undefined, confirmedBy: 'Boris Petrov', confirmedAt: '2026-11-30T12:00:00.000Z' } }));
    expect(confirmed).not.toContain(`>${t('tower.rules.confirm')}<`);
    expect(confirmed).toContain('Boris Petrov');
  });

  it('a rule that is never held says so and offers nothing; anybody but administration reads only; no rule at all is said', () => {
    const html = body(viewOf(vat));
    expect(html).toContain(t('tower.rules.never'));
    expect(html).not.toContain(`>${t('tower.rules.setHold')}<`);
    expect(html).not.toContain(`>${t('tower.rules.setWarn')}<`);
    const reader = body(viewOf(utn, held), false);
    expect(reader).toContain(t('tower.rules.readOnly'));
    for (const key of ['tower.rules.setHold', 'tower.rules.setWarn', 'tower.rules.confirm', 'tower.rules.enforce', 'tower.rules.number.change'] as const) expect(reader).not.toContain(`>${t(key)}<`);
    expect(body(viewOf())).toContain(t('tower.rules.none'));
    // 2026-12-08 — a country picked: only its rules were read, and "none" names it, never every country one works in.
    const picked = renderToString(<RegulationsBody view={viewOf()} writer busy={null} now={NOW} picked="NL" nameOf={nameOf} onHold={nothing} onConfirm={nothing} onEnforce={nothing} onNumber={nothing} />);
    expect(picked).toContain(t('tower.rules.nonePicked', { country: 'Netherlands' }));
    expect(picked).not.toContain(t('tower.rules.none'));
  });
});

describe('the overview says when a national rule is not enforced (2026-11-30)', () => {
  it('nothing while every rule is enforced, or while the rules could not be read', () => {
    expect(rulesAside(null)).toEqual([]);
    expect(rulesAside(viewOf(utn, vat))).toEqual([]);
    expect(renderToString(<RulesAsideNote aside={[]} onOpen={nothing} />)).toBe('');
  });

  it('each rule set aside by its name and its state, counted; the way to Regulations for administration only', () => {
    const warned: NationalRuleRow = { ...utn, id: 'ro-uit', country: 'RO', state: 'warn' };
    const aside = rulesAside(viewOf(utn, held, warned, vat));
    expect(aside.map((r) => r.id)).toEqual(['bg-utn', 'ro-uit']);
    const html = renderToString(<RulesAsideNote aside={aside} onOpen={nothing} />);
    expect(html).toContain(t('tower.rules.asideLine', { n: 2 }));
    expect(html).toContain(`${t('tower.rules.name.bg-utn')} (${t('tower.rules.state.hold')})`);
    expect(html).toContain(`${t('tower.rules.name.ro-uit')} (${t('tower.rules.state.warn')})`);
    expect(html).toContain(`>${t('tower.rules.open')}<`);
    expect(t('tower.rules.asideLine', { n: 1 })).toMatch(/^1 national rule is /);
    const reader = renderToString(<RulesAsideNote aside={aside} />);
    expect(reader).toContain(t('tower.rules.name.bg-utn'));
    expect(reader).not.toContain(`>${t('tower.rules.open')}<`);
  });
});

describe('which codes a form asks follows the server (2026-11-30)', () => {
  afterEach(() => setFiscalAsked(null));
  const code = { choice: 'code' as const, code: 'BG1234567', from: '2026-11-29' };

  it('until the server has answered, both countries are asked as ever', () => {
    expect(fiscalCountriesOf('RO', 'BG')).toEqual(['RO', 'BG']);
    expect(fiscalWarnOnly('BG')).toBe(false);
  });

  it('a country whose rule is on hold is not asked; one that only warns is asked and may be left unanswered', () => {
    setFiscalAsked([{ country: 'RO', state: 'enforced' }]);
    expect(fiscalCountriesOf('RO', 'BG')).toEqual(['RO']);
    expect(fiscalCountriesOf('NL', 'BG')).toEqual([]);
    setFiscalAsked([
      { country: 'RO', state: 'enforced' },
      { country: 'BG', state: 'warn' },
    ]);
    expect(fiscalCountriesOf('NL', 'BG')).toEqual(['BG']);
    expect(fiscalWarnOnly('BG')).toBe(true);
    expect(fiscalWarnOnly('RO')).toBe(false);
    // Left unanswered: the form lets it through, with nothing to certify.
    expect(fiscalReady({}, ['BG'])).toBe(true);
    // Answered: it still has to read, and be certified.
    expect(fiscalReady({ BG: code }, ['BG'])).toBe(false);
    expect(fiscalReady({ BG: code, indemnity: true }, ['BG'])).toBe(true);
    expect(fiscalReady({ BG: { ...code, code: '!!' }, indemnity: true }, ['BG'])).toBe(false);
    // Romania is enforced: unanswered, the form waits.
    expect(fiscalReady({}, ['RO', 'BG'])).toBe(false);
  });
});

describe('Romania’s figures and “warn only”, on every app’s forms (2026-11-30)', () => {
  afterEach(() => {
    setFiscalAsked(null);
    vi.unstubAllGlobals();
  });
  const card = { country: 'RO' as const, kind: 'UIT' as const, exempt: 'thresholds' as const };
  const words = () => fiscalCardWords(card, t, 'Romania', String).line;

  it('the law as written in the apps until the server says otherwise: 500 kg and RON 10,000', () => {
    expect(fiscalFigures()).toEqual({ kg: '500', ron: '10,000' });
    expect(words()).toBe(t('common.fiscal.cardThresholds', { country: 'Romania', kg: '500', ron: '10,000' }));
    expect(words()).toContain('500 kg');
    expect(words()).toContain('RON 10,000');
    expect(t('common.fiscal.roBody', fiscalFigures())).not.toMatch(/[{}]/);
    expect(t('common.fiscal.roThresholds', fiscalFigures())).not.toMatch(/[{}]/);
    expect(t('common.aboard.flag.overRon', fiscalFigures())).toContain('RON 10,000');
  });

  it('the figures of the rule as staff set them, once the server has answered; back to the written ones when Romania is not in its answer', () => {
    setFiscalAsked([{ country: 'RO', state: 'enforced', weightKg: 1000, valueRon: 25_000 }]);
    expect(fiscalFigures()).toEqual({ kg: '1,000', ron: '25,000' });
    expect(words()).toContain('1,000 kg');
    expect(words()).toContain('RON 25,000');
    setFiscalAsked([{ country: 'BG', state: 'enforced' }]);
    expect(fiscalFigures()).toEqual({ kg: '500', ron: '10,000' });
    setFiscalAsked([{ country: 'RO', state: 'enforced', weightKg: 0, valueRon: Number.NaN }]);
    expect(fiscalFigures()).toEqual({ kg: '500', ron: '10,000' });
  });

  it('a form says so where a country only warns, and nowhere else', () => {
    const form = () => renderToString(<FiscalCodes countries={['RO', 'BG']} value={{}} onChange={() => undefined} idPrefix="x" />);
    expect(form()).not.toContain(t('common.fiscal.warnOnly'));
    setFiscalAsked([
      { country: 'RO', state: 'enforced' },
      { country: 'BG', state: 'warn' },
    ]);
    expect(form().split(t('common.fiscal.warnOnly')).length - 1).toBe(1);
  });

  it('reads what is asked from the server once for the page, with no sign-in; a failed read changes nothing and is asked again', async () => {
    const calls: string[] = [];
    let answer: () => Response = () => new Response('nope', { status: 503 });
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url));
      return answer();
    });
    const t0 = 1_000_000_000_000;
    expect(await readFiscalAsked(t0)).toBe(false);
    expect(fiscalCountriesOf('RO', 'BG')).toEqual(['RO', 'BG']);
    answer = () => new Response(JSON.stringify({ fiscalCodes: [{ country: 'RO', kind: 'UIT', state: 'enforced', days: 5, weightKg: 800, valueRon: 10_000 }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    expect(await readFiscalAsked(t0 + 1000)).toBe(true);
    expect(calls[1]).toMatch(/\/v1\/sbg\/national-rules\/asked$/);
    expect(fiscalCountriesOf('RO', 'BG')).toEqual(['RO']);
    expect(fiscalFigures().kg).toBe('800');
    // Within five minutes the page does not ask again; after, it does.
    await readFiscalAsked(t0 + 60_000);
    expect(calls).toHaveLength(2);
    await readFiscalAsked(t0 + 1000 + 300_001);
    expect(calls).toHaveLength(3);
  });
});
