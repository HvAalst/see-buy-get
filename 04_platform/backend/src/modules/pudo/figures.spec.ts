import { CountryChecklistService } from './country-checklist.service';
import { capitalCitiesOf, townCorrectOf, townMergesOf, townNamesBad, TOWN_MERGES_MOST, useCountryRuleBook } from './country-checklist';
import { cityAt, cityNamed, cityOfPlace, factDayOf, factEndOf, rollUp, windowDays, type FactContext, type FactDay, type FactRow } from './fact-days';
import { FactDaysService } from './fact-days.service';
import { answerFigure, townNamed, BUILT_IN_FIGURES, definitionOf, MIN_CELL, periodOf, weekStartOf, type FigureDefinition } from './figures';
import { FiguresService } from './figures.service';
import { lastLegVehicleOf, stampLastLeg } from './last-leg';
import type { Parcel } from './pudo.types';

/*
 * 2026-12-20 — THE CONSOLE'S FIGURES, STEP 1: the store of facts (a daily roll-up with no people in it), the list of named figures (data,
 * checked against the facts, added by two), answering (shares, capitals derived when read, no small groups, Sunday to Saturday, the
 * reader's countries only), each country's capitals (set by two), and the vehicle kind frozen on a parcel when its last leg ends.
 */

const NAIROBI = { lat: -1.2864, lng: 36.8172 };
const WESTLANDS = { lat: -1.2673, lng: 36.8065 };
const NAKURU_FAR = { lat: -0.3031, lng: 36.08 };
const AMSTERDAM = { lat: 52.3728, lng: 4.8936 };

const places: Record<string, { country: string; city: string; kind: 'shop' | 'hub' }> = {
  'did:shop:nbo': { country: 'KE', city: 'Nairobi', kind: 'shop' },
  'did:shop:nak': { country: 'KE', city: 'Nakuru', kind: 'shop' },
  'did:shop:mom': { country: 'KE', city: 'Mombasa', kind: 'shop' },
  'did:shop:ams': { country: 'NL', city: 'Amsterdam', kind: 'shop' },
};
const ctx: FactContext = { placeOf: (did) => (did ? places[did] : undefined), originCountryOf: (p) => (p.originAgentDid ? places[p.originAgentDid]?.country : undefined), currencyOf: (c) => (c === 'NL' ? 'EUR' : 'KES') };

let seq = 0;
function parcel(over: Partial<Parcel> = {}): Parcel {
  seq += 1;
  return {
    parcelId: `P${seq}`,
    direction: 'outbound',
    size: 'S',
    weightKg: 1.5,
    originZone: 'z',
    destZone: 'z',
    senderMobile: '',
    receiverMobile: '',
    paymentMode: 'Prepaid',
    status: 'Delivered',
    acceptedAt: '2026-12-01T08:00:00.000Z',
    deliveredAt: '2026-12-02T10:00:00.000Z',
    destAgentDid: 'did:shop:nbo',
    originAgentDid: 'did:shop:nbo',
    currency: 'KES',
    shipmentCost: 300,
    platformFee: 30,
    lastLegVehicle: 'bike',
    scans: [],
    ...over,
  } as Parcel;
}
const many = (n: number, over: Partial<Parcel> = {}) => Array.from({ length: n }, () => parcel(over));
const day = (rows: FactRow[], d = '2026-12-02'): FactDay => ({ day: d, builtAt: '', rows });

