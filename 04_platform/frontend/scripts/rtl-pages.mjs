/**
 * 2026-12-22 — A PAGE IN A LANGUAGE WRITTEN RIGHT TO LEFT IS BUILT RIGHT TO LEFT. The prerender plugin writes each public
 * page's language into <html lang="…"> and nothing else, so an Arabic page kept the front door's dir="ltr" and was laid out
 * left to right until its script ran (shared/i18n sets the direction then). After the build, every page under a right-to-left
 * language's folder (dist/ar/…) is given dir="rtl" in its own HTML, so it is right from the first paint and for a reader with
 * no script. The right-to-left languages are read from the apps' own list (RTL_LOCALES in src/shared/i18n/locales.ts).
 *
 *   node scripts/rtl-pages.mjs [dist]       (build-all runs it after the front door's build)
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The right-to-left languages, from RTL_LOCALES in locales.ts. */
export function rtlLocales() {
  const source = readFileSync(join(ROOT, 'src/shared/i18n/locales.ts'), 'utf8');
  const m = /export const RTL_LOCALES: readonly Locale\[\] = \[([^\]]*)\];/.exec(source);
  if (!m) throw new Error('rtl-pages: no RTL_LOCALES list in src/shared/i18n/locales.ts');
  return [...m[1].matchAll(/'([a-z]{2,3})'/g)].map((x) => x[1]);
}

/** One page's HTML turned right to left: its <html> tag says dir="rtl" (in place of dir="ltr", or added). */
export function rightToLeft(html, lang) {
  return html.replace(/<html\b([^>]*)>/i, (tag, attrs) => {
    if (!new RegExp(`\\blang="${lang}"`).test(attrs)) return tag;
    return /\bdir="[^"]*"/.test(attrs) ? `<html${attrs.replace(/\bdir="[^"]*"/, 'dir="rtl"')}>` : `<html${attrs} dir="rtl">`;
  });
}

/** Every page under dist/<rtl language>/ turned right to left. Returns how many pages changed. */
export function rtlPages(dist, langs = rtlLocales()) {
  let changed = 0;
  const walk = (dir, lang) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p, lang);
      else if (name.endsWith('.html')) {
        const html = readFileSync(p, 'utf8');
        const turned = rightToLeft(html, lang);
        if (turned !== html) {
          writeFileSync(p, turned);
          changed += 1;
        }
      }
    }
  };
  for (const lang of langs) {
    const dir = join(dist, lang);
    if (existsSync(dir) && statSync(dir).isDirectory()) walk(dir, lang);
  }
  return changed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const n = rtlPages(resolve(process.argv[2] ?? join(ROOT, 'dist')));
  console.log(`rtl-pages: ${n} page(s) set right to left`);
}
