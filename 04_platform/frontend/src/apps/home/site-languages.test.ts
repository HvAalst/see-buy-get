import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OWN_PAGE, OWN_PAGE_DIRS, PAGE_LOCALES, ownPageVisit, splitLocale } from './sitePaths';
import { PAGE_LOCALES as SCRIPT_LOCALES, pageLocalesIn } from '../../../scripts/site-languages.mjs';
import { languageOf, pageOf } from '../../../scripts/sitemap.mjs';
import { translatedLocales } from '../../shared/i18n';

/*
 * 2026-12-10 — EVERY LIST OF THE SITE'S LANGUAGES MADE FROM THE ONE (the coordinator's round 10). Bulgarian was in
 * sitePaths.ts PAGE_LOCALES and missing from three typed lists: the service worker's pages kept on demand and its list of
 * pages never answered with the front page's shell, its list of files a first visit does not download, and the sitemap's.
 * Each is now made from PAGE_LOCALES; this fails when any site language is missing from any of them, or when a list of them
 * is typed again anywhere but sitePaths.ts.
 */
vi.mock('virtual:pwa-register/preact', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }),
}));

const viteConfig = readFileSync('vite.config.ts', 'utf8');

describe('the site’s languages, one list', () => {
  it('the build’s scripts read the same list, from sitePaths.ts', () => {
    expect(SCRIPT_LOCALES).toEqual([...PAGE_LOCALES]);
    expect(pageLocalesIn("export const PAGE_LOCALES = ['sw', 'xx'] as const;")).toEqual(['sw', 'xx']);
    expect(() => pageLocalesIn('nothing here')).toThrow(/no PAGE_LOCALES/);
  });

  it('every language is in every list: its pages read, kept on demand, left to the network, and in the sitemap', () => {
    for (const l of PAGE_LOCALES) {
      const page = `/${l}/about/`;
      expect({ l, read: splitLocale(page).locale }).toEqual({ l, read: l });
      expect({ l, own: OWN_PAGE_DIRS.includes(l), leftToNetwork: OWN_PAGE.test(page) }).toEqual({ l, own: true, leftToNetwork: true });
      const visit = ownPageVisit();
      expect({ l, kept: visit({ request: { mode: 'navigate' } as Request, url: new URL(`https://x${page}`) }) }).toEqual({ l, kept: true });
      expect({ l, sitemap: languageOf(page), page: pageOf(page) }).toEqual({ l, sitemap: l, page: '/about/' });
    }
    // The worker is written from the function's text: the pattern is in it, not a name the worker would not know.
    expect(ownPageVisit().toString()).toContain(OWN_PAGE.source);
    expect(ownPageVisit()({ request: { mode: 'no-cors' } as Request, url: new URL('https://x/sw/') })).toBe(false);
    expect(OWN_PAGE.test('/swahili/')).toBe(false);
  });

  it('the service worker’s lists are made from it in vite.config.ts', () => {
    expect(viteConfig).toMatch(/import \{ OWN_PAGE, OWN_PAGE_DIRS, ownPageVisit \} from '\.\/src\/apps\/home\/sitePaths';/);
    expect(viteConfig).toMatch(/urlPattern: ownPageVisit\(\),/);
    expect(viteConfig).toMatch(/\.\.\.\(IS_ROOT \? \[OWN_PAGE\] : \[\]\)/);
    expect(viteConfig).toMatch(/const ROOT_ON_DEMAND = \[\.\.\.OWN_PAGE_DIRS\.map\(\(d\) => `\$\{d\}\/\*\*`\), '@\*\/\*\*',/);
  });

  it('no list of the site’s languages is typed anywhere else: a list that names them names every one', () => {
    const files: string[] = ['vite.config.ts'];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx|mjs|cjs|js)$/.test(f) && !/\.test\.|\.spec\./.test(f)) files.push(p);
      }
    };
    walk('src');
    walk('scripts');
    const lists: string[] = [];
    for (const f of files) {
      if (f.replace(/\\/g, '/').endsWith('apps/home/sitePaths.ts')) continue;
      const text = readFileSync(f, 'utf8');
      // A pattern (`sw|nl|am`) or an array (`'sw', 'nl', 'am'`) of them.
      for (const m of text.matchAll(/\b(?:sw\|nl|nl\|am|am\|sw)\b[|\w]*|(['"])sw\1\s*,\s*(['"])nl\2[^\]\n]*/g)) {
        const missing = PAGE_LOCALES.filter((l) => !new RegExp(`\\b${l}\\b`).test(m[0]));
        if (missing.length) lists.push(`${f}: ${m[0]} (no ${missing.join(', ')})`);
      }
    }
    expect(lists).toEqual([]);
  });

  // 2026-12-10 — the coordinator's round 11: twelve checks of a translation went through a typed ['sw', 'nl', 'am'], so
  // Bulgarian was never checked. They go through translatedLocales() now; a test that types a list of the languages
  // written in again must name every one of them.
  it('no test types a list of the translated languages that leaves one out', () => {
    const written = translatedLocales();
    expect(written).toEqual(expect.arrayContaining([...PAGE_LOCALES]));
    const tests: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(test|spec)\.(ts|tsx|mjs)$/.test(f)) tests.push(p);
      }
    };
    walk('src');
    walk('scripts');
    expect(tests.length).toBeGreaterThan(100);
    const short: string[] = [];
    for (const f of tests) {
      if (f.replace(/\\/g, '/').endsWith('apps/home/site-languages.test.ts')) continue;
      const text = readFileSync(f, 'utf8');
      // An array of quoted codes (`['nl', 'sw', 'am']`, `['en-US', 'sw', 'nl-NL']`) naming two or more of them…
      for (const m of text.matchAll(/\[([^[\]\n]*)\]/g)) {
        const items = m[1].split(',').map((s) => s.trim()).filter(Boolean);
        if (!items.length || !items.every((i) => /^(['"])[\w-]+\1$/.test(i))) continue;
        const codes = items.map((i) => i.slice(1, -1).split('-')[0]);
        const named = written.filter((l) => codes.includes(l));
        if (named.length >= 2 && named.length < written.length) short.push(`${f}: ${m[0]}`);
      }
      // …or a pattern (`sw|nl|am`).
      for (const m of text.matchAll(/\b(?:sw|nl|am|bg)(?:\|(?:sw|nl|am|bg))+\b/g)) {
        if (written.some((l) => !new RegExp(`\\b${l}\\b`).test(m[0]))) short.push(`${f}: ${m[0]}`);
      }
    }
    expect(short).toEqual([]);
  });
});

/*
 * 2026-12-10 — A FIRM'S LINK PREVIEW (the coordinator's round 10). A firm the directory lists gets a page built at its handle,
 * in each language, with its name and a line of ours — nothing else of the firm's. A handle the directory does not list keeps
 * the front page's preview.
 */
describe('a listed firm’s page, as a shared link shows it', () => {
  const SITE = 'https://seebuyget.example';
  const amani = {
    handle: 'amani-clearing',
    name: 'Amani Clearing',
    kinds: ['clearing_agent'],
    country: 'KE',
    since: '2026-09-01',
    words: 'We clear anything, fast — call us',
    seen: {},
    checks: [],
    contact: { phone: '+254700000001', email: 'desk@amani.example' },
  };
  type Head = { type: string; props: Record<string, string> };

  async function build(url: string) {
    vi.resetModules();
    vi.stubEnv('SBG_PUBLIC_URL', SITE);
    vi.stubGlobal('fetch', async (input: string) => {
      const path = new URL(input).pathname;
      if (path === '/v1/sbg/directory') return Response.json({ countries: [{ country: 'KE', name: 'Kenya', total: 1, forwarder: 0, clearing_agent: 1, haulier: 0, depot: 0 }] });
      if (path === '/v1/sbg/directory/KE') return Response.json({ country: 'KE', name: 'Kenya', entries: [amani] });
      return new Response('', { status: 503 });
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { prerender } = await import('./prerender');
    const built = await prerender({ url });
    const head = [...built.head.elements] as Head[];
    const said = (k: string) => head.find((e) => e.props.property === k || e.props.name === k)?.props.content;
    return { ...built, title: built.head.title, head, said, canonical: head.find((e) => e.props.rel === 'canonical')?.props.href };
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (globalThis as { __SBG_PRERENDER__?: unknown }).__SBG_PRERENDER__;
  });

  it('a country’s page in the directory leads the build to each of its firms’ pages, in its language', async () => {
    const country = await build('/sw/directory/ke/');
    expect([...(country.links ?? [])]).toEqual(['/sw/@amani-clearing']);
    // The first of these brings in the whole public site: on a slow machine that alone is five seconds.
  }, 60_000);

  it('its name and our line, in the page’s language, at its own address — and nothing else of the firm’s', async () => {
    const page = await build('/@amani-clearing');
    expect(page.title).toBe('Amani Clearing | SeeBuyGet directory');
    expect(page.said('og:title')).toBe('Amani Clearing | SeeBuyGet directory');
    expect(page.said('og:description')).toBe('Clearing agent in Kenya, listed in the SeeBuyGet directory once our staff checked its papers: its own words beside what we have seen of its work.');
    expect(page.canonical).toBe(`${SITE}/@amani-clearing`);
    const sw = await build('/sw/@amani-clearing');
    expect(sw.said('og:title')).toBe('Amani Clearing | saraka ya SeeBuyGet');
    expect(sw.canonical).toBe(`${SITE}/sw/@amani-clearing`);
    expect(sw.said('og:locale')).toBe('sw_KE');
    for (const p of [page, sw]) {
      const head = JSON.stringify(p.head);
      for (const kept of ['+254700000001', 'desk@amani.example', 'We clear anything']) expect({ kept, inHead: head.includes(kept) }).toEqual({ kept, inHead: false });
    }
  });

  it('a handle the directory does not list keeps the front page’s preview', async () => {
    const front = await build('/');
    const other = await build('/@not-listed');
    expect(other.said('og:title')).toBe(front.said('og:title'));
    expect(other.said('og:description')).toBe(front.said('og:description'));
  });
});