describe('the store of facts: a daily roll-up with no people in it', () => {
  it('counts each ended parcel once on the day it ended; money in hundredths; nothing of the person', () => {
    const rows = rollUp([parcel(), parcel({ shipmentCost: 250.5 })], ['2026-12-02'], ctx).get('2026-12-02')!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ country: 'KE', city: 'Nairobi', place: 'did:shop:nbo', vehicle: 'bike', handover: 'shop', border: 'domestic', outcome: 'delivered', currency: 'KES', count: 2, grams: 3000, paid: 55050, fee: 6000 });
    expect(JSON.stringify(rows)).not.toMatch(/Mobile|receiver|sender|P\d/);
  });

  it('is idempotent: the same parcels give the same rows, whatever their order', () => {
    const ps = [parcel(), parcel({ destAgentDid: 'did:shop:nak', lastLegVehicle: 'van' }), parcel({ destAgentDid: 'did:shop:ams', currency: 'EUR' })];
    const a = rollUp(ps, ['2026-12-02'], ctx);
    const b = rollUp([...ps].reverse(), ['2026-12-02'], ctx);
    expect(JSON.stringify([...b])).toEqual(JSON.stringify([...a]));
  });

  it('never adds two currencies: a holding paid in another money than the price is a row of its own, counting no parcel', () => {
    const rows = rollUp([parcel({ holdingByUs: { amount: 12, currency: 'UGX' } }), parcel({ holdingByUs: { amount: 5, currency: 'KES' } })], ['2026-12-02'], ctx).get('2026-12-02')!;
    const kes = rows.find((r) => r.currency === 'KES')!;
    const ugx = rows.find((r) => r.currency === 'UGX')!;
    expect(kes).toMatchObject({ count: 2, holdingByUs: 500 });
    expect(ugx).toMatchObject({ count: 0, paid: 0, fee: 0, holdingByUs: 1200 });
  });

  it('how it ended: at the door only once at the door; returned; closed after nobody came; a test parcel never', () => {
    expect(factEndOf(parcel({ doorLoad: { freightId: 'f', code: 'c' } }))).toBeUndefined();
    expect(factEndOf(parcel({ doorLoad: { freightId: 'f', code: 'c', atDoorAt: '2026-12-03T09:00:00.000Z' } }))).toMatchObject({ handover: 'door', outcome: 'delivered', at: Date.parse('2026-12-03T09:00:00.000Z') });
    expect(factEndOf(parcel({ status: 'Returned', scans: [{ at: '2026-12-04T09:00:00.000Z' } as never] }))?.outcome).toBe('returned');
    expect(factEndOf(parcel({ status: 'Voided', disposal: { at: '2026-12-05T09:00:00.000Z', by: 'x' } }))?.outcome).toBe('unclaimed');
    expect(factEndOf(parcel({ status: 'On_Bus' }))).toBeUndefined();
    expect(factEndOf(parcel({ test: true }))).toBeUndefined();
  });

  it('a voided parcel is counted with nothing paid; a parcel to another country is cross-border', () => {
    const rows = rollUp([parcel({ status: 'Voided', scans: [{ at: '2026-12-02T09:00:00.000Z' } as never] }), parcel({ originAgentDid: 'did:shop:ams' })], ['2026-12-02'], ctx).get('2026-12-02')!;
    expect(rows.find((r) => r.outcome === 'voided')).toMatchObject({ paid: 0, fee: 0, count: 1 });
    expect(rows.find((r) => r.outcome === 'delivered')?.border).toBe('cross');
  });

  it('a parcel’s times: ready by the time promised, taken in to ready, and how long it stood; none for one never carried, or going back (2026-12-27)', () => {
    const leg = (holderKind: string, holderId: string, from: string) => ({ holderKind, holderId, from: `2026-12-02T${from}:00.000Z` });
    const carried = (over: Partial<Parcel> = {}) =>
      parcel({
        acceptedAt: '2026-12-02T06:00:00.000Z',
        plan: { pickupReadyAt: '2026-12-02T09:00:00.000Z' } as never,
        custody: [leg('shop', 'did:shop:nak', '06:00'), leg('driver', 'did:driver:1', '07:00'), leg('shop', 'did:shop:nbo', '08:30'), leg('receiver', 'r', '10:00')] as never,
        ...over,
      });
    const late = carried({ plan: { pickupReadyAt: '2026-12-02T08:00:00.000Z' } as never });
    const rows = rollUp([carried(), late, carried({ plan: undefined }), parcel()], ['2026-12-02'], ctx).get('2026-12-02')!;
    // Four parcels: three carried, two promised, one of them on time.
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ count: 4, timed: 2, onTime: 1, trips: 3, tripMin: 450, shelved: 3, shelfMin: 270 });
    // Brought by its sender to the shop it is collected from: no trip. Going back to its sender: promised to nobody.
    const here = parcel({ custody: [leg('sender', 's', '06:00'), leg('shop', 'did:shop:nbo', '06:10'), leg('receiver', 'r', '10:00')] as never });
    const back = carried({ returnOf: { parcelId: 'P0' } as never });
    for (const p of [here, back]) {
      const [row] = rollUp([p], ['2026-12-02'], ctx).get('2026-12-02')!;
      expect(row.timed ?? row.trips ?? row.shelved).toBeUndefined();
    }
    expect(JSON.stringify(rows)).not.toMatch(/driver:1/);
  });

  it('the window stops a day short of the archive: an older day is never worked out again, and the sweep writes only days that changed', () => {
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    const w = windowDays(now);
    expect(w).toHaveLength(59);
    expect(w[w.length - 1]).toBe('2026-12-20');
    expect(w[0]).toBe('2026-10-23');
    const live = [parcel({ deliveredAt: '2026-12-19T10:00:00.000Z' }), parcel({ deliveredAt: '2026-10-01T10:00:00.000Z' })];
    const svc = new FactDaysService({ list: () => live, endedOn: (days: string[]) => live.filter((p) => days.includes(factDayOf(p) ?? '')) } as never, { find: (did: string) => ({ did, location: NAIROBI, country: 'KE' }), countryOf: () => 'KE' } as never);
    expect(svc.sweep(now)).toEqual(['2026-12-19']);
    expect(svc.between('2026-10-01', '2026-10-01')).toEqual([]);
    expect(svc.sweep(now)).toEqual([]);
    live.push(parcel({ deliveredAt: '2026-12-19T11:00:00.000Z' }));
    expect(svc.sweep(now)).toEqual(['2026-12-19']);
    expect(svc.between('2026-12-19', '2026-12-19')[0].rows[0].count).toBe(2);
  });

  it('the whole window once a day; every other hour only yesterday and today, from the parcels that ended on them', () => {
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    const live = [parcel({ deliveredAt: '2026-12-20T09:00:00.000Z' })];
    const list = jest.fn(() => live);
    const endedOn = jest.fn((days: string[]) => live.filter((p) => days.includes(factDayOf(p) ?? '')));
    const svc = new FactDaysService({ list, endedOn } as never, { find: (did: string) => ({ did, location: NAIROBI, country: 'KE' }), countryOf: () => 'KE' } as never);
    expect(svc.sweep(now)).toEqual(['2026-12-20']);
    expect(list).toHaveBeenCalledTimes(1);
    // An older day changes: the hourly run reads only the last two days, and leaves it…
    live.push(parcel({ deliveredAt: '2026-12-01T10:00:00.000Z' }), parcel({ deliveredAt: '2026-12-20T10:00:00.000Z' }));
    expect(svc.sweep(now + 3_600_000)).toEqual(['2026-12-20']);
    expect(list).toHaveBeenCalledTimes(1);
    expect(endedOn).toHaveBeenLastCalledWith(['2026-12-19', '2026-12-20']);
    // …until the day's first run, which works out the whole window again.
    expect(svc.sweep(now + 86_400_000)).toEqual(['2026-12-01']);
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('a shop’s own city: the one it says, as the gazetteer names it; else the one its pin is in', () => {
    expect(cityNamed('  nairobi ', 'KE')).toBe('Nairobi');
    expect(cityNamed('Kisumu   Town', 'KE')).toBe('Kisumu Town');
    expect(cityNamed('   ', 'KE')).toBe('');
    expect(cityOfPlace({ city: 'Thika', location: NAIROBI }, 'KE')).toBe('Thika');
    expect(cityOfPlace({ location: WESTLANDS }, 'KE')).toBe('Nairobi');
    const live = [parcel({ deliveredAt: '2026-12-19T10:00:00.000Z' })];
    const svc = new FactDaysService({ list: () => live, endedOn: () => live } as never, { find: (did: string) => ({ did, location: NAIROBI, city: 'Thika', country: 'KE' }), countryOf: () => 'KE' } as never);
    svc.sweep(Date.parse('2026-12-20T12:00:00.000Z'));
    expect(svc.between('2026-12-19', '2026-12-19')[0].rows[0].city).toBe('Thika');
  });

  it('a city: a neighbourhood counts as its city; a point far from anything named is none', () => {
    expect(cityAt(WESTLANDS, 'KE')).toBe('Nairobi');
    expect(cityAt(AMSTERDAM, 'NL')).toBe('Amsterdam');
    expect(cityAt({ lat: 3.5, lng: 39.5 }, 'KE')).toBe('');
    expect(cityAt(NAKURU_FAR, 'KE')).not.toBe('Nairobi');
  });
});

