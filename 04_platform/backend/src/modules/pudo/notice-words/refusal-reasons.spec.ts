import { NOTICE_TRANSLATIONS } from './catalog';
import { said, sayEnglish, sayIn, type NoticeLang, type Said } from './say';
import { cannotDo, cannotDoSaid } from '../load-work';
import { tempRangeGap, tempRangeGapSaid } from '../heavy-cargo';
import { dangerousGoodsGap, dangerousGoodsGapSaid } from '../cargo.types';
import { towingRefusal, towingRefusalSaid } from '../trailer-rules';
import { capSaid, capWords } from '../custody-cap';
import { spaceProblem } from '../hub-space';
import { palletVehicleRefusal, palletVehicleRefusalSaid, volumeRefusal, volumeRefusalSaid } from '../air-terminal.types';
import { glnProblem, glnRefusal, glnRefusalSaid } from '../../../foundation/gs1/gs1';
import { borderRefusalOf } from '../border-rules.types';

/*
 * 2026-11-29 — A REFUSAL THAT PASSES ON WORDS MADE ELSEWHERE IS SAID IN THE APP'S LANGUAGE (the owner: "go ahead"). Why a load may
 * not be taken, a custody cap, a trailer, a hub's bag places, dangerous goods, a temperature range, a GLN: each is built as a phrase
 * where it is made. The English is what it always was — the string the board and the older callers read is that phrase in English —
 * and every language says the whole of it.
 */
const LANGS: Array<Exclude<NoticeLang, 'en'>> = ['sw', 'nl', 'am', 'bg'];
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
