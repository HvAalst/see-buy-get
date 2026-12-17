// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { hydrate, render } from 'preact';
import { Suspense } from 'preact/compat';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { GeoPoint } from '../../shared/geo';
import type { TownPage } from './api';
import { FrontNearLazy } from './lazyScreens';
import { NEAR_KM, TOWN_WEEK_MIN, busiestWeeks, fetchNear, placesByCountry, placesFromPages, rankedFrom, roughly, startTown, type NearShop, type PlaceTown } from './near';
import { FrontNear, todayLine } from './screens/FrontNear';
import { clockTime, spanSaid, weekDayName } from '../../shared/shopWeek';
import { PublicShell } from './screens/PublicShell';
import { WelcomeScreen } from './screens/WelcomeScreen';
import type { HomeActions } from './useHomeApp';

/*
 * 2026-12-17 — SHOPS NEAR YOU, WHERE WE ARE, AND A LINE OF ACTIVITY (the owner: "Build 1 to 5 now"; proposals 2, 4 and 5). The
 * towns with trading shops, by country, in the finished page; the three shops of the visitor's busiest town, or the three
 * nearest once the phone is asked — only when tapped; a town's week only from twenty parcels. Nothing at all on an empty
 * network, which is what production is today.
 */
const shopIn = (town: string, country: string, n: number): TownPage => ({
  town,
  slug: town.toLowerCase(),
  country,
  shops: Array.from({ length: n }, (_, i) => ({ shopName: `${town} ${i}`, landmark: 'By the market', openState: 'open' as const })),
});
const PAGES: TownPage[] = [shopIn('Nairobi', 'KE', 3), shopIn('Kampala', 'UG', 2), shopIn('Kisumu', 'KE', 1), shopIn('Jinja', 'UG', 1)];
const LIVE: PlaceTown[] = [
  { town: 'Nairobi', slug: 'nairobi', country: 'KE', shops: 3, collected7d: 142 },
  { town: 'Kampala', slug: 'kampala', country: 'UG', shops: 2, collected7d: 31 },
  { town: 'Kisumu', slug: 'kisumu', country: 'KE', shops: 1 },
  { town: 'Jinja', slug: 'jinja', country: 'UG', shops: 1 },
];
const KAMPALA: NearShop[] = [
  { shopName: 'Mama Shop', landmark: 'Opposite the taxi park', town: 'Kampala', slug: 'kampala', country: 'UG', handle: 'mama-shop', location: { lat: 0.3136, lng: 32.5811 }, open: true, today: [['08:00', '18:00']], until: '18:00' },
  { shopName: 'Corner Shop', landmark: 'Behind the clinic', town: 'Kampala', slug: 'kampala', country: 'UG', location: { lat: 0.32, lng: 32.59 }, open: false, today: [['16:00', '20:00']], opens: { day: 'sat', at: '16:00', today: true } },
  { shopName: 'Late Shop', landmark: 'Main road', town: 'Kampala', slug: 'kampala', country: 'UG', open: false, today: null, opens: { day: 'mon', at: '09:00', today: false } },
  { shopName: 'Fourth Shop', landmark: 'Hill road', town: 'Kampala', slug: 'kampala', country: 'UG', open: true },
];

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.unstubAllGlobals();
});
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

