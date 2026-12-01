import { describe, expect, it } from 'vitest';

/*
 * 2026-12-01 — A WORD IS DEFINED ONCE. Found while the help was brought up to date: five keys of the console's damage claim
 * reports (`tower.reports.title`, `.lede`, `.count`, `.emptyTitle`, `.emptyBody`) had been written a second time in the same
 * catalog, 900 lines below the Reported messages screen's own. An object literal keeps the LAST, so "Reported messages" was
 * headed "Damage claim reports" and described as a list of problems reported — in every language, since each translated
 * what the English ended up saying. Nothing failed: a merged catalog cannot know a key was written twice. This reads the
 * files as text and can.
 */
const english = import.meta.glob<string>('./catalogs/en*.ts', { query: '?raw', import: 'default', eager: true });
const others = import.meta.glob<string>('./words/*/*.ts', { query: '?raw', import: 'default', eager: true });

/** Every key a file defines, with the line it is on: a key starts a line, two spaces in, in quotes. */
function keysOf(text: string): Array<{ key: string; line: number }> {
  const out: Array<{ key: string; line: number }> = [];
  text.split(/\r?\n/).forEach((l, i) => {
    const m = /^ {2}['"]([^'"]+)['"]:/.exec(l);
    if (m) out.push({ key: m[1], line: i + 1 });
  });
  return out;
}

function twice(files: Record<string, string>): string[] {
  const seen = new Map<string, string>();
  const found: string[] = [];
  for (const [file, text] of Object.entries(files)) {
    for (const { key, line } of keysOf(text)) {
      const at = `${file}:${line}`;
      const before = seen.get(key);
      if (before) found.push(`${key} — ${before} and ${at}`);
      else seen.set(key, at);
    }
  }
  return found;
}

describe('a word is defined once', () => {
  it('reads the catalogs at all (a guard that finds nothing because it reads nothing guards nothing)', () => {
    expect(Object.keys(english).length).toBeGreaterThan(10);
    expect(Object.values(english).flatMap(keysOf).length).toBeGreaterThan(15000);
    expect(keysOf("  'a.b': 'x',\n  \"c.d\": \"y\",\n  // 'not.a.key': 1\n")).toEqual([
      { key: 'a.b', line: 1 },
      { key: 'c.d', line: 2 },
    ]);
    expect(twice({ one: "  'a.b': 'x',\n", two: "  'a.b': 'y',\n" })).toEqual(['a.b — one:1 and two:1']);
  });

  it('no key is written twice in the English catalogs, in one file or across two', () => {
    expect(twice(english)).toEqual([]);
  });

  it('nor in any other language’s words', () => {
    const byLanguage = new Map<string, Record<string, string>>();
    for (const [file, text] of Object.entries(others)) {
      const lang = file.split('/')[2];
      byLanguage.set(lang, { ...(byLanguage.get(lang) ?? {}), [file]: text });
    }
    expect(byLanguage.size).toBeGreaterThanOrEqual(4);
    for (const files of byLanguage.values()) expect(twice(files)).toEqual([]);
  });
});
