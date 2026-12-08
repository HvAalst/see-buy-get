import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CHART, DRAWING, MAP_FILL, PALETTE, SHELF } from './palette';
import { SHELF_COLORS } from './shelfSlot';

/*
 * 2026-12-03 — ONE SET OF COLOURS (the owner: "make the changes as recommended", after a lane on the map was found drawn in
 * an orange, a blue and a brown of its own, and 59 colour codes stood written straight into the sheets' rules).
 *
 * The design system's colours are set once, in tokens.css, and read everywhere else by name. What cannot read a sheet — a
 * line on a map, a page printed in a window of its own, the brand mark, a drawing — reads the same values from the palette
 * (palette.ts), and this test holds the two together. A new colour is NAMED before it is used: in tokens.css when more than
 * one sheet needs it, as a setting at the top of its own sheet when only that sheet does, in the palette when code does.
 *
 * 2026-12-03, later — COLOURS THAT CAN BE READ, BY EVERY EYE (the owner: "since I am color blind it is a bit hard for me to
 * name the colors"; "Fix all the weaknesses regarding the system colors"). Every text colour is read against the ground it
 * stands on, and every set of colours that must be told apart is measured as the three kinds of colour blindness see it.
 */

const TOKENS = 'src/shared/tokens.css';

/** Sheets no app loads (src/apps/classes.test.ts follows every app's imports): an old project's look, never drawn here. */
const LOADED_BY_NONE = ['src/styles.css', 'src/components/components.css'];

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

/* ------------------------------------------------------------ how an eye sees a colour -- */

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(norm(hex).slice(i, i + 2), 16));
const luminance = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map((v) => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG's contrast between two colours, 1 to 21. */
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/**
 * The three kinds of colour blindness at full strength (Machado, Oliveira and Fernandes, 2009), in linear light: red-blind
 * (protan), green-blind (deutan, the most common: about one man in sixteen) and blue-blind (tritan) — and normal sight.
 */
const VISION = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
} as const;
type Eye = keyof typeof VISION;
const EYES = Object.keys(VISION) as Eye[];

/** A colour as an eye sees it, in CIELAB. */
function seen(hex: string, eye: Eye): [number, number, number] {
  const [r, g, b] = rgbOf(hex).map((v) => lin(v / 255));
  const m = VISION[eye];
  const [R, G, B] = [m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b].map((v) => Math.min(1, Math.max(0, v)));
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** How far apart two colours look (CIEDE2000): about 2 is just seen side by side, 10 and more is plainly another colour. */
function apart([L1, a1, b1]: number[], [L2, a2, b2]: number[]): number {
  const rad = Math.PI / 180;
  const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const [a1p, a2p] = [(1 + G) * a1, (1 + G) * a2];
  const [C1p, C2p] = [Math.hypot(a1p, b1), Math.hypot(a2p, b2)];
  const hue = (a: number, b: number) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const [h1p, h2p] = [hue(a1p, b1), hue(a2p, b2)];
  let dhp = h2p - h1p;
  if (C1p * C2p === 0) dhp = 0;
  else if (dhp > 180) dhp -= 360;
  else if (dhp < -180) dhp += 360;
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const [Lbp, Cbp] = [(L1 + L2) / 2, (C1p + C2p) / 2];
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) hbp = Math.abs(h1p - h2p) > 180 ? (h1p + h2p + 360) / 2 : (h1p + h2p) / 2;
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad);
  const dTh = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2);
  const [Sc, Sh] = [1 + 0.045 * Cbp, 1 + 0.015 * Cbp * T];
  const Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt(((L2 - L1) / Sl) ** 2 + ((C2p - C1p) / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * ((C2p - C1p) / Sc) * (dHp / Sh));
}

/** The closest two colours of a set come, for the eye that sees them closest: what it is, and which two. */
function closest(colours: readonly string[]): { apart: number; pair: string } {
  let best = { apart: Infinity, pair: '' };
  for (const eye of EYES)
    for (let i = 0; i < colours.length; i++)
      for (let j = i + 1; j < colours.length; j++) {
        const d = apart(seen(colours[i], eye), seen(colours[j], eye));
        if (d < best.apart) best = { apart: d, pair: `${colours[i]} ~ ${colours[j]} (${eye})` };
      }
  return best;
}

/** The street map's land, where most zones lie, and a fill laid see-through over it as the map lays it (MAP_FILL). */
const MAP_LAND = '#f2efe9';
function onTheMap(hex: string, part: number = MAP_FILL.rest): string {
  const [a, b] = [rgbOf(hex), rgbOf(MAP_LAND)];
  return '#' + a.map((v, i) => Math.round(v * part + b[i] * (1 - part)).toString(16).padStart(2, '0')).join('');
}

