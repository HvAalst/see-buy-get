import { isShopState, SHOP_STATES, shopStateOf } from './shop-state';

describe('what a shop’s row says of it (2026-11-30)', () => {
  const now = Date.parse('2026-11-30T12:00:00Z');
  const justNow = '2026-11-30T11:30:00Z';
  const hoursAgo = '2026-11-30T09:00:00Z';

  it('a decision somebody made comes before a quiet phone, and a shop never switched on is not offline', () => {
    expect(shopStateOf({ status: 'LOCKED', lastPingAt: hoursAgo, balance: 0 }, now)).toBe('locked');
    expect(shopStateOf({ status: 'KYC_PENDING' }, now)).toBe('kyc');
    expect(shopStateOf({ status: 'DRAFT' }, now)).toBe('draft');
    expect(shopStateOf({ status: 'APPROVED_UNFUNDED', lastPingAt: hoursAgo }, now)).toBe('unfunded');
  });

  it('offline after an hour without a sign of life, and when it never gave one', () => {
    expect(shopStateOf({ status: 'ACTIVE', lastPingAt: hoursAgo, balance: 50, parcelPrice: 5 }, now)).toBe('offline');
    expect(shopStateOf({ status: 'ACTIVE', balance: 50, parcelPrice: 5 }, now)).toBe('offline');
    expect(shopStateOf({ status: 'ACTIVE', lastPingAt: '2026-11-30T11:00:00Z', balance: 50, parcelPrice: 5 }, now)).toBe('active');
    expect(shopStateOf({ status: 'ACTIVE', lastPingAt: '2026-11-30T10:59:59Z', balance: 50, parcelPrice: 5 }, now)).toBe('offline');
  });

  it('no float is not a low float; a float under one parcel’s price, or empty, is low', () => {
    expect(shopStateOf({ status: 'ACTIVE', lastPingAt: justNow, balance: null, parcelPrice: 5 }, now)).toBe('nofloat');
    expect(shopStateOf({ status: 'ACTIVE', lastPingAt: justNow, balance: 4, parcelPrice: 5 }, now)).toBe('low');
    expect(shopStateOf({ status: 'ACTIVE', lastPingAt: justNow, balance: 0 }, now)).toBe('low');
    expect(shopStateOf({ status: 'ACTIVE', lastPingAt: justNow, balance: 5, parcelPrice: 5 }, now)).toBe('active');
  });

  it('only the states there are can be asked for', () => {
    for (const s of SHOP_STATES) expect(isShopState(s)).toBe(true);
    for (const s of ['', 'OFFLINE', 'nonsense', undefined, 3, ['offline']]) expect(isShopState(s)).toBe(false);
  });
});
