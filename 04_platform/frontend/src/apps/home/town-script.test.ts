import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeTownDirs } from '../../../scripts/iri-dirs.mjs';
import { sitemapXml } from '../../../scripts/sitemap.mjs';
import { townSlugFromPath } from './prerendered';
import { hasLanguages, keepLanguage } from './sitePaths';
import { t } from '../../shared/i18n';

/*
 * 2026-12-17 — A TOWN'S PAGE IN ITS OWN SCRIPT (the coordinator: "town addresses keep letters and digits of every script"). A town
 * written in Amharic had an empty address and no page. Now its address is its own (`/towns/አዲስ-አበባ/`), percent-encoded on the wire,
 * as internationalised addresses are: found from the address bar and the build's route alike, built into a folder of its own name
 * so the web server finds it, and written encoded where a standard asks for it (the sitemap). A town with no address has no page.
 */
vi.mock('virtual:pwa-register/preact', () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }),
}));

const SITE = 'https://seebuyget.example';
const ADDIS = 'አዲስ-አበባ';
const WIRE = encodeURIComponent(ADDIS);

describe('a town page’s address', () => {
  it('is read from the address bar (encoded) and from the build’s own route alike', () => {
    expect(townSlugFromPath(`/towns/${WIRE}/`)).toBe(ADDIS);
    expect(townSlugFromPath(`/towns/${ADDIS}/`)).toBe(ADDIS);
    expect(townSlugFromPath('/towns/nairobi/')).toBe('nairobi');
    expect(townSlugFromPath('/towns/nairobi')).toBe('nairobi');
    for (const no of ['/towns//', '/towns/', '/towns/Nairobi/', '/towns/%E1%8A/', '/towns/a/b/', '/towns/dar%20es%20salaam/']) expect([no, townSlugFromPath(no)]).toEqual([no, null]);
  });

  it('is a page in every language, and a link to it keeps the reader’s language', () => {
    expect(hasLanguages(`/towns/${ADDIS}/`)).toBe(true);
    expect(hasLanguages(`/towns/${WIRE}/`)).toBe(true);
    expect(keepLanguage(`/towns/${ADDIS}/`, '/am/')).toBe(`/am/towns/${ADDIS}/`);
  });

  it('is written percent-encoded in the sitemap, its own page and its other languages alike', () => {
    const pages = ['/', `/towns/${ADDIS}/`, `/am/towns/${ADDIS}/`];
    const xml = sitemapXml(pages, Object.fromEntries(pages.map((p) => [p, { date: '2026-12-17' }])), SITE);
    expect(xml).toContain(`<loc>${SITE}/towns/${WIRE}/</loc>`);
    expect(xml).toContain(`<loc>${SITE}/am/towns/${WIRE}/</loc>`);
    expect(xml).toContain(`hreflang="am" href="${SITE}/am/towns/${WIRE}/"`);
    expect(xml).toContain(`hreflang="x-default" href="${SITE}/towns/${WIRE}/"`);
    // Not one letter of the town's script is left raw in it.
    expect(xml).not.toMatch(/[ሀ-፿]/);
  });

  it('its folder gets its own name after the build, so the web server finds the page the browser asks for', () => {
    const dist = mkdtempSync(join(tmpdir(), 'iri-'));
    try {
      for (const dir of [join(dist, 'towns', WIRE), join(dist, 'am', 'towns', WIRE), join(dist, 'towns', 'nairobi'), join(dist, 'help', WIRE)]) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'index.html'), '<h1>x</h1>');
      }
      expect(decodeTownDirs(dist)).toHaveLength(2);
      expect(existsSync(join(dist, 'towns', ADDIS, 'index.html'))).toBe(true);
      expect(existsSync(join(dist, 'am', 'towns', ADDIS, 'index.html'))).toBe(true);
      expect(existsSync(join(dist, 'towns', WIRE))).toBe(false);
      expect(existsSync(join(dist, 'towns', 'nairobi', 'index.html'))).toBe(true);
      // Only town folders: anything else is left as the build wrote it.
      expect(existsSync(join(dist, 'help', WIRE))).toBe(true);
      // Built again: the new page replaces the old.
      mkdirSync(join(dist, 'towns', WIRE));
      writeFileSync(join(dist, 'towns', WIRE, 'index.html'), '<h1>new</h1>');
      expect(decodeTownDirs(dist)).toHaveLength(1);
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  });
});

