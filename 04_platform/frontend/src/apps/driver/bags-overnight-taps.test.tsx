// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { EndShiftSheet } from './screens/EndShiftSheet';
import { endAboardRefusal } from './logic';

/*
 * 2026-12-18 (L97) — BAGS KEPT ABOARD OVERNIGHT, AS THE DRIVER'S COUNTRY SETS IT. Where its staff switched it off, "End your shift?" says
 * the bags go to a hub or shop first and the button stays shut (the server refuses it the same, a shift ended with no signal included).
 * Where they ask where the bags are kept, the sheet asks it after the reason, and the place goes with the reason.
 */
const DID = 'did:sbg:driver:amos';
const bag = (id: string) => ({ id, kind: 'tote', status: 'in_transit', parcels: 2 });
const stateWith = (bagsOvernight?: { allowed: boolean; askWhereKept: boolean }) => ({
  busy: null,
  driver: { did: DID },
  vehicle: { plate: 'KDA 123X' },
  session: { active: true, ...(bagsOvernight ? { bagsOvernight } : {}) },
  claims: [bag('BAG-1'), bag('BAG-2')],
});

describe('“End your shift?” with bags aboard, as the country sets it', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => {
      if (host) render(null, host);
    });
    document.body.innerHTML = '';
  });
  async function mount(state: unknown, endShift = vi.fn(async () => undefined)) {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<EndShiftSheet open onClose={() => undefined} state={state as never} actions={{ endShift, endKept: vi.fn() } as never} />, host);
    });
    return { sheet: document.querySelector('[data-end-sheet]')!, endShift };
  }

  it('not allowed: says to hand the bags in at a hub or shop, offers no reasons, and the button stays shut', async () => {
    const { sheet, endShift } = await mount(stateWith({ allowed: false, askWhereKept: false }));
    expect(sheet.querySelector('[data-end-not-allowed]')).toBeTruthy();
    expect(sheet.textContent).toContain(t('driver.endAboard.notAllowed', { count: 2 }));
    expect(sheet.querySelector('[data-end-aboard]')).toBeNull();
    const end = withText(sheet, 'button', t('driver.home.endConfirm')) as HTMLButtonElement;
    expect(end.disabled).toBe(true);
    await tap(end);
    expect(endShift).not.toHaveBeenCalled();
  });

  it('asked where they are kept: the place is asked after the reason, and goes with it', async () => {
    const { sheet, endShift } = await mount(stateWith({ allowed: true, askWhereKept: true }));
    expect(sheet.querySelector('[data-end-where]')).toBeTruthy();
    expect(sheet.textContent).toContain(t('driver.endAboard.whereHint'));
    await tap(withText(sheet, 'button', t('driver.endAboard.reason.closed')));
    expect(sheet.textContent).toContain(t('driver.endAboard.whereFirst'));
    expect((withText(sheet, 'button', t('driver.home.endConfirm')) as HTMLButtonElement).disabled).toBe(true);
    await tap(withText(sheet, 'button', t('driver.endAboard.where.vehicle_guarded')));
    await tap(withText(sheet, 'button', t('driver.home.endConfirm')));
    expect(endShift).toHaveBeenCalledWith(undefined, { reason: 'closed', keptWhere: 'vehicle_guarded' });
  });

  it('where the country does not ask, nothing is asked and no place is sent', async () => {
    const { sheet, endShift } = await mount(stateWith());
    expect(sheet.querySelector('[data-end-where]')).toBeNull();
    await tap(withText(sheet, 'button', t('driver.endAboard.reason.breakdown')));
    await tap(withText(sheet, 'button', t('driver.home.endConfirm')));
    expect(endShift).toHaveBeenCalledWith(undefined, { reason: 'breakdown' });
  });

  it('the server’s refusals are read: not allowed with its count, and a place missing', () => {
    expect(endAboardRefusal({ code: 'INVALID_STATE', params: { field: 'bagsOvernight', count: 3, bags: ['A', 'B', 'C'] } }, 'said')).toEqual({ notAllowed: true, aboard: 3, bags: ['A', 'B', 'C'], said: 'said' });
    expect(endAboardRefusal({ code: 'FIELD_REQUIRED', params: { field: 'keptWhere' } }, 'said')).toEqual({ needsWhere: true, said: 'said' });
  });
});
