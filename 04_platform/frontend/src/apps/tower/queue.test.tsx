// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { ComponentChildren } from 'preact';
import { tap } from '../../shared/taps';
import { Facts, Moments, Queue, type QueueCol } from './Queue';
import { stamp, standardStamps } from './stamp';

/*
 * 2026-12-25 — THE ONE SHAPE OF A LIST OF RECORDS, TAPPED (Queue.tsx; the owner: "continue fixing the console pages until none
 * is left."). Every console screen draws its lists through these three pieces, so what a row does when it is tapped, what a
 * phone reads over each cell and how a time is written are proven once, here. The people and the parcels are made up.
 */
interface Row {
  id: string;
  name: string;
  state: string;
  kg: number;
  note?: string;
}
const ROWS: Row[] = [
  { id: 'r1', name: 'Parcel one', state: 'Waiting', kg: 4, note: 'Left at the gate' },
  { id: 'r2', name: 'Parcel two', state: 'Done', kg: 12 },
];

let host: HTMLElement;
async function draw(what: ComponentChildren) {
  await act(async () => {
    render(what, host);
  });
}
const rowsShown = () => [...host.querySelectorAll('tbody tr')];
const cols = (acted: string[] = []): Array<QueueCol<Row> | false> => [
  { head: 'State', cell: (r) => r.state },
  { head: 'Name', lead: true, cell: (r) => r.name, sub: (r) => r.note },
  false,
  { head: 'Weight', num: true, cell: (r) => `${r.kg} kg` },
  { head: 'Note', words: true, cell: (r) => r.note },
  {
    head: 'Action',
    cell: (r) => (
      <button type="button" data-act onClick={() => void acted.push(`act ${r.id}`)}>
        Weigh again
      </button>
    ),
  },
];

beforeEach(() => {
  standardStamps();
  host = document.createElement('div');
  document.body.appendChild(host);
});

afterEach(async () => {
  await draw(null);
  document.body.innerHTML = '';
  standardStamps(false);
});

describe('a list of records is a table', () => {
  it('each column under its heading, a column left out drawn nowhere', async () => {
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} />);
    const heads = [...host.querySelectorAll('.twr-queue > table.ctbl.ctbl--stack thead th')];
    expect(heads.map((h) => h.textContent)).toEqual(['State', 'Name', 'Weight', 'Note', 'Action']);
    expect(heads.every((h) => h.getAttribute('scope') === 'col')).toBe(true);
    expect(rowsShown()).toHaveLength(2);
    expect(rowsShown()[0].querySelectorAll('td')).toHaveLength(5);
    // A number is set to the end, heading and cell alike.
    expect(heads[2].className).toBe('ctbl__num');
    expect(rowsShown()[0].querySelectorAll('td')[2].className).toBe('ctbl__num');
    // Free words wrap in their own column.
    expect(rowsShown()[0].querySelectorAll('td')[3].className).toBe('twr-queue__what');
  });

  it('every cell carries its heading again, for the phone where the table is stacked', async () => {
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} />);
    const labels = [...rowsShown()[0].querySelectorAll('td')].map((td) => td.querySelector('.ctbl__lbl')?.textContent);
    expect(labels).toEqual(['State', 'Name', 'Weight', 'Note', 'Action']);
  });

  it('a cell with nothing in it says nothing: no heading over a blank', async () => {
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} />);
    const note = rowsShown()[1].querySelectorAll('td')[3];
    expect(note.textContent).toBe('');
    expect(note.querySelector('.ctbl__lbl')).toBeNull();
    // The row still has a cell there: the columns stay under their headings.
    expect(rowsShown()[1].querySelectorAll('td')).toHaveLength(5);
  });

  it('tags that did not apply leave nothing either, written as a list or inside a fragment', async () => {
    const tags: Array<QueueCol<Row>> = [
      { head: 'State', cell: (r) => <>{r.kg > 10 ? <b>Heavy</b> : null}{r.note ? <b>Noted</b> : null}</> },
      { head: 'Marks', cell: (r) => [r.kg > 10 && <b>Heavy</b>, false] },
      { head: 'Name', lead: true, cell: (r) => r.name },
    ];
    await draw(<Queue rows={[{ id: 'r3', name: 'Parcel three', state: 'Waiting', kg: 1 }, ROWS[1]]} cols={tags} rowKey={(r) => r.id} />);
    const [light, heavy] = rowsShown();
    expect([...light.querySelectorAll('td')].map((td) => td.querySelector('.ctbl__lbl')?.textContent ?? null)).toEqual([null, null, 'Name']);
    expect([...heavy.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['StateHeavy', 'MarksHeavy', 'NameParcel two']);
  });

  it('the words that explain a name stand under it, quieter', async () => {
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} />);
    expect(rowsShown()[0].querySelector('td:nth-child(2) .ctbl__sub')!.textContent).toBe('Left at the gate');
    expect(rowsShown()[1].querySelector('td:nth-child(2) .ctbl__sub')).toBeNull();
  });

  it('no rows, no headings over nothing', async () => {
    await draw(<Queue rows={[] as Row[]} cols={cols()} rowKey={(r) => r.id} />);
    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelector('.twr-queue')).toBeNull();
  });

  it('a table whose rows open nothing has no button for a name and is not held to a height', async () => {
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} data-lost-list />);
    expect(host.querySelector('button.ctbl__pick')).toBeNull();
    expect(rowsShown()[0].querySelector('span.ctbl__lead')!.textContent).toBe('Parcel one');
    expect(host.querySelector('.twr-queue')!.className).toBe('twr-queue');
    // What a test or a guide finds the list by is on its box.
    expect(host.querySelector('.twr-queue')!.hasAttribute('data-lost-list')).toBe(true);
  });
});

