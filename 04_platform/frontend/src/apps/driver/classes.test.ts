import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * 2026-12-03 — A CLASS WITH NO LOOK (the owner, of "Loads near me": "It doesn't look like an actionable km in/decreaser").
 * The radius stepper on "Find work" was drawn with `stepper__btn` — a class whose rules live in the Agent app's stylesheet,
 * which the Driver app never loads. Every test was green; on the phone the "−" and "+" were two bare signs. So every class
 * a Driver screen puts on an element must have a rule in a stylesheet the Driver app loads.
 */
const LOADED = ['src/shared/tokens.css', 'src/shared/screens.css', 'src/shared/ui/ui.css', 'src/apps/driver/driver.css'];

/** Classes that are hooks, not looks: read by a test or a query, never drawn. Each with why. */
const HOOKS: Record<string, string> = {
  board__mine: 'counter.test reads it: the card of a load the driver posted themselves',
  stickerqr: 'HomeScreen reads the drawn code out of it to print the vehicle sticker',
};

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.tsx') && !e.name.includes('.test.')) out.push(p);
  }
  return out;
}

/**
 * The classes the loaded sheets give a look of their own. A class named only with a state after it — `.x:active`,
 * `.x:disabled` — is drawn only in that state: with its own rule gone, it has no look the rest of the time.
 */
function definedClasses(): Set<string> {
  const css = LOADED.map((f) => readFileSync(f, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set([...css.matchAll(/\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)(?!:(?:hover|active|focus|focus-visible|focus-within|disabled|checked|visited)\b)(?![_a-zA-Z0-9-])/g)].map((m) => m[1]));
}

/** The class names a screen writes out whole: in `class="…"`, and the fixed parts of a `class={`…`}` template. */
function usedClasses(src: string): string[] {
  const names: string[] = [];
  for (const m of src.matchAll(/class(?:Name)?="([^"{}]+)"/g)) names.push(...m[1].split(/\s+/));
  for (const m of src.matchAll(/class=\{`([^`]+)`\}/g)) names.push(...m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/));
  // A name cut off by a template (`board__blocker--${tone}`) is finished at run time: its whole names are in the sheet.
  return names.filter((n) => /^[a-z]/.test(n) && !/-$/.test(n));
}

describe('every class on a Driver screen has a look', () => {
  const defined = definedClasses();
  const files = walk('src/apps/driver');

  it('reads the stylesheets and the screens it guards', () => {
    expect(defined.size).toBeGreaterThan(500);
    expect(defined.has('kmstep__btn')).toBe(true);
    expect(files.length).toBeGreaterThan(30);
  });

  it('finds no class without a rule, outside the hooks named here', () => {
    const missing: string[] = [];
    for (const f of files) {
      for (const c of usedClasses(readFileSync(f, 'utf8'))) if (!defined.has(c) && !(c in HOOKS)) missing.push(`${c} (${f.split(/[\\/]/).pop()})`);
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  it('catches the one that started it', () => {
    expect(usedClasses('<button type="button" class="stepper__btn" />').filter((c) => !defined.has(c))).toEqual(['stepper__btn']);
    expect(usedClasses('<div class={`board__blocker--${tone} card`} />')).toEqual(['card']);
  });

  it('keeps no hook that is drawn after all, or no longer used', () => {
    const all = files.map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const hook of Object.keys(HOOKS)) {
      expect(defined.has(hook)).toBe(false);
      expect(all).toContain(hook);
    }
  });
});
