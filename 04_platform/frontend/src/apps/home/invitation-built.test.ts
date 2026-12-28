import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';

/*
 * 2026-12-28 — THE PAGE OF AN INVITATION TO A CONTRACT, AS THE BUILD WRITES IT: one page for every invitation. What a chat shows of its link
 * is read from here, so it says that it is an invitation and never whose; and a search engine is told to leave it alone.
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
  it('is kept out of search engines and the sitemap, names nobody, and shows its own picture in a chat', async () => {
    vi.resetModules();
    vi.stubEnv('SBG_PUBLIC_URL', 'https://seebuyget.example');
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { prerender, INVITATION_IMAGE } = await import('./prerender');
    const built = await prerender({ url: '/invitation/' });
    const metas = ([...built.head.elements] as Array<{ type: string; props: Record<string, string> }>).filter((e) => e.type === 'meta');
    const said = (key: string) => metas.filter((e) => e.props.name === key || e.props.property === key).map((e) => e.props.content);
    expect(said('robots')).toEqual(['noindex']);
    expect(said('og:image')).toEqual([`https://seebuyget.example${INVITATION_IMAGE.path}`]);
    expect(said('og:title')).toEqual([t('home.invitation.metaTitle')]);
    expect(built.html).toContain(t('home.invitation.reading'));
    const png = readFileSync(join('src/apps/home/public', INVITATION_IMAGE.path));
    const size = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect([size.getUint32(16), size.getUint32(20), png.length < 300 * 1024]).toEqual([1200, 630, true]);
    expect(readFileSync('scripts/seo-files.mjs', 'utf8')).toContain('invitation');
  });
});
