import { NOTICE_TRANSLATIONS } from './catalog';
import { andList, listOf, orList, said, sayEnglish, sayIn, type NoticeLang, type Said } from './say';
import { cannotDo, cannotDoSaid } from '../load-work';
import { tempRangeGap, tempRangeGapSaid } from '../heavy-cargo';
import { dangerousGoodsGap, dangerousGoodsGapSaid } from '../cargo.types';
import { towingRefusal, towingRefusalSaid } from '../trailer-rules';
import { capSaid, capWords } from '../custody-cap';
import { spaceProblem } from '../hub-space';
import { palletVehicleRefusal, palletVehicleRefusalSaid, volumeRefusal, volumeRefusalSaid } from '../air-terminal.types';
import { glnProblem, glnRefusal, glnRefusalSaid } from '../../../foundation/gs1/gs1';
import { borderRefusalOf } from '../border-rules.types';
import { blockerSaidOf, blockersFor, boardSaidIn } from '../freight-board';
import { codeSaid, type CodeKind } from './codes';
import { FINDING_WORDS } from '../tamper.types';
import { saidFor } from '../../../foundation/http/problem.filter';
import { containerNoWhySaid, parseContainerNo } from '../container-box';
import { readFileSync } from 'fs';
import { join } from 'path';

/*
 * 2026-11-29 — A REFUSAL THAT PASSES ON WORDS MADE ELSEWHERE IS SAID IN THE APP'S LANGUAGE (the owner: "go ahead"). Why a load may
 * not be taken, a custody cap, a trailer, a hub's bag places, dangerous goods, a temperature range, a GLN: each is built as a phrase
 * where it is made. The English is what it always was — the string the board and the older callers read is that phrase in English —
 * and every language says the whole of it.
 */
const LANGS: Array<Exclude<NoticeLang, 'en'>> = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'];
const van = { vehicleClass: 'van', plate: 'KDA 123A', towLimits: { brakedKg: 2000, unbrakedKg: 750, grossKg: 3000 } };
const trailer = { plate: 'WX-12-YZ', maxKg: 1500, emptyKg: 400, braked: true, closed: true, ramp: false };
const towing = { country: 'NL', countryName: 'Netherlands', kinds: ['B'], vehicle: van, trailer };
const shop = { kind: 'shop' as const, holds: 5, cap: 5, completed: 2, liftedAfter: 10 };
const brings = { helpers: 0, tailLift: false, palletJack: false };

const CASES: Array<[string, Said | undefined, string | undefined]> = [
  ['a long item and a short load space', cannotDoSaid(undefined, brings, 450, 3.2), cannotDo(undefined, brings, 450, 3.2)],
  ['a temperature range on goods not carried cold', tempRangeGapSaid('GEN', { minC: 2, maxC: 8 }), tempRangeGap('GEN', { minC: 2, maxC: 8 })],
  ['dangerous goods not described', dangerousGoodsGapSaid('HAZ-CHEM', undefined), dangerousGoodsGap('HAZ-CHEM', undefined)],
  ['a trailer over what the licence allows', towingRefusalSaid(towing), towingRefusal(towing)],
  ['a trailer behind a truck', towingRefusalSaid({ ...towing, vehicle: { ...van, vehicleClass: 'truck' } }), towingRefusal({ ...towing, vehicle: { ...van, vehicleClass: 'truck' } })],
  ['a shop at its custody cap', capSaid(shop, 'Duka la Mama'), capWords(shop, 'Duka la Mama')],
  ['a hub’s bag places', spaceProblem(0, 10)?.said, spaceProblem(0, 10)?.words],
  ['a load bigger than the load space', volumeRefusalSaid(12, { volumeM3: 10 }), volumeRefusal(12, { volumeM3: 10 })],
  ['air pallets on a van', palletVehicleRefusalSaid(2, { vehicleClass: 'van' }), palletVehicleRefusal(2, { vehicleClass: 'van' })],
  ['a wrong GLN', glnRefusalSaid(glnProblem('123')!), glnRefusal(glnProblem('123')!)],
  // 2026-11-29 — a container number typed wrong: its check digit.
  ['a container number that does not add up', containerNoWhySaid(parseContainerNo('MSCU1234567')), parseContainerNo('MSCU1234567').why],
];

