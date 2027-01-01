import type { ComponentChildren } from 'preact';
import { Fragment } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { stamp } from './stamp';

/*
 * 2026-12-25 — ONE SHAPE FOR EVERY LIST OF RECORDS (the owner, after Cases became a table: "continue fixing the console pages
 * until none is left.").
 *
 * A list of records was a column of cards, and every screen built its cards its own way: a name, a tag somewhere, and one grey
 * line that ran three facts together. Nothing stood under anything, so a reader could not run an eye down "who" or "since when".
 *
 * Here a list of records is a table: every fact in its own column under a heading that stays while the list scrolls, the row's
 * name the control that opens it, and what is open marked the one way the console marks a choice. On a phone the same table
 * stacks, each cell under its heading. A screen says WHAT its columns are; how a table is drawn is said once, here.
 *
 * Three pieces, and no screen writes this markup by hand (standard.test.ts holds it):
 *   <Queue>    a list of records.
 *   <Facts>    the fields of one record, each under its name.
 *   <Moments>  what happened to it, a moment a line, the times under each other.
 *
 * Their rules are in tower.css, not the console's own sheet: the Business app hosts console screens (its depots, an import, a
 * company's papers) and loads that sheet.
 */

/** Left out of a list of columns or facts without a branch around it: `cond && {…}`, whatever `cond` is when it does not hold. */
type Skip = null | false | undefined | 0 | '';

/** One column of a queue. */
export interface QueueCol<R> {
  /** The heading: said once over the column, and again inside each cell when the table is stacked on a phone. */
  head: string;
  /** What the cell shows for a row. */
  cell: (row: R) => ComponentChildren;
  /** A second, quieter line under it — for words that explain the first, never for another fact (a fact gets a column). */
  sub?: (row: R) => ComponentChildren;
  /** The column that names the row. With `onOpen` its cell is the control that opens the row. One a table. */
  lead?: boolean;
  /** A number, an amount, a time: set to the end, in figures of one width. */
  num?: boolean;
  /** Free words — a reason, a note: they wrap, and never widen the table. */
  words?: boolean;
}

/** The columns of a queue, as a screen writes them: some left out by a condition. */
export type QueueCols<R> = ReadonlyArray<QueueCol<R> | Skip>;

interface QueueProps<R> {
  rows: readonly R[];
  cols: QueueCols<R>;
  /** What tells one row from another: also what `openKey` names. */
  rowKey: (row: R) => string;
  /** The row that is open, by its key: it wears the chosen state. */
  openKey?: string | null;
  /** Opening a row: by its name for the keyboard, anywhere on it for the pointer. A button inside the row keeps its own tap. */
  onOpen?: (row: R) => void;
  /** What opens UNDER a row, inside the table — a form, an editor. Nothing for a row with nothing open. */
  under?: (row: R) => ComponentChildren;
  /** Attributes of a row: what a test or a guide finds it by; a `class` of its own (`is-sought`) is kept beside the chosen state. */
  rowProps?: (row: R) => Record<string, string | number | boolean | undefined>;
  /** Attributes of the box around the table. */
  [data: `data-${string}`]: string | boolean | undefined;
}

/** Nothing to show: what a condition that did not hold leaves behind in JSX — alone, in a list, or inside `<>…</>`. */
function nothing(x: ComponentChildren): boolean {
  if (x === null || x === undefined || x === false || x === true || x === '') return true;
  if (Array.isArray(x)) return x.every(nothing);
  if (typeof x === 'object' && 'type' in x && x.type === Fragment) return nothing((x.props as { children?: ComponentChildren }).children);
  return false;
}

/** The page a list's headings can stick to: none where something between them scrolls by itself, or where another list holds this one. */
function pageOf(box: HTMLElement): HTMLElement | null {
  for (let el = box.parentElement; el; el = el.parentElement) {
    if (el.classList.contains('cons__main')) return el;
    if (el.classList.contains('twr-queue')) return null;
    const own = getComputedStyle(el);
    if (/auto|scroll|hidden/.test(`${own.overflowX} ${own.overflowY}`)) return null;
  }
  return null;
}

/**
 * 2027-01-01 — THE HEADINGS STAY WHILE THE PAGE SCROLLS (the owner, of the list of companies: "not sticky when the page scrolls"). A list
 * with its own height holds them by itself; a longer one is a box that scrolls sideways, and a heading sticks to the nearest box that
 * scrolls, so it went up with the page. Where the whole table fits its place nothing has to scroll sideways: the box is marked
 * `data-held`, and tower.css lets its headings stick to the page. Too wide for its place, it stays a box of its own, as it was; and so it
 * does while anything else on the page is too wide, which the page has to scroll sideways for.
 */
