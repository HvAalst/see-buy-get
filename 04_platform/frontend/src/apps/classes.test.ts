import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// Types only: what each family's values are, as the code says them. Nothing here is loaded when the test runs.
import type { presentationFor } from '../lib/sbg';
import type { blockerTone } from '../shared/board';
import type { Signal } from '../shared/feedback';
import type { CallButton } from '../shared/ui/CallButton';
import type { CtagTone } from '../shared/ui/ctag';
import type { NoteProps } from '../shared/ui/ErrorNote';
import type { PillTone } from '../shared/ui/Pill';
import type { PushFlash } from '../shared/usePush';
import type { CheckStep } from './business/logic';
import type { roadTone } from './driver/logic';
import type { LIVE_TONE } from './fleet/liveMap';
import type { AdviserTurn, tripLoadingLines, windowLine } from './fleet/orders';
import type { statusPresentation } from './genesis/logic';
import type { PartnerMailPart } from './partner/mail';
import type { ParcelWay } from './tower/parcelWay';
import type { StepState } from './tower/GuidedSteps';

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
 *
 * 2026-12-03 — and the names it could not read (the owner: "fix as recommended"):
 *  C. a name finished at run time (`pill--${tone}`) belongs to a FAMILY below, which says every value it takes and, for
 *     each, whether a sheet draws it or it is the plain one on purpose — tied to the code's own type where there is one,
 *     so a new value with no line here fails the type check. Its first run found the console's `ctag--muted` (four tags
 *     and two functions asked for it, no sheet drew it) and the Send app's parcel card in trouble (`now--danger`);
 *  D. a class the sheets name only AROUND another (`.freight__answer > .btn`) is drawn only in what it holds: it is on
 *     the CONTEXT list, with what it does, or a base rule renamed beside it would pass as drawn;
 *  E. a colour a sheet asks for by name with no fallback (`var(--dang)`) is set by a sheet the same app loads: the Driver
 *     and Send apps asked for `--danger`, set nowhere, so a road blocker was not red down its side;
 *  and a whole name chosen inside a template (`${full ? ' btn--full' : ''}`) is read like any other choice — which found
 *  `row--on` (a chosen row, drawn by its aria-pressed instead; the sticker's vehicle had neither), `chip--neg` on the
 *  front page's store page, and `steps--open`.
 */
const SHARED_SHEETS = ['src/shared/tokens.css', 'src/shared/screens.css', 'src/shared/console.css', 'src/shared/ui/ui.css', 'src/shared/ui/mapsheet.css', 'src/shared/guide/guide.css', 'src/shared/tv/connect.css', 'src/shared/tv/notice-band.css', 'src/shared/account/computer.css', 'src/shared/numbers/numbers.css', 'src/shared/payCode/phoneDrawing.css'];

/** Classes that are hooks, not looks: read by a test or by code, never drawn. Each with who reads it. */
const HOOKS: Record<string, string> = {
  'dest-card': 'shared: ArchiveSection scrolls the page to it (querySelector)',
};

/**
 * A value of a family: drawn itself by a sheet ('look'); named by a sheet only around what it holds, which it gives its
 * look to ('around', as on the CONTEXT list); or the plain one on purpose ('plain').
 */
type Look = 'look' | 'around' | 'plain';

/**
 * C — THE NAMES FINISHED AT RUN TIME, each family with every value it takes. Where the code has a type for the values the
 * line says `satisfies Record<that type, Look>`: a value added there with no line here fails the type check.
 */
const FAMILIES: Record<string, { from: string; values: Record<string, Look> }> = {
  'adviser__turn--': { from: 'the Fleet adviser, who said it', values: { user: 'look', assistant: 'plain' } satisfies Record<AdviserTurn['role'], Look> },
  'amt--': { from: 'a sum in or out (Shop records, Store books)', values: { in: 'look', out: 'look' } },
  'biz-attn--': { from: 'the box on the Business start screen: a warning (the box as it is), or a wait', values: { warn: 'plain', info: 'look' } },
  'biz-check--': { from: 'where a business is in its check (checkStep)', values: { papers: 'around', refused: 'around', ask: 'plain', waiting: 'plain', done: 'plain' } satisfies Record<CheckStep, Look> },
  'board__blocker--': { from: 'what keeps a driver off a load (blockerTone)', values: { danger: 'around', warn: 'around', info: 'around', idle: 'plain' } satisfies Record<ReturnType<typeof blockerTone>, Look> },
  'btn--': { from: 'the call button’s dress', values: { outline: 'look', link: 'look', primary: 'look' } satisfies Record<NonNullable<Parameters<typeof CallButton>[0]['variant']>, Look> },
  // The console's tag: every function that picks a tag's tone returns one of these (a tone not here is a bare word).
  'ctag--': { from: 'the console’s tag tones, made by ctag()', values: { ok: 'look', warn: 'look', danger: 'look', info: 'look', quiet: 'look' } satisfies Record<CtagTone, Look> },
  'flash--': { from: 'the screen’s flash after a scan or a tap', values: { ok: 'look', warn: 'look', error: 'look' } satisfies Record<Signal, Look> },
  'hc__call--': { from: 'a callout in a help article', values: { careful: 'look', note: 'plain' } },
  'note--': { from: 'a note, and an error said as one', values: { info: 'look', warn: 'look', danger: 'look', ok: 'look' } satisfies Record<NonNullable<NoteProps['tone']> | ReturnType<typeof presentationFor>['tone'], Look> },
  'now--': { from: 'where a parcel is (statusPresentation)', values: { ok: 'look', danger: 'look', info: 'plain' } satisfies Record<ReturnType<typeof statusPresentation>['tone'], Look> },
  'occbar__fill--': { from: 'how full a shop’s shelves are', values: { ok: 'look', warn: 'look', danger: 'look' } },
  // 2026-12-29 — one email of a conversation (apps/partner/screens/MailSheets.tsx): each says by name who wrote it too.
  'pa-mail__part--': { from: 'who wrote an email: them, the partner, or SeeBuyGet', values: { them: 'look', you: 'look', seebuyget: 'look' } satisfies Record<PartnerMailPart['who'], Look> },
  // 2026-12-26 — one customer price in three parts, on the first page for a partner (apps/partner/screens/VisitScreen.tsx).
  'pa-split__part--': { from: 'a part of one customer price: the carrier’s, the two shops’, ours', values: { 1: 'look', 2: 'look', 3: 'look' } },
  'pill--': { from: 'a pill’s tone', values: { ok: 'look', info: 'look', idle: 'look', warn: 'look', danger: 'look' } satisfies Record<PillTone, Look> },
  // swatchIndex: 0 to SWATCH_COUNT − 1 (apps/mdp/logic.ts; checked below against the code).
  'place--': { from: 'a hub’s colour for where a bag goes', values: { 0: 'look', 1: 'look', 2: 'look', 3: 'look', 4: 'look', 5: 'look', 6: 'look', 7: 'look' } },
  'plan__win--': { from: 'a delivery window or a loading on the Fleet plan', values: { danger: 'look', warn: 'look', idle: 'plain' } satisfies Record<NonNullable<ReturnType<typeof windowLine>>['tone'] | ReturnType<typeof tripLoadingLines>[number]['tone'], Look> },
  // 2026-12-10 — a stop on one parcel's journey, the front page's illustration (apps/home/screens/ParcelJourney.tsx).
  'jr__item--': { from: 'a stop on one parcel’s journey: passed, here, or still to come', values: { done: 'look', now: 'around', ahead: 'plain' } },
  'pmap__mark--': { from: 'a mark on the small map', values: { ref: 'around', dropped: 'around' } },
  'pushask__flash--': { from: 'what came of turning notices on', values: { ok: 'look', warn: 'look', danger: 'look' } satisfies Record<PushFlash['tone'], Look> },
  'road__row--': { from: 'a road report (roadTone)', values: { danger: 'look', info: 'look' } satisfies Record<ReturnType<typeof roadTone>, Look> },
  // SHELF_COLORS, said small (shared/shelfSlot.ts; checked below against the code).
  'shelfcell--': { from: 'a shelf column’s colour', values: { red: 'look', orange: 'look', amber: 'look', green: 'look', teal: 'look', blue: 'look', indigo: 'look', violet: 'look', pink: 'look', brown: 'look' } },
  // SHELF_COLORS again, large, on a shop's television (apps/tv/ShopBoard.tsx; checked below against the code).
  'tvcol--': { from: 'a shelf column’s colour on a shop’s television', values: { red: 'look', orange: 'look', amber: 'look', green: 'look', teal: 'look', blue: 'look', indigo: 'look', violet: 'look', pink: 'look', brown: 'look' } },
  'steps__item--': { from: 'a step done, now, or still to come', values: { done: 'look', now: 'look', next: 'plain' } },
  'steps__seg--': { from: 'a step’s piece of the bar', values: { done: 'look', now: 'look', next: 'plain' } },
  'swatch--': { from: 'a bag’s colour for where it goes', values: { 0: 'look', 1: 'look', 2: 'look', 3: 'look', 4: 'look', 5: 'look', 6: 'look', 7: 'look' } },
  'live__ic--': { from: 'how a vehicle is known on the Fleet app’s live map (LIVE_TONE)', values: { ok: 'look', warn: 'look', idle: 'look' } satisfies Record<(typeof LIVE_TONE)[keyof typeof LIVE_TONE], Look> },
  // 2026-12-31 — a step of work done step by step in the console (apps/tower/GuidedSteps.tsx): its state is said in words beside its mark.
  'twr-steps__item--': { from: 'a step of work done step by step, in the console', values: { done: 'around', now: 'around', waits: 'around', todo: 'plain', skip: 'plain' } satisfies Record<StepState, Look> },
  'twr-way__stop--': { from: 'a stop on a parcel’s way, in the console', values: { passed: 'around', here: 'around', next: 'plain', later: 'plain' } satisfies Record<ParcelWay['stops'][number]['state'], Look> },
};

/**
 * D — CLASSES THE SHEETS NAME ONLY AROUND ANOTHER: no look of their own, they change what they hold (`.app--sections
 * .card`). Each with what it does. A class that turns up here unlisted is most often a base rule renamed or gone.
 */
const CONTEXT: Record<string, string> = {
  // The roots: an app's or a page's own dress for the shared parts inside it.
  'app--sections': 'the field apps’ sections look, on each app’s root (stylesheets.test keeps it scoped)',
  biz: 'the Business app’s root: the console parts inside it as the Business app wears them',
  'biz-new': 'the Business app’s first screen: its fields and lede spaced for a form',
  pa: 'the Partner app’s root: the install bar under its masthead',
  'bag-seal': 'a bag’s seal fields: the chips and fields inside spaced apart',
  parts: 'the Driver app’s wrapper around the parts of a card or a sheet: one step of space between them (one-main.test)',
  loadcard__acts: 'what can be done about a load, on its sheet in My loads: each line of it',
  'info__body': 'the words of an explainer sheet: its paragraphs',
  guide__group: 'a group of help links: its heading',
  'biz-regq': 'the questions of a step in the Import & export slide-up: their rows closer together, their small buttons a thumb high',
  'biz-check': 'the Business check panel; its step (biz-check--papers, --refused) colours the tiles inside',
  'plan__rules': 'the Fleet plan’s rules: each line and its button side by side',
  dir__countries: 'the directory’s country list: its paragraphs',
  // 2026-12-10 — the front page's top bar, out of the way while the page is read downwards (apps/home/barAway.ts).
  'app--baraway': 'the front door’s app screens: their top bar slid above the screen',
  'pub--baraway': 'the public site’s frame: its top bar slid above the screen',
  hc__index: 'the help centre’s index: its title',
  pg__head: 'a public page’s head: its title',
  'twr-zonestatus': 'a zone’s status in the console: its paragraphs',
  'twr-below': 'a zone price below its floor: the last cell in red',
  // States and kinds that change what they hold.
  'shelfgrid--dense': 'a shelf with many columns: its cells smaller',
  'hc__list--pick': 'a help list to choose from: its buttons full width',
  'dayrow--closed': 'a day a shop is closed: its name across the row',
  'cfold--open': 'a console fold, open: its arrow turned',
  'cmenu--open': 'a console menu, open: its button and caret',
  'cselect--open': 'a console choice, open: its button and caret',
  'ctbl--zebra': 'a console table in stripes: its rows',
  ctbl__editor: 'a console table row being changed: its cells',
  'is-quiet': 'a console table row that needs nothing: its cells grey',
  // Round 13 — the public bar's sheets, drawn into the page's body outside the public frame (apps/home/screens/BarSheets.tsx).
  pubsheet: 'the public top bar’s sheets: the public pages’ type on the sheet inside',
  'jr--still': 'one parcel’s journey with no movement (Remove animations): its parcel and the stop’s words stand still',
  'twr-zonerow--on': 'a zone row chosen in the console: its cells tinted',
  'bnav--bare': 'the bottom bar without words: its items',
  'codecard--long': 'a code too long for its card: the code smaller',
  'glance__bar--full': 'a glance bar full: its fill red',
  'phonefield--console': 'a phone field in the console: its country code',
  'pmap-wrap--tall': 'a tall map: the map inside',
  'pmap__pin--on': 'a map pin chosen: its dot',
  'pmap__pin--stop': 'a stop on the map: its dot',
  'pmap__pin--quiet': 'a vehicle not heard from: its dot an open ring',
  'wfield--console': 'a weight field in the console: its unit',
};

const APPS = readdirSync('src/apps', { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join('src/apps', e.name, 'main.tsx')))
  .map((e) => e.name);

/** A lesson's pictures of an app drawn in its own sheets, not the shared ones: read against those (B2). */
const OWN_LOOKS = /^src\/shared\/learn\/pictures\/business\.tsx$/;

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
interface Drawn {
  /** Every name a rule names, anywhere in its selector. */
  names: Set<string>;
  /** Drawn: named, or the block of a part that is. */
  has: (c: string) => boolean;
  /** Drawn ITSELF: in the part of a selector a rule styles, or the block of a part that is. */
  own: (c: string) => boolean;
}

const NAME = /\.(-?[_a-zA-Z][_a-zA-Z0-9-]*)(?!:(?:hover|active|focus|focus-visible|focus-within|disabled|checked|visited)\b)(?![_a-zA-Z0-9-])/g;

function blocksOf(names: Set<string>): Set<string> {
  const blocks = new Set<string>();
  for (const n of names) {
    const cut = n.search(/__|--/);
    if (cut > 0) blocks.add(n.slice(0, cut));
  }
  return blocks;
}

/** The part of a selector a rule styles: its last compound, outside brackets. What `:not()` and `:has()` ask about is not styled. */
function subjectOf(selector: string): string {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0 && /[\s>+~]/.test(ch)) start = i + 1;
  }
  return selector.slice(start).replace(/:(?:not|has)\((?:[^()]|\([^()]*\))*\)/g, '');
}