describe('the list of named figures: data, checked against the facts', () => {
  it('a definition the facts carry is taken; an unknown dimension or measure is refused as a wanted fact', () => {
    expect(definitionOf({ name: 'Bikes in capitals', measure: 'count', filters: { outcome: ['delivered'] }, share: { vehicle: ['bike'] }, split: ['capital'] })).toHaveProperty('def');
    expect(definitionOf({ name: 'Rain', measure: 'count', filters: { weather: ['rain'] } })).toEqual({ refused: { field: 'filters.weather', wanted: 'weather' } });
    expect(definitionOf({ name: 'Smiles', measure: 'smiles' })).toEqual({ refused: { field: 'measure', wanted: 'smiles' } });
    expect(definitionOf({ name: 'Drones', measure: 'count', filters: { vehicle: ['drone'] } })).toEqual({ refused: { field: 'filters.vehicle', wanted: 'vehicle=drone' } });
    expect(definitionOf({ name: 'x', measure: 'count' })).toEqual({ refused: { field: 'name' } });
    expect(definitionOf({ name: 'Too split', measure: 'count', split: ['week', 'month'] })).toEqual({ refused: { field: 'split' } });
  });

  it('every built-in is a definition the validator takes', () => {
    for (const f of BUILT_IN_FIGURES) expect(definitionOf(f)).toHaveProperty('def');
  });

  it('added by two: the proposer cannot approve; built-ins are fixed; a wish is kept for a fact the store does not keep', () => {
    const facts = { between: () => [], windowStart: () => '2026-10-23', lastSweep: () => undefined } as unknown as FactDaysService;
    const svc = new FiguresService(facts);
    const amina = { name: 'Amina', key: 'k1' };
    const omar = { name: 'Omar', key: 'k2' };
    const v = svc.propose({ name: 'Vans abroad', measure: 'count', filters: { vehicle: ['van'], border: ['cross'] }, split: ['country'] }, amina);
    expect(v.state).toBe('proposed');
    expect(() => svc.approve(v.figure.id, amina)).toThrow();
    expect(svc.approve(v.figure.id, omar).state).toBe('approved');
    expect(() => svc.withdraw('deliveries-by-country', 'no longer asked', amina)).toThrow();
    expect(svc.withdraw(v.figure.id, 'no longer asked', amina).withdrawAsked?.by).toBe('Amina');
    expect(() => svc.approve(v.figure.id, amina)).toThrow();
    expect(svc.approve(v.figure.id, omar).state).toBe('withdrawn');
    expect(() => svc.propose({ name: 'Rainy days', measure: 'count', filters: { weather: ['rain'] } }, amina)).toThrow();
    expect(svc.list(amina).wishes[0]).toMatchObject({ by: 'Amina', name: 'Rainy days', wanted: 'weather' });
    expect(svc.list(amina).items.filter((i) => i.builtIn)).toHaveLength(BUILT_IN_FIGURES.length);
  });
});

