// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { CasesScreen } from './screens/CasesScreen';
import { stamp, standardStamps } from './stamp';
import type { FlagCaseRow } from './cases';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-24 — THE CASES, TAPPED THROUGH AS A TABLE (standard.css; the owner: "Am getting a bit lost on the console pages").
 *
 * A list of records is a table under headings; a state is a tag with a word; the case that is open says which one it is, its fields
 * are facts under the same words as the columns, and what happened to it is a list of moments, each time written one way. All the
 * cases here are made up.
 */
const utc = (h: number, m: number) => new Date(Date.UTC(2026, 11, 22, h, m)).toISOString();

const late: FlagCaseRow = {
  caseId: 'case_1',
  kind: 'Uncollected',
  subject: 'SBG-TEST01',
  detail: 'Waiting at Shop Alfa since 2026-12-22 08:15 UTC',
  severity: 'critical',
  state: 'open',
  openedAt: utc(8, 15),
  openHours: 30,
  escalatedAt: utc(20, 15),
  history: [
    { at: utc(8, 15), act: 'opened' },
    { at: utc(20, 15), act: 'escalated' },
  ],
};
const taken: FlagCaseRow = {
  caseId: 'case_2',
  kind: 'Stagnant_Inventory',
  subject: 'SBG-TEST02',
  detail: 'Left at Shop Beta',
  severity: 'high',
  state: 'taken',
  openedAt: utc(9, 0),
  openHours: 5,
  owner: { name: 'Staff One' },
  history: [
    { at: utc(9, 0), act: 'opened' },
    { at: utc(9, 30), act: 'taken', by: 'Staff One' },
    { at: utc(10, 5), act: 'note', by: 'Staff One', text: 'Called the shop' },
  ],
};
const fresh: FlagCaseRow = { ...taken, caseId: 'case_3', subject: 'SBG-TEST03', severity: 'medium', state: 'open', owner: undefined, openHours: 1, history: [{ at: utc(13, 0), act: 'opened' }] };

function stateOf(over: Partial<TowerState> = {}): TowerState {
  return {
    cases: [late, taken, fresh],
    casesTotal: 3,
    casesWaiting: 2,
    caseKinds: null,
    caseWhich: 'live',
    caseKind: null,
    caseBusy: null,
    caseError: null,
    lostParcels: null,
    loading: false,
    ...over,
  } as TowerState;
}

let host: HTMLElement;
const acts: string[] = [];
const actions = {
  // Who to call about a case is read by its own panel, and tapped through in case-reach-taps.test.tsx.
  client: () => null,
  caseFilter: (which: string, kind: string | null) => void acts.push(`filter ${which} ${kind}`),
  refresh: async () => void acts.push('refresh'),
  caseAct: async (id: string, what: string) => (acts.push(`${what} ${id}`), { ...late, state: 'taken', owner: { name: 'Staff Two' } }),
} as unknown as TowerActions;

async function open(state: TowerState = stateOf()) {
  await act(async () => {
    render(<CasesScreen state={state} actions={actions} />, host);
  });
}
const cells = (row: Element) => [...row.querySelectorAll('td')];
const rowsShown = () => [...host.querySelectorAll('.twr-queue tbody tr')];