/**
 * What a set of sheets draws: the names, and the blocks whose parts they draw. Only the block itself, the name before
 * the first `__` or `--`: an element whose one rule is its modifier (`photo__btn--done` with no `photo__btn`) has no look
 * of its own until the modifier applies.
 */
function drawnBy(sheets: string[]): Drawn {
  const css = sheets.map((f) => readFileSync(f, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = new Set([...css.matchAll(NAME)].map((m) => m[1]));
  const styled = new Set<string>();
  for (const m of css.matchAll(/([^{}]+)\{/g)) {
    const prelude = m[1].trim();
    if (prelude.startsWith('@')) continue;
    for (const one of prelude.split(/,(?![^(]*\))/)) for (const n of subjectOf(one.trim()).matchAll(NAME)) styled.add(n[1]);
  }
  const blocks = blocksOf(names);
  const styledBlocks = blocksOf(styled);
  return { names, has: (c) => names.has(c) || blocks.has(c), own: (c) => styled.has(c) || styledBlocks.has(c) };
}

/** A string written as a choice's answer, never one a value is compared against: `x === 'bad' ? 'warn' : 'ok'` gives warn, ok. */
const ANSWER = /(?:^|[?:]\s*)(['"])([^'"]*)\1(?!\s*(?:===|!==|==|!=))/g;

/** The class names a screen writes out whole: in `class="…"`, the fixed parts of a template, and each side of a choice. */
function usedClasses(src: string): string[] {
  const names: string[] = [];
  for (const m of src.matchAll(/class(?:Name)?="([^"{}]+)"/g)) names.push(...m[1].split(/\s+/));
  for (const m of src.matchAll(/class(?:Name)?=\{`([^`]+)`\}/g)) {
    names.push(...m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/));
    // `${full ? ' btn--full' : ''}`: a whole name chosen inside the template. Not a family's value (`pill--${tone}`).
    for (const x of m[1].matchAll(/(^|[^-])\$\{([^}]*)\}/g)) for (const l of x[2].matchAll(ANSWER)) names.push(...l[2].split(/\s+/));
  }
  // `class={x ? 'a b' : 'c'}`: the words after ? and :, never the one a value is compared against.
  for (const m of src.matchAll(/class(?:Name)?=\{(?!ctag\()([^{}`]*)\}/g)) {
    for (const l of m[1].matchAll(ANSWER)) names.push(...l[2].split(/\s+/));
  }
  // A console tag made by `ctag(tone)` (shared/ui/ctag.ts) is a `ctag`, its tone a value of the `ctag--` family.
  for (const _ of src.matchAll(CTAG_CALL)) names.push('ctag');
  // A name cut off by a template (`board__blocker--${tone}`) is finished at run time: its family says its values (C).
  return names.filter((n) => /^[a-z]/.test(n) && !/-$/.test(n));
}

/** `class={ctag(…)}`: a console tag, its tone checked by the type (`CtagTone`). */
const CTAG_CALL = /class(?:Name)?=\{ctag\(/g;

/** C — every name a screen finishes at run time: the family, and the values written into the choice, if any. */
function familiesIn(src: string): Array<{ prefix: string; values: string[] }> {
  const out: Array<{ prefix: string; values: string[] }> = [];
  for (const m of src.matchAll(/class(?:Name)?=\{`([^`]+)`\}/g)) {
    for (const x of m[1].matchAll(/([a-z][a-z0-9_-]*-)\$\{([^}]*)\}/g)) out.push({ prefix: x[1], values: [...x[2].matchAll(ANSWER)].map((l) => l[2]) });
  }
  for (const _ of src.matchAll(CTAG_CALL)) out.push({ prefix: 'ctag--', values: [] });
  return out;
}

const where = (f: string) => relative('src', f).replace(/\\/g, '/');

function missing(files: string[], drawn: Pick<Drawn, 'has'>): string[] {
  const out = new Set<string>();
  for (const f of files) {
    for (const c of usedClasses(readFileSync(f, 'utf8'))) if (!drawn.has(c) && !(c in HOOKS)) out.add(`${c} (${where(f)})`);
  }
  return [...out].sort();
}

/** D — classes on these screens that the sheets name only around another, and the CONTEXT list does not hold. */
function onlyAround(files: string[], drawn: Drawn): string[] {
  const out = new Set<string>();
  for (const f of files) {
    for (const c of usedClasses(readFileSync(f, 'utf8'))) if (drawn.has(c) && !drawn.own(c) && !(c in HOOKS) && !(c in CONTEXT)) out.add(`${c} (${where(f)})`);
  }
  return [...out].sort();
}

/** Every source file under a folder that is not a test: what code sets is read from these. */
function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(e.name) && !e.name.includes('.test.')) out.push(p);
  }
  return out;
}

/**
 * The names code sets on an element as it draws it — `style={`--glance-chars:${n}`}`, `style.setProperty('--kb', …)` — so
 * a sheet that asks for one, with its fallback for the moment before, asks for something that is there.
 */
const SET_BY_CODE = new Set(
  sources('src').flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/setProperty\(\s*['"](--[a-z][\w-]*)|(?<![\w-])['"]?(--[a-z][\w-]*)['"]?\s*:/g)].map((m) => m[1] ?? m[2]),
  ),
);

/**
 * E — A COLOUR NO SHEET SETS. `var(--danger)` with no fallback, where the token is `--dang`: the rule is dropped when the
 * page is drawn, and a road blocker meant to be red down its side was not (2026-12-03). Every name a sheet — or a screen's
 * own style — asks for is set by a sheet the same app loads, or by code as it draws.
 *
 * 2026-12-03, later — WITH A FALLBACK TOO. `var(--line, #e4e6ef)` drew, so nothing said that no sheet sets `--line`:
 * seventeen names (`--line`, `--r-md`, `--c-muted`, `--white` …) were each the fallback written beside them, in shades of
 * their own beside the system's. Each is the system's token now, or its value written in.
 */
function unsetTokens(sheets: string[], files: string[] = []): string[] {
  const set = new Set([...sheets.flatMap(declaredIn), ...SET_BY_CODE]);
  const out = new Set<string>();
  for (const f of [...sheets, ...files]) {
    for (const { name, fallback } of askedIn(uncommented(f))) {
      // A fallback stands in where the name is not set: in an app that does not load the sheet that sets it
      // (`var(--c-fs, 14px)`, the console's scale, on a phone). Set by no sheet any app loads, it is not a setting at all.
      if (!set.has(name) && !(fallback && SET_IN_SOME_APP.has(name))) out.add(`${name} (${where(f)})`);
    }
  }
  return [...out].sort();
}

const uncommented = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// Only where a declaration starts (after `{` or `;`): a class's modifier before a pseudo-element (.hint--danger::before)
// sets nothing (2026-12-03 — it read as a setting named --danger).
const declaredIn = (f: string) => [...uncommented(f).matchAll(/(?<=[{;]\s*)(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]);

/** Every name a sheet or a screen asks for, and whether a fallback is written beside it. */
function askedIn(text: string): Array<{ name: string; fallback: boolean }> {
  return [...text.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)\s*(,)?/g)].map((m) => ({ name: m[1], fallback: m[2] === ',' }));
}

/** The names set by a sheet some app loads — never by one no app loads (src/styles.css sets a `--danger` nobody sees). */
const SET_IN_SOME_APP = new Set([...new Set(APPS.flatMap((a) => loadedSheets(`src/apps/${a}/main.tsx`)))].flatMap(declaredIn));

/** C — a family with no line, a value written that the family does not have, a look no sheet draws, a plain one drawn. */
function familyFaults(files: string[], drawn: Drawn): string[] {
  const out = new Set<string>();
  for (const f of files) {
    for (const { prefix, values } of familiesIn(readFileSync(f, 'utf8'))) {
      const family = FAMILIES[prefix];
      if (!family) {
        out.add(`${prefix}… has no line in FAMILIES (${where(f)})`);
        continue;
      }
      for (const v of values) if (!(v in family.values)) out.add(`${prefix}${v}: not a value of its family (${where(f)})`);
      for (const [v, look] of Object.entries(family.values)) {
        const name = prefix + v;
        // Drawn itself: a rule styles it, not only what it holds (a base rule renamed beside `.x--v .y` is caught).
        const itself = drawn.names.has(name) && drawn.own(name);
        if (look === 'look' && !itself) out.add(`${name}: no sheet this app loads draws it (${where(f)})`);
        if (look === 'around' && (itself || !drawn.names.has(name))) out.add(`${name}: not named around what it holds any more (${where(f)})`);
        if (look === 'plain' && drawn.names.has(name)) out.add(`${name}: drawn after all, say 'look' (${where(f)})`);
      }
    }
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
    it(`A — ${app}: every class on its own screens is drawn by a sheet it loads, every value of a family too, and none only around another unsaid`, () => {
      const files = screens(`src/apps/${app}`);
      expect(files.length, app).toBeGreaterThan(0);
      const sheets = loadedSheets(`src/apps/${app}/main.tsx`);
      const drawn = drawnBy(sheets);
      // The app's name in the object: a failure is said per app, never folded into another app's that reads the same.
      expect({ app, undrawn: missing(files, drawn), families: familyFaults(files, drawn), around: onlyAround(files, drawn), unsetColours: unsetTokens(sheets, files) }).toEqual({
        app,
        undrawn: [],
        families: [],
        around: [],
        unsetColours: [],
      });
    });
  }

  it('B — every class on a shared part is drawn by a shared sheet, never by one app’s own; its families and the classes around another too', () => {
    const files = screens('src/shared').filter((f) => !OWN_LOOKS.test(f.replace(/\\/g, '/')));
    expect(files.length).toBeGreaterThan(100);
    const drawn = drawnBy(SHARED_SHEETS);
    expect({ undrawn: missing(files, drawn), families: familyFaults(files, drawn), around: onlyAround(files, drawn), unsetColours: unsetTokens(SHARED_SHEETS, files) }).toEqual({
      undrawn: [],
      families: [],
      around: [],
      unsetColours: [],
    });
  });

  it('B2 — the Business app’s pictures in a lesson are drawn by the sheets their own frame brings, and by no other', () => {
    // 2026-12-25 — the Business app is drawn in the console's classes and its own: a picture of it, shown in the console's To
    // check, gets exactly the sheets picture-looks.ts reads as text for that group. A class none of them draws shows bare.
    const looks = 'src/shared/learn/picture-looks.ts';
    const sheets = [...readFileSync(looks, 'utf8').matchAll(/from '(\.[^']+\.css)\?inline'/g)].map((m) => relative('.', resolve(dirname(looks), m[1])).replace(/\\/g, '/'));
    expect(sheets).toEqual(expect.arrayContaining(['src/shared/ui/ui.css', 'src/shared/screens.css', 'src/shared/console.css', 'src/apps/tower/tower.css', 'src/apps/business/business.css']));
    // And the Business app itself loads each of them but the phone apps' screens sheet: the picture is the app's own look.
    const app = loadedSheets('src/apps/business/main.tsx');
    for (const s of sheets.filter((x) => x !== 'src/shared/screens.css')) expect(app, s).toContain(s);
    const files = screens('src/shared').filter((f) => OWN_LOOKS.test(f.replace(/\\/g, '/')));
    expect(files.length).toBe(1);
    const drawn = drawnBy(sheets);
    const withTokens = ['src/shared/tokens.css', ...sheets];
    expect({ undrawn: missing(files, drawn), families: familyFaults(files, drawn), around: onlyAround(files, drawn), unsetColours: unsetTokens(withTokens, files) }).toEqual({
      undrawn: [],
      families: [],
      around: [],
      unsetColours: [],
    });
  });

  it('C — keeps the families’ values as the code has them, and no family nothing finishes any more', () => {
    // The two lists the code keeps as values, not as a type: read from the code itself.
    const count = Number(/export const SWATCH_COUNT = (\d+)/.exec(readFileSync('src/apps/mdp/logic.ts', 'utf8'))?.[1]);
    expect(count).toBeGreaterThan(0);
    const upTo = Array.from({ length: count }, (_, i) => String(i));
    expect(Object.keys(FAMILIES['place--'].values)).toEqual(upTo);
    expect(Object.keys(FAMILIES['swatch--'].values)).toEqual(upTo);
    const colours = /export const SHELF_COLORS = \[([^\]]+)\]/.exec(readFileSync('src/shared/shelfSlot.ts', 'utf8'))?.[1] ?? '';
    const said = [...colours.matchAll(/'([^']+)'/g)].map((m) => m[1].toLowerCase());
    expect(said.length).toBeGreaterThan(5);
    expect(Object.keys(FAMILIES['shelfcell--'].values)).toEqual(said);
    expect(Object.keys(FAMILIES['tvcol--'].values)).toEqual(said);
    // Every family on the list is still finished somewhere.
    const everyScreen = [...APPS.flatMap((a) => screens(`src/apps/${a}`)), ...screens('src/shared')];
    const used = new Set(everyScreen.flatMap((f) => familiesIn(readFileSync(f, 'utf8')).map((x) => x.prefix)));
    expect(Object.keys(FAMILIES).filter((p) => !used.has(p))).toEqual([]);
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
    // A whole name chosen inside a template is read; a family's value is not a name.
    expect(usedClasses('<a class={`btn btn--${variant}${full ? \' btn--full\' : \'\'}`} />')).toEqual(['btn', 'btn--full']);
    expect(familiesIn('<span class={`ctag ctag--${s.tone === \'bad\' ? \'warn\' : s.tone}`} />')).toEqual([{ prefix: 'ctag--', values: ['warn'] }]);
    expect(familiesIn('<li class={`plan__win--${l.tone}`} />')).toEqual([{ prefix: 'plan__win--', values: [] }]);
    // What a rule styles is the last part of its selector; what :not() and :has() ask about is not styled.
    expect(subjectOf('.freight__answer > .btn')).toBe('.btn');
    expect(subjectOf('.app--sections .rows:not(:has(> :not(.row))) > .row + .row::before')).toBe('.row::before');
    expect(subjectOf('.app--sections :is(.card, .glance)')).toBe(':is(.card, .glance)');
  });

  it('catches a value no sheet draws, a value its family does not have, and a base rule renamed beside one around another', () => {
    const tower = drawnBy(loadedSheets('src/apps/tower/main.tsx'));
    // The console's `ctag--muted`, as it was written before 2026-12-03.
    expect(familiesIn('<span class={`ctag ctag--${off ? \'muted\' : \'ok\'}`} />')).toEqual([{ prefix: 'ctag--', values: ['muted', 'ok'] }]);
    expect('muted' in FAMILIES['ctag--'].values).toBe(false);
    expect(tower.names.has('ctag--muted')).toBe(false);
    // A rule named only around another is drawn, but not itself.
    const screensSheet = drawnBy(['src/shared/screens.css']);
    expect(screensSheet.own('freight__answer')).toBe(true);
    const around = drawnBy(['src/apps/driver/driver.css']);
    expect([...around.names].some((n) => around.has(n) && !around.own(n))).toBe(true);
    // A colour asked for by a sheet whose app does not load the sheet that sets it.
    expect(unsetTokens(['src/apps/driver/driver.css']).some((x) => x.startsWith('--dang '))).toBe(true);
    expect(unsetTokens(['src/shared/tokens.css', 'src/apps/driver/driver.css']).some((x) => x.startsWith('--dang '))).toBe(false);
    // 2026-12-03, later — one asked with a fallback, and one asked in a screen's own style, are read too.
    expect(unsetTokens([], ['src/shared/ui/sheetKeyboard.ts'])).toEqual([]);
    expect(SET_BY_CODE.has('--kb') && SET_BY_CODE.has('--glance-chars')).toBe(true);
    expect(askedIn('a { border: 1px solid var(--line, #eee); } b { color: var( --kb ); }')).toEqual([
      { name: '--line', fallback: true },
      { name: '--kb', fallback: false },
    ]);
    expect(askedIn('<div style="border-bottom:1px solid var(--bd-soft)" />')).toEqual([{ name: '--bd-soft', fallback: false }]);
    // The console's scale, with a fallback for a phone that does not load it; a sheet no app loads sets nothing.
    expect(SET_IN_SOME_APP.has('--c-fs')).toBe(true);
    expect(SET_IN_SOME_APP.has('--danger') || SET_IN_SOME_APP.has('--muted')).toBe(false);
  });

  it('makes every console tag’s class by ctag(), so a tone no sheet draws fails the type check wherever it was worked out', () => {
    const everyScreen = [...APPS.flatMap((a) => screens(`src/apps/${a}`)), ...screens('src/shared')];
    expect(everyScreen.filter((f) => /ctag--\$\{/.test(readFileSync(f, 'utf8'))).map(where)).toEqual([]);
    expect(everyScreen.filter((f) => readFileSync(f, 'utf8').search(CTAG_CALL) >= 0).length).toBeGreaterThan(30);
    expect(usedClasses('<span class={ctag(x.tone)} />')).toEqual(['ctag']);
    expect(usedClasses("<span class={ctag(on ? 'ok' : 'quiet')} />")).toEqual(['ctag']);
    expect(familiesIn("<span class={ctag(on ? 'ok' : 'quiet')} />")).toEqual([{ prefix: 'ctag--', values: [] }]);
  });

  it('keeps no hook that is drawn after all, or that nothing uses any more; and no class around another that has a look of its own now', () => {
    const everyScreen = [...APPS.flatMap((a) => screens(`src/apps/${a}`)), ...screens('src/shared')].map((f) => readFileSync(f, 'utf8')).join('\n');
    const everySheet = drawnBy([...new Set(APPS.flatMap((a) => loadedSheets(`src/apps/${a}/main.tsx`)))]);
    for (const hook of Object.keys(HOOKS)) {
      expect(everySheet.has(hook), hook).toBe(false);
      expect(everyScreen, hook).toContain(hook);
    }
    for (const c of Object.keys(CONTEXT)) {
      expect(everySheet.has(c), c).toBe(true);
      expect(everySheet.own(c), c).toBe(false);
      expect(everyScreen, c).toContain(c);
    }
  });
});
