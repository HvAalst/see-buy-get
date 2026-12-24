// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import { t } from '../i18n';
import type { PackingView } from '../packageLines';
import { withText } from '../taps';
import { UPLOAD_LIMITS } from '../upload';
import { OwnPackingList, type OwnPackingListView } from './OwnPackingList';
import { PackageList } from './PackageList';

/*
 * 2026-12-24 — THE PACKING LIST A SENDER ALREADY HAS, ATTACHED (the owner: "companies put their packing list"). Attached, replaced and
 * taken off by its sender until the goods are taken over; after that, and for the driver and the receiver, there to open and nothing else.
 */
const LIST: OwnPackingListView = { at: '2026-12-24T09:00:00.000Z', pdf: true };
let host: HTMLElement;
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  document.body.innerHTML = '';
});
const mount = async (over: { own?: OwnPackingListView; change?: () => void; theirs?: boolean; look?: 'app' | 'console' }, answer: { data?: unknown; error?: unknown } = { data: { ownPackingList: LIST } }) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  const POST = vi.fn(async (..._: unknown[]) => answer);
  const DELETE = vi.fn(async (..._: unknown[]) => ({ data: { removed: true } }));
  const GET = vi.fn(async (..._: unknown[]) => ({ data: new Blob(['x'], { type: 'image/png' }) }));
  const sbg = { request: (run: (c: unknown) => unknown) => run({ POST, DELETE, GET }) } as unknown as SbgClient;
  await act(async () => render(<OwnPackingList sbg={sbg} freightId="fr_1" code="FRT-010" {...over} />, host));
  return { POST, DELETE, GET };
};
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));
const press = async (words: string) => {
  await act(async () => (withText(document.body, 'button', words) as HTMLButtonElement).click());
  await settle();
};
const has = (words: string) => Boolean(withText(document.body, 'button', words));
const give = async (file: File, which = t('packages.own.choose')) => {
  const input = host.querySelector(`input[aria-label="${which}"]`) as HTMLInputElement;
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  await act(async () => void input.dispatchEvent(new Event('change', { bubbles: true })));
  await settle();
};
const pdf = (bytes = 10) => new File([new Uint8Array(bytes)], 'list.pdf', { type: 'application/pdf' });

describe('its sender, before the goods are taken over', () => {
  it('attaches a PDF: told first who opens it and to leave prices out; then it is there to open and to change', async () => {
    const change = vi.fn();
    const { POST } = await mount({ change });
    expect(has(t('packages.own.open'))).toBe(false);
    await press(t('packages.own.attach'));
    expect(host.textContent).toContain(t('packages.own.hint'));
    await give(pdf());
    expect(POST.mock.calls[0]).toEqual(['/v1/sbg/dispatch/freight/{id}/packing-list/own', { params: { path: { id: 'fr_1' } }, body: { dataUrl: expect.stringMatching(/^data:application\/pdf;base64,/) } }]);
    expect(change).toHaveBeenCalledTimes(1);
    expect(has(t('packages.own.open'))).toBe(true);
    expect(has(t('packages.own.replace'))).toBe(true);
    expect(has(t('packages.own.attach'))).toBe(false);
    expect(host.textContent).not.toContain(t('packages.own.hint'));
  });

  it('takes it off, and may attach one again', async () => {
    const change = vi.fn();
    const { DELETE } = await mount({ own: LIST, change });
    expect(has(t('packages.own.remove'))).toBe(false); // under “change”, not a tap away beside it
    await press(t('packages.own.replace'));
    await press(t('packages.own.remove'));
    expect(DELETE).toHaveBeenCalledWith('/v1/sbg/dispatch/freight/{id}/packing-list/own', { params: { path: { id: 'fr_1' } } });
    expect(change).toHaveBeenCalledTimes(1);
    expect(has(t('packages.own.open'))).toBe(false);
    expect(has(t('packages.own.attach'))).toBe(true);
  });

  it('a file over the most is refused in words before it is sent; the server’s own refusal is said too, and nothing is called attached', async () => {
    const { POST } = await mount({ change: vi.fn() }, { error: { code: 'INVALID_STATE', status: 400, detail: 'The goods were taken over.' } });
    await press(t('packages.own.attach'));
    await give(pdf(UPLOAD_LIMITS.document + 1));
    expect(POST).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBeTruthy();
    await give(pdf());
    expect(POST).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('The goods were taken over.');
    expect(has(t('packages.own.open'))).toBe(false);
  });

  it('in a console: the same, on its own buttons', async () => {
    const { POST } = await mount({ change: vi.fn(), look: 'console' });
    expect(host.querySelector('.btn')).toBeNull();
    await press(t('packages.own.attach'));
    await give(pdf(), t('packages.own.photo'));
    expect(POST).toHaveBeenCalledTimes(1);
    expect(has(t('packages.own.open'))).toBe(true);
  });
});

describe('whoever only reads it', () => {
  it('opens it, by whose it is, and changes nothing; without one there is nothing at all', async () => {
    const { GET } = await mount({ own: LIST, theirs: true });
    expect([...host.querySelectorAll('button')].map((b) => b.textContent)).toEqual([t('packages.own.theirs')]);
    await press(t('packages.own.theirs'));
    expect(GET).toHaveBeenCalledWith('/v1/sbg/dispatch/freight/{id}/packing-list/own', { params: { path: { id: 'fr_1' } }, parseAs: 'blob' });
    await act(async () => render(null, host));
    await mount({ theirs: true });
    expect(host.innerHTML).toBe('');
  });
});

describe('under a load’s packages', () => {
  const show = async (load: PackingView, change?: () => void) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const sbg = { request: vi.fn() } as unknown as SbgClient;
    await act(async () => render(<PackageList load={load} paper={{ sbg, freightId: 'fr_1', code: 'FRT-010', ...(change ? { change } : {}) }} />, host));
  };
  const LINES = [{ count: 3, kind: 'box' as const, weightKg: 10 }];

  it('ours and theirs stand under each other, with what may still be changed', async () => {
    await show({ packages: 3, packageLines: LINES, ownPackingList: LIST }, vi.fn());
    expect([...host.querySelectorAll('.linkcol button')].map((b) => b.textContent)).toEqual([t('packages.list'), t('packages.own.open'), t('packages.own.replace')]);
  });

  it('once taken over, only what there is to read — and how many labels were scanned at each end, the rest by hand', async () => {
    await show({ packages: 3, packageLines: LINES, countedAtPickup: 2, scans: { pickup: { scanned: [1, 3], of: 3 }, delivery: { scanned: [1], of: 2, byHand: true } } });
    expect(has(t('packages.own.attach'))).toBe(false);
    expect(host.textContent).toContain(t('packages.scan.pickup', { n: 2, of: 3 }));
    expect(host.textContent).toContain(t('packages.scan.counted', { n: 2 }));
    expect(host.textContent).toContain(t('packages.scan.deliveryHand', { n: 1, of: 2 }));
  });

  it('a count that is right is not said again, and an old load with no number of packages can still have its list', async () => {
    await show({ packages: 3, packageLines: LINES, countedAtPickup: 3 });
    expect(host.textContent).not.toContain(t('packages.scan.counted', { n: 3 }));
    await act(async () => render(null, host));
    await show({}, vi.fn());
    expect(has(t('packages.own.attach'))).toBe(true);
    await act(async () => render(null, host));
    await show({});
    expect(host.innerHTML).toBe('');
  });
});
