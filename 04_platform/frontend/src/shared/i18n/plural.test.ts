import { describe, expect, it } from 'vitest';
import { interpolate, setLocale, t } from './index';
import { en as shared } from './catalogs/en';
import { enTowerAll } from './catalogs/en.tower';
import { enApps } from './catalogs/en.apps';

/** Every English word there is: the catalog every app carries, each app's own, and the console's. */
const en = { ...shared, ...enApps, ...enTowerAll };

/**
 * A COUNTED WORD IN THE FORM ITS LANGUAGE GIVES THAT NUMBER.
 *
 * The translation layer put a value into a string and stopped there, so a counted string had to read at one and at
 * five alike — and came out as "3 parcel(s)". The layer now chooses a form by the language's own rule.
 */
describe('a counted word', () => {
  const parcels = '{count, plural, one {# parcel} other {# parcels}} on the bus';

  it('takes the form English gives one and many', () => {
    expect(interpolate(parcels, { count: 1 })).toBe('1 parcel on the bus');
    expect(interpolate(parcels, { count: 3 })).toBe('3 parcels on the bus');
    expect(interpolate(parcels, { count: 0 })).toBe('0 parcels on the bus');
    // One full stop where a value brings its own; three stay three.
    expect(interpolate('Прочетено до {to}. После?', { to: '26.12.2026 г.' })).toBe('Прочетено до 26.12.2026 г. После?');
    expect(interpolate('Pay {name}.', { name: 'Addis P.L.C.' })).toBe('Pay Addis P.L.C.');
    expect(interpolate('Pay {name}.', { name: 'Addis' })).toBe('Pay Addis.');
    expect(interpolate('{name}...', { name: 'A.' })).toBe('A....');
    // An amount in Arabic ends with a full stop and a mark nobody sees.
    const sum = '\u200f1,500.00 ر.س.\u200f';
    expect(interpolate('يدفع لك المشتري {sum}. شكرًا', { sum }, 'ar')).toBe(`يدفع لك المشتري ${sum} شكرًا`);
  });

  it('answers an exact number before the rule, and keeps the other placeholders around and inside it', () => {
    const s = 'Room for {free, plural, =0 {no more bags} one {# more bag} other {# more bags}} — {capacity} at once, {who}.';
    expect(interpolate(s, { free: 0, capacity: 4, who: 'Ada' })).toBe('Room for no more bags — 4 at once, Ada.');
    expect(interpolate(s, { free: 1, capacity: 4, who: 'Ada' })).toBe('Room for 1 more bag — 4 at once, Ada.');
    expect(interpolate('{n, plural, one {# load, worth {amount}} other {# loads, worth {amount}}}', { n: 2, amount: 'KES 5.00' })).toBe('2 loads, worth KES 5.00');
  });

  it('asks the language the words are in: Arabic has a form for two, and for a few', () => {
    const ar = '{n, plural, zero {لا طرود} one {طرد واحد} two {طردان} few {# طرود} many {# طردًا} other {# طرد}}';
    expect(interpolate(ar, { n: 0 }, 'ar')).toBe('لا طرود');
    expect(interpolate(ar, { n: 2 }, 'ar')).toBe('طردان');
    expect(interpolate(ar, { n: 5 }, 'ar')).toBe('5 طرود');
    expect(interpolate(ar, { n: 11 }, 'ar')).toBe('11 طردًا');
  });

  it('chooses by the rule of the language the WORDS are in: English words shown in French keep English plurals', () => {
    // French counts nought as one ("0 colis"); an English string not yet translated must still say "0 parcels".
    setLocale('fr');
    expect(t('agent.toast.onBusTitle', { count: 0 })).toBe('0 parcels on the bus');
    expect(t('agent.toast.onBusTitle', { count: 1 })).toBe('1 parcel on the bus');
    setLocale('en');
  });

  it('in Arabic a date in the console’s notation and an email address keep their own order, and nothing else is marked', () => {
    // 2026-12-30 — behind an Arabic word 2027-01-29 was drawn as 29-01-2027, and w…@example.org in two loose parts.
    expect(interpolate('حتى {day}', { day: '2027-01-29' }, 'ar')).toBe('حتى \u20662027-01-29\u2069');
    expect(interpolate('{at}', { at: '2027-01-29 10:05' }, 'ar')).toBe('\u20662027-01-29 10:05\u2069');
    expect(interpolate('إلى {email}', { email: 'w…@example.org' }, 'ar')).toBe('إلى \u2066w…@example.org\u2069');
    expect(interpolate('{name} {n}', { name: 'Wanjiru @ Kamau', n: 5 }, 'ar')).toBe('Wanjiru @ Kamau 5');
    expect(interpolate('until {day}', { day: '2027-01-29' }, 'en')).toBe('until 2027-01-29');
  });

  it('falls back to `other` for a form a translator did not write, and leaves a plural with no number as it was', () => {
    expect(interpolate('{n, plural, other {# items}}', { n: 1 })).toBe('1 items');
    expect(interpolate(parcels, {})).toBe(parcels);
    expect(interpolate('Hi, {name} {x y}', { name: 'Ada' })).toBe('Hi, Ada {x y}');
  });

  it('is never needed as "(s)" again: no English string says a counted word that way', () => {
    // A guard that read nothing passes for ever: it must have read the whole catalog.
    const all = Object.entries(en as Record<string, string>);
    expect(all.length).toBeGreaterThan(1000);
    expect(all.filter(([, text]) => /\w\(s\)/.test(text)).map(([key]) => key)).toEqual([]);
  });

  it('reads right at exactly one: a number before a counted noun is a plural, outside the “many” half of a pair', () => {
    // A plural's own `other` form is that half as well: "{n, plural, one {{hours} hour} other {{hours} hours}}" reads right at one (2026-12-27).
    const outsideMany = (text: string): string => text.replace(/\bother \{(?:[^{}]|\{[^{}]*\})*\}/g, '');
    // "1 bags on the road" was on the console's front screen. A string named …Many is only ever shown for many.
    const COUNTED = /\{\w+\} (days|hours|minutes|loads|orders|parcels|shops|vehicles|drivers|papers|slots|bags|jobs|fleets|kilograms|kilometres|ratings|lanes|hubs|stores|shipments|consignments|buyers|deliveries)\b/;
    const all = Object.entries(en as Record<string, string>);
    expect(all.filter(([key, text]) => !/Many$|many$|N$/.test(key) && COUNTED.test(outsideMany(text))).map(([key]) => key)).toEqual([]);
    expect(t('driver.board.countAll', { n: 1 })).toBe('1 load');
    expect(t('driver.board.countAll', { n: 4 })).toBe('4 loads');
    expect(t('fleet.orders.planNew', { n: 1 })).toBe('1 order has come in since — plan again.');
    expect(t('fleet.orders.planNew', { n: 2 })).toBe('2 orders have come in since — plan again.');
    expect(t('driver.road.agreeCount', { count: 1 })).toBe('1 driver agrees');
    // The verb after the noun goes with it.
    expect(t('home.town.lede', { n: 1, town: 'Nairobi', open: 1 })).toMatch(/^1 shop takes parcels in Nairobi today/);
    expect(t('home.town.lede', { n: 3, town: 'Nairobi', open: 2 })).toMatch(/^3 shops take parcels in Nairobi today/);
    expect(t('tower.network.bagsOnRoad', { n: 1 })).toBe('1 bag on the road');
  });
});
