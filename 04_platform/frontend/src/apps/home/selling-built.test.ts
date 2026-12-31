import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { landedOn } from '../../shared/visits';
import { hasLanguages, OWN_PAGE } from './sitePaths';

/*
 * 2026-12-31 — OUR PAGE ABOUT SELLING, AS THE BUILD WRITES IT (/store/ and in each language): whole, for whoever reads it without running it, with
 * its three questions as ones a machine can read; and with no code to sign in with, which is asked for by the browser that shows it.
 */
vi.mock('virtual:pwa-register/preact', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }),
}));
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('SBG_PUBLIC_URL', 'https://seebuyget.example');
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (globalThis as { __SBG_PRERENDER__?: unknown }).__SBG_PRERENDER__;
});

type El = { type: string; props: Record<string, string> };
const build = async (url: string) => {
  const { prerender } = await import('./prerender');
  const { t } = await import('../../shared/i18n');
  const built = await prerender({ url });
  const els = [...built.head.elements] as El[];
  const said = (key: string) => els.filter((e) => e.type === 'meta' && (e.props.name === key || e.props.property === key)).map((e) => e.props.content);
  return { built, els, said, t };
};

describe('the page as it is built', () => {
  it('holds the whole story and the questions, is for search engines, and asks for no code', async () => {
    const { built, els, said, t } = await build('/store/');
    expect(said('robots')).toEqual([]);
    expect(said('og:title')).toEqual([t('selling.metaTitle')]);
    for (const k of ['selling.title', 'selling.chat.look', 'selling.goods.exampleNote', 'selling.ask.a2'] as const) expect(built.html, k).toContain(t(k));
    expect(built.html).not.toMatch(/class="qr/);
    const ld = els.filter((e) => e.type === 'script').map((e) => JSON.parse(e.props.children!) as { '@type': string; mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }> });
    expect(ld).toHaveLength(1);
    expect(ld[0]!['@type']).toBe('FAQPage');
    expect(ld[0]!.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual([1, 2, 3].map((n) => [t(`selling.ask.q${n}` as never), t(`selling.ask.a${n}` as never)]));
    // The canonical address ends in a slash, and every language is named.
    expect(els.some((e) => e.type === 'link' && e.props.rel === 'canonical' && e.props.href === 'https://seebuyget.example/store/')).toBe(true);
    expect(els.filter((e) => e.type === 'link' && e.props.hreflang).map((e) => e.props.hreflang)).toEqual(expect.arrayContaining(['en', 'sw', 'nl', 'am', 'bg', 'fr', 'ar']));
  });

  it('is built in Dutch with Dutch money, and links to pages in Dutch', async () => {
    const { built } = await build('/nl/store/');
    expect(built.html).toContain('Hana verkoopt in chats');
    expect(built.html).toMatch(/€\s?35/);
    expect(built.html).toContain('href="/nl/order/?example=NL"');
    expect(built.html).toContain('href="/nl/@hana-fashion/EXAMP-LENL1"');
  });

  it('is linked from the front page of each language, so the build makes it', async () => {
    expect((await build('/')).built.links!.has('/store/')).toBe(true);
    expect((await build('/ar/')).built.links!.has('/ar/store/')).toBe(true);
  });

  it('is a page of its own everywhere an address is read', () => {
    expect([hasLanguages('/store/'), hasLanguages('/store'), OWN_PAGE.test('/store/'), OWN_PAGE.test('/store')]).toEqual([true, true, true, true]);
    expect([landedOn('/store/'), landedOn('/store')]).toEqual(['about', 'about']);
    expect(readFileSync('vite.config.ts', 'utf8')).toContain("'assets/SellingScreen-*'");
    expect(readFileSync('scripts/seo-files.mjs', 'utf8')).not.toMatch(/\(invitation[^)]*store/);
  });
});
