import { NATIONAL_RULES, useRuleBook, type RuleState } from '../../foundation/national-rules/national-rules';
import { BorderManifestService } from './border-manifest.service';
import { manifestPairBetween } from './border-manifest.types';
import { CommercialInvoiceService } from './commercial-invoice.service';
import type { Freight } from './dispatch.types';
import { fiscalCodesFor, fiscalNoteLines } from './fiscal-codes';
import { loadRuleMarkLines, loadRuleMarks } from './load-rule-marks';
import { NationalRulesController } from './national-rules.controller';
import { NOTICE_EN, NOTICE_TRANSLATIONS } from './notice-words/catalog';
import { scaleStanding, siteToolsView, stampAsked, type SiteTools } from './site-tools';
import { ownPlateRequired } from './trailer-rules';

/*
 * 2026-11-30 — THE OLDER NATIONAL RULES ASK THE REGISTER TOO (the owner: "fix as recommended"): Romania's thresholds are
 * numbers of its rule; Kenya's stamp on a scale, a trailer's own registration in Kenya and the Netherlands, and the
 * Moyale manifest each way can be set aside by their own country and by no other.
 */
const NOW = Date.parse('2026-11-30T10:00:00Z');

describe('the older national rules ask the register', () => {
  let states: Record<string, RuleState>;
  let numbers: Record<string, number>;
  beforeEach(() => {
    states = {};
    numbers = {};
    useRuleBook({ stateOf: (id) => states[id] ?? 'enforced', numberOf: (id, key) => numbers[`${id}.${key}`] });
  });
  afterEach(() => useRuleBook(undefined));

  it('every rule of the register has its name for the email, in every language', () => {
    for (const r of NATIONAL_RULES) {
      const key = `mail.national-rule-news.rule.${r.id}`;
      expect(NOTICE_EN).toHaveProperty([key]);
      for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) expect(NOTICE_TRANSLATIONS[lang]).toHaveProperty([key]);
    }
  });

  describe('Romania’s thresholds are numbers of its rule', () => {
    const said = { now: NOW, by: 'Anna' };
    const none = { ro: { exempt: 'thresholds' } };

    it('as the law is written here: 500 kg and RON 10,000', () => {
      expect(() => fiscalCodesFor(none, { pickupCountry: 'NL', destCountry: 'RO', weightKg: 501 }, said)).toThrow(/weighs 501 kg: over 500 kg/);
      expect(fiscalCodesFor(none, { pickupCountry: 'NL', destCountry: 'RO', weightKg: 500 }, said)).toHaveLength(1);
      expect(() => fiscalCodesFor(none, { pickupCountry: 'NL', destCountry: 'RO', weightKg: 100, valueRon: 10_001 }, said)).toThrow(/about RON 10,001: over RON 10,000/);
      expect(fiscalNoteLines([{ country: 'RO', kind: 'UIT', exempt: 'thresholds', saidAt: '2026-11-30T10:00:00Z' }], (iso) => iso.slice(0, 10))[0]).toContain('no consignment weighs over 500 kg gross or is worth over RON 10,000');
    });

    it('as staff set them where the law changed them — the refusal and the note say the new figures', () => {
      numbers['ro-uit.weightKg'] = 1000;
      numbers['ro-uit.valueRon'] = 25_000;
      expect(fiscalCodesFor(none, { pickupCountry: 'NL', destCountry: 'RO', weightKg: 800, valueRon: 20_000 }, said)).toHaveLength(1);
      expect(() => fiscalCodesFor(none, { pickupCountry: 'NL', destCountry: 'RO', weightKg: 1001 }, said)).toThrow(/over 1000 kg/);
      expect(() => fiscalCodesFor(none, { pickupCountry: 'NL', destCountry: 'RO', weightKg: 100, valueRon: 25_001 }, said)).toThrow(/over RON 25,000/);
      expect(fiscalNoteLines([{ country: 'RO', kind: 'UIT', exempt: 'thresholds', saidAt: '2026-11-30T10:00:00Z' }], (iso) => iso.slice(0, 10))[0]).toContain('over 1000 kg gross or is worth over RON 25,000');
    });

    it('a screen reads them, and each code’s days, from the server — a country on hold is not there', () => {
      const asked = () => new NationalRulesController({} as never).asked().fiscalCodes;
      expect(asked()).toEqual([
        { country: 'RO', kind: 'UIT', state: 'enforced', days: 5, weightKg: 500, valueRon: 10_000 },
        { country: 'BG', kind: 'UTN', state: 'enforced', days: 14 },
      ]);
      numbers['ro-uit.weightKg'] = 1000;
      numbers['bg-utn.days'] = 10;
      states['bg-utn'] = 'warn';
      expect(asked()).toEqual([
        { country: 'RO', kind: 'UIT', state: 'enforced', days: 5, weightKg: 1000, valueRon: 10_000 },
        { country: 'BG', kind: 'UTN', state: 'warn', days: 10 },
      ]);
      states['ro-uit'] = 'hold';
      expect(asked().map((c) => c.country)).toEqual(['BG']);
    });
  });

  it('Kenya’s stamp on a scale: on hold no stamp is asked there, and a scale said approved is weighed on; nothing changes elsewhere', () => {
    const approved: SiteTools = { scale: { maxKg: 30, approved: true }, labelPrinter: false, cctv: false } as SiteTools;
    expect(stampAsked('KE', NOW)).toBe(true);
    expect(stampAsked('NL', NOW)).toBe(false);
    expect(scaleStanding(approved, 'KE', NOW).state).toBe('not_approved');
    expect(siteToolsView([], approved, 'KE', NOW).stampCountry).toBe(true);
    states['ke-scale-stamp'] = 'hold';
    expect(stampAsked('KE', NOW)).toBe(false);
    expect(scaleStanding(approved, 'KE', NOW).state).toBe('ok');
    expect(siteToolsView([], approved, 'KE', NOW).stampCountry).toBe(false);
    expect(scaleStanding(approved, 'NL', NOW).state).toBe('ok');
    // Another country's rule on hold does nothing to Kenya's.
    states = { 'nl-trailer-plate': 'hold' };
    expect(stampAsked('KE', NOW)).toBe(true);
  });

  it('a trailer’s own registration: Kenya’s and the Netherlands’ are each their own rule', () => {
    expect([ownPlateRequired('KE', 500, NOW), ownPlateRequired('NL', 751, NOW), ownPlateRequired('NL', 750, NOW), ownPlateRequired('UG', 2000, NOW)]).toEqual([true, true, false, false]);
    states['ke-trailer-plate'] = 'hold';
    expect([ownPlateRequired('KE', 500, NOW), ownPlateRequired('NL', 751, NOW)]).toEqual([false, true]);
    states = { 'nl-trailer-plate': 'hold' };
    expect([ownPlateRequired('KE', 500, NOW), ownPlateRequired('NL', 751, NOW)]).toEqual([true, false]);
    // Which licence covers the pair is road safety: in the register, and never set aside.
    // So is keeping a Dutch citizen service number out (2026-12-05, id-numbers.ts): holding it would let a BSN in.
    for (const id of ['nl-trailer-licence', 'ug-trailer-licence', 'nl-fee-vat', 'nl-no-bsn']) expect(NATIONAL_RULES.find((r) => r.id === id)!.can).toEqual([]);
  });

  describe('the Moyale manifest, each way its own country’s rule', () => {
    const load = (over: Partial<Freight> = {}): Freight => ({ freightId: 'frt_m1', code: 'FRT-501', description: 'Black tea', weightKg: 9000, status: 'claimed', pickupCountry: 'KE', destCountry: 'ET', ...over }) as unknown as Freight;
    let manifests: BorderManifestService;
    beforeEach(() => {
      manifests = new BorderManifestService(new CommercialInvoiceService());
    });

    it('on hold that way asks no manifest; the other way, and the pair itself, are as ever', () => {
      states['ke-border-manifest'] = 'hold';
      expect(manifests.pairOf(load())).toBeUndefined();
      expect(manifests.gaps(load(), {})).toEqual([]);
      expect(manifests.pickupRefusal(load(), {}, NOW)).toBeUndefined();
      expect(manifests.status(load(), { mayWrite: true })).toMatchObject({ required: false });
      expect(manifests.pairOf(load({ pickupCountry: 'ET', destCountry: 'KE' }))).toBe('ET>KE');
      expect(manifests.pickupRefusal(load({ pickupCountry: 'ET', destCountry: 'KE' }), {}, NOW)).toMatch(/border manifest is not complete/);
      expect(manifestPairBetween('ke', 'et')).toBe('KE>ET');
    });

    it('warn only: what it lacks is still listed, and nobody is stopped at pickup for it', () => {
      expect(manifests.pickupRefusal(load(), {}, NOW)).toMatch(/border manifest is not complete/);
      states['ke-border-manifest'] = 'warn';
      expect(manifests.pairOf(load())).toBe('KE>ET');
      expect(manifests.gaps(load(), {}).length).toBeGreaterThan(0);
      expect(manifests.pickupRefusal(load(), {}, NOW)).toBeUndefined();
    });
  });

  it('a load keeps the marks of every rule that was set aside when it was accepted, and its note says each', () => {
    expect(loadRuleMarks('KE', 'ET', NOW)).toEqual([]);
    states['ke-border-manifest'] = 'hold';
    states['et-border-manifest'] = 'warn';
    states['bg-utn'] = 'hold';
    const at = new Date(NOW).toISOString();
    expect(loadRuleMarks('KE', 'ET', NOW)).toEqual([{ rule: 'ke-border-manifest', country: 'KE', state: 'hold', at }]);
    expect(loadRuleMarks('ET', 'KE', NOW)).toEqual([{ rule: 'et-border-manifest', country: 'ET', state: 'warn', at }]);
    expect(loadRuleMarks('NL', 'BG', NOW)).toEqual([{ rule: 'bg-utn', country: 'BG', state: 'hold', at }]);
    expect(loadRuleMarks('KE', 'UG', NOW)).toEqual([]);
    const day = (iso: string) => iso.slice(0, 10);
    expect(loadRuleMarkLines(loadRuleMarks('KE', 'ET', NOW), day)).toEqual(['Kenya to Ethiopia, the border manifest: SeeBuyGet had this rule on hold when the load was accepted (2026-11-30); no manifest was asked']);
    expect(loadRuleMarkLines(loadRuleMarks('ET', 'KE', NOW), day)).toEqual(['Ethiopia to Kenya, the border manifest: SeeBuyGet only warned for this rule when the load was accepted (2026-11-30); the load was not stopped for what its manifest lacked']);
    expect(loadRuleMarkLines(loadRuleMarks('NL', 'BG', NOW), day)[0]).toMatch(/^Bulgaria, goods with high fiscal risk: SeeBuyGet had this rule on hold/);
  });
});
