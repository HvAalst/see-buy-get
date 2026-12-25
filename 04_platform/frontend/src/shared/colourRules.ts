import { readFileSync } from 'node:fs';

/*
 * 2026-12-25 — HOW A SHEET'S RULES ARE READ FOR THEIR COLOURS, for the tests that hold them (shared/colours.test.ts: every
 * app, as it is by day; apps/tower/dark.test.ts: the console in its dark look). Moved here from colours.test.ts, word for word,
 * when the console got a dark look (the owner: "for the staff console, make sure there is a dark modus"): the dark must be read
 * by the same measure as the light, not by a second one that drifts. Never imported by an app.
 */

export const uncommented = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
export const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length;

/** One spelling per colour: #abc and #AABBCC are the same, as are rgba(0, 9, 99, .34) and rgba(0,9,99,0.34). */
export function norm(c: string): string {
  const s = c.toLowerCase().replace(/\s+/g, '');
  if (/^#[0-9a-f]{3,4}$/.test(s)) return '#' + [...s.slice(1)].map((d) => d + d).join('');
  return s.replace(/(?<=[(,])\.(\d)/g, '0.$1');
}

/* ------------------------------------------------------------ how an eye sees a colour -- */

export const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(norm(hex).slice(i, i + 2), 16));
export const luminance = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map((v) => lin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG's contrast between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/* ------------------------------------------------------------------- a rule's ground -- */

export interface Rule {
  sheet: string;
  line: number;
  selector: string;
  decls: Record<string, string>;
  /** The `@media …` the rule stands in, where it stands in one. */
  media?: string;
}

/** Every `@media … { … }` of a sheet: what it asks, and where its block starts and ends. */
function mediaBlocks(css: string): Array<{ media: string; from: number; to: number }> {
  const out: Array<{ media: string; from: number; to: number }> = [];
  for (const m of css.matchAll(/@media([^{]*)\{/g)) {
    const from = m.index + m[0].length - 1;
    let depth = 0;
    let to = css.length;
    for (let i = from; i < css.length; i++) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}' && --depth === 0) {
        to = i;
        break;
      }
    }
    out.push({ media: m[1].trim().replace(/\s+/g, ' '), from, to });
  }
  return out;
}

/** Every rule of these sheets, one per selector it lists. */
export function rulesOf(sheets: readonly string[]): Rule[] {
  return sheets.flatMap((sheet) => {
    const css = uncommented(readFileSync(sheet, 'utf8'));
    const medias = mediaBlocks(css);
    return [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap((m) => {
      const decls: Record<string, string> = {};
      for (const d of m[2].matchAll(/(-{0,2}[a-zA-Z][\w-]*)\s*:\s*([^;]*)/g)) decls[d[1]] = d[2].trim();
      const brace = m.index + m[1].length;
      const media = medias.find((b) => b.from < brace && brace < b.to)?.media;
      return m[1]
        .split(',')
        .map((s) => s.trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .map((selector) => ({ sheet, line: lineOf(css, m.index), selector, decls, ...(media ? { media } : {}) }));
    });
  });
}

/** Every setting, as the sheets set it (the token sheet first wins over a sheet's own of the same name). */
export function settingsOf(rules: readonly Rule[], tokens: string): Map<string, string> {
  const settings = new Map<string, string>();
  for (const r of rules) for (const [k, v] of Object.entries(r.decls)) if (k.startsWith('--') && (!settings.has(k) || r.sheet === tokens)) settings.set(k, v);
  return settings;
}

export type ColourOf = (value: string, depth?: number) => string | null;

/** A value as one colour, through these settings; null when it is not one colour (a gradient, a picture, currentColor). */
export function colourReader(settings: ReadonlyMap<string, string>): ColourOf {
  const colourOf: ColourOf = (value, depth = 0) => {
    const v = value.replace(/!important/, '').trim();
    const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(v);
    if (ref && depth < 8) return settings.has(ref[1]) ? colourOf(settings.get(ref[1]) as string, depth + 1) : ref[2] ? colourOf(ref[2], depth + 1) : null;
    if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return norm(v);
    if (v === 'white') return '#ffffff';
    if (v === 'black') return '#000000';
    return null;
  };
  return colourOf;
}

/** A rule's own ground: undefined when it sets none (or none to see), null when it is not one colour. */
export function groundOf(decls: Record<string, string>, colourOf: ColourOf): string | null | undefined {
  const v = decls['background-color'] ?? decls.background;
  if (v == null || /^(?:none|transparent)$/.test(v.trim())) return undefined;
  return colourOf(v);
}

/** A mark, not words — an icon, a tick, a dot, a place's mark: 3:1 is enough for it (WCAG 1.4.11). */
export const MARK = /(?:__ic\b|-ic\b|tick|__mark|-mark\b|icon|spin|ptr|::?before|::?after|__x\b|__dot|swatch|__pin)/;

const pxOf = (v: string | undefined) => {
  const m = v ? /^(?:clamp\()?\s*(\d+(?:\.\d+)?)(px|rem|em)/.exec(v) : null;
  return m ? Number(m[1]) * (m[2] === 'px' ? 1 : 16) : 0;
};

export function bySelectorOf(rules: readonly Rule[]): Map<string, Rule[]> {
  const bySelector = new Map<string, Rule[]>();
  for (const r of rules) bySelector.set(r.selector, [...(bySelector.get(r.selector) ?? []), r]);
  return bySelector;
}

export interface Read {
  at: string;
  ink: string;
  ground: string[];
  need: number;
  worst: number;
}

/**
 * Every rule that sets a text colour, with the ground it is read on and what it must reach. `sitsOn`: words that stand on a
 * ground another rule lays, which no selector of theirs says. `plain`: the grounds a rule stands on when nothing says which.
 */
export function textOnGround(rules: readonly Rule[], colourOf: ColourOf, sitsOn: Record<string, { on: string; why: string }>, plain: readonly string[]): Read[] {
  const bySelector = bySelectorOf(rules);
  const out: Read[] = [];
  for (const r of rules) {
    if (!r.decls.color || /:disabled|\[disabled\]|\[aria-disabled/.test(r.selector)) continue;
    const ink = colourOf(r.decls.color);
    if (!ink) continue;
    let ground = groundOf(r.decls, colourOf);
    let size = pxOf(r.decls['font-size']);
    let weight = r.decls['font-weight'] ?? '';
    const around = sitsOn[r.selector]?.on ?? (ground === undefined ? r.selector.split(/ > | /)[0] : undefined);
    if (around && around !== r.selector) {
      for (const a of bySelector.get(around) ?? []) {
        const g = groundOf(a.decls, colourOf);
        if (g !== undefined && (ground === undefined || sitsOn[r.selector])) ground = g;
        size ||= pxOf(a.decls['font-size']);
        weight ||= a.decls['font-weight'] ?? '';
      }
    }
    if (ground === null) continue; // a ground that is not one colour: a picture, a gradient
    const large = size >= 24 || (size >= 18.66 && /^(?:[6-9]00|bold)$/.test(weight));
    const need = MARK.test(r.selector) || large ? 3 : 4.5;
    const grounds = ground ? [ground] : [...plain];
    out.push({ at: `${r.sheet}:${r.line} ${r.selector}`, ink, ground: grounds, need, worst: Math.min(...grounds.map((g) => contrast(ink, g))) });
  }
  return out;
}
