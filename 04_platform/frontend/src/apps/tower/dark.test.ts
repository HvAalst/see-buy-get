import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { colourReader, contrast, rulesOf, settingsOf, textOnGround, uncommented, type Rule } from '../../shared/colourRules';

/*
 * 2026-12-25 — THE CONSOLE IN THE DARK (the owner: "for the staff console, make sure there is a dark modus"; dark.css says how
 * and why). A dark look that nobody measured is a light look with the lamp off: words that were dark on white become dark on
 * dark, and nobody notices until a night shift cannot read a warning. So the dark is read by the same measure as the day
 * (shared/colours.test.ts, through shared/colourRules.ts): EVERY rule of EVERY sheet the console loads, with the dark's values
 * in place of the day's, against the ground it stands on — 4.5:1 for words, 3:1 for a mark or large type.
 *
 * And it stays the console's alone: the phone apps are light on purpose (tokens.css), and the Business and Partner apps, which
 * borrow the console's sheets, never load this one.
 */

const TOKENS = 'src/shared/tokens.css';
const DARK = 'src/apps/tower/dark.css';
const UNDER = "html[data-look='dark']";

/** Every sheet an app's entry file reaches through its imports (a sheet read as text, `?inline`, is not on the page: left out). */
function sheetsOf(entry: string): string[] {
  const seen = new Set<string>();
  const sheets = new Set<string>();
  const fileOf = (from: string, spec: string): string | null => {
    const base = resolve(dirname(from), spec);
    for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) if (existsSync(c) && statSync(c).isFile()) return c;
    return null;
  };
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:import|export)\s[^'"]*?['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)|@import\s+['"](\.[^'"]+)['"]/g)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (/\?/.test(spec)) continue;
      const found = spec.endsWith('.css') ? resolve(dirname(file), spec) : fileOf(file, spec);
      if (!found || !existsSync(found)) continue;
      if (found.endsWith('.css')) sheets.add(relative('.', found).replace(/\\/g, '/'));
      if (/\.(?:tsx?|css)$/.test(found)) walk(found);
    }
  };
  walk(resolve(entry));
  return [...sheets].sort();
}

const SHEETS = sheetsOf('src/apps/tower/main.tsx');
/** A page printed from the console is paper: its rules are not read in the dark. */
const onScreen = (r: Rule) => !/\bprint\b/.test(r.media ?? '');
const ALL = rulesOf(SHEETS);
const RULES = ALL.filter((r) => r.sheet !== DARK && onScreen(r));
const DARK_RULES = ALL.filter((r) => r.sheet === DARK);

/** The day's settings, and the dark's over them. */
const DAY = settingsOf(RULES, TOKENS);
const CHANGED = Object.entries(DARK_RULES.find((r) => r.selector === UNDER)?.decls ?? {}).filter(([k]) => k.startsWith('--'));
const NIGHT = new Map(DAY);
for (const [k, v] of CHANGED) NIGHT.set(k, v);
const day = colourReader(DAY);
const night = colourReader(NIGHT);

/**
 * Words that stand on a ground another rule lays, which no selector of theirs says: the same list as the day's
 * (shared/colours.test.ts SITS_ON), for the parts the console loads.
 */
const SITS_ON: Record<string, { on: string; why: string }> = {
  '.selbar__clear': { on: '.selbar', why: 'the bar of what is chosen, at the foot of a list' },
  '.selbar__count': { on: '.selbar', why: 'the bar of what is chosen, at the foot of a list' },
  '.scanner__x': { on: '.scanner', why: 'the camera’s own screen' },
  '.scanner__hint': { on: '.scanner', why: 'the camera’s own screen' },
  '.scanner__count': { on: '.scanner', why: 'the camera’s own screen, kept open on the sort floor' },
  '.cbx': { on: '.cbx--on', why: 'a box’s tick, seen only once it is ticked' },
};

/** Where nothing says which ground: what lies on the page, the page itself, and the quiet band. */
const PLAIN = ['var(--bg)', 'var(--appbg)', 'var(--panel)'].map((v) => night(v) as string);