describe('answering a figure', () => {
  const def = (over: Partial<FigureDefinition>): FigureDefinition => ({ id: 't', name: 'Test', measure: 'count', filters: {}, split: [], period: 'week', ...over });
  const period = { kind: 'days' as const, from: '2026-12-01', to: '2026-12-31' };
  const capitals: Record<string, string[]> = { KE: ['Nairobi'] };
  const answerCtx = { scope: null, capitalsOf: (c: string) => capitals[c] ?? [] };

  it('a share: the part over the whole, per capital or not — capital derived from the list when read', () => {
    const rows = rollUp([...many(12), ...many(10, { lastLegVehicle: 'van' }), ...many(10, { destAgentDid: 'did:shop:nak', lastLegVehicle: 'car' })], ['2026-12-02'], ctx).get('2026-12-02')!;
    const a = answerFigure(def({ share: { vehicle: ['bike'] }, split: ['capital'] }), [day(rows)], period, answerCtx);
    expect(a.cells).toEqual([
      { key: ['no'], deliveries: 10, share: 0 },
      { key: ['yes'], deliveries: 22, share: 0.5455 },
    ]);
    // The list changed: the past reads the new list.
    const b = answerFigure(def({ share: { vehicle: ['bike'] }, split: ['capital'] }), [day(rows)], period, { scope: null, capitalsOf: () => ['Nakuru'] });
    expect(b.cells.find((c) => c.key[0] === 'yes')).toMatchObject({ deliveries: 10, share: 0 });
  });

  it('no small groups: a cell of fewer than 10 deliveries says only that, with no sum', () => {
    const rows = rollUp([...many(MIN_CELL), ...many(3, { destAgentDid: 'did:shop:nak' })], ['2026-12-02'], ctx).get('2026-12-02')!;
    const a = answerFigure(def({ measure: 'paid', split: ['city'] }), [day(rows)], period, answerCtx);
    expect(a.cells.find((c) => c.key[0] === 'Nakuru')).toEqual({ key: ['Nakuru'], currency: 'KES', small: true });
    // The total less Nairobi would give Nakuru: Nairobi is held beside it (2026-12-21).
    expect(a.cells.find((c) => c.key[0] === 'Nairobi')).toEqual({ key: ['Nairobi'], currency: 'KES', held: true });
  });

  it('no small group worked out by subtraction: the smallest cells shown are held until two are hidden holding 10 or more (2026-12-21)', () => {
    const rows = rollUp([...many(40), ...many(12, { destAgentDid: 'did:shop:mom' }), ...many(3, { destAgentDid: 'did:shop:nak' })], ['2026-12-02'], ctx).get('2026-12-02')!;
    const a = answerFigure(def({ split: ['city'] }), [day(rows)], period, answerCtx);
    expect(a.cells.find((c) => c.key[0] === 'Nakuru')).toMatchObject({ small: true });
    expect(a.cells.find((c) => c.key[0] === 'Mombasa')).toEqual({ key: ['Mombasa'], held: true });
    expect(a.cells.find((c) => c.key[0] === 'Nairobi')).toMatchObject({ deliveries: 40, value: 40 });
    expect(a.total[0]).toMatchObject({ deliveries: 55 });
    // Two small cells holding 10 or more together hide nothing more.
    const two = rollUp([...many(40), ...many(6, { destAgentDid: 'did:shop:mom' }), ...many(5, { destAgentDid: 'did:shop:nak' })], ['2026-12-02'], ctx).get('2026-12-02')!;
    const b = answerFigure(def({ split: ['city'] }), [day(two)], period, answerCtx);
    expect(b.cells.find((c) => c.key[0] === 'Nairobi')).toMatchObject({ deliveries: 40 });
    expect(b.cells.filter((c) => c.held)).toEqual([]);
  });

  it('a share whose part, or what is left of it, is a small group is held: "2 of 40" names two people (2026-12-21)', () => {
    const rows = rollUp([...many(38), ...many(2, { lastLegVehicle: 'car' }), ...many(30, { destAgentDid: 'did:shop:mom' }), ...many(20, { destAgentDid: 'did:shop:mom', lastLegVehicle: 'car' })], ['2026-12-02'], ctx).get('2026-12-02')!;
    const a = answerFigure(def({ share: { vehicle: ['car'] }, split: ['city'] }), [day(rows)], period, answerCtx);
    expect(a.cells.find((c) => c.key[0] === 'Nairobi')).toEqual({ key: ['Nairobi'], deliveries: 40, held: true });
    // Mombasa alone beside it would give Nairobi's two from the total share: held too.
    expect(a.cells.find((c) => c.key[0] === 'Mombasa')).toEqual({ key: ['Mombasa'], held: true });
    const fine = rollUp([...many(28), ...many(12, { lastLegVehicle: 'car' })], ['2026-12-02'], ctx).get('2026-12-02')!;
    expect(answerFigure(def({ share: { vehicle: ['car'] }, split: ['city'] }), [day(fine)], period, answerCtx).cells[0]).toMatchObject({ deliveries: 40, share: 0.3 });
  });

  it('on time, and average hours: read over the parcels they are a rate of; a day without times adds nothing; no share of a share (2026-12-27)', () => {
    const row = (city: string, over: Partial<FactRow>): FactRow => ({ country: 'KE', city, place: city, placeKind: 'shop', vehicle: 'van', handover: 'shop', border: 'domestic', outcome: 'delivered', currency: 'KES', count: 100, grams: 0, paid: 0, fee: 0, holdingByUs: 0, ...over });
    const days = [day([row('Nairobi', { timed: 40, onTime: 37, trips: 50, tripMin: 50 * 90, shelved: 20, shelfMin: 20 * 60 * 26 }), row('Nakuru', {})]), day([row('Nairobi', { count: 5 })], '2026-12-03')];
    const period = periodOf('month', '2026-12-10', undefined, undefined)!;
    const ask = (measure: string) => answerFigure({ id: 'x', name: 'x', measure, filters: {}, split: ['city'], period: 'month' } as FigureDefinition, days, period, { scope: null, capitalsOf: () => [] });
    // Three late of forty: said, for it is our own lateness; Nakuru promised nothing, so it has no line.
    expect(ask('onTime').cells).toEqual([{ key: ['Nairobi'], deliveries: 40, share: 0.925 }]);
    expect(ask('tripHours').cells).toEqual([{ key: ['Nairobi'], deliveries: 50, value: 1.5 }]);
    expect(ask('shelfHours').total).toEqual([{ key: [], deliveries: 20, value: 26 }]);
    expect(definitionOf({ name: 'On time by bike', measure: 'onTime', share: { vehicle: ['bike'] } })).toEqual({ refused: { field: 'share' } });
    // Fewer than ten promised: no figure, however many were delivered.
    const few = answerFigure({ id: 'x', name: 'x', measure: 'onTime', filters: {}, split: [], period: 'month' } as FigureDefinition, [day([row('Nairobi', { timed: 9, onTime: 9 })])], period, { scope: null, capitalsOf: () => [] });
    expect(few.cells).toEqual([{ key: [], small: true }]);
  });

  it('money is split by currency, never added; a converted total beside it, marked', () => {
    const rows = [...rollUp(many(10), ['2026-12-02'], ctx).get('2026-12-02')!, ...rollUp(many(10, { destAgentDid: 'did:shop:ams', currency: 'EUR', shipmentCost: 5 }), ['2026-12-02'], ctx).get('2026-12-02')!];
    const a = answerFigure(def({ measure: 'paid' }), [day(rows)], period, { ...answerCtx, convert: (n, from) => ({ value: from === 'EUR' ? n : n / 100, currency: 'USD' }) });
    expect(a.total).toEqual([
      { key: [], currency: 'EUR', deliveries: 10, value: 50 },
      { key: [], currency: 'KES', deliveries: 10, value: 3000 },
    ]);
    expect(a.converted?.find((c) => c.key[0] === '*')).toEqual({ key: ['*'], currency: 'USD', value: 80, leftOut: 0 });
    expect(a.noRate).toBeUndefined();
  });

  it('a money with no rate today is named under the converted total, never left out unsaid', () => {
    const rows = [...rollUp(many(10), ['2026-12-02'], ctx).get('2026-12-02')!, ...rollUp(many(10, { destAgentDid: 'did:shop:ams', currency: 'EUR', shipmentCost: 5 }), ['2026-12-02'], ctx).get('2026-12-02')!];
    const a = answerFigure(def({ measure: 'paid' }), [day(rows)], period, { ...answerCtx, convert: (n, from) => (from === 'EUR' ? { value: n, currency: 'USD' } : undefined) });
    expect(a.noRate).toEqual(['KES']);
    expect(a.converted?.find((c) => c.key[0] === '*')).toEqual({ key: ['*'], currency: 'USD', value: 50, leftOut: 1 });
  });

  it('a figure of vehicle kinds says the share whose kind is not known, over every filter but the vehicle’s', () => {
    const rows = rollUp([...many(15), ...many(5, { lastLegVehicle: undefined })], ['2026-12-02'], ctx).get('2026-12-02')!;
    expect(answerFigure(def({ filters: { vehicle: ['bike'] } }), [day(rows)], period, answerCtx).vehicleUnknown).toBe(0.25);
    expect(answerFigure(def({ split: ['vehicle'] }), [day(rows)], period, answerCtx).vehicleUnknown).toBe(0.25);
    expect(answerFigure(def({ split: ['city'] }), [day(rows)], period, answerCtx).vehicleUnknown).toBeUndefined();
    const known = rollUp(many(12), ['2026-12-02'], ctx).get('2026-12-02')!;
    expect(answerFigure(def({ split: ['vehicle'] }), [day(known)], period, answerCtx).vehicleUnknown).toBeUndefined();
  });

  it('the reader’s countries only: another country’s rows are never counted', () => {
    const rows = [...rollUp(many(10), ['2026-12-02'], ctx).get('2026-12-02')!, ...rollUp(many(10, { destAgentDid: 'did:shop:ams', currency: 'EUR' }), ['2026-12-02'], ctx).get('2026-12-02')!];
    const a = answerFigure(def({ split: ['country'] }), [day(rows)], period, { ...answerCtx, scope: ['NL'] });
    expect(a.cells).toEqual([{ key: ['NL'], deliveries: 10, value: 10 }]);
    expect(a.countries).toEqual(['NL']);
  });

  it('a week runs Sunday to Saturday', () => {
    expect(weekStartOf('2026-12-20')).toBe('2026-12-20'); // a Sunday
    expect(weekStartOf('2026-12-19')).toBe('2026-12-13'); // a Saturday
    expect(periodOf('week', '2026-12-16', undefined, undefined)).toEqual({ kind: 'week', from: '2026-12-13', to: '2026-12-19' });
    expect(periodOf('quarter', '2026-11-05', undefined, undefined)).toEqual({ kind: 'quarter', from: '2026-10-01', to: '2026-12-31' });
    expect(periodOf('days', undefined, '2026-12-10', '2026-12-01')).toBeNull();
    const rows = rollUp(many(10), ['2026-12-02'], ctx).get('2026-12-02')!;
    expect(answerFigure(def({ split: ['week'] }), [day(rows)], period, answerCtx).cells[0].key).toEqual(['2026-11-29']);
  });
});

