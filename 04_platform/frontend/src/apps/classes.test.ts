import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * 2026-12-03 — A CLASS WITH NO LOOK (the owner, of "Loads near me": "It doesn't look like an actionable km in/decreaser").
 * The radius stepper on the Driver app's "Find work" was drawn with `stepper__btn` — a class whose rules lived in the
 * Agent app's stylesheet, which the Driver app never loads. Every test was green; on the phone the "−" and "+" were two
 * bare signs. The same look round every app found the same fault some sixty times: the photo field's button bare in the
 * Fleet and Business apps and the console, the Send app's loading screen with no spinner (`boot__spinner`, the sheet
 * draws `boot__spin`), a box with no look (`field__in`), the console's rows naming parts it does not have (`crow__t`).
 *
 * Two rules:
 *  A. a class on an app's own screen has a rule in a stylesheet THAT APP loads — followed through its imports from its
 *     main.tsx, a lazy import() too, so a sheet only another app loads never counts;
 *  B. a class on a shared part has a rule in a SHARED stylesheet — never in one app's own sheet, which the other apps
 *     showing the part do not load.
 * A name counts as drawn when a rule names it, or one of its parts (`name__x`, `name--x`): the block a drawn part sits in.
 * A rule that names a class only in a state (`.x:active`, `.x:disabled`) gives it no look the rest of the time.
 */
const SHARED_SHEETS = ['src/shared/tokens.css', 'src/shared/screens.css', 'src/shared/console.css', 'src/shared/ui/ui.css', 'src/shared/guide/guide.css'];

/** Classes that are hooks, not looks: read by a test or by code, never drawn. Each with who reads it. */
const HOOKS: Record<string, string> = {
  board__mine: 'Driver: counter.test reads it — the card of a load the driver posted themselves',
  stickerqr: 'Driver: HomeScreen reads the drawn code out of it to print the vehicle sticker',
  'dest-card': 'shared: ArchiveSection scrolls the page to it (querySelector)',
};

const APPS = readdirSync('src/apps', { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join('src/apps', e.name, 'main.tsx')))
  .map((e) => e.name);

function screens(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) screens(p, out);
    else if (e.name.endsWith('.tsx') && !e.name.includes('.test.')) out.push(p);
  }
  return out;
}

function resolveImport(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) {
    if (!spec.endsWith('.css')) return null;
    const p = join('node_modules', spec);
    return existsSync(p) ? p : null;
  }
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** The stylesheets an app loads: every sheet its entry reaches through imports. A type-only import loads nothing. */
function loadedSheets(entry: string): string[] {
  const seen = new Set<string>();
  const sheets: string[] = [];
  const stack = [resolve(entry)];
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    if (f.endsWith('.css')) {
      sheets.push(relative('.', f).replace(/\\/g, '/'));
      continue;
    }
    const src = readFileSync(f, 'utf8');
    const re = /(?:^|[\s;])(?:import|export)(?!\s+type\s)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
    for (const m of src.matchAll(re)) {
      const r = resolveImport(f, m[1] || m[2] || m[3]);
      if (r) stack.push(resolve(r));
    }
  }
  return sheets.sort();
}

/**
 * What a set of sheets draws: the names, and the blocks whose parts they draw. Only the block itself, the name before
 * the first `__` or `--`: an element whose one rule is its modifier (`photo__btn--done` with no `photo__btn`) has no look
 * of its own until the modifier applies.
 */