describe('the console in the dark', () => {
  it('is loaded by the console, last, and by no other app', () => {
    expect(SHEETS).toContain(DARK);
    expect(SHEETS).toContain(TOKENS);
    expect(SHEETS.length).toBeGreaterThanOrEqual(7);
    const app = readFileSync('src/apps/tower/app.tsx', 'utf8');
    expect(app.indexOf("import './dark.css';")).toBeGreaterThan(app.indexOf("import './standard.css';"));
    for (const other of ['business', 'partner', 'agent', 'mdp', 'driver', 'fleet', 'vendor', 'home', 'tv']) {
      const entry = `src/apps/${other}/main.tsx`;
      if (existsSync(entry)) expect(sheetsOf(entry), other).not.toContain(DARK);
    }
  });

  it('changes names the day already has, each to another value, and nothing else', () => {
    expect(CHANGED.length).toBeGreaterThan(20);
    for (const [name, value] of CHANGED) {
      expect(DAY.has(name), `${name} is no setting of the day`).toBe(true);
      expect(value, name).not.toBe(DAY.get(name));
    }
    // Only on a screen, and only under the look: nothing in this sheet can reach the day, or paper.
    for (const r of DARK_RULES) {
      expect(r.media ?? '', `${r.selector} stands outside a screen`).toMatch(/^screen\b/);
      expect(r.selector.startsWith(UNDER) || r.selector.startsWith('html:not([data-look])'), r.selector).toBe(true);
    }
    // Before the console has started, only the empty page is dark, and only on a computer set to dark.
    for (const r of DARK_RULES.filter((x) => x.selector.startsWith('html:not([data-look])'))) {
      expect(r.media).toMatch(/prefers-color-scheme:\s*dark/);
      expect(Object.keys(r.decls).filter((k) => k.startsWith('--'))).toEqual([]);
    }
  });

  it('reads every text colour against its ground: 4.5:1 for words, 3:1 for a mark or large type', () => {
    const reads = textOnGround(RULES, night, SITS_ON, PLAIN);
    expect(reads.length).toBeGreaterThan(400);
    const faint = reads.filter((r) => r.worst < r.need).map((r) => `${r.at}: ${r.ink} on ${r.ground.join(' / ')} is ${r.worst.toFixed(2)}:1, needs ${r.need}:1`);
    expect(faint, 'too faint to read in the dark: write the ink by its name (words on a filled ground are var(--bg)), or give the name a dark value in dark.css').toEqual([]);
  });

  it('keeps the three grounds apart, a control’s edge in sight, and no pure white on pure black', () => {
    const [card, page, band] = PLAIN;
    expect(new Set(PLAIN).size).toBeGreaterThanOrEqual(2);
    expect(contrast(card, band)).toBeGreaterThan(1.1);
    // The edge of a box to type in or to tick, against what it lies on (WCAG 1.4.11).
    expect(contrast(night('var(--bd)') as string, card)).toBeGreaterThanOrEqual(3);
    // Halation: light words on a ground with no light in it at all smear for many eyes (ISO 9241-303).
    for (const g of PLAIN) expect(contrast(g, '#000000'), g).toBeGreaterThan(1.1);
    expect(contrast(night('var(--tx)') as string, '#ffffff')).toBeGreaterThan(1.1);
    expect(contrast(card, page)).toBeGreaterThan(1.03);
  });

  it('says a state as loudly as by day: a warning, a stop, done and information each read on their own pale ground', () => {
    const pairs: Array<[string, string]> = [
      ['var(--warn-ink)', 'var(--org-light)'],
      ['var(--dang-ink)', 'var(--dang-light)'],
      ['var(--dang)', 'var(--dang-light)'],
      ['var(--ok)', 'var(--ok-light)'],
      ['var(--blue)', 'var(--blue-light)'],
      ['var(--navy)', 'var(--blue-light)'],
      ['var(--tx)', 'var(--blue-soft)'],
      ['var(--org-ink)', 'var(--org-light)'],
    ];
    for (const [ink, ground] of pairs) {
      expect(contrast(night(ink) as string, night(ground) as string), `${ink} on ${ground}, dark`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(day(ink) as string, day(ground) as string), `${ink} on ${ground}, day`).toBeGreaterThanOrEqual(4.5);
    }
    // The orange of a warning's edge or bar is the same orange by day and in the dark, and is seen on every ground.
    expect(night('var(--org)')).toBe(day('var(--org)'));
    for (const g of PLAIN) expect(contrast(night('var(--org)') as string, g), g).toBeGreaterThanOrEqual(3);
  });

  it('is asked for only in its own sheet and its own switch', () => {
    for (const sheet of SHEETS.filter((s) => s !== DARK)) {
      const css = uncommented(readFileSync(sheet, 'utf8'));
      expect(/data-look/.test(css), `${sheet} names the look`).toBe(false);
      expect(/prefers-color-scheme/.test(css), `${sheet} asks the computer's look`).toBe(false);
    }
  });
});