describe('a country’s capitals, set by two', () => {
  afterEach(() => useCountryRuleBook(undefined));
  it('one to four names, confirmed by a second person, read by capitalCitiesOf', () => {
    const svc = new CountryChecklistService();
    const a = { name: 'Amina', key: 'k1' };
    expect(() => svc.tick('NL', 'capital_cities', { value: { cities: [] }, source: 'Constitution art. 32' }, a)).toThrow();
    svc.tick('NL', 'capital_cities', { value: { cities: ['Amsterdam', ' Den Haag ', 'amsterdam'] }, source: 'Constitution art. 32; seat of government' }, a);
    expect(capitalCitiesOf('NL')).toEqual([]);
    expect(() => svc.confirm('NL', 'capital_cities', a)).toThrow();
    svc.confirm('NL', 'capital_cities', { name: 'Omar', key: 'k2' });
    expect(capitalCitiesOf('NL')).toEqual(['Amsterdam', 'Den Haag']);
  });
});

describe('a town spelt two ways, counted as one (the weaknesses of 12-20)', () => {
  afterEach(() => useCountryRuleBook(undefined));
  const def = (over: Partial<FigureDefinition>): FigureDefinition => ({ id: 't', name: 'Test', measure: 'count', filters: {}, split: [], period: 'week', ...over });
  const period = { kind: 'days' as const, from: '2026-12-01', to: '2026-12-31' };

  it('merged by two, in pairs: refused half filled, into itself, twice, or none; read by townMergesOf once confirmed', () => {
    const svc = new CountryChecklistService();
    const a = { name: 'Amina', key: 'k1' };
    const why = 'Two shops spell the one town apart';
    for (const merges of [[], [{ from: 'Kisumu Town', to: '' }], [{ from: 'Kisumu', to: 'kisumu' }], [{ from: 'Kisumu Town', to: 'Kisumu' }, { from: 'kisumu town', to: 'Kisumu' }]])
      expect(() => svc.tick('KE', 'town_names', { value: { merges }, source: why }, a)).toThrow();
    svc.tick('KE', 'town_names', { value: { merges: [{ from: ' Kisumu  Town ', to: 'Kisumu' }, { from: '', to: '' }] }, source: why }, a);
    expect(townMergesOf('KE')).toEqual([]);
    expect(() => svc.confirm('KE', 'town_names', a)).toThrow();
    svc.confirm('KE', 'town_names', { name: 'Omar', key: 'k2' });
    expect(townMergesOf('KE')).toEqual([{ from: 'Kisumu Town', to: 'Kisumu' }]);
  });

  it('round 3: towns marked right alone are enough; up to 25 pairs; a town both merged away and marked right is refused', () => {
    expect(townNamesBad(undefined, [' Kibos ', 'kibos', 'Ahero'])).toEqual({ merges: [], correct: ['Kibos', 'Ahero'] });
    expect(townNamesBad([], [])).toEqual({ field: 'merges' });
    expect(townNamesBad([{ from: 'Kibos', to: 'Kisumu' }], ['Kibos'])).toEqual({ field: 'correct' });
    expect(townNamesBad([], ['K'])).toEqual({ field: 'correct' });
    const many = Array.from({ length: TOWN_MERGES_MOST }, (_, i) => ({ from: 'Town ' + i, to: 'Kisumu' }));
    expect(townNamesBad(many)).toEqual({ merges: many });
    expect(townNamesBad([...many, { from: 'One more', to: 'Kisumu' }])).toEqual({ field: 'merges' });
    const svc = new CountryChecklistService();
    svc.tick('KE', 'town_names', { value: { correct: ['Kibos'] }, source: 'Kibos is a real town near Kisumu' }, { name: 'Amina', key: 'k1' });
    svc.confirm('KE', 'town_names', { name: 'Omar', key: 'k2' });
    expect(townCorrectOf('KE')).toEqual(['Kibos']);
    expect(townMergesOf('KE')).toEqual([]);
  });

  it('a merge is followed to its end, never round a loop, and any case', () => {
    expect(townNamed('KE', 'kisumu town', [{ from: 'Kisumu Town', to: 'Kisumu' }])).toBe('Kisumu');
    expect(townNamed('KE', 'Kibos', [{ from: 'Kibos', to: 'Kisumu Town' }, { from: 'Kisumu Town', to: 'Kisumu' }])).toBe('Kisumu');
    expect(['Aa', 'Bb']).toContain(townNamed('KE', 'Aa', [{ from: 'Aa', to: 'Bb' }, { from: 'Bb', to: 'Aa' }]));
    expect(townNamed('KE', 'Thika', [{ from: 'Kisumu Town', to: 'Kisumu' }])).toBe('Thika');
  });

  it('read when a figure is read: a split by town counts the two as one, and a merge into a capital counts as the capital', () => {
    const where: Record<string, { country: string; city: string; kind: 'shop' }> = { 'did:a': { country: 'KE', city: 'Nairobi', kind: 'shop' }, 'did:b': { country: 'KE', city: 'Nairobbi', kind: 'shop' } };
    const c2: FactContext = { ...ctx, placeOf: (did) => (did ? where[did] : undefined) };
    const rows = rollUp([...many(6, { destAgentDid: 'did:a' }), ...many(6, { destAgentDid: 'did:b' })], ['2026-12-02'], c2).get('2026-12-02')!;
    const plain = answerFigure(def({ split: ['city'] }), [day(rows)], period, { scope: null, capitalsOf: () => ['Nairobi'] });
    expect(plain.cells.every((c) => c.small)).toBe(true);
    const merged = { scope: null, capitalsOf: () => ['Nairobi'], townMergesOf: () => [{ from: 'Nairobbi', to: 'Nairobi' }] };
    expect(answerFigure(def({ split: ['city'] }), [day(rows)], period, merged).cells).toEqual([{ key: ['Nairobi'], deliveries: 12, value: 12 }]);
    expect(answerFigure(def({ split: ['capital'] }), [day(rows)], period, merged).cells).toEqual([{ key: ['yes'], deliveries: 12, value: 12 }]);
  });

  it('the figures list names the towns given that the map does not know, by how many places gave them, in the reader’s countries only', () => {
    const where: Record<string, { country: string; city: string; kind: 'shop' }> = {
      'did:a': { country: 'KE', city: 'Nairobi', kind: 'shop' },
      'did:b': { country: 'KE', city: 'Kisumu Townn', kind: 'shop' },
      'did:c': { country: 'KE', city: 'Kisumu Townn', kind: 'shop' },
      'did:d': { country: 'NL', city: 'Amsterdamm', kind: 'shop' },
    };
    const rows = rollUp(['did:a', 'did:b', 'did:c', 'did:d'].map((p) => parcel({ destAgentDid: p, deliveredAt: '2026-12-19T10:00:00.000Z' })), ['2026-12-19'], { ...ctx, placeOf: (did) => (did ? where[did] : undefined) }).get('2026-12-19')!;
    const facts = { between: () => [day(rows, '2026-12-19')], windowStart: () => '2026-10-23', lastSweep: () => undefined } as never;
    const figures = new FiguresService(facts);
    expect(figures.list(undefined, Date.parse('2026-12-20T12:00:00Z'), ['KE']).unknownTowns).toEqual([{ country: 'KE', town: 'Kisumu Townn', places: 2 }]);
    expect(figures.list(undefined, Date.parse('2026-12-20T12:00:00Z'), null).unknownTowns.map((t) => t.town)).toEqual(['Kisumu Townn', 'Amsterdamm']);
    // Every town given, known or not, for what a merge would move.
    expect(figures.list(undefined, Date.parse('2026-12-20T12:00:00Z'), ['KE']).townsGiven).toEqual([
      { country: 'KE', town: 'Kisumu Townn', places: 2 },
      { country: 'KE', town: 'Nairobi', places: 1 },
    ]);
    // Marked right by two (round 3): no longer listed to merge, still among the towns given.
    const svc = new CountryChecklistService();
    svc.tick('KE', 'town_names', { value: { correct: ['kisumu townn'] }, source: 'A real place, checked by phone' }, { name: 'Amina', key: 'k1' });
    svc.confirm('KE', 'town_names', { name: 'Omar', key: 'k2' });
    const after = figures.list(undefined, Date.parse('2026-12-20T12:00:00Z'), ['KE']);
    expect(after.unknownTowns).toEqual([]);
    expect(after.townsGiven).toHaveLength(2);
  });

  it('a place’s days are counted again at once when its town changes; a hub counter is counted in its hub’s own town', () => {
    const now = Date.parse('2026-12-20T12:00:00.000Z');
    const shop = { did: 'did:shop:nbo', location: NAIROBI, country: 'KE' } as { did: string; location: typeof NAIROBI; country: string; city?: string; hubCounterOf?: string };
    const live = [parcel({ deliveredAt: '2026-12-01T10:00:00.000Z' })];
    const parcels = { list: (f?: { agentDid?: string }) => live.filter((p) => !f?.agentDid || p.destAgentDid === f.agentDid), endedOn: (days: string[]) => live.filter((p) => days.includes(factDayOf(p) ?? '')) };
    const svc = new FactDaysService(parcels as never, { find: () => shop, countryOf: () => 'KE' } as never, { find: () => ({ town: 'Ruaka' }) } as never);
    svc.sweep(now);
    expect(svc.between('2026-12-01', '2026-12-01')[0].rows[0].city).toBe('Nairobi');
    shop.city = 'Thika';
    expect(svc.recountPlace('did:shop:nbo', now)).toEqual(['2026-12-01']);
    expect(svc.between('2026-12-01', '2026-12-01')[0].rows[0].city).toBe('Thika');
    expect(svc.recountPlace('did:shop:other', now)).toEqual([]);
    shop.hubCounterOf = 'mdp_1';
    svc.recountPlace('did:shop:nbo', now);
    expect(svc.between('2026-12-01', '2026-12-01')[0].rows[0]).toMatchObject({ city: 'Ruaka', placeKind: 'hub' });
  });
});

