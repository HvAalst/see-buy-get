// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { ScannerProps } from '../../shared/ui/Scanner';

/** The camera, stood in for: what it was last given, so a label can be held in front of it. */
const held = vi.hoisted(() => ({ camera: null as unknown }));
vi.mock('../../shared/ui/Scanner', () => ({
  Scanner: (p: ScannerProps) => {
    held.camera = p;
    return p.open ? <div data-camera>{`${p.title} | ${p.said ?? ''} | ${p.counted ?? ''}`}</div> : null;
  },
}));
const camera = () => held.camera as ScannerProps;

import { t } from '../../shared/i18n';
import { keepFile } from '../../shared/keptFiles';
import { withText } from '../../shared/taps';
import { LoadsScreen } from './screens/LoadsScreen';
import type { DriverActions, DriverState } from './useDriverApp';
import type { Claimable } from './types';

/*
 * 2026-12-24 — THE LABELS SCANNED AS THE GOODS CHANGE HANDS (the owner: "Fix both weaknesses"). Held to here: the scan counts them at the
 * pickup and is sent with it; a package of another load is refused in words and by its load; at the door every label is scanned, or said
 * to be checked by hand, and never silently neither; and a load without our label, or of one package, is held up by none of it.
 */
const claim = (over: Partial<Claimable> = {}): Claimable =>
  ({
    kind: 'freight',
    ref: 'frt_1',
    code: 'FRT-1',
    status: 'claimed',
    pickupLabel: 'Utrecht yard',
    destLabel: 'Breda store',
    weightKg: 300,
    packages: 3,
    labelled: true,
    marking: 'labels',
    labels: { key: 'T-AB12CD34EF', of: 3, expected: 3 },
    loadChecklist: [{ key: 'tied', label: 'Tied down' }],
    unloadChecklist: [{ key: 'clear', label: 'Area clear' }],
    ...over,
  }) as unknown as Claimable;
const second = claim({ ref: 'frt_2', code: 'FRT-2', forName: 'Achieng Otieno', labels: { key: 'T-99887766AA', of: 1, expected: 1 } });
const label = (no: number, key = 'T-AB12CD34EF') => `https://track.example.test/?track=${key}&p=${no}`;

let host: HTMLElement;
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  document.body.innerHTML = '';
  // Each test is a check of its own: what one left half done is kept on the phone for the next time that load is opened (gateForms.ts).
  sessionStorage.clear();
  localStorage.clear();
});
const open = async (...claims: Claimable[]) => openWith({}, ...claims);
const openWith = async (over: Record<string, unknown>, ...claims: Claimable[]) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  const pickupFreight = vi.fn(async (_ref: string, _check: Record<string, unknown>) => undefined);
  const deliverFreight = vi.fn(async (_ref: string, _check: Record<string, unknown>) => undefined);
  const uploadPhoto = vi.fn(async () => 'med_1');
  const state = { vehicle: { vehicleClass: 'truck', capacityKg: 9000, plate: 'KDC 123C' }, driver: { did: 'did:sbg:driver:amos', badgeId: 'B-1' }, remaining: 8100, claims, departures: [], held: {}, coming: {}, session: { currency: 'KES' }, busy: null, error: null } as unknown as DriverState;
  const actions = new Proxy({ pickupFreight, deliverFreight, uploadPhoto, ...over } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? vi.fn(async () => undefined) }) as unknown as DriverActions;
  await act(async () => render(<LoadsScreen state={state} actions={actions} />, host));
  // 2026-12-27 — the load opened from the list, then the one step at its sheet's foot.
  await act(async () => (document.querySelector('button.loadrow') as HTMLButtonElement).click());
  await act(async () => (document.querySelector('.loadsheet__foot .btn--primary') as HTMLButtonElement).click());
  return { pickupFreight, deliverFreight };
};
const page = () => document.body.textContent ?? '';
const button = (words: string) => withText(document.body, 'button', words) as HTMLButtonElement;
const press = (words: string) => act(async () => button(words).click());
/** What the camera heard back: 'wrong', 'quiet', or nothing for a good read. */
const show = async (raw: string) => {
  let came: unknown;
  await act(async () => {
    came = camera().onResult(raw);
  });
  return came;
};
const tick = (words: string) =>
  act(async () => {
    const box = withText(document.body, 'label', words)!.querySelector('input') as HTMLInputElement;
    box.checked = !box.checked || box.type === 'radio';
    box.dispatchEvent(new Event('change', { bubbles: true }));
  });
