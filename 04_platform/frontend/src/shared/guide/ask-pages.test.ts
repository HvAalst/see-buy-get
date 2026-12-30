import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DRIVER_LOCALES } from '../i18n/locales';
import { articles } from './articles';
import { ASK_LANGS, askFiles } from './askFiles';

/*
 * 2026-12-24 — THE SERVER ANSWERS FROM THE HELP THE READER CAN OPEN. Its copy (backend/assets/ask/) is written from the apps' own words;
 * a word of the help changed here and not there would be an answer nobody finds on the page it names.
 */
const OUT = join(__dirname, '../../../../backend/assets/ask');
const lf = (s: string) => s.replace(/\r\n/g, '\n');

describe('the server’s copy of the help', () => {
  it('is in step with the help, in every language: else run "npm run ask-pages"', async () => {
    const now = await askFiles();
    expect(readdirSync(OUT).filter((f) => f.endsWith('.json')).sort()).toEqual(Object.keys(now).sort());
    const behind = Object.entries(now).filter(([name, text]) => lf(readFileSync(join(OUT, name), 'utf8')) !== text);
    expect(behind.map(([name]) => name), 'behind the help: npm run ask-pages').toEqual([]);
  }, 60_000);

  it('holds every public article in each language, and our staff’s own in the staff’s file alone', () => {
    const read = (f: string) => JSON.parse(readFileSync(join(OUT, f), 'utf8')) as { pages: Array<{ id: string; apps: string[] }> };
    const ids = articles().map((a) => a.id).sort();
    for (const l of ASK_LANGS) {
      const pages = read(`${l}.json`).pages;
      expect(pages.map((p) => p.id).sort(), l).toEqual(ids);
      expect(pages.some((p) => p.apps.includes('console')), l).toBe(false);
    }
    // Polish and Russian: the articles of the Driver app, each of them, and no other app's.
    const driver = articles().filter((a) => a.apps.includes('driver')).map((a) => a.id).sort();
    expect(driver.length).toBeGreaterThan(50);
    for (const l of DRIVER_LOCALES) expect(read(`${l}.json`).pages.map((p) => p.id).sort(), l).toEqual(driver);
    // Words, never their keys: the help's words load on their own, and a script that runs before them would write "help.trail.title".
    for (const l of [...ASK_LANGS, ...DRIVER_LOCALES, 'staff']) expect(readFileSync(join(OUT, `${l}.json`), 'utf8'), l).not.toMatch(/"help\.[a-z-]+\./);
    const staff = read('staff.json').pages.map((p) => p.id);
    expect(staff).toContain('console-questions');
    expect(ids).not.toContain('console-questions');
  });
});