/* ------------------------------------------------------------------- a rule's ground -- */

interface Rule {
  sheet: string;
  line: number;
  selector: string;
  decls: Record<string, string>;
}

/** Every rule of every sheet, one per selector it lists. */
const RULES: Rule[] = SHEETS.flatMap((sheet) => {
  const css = uncommented(readFileSync(sheet, 'utf8'));
  return [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap((m) => {
    const decls: Record<string, string> = {};
    for (const d of m[2].matchAll(/(-{0,2}[a-zA-Z][\w-]*)\s*:\s*([^;]*)/g)) decls[d[1]] = d[2].trim();
    return m[1]
      .split(',')
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean)
      .map((selector) => ({ sheet, line: lineOf(css, m.index), selector, decls }));
  });
});

/** Every setting, as the sheets set it (tokens.css first wins over a sheet's own of the same name). */
const SETTINGS = new Map<string, string>();
for (const r of RULES) for (const [k, v] of Object.entries(r.decls)) if (k.startsWith('--') && (!SETTINGS.has(k) || r.sheet === TOKENS)) SETTINGS.set(k, v);

/** A value as one colour, through its settings; null when it is not one colour (a gradient, a picture, currentColor). */
function colourOf(value: string, depth = 0): string | null {
  const v = value.replace(/!important/, '').trim();
  const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(v);
  if (ref && depth < 8) return SETTINGS.has(ref[1]) ? colourOf(SETTINGS.get(ref[1]) as string, depth + 1) : ref[2] ? colourOf(ref[2], depth + 1) : null;
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return norm(v);
  if (v === 'white') return '#ffffff';
  if (v === 'black') return '#000000';
  return null;
}

/** A rule's own ground: undefined when it sets none (or none to see), null when it is not one colour. */
function groundOf(decls: Record<string, string>): string | null | undefined {
  const v = decls['background-color'] ?? decls.background;
  if (v == null || /^(?:none|transparent)$/.test(v.trim())) return undefined;
  return colourOf(v);
}

/**
 * Words that stand on a ground another rule lays, which no selector of theirs says: the rule that lays it, and why.
 * (A selector "a b" is read on a's ground by itself; a rule that sets its own ground is read on that.)
 */
const SITS_ON: Record<string, { on: string; why: string }> = {
  '.fr__boardt': { on: '.fr__board', why: 'the freight page’s departure board: its title' },
  '.fr__line dt': { on: '.fr__board', why: 'a line of the departure board' },
  '.fr__boardfoot': { on: '.fr__board', why: 'the board’s foot' },
  '.fr__boardfoot a': { on: '.fr__board', why: 'a link in the board’s foot' },
  '.selbar__clear': { on: '.selbar', why: 'the bar of what is chosen, at the foot of a list' },
  '.selbar__count': { on: '.selbar', why: 'the bar of what is chosen, at the foot of a list' },
  '.scanner__x': { on: '.scanner', why: 'the camera’s own screen' },
  '.scanner__hint': { on: '.scanner', why: 'the camera’s own screen' },
  '.scanner__count': { on: '.scanner', why: 'the camera’s own screen, kept open on the sort floor' },
  '.cbx': { on: '.cbx--on', why: 'a box’s tick, seen only once it is ticked' },
};

/** A mark, not words — an icon, a tick, a dot, a place's mark: 3:1 is enough for it (WCAG 1.4.11). */
const MARK = /(?:__ic\b|-ic\b|tick|__mark|-mark\b|icon|spin|ptr|::?before|::?after|__x\b|__dot|swatch|__pin)/;

