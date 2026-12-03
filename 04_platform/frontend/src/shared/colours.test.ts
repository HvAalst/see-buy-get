import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CHART, PALETTE, SHELF } from './palette';
import { SHELF_COLORS } from './shelfSlot';

/*
 * 2026-12-03 — ONE SET OF COLOURS (the owner: "make the changes as recommended", after a lane on the map was found drawn in
 * an orange, a blue and a brown of its own, and 59 colour codes stood written straight into the sheets' rules).
 *
 * The design system's colours are set once, in tokens.css, and read everywhere else by name. What cannot read a sheet — a
 * line on a map, a page printed in a window of its own, the brand mark, a drawing — reads the same values from the palette
 * (palette.ts), and this test holds the two together. A new colour is NAMED before it is used: in tokens.css when more than
 * one sheet needs it, as a setting at the top of its own sheet when only that sheet does, in the palette when code does.
 */

const TOKENS = 'src/shared/tokens.css';

/** Sheets no app loads (src/apps/classes.test.ts follows every app's imports): an old project's look, never drawn here. */
const LOADED_BY_NONE = ['src/styles.css', 'src/components/components.css'];

/** The code that may write colours of its own, and why. Each must still take every colour the design system has from it. */
const DRAWINGS: Record<string, string> = {
  'src/shared/guide/HelpPicture.tsx': 'a drawing in the help: cardboard, wood, a wall and the sky in shades of their own; its shelf, its line and its red are the design system’s',
};

function filesUnder(dir: string, keep: (path: string) => boolean): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name).replace(/\\/g, '/');
    if (e.isDirectory()) out.push(...filesUnder(p, keep));
    else if (keep(p)) out.push(p);
  }
  return out.sort();
}

const uncommented = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length;

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const FN = /\b(?:rgba?|hsla?)\(\s*[\d.]+[^)]*\)/g;
/** A colour by its name, in a property that takes a colour (white and black aside, below). */
const NAMED =
  /(?<![\w-])(?:(?:dark|light|medium|pale|deep|hot)?(?:red|green|blue|orange|yellow|purple|pink|brown|gr[ae]y|navy|teal|maroon|olive|lime|aqua|fuchsia|silver|gold|crimson|tomato|coral|salmon|indigo|violet|cyan|magenta|beige|ivory|khaki|lavender|orchid|plum|tan|turquoise|wheat|slategr[ae]y|steelblue|skyblue))(?![\w-])/gi;
