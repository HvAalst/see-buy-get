import { MIN_SAMPLE, MIN_TOWN_WEEK, NEAR_KM, NEAR_MAX, NetworkPulseService, townSlug } from './network-pulse.service';
import type { AgentService } from './agent.service';
import type { ParcelService } from './parcel.service';
import type { RatingService } from './rating.service';

/**
 * The front page's proof is the network's own record — counted, withheld below ten cases, and never naming a person.
 */
describe('the network, measured for the front page', () => {
  const NOW = Date.UTC(2026, 9, 3, 12, 0, 0);
  const H = 3_600_000;
  const iso = (t: number) => new Date(t).toISOString();

  const shop = (did: string, zone: string, extra: Record<string, unknown> = {}) => ({ did, shopName: `Shop ${did}`, zone, landmark: 'Main road', status: 'ACTIVE', openState: 'open', country: 'KE', ...extra });
  /** A parcel handed in at `from`, ready at `to` after `hours`, collected an hour after that. */
  const parcel = (n: number, from: string, to: string, handedIn: number, hours: number, collected = true) => ({
    parcelId: `P${n}`,
    originAgentDid: from,
    destAgentDid: to,
    status: collected ? 'Delivered' : 'Ready_For_Pickup',
    acceptedAt: iso(handedIn),
    senderMobile: '+254700000001',
    receiverMobile: '+254700000002',
    scans: [
      { at: iso(handedIn), status: 'At_PUDO', by: from },
      { at: iso(handedIn + hours * H), status: 'Ready_For_Pickup', by: to },
      ...(collected ? [{ at: iso(handedIn + (hours + 1) * H), status: 'Delivered', by: to }] : []),
    ],
  });

  const make = (shops: unknown[], parcels: unknown[], ratings: Record<string, { average: number; count: number }> = {}, resting: string[] = [], coming: string[] = []) =>
    new NetworkPulseService(
      {
        list: () => shops,
        countryOf: (a: { country: string }) => a.country,
        isResting: (did: string) => resting.includes(did),
        notOpenYet: (a: { country: string }) => coming.includes(a.country),
        publicHidden: (a: { country: string }) => coming.includes(a.country),
      } as unknown as AgentService,
      { list: () => parcels } as unknown as ParcelService,
      { agentRating: (did: string) => ({ agentDid: did, average: ratings[did]?.average ?? 0, count: ratings[did]?.count ?? 0, isNew: false }) } as unknown as RatingService,
    );

  it('counts trading shops, open ones, towns and countries — a shop still being checked is not trading', () => {
    const pulse = make(
      [shop('a', 'Nairobi'), shop('b', 'nairobi ', { openState: 'closed' }), shop('c', 'Kisumu', { country: 'UG' }), shop('d', 'Mombasa', { status: 'KYC_PENDING' })],
      [],
    ).measure(NOW);
    expect(pulse).toMatchObject({ shops: 3, shopsOpen: 2, towns: 2, countries: ['KE', 'UG'], collected30d: 0 });
    // The list is of the same trading shops as the count: no town for the shop still being checked.
    expect(pulse.townList).toEqual([{ town: 'Nairobi', slug: 'nairobi', country: 'KE', shops: 2 }, { town: 'Kisumu', slug: 'kisumu', country: 'UG', shops: 1 }]);
  });

  it('does not count a shop whose owner muted the account: it is not one anybody can use today', () => {
    const pulse = make([shop('a', 'Nairobi'), shop('b', 'Kisumu')], [], {}, ['b']).measure(NOW);
    expect(pulse).toMatchObject({ shops: 1, towns: 1 });
    expect(pulse.townList).toEqual([{ town: 'Nairobi', slug: 'nairobi', country: 'KE', shops: 1 }]);
  });

  it('does not count a shop that signed up in a country not open yet: nobody can use it until the day it opens', () => {
    const pulse = make([shop('a', 'Nairobi'), shop('b', 'Arusha', { country: 'TZ' })], [], {}, [], ['TZ']).measure(NOW);
    expect(pulse).toMatchObject({ shops: 1, towns: 1, countries: ['KE'] });
    expect(pulse.townList).toEqual([{ town: 'Nairobi', slug: 'nairobi', country: 'KE', shops: 1 }]);
  });

  it('withholds the median and the rating until there are enough cases, then publishes them', () => {
    const shops = [shop('a', 'Nairobi'), shop('b', 'Kisumu')];
    const few = Array.from({ length: MIN_SAMPLE - 1 }, (_, i) => parcel(i, 'a', 'b', NOW - (i + 2) * 24 * H, 6));
    const thin = make(shops, few, { a: { average: 4.8, count: MIN_SAMPLE - 1 } }).measure(NOW);
    expect(thin.collected30d).toBe(MIN_SAMPLE - 1); // a count is a count
    expect(thin.medianHoursToReady).toBeUndefined();
    expect(thin.shopRating).toBeUndefined();

    const hours = [2, 3, 4, 5, 6, 7, 8, 9, 10, 30];
    const enough = hours.map((h, i) => parcel(i, 'a', 'b', NOW - (i + 2) * 24 * H, h));
    const full = make(shops, enough, { a: { average: 4.8, count: 6 }, b: { average: 4.3, count: 6 } }).measure(NOW);
    expect(full.medianHoursToReady).toBe(6.5); // the median, so one slow parcel does not speak for the rest
    expect(full.shopRating).toEqual({ average: 4.6, count: 12 }); // weighted by how many ratings each shop has
  });

  it('counts only the last 30 days', () => {
    const shops = [shop('a', 'Nairobi'), shop('b', 'Kisumu')];
    const pulse = make(shops, [parcel(1, 'a', 'b', NOW - 5 * 24 * H, 4), parcel(2, 'a', 'b', NOW - 45 * 24 * H, 4)]).measure(NOW);
    expect(pulse.collected30d).toBe(1);
  });

  it('tells the latest real journey between two shops, with shop names and times and nobody in it', () => {
    const shops = [shop('a', 'Nairobi'), shop('b', 'Kisumu'), shop('c', 'Eldoret')];
    const older = parcel(1, 'a', 'b', NOW - 4 * 24 * H, 20);
    const latest = parcel(2, 'c', 'a', NOW - 2 * 24 * H, 9);
    const fromNowhere = { ...parcel(3, 'x', 'a', NOW - 1 * 24 * H, 3), originAgentDid: undefined }; // a store's own dock
    const journey = make(shops, [older, latest, fromNowhere]).measure(NOW).journey!;
    expect(journey).toMatchObject({ fromShop: 'Shop c', fromTown: 'Eldoret', toShop: 'Shop a', toTown: 'Nairobi', toReadyMinutes: 540, toCollectedMinutes: 60 });
    expect(JSON.stringify(journey)).not.toMatch(/\+254|P2|parcelId/);
  });

  it('gives each town a page of its trading shops, open ones first, at an address that is the same everywhere', () => {
    const towns = make(
      [shop('b', 'Dar es Salaam', { landmark: 'By the market', openState: 'closed' }), shop('a', 'Dar es Salaam', { landmark: 'Opposite the mosque' }), shop('c', 'Arusha'), shop('d', 'Arusha', { status: 'DRAFT' })],
      [],
      { a: { average: 4.7, count: 12 }, b: { average: 5, count: 1 } },
    ).towns(NOW);
    expect(towns.map((p) => [p.slug, p.shops.length])).toEqual([['dar-es-salaam', 2], ['arusha', 1]]);
    expect(towns[0].shops.map((s) => s.shopName)).toEqual(['Shop a', 'Shop b']);
    expect(towns[0].shops[0].rating).toEqual({ average: 4.7, count: 12 });
    expect(towns[0].shops[1].rating).toBeUndefined(); // one rating is an anecdote
    expect(JSON.stringify(towns)).not.toMatch(/did|\+254|vault|imei/i);
    expect(townSlug('Région Ébène  2')).toBe('region-ebene-2');
  });

  it('2026-11-18 — knows each town’s shops by id, in the page’s order, for pricing — never on the page', () => {
    const svc = make([shop('b', 'Dar es Salaam', { openState: 'closed' }), shop('a', 'Dar es Salaam'), shop('c', 'Arusha'), shop('d', 'Arusha', { status: 'DRAFT' })], []);
    expect(svc.townShopIds(NOW)).toEqual([
      { slug: 'dar-es-salaam', town: 'Dar es Salaam', country: 'KE', ids: ['a', 'b'] },
      { slug: 'arusha', town: 'Arusha', country: 'KE', ids: ['c'] },
    ]);
    expect(JSON.stringify(svc.towns(NOW))).not.toMatch(/"ids"|"did"/);
  });

  it('serves the same figures for five minutes, then counts again', () => {
    const parcels: unknown[] = [];
    const svc = make([shop('a', 'Nairobi')], parcels);
    expect(svc.pulse(NOW).collected30d).toBe(0);
    parcels.push(parcel(1, 'a', 'a', NOW - 3 * H, 1));
    expect(svc.pulse(NOW + 60_000).collected30d).toBe(0);
    expect(svc.pulse(NOW + 6 * 60_000).collected30d).toBe(1);
  });

  /*
   * 2026-12-17 — THE FRONT PAGE ONCE LIVE: a line of activity per town, and the shops near you.
   */
  it('says a town’s week only from MIN_TOWN_WEEK parcels collected there, counted where they were collected (small-count suppression)', () => {
    const shops = [shop('a', 'Nairobi'), shop('b', 'Kisumu'), shop('c', 'Eldoret')];
    const at = (to: string, n: number, daysAgo: number) => Array.from({ length: n }, (_, i) => parcel(i + daysAgo * 1000 + to.charCodeAt(0) * 100000, 'c', to, NOW - daysAgo * 24 * H, 1));
    const pulse = make(shops, [...at('a', MIN_TOWN_WEEK, 2), ...at('b', MIN_TOWN_WEEK - 1, 3), ...at('b', 5, 9)]).measure(NOW);
    const row = (slug: string) => pulse.townList.find((r) => r.slug === slug)!;
    expect(row('nairobi').collected7d).toBe(MIN_TOWN_WEEK);
    // Nineteen this week and five the week before: nothing is said, not even "fewer".
    expect(row('kisumu')).not.toHaveProperty('collected7d');
    // Handed in at Eldoret is not collected at Eldoret.
    expect(row('eldoret')).not.toHaveProperty('collected7d');
    expect(row('nairobi').country).toBe('KE');
  });

  const hours = { mon: { open: '09:00', close: '17:00' }, sat: { open: '08:00', close: '18:00' } };
  // NOW is Saturday 3 October 2026, 15:00 on Nairobi's clock (UTC+3).
  const nearShops = () => [
    shop('a', 'Nairobi', { openingHours: hours, location: { lat: -1.2864, lng: 36.8172 } }),
    shop('b', 'Nairobi', { openState: 'closed', openingHours: { sat: { open: '16:00', close: '20:00' } }, location: { lat: -1.3, lng: 36.8 } }),
    shop('c', 'Nairobi', { openState: 'closed', openingHours: { mon: { open: '09:00', close: '17:00' } }, location: { lat: -1.25, lng: 36.85 } }),
    shop('d', 'Nairobi', { openingHours: hours, closures: [{ closureId: 'x', from: '2026-10-03', to: '2026-10-04', plannedAt: '2026-09-01T00:00:00Z' }], location: { lat: -1.27, lng: 36.82 } }),
    shop('e', 'Kisumu', { openingHours: hours, location: { lat: -0.0917, lng: 34.768 } }),
    shop('f', 'Nairobi', { status: 'KYC_PENDING', location: { lat: -1.2864, lng: 36.8172 } }),
  ];

  it('near a point: the trading shops within NEAR_KM, nearest first, at most NEAR_MAX — never one still being checked', () => {
    const near = make(nearShops(), []).near({ lat: -1.28641234, lng: 36.81719876 }, NOW);
    expect(near.map((s) => s.shopName)).toEqual(['Shop a', 'Shop d', 'Shop b', 'Shop c']);
    expect(NEAR_KM).toBe(50); // Kisumu is some 265 km away: not near
    const many = make(Array.from({ length: NEAR_MAX + 4 }, (_, i) => shop(`s${i}`, 'Nairobi', { location: { lat: -1.28 + i / 1000, lng: 36.81 } })), []).near({ lat: -1.28, lng: 36.81 }, NOW);
    expect(many).toHaveLength(NEAR_MAX);
    expect(JSON.stringify(near)).not.toMatch(/"did"|\+254|closureId|reason/);
  });

  it('a town’s shops, open ones first; open now, or when it opens next, and today’s hours on the shop’s own clock', () => {
    const near = make(nearShops(), []).near({ town: 'nairobi' }, NOW);
    const by = (name: string) => near.find((s) => s.shopName === name)!;
    expect(near.map((s) => s.shopName)).toEqual(['Shop a', 'Shop b', 'Shop c', 'Shop d']);
    // Shop d's switch says open, but it planned to be closed today: it is listed with the closed ones.
    expect(by('Shop a')).toMatchObject({ open: true, today: [['08:00', '18:00']], until: '18:00', slug: 'nairobi', town: 'Nairobi' });
    expect(by('Shop a')).not.toHaveProperty('opens');
    // Closed by its own word, and it opens later today.
    expect(by('Shop b')).toMatchObject({ open: false, today: [['16:00', '20:00']], opens: { day: 'sat', at: '16:00', today: true } });
    expect(by('Shop b')).not.toHaveProperty('until');
    // Not open on Saturdays or Sundays: Monday.
    expect(by('Shop c')).toMatchObject({ open: false, today: null, opens: { day: 'mon', at: '09:00', today: false } });
    // It says it is open, but it planned to be closed today and tomorrow: closed, opening Monday.
    expect(by('Shop d')).toMatchObject({ open: false, today: null, opens: { day: 'mon', at: '09:00', today: false } });
    expect(make(nearShops(), []).near({ town: 'mombasa' }, NOW)).toEqual([]);
  });

  it('2026-12-17 — a lunch break and hours past midnight: open until the close of the period it is in, else its next period', () => {
    // NOW is Saturday 15:00 in Nairobi. A lunch break: open in the afternoon until 18:00, both periods said for today.
    const lunch = { sat: { open: '08:00', close: '13:00', more: [{ open: '14:00', close: '18:00' }] } };
    const [l] = make([shop('l', 'Nairobi', { openingHours: lunch, location: { lat: -1.2864, lng: 36.8172 } })], []).near({ town: 'nairobi' }, NOW);
    expect(l).toMatchObject({ open: true, today: [['08:00', '13:00'], ['14:00', '18:00']], until: '18:00' });
    // At 13:30, in the break: closed, opening again at 14:00 today.
    const [b] = make([shop('l', 'Nairobi', { openingHours: lunch, location: { lat: -1.2864, lng: 36.8172 } })], []).near({ town: 'nairobi' }, NOW - 1.5 * H);
    expect(b).toMatchObject({ open: false, opens: { day: 'sat', at: '14:00', today: true } });
    // Friday 18:00–02:00: at 01:00 on Saturday it is still Friday's period, open until 02:00.
    const night = { fri: { open: '18:00', close: '02:00' } };
    const [n] = make([shop('n', 'Nairobi', { openingHours: night, location: { lat: -1.2864, lng: 36.8172 } })], []).near({ town: 'nairobi' }, NOW - 14 * H);
    expect(n).toMatchObject({ open: true, today: null, until: '02:00' });
  });

  it('says no hours where no one clock can be said: a country of several clocks and no pin', () => {
    const [shown] = make([shop('a', 'Kinshasa', { country: 'CD', openingHours: hours })], []).near({ town: 'kinshasa' }, NOW);
    expect(shown.open).toBe(true);
    expect(shown).not.toHaveProperty('today');
    expect(shown).not.toHaveProperty('opens');
  });

  it('2026-12-17 — open only where its switch and its hours agree: on the town page, near you and in the count of open shops', () => {
    // 15:00 in Nairobi on a Saturday: its switch says open, its hours closed at 10:00.
    const shops = [shop('a', 'Nairobi', { openingHours: hours }), shop('z', 'Nairobi', { openingHours: { sat: { open: '06:00', close: '10:00' } } })];
    const svc = make(shops, []);
    expect(svc.near({ town: 'nairobi' }, NOW).find((s) => s.shopName === 'Shop z')!.open).toBe(false);
    expect(svc.towns(NOW)[0].shops.map((s) => [s.shopName, s.openState])).toEqual([
      ['Shop a', 'open'],
      ['Shop z', 'closed'],
    ]);
    expect(svc.measure(NOW)).toMatchObject({ shops: 2, shopsOpen: 1 });
  });

  it('2026-12-17 — the whole week, Sunday first, on the shop’s clock, and its planned closures within a fortnight: near you and on the town page alike', () => {
    const svc = make(nearShops(), []);
    const week = [[], [['09:00', '17:00']], [], [], [], [], [['08:00', '18:00']]];
    const near = (name: string) => svc.near({ town: 'nairobi' }, NOW).find((s) => s.shopName === name)!;
    const onPage = (name: string) => svc.towns(NOW).find((p) => p.slug === 'nairobi')!.shops.find((s) => s.shopName === name)!;
    expect(near('Shop a')).toMatchObject({ week, clock: 'Africa/Nairobi' });
    expect(near('Shop a')).not.toHaveProperty('closedDays');
    expect(near('Shop d')).toMatchObject({ week, clock: 'Africa/Nairobi', closedDays: [{ from: '2026-10-03', to: '2026-10-04' }] });
    expect(onPage('Shop d')).toMatchObject({ week, clock: 'Africa/Nairobi', closedDays: [{ from: '2026-10-03', to: '2026-10-04' }] });
    // A shop that set no hours: nothing about its hours.
    const none = make([shop('n', 'Nairobi', { location: { lat: -1.28, lng: 36.82 } })], []);
    expect(none.near({ town: 'nairobi' }, NOW)[0]).not.toHaveProperty('week');
    expect(none.towns(NOW)[0].shops[0]).not.toHaveProperty('week');
    expect(none.towns(NOW)[0].shops[0]).not.toHaveProperty('clock');
    expect(JSON.stringify(svc.towns(NOW))).not.toMatch(/closureId|reason|plannedAt/);
  });
});