function drawnBy(sheets: string[]): { has: (c: string) => boolean; names: Set<string> } {
  const css = sheets.map((f) => readFileSync(f, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = new Set([...css.matchAll(/\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)(?!:(?:hover|active|focus|focus-visible|focus-within|disabled|checked|visited)\b)(?![_a-zA-Z0-9-])/g)].map((m) => m[1]));
  const blocks = new Set<string>();
  for (const n of names) {
    const cut = n.search(/__|--/);
    if (cut > 0) blocks.add(n.slice(0, cut));
  }
  return { names, has: (c) => names.has(c) || blocks.has(c) };
}

/** The class names a screen writes out whole: in `class="…"`, the fixed parts of a template, and each side of a choice. */
function usedClasses(src: string): string[] {
  const names: string[] = [];
  for (const m of src.matchAll(/class(?:Name)?="([^"{}]+)"/g)) names.push(...m[1].split(/\s+/));
  for (const m of src.matchAll(/class(?:Name)?=\{`([^`]+)`\}/g)) names.push(...m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/));
  // `class={x ? 'a b' : 'c'}`: the words after ? and :, never the one a value is compared against.
  for (const m of src.matchAll(/class(?:Name)?=\{([^{}`]*)\}/g)) {
    for (const l of m[1].matchAll(/(?:^|[?:]\s*)(['"])([^'"]*)\1(?!\s*(?:===|!==|==|!=))/g)) names.push(...l[2].split(/\s+/));
  }
  // A name cut off by a template (`board__blocker--${tone}`) is finished at run time: its whole names are in the sheet.
  return names.filter((n) => /^[a-z]/.test(n) && !/-$/.test(n));
}

function missing(files: string[], drawn: { has: (c: string) => boolean }): string[] {
  const out = new Set<string>();
  for (const f of files) {
    for (const c of usedClasses(readFileSync(f, 'utf8'))) if (!drawn.has(c) && !(c in HOOKS)) out.add(`${c} (${relative('src', f).replace(/\\/g, '/')})`);
  }
  return [...out].sort();
}

describe('every class on a screen has a look in the app that shows it', () => {
  it('follows each app to the sheets it loads, and no further', () => {
    expect(APPS.length).toBeGreaterThanOrEqual(10);
    for (const app of APPS) {
      const sheets = loadedSheets(`src/apps/${app}/main.tsx`);
      expect(sheets, app).toContain('src/shared/tokens.css');
      expect(sheets, app).toContain('src/shared/ui/ui.css');
      expect(sheets.some((s) => s.startsWith(`src/apps/${app}/`)), app).toBe(true);
    }
    // The fault that started it: the Driver app does not load the Agent app's sheet, nor the console its phone sheet.
    expect(loadedSheets('src/apps/driver/main.tsx')).not.toContain('src/apps/agent/agent.css');
    expect(loadedSheets('src/apps/tower/main.tsx')).not.toContain('src/shared/screens.css');
  });

  for (const app of APPS) {
    it(`A — ${app}: every class on its own screens is drawn by a sheet it loads`, () => {
      const files = screens(`src/apps/${app}`);
      expect(files.length, app).toBeGreaterThan(0);
      expect(missing(files, drawnBy(loadedSheets(`src/apps/${app}/main.tsx`)))).toEqual([]);
    });
  }

  it('B — every class on a shared part is drawn by a shared sheet, never by one app’s own', () => {
    const files = screens('src/shared');
    expect(files.length).toBeGreaterThan(100);
    expect(missing(files, drawnBy(SHARED_SHEETS))).toEqual([]);
  });

  it('catches a class drawn only in another app’s sheet, and reads every way a screen writes one', () => {
    const driver = drawnBy(loadedSheets('src/apps/driver/main.tsx'));
    const agentOnly = [...drawnBy(['src/apps/agent/agent.css']).names].filter((c) => !driver.has(c));
    expect(agentOnly.length).toBeGreaterThan(0);
    expect(missing([], driver)).toEqual([]);
    expect(usedClasses(`<button class="${agentOnly[0]}" />`).filter((c) => !driver.has(c))).toEqual([agentOnly[0]]);
    expect(usedClasses('<div class={`board__blocker--${tone} card`} />')).toEqual(['card']);
    expect(usedClasses(`<p class={look === 'console' ? 'chint' : 'hint'} />`)).toEqual(['chint', 'hint']);
    expect(usedClasses(`<div class={'passage-strip' + (held ? ' passage-strip--held' : '')} />`)).toEqual(['passage-strip', 'passage-strip--held']);
    // A block is drawn when a part of it is; a state alone draws nothing.
    expect(drawnBy(['src/shared/ui/ui.css']).has('stepper')).toBe(true);
    expect(drawnBy(['src/shared/ui/ui.css']).names.has('stepper__btn')).toBe(true);
  });

  it('keeps no hook that is drawn after all, or that nothing uses any more', () => {
    const everyScreen = [...APPS.flatMap((a) => screens(`src/apps/${a}`)), ...screens('src/shared')].map((f) => readFileSync(f, 'utf8')).join('\n');
    const everySheet = drawnBy([...new Set(APPS.flatMap((a) => loadedSheets(`src/apps/${a}/main.tsx`)))]);
    for (const hook of Object.keys(HOOKS)) {
      expect(everySheet.has(hook), hook).toBe(false);
      expect(everyScreen, hook).toContain(hook);
    }
  });
});