const COLOUR_PROPS = /^(?:color|background(?:-color)?|border(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration(?:-color)?|column-rule(?:-color)?|stop-color|flood-color|lighting-color)$/;

/** White and black, at any strength: no system needs a name for them. */
function whiteOrBlack(c: string): boolean {
  const s = c.toLowerCase().replace(/\s+/g, '');
  return /^#(?:f{3,4}|f{6}|f{6}[0-9a-f]{2}|0{3,4}|0{6}|0{6}[0-9a-f]{2})$/.test(s) || /^rgba?\((?:0,0,0|255,255,255)(?:,[\d.]+)?\)$/.test(s);
}

/** One spelling per colour: #abc and #AABBCC are the same, as are rgba(0, 9, 99, .34) and rgba(0,9,99,0.34). */
function norm(c: string): string {
  const s = c.toLowerCase().replace(/\s+/g, '');
  if (/^#[0-9a-f]{3,4}$/.test(s)) return '#' + [...s.slice(1)].map((d) => d + d).join('');
  return s.replace(/(?<=[(,])\.(\d)/g, '0.$1');
}

function coloursIn(value: string): string[] {
  return [...value.matchAll(HEX), ...value.matchAll(FN)].map((m) => m[0]).filter((c) => !whiteOrBlack(c));
}

interface Decl {
  sheet: string;
  line: number;
  prop: string;
  value: string;
}

/** Every declaration in a sheet — a setting (`--x: …`) or a rule's own property — with the line it stands on. */
function declarations(sheet: string): Decl[] {
  const css = uncommented(readFileSync(sheet, 'utf8'));
  const out: Decl[] = [];
  for (const m of css.matchAll(/(?<=[{;]\s*)(-{0,2}[a-zA-Z][\w-]*)\s*:\s*([^;{}]*)(?=[;}])/g)) out.push({ sheet, line: lineOf(css, m.index), prop: m[1], value: m[2].trim() });
  return out;
}

const SHEETS = filesUnder('src', (p) => p.endsWith('.css') && !LOADED_BY_NONE.includes(p));
const ALL = SHEETS.flatMap(declarations);

/** What tokens.css sets, by name: the design system. */
const TOKEN_VALUES = new Map(declarations(TOKENS).filter((d) => d.prop.startsWith('--')).map((d) => [d.prop, d.value]));
/** The design system's colours, each one spelling, with the token that sets it. */
const DESIGN = new Map<string, string>();
for (const [name, value] of TOKEN_VALUES) if (coloursIn(value).length === 1 && coloursIn(value)[0] === value) DESIGN.set(norm(value), name);

const CODE = filesUnder('src', (p) => /\.(tsx?|html)$/.test(p) && !/\.test\.tsx?$/.test(p) && !p.endsWith('/hookHarness.ts') && p !== 'src/shared/palette.ts' && !p.startsWith('src/lib/'));

/** A code file's text without its comments; a `//` inside a web address is kept. */
function codeOf(path: string): string {
  return readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (_m, before: string) => before)
    .replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
}

function codeColours(path: string): Array<{ at: string; colour: string }> {
  const text = codeOf(path);
  const out: Array<{ at: string; colour: string }> = [];
  for (const re of [HEX, FN]) {
    for (const m of text.matchAll(re)) {
      // A colour code stands in a string, an attribute or a sheet written in a string: after a quote, a space, `:`, `(`, `,` or `=`.
      if (re === HEX && !/['"`\s:(,=]/.test(text[m.index - 1] ?? '')) continue;
      if (!whiteOrBlack(m[0])) out.push({ at: `${path}:${lineOf(text, m.index)}`, colour: m[0] });
    }
  }
  return out;
}

describe('one set of colours', () => {
  it('reads the palette the code uses from tokens.css, value for value', () => {
    for (const [name, value] of Object.entries(PALETTE)) expect(TOKEN_VALUES.get(`--${name}`), `--${name}`).toBe(value);
    expect(Object.keys(SHELF).sort()).toEqual([...SHELF_COLORS].sort());
    for (const colour of SHELF_COLORS) {
      const key = colour.toLowerCase();
      expect(TOKEN_VALUES.get(`--shelf-${key}`), `--shelf-${key}`).toBe(SHELF[colour].ink);
      expect(TOKEN_VALUES.get(`--shelf-${key}-tint`), `--shelf-${key}-tint`).toBe(SHELF[colour].tint);
    }
  });

  it('keeps the map’s data colours apart from the design system’s', () => {
    // A chart colour the design system already has is taken from it (a near hub is --ok), not written again here.
    const chart = [CHART.amber, ...CHART.demand, ...CHART.groups];
    for (const c of chart) expect(DESIGN.get(norm(c)), c).toBeUndefined();
    expect(new Set(CHART.groups.map(norm)).size).toBe(CHART.groups.length);
  });

  it('writes a colour in a sheet only as the value of a named setting', () => {
    const raw = ALL.filter((d) => !d.prop.startsWith('--')).flatMap((d) => {
      const named = COLOUR_PROPS.test(d.prop) ? [...d.value.replace(/var\([^)]*\)|--[\w-]+|url\([^)]*\)|'[^']*'|"[^"]*"/g, '').matchAll(NAMED)].map((m) => m[0]) : [];
      return [...coloursIn(d.value), ...named].map((c) => `${d.sheet}:${d.line} ${d.prop}: ${c}`);
    });
    expect(raw, 'a colour written into a rule: name it — a token in tokens.css, or a setting at the top of the sheet').toEqual([]);
  });

  it('never writes again a colour tokens.css sets', () => {
    const again = ALL.filter((d) => d.sheet !== TOKENS && d.prop.startsWith('--'))
      .flatMap((d) => coloursIn(d.value).map((c) => ({ d, c })))
      .filter(({ c }) => DESIGN.has(norm(c)))
      .map(({ d, c }) => `${d.sheet}:${d.line} ${d.prop}: ${c} is var(${DESIGN.get(norm(c))})`);
    expect(again).toEqual([]);
  });

  it('puts a colour two sheets set into tokens.css', () => {
    const where = new Map<string, Set<string>>();
    for (const d of ALL.filter((x) => x.sheet !== TOKENS && x.prop.startsWith('--'))) {
      for (const c of coloursIn(d.value)) where.set(norm(c), new Set([...(where.get(norm(c)) ?? []), d.sheet]));
    }
    const shared = [...where].filter(([, sheets]) => sheets.size > 1).map(([c, sheets]) => `${c}: ${[...sheets].join(', ')}`);
    expect(shared).toEqual([]);
  });

  it('writes a colour code in the code only in the palette', () => {
    const stray = CODE.filter((p) => !(p in DRAWINGS)).flatMap(codeColours).map((x) => `${x.at} ${x.colour}`);
    expect(stray, 'a colour written into the code: take it from src/shared/palette.ts (and tokens.css)').toEqual([]);
  });

  it('takes every colour the design system has from it, in a drawing too', () => {
    const design = new Set([...DESIGN.keys(), ...Object.values(PALETTE).map(norm), ...Object.values(SHELF).flatMap((s) => [norm(s.ink), norm(s.tint)]), norm(CHART.amber), ...CHART.demand.map(norm), ...CHART.groups.map(norm)]);
    const copies = Object.keys(DRAWINGS)
      .flatMap(codeColours)
      .filter((x) => design.has(norm(x.colour)))
      .map((x) => `${x.at} ${x.colour}`);
    expect(copies).toEqual([]);
    for (const p of Object.keys(DRAWINGS)) expect(CODE, p).toContain(p);
  });

  it('leaves out only the sheets no app loads, and checks every other', () => {
    for (const p of LOADED_BY_NONE) {
      const named = p.split('/').pop() as string;
      const loaders = [...CODE, ...SHEETS].filter((f) => readFileSync(f, 'utf8').includes(named));
      expect(loaders, `${p} is loaded after all: check it`).toEqual([]);
    }
    expect(SHEETS).toContain(TOKENS);
    expect(SHEETS.length).toBeGreaterThan(15);
  });
});
