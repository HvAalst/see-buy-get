import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readerLocale, setLocale } from '../../shared/i18n';
import { stamp, stampDay, stampDayNamed, stampDayUtc, stampMonth, stampTime, stampsIn, standardStamps } from './stamp';

/*
 * 2026-12-24 — THE CONSOLE'S STANDARD LOOK, HELD (the owner: "Am getting a bit lost on the console pages. They are not easy to
 * comprehend, it's for me the use of font types, sizes box colors etc what makes it hard. Since it is not related to customer
 * facing branding, we should follow ISO standards.").
 *
 * standard.css states five rules; each has a test here, so the next screen somebody builds cannot bring a fifteenth size, a third
 * typeface, an orange "chosen" or a fourth way of writing a date back in. The sheets are read as text, rule by rule.
 */
const SRC = join(__dirname, '..', '..');
const read = (file: string): string => readFileSync(join(SRC, file), 'utf8');
const bare = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Every style rule of a sheet as [one selector, its declarations]; a rule inside @media counts as any other. */
function rulesOf(css: string): [string, string][] {
  const s = bare(css);
  const out: [string, string][] = [];
  let i = 0;
  const walk = (end: number): void => {
    while (i < end) {
      const open = s.indexOf('{', i);
      if (open < 0 || open >= end) {
        i = end;
        return;
      }
      const head = s.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      for (; j < s.length && depth; j += 1) {
        if (s[j] === '{') depth += 1;
        else if (s[j] === '}') depth -= 1;
      }
      if (head.startsWith('@media') || head.startsWith('@supports')) {
        i = open + 1;
        walk(j - 1);
        i = j;
      } else {
        if (!head.startsWith('@')) for (const one of head.split(',')) out.push([one.trim().replace(/\s+/g, ' '), s.slice(open + 1, j - 1)]);
        i = j;
      }
    }
  };
  walk(s.length);
  return out;
}

/** A selector's declarations in a sheet, every rule that names it joined. */
function said(rules: [string, string][]): Map<string, string> {
  const m = new Map<string, string>();
  for (const [sel, body] of rules) m.set(sel, `${m.get(sel) ?? ''}${body}`);
  return m;
}

const STANDARD = read('apps/tower/standard.css');
const standard = said(rulesOf(STANDARD));
/** The two sheets the console had before, which the Business and Partner apps go on reading without this one. */
const OLDER = ['shared/console.css', 'apps/tower/tower.css'];

/** A value of a custom property a rule sets, as a number of pixels. */
const px = (body: string | undefined, name: string): number => Number(body?.match(new RegExp(`${name}:\\s*(\\d+)px`))?.[1] ?? Number.NaN);

function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(join(SRC, dir), { withFileTypes: true })) {
    if (e.isDirectory()) sources(`${dir}/${e.name}`, out);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(`${dir}/${e.name}`);
  }
  return out;
}

describe('the console’s standard look is loaded by the console alone, last', () => {
  it('after the two older sheets, in the console’s own entry', () => {
    const app = read('apps/tower/app.tsx');
    const at = (line: string) => app.indexOf(line);
    expect(at("import './standard.css';")).toBeGreaterThan(at("import './tower.css';"));
    expect(at("import './tower.css';")).toBeGreaterThan(at("import '../../shared/console.css';"));
  });

  it('and by no other app: the Business and Partner apps share console.css and keep the identity', () => {
    for (const app of readdirSync(join(SRC, 'apps'), { withFileTypes: true })) {
      if (!app.isDirectory() || app.name === 'tower') continue;
      for (const f of sources(`apps/${app.name}`)) expect(read(f), f).not.toContain('standard.css');
    }
  });
});

describe('rule 1 — one typeface', () => {
  it('the display face is the reading face in the console', () => {
    expect(standard.get(':root')).toMatch(/--font-display:\s*var\(--font\);/);
  });

  it('a sheet of the console names a face only through a token, or a monospace stack for a code', () => {
    for (const f of [...OLDER, 'apps/tower/standard.css']) {
      for (const [sel, body] of rulesOf(read(f))) {
        for (const m of body.matchAll(/font-family:\s*([^;]+);/g)) {
          expect(/^var\(--font(-display|-mono)?\)$/.test(m[1].trim()) || /monospace$/.test(m[1].trim()), `${f} ${sel}: ${m[1]}`).toBe(true);
        }
      }
    }
  });

  /** A page that is printed (a bus driver's card, a hand-out): paper, with its own sizes in points, not a screen of the console. */
  const PRINTED = ['apps/tower/busDrivers.ts', 'apps/tower/handout.ts'];

  it('no screen of the console sets a face or a size of its own in its markup', () => {
    for (const f of sources('apps/tower')) if (!PRINTED.includes(f)) expect(/fontFamily|fontSize|font-family:|font-size:/.test(read(f)), f).toBe(false);
  });
});