describe('what it reads and how it orders it', () => {
  it('groups the towns by country, the country with most shops first, and in each the busiest town first', () => {
    expect(placesByCountry(placesFromPages(PAGES)).map((c) => [c.country, c.shops, c.towns.map((p) => p.slug)])).toEqual([
      ['KE', 4, ['nairobi', 'kisumu']],
      ['UG', 3, ['kampala', 'jinja']],
    ]);
    // A town with no shop is no place, and a list without its country (an older server) groups nothing.
    expect(placesFromPages([{ ...PAGES[0], shops: [] }])).toEqual([]);
    expect(placesByCountry([{ town: 'X', slug: 'x', country: '', shops: 2 }])).toEqual([]);
  });

  it('starts in the busiest town of the guessed country; a country with no shops falls to the busiest country', () => {
    const c = placesByCountry(LIVE);
    expect(startTown(c, 'UG')?.slug).toBe('kampala');
    expect(startTown(c, 'TZ')?.slug).toBe('nairobi');
    expect(startTown(c, undefined)?.slug).toBe('nairobi');
    expect(startTown([], 'KE')).toBeUndefined();
  });

  it('says only the weeks the server said (from twenty parcels), the busiest first', () => {
    expect(busiestWeeks(LIVE).map((w) => [w.slug, w.collected7d])).toEqual([
      ['nairobi', 142],
      ['kampala', 31],
    ]);
    expect(busiestWeeks(placesFromPages(PAGES))).toEqual([]);
    expect(TOWN_WEEK_MIN).toBe(20);
  });

  it('sends a position rounded to about a kilometre; the exact one only ranks the answer, on the phone', async () => {
    expect(roughly({ lat: 0.313649, lng: 32.581137 })).toEqual({ lat: 0.31, lng: 32.58 });
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    await fetchNear({ lat: 0.313649, lng: 32.581137 });
    await fetchNear({ town: 'kampala' });
    expect(asked[0]).toMatch(/\/v1\/sbg\/network\/near\?lat=0\.31&lng=32\.58$/);
    expect(asked[0]).not.toContain('313649');
    expect(asked[1]).toMatch(/\/v1\/sbg\/network\/near\?town=kampala$/);
    const ranked = rankedFrom({ lat: 0.3201, lng: 32.5901 }, KAMPALA);
    expect(ranked.map((s) => s.shopName)).toEqual(['Corner Shop', 'Mama Shop', 'Late Shop', 'Fourth Shop']);
    expect(ranked[0].km).toBeLessThan(0.1);
    expect(ranked[2]).not.toHaveProperty('km');
  });

  it('names a day in the reader’s language, from the browser — a week runs Sunday to Saturday', () => {
    // 2026-12-17 — one weekday name for every app (shared/shopWeek.ts weekDayName).
    expect(weekDayName('mon', undefined)).toBe('Monday');
    expect(weekDayName('sun', undefined)).toBe('Sunday');
    expect(weekDayName(6, 'nl')).toBe('zaterdag');
  });

  it('2026-12-17 — today in one line: one period from and to; a lunch break or a night past midnight as the week says them', () => {
    const at = (hm: string) => clockTime(hm, undefined);
    expect(todayLine([['08:00', '18:00']], undefined, t)).toBe(t('front.near.today', { from: at('08:00'), to: at('18:00') }));
    const lunch = todayLine([['08:00', '12:00'], ['13:00', '17:00']], undefined, t);
    expect(lunch.startsWith(t('front.near.todayHours', { hours: '' }).trim())).toBe(true);
    // Each period as the locale writes a range ("1:00 – 5:00 PM" shares its PM), both said.
    expect(lunch).toContain(spanSaid(['08:00', '12:00'], undefined));
    expect(lunch).toContain(spanSaid(['13:00', '17:00'], undefined));
    expect(todayLine([['18:00', '02:00']], undefined, t)).toBe(t('front.near.todayHours', { hours: t('shopWeek.nextDay', { from: at('18:00'), to: at('02:00') }) }));
    expect(todayLine(null, undefined, t)).toBe(t('front.near.notToday'));
  });
});

describe('where we are, as the page is built', () => {
  it('lists every town by country, each with its count of shops and a link to its page — and nothing near you yet', () => {
    const html = renderToString(<FrontNear towns={PAGES} />);
    expect(html).toContain(t('front.where.title'));
    expect(html).toContain('href="/towns/nairobi/"');
    expect(html).toContain('href="/towns/jinja/"');
    expect(html).toContain(t('front.where.shops', { n: 3 }));
    expect(html.indexOf('Kenya')).toBeLessThan(html.indexOf('Uganda'));
    // What only a browser knows — the shops near the visitor, the week's figures — is not in the finished page.
    expect(html).not.toContain(t('front.near.title'));
    expect(html).not.toContain('fr__activity');
  });

  it('on an empty network the front page shows nothing new: no heading, no box', () => {
    expect(renderToString(<FrontNear towns={[]} />)).toBe('');
    const page = renderToString(
      <PublicShell readAloud={() => ''}>
        <WelcomeScreen actions={{} as HomeActions} />
      </PublicShell>,
    );
    expect(page).not.toContain(t('front.where.title'));
    expect(page).not.toContain('id="near"');
    expect(page).not.toContain('id="where"');
  });

  it('keeps the finished markup while its code is fetched, and takes it over unchanged', async () => {
    const built = renderToString(<FrontNear towns={PAGES} />);
    host.innerHTML = built;
    const section = host.querySelector('#where');
    await act(async () =>
      hydrate(
        <Suspense fallback={null}>
          <FrontNearLazy towns={PAGES} near={async () => ({ data: { items: [] } }) as never} guess={async () => 'KE'} />
        </Suspense>,
        host,
      ),
    );
    // Suspended while its code comes: the towns stay on the screen, the very same nodes.
    expect(host.querySelector('#where')).toBe(section);
    await settle();
    await settle();
    expect(host.querySelector('#where')).toBe(section);
    expect(host.querySelectorAll('.fr__placelist a').length).toBe(4);
  });
});

