// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { cash } from './logic';
import { BoardCard, BoardScreen } from './screens/BoardScreen';
import { LoadsScreen } from './screens/LoadsScreen';
import type { DriverActions, DriverState } from './useDriverApp';
import type { BoardRow, Claimable } from './types';

/*
 * 2026-12-23 — A LOAD PRICED IN ONE MONEY AND A DRIVER PAID IN ANOTHER. The price field was labelled with the driver's money and the
 * poster read the number in the load's: a 7 meant as shillings arrived as 7 euros. What is named for the load is in the load's money;
 * what the driver's own rates come to, and what SeeBuyGet pays, is in theirs.
 */
const row = (over: Partial<BoardRow> = {}): BoardRow => ({
  freightId: 'f1',
  code: 'FRT-007',
  description: 'Tiles',
  pickupLabel: 'Utrecht yard',
  destLabel: 'Breda store',
  weightKg: 70,
  commitMode: 'negotiate',
  deadheadKm: 3,
  loadedKm: 6,
  totalKm: 9,
  canTake: true,
  blockers: [],
  currency: 'EUR',
  ...over,
});
const noop = () => undefined;

describe('two moneys on the driver’s board', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  /** The board with one load on it, its price sheet opened. */
  const priceSheet = async (r: BoardRow, currency: string | undefined) => {
    const actions = new Proxy({ chatApi: { mine: async () => ({ data: [], error: null }) } } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? (async () => ({ data: [], error: null })) });
    const state = { board: [r], boardState: 'ready', boardFrom: { lat: 52, lng: 5 }, boardOrigin: null, boardPlace: { label: '', pin: null }, boardReach: null, session: { currency }, driver: { did: 'did:d' }, unlocks: [], busy: null };
    await act(async () => render(<BoardScreen state={state as unknown as DriverState} actions={actions as unknown as DriverActions} />, host));
    await tap(withText(host, 'button', t('driver.board.negotiate')));
    return document.body.querySelector('#propose-price')!.closest('.field')!.textContent ?? '';
  };

  it('asks the price in the load’s money, and says what SeeBuyGet pays it in where that is another', async () => {
    const field = await priceSheet(row(), 'KES');
    expect(field).toContain(t('driver.board.proposePriceIn', { currency: 'EUR' }));
    expect(field).toContain(t('driver.board.paidInYours', { currency: 'KES' }));
  });

  it('says nothing of another money where there is none, or where the shipper pays the driver', async () => {
    expect(await priceSheet(row(), 'EUR')).not.toContain('SeeBuyGet');
    await act(async () => render(null, host));
    const direct = await priceSheet(row({ paidByShipper: true }), 'KES');
    expect(direct).toContain(t('driver.board.proposePriceIn', { currency: 'EUR' }));
    expect(direct).not.toContain('SeeBuyGet');
    await act(async () => render(null, host));
    // A load that says no money of its own is asked in the driver's, as it always was.
    expect(await priceSheet(row({ currency: undefined }), 'KES')).toContain(t('driver.board.proposePriceIn', { currency: 'KES' }));
  });

  it('writes the price named and the price back in the load’s money', () => {
    const html = renderToString(<BoardCard row={row({ mine: { proposalId: 'p1', price: 9, counter: { price: 7 } } })} currency="KES" onPropose={noop} onAsk={noop} onTakeCounter={noop} />);
    for (const said of [t('driver.board.yourPrice', { amount: cash(9, 'EUR') }), t('driver.board.counter', { amount: cash(7, 'EUR') }), t('driver.board.takeCounter', { amount: cash(7, 'EUR') })]) expect(html).toContain(said);
    expect(html).not.toContain(cash(7, 'KES'));
  });

  it('writes what a taken load earns in the money the server says for it', () => {
    const claim = (over: Partial<Claimable>): Claimable => ({ kind: 'freight', ref: 'frt_1', code: 'FRT-1', status: 'claimed', pickupLabel: 'Utrecht yard', destLabel: 'Breda store', weightKg: 900, lockedPrice: 980, ...over }) as Claimable;
    const screen = (c: Claimable) =>
      renderToString(<LoadsScreen state={{ vehicle: { vehicleClass: 'truck', capacityKg: 9000, plate: 'KDC 123C' }, driver: { badgeId: 'B-1' }, remaining: 8100, claims: [c], departures: [], held: {}, session: { currency: 'KES' }, busy: null, error: null } as unknown as DriverState} actions={{} as DriverActions} />);
    expect(screen(claim({ currency: 'EUR', lockedPrice: 7 }))).toContain(t('driver.loads.youEarn', { amount: cash(7, 'EUR') }));
    expect(screen(claim({ currency: 'KES' }))).toContain(t('driver.loads.youEarn', { amount: cash(980, 'KES') }));
    expect(screen(claim({}))).toContain(t('driver.loads.youEarn', { amount: cash(980, 'KES') }));
  });
});