describe('the build, with a town in Amharic and one with no address', () => {
  const TOWNS = [
    { town: 'አዲስ አበባ', slug: ADDIS, country: 'ET', shops: [{ shopName: 'ሱቅ አንድ', landmark: 'Piassa', openState: 'open' }] },
    { town: '— ! —', slug: '', country: 'ET', shops: [{ shopName: 'Odd', landmark: 'x', openState: 'open' }] },
  ];
  type Head = { type: string; props: Record<string, string> };
  async function build(url: string) {
    vi.resetModules();
    vi.stubEnv('SBG_PUBLIC_URL', SITE);
    vi.stubGlobal('fetch', async (input: string) => {
      const u = String(input);
      if (u.endsWith('/v1/sbg/network/towns')) return new Response(JSON.stringify({ items: TOWNS }), { status: 200 });
      if (u.endsWith('/v1/sbg/network/prices')) return new Response(JSON.stringify({ items: [] }), { status: 200 });
      return new Response('', { status: 503 });
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { prerender } = await import('./prerender');
    return prerender({ url });
  }
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (globalThis as { __SBG_PRERENDER__?: unknown }).__SBG_PRERENDER__;
  });

  it('the front page leads to the Amharic town’s page, and to no page at /towns//', async () => {
    const front = await build('/');
    const links = [...(front.links ?? [])];
    expect(links).toContain(`/towns/${ADDIS}`);
    expect(links.filter((l: string) => l.startsWith('/towns/') && !l.slice('/towns/'.length))).toEqual([]);
  });

  it('builds the Amharic town’s page from the route the build gives it (encoded), canonical encoded', async () => {
    const page = await build(`/towns/${WIRE}`);
    expect(page.html).toContain('Parcel shops in አዲስ አበባ');
    const head = [...page.head.elements] as Head[];
    expect(head.find((e) => e.props.rel === 'canonical')?.props.href).toBe(`${SITE}/towns/${WIRE}/`);
  });
});

/* 2026-12-17 — border towns: Busia in Kenya and Busia in Uganda, each named with its country (shared/townSlug.ts townCalled). */
const BUSIA_KE = { town: 'Busia', slug: 'busia-ke', country: 'KE' };
const BUSIA_UG = { town: 'Busia', slug: 'busia-ug', country: 'UG' };
const KISUMU = { town: 'Kisumu', slug: 'kisumu', country: 'KE' };
describe('the build, with Busia in Kenya and Busia in Uganda', () => {
  const shop = (name: string) => ({ shopName: name, landmark: 'Border road', openState: 'open' });
  const TOWNS = [
    { ...BUSIA_KE, shops: [shop('Duka One'), shop('Duka Two')] },
    { ...BUSIA_UG, shops: [shop('Dduuka One')] },
    { ...KISUMU, shops: [shop('Lake Shop')] },
  ];
  const PRICES = [{ ...BUSIA_KE, currency: 'KES', to: [{ slug: 'kisumu', town: 'Kisumu', from: { S: 300 } }] }];
  type Head = { type: string; props: Record<string, string> };
  async function build(url: string) {
    vi.resetModules();
    vi.stubEnv('SBG_PUBLIC_URL', SITE);
    vi.stubGlobal('fetch', async (input: string) => {
      const u = String(input);
      if (u.endsWith('/v1/sbg/network/towns')) return new Response(JSON.stringify({ items: TOWNS }), { status: 200 });
      if (u.endsWith('/v1/sbg/network/prices')) return new Response(JSON.stringify({ items: PRICES }), { status: 200 });
      return new Response('', { status: 503 });
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { prerender } = await import('./prerender');
    return prerender({ url });
  }
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (globalThis as { __SBG_PRERENDER__?: unknown }).__SBG_PRERENDER__;
  });

  it('each Busia page says its country in its title, og:title and heading; Kisumu’s says its name alone', async () => {
    for (const [url, called] of [
      ['/towns/busia-ke', 'Busia, Kenya'],
      ['/towns/busia-ug', 'Busia, Uganda'],
      ['/towns/kisumu', 'Kisumu'],
    ] as const) {
      const page = await build(url);
      const head = [...page.head.elements] as Head[];
      const title = t('home.town.metaTitle', { town: called });
      expect([url, page.head.title]).toEqual([url, title]);
      expect([url, head.find((e) => e.props.property === 'og:title')?.props.content]).toEqual([url, title]);
      expect(page.html).toContain(`>${t('home.town.title', { town: called })}</h1>`);
    }
    const kisumu = await build('/towns/kisumu');
    expect(kisumu.html).not.toContain('Kisumu, Kenya');
  });

  it('"Where we are" names each Busia with its country', async () => {
    const front = await build('/');
    expect(front.html).toContain('>Busia, Kenya</a>');
    expect(front.html).toContain('>Busia, Uganda</a>');
    expect(front.html).toContain('>Kisumu</a>');
  });
});