describe('in the browser', () => {
  const draw = async (props: { townList?: PlaceTown[]; guess?: string; locate?: () => Promise<GeoPoint | null>; items?: NearShop[] | 'down' }) => {
    const asked: Array<{ town: string } | GeoPoint> = [];
    const near = async (at: { town: string } | GeoPoint) => {
      asked.push(at);
      if (props.items === 'down') return { error: { code: 'NETWORK', status: 0 } } as never;
      return { data: { items: props.items ?? KAMPALA } } as never;
    };
    await act(async () => render(<FrontNear towns={PAGES} townList={props.townList ?? LIVE} near={near} guess={async () => props.guess} locate={props.locate ?? (async () => null)} />, host));
    await settle();
    await settle();
    return asked;
  };

  it('opens on the busiest town of the guessed country and shows its three shops: open or when, today’s hours, the way there', async () => {
    const asked = await draw({ guess: 'UG' });
    expect(asked).toEqual([{ town: 'kampala' }]);
    expect(host.querySelector('#fr-near')!.textContent).toBe(t('front.near.title'));
    expect(host.querySelector('#near-town')!.textContent).toContain('Kampala');
    const rows = [...host.querySelectorAll('.fr__nearrow')];
    expect(rows.length).toBe(3);
    // 2026-12-17 — every time as the reader's locale writes one.
    const at = (hm: string) => clockTime(hm, undefined);
    expect(rows[0].textContent).toContain(t('front.near.openUntil', { time: at('18:00') }));
    expect(rows[0].textContent).toContain(t('front.near.today', { from: at('08:00'), to: at('18:00') }));
    expect(rows[0].querySelector('a[href="/@mama-shop"]')).not.toBeNull();
    expect(rows[1].textContent).toContain(t('front.near.opensToday', { time: at('16:00') }));
    expect(rows[2].textContent).toContain(t('front.near.opensOn', { day: 'Monday', time: at('09:00') }));
    expect(rows[2].textContent).toContain(t('front.near.notToday'));
    // Open or closed is said in words with its own mark; open is drawn heavier too — never a colour alone.
    expect(rows[0].querySelector('.fr__nearstate--open')).not.toBeNull();
    expect(rows[1].querySelector('.fr__nearstate--open')).toBeNull();
    // Directions where the shop has a pin, in the phone's maps; none where it has none.
    expect(withText(rows[0], 'a', t('front.near.directions'))!.getAttribute('href')).toBe('https://www.google.com/maps/dir/?api=1&destination=0.3136%2C32.5811');
    expect(withText(rows[2], 'a', t('front.near.directions'))).toBeUndefined();
    expect(withText(host, 'a', t('front.near.send'))!.getAttribute('href')).toBe('/send/');
    expect(withText(host, 'a', `${t('front.near.all', { n: 2, town: 'Kampala' })} →`)!.getAttribute('href')).toBe('/towns/kampala/');
  });

  it('a guess with no shops opens on the busiest country’s busiest town; another town is one sheet away', async () => {
    const asked = await draw({ guess: 'TZ' });
    expect(asked).toEqual([{ town: 'nairobi' }]);
    await tap(host.querySelector('#near-town'));
    const jinja = [...host.querySelectorAll('[role="option"]')].find((o) => o.textContent?.includes('Jinja'));
    await tap(jinja);
    expect(asked).toEqual([{ town: 'nairobi' }, { town: 'jinja' }]);
  });

  it('asks the phone only when tapped, and shows the nearest by its own exact position', async () => {
    const locate = vi.fn(async () => ({ lat: 0.3201, lng: 32.5901 }));
    const asked = await draw({ guess: 'UG', locate });
    expect(locate).not.toHaveBeenCalled();
    await tap(withText(host, 'button', t('front.near.here')));
    expect(locate).toHaveBeenCalledTimes(1);
    expect(asked[1]).toEqual({ lat: 0.3201, lng: 32.5901 });
    const rows = [...host.querySelectorAll('.fr__nearrow')];
    expect(rows[0].textContent).toContain('Corner Shop');
    expect(rows[0].textContent).toContain(t('front.near.away', { km: '0' }));
  });

  it('a phone that does not say where it is: asked to choose a town, and no position is made up', async () => {
    const asked = await draw({ guess: 'UG', locate: async () => null });
    await tap(withText(host, 'button', t('front.near.here')));
    expect(host.textContent).toContain(t('front.near.hereNone'));
    expect(asked).toEqual([{ town: 'kampala' }]);
  });

  it('nothing within reach: says so, with how far it looked', async () => {
    await draw({ guess: 'UG', locate: async () => ({ lat: 52.37, lng: 4.9 }), items: [] });
    await tap(withText(host, 'button', t('front.near.here')));
    expect(host.textContent).toContain(t('front.near.noneNear', { km: NEAR_KM }));
  });

  it('shows each town’s week on its line, and the busiest weeks as a strip, with why a town may have none', async () => {
    await draw({ guess: 'KE' });
    const strip = host.querySelector('.fr__activity')!;
    expect(strip.getAttribute('aria-label')).toBe(t('front.where.activity'));
    expect([...strip.querySelectorAll('li')].map((li) => li.textContent)).toEqual([t('front.where.activityLine', { n: 142, town: 'Nairobi' }), t('front.where.activityLine', { n: 31, town: 'Kampala' })]);
    const nairobi = withText(host, '.fr__placelist a', 'Nairobi')!.closest('li')!;
    expect(nairobi.textContent).toContain(t('front.where.week', { n: 142 }));
    const kisumu = withText(host, '.fr__placelist a', 'Kisumu')!.closest('li')!;
    // Below twenty, nothing is said: its count of shops only.
    expect(kisumu.querySelectorAll('span').length).toBe(1);
    expect(host.textContent).toContain(t('front.where.weekNote', { min: 20 }));
  });

  it('no week anywhere: no strip and no note', async () => {
    await draw({ guess: 'KE', townList: LIVE.map(({ collected7d: _drop, ...p }) => p) });
    expect(host.querySelector('.fr__activity')).toBeNull();
    expect(host.textContent).not.toContain(t('front.where.weekNote', { min: 20 }));
  });

  it('2026-12-17 — each shop’s whole week folded under “Opening hours”, Sunday first; a shop that set no hours says none', async () => {
    const week: NearShop['week'] = [[], [['08:00', '18:00']], [['08:00', '12:00'], ['13:00', '18:00']], [['08:00', '18:00']], [['08:00', '18:00']], [['08:00', '18:00']], []];
    await draw({ guess: 'UG', items: [{ ...KAMPALA[0], week, clock: 'Africa/Kampala', closedDays: [{ from: '2099-01-01', to: '2099-01-02' }] }, KAMPALA[1], KAMPALA[2]] });
    const rows = [...host.querySelectorAll('.fr__nearrow')];
    const fold = rows[0].querySelector('details')!;
    expect(fold.querySelector('summary')!.textContent).toBe(t('shopWeek.title'));
    const days = [...fold.querySelectorAll('[role="listitem"]')];
    expect(days.map((d) => d.querySelector('span')!.textContent!.split(' · ')[0])).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    expect(days[0].querySelector('b')!.textContent).toBe(t('shopWeek.closed'));
    expect(days.filter((d) => d.getAttribute('aria-current') === 'date').length).toBe(1);
    // A closure far beyond a fortnight is not said beside the week.
    expect(fold.querySelector('.hint')).toBeNull();
    expect(rows[1].querySelector('details')).toBeNull();
  });

  it('the shops cannot be read: says so, and invents none', async () => {
    await draw({ guess: 'UG', items: 'down' });
    expect(host.textContent).toContain(t('front.near.unreachable'));
    expect(host.querySelectorAll('.fr__nearrow').length).toBe(0);
  });
});

