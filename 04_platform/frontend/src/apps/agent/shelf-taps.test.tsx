// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { ShelfScreen } from './screens/ShelfScreen';
import type { ShelfSlotView } from './types';

/*
 * 2026-12-01 — THE SHELF, TAPPED THROUGH ON A PAGE (the owner: "i wonder if they could click the grid and see which
 * parcels are in their storage shelf"; then "ADD THE PAGE SIMULATOR"). A taken slot is tapped, its parcel is tapped,
 * and Hand out is asked for that parcel; an empty slot is tapped and becomes a bundle slot. Two taps on one grid that
 * must never be taken for each other.
 */
const grid: ShelfSlotView[] = [
  { label: 'Red-1', color: 'Red', row: 1, col: 1, occupiedBy: 'P-1' },
  { label: 'Red-2', color: 'Red', row: 2, col: 1 },
  { label: 'Red-3', color: 'Red', row: 3, col: 1 },
  { label: 'Orange-1', color: 'Orange', row: 1, col: 2 },
  { label: 'Orange-2', color: 'Orange', row: 2, col: 2 },
  { label: 'Orange-3', color: 'Orange', row: 3, col: 2 },
];

describe('the shelf screen, tapped', () => {
  let host: HTMLElement;
  const did: string[] = [];
  const mount = async () => {
    did.length = 0;
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(
        <ShelfScreen
          state={{ shelf: { grid, capacity: 6, free: 5 }, shelfState: 'ready', shopParcels: [{ parcelId: 'P-1', readyAt: '2026-11-28T09:00:00Z', status: 'Ready_For_Pickup' }], error: null, busy: null, agent: null } as never}
          actions={{
            loadShelf: () => undefined,
            saveShelf: (...a: unknown[]) => void did.push(`save:${JSON.stringify(a)}`),
            saveBagBays: () => undefined,
            go: (s: string) => void did.push(`go:${s}`),
            findRelease: async (id: string) => void did.push(`find:${id}`),
          } as never}
        />,
        host,
      );
    });
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const cell = (place: string) => withText(document, 'button.shelfcell', place);

  it('a taken slot opens with its parcel; the parcel, tapped, is handed to Hand out', async () => {
    await mount();
    expect(document.querySelector('.sheet')).toBeNull();
    await tap(cell('A1'));
    const sheet = document.querySelector('.sheet');
    expect(sheet?.textContent).toContain(t('agent.shelf.inSlotTitle', { slot: 'Red-1 · A1' }));
    expect(sheet?.textContent).toContain('P-1');
    // A taken slot is never switched to a bundle slot by that tap.
    expect(cell('A1')?.getAttribute('aria-pressed')).toBeNull();

    await tap(document.querySelector('.sheet button.row'));
    expect(did).toEqual(['go:release', 'find:P-1']);
    expect(document.querySelector('.sheet')).toBeNull();
  });

  it('an empty slot becomes a bundle slot and back, opens nothing, and is saved as one', async () => {
    await mount();
    expect(cell('B2')?.getAttribute('aria-pressed')).toBe('false');
    await tap(cell('B2'));
    expect(cell('B2')?.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.sheet')).toBeNull();

    await tap(withText(document, 'button', t('agent.shelf.save')));
    expect(did).toEqual(['save:[3,2,["Orange-2"]]']);

    await tap(cell('B2'));
    expect(cell('B2')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('a column added shows its letter and its colour at once', async () => {
    await mount();
    expect(cell('C1')).toBeUndefined();
    const more = [...document.querySelectorAll(`button[aria-label="${t('agent.shelf.increase')}"]`)][1];
    await tap(more);
    expect(cell('C1')).toBeDefined();
    expect(document.querySelector('.shelfcols')?.textContent).toContain(t('common.shelf.colour.amber'));
  });
});
