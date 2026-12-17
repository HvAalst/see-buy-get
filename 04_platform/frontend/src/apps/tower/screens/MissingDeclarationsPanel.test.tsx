// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import type { MissingDeclarationRow } from '../../../shared/recordDeclaration';
import { MissingDeclarationsPanel } from './MissingDeclarationsPanel';

/*
 * 2026-12-16 — A DECLARATION MISSING, ON THE VETTING QUEUE (MissingDeclarationsPanel.tsx): read a page at a time from the server;
 * a shop or a hub says whether its owner was asked; a driver's record is checked by staff in two taps, and the list read again.
 */
let rows: MissingDeclarationRow[] = [];
const asked: string[] = [];
const checked: string[] = [];
// The server as ListPageInterceptor answers: a page of the rows matching the words, and how many there are.
const sbg = {
  request: async (fn: (c: unknown) => unknown) =>
    fn({
      GET: async (path: string, init: { params?: { query?: { q?: string; limit?: string; offset?: string } } }) => {
        asked.push(path);
        const q = init.params?.query ?? {};
        const found = rows.filter((r) => !q.q || r.name.includes(q.q));
        const offset = Number(q.offset ?? 0);
        return { data: { items: found.slice(offset, offset + Number(q.limit ?? 20)), total: found.length } };
      },
      POST: async (path: string) => {
        checked.push(path);
        rows = rows.filter((r) => !path.includes(encodeURIComponent(r.id)));
        return { data: { ok: true } };
      },
    }),
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
let root: HTMLDivElement;
const draw = async (props: { onShowFleet?: (did: string) => void; fleetListed?: (did: string) => boolean; now?: number } = {}) => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<MissingDeclarationsPanel client={{ client: { sbg } } as never} {...props} />, root));
  await settle();
};
afterEach(() => {
  render(null, root);
  root.remove();
  asked.length = 0;
  checked.length = 0;
});

describe('declarations missing, on the vetting queue', () => {
  it('says nothing at all while nobody’s declaration is missing', async () => {
    rows = [];
    await draw();
    expect(asked).toEqual(['/v1/sbg/record-declarations/missing']);
    expect(root.textContent).not.toContain(t('tower.recordMissing.title'));
  });

  it('a shop asked, a hub not asked yet, a driver checked by staff in two taps — and gone from the list', async () => {
    rows = [
      { kind: 'shop', id: 'did:shop:1', name: 'Amani Duka', country: 'KE', askedAt: '2026-12-16T08:00:00.000Z' },
      { kind: 'hub', id: 'mdp_1', name: 'Sort One', country: 'KE' },
      { kind: 'driver', id: 'did:drv:1', name: 'Baraka', country: 'KE' },
    ];
    await draw();
    const text = root.textContent ?? '';
    expect(text).toContain(t('tower.recordMissing.title'));
    expect(text).toContain(t('tower.recordMissing.count', { n: 3 }));
    expect(text).toContain(t('tower.recordMissing.notAskedYet'));
    expect(text).toContain(t('tower.recordMissing.driverHow'));
    // Only the driver's row has a button: a shop or a hub declares it itself.
    expect([...root.querySelectorAll('button')].filter((b) => b.textContent === t('tower.recordMissing.check'))).toHaveLength(1);
    await tap(withText(root, 'button', t('tower.recordMissing.check')));
    expect(root.textContent).toContain(t('tower.recordMissing.confirm'));
    expect(checked).toEqual([]);
    await tap(withText(root, 'button', t('tower.recordMissing.checked')));
    await settle();
    expect(checked).toEqual([`/v1/sbg/fleet/drivers/${encodeURIComponent('did:drv:1')}/record-checked`]);
    expect(root.textContent).not.toContain('Baraka');
  });

  it('2026-12-17 (round 4) — a fleet office past the limit: named, its drivers counted, how long it waited; called or shown in one tap, never ticked by staff', async () => {
    const NOW = Date.parse('2026-12-17T09:00:00.000Z');
    rows = [{ kind: 'fleet', id: 'did:fleet:1', name: 'Haraka Fleet', country: 'KE', askedAt: '2026-11-13T09:00:00.000Z', missingSince: '2026-11-13T09:00:00.000Z', drivers: 2, phone: '+254 700 000 001' }];
    const shown: string[] = [];
    await draw({ now: NOW, onShowFleet: (did) => shown.push(did) });
    const text = root.textContent ?? '';
    expect(text).toContain('Haraka Fleet');
    expect(text).toContain(t('tower.recordMissing.kind.fleet'));
    expect(text).toContain(t('tower.recordMissing.fleetWaited', { n: 2, days: 34 }));
    expect(text).toContain(t('tower.recordMissing.fleetHow'));
    // Staff chase the office: no tick of its drivers is offered here.
    expect(withText(root, 'button', t('tower.recordMissing.check'))).toBeUndefined();
    // Its number is called in one tap, never printed.
    const call = withText(root, 'a', t('tower.recordMissing.callOffice')) as HTMLAnchorElement;
    expect(call.getAttribute('href')).toBe('tel:+254700000001');
    expect(text).not.toContain('700 000 001');
    await tap(withText(root, 'button', t('tower.recordMissing.showFleet')));
    expect(shown).toEqual(['did:fleet:1']);
  });

  it('2026-12-17 — "Show the fleet" only where the fleet has a row on this screen to show; "Call the office" only with a number', async () => {
    rows = [{ kind: 'fleet', id: 'did:fleet:2', name: 'Pole Fleet', country: 'KE', askedAt: '2026-11-13T09:00:00.000Z', drivers: 1 }];
    await draw({ onShowFleet: () => undefined, fleetListed: () => false });
    expect(root.textContent).toContain('Pole Fleet');
    expect(withText(root, 'button', t('tower.recordMissing.showFleet'))).toBeUndefined();
    expect(withText(root, 'a', t('tower.recordMissing.callOffice'))).toBeUndefined();
  });
});