describe('on the page', () => {
  const src = readFileSync('src/apps/home/screens/WelcomeScreen.tsx', 'utf8');

  it('is fetched lazily, after the network’s figures and before the journey, only where a shop trades', () => {
    expect(src).not.toMatch(/from '\.\/FrontNear'/);
    expect(readFileSync('src/apps/home/lazyScreens.ts', 'utf8')).toMatch(/FrontNearLazy = screen\(\(\) => import\('\.\/screens\/FrontNear'\)/);
    expect(src).toMatch(/\{builtTowns\.length \|\| \(pulse && pulse\.shops > 0\) \? \(\s*<Suspense fallback=\{null\}>\s*<FrontNear towns=\{builtTowns\} townList=\{pulse\?\.townList\} \/>/);
    const at = src.indexOf('<FrontNear ');
    expect(at).toBeGreaterThan(src.indexOf('<Proof pulse'));
    expect(at).toBeLessThan(src.indexOf('<Journey />'));
  });

  it('the build brings it in before it draws, so the towns are in the finished page', () => {
    expect(readFileSync('src/apps/home/prerender.tsx', 'utf8')).toMatch(/await loadFrontNear\(\);\r?\n\s*const url = data\.url/);
  });

  it('carries its own words and look with it', () => {
    const own = readFileSync('src/apps/home/screens/FrontNear.tsx', 'utf8');
    expect(own).toMatch(/\naddEnglish\(enNear\);/);
    expect(own).toContain("import '../near.css';");
  });

  it('the built list is styled by the page’s own sheet, before the block’s sheet arrives', () => {
    const page = readFileSync('src/apps/home/public.css', 'utf8');
    const own = readFileSync('src/apps/home/near.css', 'utf8');
    for (const rule of ['.fr__places {', '.fr__placec {', '.fr__placelist {', '.fr__placelist a {']) {
      expect(page).toContain(rule);
      expect(own).not.toContain(rule);
    }
  });
});
