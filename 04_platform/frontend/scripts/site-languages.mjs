/**
 * 2026-12-10 — THE SITE'S LANGUAGES, FOR THE BUILD'S SCRIPTS (the coordinator's round 10). The one list is PAGE_LOCALES in
 * src/apps/home/sitePaths.ts; the scripts here run in plain Node, which does not read TypeScript, so they read that line of
 * it — as check-words.mjs reads tips.ts — and never type the list again. Bulgarian was in the list and missing from the
 * sitemap's own. A list that cannot be read stops the build: a sitemap without its languages is worse than none.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE_PATHS = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'apps', 'home', 'sitePaths.ts');

/** The languages under their own path (`/sw/…`), English at the root — read from sitePaths.ts. */
export function pageLocalesIn(source) {
  const line = /export const PAGE_LOCALES = \[([^\]]*)\] as const;/.exec(source);
  const codes = line ? [...line[1].matchAll(/'([a-z]{2})'/g)].map((m) => m[1]) : [];
  if (!codes.length) throw new Error('site-languages: no PAGE_LOCALES list in src/apps/home/sitePaths.ts');
  return codes;
}

export const PAGE_LOCALES = pageLocalesIn(readFileSync(SITE_PATHS, 'utf8'));