const pxOf = (v: string | undefined) => {
  const m = v ? /^(?:clamp\()?\s*(\d+(?:\.\d+)?)(px|rem|em)/.exec(v) : null;
  return m ? Number(m[1]) * (m[2] === 'px' ? 1 : 16) : 0;
};

const bySelector = new Map<string, Rule[]>();
for (const r of RULES) bySelector.set(r.selector, [...(bySelector.get(r.selector) ?? []), r]);

/** Every rule that sets a text colour, with the ground it is read on and what it must reach. */
function textOnGround() {
  const out: Array<{ at: string; ink: string; ground: string[]; need: number; worst: number }> = [];
  for (const r of RULES) {
    if (!r.decls.color || /:disabled|\[disabled\]|\[aria-disabled/.test(r.selector)) continue;
    const ink = colourOf(r.decls.color);
    if (!ink) continue;
    let ground = groundOf(r.decls);
    let size = pxOf(r.decls['font-size']);
    let weight = r.decls['font-weight'] ?? '';
    const around = SITS_ON[r.selector]?.on ?? (ground === undefined ? r.selector.split(/ > | /)[0] : undefined);
    if (around && around !== r.selector) {
      for (const a of bySelector.get(around) ?? []) {
        const g = groundOf(a.decls);
        if (g !== undefined && (ground === undefined || SITS_ON[r.selector])) ground = g;
        size ||= pxOf(a.decls['font-size']);
        weight ||= a.decls['font-weight'] ?? '';
      }
    }
    if (ground === null) continue; // a ground that is not one colour: a picture, a gradient
    const large = size >= 24 || (size >= 18.66 && /^(?:[6-9]00|bold)$/.test(weight));
    const need = MARK.test(r.selector) || large ? 3 : 4.5;
    const grounds = ground ? [ground] : ['#ffffff', colourOf('var(--appbg)') as string];
    out.push({ at: `${r.sheet}:${r.line} ${r.selector}`, ink, ground: grounds, need, worst: Math.min(...grounds.map((g) => contrast(ink, g))) });
  }
  return out;
}

/** The eight colours of a hub's places (mdp.css), first to eighth. */
const PLACES = Array.from({ length: 8 }, (_, i) => colourOf(`var(--place-${i})`) as string);

/** A chosen, open, pressed or current state, as a sheet names it. */
const STATE = /--(?:on|active|chosen|picked|selected|current)\b|\.is-(?:on|open|active|chosen|picked|selected|current)\b|\[aria-(?:pressed|selected|current|checked)(?:=['"]?(?:true|page|step)['"]?)?\]|:checked/;

/** What changes nothing but a colour: a state drawn by these alone is lost on an eye that cannot tell the two apart. */
const ONLY_COLOUR = new Set([
  'color', 'background', 'background-color', 'border-color', 'border-top-color', 'border-right-color', 'border-bottom-color',
  'border-left-color', 'outline-color', 'fill', 'stroke', 'opacity', 'text-decoration-color', 'cursor', 'transition',
]);

/**
 * States whose sheets change only a colour, because the screen says it another way: the cue, and where it is.
 * A state that changes only a colour and is not here fails; so does one here that is no such state any more.
 */
const CUE_ELSEWHERE: Record<string, string> = {
  '.bagrow--on': 'a tick beside the chosen bag (bagrow__tick, the Hub app’s Load screen)',
  '.bnav__item--on': 'a bar over the tab (bnav__ind, BottomNav); read aloud in the signed-out bar changes its icon and word',
  '.cbx--on': 'the tick inside the box (Checkbox)',
  '.checkgate__item.is-on': 'the tick inside its box (CheckGate)',
  '.chip--neg.chip--on': 'the tick before a chosen chip’s words (button.chip--on::before, ui.css)',
  '.chip--tap.chip--on': 'the tick before a chosen chip’s words (button.chip--on::before, ui.css)',
  '.optpick__row--on': 'a tick at the end of the chosen row (OptionPicker, Choice)',
  '.orow--on': 'its own checkbox, ticked (the Store app’s orders and books)',
  '.pick--on': 'a tick in its round box (pick__tick, the Shop app’s hand-over)',
  '.readaloud--on': 'its icon and its word change to Stop (ReadAloud)',
  '.reg__filter--on': 'the number of filters in its words, and each filter as a chip under it',
  ".row[aria-pressed='true']": 'a tick at the end of the chosen row (the shop a parcel goes to, a bag, a driver, a vehicle)',
  '.scanner__torch--on': 'its words change: “Light on” and “Light off”',
  '.secs__tab--on': 'a bar appears under the chosen tab (its bottom border, clear until chosen)',
  '.starbtn--on': 'the star fills in; one not chosen is only an outline',
  'tr.is-open.ctbl__editor': 'the panel that opens under a chosen row is no choice itself: the row above it has the edge',
};

/** Every state in the sheets that changes nothing but a colour, by the part of a selector that names it. */
function colourOnlyStates(): string[] {
  const states = new Map<string, Rule[]>();
  for (const r of RULES) {
    const part = r.selector
      .split(/ > | \+ | ~ | /)
      .map((p) => p.replace(/:not\([^)]*\)/g, ''))
      .find((p) => STATE.test(p));
    if (!part) continue;
    const key = part.replace(/::?(?:before|after|hover|focus-visible|focus)\b/g, '');
    states.set(key, [...(states.get(key) ?? []), r]);
  }
  const more = (r: Rule) => /::?(?:before|after)\b/.test(r.selector) || Object.keys(r.decls).some((k) => !k.startsWith('--') && !ONLY_COLOUR.has(k));
  return [...states].filter(([, rs]) => !rs.some(more)).map(([key]) => key).sort();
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

  it('keeps the map’s data colours and the drawings’ shades apart from the design system’s', () => {
    // A chart colour or a drawing's shade the design system already has is taken from it, not written again here.
    const own = [...Object.values(CHART.coverage), ...CHART.demand, ...CHART.groups, ...Object.values(DRAWING)];
    for (const c of own) expect(DESIGN.get(norm(c)), c).toBeUndefined();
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

  it('writes a colour code in the code only in the palette — a drawing in the help too', () => {
    const stray = CODE.flatMap(codeColours).map((x) => `${x.at} ${x.colour}`);
    expect(stray, 'a colour written into the code: take it from src/shared/palette.ts (and tokens.css)').toEqual([]);
    expect(CODE).toContain('src/shared/guide/HelpPicture.tsx');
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

describe('colours every eye can read and tell apart (2026-12-03)', () => {
  it('reads every text colour against its ground: 4.5:1 for words, 3:1 for a mark or large type', () => {
    const rules = textOnGround();
    expect(rules.length).toBeGreaterThan(500);
    const faint = rules.filter((r) => r.worst < r.need).map((r) => `${r.at}: ${r.ink} on ${r.ground.join(' / ')} is ${r.worst.toFixed(2)}:1, needs ${r.need}:1`);
    expect(faint, 'too faint to read: a deeper ink (--org-ink for orange words), or the rule its ground comes from in SITS_ON').toEqual([]);
  });

  it('names a ground for words only where a rule lays it, and a reason', () => {
    for (const [selector, { on, why }] of Object.entries(SITS_ON)) {
      expect(bySelector.has(selector), `${selector} is no rule any more`).toBe(true);
      expect((bySelector.get(on) ?? []).some((r) => groundOf(r.decls)), `${on} lays no ground`).toBe(true);
      expect(why.length).toBeGreaterThan(10);
    }
  });

  it('keeps a zone’s coverage apart for every kind of colour blindness, as the map lays it', () => {
    const fills = [...Object.values(CHART.coverage), PALETTE.signal].map((c) => onTheMap(c));
    const near = closest(fills);
    expect(near.apart, near.pair).toBeGreaterThanOrEqual(15);
  });

  it('keeps a country’s first groups of zones far apart, and all eight apart, as the map lays them', () => {
    const fills = CHART.groups.map((c) => onTheMap(c));
    for (const [n, least] of [[3, 20], [4, 20], [8, 8]] as const) {
      const near = closest(fills.slice(0, n));
      expect(near.apart, `the first ${n}: ${near.pair}`).toBeGreaterThanOrEqual(least);
    }
  });

  it('darkens the demand steps one after another, for every eye', () => {
    for (const eye of EYES) {
      const light = CHART.demand.map((c) => seen(onTheMap(c), eye)[0]);
      for (let i = 1; i < light.length; i++) expect(light[i - 1] - light[i], `${eye}, step ${i + 1}`).toBeGreaterThanOrEqual(5);
    }
  });

  it('keeps a hub’s eight place colours apart for every eye, each a mark that reads on white', () => {
    expect(PLACES.every(Boolean)).toBe(true);
    const near = closest(PLACES);
    expect(near.apart, near.pair).toBeGreaterThanOrEqual(12);
    for (const c of PLACES) expect(contrast(c, '#ffffff'), c).toBeGreaterThanOrEqual(3);
  });

  it('shows a chosen, open or pressed state by more than a colour: a tick, an edge, a bar, a word or a fill', () => {
    const only = colourOnlyStates();
    const unsaid = only.filter((s) => !(s in CUE_ELSEWHERE));
    expect(unsaid, 'a state told by colour alone: give it a shape (a tick, a thick edge, a bar) or a word, or name the cue the screen gives in CUE_ELSEWHERE').toEqual([]);
    const stale = Object.keys(CUE_ELSEWHERE).filter((s) => !only.includes(s));
    expect(stale, 'no longer a state told by colour in the sheets: take it off CUE_ELSEWHERE').toEqual([]);
    for (const why of Object.values(CUE_ELSEWHERE)) expect(why.length).toBeGreaterThan(10);
  });

  it('measures what it says it measures', () => {
    // Red and green, as the old coverage map had them, are one colour to a green-blind eye; blue and orange are not.
    expect(apart(seen('#2e7d32', 'deutan'), seen('#dc2626', 'deutan'))).toBeLessThan(15);
    expect(apart(seen('#1f78b4', 'deutan'), seen('#e69f00', 'deutan'))).toBeGreaterThan(30);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
    // Bright Orange as words: 3.1:1 on white, 2.8:1 on the app ground — too faint for words, hence --org-ink.
    expect(contrast('#fb6200', '#ffffff')).toBeLessThan(4.5);
    expect(contrast('#fb6200', '#f4f6f8')).toBeLessThan(3);
  });
});
