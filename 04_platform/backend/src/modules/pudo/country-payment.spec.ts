import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { COUNTRY_PAYMENT_FACTS } from './country-payment.facts';
import { costOf, CountryPaymentService, ENOUGH_PARCELS } from './country-payment.service';
import { FEE_CEILING_PCT, type PayStep } from './country-payment.types';

/**
 * 2026-12-26 — HOW MONEY IS PAID IN EACH COUNTRY (country-payment.types.ts; the owner: "we will lose oversight and margin on PSP's"): what a
 * way costs on a usual parcel, a choice above the limit only with why, a country under sanctions only after the lawyer, and what staff
 * correct kept over what was researched. The doors and who may open them: test/staff-roles.e2e-spec.ts and the console's own tests.
 */
const NOW = Date.parse('2026-12-28T10:00:00Z');
const DAY = 86_400_000;

function aWorld(sold: Array<{ day: string; rows: Array<Record<string, unknown>> }> = []) {
  const levels: Record<string, string> = { NL: 'established', UG: 'matched', KE: 'partnered' };
  let lawyerFirst: (c: string) => boolean = () => false;
  const presence = {
    resolve: (c: string) => ({ level: levels[c] ?? 'observed' }),
    list: () => Object.entries(levels).map(([jurisdiction, level]) => ({ jurisdiction, level })),
    askLawyerFirst: (f: (c: string) => boolean) => void (lawyerFirst = f),
  };
  const permits = { givenIn: (c: string) => (c === 'UG' ? [{ entityId: 'nile' }, { entityId: 'lake' }] : []), straightOf: (id: string) => (id === 'nile' ? { payTo: 'Till 1' } : {}) };
  const facts = { between: (from: string, to: string) => sold.filter((d) => d.day >= from && d.day <= to) };
  const cards = new CountryPaymentService(presence as never, permits as never, facts as never);
  const way = (country: string, id: string) => cards.cardOf(country, NOW).ways.find((w) => w.id === id)!;
  return { cards, levels, way, waits: (c: string) => lawyerFirst(c) };
}
const OWN = { name: 'A bank of Lusaka', step: 2 as PayStep, pct: 1, link: 'https://bank.example.zm/fees' };

