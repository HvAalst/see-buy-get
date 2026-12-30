import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';

/*
 * 2026-12-30 — THE PAGE OF AN ORDER LINK, AS THE BUILD WRITES IT: one page for every link, with no goods, no seller and no price in it, as those
 * come only once a phone reads its own address. A search engine is told to leave it alone, and the sitemap leaves it out.
 */
vi.mock('virtual:pwa-register/preact', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (globalThis as { __SBG_PRERENDER__?: unknown }).__SBG_PRERENDER__;
});

describe('the page as it is built', () => {
  it('is kept out of search engines and the sitemap, and holds nothing of a link or of the example', async () => {
    vi.resetModules();
    vi.stubEnv('SBG_PUBLIC_URL', 'https://seebuyget.example');
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { prerender } = await import('./prerender');
    const built = await prerender({ url: '/order/' });
    const metas = ([...built.head.elements] as Array<{ type: string; props: Record<string, string> }>).filter((e) => e.type === 'meta');
    const said = (key: string) => metas.filter((e) => e.props.name === key || e.props.property === key).map((e) => e.props.content);
    expect(said('robots')).toEqual(['noindex']);
    expect(said('og:title')).toEqual([t('order.metaTitle')]);
    expect(built.html).toContain(t('order.reading'));
    expect(built.html).not.toContain(t('order.example.what'));
    expect(readFileSync('scripts/seo-files.mjs', 'utf8')).toContain('legal-advice|order');
    expect(readFileSync('vite.config.ts', 'utf8')).toContain("'assets/OrderScreen-*'");
  });
});
