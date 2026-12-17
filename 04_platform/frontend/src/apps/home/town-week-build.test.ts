import { afterEach, describe, expect, it, vi } from 'vitest';
import { closureDaysSaid, openingHoursLd } from '../../shared/shopWeek';

/*
 * 2026-12-17 — A SHOP'S WHOLE WEEK ON A TOWN PAGE (the owner: "Fix the opening hours"). Each shop's week folded under it, in the
 * finished page a search engine reads, with schema.org's opening hours on each store (only from hours it set); today is marked
 * only in the browser, on the shop's clock. Never in the first download: its code is fetched as the page is taken over.
 */
vi.mock('virtual:pwa-register/preact', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }),
}));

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
type Head = { type: string; props: Record<string, string> };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function built(slug: string) {
  vi.resetModules();
  vi.stubEnv('SBG_PUBLIC_URL', 'https://seebuyget.example');
  vi.stubGlobal('fetch', async (url: string) => (String(url).endsWith('/v1/sbg/network/towns') ? new Response(JSON.stringify({ items: TOWNS }), { status: 200 }) : new Response('', { status: 503 })));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { prerender } = await import('./prerender');
  return prerender({ url: `/towns/${slug}/` });
}

describe('a town page, as the build writes it', () => {
  it('folds each shop’s whole week under it, Sunday first, with its clock and its closure — and no today', async () => {
    const page = await built('nairobi');
    const html = page.html;
    expect(html).toContain('<summary');
    expect(html).toContain('Opening hours');
    for (const day of ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']) expect(html).toContain(day);
    expect(html.indexOf('Sunday')).toBeLessThan(html.indexOf('Monday'));
    expect(html).toContain('Times in East Africa Time');
    // The dates as the reader's locale writes a range (the build's English reads as the machine's own region).
    expect(html).toContain(`Closed ${closureDaysSaid({ from: '2026-12-24', to: '2026-12-26' }, undefined)}`);
    expect(html).not.toContain('Today');
    // One fold: the shop that set no hours says nothing of them.
    expect(html.split('<details').length - 1).toBe(1);
  });

  it('says each store’s hours as schema.org reads them, only from hours it set', async () => {
    const page = await built('nairobi');
    const ld = JSON.parse([...page.head.elements].find((e: Head) => e.props.type === 'application/ld+json')!.props.children) as { itemListElement: Array<{ item: Record<string, unknown> }> };
    const [mama, pwani] = ld.itemListElement.map((x) => x.item);
    expect(mama.openingHoursSpecification).toEqual([
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['https://schema.org/Monday', 'https://schema.org/Wednesday', 'https://schema.org/Thursday', 'https://schema.org/Friday'], opens: '08:00', closes: '18:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['https://schema.org/Tuesday'], opens: '08:00', closes: '12:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['https://schema.org/Tuesday'], opens: '13:00', closes: '18:00' },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: ['https://schema.org/Saturday'], opens: '09:00', closes: '13:00' },
    ]);
    expect(mama.specialOpeningHoursSpecification).toEqual([{ '@type': 'OpeningHoursSpecification', opens: '00:00', closes: '00:00', validFrom: '2026-12-24', validThrough: '2026-12-26' }]);
    expect(pwani).not.toHaveProperty('openingHoursSpecification');
    expect(openingHoursLd({})).toEqual({});
  });
});