describe('headings that stay while the page scrolls', () => {
  /** A list on the page, in a box of its own where `inside` says so; its table is as wide as asked, its place 800. */
  const held = async (what: { table?: number; page?: number; inside?: string; onOpen?: boolean }) => {
    const wide = (el: object, name: string, n: number) => Object.defineProperty(el, name, { configurable: true, get: () => n });
    const was = { o: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'), c: Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth') ?? Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth'), s: Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth') ?? Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth') };
    wide(HTMLElement.prototype, 'offsetWidth', what.table ?? 700);
    wide(HTMLElement.prototype, 'clientWidth', 800);
    wide(HTMLElement.prototype, 'scrollWidth', what.page ?? 800);
    try {
      const list = <Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} onOpen={what.onOpen ? () => undefined : undefined} />;
      await draw(<main class="cons__main">{what.inside ? <div style={what.inside}>{list}</div> : list}</main>);
      return host.querySelector('.twr-queue')!.hasAttribute('data-held');
    } finally {
      if (was.o) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', was.o);
      if (was.c) Object.defineProperty(HTMLElement.prototype, 'clientWidth', was.c);
      if (was.s) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', was.s);
    }
  };

  it('a list that fits its place lets them stick to the page', async () => {
    expect(await held({})).toBe(true);
  });

  it('not one too wide for its place, nor one in a box that scrolls by itself, nor one that holds its own', async () => {
    expect(await held({ table: 900 })).toBe(false);
    await draw(null);
    // Something else on the page is too wide: the page has to scroll sideways for it.
    expect(await held({ page: 813 })).toBe(false);
    await draw(null);
    expect(await held({ inside: 'overflow-y: auto' })).toBe(false);
    await draw(null);
    expect(await held({ onOpen: true })).toBe(false);
  });

  it('nor one on no page of the console, or inside another list: two headings would stand over each other', async () => {
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} />);
    expect(host.querySelector('.twr-queue')!.hasAttribute('data-held')).toBe(false);
    await draw(
      <main class="cons__main">
        <Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} under={(r) => (r.id === 'r1' ? <Queue rows={ROWS} cols={cols()} rowKey={(x) => x.id} data-inner /> : null)} />
      </main>,
    );
    expect(host.querySelector('[data-inner]')!.hasAttribute('data-held')).toBe(false);
  });
});