beforeEach(() => {
  // The console's own notation, as its entry turns it on (app.tsx).
  standardStamps();
  // A desk: the detail is drawn under the list, with its heading.
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.startsWith('(min-width'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  host = document.createElement('div');
  document.body.appendChild(host);
  acts.length = 0;
});

afterEach(async () => {
  await act(async () => {
    render(null, host);
  });
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  standardStamps(false);
});

describe('the cases are a table', () => {
  it('under five headings, in a box that scrolls by itself so they stay', async () => {
    await open();
    expect(host.querySelector('h1')!.textContent).toBe(t('tower.cases.title'));
    const heads = [...host.querySelectorAll('.twr-queue > table.ctbl thead th')].map((h) => h.textContent);
    expect(heads).toEqual([t('tower.cases.col.priority'), t('tower.cases.col.case'), t('tower.cases.col.about'), t('tower.cases.col.open'), t('tower.cases.col.who')]);
    expect(rowsShown()).toHaveLength(3);
  });

  it('a row says its priority as a tag with a word, the case, what it is about, how long, and who has it', async () => {
    await open();
    const [priority, what, about, openFor, who] = cells(rowsShown()[0]);
    expect(priority.querySelector('.ctag.ctag--danger')!.textContent).toBe(t('tower.cases.severity.critical'));
    expect(what.querySelector('button.ctbl__lead')!.textContent).toBe(t('tower.cases.kind.Uncollected'));
    expect(about.textContent).toContain('SBG-TEST01');
    expect(openFor.textContent).toContain(t('tower.cases.hours', { n: 30 }));
    // Nobody has it and it waited too long: the word, and a tag of its own — never the whole line as an error.
    expect(who.textContent).toContain(t('tower.cases.who.nobody'));
    expect(who.querySelector('.ctag.ctag--danger')!.textContent).toBe(t('tower.cases.act.escalated'));
    expect(who.querySelector('.cerr')).toBeNull();
  });

  it('a case somebody has says their name; a new one says nobody, with no tag', async () => {
    await open();
    const whoOf = (i: number) => cells(rowsShown()[i])[4];
    expect(whoOf(1).textContent).toContain('Staff One');
    expect(cells(rowsShown()[1])[0].querySelector('.ctag.ctag--warn')!.textContent).toBe(t('tower.cases.severity.high'));
    expect(whoOf(2).textContent).toContain(t('tower.cases.who.nobody'));
    expect(whoOf(2).querySelector('.ctag')).toBeNull();
  });

  it('a time the server wrote in a sentence is on the reader’s clock, written the one way', async () => {
    await open();
    const sub = cells(rowsShown()[0])[1].querySelector('.ctbl__sub')!.textContent!;
    expect(sub).toBe(`Waiting at Shop Alfa since ${stamp(late.openedAt)}`);
    expect(sub).not.toContain('UTC');
  });
});

describe('a case that is open says which one it is', () => {
  it('nothing is open until a case is pressed; then its row is marked and a heading carries its name', async () => {
    await open();
    expect(host.querySelector('.twr-detailhead')).toBeNull();
    await tap(rowsShown()[1].querySelector('button.ctbl__lead'));
    expect(rowsShown().map((r) => r.classList.contains('is-open'))).toEqual([false, true, false]);
    expect(rowsShown()[1].querySelector('button.ctbl__lead')!.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.twr-detailhead__t')!.textContent).toBe(`${t('tower.cases.kind.Stagnant_Inventory')} · SBG-TEST02`);
  });

  it('its fields are facts under the same words as the columns', async () => {
    await open();
    await tap(rowsShown()[0].querySelector('button.ctbl__lead'));
    const facts = [...host.querySelectorAll('[data-case-facts] .cons__fact')].map((f) => [f.querySelector('dt')!.textContent, f.querySelector('dd')!.textContent]);
    expect(facts.map((f) => f[0])).toEqual([t('tower.cases.col.priority'), t('tower.cases.col.about'), t('tower.cases.act.opened'), t('tower.cases.col.who')]);
    expect(facts[0][1]).toBe(t('tower.cases.severity.critical'));
    expect(facts[1][1]).toBe('SBG-TEST01');
    expect(facts[2][1]).toContain(stamp(late.openedAt));
    expect(facts[3][1]).toContain(t('tower.cases.who.nobody'));
    expect(facts[3][1]).toContain(t('tower.cases.act.escalated'));
  });

  it('what happened is a moment a line, every time written year-month-day and 24 hours', async () => {
    await open();
    await tap(rowsShown()[1].querySelector('button.ctbl__lead'));
    const list = host.querySelector('[data-case-moments]')!;
    const times = [...list.querySelectorAll('dt.twr-moments__at')].map((d) => d.textContent);
    expect(times).toEqual(taken.history.map((e) => stamp(e.at)));
    for (const time of times) expect(time).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    const what = [...list.querySelectorAll('dd.twr-moments__what')].map((d) => d.textContent);
    expect(what[2]).toContain('Called the shop');
    expect(host.textContent).toContain(t('tower.cases.yourClock'));
  });

  it('Close puts the detail away and unmarks the row', async () => {
    await open();
    await tap(rowsShown()[0].querySelector('button.ctbl__lead'));
    const close = [...host.querySelectorAll('.twr-detailhead button')].find((b) => b.textContent === t('common.close'));
    await tap(close);
    expect(host.querySelector('.twr-detailhead')).toBeNull();
    expect(rowsShown().some((r) => r.classList.contains('is-open'))).toBe(false);
  });

  it('a case somebody takes stays open with its new owner, even when it leaves the page of the list', async () => {
    await open();
    await tap(rowsShown()[0].querySelector('button.ctbl__lead'));
    const take = [...host.querySelectorAll('.twr-detail button')].find((b) => b.textContent === t('tower.cases.take'));
    await tap(take);
    expect(acts).toContain('take case_1');
    // The list is read again after an act, and the case taken is no longer on its first page.
    await open(stateOf({ cases: [taken, fresh], casesTotal: 2 }));
    expect(host.querySelector('.twr-detailhead__t')!.textContent).toContain('SBG-TEST01');
    expect(host.querySelector('[data-case-facts]')!.textContent).toContain('Staff Two');
  });
});

describe('the closed cases, in the same table', () => {
  it('say when each was closed and what happened, under those headings', async () => {
    const done: FlagCaseRow = { ...taken, state: 'done', closedAt: utc(11, 0), history: [...taken.history, { at: utc(11, 0), act: 'done', by: 'Staff One', text: 'Collected' }] };
    await open(stateOf({ cases: [done], casesTotal: 1, caseWhich: 'closed' }));
    const heads = [...host.querySelectorAll('.twr-queue thead th')].map((h) => h.textContent);
    expect(heads.slice(3)).toEqual([t('tower.cases.closed'), t('tower.cases.happened')]);
    const row = cells(rowsShown()[0]);
    expect(row[3].textContent).toContain(stamp(done.closedAt));
    expect(row[4].textContent).toContain('Collected');
  });
});