describe('a refusal that passes on words made elsewhere', () => {
  it.each(CASES)('%s: the same English as before, and every language says it whole', (_, s, english) => {
    expect(s).toBeDefined();
    expect(english).toBeDefined();
    expect(sayEnglish(s!)).toBe(english);
    for (const lang of LANGS) {
      const told = sayIn(lang, s!);
      expect({ lang, told: typeof told }).toEqual({ lang, told: 'string' });
      expect(told).not.toBe(english);
      expect(told).not.toMatch(/[{}]/);
    }
  });

  it('a refusal at a border carries its phrase, its message the phrase’s English, and is sent as { code, message } alone', () => {
    const s = said('refuse.load.transitNeededFor', { country: 'KE' });
    const r = borderRefusalOf('NO_TRANSIT_AUTHORITY', s);
    expect(r.said).toBe(s);
    expect(r.message).toBe(sayEnglish(s));
    expect(JSON.parse(JSON.stringify(r))).toEqual({ code: 'NO_TRANSIT_AUTHORITY', message: sayEnglish(s) });
  });

  it('a word put inside a refusal is said in the language too: which end of the load', () => {
    const s = said('refuse.work.sayWhoIsThereTo', { which: said('refuse.work.endPickup') });
    expect(sayEnglish(s)).toBe('Say who is there to help at the pickup: nobody, one person, or two or more');
    for (const lang of LANGS) expect(sayIn(lang, s)).toContain(NOTICE_TRANSLATIONS[lang]['refuse.work.endPickup']!);
  });
});

describe('a list inside a refusal (2026-11-29)', () => {
  const pickup = said('refuse.work.endPickup');
  const delivery = said('refuse.work.endDelivery');

  it('is joined in English exactly as the sender joined it, and said item by item in another language', () => {
    const s = said('refuse.export.letterOfInstructionNotComplete', { gaps: listOf([pickup, delivery, 'KDA 123A'], '; ') });
    expect(sayEnglish(s)).toBe('The letter of instruction is not complete: pickup; delivery; KDA 123A');
    const nl = sayIn('nl', s)!;
    expect(nl).toContain(`${NOTICE_TRANSLATIONS.nl['refuse.work.endPickup']}; ${NOTICE_TRANSLATIONS.nl['refuse.work.endDelivery']}; KDA 123A`);
  });

  it('“or” is the English’s own in English, and each language’s own word elsewhere', () => {
    const s = said('refuse.export.letterOfInstructionNotComplete', { gaps: orList(['road', 'rail', 'air']) });
    expect(sayEnglish(s)).toBe('The letter of instruction is not complete: road or rail or air');
    expect(sayIn('nl', s)).toContain('road, rail of air');
    expect(sayIn('bg', s)).toContain('road, rail или air');
  });

  it('“and” likewise: what a crossing still needs, in the reader’s words and their word for “and”', () => {
    const s = said('refuse.customs.crossesBorderNeeds', { what: said('refuse.customs.thisParcel'), gaps: andList([said('refuse.customs.gapContents'), said('refuse.customs.gapValue')]) });
    expect(sayEnglish(s)).toBe('This parcel crosses a border, so it needs a list of what is in the parcel and what the goods are worth before it can be sent');
    expect(sayIn('nl', s)).toContain(`${NOTICE_TRANSLATIONS.nl['refuse.customs.gapContents']} en ${NOTICE_TRANSLATIONS.nl['refuse.customs.gapValue']}`);
  });

  it('is English everywhere or nowhere: an item a language cannot say leaves the whole refusal unsaid in it', () => {
    const s = said('refuse.export.letterOfInstructionNotComplete', { gaps: listOf([{ key: 'refuse.form.email' } as Said]) });
    expect(sayIn('nl', s)).toBeDefined();
    expect(sayIn('nl', said('refuse.export.letterOfInstructionNotComplete', { gaps: listOf([{ key: 'no.such.phrase' } as unknown as Said]) }))).toBeUndefined();
  });
});

