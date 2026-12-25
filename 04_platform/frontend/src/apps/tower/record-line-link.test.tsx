// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { followLink, intentOf, onLaunch, resetLaunchForTests, withoutIntent } from '../../shared/launch';
import type { MissingDeclarationRow } from '../../shared/recordDeclaration';
import { MissingDeclarationsPanel } from './screens/MissingDeclarationsPanel';

/*
 * 2026-12-17 (round 5, V2) — A STAFF NOTICE ABOUT ONE FLEET OFFICE PAST THE LIMIT OPENS ITS LINE. The link `?go=approvals&record=<office>`
 * opens Approvals; the office's line of missing declarations is marked "This one" in words and by its edge, and brought into sight. The
 * list is paged: an office not on the page shown is searched for, and found wherever it stood.
 */
let rows: MissingDeclarationRow[] = [];
const searched: string[] = [];
// The server as ListPageInterceptor answers: every word of the row is searched (its id too), a page at a time.
const sbg = {
  request: async (fn: (c: unknown) => unknown) =>
    fn({
      GET: async (_path: string, init: { params?: { query?: { q?: string; limit?: string; offset?: string } } }) => {
        const q = init.params?.query ?? {};
        if (q.q) searched.push(q.q);
        const found = rows.filter((r) => !q.q || `${r.id} ${r.name}`.includes(q.q));
        const offset = Number(q.offset ?? 0);
        return { data: { items: found.slice(offset, offset + Number(q.limit ?? 20)), total: found.length } };
      },
    }),
};
const fleet = (n: number): MissingDeclarationRow => ({ kind: 'fleet', id: `did:fleet:${n}`, name: `Fleet ${String(n).padStart(2, '0')}`, country: 'KE', askedAt: '2026-11-01T08:00:00.000Z', missingSince: '2026-11-01T08:00:00.000Z', drivers: 2 });
const scrolled: Element[] = [];
let root: HTMLDivElement | undefined;
let stop: () => void;
beforeEach(() => {
  (Element.prototype as unknown as { scrollIntoView: (this: Element) => void }).scrollIntoView = function (this: Element) {
    scrolled.push(this);
  };
  // The console's navigation listens for the screen, as useOpenFromLink does: the notice's link leads somewhere here.
  stop = onLaunch('go', () => undefined);
});
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
  stop();
  resetLaunchForTests();
  scrolled.length = 0;
  searched.length = 0;
});
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const draw = async () => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<MissingDeclarationsPanel client={{ client: { sbg } } as never} />, root!));
  await settle();
};
const marked = () => [...root!.querySelectorAll('tr[aria-current="true"]')] as HTMLElement[];

describe('a staff notice about one fleet office', () => {
  it('names the office beside the screen, a record’s own id — and leaves the address clean', () => {
    expect(intentOf('/?go=approvals&record=did%3Afleet%3A1')).toEqual({ go: 'approvals', record: 'did:fleet:1' });
    expect(intentOf('/?go=approvals&record=<script>')).toEqual({ go: 'approvals' });
    expect(withoutIntent('https://console.test/?go=approvals&record=did%3Afleet%3A1&keep=1')).toBe('/?keep=1');
  });

  it('opens its line on Approvals, marked in words and by its edge, brought into sight', async () => {
    rows = [{ kind: 'shop', id: 'did:shop:1', name: 'Amani Duka', country: 'KE' }, fleet(1), fleet(2)];
    await draw();
    expect(marked()).toEqual([]);
    await act(async () => void followLink('/?go=approvals&record=did%3Afleet%3A2'));
    await settle();
    expect(marked()).toHaveLength(1);
    expect(marked()[0].textContent).toContain('Fleet 02');
    expect(marked()[0].textContent).toContain(t('common.thisOne'));
    expect(marked()[0].classList.contains('is-sought')).toBe(true);
    expect(scrolled).toContain(marked()[0]);
    // On the page already: nothing searched.
    expect(searched).toEqual([]);
  });

  it('an office not on the page shown is searched for, and found', async () => {
    rows = Array.from({ length: 30 }, (_, i) => fleet(i + 1));
    await draw();
    await act(async () => void followLink('/?go=approvals&record=did%3Afleet%3A27'));
    // The search is asked a moment after it is typed, as any search is.
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    await settle();
    expect(searched).toContain('did:fleet:27');
    expect(marked()).toHaveLength(1);
    expect(marked()[0].textContent).toContain('Fleet 27');
    expect(scrolled).toContain(marked()[0]);
  });
});