describe('a row that opens a record', () => {
  it('is opened by its name, once', async () => {
    const opened: string[] = [];
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} onOpen={(r) => void opened.push(r.id)} />);
    const name = rowsShown()[1].querySelector('button.ctbl__pick.ctbl__lead')!;
    expect(name.textContent).toBe('Parcel two');
    await tap(name);
    // The name sits inside the row: one tap is one opening, not two (a row that toggles would open and shut).
    expect(opened).toEqual(['r2']);
  });

  it('is opened by a tap anywhere else on it', async () => {
    const opened: string[] = [];
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} onOpen={(r) => void opened.push(r.id)} />);
    await tap(rowsShown()[0].querySelectorAll('td')[2]);
    expect(opened).toEqual(['r1']);
  });

  it('a button inside the row keeps its own tap: it acts, and the row does not open', async () => {
    const opened: string[] = [];
    const acted: string[] = [];
    await draw(<Queue rows={ROWS} cols={cols(acted)} rowKey={(r) => r.id} onOpen={(r) => void opened.push(r.id)} />);
    await tap(rowsShown()[0].querySelector('[data-act]'));
    expect(acted).toEqual(['act r1']);
    expect(opened).toEqual([]);
  });

  it('the open row wears the chosen state and its name says it is pressed; the list keeps to its own height', async () => {
    await draw(<Queue rows={ROWS} cols={cols()} rowKey={(r) => r.id} openKey="r2" onOpen={() => undefined} rowProps={(r) => ({ 'data-row': r.id, class: r.id === 'r1' ? 'is-sought' : undefined })} />);
    // A row's own class (the one a link was looking for) stands beside the chosen state, never instead of it.
    expect(rowsShown().map((r) => r.className)).toEqual(['is-sought', 'is-open']);
    expect(rowsShown().map((r) => r.querySelector('button.ctbl__pick')!.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(host.querySelector('.twr-queue')!.className).toBe('twr-queue twr-queue--opens twr-queue--over');
    expect(rowsShown().map((r) => r.getAttribute('data-row'))).toEqual(['r1', 'r2']);
  });
});

describe('a form that opens under a row', () => {
  it('is a row of its own across every column, under the row it is about; the table is not held to a height', async () => {
    await draw(
      <Queue
        rows={ROWS}
        cols={cols()}
        rowKey={(r) => r.id}
        onOpen={() => undefined}
        under={(r) => (r.id === 'r1' ? <p data-form>Where was it?</p> : null)}
      />,
    );
    const rows = rowsShown();
    expect(rows).toHaveLength(3);
    expect(rows[0].className).toBe('is-open');
    expect(rows[1].className).toBe('is-open ctbl__editor');
    expect(rows[1].querySelector('td')!.getAttribute('colspan')).toBe('5');
    expect(rows[1].querySelector('[data-form]')!.textContent).toBe('Where was it?');
    expect(rows[2].className).toBe('');
    // A form in a box that scrolls is a form half seen.
    expect(host.querySelector('.twr-queue')!.className).toBe('twr-queue twr-queue--opens');
  });

  it('a tap inside the form is not a tap on a row', async () => {
    const opened: string[] = [];
    await draw(
      <Queue
        rows={ROWS}
        cols={cols()}
        rowKey={(r) => r.id}
        onOpen={(r) => void opened.push(r.id)}
        under={(r) => (r.id === 'r1' ? <p data-form>Where was it?</p> : null)}
      />,
    );
    await tap(host.querySelector('[data-form]'));
    expect(opened).toEqual([]);
  });
});

describe('the fields of one record, and what happened to it', () => {
  it('each field under its name; a field that holds nothing is left out', async () => {
    await draw(<Facts data-case-facts rows={[['Name', 'Parcel one'], ['Weight', ''], false, ['Note', null], ['State', <b>Waiting</b>]]} />);
    const list = host.querySelector('dl.cons__facts')!;
    expect(list.hasAttribute('data-case-facts')).toBe(true);
    expect([...list.querySelectorAll('.cons__fact')].map((f) => [f.querySelector('dt.cons__factk')!.textContent, f.querySelector('dd.cons__factv')!.textContent])).toEqual([
      ['Name', 'Parcel one'],
      ['State', 'Waiting'],
    ]);
  });

  it('no fields, no empty box', async () => {
    await draw(<Facts rows={[['Weight', ''], null]} />);
    expect(host.querySelector('dl')).toBeNull();
  });

  it('what happened is a moment a line, each time written the one way the console writes a time', async () => {
    const at = new Date(2026, 11, 24, 22, 37).toISOString();
    await draw(<Moments data-case-moments rows={[{ at, what: 'Taken by Staff One' }, null, { at: null, what: 'Closed' }]} />);
    const list = host.querySelector('dl.twr-moments')!;
    expect(list.hasAttribute('data-case-moments')).toBe(true);
    expect([...list.querySelectorAll('dt.twr-moments__at')].map((d) => d.textContent)).toEqual(['2026-12-24 22:37', stamp(null)]);
    expect([...list.querySelectorAll('dd.twr-moments__what')].map((d) => d.textContent)).toEqual(['Taken by Staff One', 'Closed']);
  });

  it('nothing happened, nothing drawn', async () => {
    await draw(<Moments rows={[]} />);
    expect(host.querySelector('dl')).toBeNull();
  });
});