describe('rule 2 — four sizes, none under 14px', () => {
  const NAMES = ['--c-fs-sm', '--c-fs', '--c-fs-lg', '--c-fs-title'];

  it('the four are set, in order, and the smallest is 14px', () => {
    const sizes = NAMES.map((n) => px(standard.get('.cons'), n));
    expect(sizes[0]).toBe(14);
    for (let i = 1; i < sizes.length; i += 1) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
  });

  it('"Larger text" is every size two steps up', () => {
    for (const n of NAMES) expect(px(standard.get('.cons.cons--larger'), n), n).toBe(px(standard.get('.cons'), n) + 2);
  });

  /** A mark, not words: two initials in a circle, a file type on a tile. Its size is the mark's. */
  const MARKS = ['.cdoc__tile', '.cface', '.cface--lg', '.cmenu__face'];

  it('every size an older sheet writes as a number is given one of the four here', () => {
    const missing: string[] = [];
    for (const f of OLDER) {
      for (const [sel, body] of rulesOf(read(f))) {
        const size = body.match(/font-size:\s*([^;]+);/)?.[1].trim();
        if (!size || /^var\(--c-fs(-sm|-lg|-title)?(, \d+px)?\)$/.test(size) || MARKS.includes(sel)) continue;
        if (!/font-size:\s*var\(--c-fs(-sm|-lg|-title)?(, \d+px)?\)/.test(standard.get(sel) ?? '')) missing.push(`${f} ${sel} (${size})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('and this sheet writes no size as a number, but as the floor beside a token', () => {
    for (const [sel, body] of rulesOf(STANDARD)) {
      for (const m of body.matchAll(/font-size:\s*([^;]+);/g)) expect(m[1].trim(), sel).toMatch(/^var\(--c-fs(-sm|-lg|-title)?(, (1[4-9]|2\d)px)?\)$/);
    }
  });
});

describe('rule 3 — a colour means one thing', () => {
  /** A warning, and nothing else: the three places the warning colour stays. */
  const WARNINGS = ['.cons__caveat', '.ctag--warn', '.twr-reveal'];

  it('the warning colour is restated wherever an older sheet used it for anything but a warning', () => {
    const missing: string[] = [];
    for (const f of OLDER) {
      for (const [sel, body] of rulesOf(read(f))) {
        if (!/var\(--org(-light)?\)/.test(body) || WARNINGS.includes(sel)) continue;
        if (!standard.has(sel)) missing.push(`${f} ${sel}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('this sheet never uses it, and mixes no colour of its own', () => {
    expect(bare(STANDARD)).not.toMatch(/--org\b|--org-light|#[0-9a-fA-F]{3,8}\b|rgba?\(|color-mix/);
  });

  it('the chosen one has a bar at its start and a ground, on a row, a rail link, a choice and a tab', () => {
    for (const sel of ['.cons__railitem--on', '.crow--on', '.twr-pick__one--on', '.twr-hub.is-open']) {
      expect(standard.get(sel), sel).toMatch(/background:\s*var\(--c-sel-bg\)/);
      expect(standard.get(sel), sel).toMatch(/box-shadow:\s*inset [34]px 0 0 var\(--c-sel-bar\)/);
    }
    expect(standard.get('.ctbl tbody tr.is-open td')).toMatch(/background:\s*var\(--c-sel-bg\)/);
    expect(standard.get('.ctbl tbody tr.is-open:not(.ctbl__editor) > td:first-child')).toMatch(/inset 4px 0 0 var\(--c-sel-bar\)/);
  });
});

describe('rule 4 — every state has a shape', () => {
  const shapeOf = (sel: string): string => {
    const body = standard.get(`${sel}::before`) ?? '';
    return body.match(/clip-path:\s*([^;]+);/)?.[1].trim() ?? body.match(/border-radius:\s*([^;]+);/)?.[1].trim() ?? '';
  };

  it('each tone but the quiet one has a mark before its word, and the four marks differ', () => {
    const shapes = ['.ctag--danger', '.ctag--warn', '.ctag--info', '.ctag--ok'].map(shapeOf);
    for (const s of shapes) expect(s).not.toBe('');
    expect(new Set(shapes).size).toBe(4);
    expect(standard.get('.ctag--danger::before')).toMatch(/content:\s*''/);
    expect(standard.get('.ctag--danger::before')).toMatch(/background:\s*currentColor/);
    expect(standard.has('.ctag--quiet::before')).toBe(false);
  });

  it('a refusal carries the mark of "act now", a note the mark of information', () => {
    expect(shapeOf('.cerr')).toBe(shapeOf('.ctag--danger'));
    expect(shapeOf('.cnote')).toBe(shapeOf('.ctag--info'));
  });
});

describe('rule 5 — a queue is a table with its headings held, a detail says what it is the detail of', () => {
  it('the queue scrolls in its own box, so its headings can stay', () => {
    expect(standard.get('.twr-queue')).toMatch(/max-height:/);
    expect(standard.get('.twr-queue')).toMatch(/overflow:\s*auto/);
    expect(standard.get('.twr-queue .ctbl thead th')).toMatch(/position:\s*sticky/);
  });

  it('the times of what happened stand under each other, figure under figure', () => {
    expect(standard.get('.twr-moments')).toMatch(/grid-template-columns:\s*max-content/);
    expect(standard.get('.twr-moments__at')).toMatch(/tabular-nums/);
  });

  it('a detail on a wide screen opens with the name of what is open and a way to close it', () => {
    const detail = read('apps/tower/ConsoleDetail.tsx');
    expect(detail).toContain('<header class="twr-detailhead">');
    expect(detail).toContain('<h2 class="twr-detailhead__t">{title}</h2>');
    expect(detail).toContain("t('common.close')");
  });

  it('and that heading is drawn by the sheet the Business and Partner apps load too, since they open records the same way', () => {
    const tower = said(rulesOf(read('apps/tower/tower.css')));
    expect(tower.get('.twr-detailhead')).toMatch(/border-top:\s*3px solid var\(--navy\)/);
    expect(tower.get('.twr-detailhead__t')).toMatch(/font-size:\s*var\(--c-fs-lg\)/);
    expect(standard.has('.twr-detailhead')).toBe(false);
    for (const app of ['business', 'partner']) expect(read(`apps/${app}/app.tsx`), app).toContain("import '../tower/tower.css';");
  });
});

describe('one way of writing a date and a time', () => {
  beforeAll(() => standardStamps());
  afterAll(() => standardStamps(false));
  afterEach(() => vi.restoreAllMocks());

  // Built from the reader's own clock, so the test says the same on any computer.
  const at = new Date(2026, 11, 24, 22, 37, 45);
  const early = new Date(2027, 0, 5, 7, 4, 9);

  it('a moment is year, month, day and a 24-hour time, never seconds', () => {
    expect(stamp(at)).toBe('2026-12-24 22:37');
    expect(stamp(at.toISOString())).toBe('2026-12-24 22:37');
    expect(stamp(at.getTime())).toBe('2026-12-24 22:37');
    expect(stamp(early)).toBe('2027-01-05 07:04');
    expect(stampDay(at)).toBe('2026-12-24');
    expect(stampDay(early)).toBe('2027-01-05');
    expect(stampTime(early)).toBe('07:04');
  });

  it('a day a record keeps with no time is that day, and is never read off the clock', () => {
    // Whatever the clock would say of it: a reader west of the world's clock must not get the day before.
    vi.spyOn(Date.prototype, 'getDate').mockReturnValue(31);
    expect(stampDay('2026-09-01')).toBe('2026-09-01');
    expect(stampDayUtc('2026-09-01')).toBe('2026-09-01');
  });

  it('a day counted on the world’s clock is the day that clock has', () => {
    vi.spyOn(Date.prototype, 'getDate').mockReturnValue(31);
    expect(stampDayUtc('2026-12-27T23:59:59.000Z')).toBe('2026-12-27');
    expect(stampDayUtc('2026-12-28T00:00:00.000Z')).toBe('2026-12-28');
  });

  it('a closed day carries its day of the week as a word, a month is a day without its day', () => {
    expect(stampDayNamed('2026-10-20')).toBe('Tuesday 2026-10-20');
    expect(stampDayNamed('soon')).toBe('soon');
    expect(stampMonth('2026-12')).toBe('2026-12');
    expect(stampMonth('December')).toBe('December');
  });

  it('what cannot be read is nothing, never "Invalid Date"', () => {
    for (const bad of [null, undefined, '', 'soon', '2026-13-45', Number.NaN]) {
      expect(stamp(bad)).toBe('');
      expect(stampDay(bad)).toBe('');
      expect(stampDayUtc(bad)).toBe('');
      expect(stampTime(bad)).toBe('');
    }
  });

  it('a moment the server wrote in a sentence on the world’s clock is put on the reader’s, the rest left alone', () => {
    const utc = new Date(Date.UTC(2026, 11, 22, 22, 36));
    expect(stampsIn('SBG-AB12 · expected 2026-12-22 22:36 UTC')).toBe(`SBG-AB12 · expected ${stamp(utc)}`);
    expect(stampsIn('due 2026-12-22T22:36:10Z, then 2026-12-22 22:36 UTC')).toBe(`due ${stamp(utc)}, then ${stamp(utc)}`);
    expect(stampsIn('3 parcels, 12:30 at the hub, order 2026-12-22')).toBe('3 parcels, 12:30 at the hub, order 2026-12-22');
  });

  it('no screen of the console writes a date in the browser’s own way any more: every one goes through stamp.ts', () => {
    const found: string[] = [];
    for (const f of sources('apps/tower')) {
      if (f.endsWith('/stamp.ts')) continue;
      const src = read(f);
      // A number may still be written the reader's way.
      for (const m of src.matchAll(/\.toLocale(Date|Time)String\([^\n]*/g)) found.push(`${f}: ${m[0].slice(0, 60)}`);
      for (const m of src.matchAll(/\.toLocaleString\(readerLocale\(\), \{ (dateStyle|timeStyle|day|month|year|weekday|hour|minute)[^\n]*/g)) found.push(`${f}: ${m[0].slice(0, 60)}`);
      for (const m of src.matchAll(/new Date\([^\n]*?\)\.toLocaleString\(/g)) found.push(`${f}: ${m[0].slice(0, 60)}`);
      if (/\bformatDate\b/.test(src) || /Intl\.DateTimeFormat\([^)]/.test(src)) found.push(`${f}: formatDate`);
    }
    expect(found).toEqual([]);
  });
});

/*
 * THE NOTATION IS THE CONSOLE'S ALONE. The Business and Partner apps draw some of the screens in this folder (a business's loads,
 * its exports, its papers) for customers, who read a date as their own language writes it — as in every other app.
 */
describe('the console turns its notation on, and nobody else does', () => {
  afterEach(() => {
    standardStamps(false);
    setLocale('en');
  });

  it('the console’s entry turns it on beside its sheet', () => {
    const app = read('apps/tower/app.tsx');
    expect(app).toContain("import { standardStamps } from './stamp';");
    expect(app).toMatch(/^standardStamps\(\);$/m);
  });

  it('no other app, and no screen, turns it on', () => {
    for (const dir of ['apps', 'shared']) {
      for (const f of sources(dir)) {
        if (f === 'apps/tower/app.tsx' || f === 'apps/tower/stamp.ts') continue;
        expect(/standardStamps/.test(read(f)), f).toBe(false);
      }
    }
  });

  it('left off, a date is written as the reader’s language writes it — one form each, still no seconds', () => {
    const at = new Date(2026, 11, 24, 22, 37, 45);
    const way = (d: Date, how: Intl.DateTimeFormatOptions) => d.toLocaleString(readerLocale(), how);
    const noon = (day: string) => new Date(day + 'T12:00:00Z');
    expect(stamp(at)).toBe(way(at, { dateStyle: 'medium', timeStyle: 'short' }));
    expect(stampDay(at)).toBe(way(at, { dateStyle: 'medium' }));
    expect(stampTime(at)).toBe(way(at, { hour: '2-digit', minute: '2-digit' }));
    expect(stamp(at)).not.toContain(':45');
    expect(stamp(at)).not.toBe('2026-12-24 22:37');
    expect(stampDay('2026-09-01')).toBe(way(noon('2026-09-01'), { dateStyle: 'medium', timeZone: 'UTC' }));
    expect(stampDayUtc('2026-11-03T23:30:00Z')).toBe(way(noon('2026-11-03'), { dateStyle: 'medium', timeZone: 'UTC' }));
    expect(stampMonth('2026-12')).toBe(way(noon('2026-12-01'), { month: 'long', year: 'numeric', timeZone: 'UTC' }));
    expect(stampDayNamed('2026-10-20')).toBe(way(noon('2026-10-20'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
    expect(stampDayNamed('2026-10-20')).toContain('2026');
    expect(stamp('soon')).toBe('');
  });

  it('…in the reader’s language, and a day with no time still never moved by the clock', () => {
    vi.stubGlobal('navigator', { language: 'en-KE' });
    setLocale('nl');
    vi.spyOn(Date.prototype, 'getDate').mockReturnValue(31);
    expect(stampDay('2026-09-01')).toBe('1 sep 2026');
    expect(stampMonth('2026-12')).toBe('december 2026');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('it starts off: a page that never turned it on writes the reader’s way', async () => {
    // A copy of the module as an app that never called the switch has it.
    vi.resetModules();
    const fresh = await import('./stamp');
    expect(fresh.stamp(new Date(2026, 11, 24, 22, 37, 45))).not.toBe('2026-12-24 22:37');
    expect(fresh.stampDay('2026-09-01')).not.toBe('2026-09-01');
  });

  it('turned on, the same call writes the console’s notation', () => {
    const at = new Date(2026, 11, 24, 22, 37, 45);
    standardStamps();
    expect(stamp(at)).toBe('2026-12-24 22:37');
    standardStamps(false);
    expect(stamp(at)).not.toBe('2026-12-24 22:37');
  });
});
