import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MIN_TOWN_WEEK, NetworkPulseService, townAddresses, townNames, townSlug } from './network-pulse.service';
import { nextOpening, openNowAndNext, shownOpenState } from './hours';
import type { AgentService } from './agent.service';
import type { ParcelService } from './parcel.service';
import type { RatingService } from './rating.service';

/*
 * 2026-12-17 — A TOWN'S ADDRESS, THE SAME ON BOTH SIDES, IN THE TOWN'S OWN SCRIPT. The apps work a town's address out themselves
 * (frontend shared/townSlug.ts: the Send app finds the shops of a town the front page's price carried). The samples live in one
 * file both sides read; the apps check theirs in shared/townSlug.test.ts. Change this function, change that one, and the samples.
 * A town written in Amharic or Cyrillic has an address of its own; a name with no letter or digit has none, and no page.
 */
describe('a town’s address', () => {
  const file = JSON.parse(readFileSync(join(__dirname, '../../../../', 'frontend/src/shared/townSlug.samples.json'), 'utf8')) as {
    samples: Array<[string, string]>;
    border: { shops: Array<[string, string]>; addresses: string[] };
  };

  it('is what the samples say, for every one: accents, apostrophes, spaces, hyphens, wide letters, Amharic and Cyrillic names', () => {
    expect(file.samples.length).toBeGreaterThanOrEqual(20);
    for (const [name, address] of file.samples) expect([name, townSlug(name)]).toEqual([name, address]);
  });

  const NOW = Date.UTC(2026, 11, 17, 9, 0, 0);
  const shop = (did: string, zone: string) => ({ did, shopName: `Shop ${did}`, zone, landmark: 'Main road', status: 'ACTIVE', openState: 'open', country: 'ET' });
  const make = (shops: unknown[], parcels: unknown[] = []) =>
    new NetworkPulseService(
      { list: () => shops, countryOf: (a: { country: string }) => a.country, isResting: () => false, notOpenYet: () => false, publicHidden: () => false } as unknown as AgentService,
      { list: () => parcels } as unknown as ParcelService,
      { agentRating: (did: string) => ({ agentDid: did, average: 0, count: 0, isNew: true }) } as unknown as RatingService,
    );

  it('a town in Amharic has its page; a town with no letter or digit is in no public list and has no page, never /towns//', () => {
    const pulse = make([shop('a', 'አዲስ አበባ'), shop('b', 'አዲስ አበባ'), shop('c', '— ! —'), shop('d', 'Bahir Dar')]);
    expect(pulse.towns(NOW).map((p) => [p.slug, p.shops.length])).toEqual([
      ['አዲስ-አበባ', 2],
      ['bahir-dar', 1],
    ]);
    expect(pulse.townShopIds(NOW).map((p) => p.slug)).toEqual(['አዲስ-አበባ', 'bahir-dar']);
    const measured = pulse.measure(NOW);
    expect(measured.townList.map((p) => p.slug)).toEqual(['አዲስ-አበባ', 'bahir-dar']);
    // Its shop still trades and is still counted: only a page to lead to is missing.
    expect(measured.shops).toBe(4);
    expect(pulse.near({ town: 'አዲስ-አበባ' }, NOW).map((s) => s.shopName)).toEqual(['Shop a', 'Shop b']);
    expect(JSON.stringify([pulse.towns(NOW), measured.townList])).not.toMatch(/"slug":""/);
  });

  /*
   * 2026-12-17 — ONE TOWN PER ADDRESS. "Addis Ababa" and "addis-ababa" were two towns with one address: two pages written to
   * one place, two rows in every list. Now a town is its address, named as most of its shops spell it (the earliest on a tie).
   */
  it('groups a town by its address everywhere: the pages, the town list, the ids priced from, near you and its week', () => {
    const shops = [shop('a', 'addis-ababa'), shop('b', 'Addis Ababa'), shop('c', ' Addis Ababa '), shop('d', 'ADDIS ABABA'), shop('e', 'Gonder'), shop('f', 'gonder')];
    const collected = (n: number, at: string) => ({ parcelId: `P${n}`, destAgentDid: at, status: 'Delivered', acceptedAt: new Date(NOW - 50 * 3_600_000).toISOString(), scans: [{ at: new Date(NOW - 3_600_000).toISOString(), status: 'Delivered', by: at }] });
    // The week counted at every spelling of the town: half at one, half at another — together over the minimum.
    const parcels = Array.from({ length: MIN_TOWN_WEEK }, (_, i) => collected(i, i % 2 ? 'a' : 'd'));
    const pulse = make(shops, parcels);
    expect(pulse.towns(NOW).map((p) => [p.slug, p.town, p.shops.length])).toEqual([
      ['addis-ababa', 'Addis Ababa', 4],
      ['gonder', 'Gonder', 2],
    ]);
    expect(pulse.townShopIds(NOW).find((p) => p.slug === 'addis-ababa')?.ids.sort()).toEqual(['a', 'b', 'c', 'd']);
    const measured = pulse.measure(NOW);
    expect(measured.townList.map((p) => [p.slug, p.town, p.shops])).toEqual([
      ['addis-ababa', 'Addis Ababa', 4],
      ['gonder', 'Gonder', 2],
    ]);
    expect(measured.towns).toBe(2);
    expect(measured.townList[0].collected7d).toBe(MIN_TOWN_WEEK);
    expect(new Set(pulse.near({ town: 'addis-ababa' }, NOW).map((s) => s.town))).toEqual(new Set(['Addis Ababa']));
  });

  /*
   * 2026-12-17 — BORDER TOWNS (the coordinator): Busia is in Kenya and in Uganda, Moyale in Kenya and in Ethiopia. One address
   * for both was one page, one price and one "near you" for two towns a border apart: each now its own, `busia-ke`, `busia-ug`.
   */
  it('a border town’s address carries its country’s code, as the samples say; a town in one country keeps its plain one', () => {
    const shops = file.border.shops.map(([zone, country]) => ({ zone, country }));
    const address = townAddresses(shops);
    expect(shops.map(address)).toEqual(file.border.addresses);
    // Only once the name is in two countries: Busia in Kenya alone is plain.
    expect(townAddresses([{ zone: 'Busia', country: 'KE' }, { zone: 'Kisumu', country: 'KE' }])({ zone: 'Busia', country: 'KE' })).toBe('busia');
  });

  it('Busia in Kenya and Busia in Uganda: two pages, two rows, two price towns, each its own near you and its own week', () => {
    const shops = [
      { ...shop('k1', 'Busia'), country: 'KE', location: { lat: 0.46, lng: 34.11 } },
      { ...shop('k2', 'busia'), country: 'KE' },
      { ...shop('u1', 'Busia'), country: 'UG', location: { lat: 0.47, lng: 34.09 } },
      { ...shop('n1', 'Kisumu'), country: 'KE' },
    ];
    const collected = (n: number, at: string) => ({ parcelId: `P${n}`, destAgentDid: at, status: 'Delivered', acceptedAt: new Date(NOW - 50 * 3_600_000).toISOString(), scans: [{ at: new Date(NOW - 3_600_000).toISOString(), status: 'Delivered', by: at }] });
    const pulse = make(shops, Array.from({ length: MIN_TOWN_WEEK }, (_, i) => collected(i, i % 2 ? 'k1' : 'k2')));
    expect(pulse.towns(NOW).map((p) => [p.slug, p.town, p.country, p.shops.length])).toEqual([
      ['busia-ke', 'Busia', 'KE', 2],
      ['busia-ug', 'Busia', 'UG', 1],
      ['kisumu', 'Kisumu', 'KE', 1],
    ]);
    expect(pulse.townShopIds(NOW).map((p) => [p.slug, [...p.ids].sort()])).toEqual([
      ['busia-ke', ['k1', 'k2']],
      ['busia-ug', ['u1']],
      ['kisumu', ['n1']],
    ]);
    const measured = pulse.measure(NOW);
    expect(measured.townList.map((p) => [p.slug, p.country, p.shops, p.collected7d])).toEqual([
      ['busia-ke', 'KE', 2, MIN_TOWN_WEEK],
      ['busia-ug', 'UG', 1, undefined],
      ['kisumu', 'KE', 1, undefined],
    ]);
    expect(pulse.near({ town: 'busia-ug' }, NOW).map((s) => [s.shopName, s.slug])).toEqual([['Shop u1', 'busia-ug']]);
    expect(pulse.near({ town: 'busia' }, NOW)).toEqual([]);
    // Near a point on the border: each shop leads to its own country's page.
    expect(pulse.near({ lat: 0.46, lng: 34.1 }, NOW).map((s) => [s.shopName, s.slug]).sort()).toEqual([
      ['Shop k1', 'busia-ke'],
      ['Shop u1', 'busia-ug'],
    ]);
  });

  it('names a town as most of its shops spell it, the earliest where two tie', () => {
    expect([...townNames(['addis-ababa', 'Addis Ababa', 'Addis Ababa', 'Gonder', 'gonder', '— ! —'])]).toEqual([
      ['addis-ababa', 'Addis Ababa'],
      ['gonder', 'Gonder'],
    ]);
    expect(townNames(['gonder', 'Gonder']).get('gonder')).toBe('gonder');
  });
});

