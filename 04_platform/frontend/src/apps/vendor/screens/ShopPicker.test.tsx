// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../../../shared/i18n';
import { tap } from '../../../shared/taps';
import type { NetworkPoint } from '../types';
import { closedSaid, ShopPicker, shopFacts } from './ShopPicker';

/*
 * 2026-12-16 (round 3, N3) — A SHOP ABOUT TO CLOSE, IN THE STORE'S SHOP PICKER. The mint's drop-off step already said the days a shop
 * planned to be closed; the picker of the shop a buyer collects from (and a return comes back to) offered it as any other. Now its row
 * says the days, in words, and its preview too — and it stays choosable. A shop closed within the day is not offered (the server's
 * `takesNew`); a shop with nothing planned reads as before.
 */
const DAY = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const now = Date.now();
const closing = { from: ymd(now + 5 * DAY), to: ymd(now + 8 * DAY) };
const point = (did: string, shopName: string, over: Partial<NetworkPoint> = {}): NetworkPoint => ({ did, shopName, zone: 'Nairobi', openState: 'open', pricePerParcel: 50, currency: 'KES', ...over });
const POINTS: NetworkPoint[] = [
  point('did:shop:open', 'Always Open'),
  point('did:shop:soon', 'Closing Corner', { closures: [closing] }),
  point('did:shop:today', 'Shut Today', { takesNew: false, closures: [{ from: ymd(now), to: ymd(now + 2 * DAY) }] }),
  point('did:shop:past', 'Was Closed', { closures: [{ from: ymd(now - 9 * DAY), to: ymd(now - 3 * DAY) }] }),
];
const said = t('vendor.mint.originClosed', { from: formatDate(`${closing.from}T12:00:00Z`, { day: 'numeric', month: 'short' }), to: formatDate(`${closing.to}T12:00:00Z`, { day: 'numeric', month: 'short' }) });

describe('the store’s shop picker: a shop about to close', () => {
  let root: HTMLDivElement;
  afterEach(async () => {
    await act(async () => render(null, root));
    root.remove();
  });
  /** A shop's row in the list, by its name. */
  const rowOf = (name: string) => [...root.querySelectorAll<HTMLButtonElement>('button.row')].find((b) => b.querySelector('.row__t')?.textContent === name);
  const draw = async (onPick: (did: string) => void) => {
    root = document.createElement('div');
    document.body.appendChild(root);
    await act(async () =>
      render(<ShopPicker points={POINTS} findPlace={vi.fn(async () => null)} onPick={onPick} placeLabel="Where" placeHolder="Address" placeId="pick-place" chooseLabel="Choose" sheetTitle="Shop" mapLabel={(n) => `${n} shops`} />, root),
    );
  };

  it('says its days on its row, in words, and stays choosable; a shop closed within the day is not offered', async () => {
    const picked: string[] = [];
    await draw((did) => picked.push(did));
    const row = rowOf('Closing Corner');
    expect(row?.textContent).toContain(said);
    expect((row as HTMLButtonElement).disabled).toBe(false);
    await tap(row);
    expect(picked).toEqual(['did:shop:soon']);
    // Nothing planned, or a closure over: nothing said beside the area.
    expect(rowOf('Always Open')?.textContent).not.toContain(' · ');
    expect(rowOf('Was Closed')?.textContent).not.toContain(' · ');
    expect(root.textContent).not.toContain('Shut Today');
  });

  it('says them in its preview too, and the mint’s drop-off rows say them the same way', () => {
    expect(shopFacts(POINTS[1], null, t)).toContain(said);
    expect(shopFacts(POINTS[1], null, t)).toHaveLength(4);
    expect(shopFacts(POINTS[0], null, t)).toHaveLength(3);
    expect(closedSaid(POINTS[1], t)).toBe(said);
    expect(closedSaid(POINTS[3], t)).toBeNull();
    expect(closedSaid(POINTS[0], t)).toBeNull();
  });
});
