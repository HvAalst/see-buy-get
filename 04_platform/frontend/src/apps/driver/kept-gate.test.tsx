// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { gateDone, gateForms } from './gateForms';
import { onShift, runDriverApp, standInServer } from './hookHarness';
import { LoadsScreen } from './screens/LoadsScreen';
import type { Claimable } from './types';
import type { DriverActions, DriverState } from './useDriverApp';

/*
 * 2026-12-26 — THE STEPS AT THE GATE ARE NOT LOST (gateForms.ts): closed halfway by the phone, or refused by the server after "Confirm", the
 * same load opens with what was ticked, written and photographed. The delivery code is asked again; another load starts empty.
 */
const AMOS = 'did:sbg:driver:amos';
const claim = (over: Partial<Claimable> = {}): Claimable =>
  ({ kind: 'freight', ref: 'frt_1', code: 'FRT-1', status: 'claimed', pickupLabel: 'Utrecht yard', destLabel: 'Breda store', weightKg: 800, packages: 1, loadChecklist: [{ key: 'tied', label: 'Tied down' }], unloadChecklist: [{ key: 'whole', label: 'All there' }], ...over }) as unknown as Claimable;
const pause = () => act(async () => void (await new Promise((done) => setTimeout(done, 350))));
let host: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
  // A phone that says at once it does not know where it is: a hand-over asks, and is never held up by it.
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_: unknown, no?: () => void) => no?.(), watchPosition: () => 1, clearWatch: () => undefined }, configurable: true });
});
afterEach(async () => {
  if (host) await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const draw = async (claims: Claimable[]) => {
  host = document.createElement('div');
  document.body.append(host);
  const state = { vehicle: { vehicleClass: 'truck', capacityKg: 9000, plate: 'KDC 123C' }, driver: { did: AMOS, badgeId: 'B-1' }, remaining: 8100, claims, departures: [], held: {}, coming: {}, session: { currency: 'KES' }, busy: null, error: null } as unknown as DriverState;
  const actions = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => o[k] ?? vi.fn(async () => undefined) }) as unknown as DriverActions;
  await act(async () => render(<LoadsScreen state={state} actions={actions} />, host));
};
/** 2026-12-27 — a load opened from the list, then the one step at its sheet's foot. */
const openLoad = async (n = 0) => {
  await act(async () => (document.querySelectorAll('button.loadrow')[n] as HTMLButtonElement).click());
  await act(async () => (document.querySelector('.loadsheet__foot .btn--primary') as HTMLButtonElement).click());
};
const typeIn = (id: string, value: string) =>
  act(async () => {
    const el = document.querySelector<HTMLInputElement>(`#${id}`)!;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const valueOf = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)?.value;
const shut = () => act(async () => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

describe('at the pickup', () => {
  it('closed by the phone halfway: the same load opens with it, said so, and "Start again" empties it', async () => {
    await draw([claim()]);
    await openLoad();
    expect(document.body.textContent).not.toContain(t('common.kept.title'));
    await typeIn('res-frt_1', 'One sack torn');
    await pause();
    await act(async () => render(null, host));
    document.body.innerHTML = '';

    await draw([claim(), claim({ ref: 'frt_2', code: 'FRT-2' })]);
    await openLoad(1);
    expect(valueOf('res-frt_2')).toBe('');
    await shut();
    await openLoad(0);
    expect(valueOf('res-frt_1')).toBe('One sack torn');
    expect(document.body.textContent).toContain(t('common.kept.title'));
    await tap(withText(document.body, 'button', t('common.kept.again')));
    expect(valueOf('res-frt_1')).toBe('');
    expect(gateForms(AMOS)!.read('pickup:frt_1')).toBeNull();
  });
});

describe('at the door', () => {
  it('who receives it is back; the delivery code is asked again and is never on the phone', async () => {
    const atDoor = claim({ status: 'in_transit', deliveryCodeNeeded: true } as Partial<Claimable>);
    await draw([atDoor]);
    await openLoad();
    await typeIn('rem-frt_1', 'Left at the gate house');
    await typeIn('code-frt_1', '482615');
    await pause();
    expect(Object.values({ ...localStorage }).join('')).not.toContain('482615');
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    await draw([atDoor]);
    await openLoad();
    expect(valueOf('rem-frt_1')).toBe('Left at the gate house');
    expect(valueOf('code-frt_1')).toBe('');
  });
});

describe('once the server said yes', () => {
  const kept = (at: string) => gateForms(AMOS)!.read(at);
  const fill = () => {
    gateForms(AMOS)!.keep('pickup:frt_1', { receiver: 'x' });
    gateForms(AMOS)!.keep('deliver:frt_1', { receiver: 'x' });
  };

  it('nothing of that check is kept; refused, it stays for the next try', async () => {
    fill();
    const refused = { code: 'INVALID_STATE', status: 400, title: 'No', detail: 'No', retryable: false };
    const no = await runDriverApp(standInServer(onShift({ pickupFreight: { error: refused as never }, deliverFreight: { error: refused as never } })), AMOS);
    await no.act((a) => void a.pickupFreight('frt_1', { confirmed: [], securementPhotoId: 'm' }));
    await no.act((a) => void a.deliverFreight('frt_1', { confirmed: [], receiverName: 'x', podPhotoId: 'm' } as never));
    await pause();
    expect([kept('pickup:frt_1'), kept('deliver:frt_1')]).toEqual([{ receiver: 'x' }, { receiver: 'x' }]);
    await no.stop();

    const yes = await runDriverApp(standInServer(onShift({ pickupFreight: { data: {} }, deliverFreight: { data: {} } })), AMOS);
    await yes.act((a) => void a.pickupFreight('frt_1', { confirmed: [], securementPhotoId: 'm' }));
    await vi.waitFor(() => expect([kept('pickup:frt_1'), kept('deliver:frt_1')]).toEqual([null, { receiver: 'x' }]), { timeout: 4000 });
    await yes.act((a) => void a.deliverFreight('frt_1', { confirmed: [], receiverName: 'x', podPhotoId: 'm' } as never));
    await vi.waitFor(() => expect(kept('deliver:frt_1')).toBeNull(), { timeout: 4000 });
    fill();
    await yes.act((a) => a.signOut());
    expect([kept('pickup:frt_1'), kept('deliver:frt_1')]).toEqual([null, null]);
    await yes.stop();
  });

  it('one load’s is one load’s', () => {
    fill();
    gateDone(AMOS, 'pickup', 'frt_2');
    expect(kept('pickup:frt_1')).toEqual({ receiver: 'x' });
  });
});