/*
 * 2026-12-17 — OPEN NOW, AS EVERY PUBLIC PAGE SAYS IT: the switch, a planned closure and the hours on the shop's own clock agree
 * (hours.ts openNow). The Send app's shop picker SAYS it ("Closed now, opens at 08:00") but never chooses by it: a sender at 21:00
 * picks the shop they drop off at tomorrow, so a shop card's `openState` stays its switch (the coordinator's correction).
 */
describe('a shop’s open or closed, as the public pages say it', () => {
  // Thursday 17 December 2026, 12:00 in Nairobi (09:00 UTC); 20:00 there at 17:00 UTC.
  const NOON = Date.UTC(2026, 11, 17, 9, 0, 0);
  const EVENING = Date.UTC(2026, 11, 17, 17, 0, 0);
  const day = { open: '08:00', close: '18:00' };
  const shop = (over: Record<string, unknown> = {}) => ({ openState: 'open', location: { lat: -1.29, lng: 36.82 }, openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: null }, ...over }) as Parameters<typeof shownOpenState>[0];

  it('open only where the switch, the planned closures and the hours on its clock agree', () => {
    expect(shownOpenState(shop(), 'KE', NOON)).toBe('open');
    // Its switch says open, its hours say closed: closed.
    expect(shownOpenState(shop(), 'KE', EVENING)).toBe('closed');
    expect(shownOpenState(shop({ openState: 'closed' }), 'KE', NOON)).toBe('closed');
    expect(shownOpenState(shop({ closures: [{ closureId: 'c1', from: '2026-12-16', to: '2026-12-18', plannedAt: '2026-12-01T00:00:00Z' }] }), 'KE', NOON)).toBe('closed');
    // No hours kept: the switch and its plan alone.
    expect(shownOpenState(shop({ openingHours: undefined }), 'KE', EVENING)).toBe('open');
  });

  it('the picker carries open now and, closed by its hours, when it opens next on its own clock', () => {
    expect(openNowAndNext(shop(), 'KE', NOON)).toEqual({ openNow: true });
    // 20:00 on Thursday in Nairobi: opens Friday at eight.
    expect(openNowAndNext(shop(), 'KE', EVENING)).toEqual({ openNow: false, opensAt: { day: 'fri', at: '08:00', today: false } });
    // 06:00 there (03:00 UTC): later today.
    expect(openNowAndNext(shop(), 'KE', Date.UTC(2026, 11, 17, 3, 0, 0))).toEqual({ openNow: false, opensAt: { day: 'thu', at: '08:00', today: true } });
    // Saturday evening: Sunday it keeps no hours, so Monday.
    expect(openNowAndNext(shop(), 'KE', Date.UTC(2026, 11, 19, 17, 0, 0)).opensAt).toEqual({ day: 'mon', at: '08:00', today: false });
    // A planned closure Friday to Monday is passed over: Tuesday.
    const away = shop({ closures: [{ closureId: 'c2', from: '2026-12-18', to: '2026-12-21', plannedAt: '2026-12-01T00:00:00Z' }] });
    expect(openNowAndNext(away, 'KE', EVENING).opensAt).toEqual({ day: 'tue', at: '08:00', today: false });
    // Its switch off ("close for now"): closed, and no hour to say.
    expect(openNowAndNext(shop({ openState: 'closed' }), 'KE', EVENING)).toEqual({ openNow: false });
    // No one clock for it (no country): its switch alone, as before.
    expect(openNowAndNext(shop({ location: undefined }), undefined, EVENING)).toEqual({ openNow: true });
    // A shop with no week at all has no next opening.
    expect(nextOpening({ openingHours: undefined }, 'Africa/Nairobi', EVENING)).toBeUndefined();
  });

  it('a shop card chooses by its switch and says its hours beside; the town pages say open by the same rule', () => {
    const read = (file: string) => readFileSync(join(__dirname, file), 'utf8');
    const card = /private shopCard\([\s\S]*?\n  \}\r?\n/.exec(read('pudo.controller.ts'))?.[0] ?? '';
    expect(card).toContain('openState: a.openState,');
    expect(card).toContain('...openNowAndNext(a, this.agents.countryOf(a), Date.now()),');
    expect(card).not.toMatch(/openState: shownOpenState/);
    expect(read('network-pulse.service.ts')).toContain('openState: shownOpenState(a, this.agents.countryOf(a), now),');
  });
});