describe('the vehicle kind frozen on a parcel when its last leg ends', () => {
  const vehicles: Record<string, string> = { 'did:driver:1': 'motorcycle' };
  const of = (did: string) => vehicles[did];
  it('at the door and at the shop drop: the driver’s vehicle then; unknown where none; none where no driver held it', () => {
    expect(lastLegVehicleOf({ holderKind: 'driver', holderId: 'did:driver:1' }, of)).toBe('motorcycle');
    expect(lastLegVehicleOf({ holderKind: 'driver', holderId: 'did:driver:2' }, of)).toBe('unknown');
    expect(lastLegVehicleOf({ holderKind: 'carrier', holderId: 'x' }, of)).toBe('unknown');
    expect(lastLegVehicleOf({ holderKind: 'shop', holderId: 'did:shop:nbo' }, of)).toBe('none');
    expect(lastLegVehicleOf({ holderKind: 'driver', holderId: 'did:driver:1' }, () => { throw new Error('gone'); })).toBe('unknown');
  });
  it('never rewritten: the first stamp stands', () => {
    const p = { custody: [{ holderKind: 'driver' as const, holderId: 'did:driver:1' }] };
    expect(stampLastLeg(p, of)).toBe('motorcycle');
    vehicles['did:driver:1'] = 'van';
    expect(stampLastLeg(p, of)).toBe('motorcycle');
  });
});