function useHeldHeadings(on: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    const table = box?.querySelector('table');
    const page = box && pageOf(box);
    if (!on || !box || !table || !page) return undefined;
    const look = () => box.toggleAttribute('data-held', table.offsetWidth <= box.clientWidth && page.scrollWidth <= page.clientWidth);
    look();
    if (typeof ResizeObserver !== 'function') return () => box.removeAttribute('data-held');
    const sizes = new ResizeObserver(look);
    sizes.observe(box);
    sizes.observe(table);
    // Whatever opens or closes elsewhere on the page changes its height.
    sizes.observe(page);
    return () => {
      sizes.disconnect();
      box.removeAttribute('data-held');
    };
  }, [on]);
  return ref;
}

/** What answers a tap by itself: a tap on one of these inside a row is not a tap on the row. */
const OWN_TAP = 'button, a, input, textarea, select, label, summary';

export function Queue<R>({ rows, cols, rowKey, openKey, onOpen, under, rowProps, ...box }: QueueProps<R>) {
  const shown = cols.filter((c): c is QueueCol<R> => Boolean(c));
  const over = Boolean(onOpen && !under);
  const ref = useHeldHeadings(rows.length > 0 && !over);
  // Headings over no rows say nothing: what a screen says about an empty list is the screen's to say.
  if (!rows.length) return null;
  // An overview over a detail keeps to its own height (tower.css); a table with a form open inside it does not.
  const cls = ['twr-queue', onOpen ? 'twr-queue--opens' : '', over ? 'twr-queue--over' : ''].filter(Boolean).join(' ');
  return (
    <div ref={ref} class={cls} {...box}>
      <table class="ctbl ctbl--stack">
        <thead>
          <tr>
            {shown.map((c, i) => (
              <th key={i} scope="col" class={c.num ? 'ctbl__num' : undefined}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            const open = openKey != null && openKey === key;
            const below = under ? under(row) : null;
            const has = !nothing(below);
            const { class: own, ...attrs } = rowProps ? rowProps(row) : ({} as Record<string, string | number | boolean | undefined>);
            return (
              <Fragment key={key}>
                <tr
                  {...attrs}
                  class={[open || has ? 'is-open' : '', typeof own === 'string' ? own : ''].filter(Boolean).join(' ') || undefined}
                  onClick={
                    onOpen
                      ? (e) => {
                          if (!(e.target as HTMLElement).closest(OWN_TAP)) onOpen(row);
                        }
                      : undefined
                  }
                >
                  {shown.map((c, i) => {
                    const what = c.cell(row);
                    const more = c.sub ? c.sub(row) : null;
                    // A cell with nothing in it says nothing: stacked on a phone, a heading over nothing is a line of noise.
                    if (nothing(what) && nothing(more)) return <td key={i} />;
                    const cell = [c.num ? 'ctbl__num' : '', c.words ? 'twr-queue__what' : ''].filter(Boolean).join(' ');
                    return (
                      <td key={i} class={cell || undefined}>
                        <span class="ctbl__lbl">{c.head}</span>
                        {c.lead && onOpen ? (
                          <button type="button" class="ctbl__pick ctbl__lead" aria-pressed={open || has} onClick={() => onOpen(row)}>
                            {what}
                          </button>
                        ) : c.lead ? (
                          <span class="ctbl__lead">{what}</span>
                        ) : (
                          what
                        )}
                        {nothing(more) ? null : <div class="ctbl__sub">{more}</div>}
                      </td>
                    );
                  })}
                </tr>
                {has ? (
                  <tr class="is-open ctbl__editor">
                    <td colSpan={shown.length}>{below}</td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** One field of a record: its name, and what it holds. A field that holds nothing is left out. */
export type Fact = readonly [name: string, value: ComponentChildren];

/** The fields of one record, each under its name. */
export function Facts({ rows, ...list }: { rows: ReadonlyArray<Fact | Skip>; [data: `data-${string}`]: string | boolean | undefined }) {
  const shown = rows.filter((r): r is Fact => Boolean(r) && !nothing((r as Fact)[1]));
  if (!shown.length) return null;
  return (
    <dl class="cons__facts" {...list}>
      {shown.map(([name, value], i) => (
        <div class="cons__fact" key={i}>
          <dt class="cons__factk">{name}</dt>
          <dd class="cons__factv">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One thing that happened: when, and what. */
export interface Moment {
  at: string | number | Date | null | undefined;
  what: ComponentChildren;
}

/** What happened, a moment a line: the times under each other, each written the one way the console writes a time. */
export function Moments({ rows, ...list }: { rows: ReadonlyArray<Moment | Skip>; [data: `data-${string}`]: string | boolean | undefined }) {
  const shown = rows.filter((r): r is Moment => Boolean(r));
  if (!shown.length) return null;
  return (
    <dl class="twr-moments" {...list}>
      {shown.map((m, i) => (
        <Fragment key={i}>
          <dt class="twr-moments__at">{stamp(m.at)}</dt>
          <dd class="twr-moments__what">{m.what}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
