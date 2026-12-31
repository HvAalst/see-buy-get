import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SaleOrderView, SellerView } from './api';
import { LINK_DAYS, PAY_KEPT_DAYS, PIECES_MOST, SIZES, STATE, addressSaid, asksOf, blankDraft, goodsStop, isOver, linkInput, payChange, payToOf, priceOf, rowSaid, sorted, startsWith, statusAddress, wayStop, type SaleState } from './logic';

/* 2026-12-30 — what the Store app works out for somebody who sells in a chat (./logic.ts). */

const order = (state: SaleState, more: Partial<SaleOrderView> = {}): SaleOrderView => ({ orderId: `SO-${state}`, linkId: 'l', state, what: 'Dress', photoRef: 'p', size: 'M', price: 10, delivery: 2, deliveryBy: 'buyer', total: 12, currency: 'ETB', lookFirst: true, buyer: 'Hana', tail: '118', at: '2026-12-30T10:00:00Z', dropOffDid: 'a', collectDid: 'b', parcelId: 'SBG-1', ...more });

describe('what an order asks of the seller', () => {
  it('asks for the money first, then for goods nobody took, then to collect, then to hand in', () => {
    const all = [order('placed'), order('back', { back: { way: 'here', parcelId: 'x', status: 'At_PUDO', code: '4821' } }), order('unwanted'), order('said_paid'), order('done'), order('on_way')];
    const { waiting, going, over } = sorted(all);
    expect(waiting.map((o) => o.state)).toEqual(['said_paid', 'unwanted', 'back', 'placed']);
    expect(going.map((o) => o.state)).toEqual(['on_way']);
    expect(over.map((o) => o.state)).toEqual(['done']);
  });
  it('asks nothing while a parcel is on its way back, and asks what to do with one nobody came for', () => {
    expect(asksOf(order('back', { back: { way: 'home', parcelId: 'x', status: 'In_Transit' } }))).toBeNull();
    expect(asksOf(order('at_shop'))).toBeNull();
    expect(asksOf(order('at_shop', { uncollected: true }))).toBe('choose');
    expect(rowSaid(order('at_shop', { uncollected: true }))).toBe('seller.asks.uncollected');
    expect(rowSaid(order('not_seen'))).toBe('seller.asks.moneyAgain');
  });
  it('has a word and a sign for every state, and every state is waited for, going on or over', () => {
    for (const s of Object.keys(STATE) as SaleState[]) {
      expect(STATE[s].icon, s).toBeTruthy();
      const { waiting, going, over } = sorted([order(s)]);
      expect(waiting.length + going.length + over.length, s).toBe(1);
      expect(over.length === 1, s).toBe(isOver(order(s)));
    }
  });
});

describe('a price as it is typed', () => {
  it.each([
    ['1500', 1500],
    ['1,500', 1500],
    ['1.500', 1500],
    ['1 500', 1500],
    ['1,500.50', 1500.5],
    ['1.500,50', 1500.5],
    ['12,5', 12.5],
    ['45.000', 45_000],
    ['1.250.000', 1_250_000],
  ])('reads %s', (typed, sum) => expect(priceOf(typed)).toBe(sum));
  it.each(['', '0', '-5', 'abc', '12 birr', '1.2345', ',50', '1..5000'])('refuses “%s”', (typed) => expect(priceOf(typed)).toBeNull());
});

describe('a new link', () => {
  const full = { ...blankDraft('did:a'), photoRef: 'm1', what: ' Red dress ', price: '1,500', size: 'M' as const, nothingForbidden: true };
  it('says what is missing in the order it stands on the page', () => {
    expect(goodsStop(blankDraft())).toBe('seller.new.need.photo');
    expect(goodsStop({ ...full, what: 'x' })).toBe('seller.new.need.what');
    expect(goodsStop({ ...full, price: 'x' })).toBe('seller.new.need.price');
    expect(goodsStop(full, 1000)).toBe('seller.new.need.less');
    expect(goodsStop({ ...full, size: '' })).toBe('seller.new.need.size');
    expect(goodsStop(full, 1500)).toBeNull();
    expect(wayStop({ ...full, dropOffDid: '' })).toBe('seller.new.need.shop');
    expect(wayStop({ ...full, nothingForbidden: false })).toBe('seller.new.need.forbidden');
    expect(wayStop(full)).toBeNull();
  });
  it('is sent as the server reads it: the buyer pays the delivery and looks first unless the seller chose otherwise', () => {
    expect(linkInput(full)).toEqual({ what: 'Red dress', photoRef: 'm1', price: 1500, size: 'M', pieces: 1, deliveryBy: 'buyer', lookFirst: true, dropOffDid: 'did:a', days: 7, onPage: true, nothingForbidden: true });
    expect(linkInput({ ...full, onPage: false }).onPage).toBe(false);
  });
  it('offers the sizes, the days and the pieces the server takes', () => {
    const src = (f: string) => readFileSync(`../backend/src/modules/pudo/${f}`, 'utf8');
    const config = src('pudo.config.ts');
    for (const s of SIZES) {
      const line = new RegExp(`\\{ size: '${s.size}', maxCm: \\[([^\\]]*)\\], maxKg: (\\d+)`).exec(config)!;
      expect([[...s.cm], s.kg], s.size).toEqual([line[1].split(',').map(Number), Number(line[2])]);
    }
    const types = src('sale.types.ts');
    expect(/SALE_LINK_DAYS = \[([^\]]*)\]/.exec(types)![1].split(',').map(Number)).toEqual([...LINK_DAYS]);
    expect(Number(/SALE_PIECES_MOST = (\d+)/.exec(types)![1])).toBe(PIECES_MOST);
    expect(Number(/SALE_KEPT_DAYS = (\d+)/.exec(types)![1])).toBe(PAY_KEPT_DAYS);
  });
});