describe('the driver’s board, why a load cannot be taken (2026-11-29)', () => {
  const load = { weightKg: 900, fragile: false, bulk: false, requiredCapabilities: [], requiredEquipment: [] };

  it('carries each mark’s phrase unseen: the mark is { kind, code, message } as before, its message the English', () => {
    const marks = blockersFor(load, null, { remainingKg: 0, loadsPaused: said('refuse.dispatch.loadsPaused', { date: '3 January 2027' }) });
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) {
      const s = blockerSaidOf(m);
      expect({ code: m.code, phrase: Boolean(s) }).toEqual({ code: m.code, phrase: true });
      expect(m.message).toBe(sayEnglish(s!));
      expect(Object.keys(JSON.parse(JSON.stringify(m))).sort()).toEqual(['code', 'kind', 'message']);
    }
  });

  it('is told in the language the app asks in, and in English to an app that asks in none', () => {
    const [mark] = blockersFor(load, null, { remainingKg: 0 });
    const s = blockerSaidOf(mark)!;
    expect(saidFor({ headers: {} }, s)).toBe(mark.message);
    for (const lang of LANGS) expect(saidFor({ headers: { 'x-sbg-lang': lang } }, s)).toBe(sayIn(lang, s));
    expect(saidFor({ headers: { 'x-sbg-lang': 'nl' } }, s)).not.toBe(mark.message);
  });

  it('is what both board doors send: the driver’s and the fleet’s for its driver', () => {
    const src = readFileSync(join(__dirname, '..', 'pudo.controller.ts'), 'utf8');
    expect((src.match(/this\.boardSaidIn\(/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  // 2026-11-29 — and the fleets' machine API: a program that sends x-sbg-lang reads the board in it; one that sends none, English.
  it('is what the fleets’ machine API sends too, in the language the program asks in', () => {
    const src = readFileSync(join(__dirname, '..', 'company-api.controller.ts'), 'utf8');
    expect(src).toMatch(/boardSaidIn\(this\.dispatch\.board\(\{ driverDid: chosen\.did[^)]*\}\), \(s\) => saidFor\(req, s\)\)/);
    const rows = [{ freightId: 'f1', blockers: blockersFor(load, null, { remainingKg: 0, loadsPaused: said('refuse.dispatch.loadsPaused', { date: '3 January 2027' }) }) }];
    const english = boardSaidIn(rows, (s) => saidFor({ headers: {} }, s));
    expect(english).toEqual(rows);
    const nl = boardSaidIn(rows, (s) => saidFor({ headers: { 'x-sbg-lang': 'nl' } }, s));
    expect(nl[0].blockers.map((b) => b.code)).toEqual(rows[0].blockers.map((b) => b.code));
    expect(nl[0].blockers.map((b) => b.message)).toEqual(rows[0].blockers.map((b) => sayIn('nl', blockerSaidOf(b)!)));
  });
});

/*
 * 2026-11-29 — EVERY STATUS A REFUSAL SAYS BACK, IN WORDS (the owner: "fix the remaining weaknesses as recommended"): a shop's, a
 * driver's, a fleet's, a vehicle's, a bag's, an offer's, a proposal's, a run's, a corridor's, a return's, a lot's, a paper's, a
 * country change's. Its English is the code itself, word for word as before; every language says each one.
 */
describe('a status said back', () => {
  const KINDS: Array<[CodeKind, readonly string[]]> = [
    ['agent', ['DRAFT', 'KYC_PENDING', 'APPROVED_UNFUNDED', 'ACTIVE', 'LOCKED']],
    ['driver', ['DRAFT', 'KYC_PENDING', 'ACTIVE', 'SUSPENDED']],
    ['fleetManager', ['DRAFT', 'KYC_PENDING', 'APPROVED', 'ACTIVE', 'SUSPENDED']],
    ['vehicle', ['ACTIVE', 'GROUNDED', 'RETIRED']],
    ['bag', ['free', 'filling', 'available', 'claimed', 'in_transit']],
    ['offer', ['pending', 'claimed', 'ignored', 'expired']],
    ['proposal', ['open', 'accepted', 'declined', 'withdrawn', 'superseded']],
    ['departure', ['open', 'closed', 'departed', 'cancelled']],
    ['corridor', ['proposed', 'active', 'blocked']],
    ['fleetOffer', ['open', 'accepted', 'declined', 'withdrawn', 'lapsed']],
    ['returnOffer', ['offered', 'accepted', 'declined', 'expired']],
    ['lot', ['open', 'posted']],
    ['document', ['awaiting_verification', 'verified', 'rejected', 'superseded', 'declared', 'struck']],
    ['countryChange', ['pending', 'approved', 'declined', 'expired']],
  ];

  it.each(KINDS)('says a %s’s status as the code in English, and in words in every language', (kind, codes) => {
    for (const code of codes) {
      const s = codeSaid(kind, code) as Said;
      expect(typeof s).toBe('object');
      expect(sayEnglish(s)).toBe(code);
      for (const lang of LANGS) expect(sayIn(lang, s)).toBeTruthy();
    }
  });

  it('says a fleet’s status inside a sentence as it always did: lower case, its first underscore a space', () => {
    for (const code of ['DRAFT', 'KYC_PENDING', 'APPROVED', 'SUSPENDED'] as const) {
      expect(sayEnglish(codeSaid('fleetManagerWords', code) as Said)).toBe(code.toLowerCase().replace('_', ' '));
    }
  });

  it('keeps a code with no phrase as it is', () => {
    expect(codeSaid('bag', 'no_such_status')).toBe('no_such_status');
  });
});

// 2026-11-29 — what a held load was found to be: the refusal's words and the view's (FINDING_WORDS) are one wording.
describe('a tamper finding', () => {
  it('is said in a refusal exactly as the view writes it', () => {
    for (const [code, words] of Object.entries(FINDING_WORDS)) {
      expect(sayEnglish(said(`refuse.dispatch.finding.${code}` as never))).toBe(words);
    }
  });
});