const type = (sel: string, value: string) =>
  act(async () => {
    const field = document.querySelector(sel) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
/** Everything else the gate asks: the check ticked, the photo taken — and at the door, who received it. */
const theRest = async (photo: string) => {
  await act(async () => (document.querySelector('.checkgate__item') as HTMLButtonElement).click());
  await act(async () => {
    const file = document.querySelector(photo) as HTMLInputElement;
    Object.defineProperty(file, 'files', { configurable: true, value: [new File(['x'], 'load.jpg', { type: 'image/jpeg' })] });
    file.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((done) => setTimeout(done, 0));
  });
};

describe('the packing list its sender attached (2026-12-24)', () => {
  it('opens with no signal, from the copy on this phone, and says when that copy was kept', async () => {
    const held = new Map<string, Response>();
    vi.stubGlobal('caches', { open: async () => ({ put: async (k: string, r: Response) => void held.set(k, r), match: async (k: string) => held.get(k)?.clone(), keys: async () => [], delete: async () => false }) });
    try {
      await keepFile('did:sbg:driver:amos', 'frt_1', new Blob(['a photo of the list'], { type: 'image/png' }), 'first');
      const none = { error: { code: 'NETWORK', status: 0, title: '', detail: 'no signal', retryable: true } };
      await openWith({ freightPackingList: vi.fn(async () => none) }, claim({ ownPackingList: { at: 'first', pdf: false } }));
      await press(t('packages.own.theirs'));
      await act(async () => void (await new Promise((done) => setTimeout(done, 20))));
      expect(page()).toContain(t('common.doc.keptDetail', { when: '#' }).split('#')[0]);
      expect(page()).not.toContain('no signal');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('at the pickup', () => {
  it('each label is read once, what is left is said by its number, and the last one closes the camera and is the count', async () => {
    const { pickupFreight } = await open(claim());
    await theRest('#sec-frt_1');
    await press(t('driver.scan.open', { n: 3 }));
    expect(document.querySelector('[data-camera]')).toBeTruthy();
    expect(await show(label(2))).toBeUndefined();
    expect(page()).toContain(t('driver.scan.ok', { no: 2 }));
    expect(page()).toContain(t('driver.scan.progress', { done: 1, n: 3, left: '1, 3' }));
    expect(await show(label(2))).toBe('quiet');
    // The two others in one picture: read one after another, before the screen is drawn again.
    await act(async () => {
      camera().onResult(label(1));
      camera().onResult(label(3));
    });
    expect(document.querySelector('[data-camera]')).toBeNull();
    expect(page()).toContain(t('driver.scan.all', { n: 3 }));
    expect(withText(document.body, 'label', t('driver.count.all', { n: 3 }))).toBeUndefined(); // nothing left to choose
    expect(button(t('driver.loads.confirmPickup')).disabled).toBe(false);
    await press(t('driver.loads.confirmPickup'));
    expect(pickupFreight).toHaveBeenCalledWith('frt_1', { confirmed: ['tied'], securementPhotoId: 'med_1', countedPieces: 3, scannedPackages: [1, 2, 3] });
  });

  it('a package of another load is refused at once, by the load it belongs to and who that is for, and is not counted', async () => {
    await open(claim(), second);
    await press(t('driver.scan.open', { n: 3 }));
    expect(await show(label(1, 'T-99887766AA'))).toBe('wrong');
    expect(page()).toContain(t('driver.scan.otherFor', { code: 'FRT-2', name: 'Achieng Otieno' }));
    expect(page()).toContain(t('driver.scan.otherPickup'));
    expect(await show(label(1, 'T-0000000001'))).toBe('wrong');
    expect(page()).toContain(t('driver.scan.other'));
    expect(page()).toContain(t('driver.scan.progress', { done: 0, n: 3, left: '1–3' }));
  });

  it('the maker’s own barcode on the same box says nothing over what was just read, and is no refusal', async () => {
    await open(claim());
    await press(t('driver.scan.open', { n: 3 }));
    await show(label(1));
    expect(await show('8712345678906')).toBe('quiet');
    expect(page()).toContain(t('driver.scan.ok', { no: 1 }));
    expect(page()).not.toContain(t('driver.scan.notOurs'));
  });

  it('one that cannot be read is counted by hand; the count is never lower than what was scanned', async () => {
    const { pickupFreight } = await open(claim());
    await theRest('#sec-frt_1');
    await press(t('driver.scan.open', { n: 3 }));
    await show(label(1));
    await show(label(3));
    await act(async () => camera().onClose());
    expect(button(t('driver.scan.rest'))).toBeTruthy();
    expect(button(t('driver.loads.confirmPickup')).disabled).toBe(true);
    await tick(t('driver.count.other'));
    await type('#counted-frt_1', '1');
    expect(page()).toContain(t('driver.scan.fewer', { n: 2 }));
    expect(button(t('driver.loads.confirmPickup')).disabled).toBe(true);
    await type('#counted-frt_1', '2');
    await press(t('driver.loads.confirmPickup'));
    expect(pickupFreight.mock.calls[0][1]).toMatchObject({ countedPieces: 2, scannedPackages: [1, 3] });
  });

  it('one package is offered the scan and never held up for it; without our label nothing is asked', async () => {
    const one = await open(claim({ packages: 1, labels: { key: 'T-AB12CD34EF', of: 1, expected: 1 } }));
    await theRest('#sec-frt_1');
    expect(button(t('driver.scan.openOne'))).toBeTruthy();
    expect(button(t('driver.loads.confirmPickup')).disabled).toBe(false);
    await press(t('driver.scan.openOne'));
    await show('https://track.example.test/?track=T-AB12CD34EF');
    expect(page()).toContain(t('driver.scan.allOne'));
    await press(t('driver.loads.confirmPickup'));
    expect(one.pickupFreight.mock.calls[0][1]).toMatchObject({ scannedPackages: [1] });
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    await open(claim({ labelled: undefined, marking: 'own', labels: undefined }));
    expect(button(t('driver.scan.open', { n: 3 }))).toBeUndefined();
  });
});

describe('at the door', () => {
  const aboard = (over: Partial<Claimable> = {}) => claim({ status: 'in_transit', ...over });
  const door = async (...claims: Claimable[]) => {
    const actions = await open(...claims);
    await theRest('#pod-frt_1');
    await type('#rcv-frt_1', 'Jan Visser');
    return actions;
  };

  it('is not delivered before the labels are scanned, and what was scanned goes with it', async () => {
    const { deliverFreight } = await door(aboard());
    expect(button(t('driver.loads.confirmDelivery')).disabled).toBe(true);
    expect(page()).toContain(t('driver.scan.doorFirst'));
    await press(t('driver.scan.open', { n: 3 }));
    for (const no of [1, 2, 3]) await show(label(no));
    expect(button(t('driver.loads.confirmDelivery')).disabled).toBe(false);
    await press(t('driver.loads.confirmDelivery'));
    expect(deliverFreight.mock.calls[0][1]).toMatchObject({ scannedPackages: [1, 2, 3] });
    expect(deliverFreight.mock.calls[0][1]).not.toHaveProperty('packagesByHand');
  });

  it('a package of another load is not handed over here', async () => {
    await door(aboard(), second);
    await press(t('driver.scan.open', { n: 3 }));
    expect(await show(label(1, 'T-99887766AA'))).toBe('wrong');
    expect(page()).toContain(t('driver.scan.otherDoor'));
  });

  it('a label that cannot be read: the others are said to be checked by hand, and the note is told so', async () => {
    const { deliverFreight } = await door(aboard());
    await press(t('driver.scan.open', { n: 3 }));
    await show(label(1));
    await act(async () => camera().onClose());
    expect(button(t('driver.loads.confirmDelivery')).disabled).toBe(true);
    await tick(t('driver.scan.othersByHand'));
    await press(t('driver.loads.confirmDelivery'));
    expect(deliverFreight.mock.calls[0][1]).toMatchObject({ scannedPackages: [1], packagesByHand: true });
  });

  it('one that was not there at the pickup is not asked for', async () => {
    await door(aboard({ labels: { key: 'T-AB12CD34EF', of: 3, expected: 2, missing: [2] } }));
    await press(t('driver.scan.open', { n: 2 }));
    await show(label(1));
    expect(page()).toContain(t('driver.scan.progress', { done: 1, n: 2, left: '3' }));
    await show(label(3));
    expect(button(t('driver.loads.confirmDelivery')).disabled).toBe(false);
  });

  it('one package, or a load without our label, is delivered as before', async () => {
    const { deliverFreight } = await door(aboard({ packages: 1, labels: { key: 'T-AB12CD34EF', of: 1, expected: 1 } }));
    expect(button(t('driver.loads.confirmDelivery')).disabled).toBe(false);
    await press(t('driver.loads.confirmDelivery'));
    expect(deliverFreight.mock.calls[0][1]).not.toHaveProperty('scannedPackages');
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    sessionStorage.clear(); // delivered: the app keeps nothing of that check (useDriverApp, gateDone)
    await door(aboard({ labelled: undefined, labels: undefined }));
    expect(button(t('driver.loads.confirmDelivery')).disabled).toBe(false);
    expect(page()).not.toContain(t('driver.scan.doorTitle'));
  });
});
