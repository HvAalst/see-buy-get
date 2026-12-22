import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { rightToLeft, rtlLocales, rtlPages } from '../../../scripts/rtl-pages.mjs';
import { RTL_LOCALES } from '../../shared/i18n/locales';

/*
 * 2026-12-22 — AN ARABIC PAGE IS BUILT RIGHT TO LEFT. The prerender plugin writes a page's language and nothing else, so an
 * Arabic page kept the front door's dir="ltr" until its script ran. build-all runs rtl-pages.mjs after the front door's build.
 */
describe('a page in a language written right to left', () => {
  let dist = '';
  afterEach(() => {
    if (dist) rmSync(dist, { recursive: true, force: true });
    dist = '';
  });

  it('reads the right-to-left languages from the apps’ own list', () => {
    expect(rtlLocales()).toEqual([...RTL_LOCALES]);
    expect(rtlLocales()).toContain('ar');
  });

  it('says dir="rtl" on its <html>, in place of dir="ltr" or added; any other page is left as it is', () => {
    expect(rightToLeft('<!doctype html><html lang="ar" dir="ltr"><head>', 'ar')).toBe('<!doctype html><html lang="ar" dir="rtl"><head>');
    expect(rightToLeft('<html lang="ar"><body>', 'ar')).toBe('<html lang="ar" dir="rtl"><body>');
    expect(rightToLeft('<html lang="fr" dir="ltr">', 'ar')).toBe('<html lang="fr" dir="ltr">');
    expect(rightToLeft('<html lang="arx" dir="ltr">', 'ar')).toBe('<html lang="arx" dir="ltr">');
  });

  it('turns every page under the language’s folder after a build, and none elsewhere', () => {
    dist = mkdtempSync(join(tmpdir(), 'rtl-pages-'));
    const page = (path: string, lang: string) => {
      mkdirSync(join(dist, path), { recursive: true });
      writeFileSync(join(dist, path, 'index.html'), `<!doctype html><html lang="${lang}" dir="ltr"><head></head><body></body></html>`);
    };
    page('ar', 'ar');
    page('ar/about', 'ar');
    page('ar/help/sending', 'ar');
    page('fr/about', 'fr');
    page('about', 'en');
    expect(rtlPages(dist)).toBe(3);
    expect(readFileSync(join(dist, 'ar/help/sending/index.html'), 'utf8')).toContain('<html lang="ar" dir="rtl">');
    expect(readFileSync(join(dist, 'fr/about/index.html'), 'utf8')).toContain('<html lang="fr" dir="ltr">');
    expect(readFileSync(join(dist, 'about/index.html'), 'utf8')).toContain('<html lang="en" dir="ltr">');
    // Run again (a page built again is turned once): nothing more to change.
    expect(rtlPages(dist)).toBe(0);
  });

  it('is run by the build after the front door is built', () => {
    const build = readFileSync('scripts/build-all.mjs', 'utf8');
    expect(build).toContain("import { rtlPages } from './rtl-pages.mjs';");
    expect(build).toMatch(/if \(apps\.includes\('home'\)\) \{[\s\S]*?rtlPages\(resolve\(ROOT, 'dist'\)\)[\s\S]*?\n\}/);
  });
});