describe('what a way costs', () => {
  it('a share and a fixed part, nothing up to an amount, never under the least nor over the most; unknown stays unknown', () => {
    expect(costOf({ fixed: 0.32 }, 6)).toBe(0.32);
    expect(costOf({ pct: 3 }, 20000)).toBe(600);
    expect([costOf({ pct: 0.55, freeUpTo: 500, most: 200 }, 500), costOf({ pct: 0.55, freeUpTo: 500, most: 200 }, 700), costOf({ pct: 0.55, freeUpTo: 500, most: 200 }, 100_000)]).toEqual([0, 3.85, 200]);
    expect(costOf({ pct: 1.5, least: 1 }, 40)).toBe(1);
    expect(costOf({ pct: 0 }, 40)).toBe(0);
    expect(costOf({}, 40)).toBeUndefined();
    expect(costOf({ least: 1 }, 40)).toBeUndefined();
  });

  it('what was researched is whole: a figure has its page, a missing one says so, and the file is as its research makes it', () => {
    const seen = new Set<string>();
    for (const f of COUNTRY_PAYMENT_FACTS) {
      // Nobody looked into it: it is on the list only because its lawyer answers first.
      if (!f.readOn) expect(f).toEqual({ country: f.country, example: 0, lawyerFirst: true, ways: [] });
      else expect(f.example).toBeGreaterThan(0);
      for (const w of f.ways) {
        expect(seen.has(f.country + w.id)).toBe(false);
        seen.add(f.country + w.id);
        const known = w.pct !== undefined || w.fixed !== undefined;
        expect([f.country, w.id, known]).toEqual([f.country, w.id, w.from !== 'not_found']);
        if (known) expect(w.link).toMatch(/^https?:\/\//);
      }
    }
    const build = join(__dirname, '../../../../../05_engineering/payments/build.cjs');
    if (existsSync(build)) expect(execFileSync(process.execPath, [build, '--check'], { encoding: 'utf8' })).toMatch(/up to date/i);
  });
});

describe('a country’s card', () => {
  it('says who is paid there, on an example until enough were sold, then on what a parcel really cost', () => {
    const w = aWorld();
    expect(w.cards.cardOf('NL', NOW)).toMatchObject({ paid: 'us', currency: 'EUR', parcel: 6, parcelsCounted: 0, ceilingPct: FEE_CEILING_PCT, licence: 'not_asked', old: false });
    expect(w.cards.cardOf('UG', NOW)).toMatchObject({ paid: 'carrier', carriersWithOwn: 1 });
    expect(w.cards.cardOf('KE', NOW).paid).toBe('partner');
    expect(w.cards.cardOf('IN', NOW).paid).toBe('nobody');
    // €0.32 on €6 is more than 3%.
    expect(w.way('NL', 'mollie')).toMatchObject({ cost: 0.32, costPct: 5.33, over: true, built: true });
    expect(w.way('NL', 'bank-qr')).toMatchObject({ cost: 0.17, costPct: 2.83, over: false });

    const row = (count: number, paid: number, over: Record<string, unknown> = {}) => ({ country: 'NL', currency: 'EUR', outcome: 'collected', count, paid, ...over });
    const few = aWorld([{ day: '2026-12-20', rows: [row(ENOUGH_PARCELS - 1, 9000)] }]);
    expect(few.cards.cardOf('NL', NOW)).toMatchObject({ parcel: 6, parcelsCounted: 0 });
    // Twelve at €12 on average, in cents; another country's, another money's, a cancelled one and one of before are not counted.
    const real = aWorld([
      { day: '2026-12-20', rows: [row(4, 4800), row(8, 9600), row(5, 100, { country: 'BE' }), row(5, 100, { currency: 'USD' }), row(5, 100, { outcome: 'voided' })] },
      { day: '2026-08-01', rows: [row(50, 100)] },
    ]);
    expect(real.cards.cardOf('NL', NOW)).toMatchObject({ parcel: 12, parcelsCounted: 12 });
    expect(real.way('NL', 'mollie')).toMatchObject({ costPct: 2.67, over: false });
  });

  it('on the list: what was researched, what is switched on, what staff wrote about; figures of half a year ago are called old', () => {
    const w = aWorld();
    w.levels.ZM = 'matched';
    const list = w.cards.all(NOW).countries;
    expect(list.map((c) => c.country)).toEqual([...new Set([...COUNTRY_PAYMENT_FACTS.map((f) => f.country), 'ZM'])].sort());
    expect(list.find((c) => c.country === 'ZM')).toMatchObject({ ways: [], parcel: 0 });
    expect(list.find((c) => c.country === 'ZM')?.readOn).toBeUndefined();
    // Under the Union's sanctions too, and not researched: held in the same way as Russia, from the first day.
    for (const c of ['BY', 'IR', 'KP']) {
      expect(list.find((x) => x.country === c)).toMatchObject({ lawyerFirst: true, licence: 'not_asked', ways: [], old: false });
      expect(w.waits(c)).toBe(true);
    }
    expect(w.waits('ZM')).toBe(false);
    expect(w.cards.cardOf('NL', Date.parse('2026-12-26') + 181 * DAY).old).toBe(true);
    expect(() => w.cards.cardOf('ZZ', NOW)).toThrow(/no such country/);
  });
});

describe('chosen', () => {
  it('within the limit at once; above it, or with a fee nobody publishes, only with why — and it is kept who and when', () => {
    const w = aWorld();
    expect(w.cards.choose('NL', 'bank-qr', true, undefined, 'Ada', NOW).ways.find((x) => x.id === 'bank-qr')?.chosen).toEqual({ by: 'Ada', at: new Date(NOW).toISOString() });
    expect(() => w.cards.choose('NL', 'mollie', true, 'cheap', 'Ada', NOW)).toThrow(/Mollie costs 5\.33% of a usual parcel, above the limit of 3%/);
    expect(w.way('NL', 'mollie').chosen).toBeUndefined();
    w.cards.choose('NL', 'mollie', true, 'It works today; weighed again at 270 a month', 'Ada', NOW);
    expect(w.way('NL', 'mollie').chosen?.reason).toMatch(/weighed again/);
    expect(() => w.cards.choose('ET', 'chapa', true, undefined, 'Ada', NOW)).not.toThrow();
    expect(() => w.cards.choose('ET', 'santimpay', true, undefined, 'Ada', NOW)).toThrow(/Nobody publishes what SantimPay costs/);
    // A carrier's own code with no fee known is the carrier's own account: that is theirs to weigh.
    expect(() => w.cards.choose('ET', 'ethqr', true, undefined, 'Ada', NOW)).not.toThrow();
    expect(() => w.cards.choose('NL', 'nothing', true, undefined, 'Ada', NOW)).toThrow(/no such way/);
    w.cards.choose('NL', 'mollie', false, undefined, 'Ben', NOW);
    expect(w.way('NL', 'mollie').chosen).toBeUndefined();
    expect(w.cards.cardOf('NL', NOW).changes.map((c) => [c.what, c.by, c.name])).toEqual([['unchosen', 'Ben', 'Mollie'], ['chosen', 'Ada', 'Mollie'], ['chosen', 'Ada', 'Rabobank payment request (QR)']]);
    // Said twice, it is done once.
    w.cards.choose('NL', 'mollie', false, undefined, 'Ben', NOW);
    expect(w.cards.cardOf('NL', NOW).changes).toHaveLength(3);
  });

  it('Russia: the lawyer answers first — no way is chosen, and its presence asks here too, until “may go ahead” is written down with what was said', () => {
    const w = aWorld();
    expect(w.waits('RU')).toBe(true);
    expect(w.waits('ru')).toBe(true);
    expect(w.waits('NL')).toBe(false);
    expect(() => w.cards.choose('RU', 'sbp', true, 'It is what everybody uses there', 'Ada', NOW)).toThrow(/A lawyer answers first/);
    expect(() => w.cards.setCard('RU', { licence: 'clear' }, 'Ada', NOW)).toThrow(/Write down what the lawyer said/);
    w.cards.setCard('RU', { licence: 'asked' }, 'Ada', NOW);
    expect(w.waits('RU')).toBe(true);
    w.cards.setCard('RU', { licence: 'needed', licenceNote: 'Not allowed for a company in the Union' }, 'Ada', NOW);
    expect(w.waits('RU')).toBe(true);
    w.cards.setCard('RU', { licence: 'clear', licenceNote: 'Allowed for the case we described' }, 'Ada', NOW);
    expect(w.waits('RU')).toBe(false);
  });
});

describe('what staff write', () => {
  it('a limit of its own moves what is over it; an answer refused keeps nothing of what came with it', () => {
    const w = aWorld();
    expect(() => w.cards.setCard('NL', { ceilingPct: 6, licence: 'needed', licenceNote: 'yes' }, 'Ada', NOW)).toThrow(/Write down what the lawyer said/);
    expect(w.cards.cardOf('NL', NOW)).toMatchObject({ ceilingPct: 3, licence: 'not_asked', changes: [] });
    w.cards.setCard('NL', { ceilingPct: 6, licence: 'not_asked', licenceNote: '' }, 'Ada', NOW);
    expect(w.way('NL', 'mollie').over).toBe(false);
    expect(w.cards.cardOf('NL', NOW).changes.map((c) => [c.what, c.note])).toEqual([['ceiling', '6%']]);
  });

  it('a figure corrected is used from then, with who and the page it was read on; taken off, the researched one is back', () => {
    const w = aWorld();
    expect(() => w.cards.setWay('NL', 'mollie', { name: 'Mollie', step: 3, fixed: 0.1 }, 'Kim', NOW)).toThrow(/Give the link/);
    expect(() => w.cards.setWay('NL', 'mollie', { name: 'Mollie', step: 3, pct: 1, least: 5, most: 2, link: 'https://www.mollie.com/pricing' }, 'Kim', NOW)).toThrow(/lowest fee is higher/);
    w.cards.setWay('NL', 'mollie', { name: 'Mollie', step: 3, fixed: 0.1, link: 'https://www.mollie.com/pricing' }, 'Kim', NOW);
    expect(w.way('NL', 'mollie')).toMatchObject({ cost: 0.1, over: false, editedBy: 'Kim', added: false, from: 'official', built: true });
    expect(w.cards.cardOf('NL', NOW).readOn).toBe('2026-12-28');
    w.cards.removeWay('NL', 'mollie', 'Kim', NOW);
    expect(w.way('NL', 'mollie')).toMatchObject({ cost: 0.32, added: false });
    expect(w.way('NL', 'mollie').editedBy).toBeUndefined();
  });

  it('a way of their own in a country nobody researched; taken off, its choice goes with it', () => {
    const w = aWorld();
    w.cards.setWay('ZM', 'own-bank', OWN, 'Kim', NOW);
    expect(w.cards.all(NOW).countries.map((c) => c.country)).toContain('ZM');
    // Nothing was sold there and nobody gave an example: what it costs on a parcel is not known, so it is chosen with why.
    expect(w.way('ZM', 'own-bank')).toMatchObject({ added: true, over: true, built: false });
    expect(w.way('ZM', 'own-bank').cost).toBeUndefined();
    w.cards.choose('ZM', 'own-bank', true, 'The only bank with an open interface', 'Ada', NOW);
    expect(w.cards.removeWay('ZM', 'own-bank', 'Kim', NOW).ways).toEqual([]);
    w.cards.setWay('ZM', 'own-bank', OWN, 'Kim', NOW);
    expect(w.way('ZM', 'own-bank').chosen).toBeUndefined();
    expect(() => w.cards.removeWay('ZM', 'own-other', 'Kim', NOW)).toThrow(/no such way/);
    expect(() => w.cards.setWay('ZM', 'Not A Key', OWN, 'Kim', NOW)).toThrow(/no such way/);
  });
});
