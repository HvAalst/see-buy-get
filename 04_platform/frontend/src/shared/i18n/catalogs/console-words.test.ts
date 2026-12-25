import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { en } from './en';
import { enTowerAll } from './en.tower';
import { enTowerBusiness } from './en.tower-business';

/*
 * THE CONSOLE'S WORDS STAY IN THE CONSOLE'S CODE (2026-10-22). en.tower.ts is loaded by the console alone, so how the
 * console works is in no other app's code. What is held to here: a word another app shows is in the catalog every app
 * carries — or that app would show its key instead — and none of the console's own words is.
 *
 * What this cannot see: the console's own screens another app hosts (the Business app hosts an import, its depots, a
 * company's papers), whose code is in apps/tower/. Their words are in en.tower-business.ts, which the Business app adds;
 * scripts/check-words.mjs reads each built app after a build and refuses one that names a word it does not carry.
 *
 * 2026-12-25 — the Business app's own files may use those words too: its Import & export page and its Clearing desk say about an import
 * what the console's screen of it says, in the same words.
 */
const SRC = 'src';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sources(path);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name) ? [path] : [];
  });
}

describe('the console’s words', () => {
  it('every tower.* word another app uses is in the catalog every app carries', () => {
    const slash = (p: string) => p.replace(/\\/g, '/');
    // The staff lessons' pictures (2026-12-14) are the console's own: a staff lesson is shown in the console alone, and the
    // file adds the console's English itself (addEnglish(enTowerAll)), so no other app ever draws one of its words.
    const consoleOwn = (f: string) => slash(f).includes('src/apps/tower/') || slash(f).endsWith('shared/learn/pictures/staff.tsx');
    const outside = sources(SRC).filter((f) => !consoleOwn(f) && !slash(f).includes('shared/i18n/catalogs/') && !slash(f).includes('shared/i18n/words/'));
    expect(outside.length).toBeGreaterThan(50);
    const used = new Map<string, string[]>();
    for (const f of outside) for (const m of readFileSync(f, 'utf8').matchAll(/['"`](tower\.[A-Za-z0-9_.]+)['"`]/g)) used.set(m[1], [...(used.get(m[1]) ?? []), slash(f)]);
    // The guard read something: the Business app's places are among what it found.
    expect([...used.keys()]).toContain('tower.settings.placesTitle');
    expect(readFileSync('src/apps/business/english.ts', 'utf8')).toMatch(/wordsOf\([^)]*'tower-business'/);
    // By every file that uses it, not by one of them: the Business app carries what the others do not.
    for (const [key, files] of used)
      for (const f of files) expect(key in en || (f.includes('src/apps/business/') && key in enTowerBusiness), `${key} is used by ${f}, and only the console loads it`).toBe(true);
  });

  it('the catalog every app carries holds none of the console’s own words', () => {
    const own = Object.keys(enTowerAll);
    expect(own.length).toBeGreaterThan(1000);
    expect(own.filter((k) => k in en)).toEqual([]);
  });
});
