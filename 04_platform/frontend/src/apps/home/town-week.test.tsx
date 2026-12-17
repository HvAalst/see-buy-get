// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * 2026-12-17 — A SHOP'S WHOLE WEEK ON A TOWN PAGE (the owner: "Fix the opening hours"). Each shop's week folded under it, in the
 * finished page a search engine reads, with schema.org's opening hours on each store (only from hours it set); today is marked
 * only in the browser, on the shop's clock. Never in the first download: its code is fetched as the page is taken over.
 */
const WEEK = [[], [['08:00', '18:00']], [['08:00', '12:00'], ['13:00', '18:00']], [['08:00', '18:00']], [['08:00', '18:00']], [['08:00', '18:00']], [['09:00', '13:00']]];
const TOWNS = [
  {
    town: 'Nairobi',
    slug: 'nairobi',
    country: 'KE',
    shops: [
      { shopName: 'Mama Pima', landmark: 'By the market', openState: 'open', week: WEEK, clock: 'Africa/Nairobi', closedDays: [{ from: '2026-12-24', to: '2026-12-26' }] },
      { shopName: 'Pwani Duka', landmark: 'Old town', openState: 'open' },
    ],
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a town page, in the browser', () => {
  it('the town page, with its weeks, is fetched lazily — never in the first download — and the build brings it in before it draws', () => {
    // Nothing of the first download names it: the app takes it through lazyScreens.ts, the price quote its price from townPrice.ts.
    const app = readFileSync('src/apps/home/app.tsx', 'utf8');
    expect(app).not.toMatch(/from '\.\/screens\/TownScreen'/);
    expect(app).toContain('const Town = townBuilt() ?? TownLazy;');
    expect(readFileSync('src/apps/home/screens/PriceQuote.tsx', 'utf8')).not.toMatch(/from '\.\/TownScreen'/);
    expect(readFileSync('src/apps/home/lazyScreens.ts', 'utf8')).toMatch(/TownLazy = screen\(\(\) => import\('\.\/screens\/TownScreen'\)/);
    expect(readFileSync('src/apps/home/prerender.tsx', 'utf8')).toMatch(/await loadTown\(\);/);
    // The shared parts' index does not carry it (its words would ride into every page that imports the index).
    expect(readFileSync('src/shared/ui/index.ts', 'utf8')).not.toContain('ShopWeek');
  });

  it('marks today on the shop’s clock once the page is the browser’s', async () => {
    vi.resetModules();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ items: TOWNS }), { status: 200 }));
    document.body.innerHTML = `<script type="application/json" id="prerender-data">${JSON.stringify({ towns: TOWNS })}</script><div id="host"></div>`;
    await import('./english');
    const { render } = await import('preact');
    const { act } = await import('preact/test-utils');
    const { TownScreen } = await import('./screens/TownScreen');
    const host = document.getElementById('host')!;
    await act(async () => render(<TownScreen slug="nairobi" />, host));
    for (let i = 0; i < 6; i += 1) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    const rows = [...host.querySelectorAll('details [role="listitem"]')];
    expect(rows.length).toBe(7);
    expect(rows.filter((r) => r.getAttribute('aria-current') === 'date').length).toBe(1);
    expect(host.textContent).toContain('Today');
    await act(async () => render(null, host));
  });
});