describe('where buyers pay', () => {
  it('sends only what changed, and empty where it is taken off', () => {
    const kept = { ends: '0911', byCode: true };
    // What is kept is known by its end alone, so an empty box is no change to it.
    expect(payChange(kept, { payTo: ' ' })).toBeNull();
    expect(payChange(kept, { payTo: '0922 ' })).toEqual({ payTo: '0922' });
    expect(payChange(kept, { payTo: '', off: true })).toEqual({ payTo: '' });
    expect(payChange(kept, { payTo: '', code: '' })).toEqual({ code: '' });
    expect(payChange(kept, { payTo: '', code: 'Y' })).toEqual({ code: 'Y' });
    expect(payChange({}, { payTo: '', off: true, code: '' })).toBeNull();
  });
  it('an IBAN is read with the name on the account beside it, in the one box they are kept in', () => {
    const iban = 'NL91 ABNA 0417 1643 00';
    expect(payToOf('nl91abna0417164300', '')).toEqual({ payTo: iban, iban: 'ok', name: '' });
    expect(payToOf('nl91abna0417164300', 'Hana Tesfaye')).toEqual({ payTo: `${iban}, Hana Tesfaye`, iban: 'ok', name: 'Hana Tesfaye' });
    // The name typed in the same box is taken for what it is.
    expect(payToOf(`${iban} Hana Tesfaye`, '')).toMatchObject({ payTo: `${iban}, Hana Tesfaye`, name: 'Hana Tesfaye' });
    expect(payToOf('NL92 ABNA 0417 1643 00', '')).toMatchObject({ iban: 'wrong' });
    expect(payToOf(' Telebirr 0911 234 567 ', 'left over')).toEqual({ payTo: 'Telebirr 0911 234 567', name: '' });
  });
});

describe('the address said on a screen, and on the picture for a status', () => {
  it('is what somebody types: no https, no question behind it', () => {
    expect([addressSaid('https://www.seebuyget.com/@hana?example=KE'), addressSaid('http://localhost:5180/@hana')]).toEqual(['seebuyget.com/@hana', 'localhost:5180/@hana']);
  });
  it('is their page where the thing stands on it, else the short address of the thing alone', () => {
    const url = 'https://seebuyget.com/@hana/ABCDE-FGHJK';
    expect(statusAddress({ url, onPage: true }, { pageUrl: 'https://seebuyget.com/@hana' })).toBe('seebuyget.com/@hana');
    expect(statusAddress({ url, onPage: false }, { pageUrl: 'https://seebuyget.com/@hana' })).toBe('seebuyget.com/order/ABCDE-FGHJK');
    expect(statusAddress({ url: 'https://seebuyget.com/order/ABCDE-FGHJK', onPage: true }, {})).toBe('seebuyget.com/order/ABCDE-FGHJK');
  });
});

describe('what is left before the first sale', () => {
  const me = (check: SellerView['check']['state'], payTo?: string): SellerView => ({ vendorId: 'v', name: 'n', country: 'ET', currency: 'ETB', on: true, check: { state: check }, payWay: payTo ? { ends: payTo } : {}, open: 0, wentWell: 0 });
  it('is over only once the ID is checked, a number is there and a link is made', () => {
    expect(startsWith(me('waiting', '09'), 1)).toEqual({ id: true, pay: true, link: true, all: false });
    expect(startsWith(me('ok', '09'), 1).all).toBe(true);
    expect(startsWith(me('ok'), 1).all).toBe(false);
  });
});
