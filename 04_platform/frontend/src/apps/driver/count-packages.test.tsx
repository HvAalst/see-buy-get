// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { withText } from '../../shared/taps';
import { countAsked, countedOf, NOT_COUNTED } from './screens/CountPackages';
import { LoadsScreen } from './screens/LoadsScreen';
import type { DriverActions, DriverState } from './useDriverApp';
import type { Claimable } from './types';

/*
 * 2026-12-24 — A LOAD OF SEVERAL PACKAGES IS COUNTED AS IT IS TAKEN OVER (the owner: "one delivery could exist of 3 or whatever colli").
 * The carrier answers for the number it took over (CMR Art. 8), so the driver says it before the goods leave: one tap where it is
 * right, the number counted where it is not — and it is told then that the count goes on the note.
 */
const claim = (over: Partial<Claimable> = {}): Claimable =>
  ({ kind: 'freight', ref: 'frt_1', code: 'FRT-1', status: 'claimed', pickupLabel: 'Utrecht yard', destLabel: 'Breda store', weightKg: 800, packages: 4, loadChecklist: [{ key: 'tied', label: 'Tied down' }], packageLines: [{ count: 3, kind: 'euro_pallet', weightKg: 240 }, { count: 1, kind: 'roll_cage', weightKg: 80 }], ...over }) as unknown as Claimable;

describe('which loads are counted', () => {
  it('several packages at the pickup; not one, not a loose load, not at the door, and not at an airline’s shed, which asks its own', () => {
    expect(countAsked(claim())).toBe(4);
    expect(countAsked(claim({ packages: 1 }))).toBe(0);
    expect(countAsked(claim({ packages: undefined }))).toBe(0);
    expect(countAsked(claim({ status: 'in_transit' }))).toBe(0);
    expect(countAsked(claim({ airTerminal: { side: 'collection' } as Claimable['airTerminal'] }))).toBe(0);
    expect(countAsked(claim({ airTerminal: { side: 'acceptance' } as Claimable['airTerminal'] }))).toBe(4);
    expect(countAsked(null)).toBe(0);
  });

  it('a count is every one of them, or a whole number of at least one', () => {
    expect(countedOf(NOT_COUNTED, 4)).toBeNull();
    expect(countedOf({ all: true, other: null }, 4)).toBe(4);
    expect(countedOf({ all: false, other: '3' }, 4)).toBe(3);
    for (const other of ['', '0', '2.5', 'x']) expect(countedOf({ all: false, other }, 4), other).toBeNull();
  });
});

describe('at the pickup', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const open = async (c: Claimable) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const pickupFreight = vi.fn(async (_ref: string, _check: Record<string, unknown>) => undefined);
    const uploadPhoto = vi.fn(async () => 'med_1');
    const state = { vehicle: { vehicleClass: 'truck', capacityKg: 9000, plate: 'KDC 123C' }, driver: { badgeId: 'B-1' }, remaining: 8100, claims: [c], departures: [], held: {}, coming: {}, session: { currency: 'KES' }, busy: null, error: null } as unknown as DriverState;
    const actions = new Proxy({ pickupFreight, uploadPhoto } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? vi.fn(async () => undefined) }) as unknown as DriverActions;
    await act(async () => render(<LoadsScreen state={state} actions={actions} />, host));
    // 2026-12-27 — the load opened from the list, then the one step at its sheet's foot.
    await act(async () => (document.querySelector('button.loadrow') as HTMLButtonElement).click());
    await act(async () => (document.querySelector('.loadsheet__foot .btn--primary') as HTMLButtonElement).click());
    return { pickupFreight };
  };
  const radio = (words: string) => withText(document.body, 'label', words)?.querySelector('input') as HTMLInputElement;
  const pick = (words: string) =>
    act(async () => {
      radio(words).checked = true;
      radio(words).dispatchEvent(new Event('change', { bubbles: true }));
    });

  it('the packages are listed, and the driver is asked to count them before anything else is said to be missing of them', async () => {
    await open(claim());
    expect(document.body.textContent).toContain(t('driver.count.hint', { n: 4 }));
    expect(document.body.textContent).toContain(`3 × ${t('packages.kind.euro_pallet')}`);
    expect(document.body.textContent).toContain(`1 × ${t('packages.kind.roll_cage')}`);
    expect(document.querySelector('#counted-frt_1')).toBeNull();
    await pick(t('driver.count.all', { n: 4 }));
    expect(radio(t('driver.count.all', { n: 4 })).checked).toBe(true);
  });

  it('another number is asked for, and told that it goes on the note', async () => {
    await open(claim());
    await pick(t('driver.count.other'));
    const field = document.querySelector('#counted-frt_1') as HTMLInputElement;
    expect(field).toBeTruthy();
    expect(document.body.textContent).not.toContain(t('driver.count.differsDetail'));
    await act(async () => {
      field.value = '3';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(document.body.textContent).toContain(t('driver.count.differs', { counted: 3, n: 4 }));
    expect(document.body.textContent).toContain(t('driver.count.differsDetail'));
  });

  it('says how the packages are told apart: the receiver’s name on each, or the sender’s own labels', async () => {
    await open(claim({ marking: 'name', forName: 'Achieng Otieno' }));
    expect(document.body.textContent).toContain(t('driver.loads.named', { name: 'Achieng Otieno' }));
    expect(document.body.textContent).toContain(t('driver.loads.namedDetail'));
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    await open(claim({ marking: 'own' }));
    expect(document.body.textContent).toContain(t('driver.loads.ownLabelsDetail'));
  });

  /** Everything else the pickup asks: the check ticked and the photo taken. */
  const theRest = async () => {
    await act(async () => (document.querySelector('.checkgate__item') as HTMLButtonElement).click());
    await act(async () => {
      const file = document.querySelector('#sec-frt_1') as HTMLInputElement;
      Object.defineProperty(file, 'files', { configurable: true, value: [new File(['x'], 'load.jpg', { type: 'image/jpeg' })] });
      file.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((done) => setTimeout(done, 0));
    });
  };
  const confirm = () => withText(document.body, 'button', t('driver.loads.confirmPickup')) as HTMLButtonElement;

  it('the goods are not taken over before they are counted, and the count goes with them', async () => {
    const { pickupFreight } = await open(claim());
    await theRest();
    expect(confirm().disabled).toBe(true);
    expect(document.body.textContent).toContain(t('driver.count.first'));
    await pick(t('driver.count.other'));
    expect(confirm().disabled).toBe(true);
    await act(async () => {
      const field = document.querySelector('#counted-frt_1') as HTMLInputElement;
      field.value = '3';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(confirm().disabled).toBe(false);
    await act(async () => confirm().click());
    expect(pickupFreight).toHaveBeenCalledWith('frt_1', { confirmed: ['tied'], securementPhotoId: 'med_1', countedPieces: 3 });
  });

  it('one tap where every package is there; one package goes with no count at all', async () => {
    const several = await open(claim());
    await theRest();
    await pick(t('driver.count.all', { n: 4 }));
    await act(async () => confirm().click());
    expect(several.pickupFreight.mock.calls[0][1]).toMatchObject({ countedPieces: 4 });
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    const one = await open(claim({ packages: 1 }));
    await theRest();
    await act(async () => confirm().click());
    expect(one.pickupFreight.mock.calls[0][1]).not.toHaveProperty('countedPieces');
  });

  it('one package is not counted', async () => {
    await open(claim({ packages: 1, packageLines: [{ count: 1, kind: 'piece', weightKg: 800 }] }));
    expect(document.body.textContent).not.toContain(t('driver.count.title'));
  });
});
