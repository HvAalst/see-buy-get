import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n'; // English is the base catalog, so the real `t` yields the English literals
import {
  EMPTY_MINT,
  accountBlocker,
  callbackLine,
  needsAccount,
  ORDER_CSV_HEADERS,
  dimsComplete,
  measureOf,
  dockBlockers,
  fromHandoff,
  handoffLine,
  mintMissing,
  money,
  orderRowsToCsv,
  orderStatus,
  ordersSummary,
  originRows,
  paidWord,
  policyLine,
  priceCards,
  chargeOf,
  feeLines,
  stagingTone,
  stepWord,
} from './logic';
import type { CheckoutRow, NetworkPoint, OrderRow, OriginOption, QuoteView } from './types';

const point = (over: Partial<NetworkPoint> = {}): NetworkPoint => ({
  did: 'did:a',
  shopName: 'Mama Sarah Shop',
  zone: 'Z-A',
  openState: 'open',
  pricePerParcel: 1.5,
  ...over,
});

const handoff = (over: Partial<CheckoutRow> = {}): CheckoutRow => ({
  id: 'chk_1',
  vendorId: 'ven_1',
  destAgentDid: 'did:dest',
  buyerEmail: 'amina@example.com',
  source: 'node',
  consumed: false,
  at: '2026-07-22T10:00:00Z',
  ...over,
});

const quote = (locked = 4.4, flexible = 6.6): QuoteView => ({
  hops: [],
  totalKm: 10,
  nodeFees: 2,
  size: 'M',
  locked: { transport: 2, base: 4, total: locked },
  flexible: { transport: 4, base: 6, total: flexible },
});

describe('the store’s own dock', () => {
  const ok = { label: 'Njiro warehouse, gate 2', zone: 'NorthTown', point: { lat: -1.2, lng: 36.8 }, bays: '2' };

  it('gates on a name, a zone, a pin and real floor room, in the order the form asks', () => {
    expect(dockBlockers({ ...ok, label: '  ' }, t)).toContain('name');
    expect(dockBlockers({ ...ok, zone: '' }, t)).toContain('zone');
    expect(dockBlockers({ ...ok, point: null }, t)).toContain('pin');
    expect(dockBlockers(ok, t)).toBeNull();
  });

  it('treats a typed 0 bays as a WRONG answer, not a missing one', () => {
    // `!bays` would let a typed zero fall through as "unset" and post a dock with no floor at all — which
    // the server would then refuse every bag on, with nothing on screen explaining why.
    expect(dockBlockers({ ...ok, bays: '0' }, t)).toContain('at least one');
    expect(dockBlockers({ ...ok, bays: '' }, t)).toContain('at least one');
    expect(dockBlockers({ ...ok, bays: 'two' }, t)).toContain('at least one');
    expect(dockBlockers({ ...ok, bays: '-3' }, t)).toContain('at least one');
    expect(dockBlockers({ ...ok, bays: '1' }, t)).toBeNull();
  });

  it('warns only when the floor is genuinely FULL, never merely busy', () => {
    // A store with two bays is at 50% the moment it opens one bag. Colouring that as a problem would teach
    // them to ignore the colour on the day it matters.
    expect(stagingTone({ capacity: 2, used: 1, free: 1 })).toBe('ok');
    expect(stagingTone({ capacity: 2, used: 2, free: 0 })).toBe('warn');
    expect(stagingTone({ capacity: 1, used: 0, free: 1 })).toBe('ok');
  });
});

describe('policy', () => {
  it('reads the split in plain words', () => {
    expect(policyLine({ mode: 'full', freeOverSubtotal: 50, buyerContributionCap: 3 }, t)).toContain('whole shipping price');
    const capped = policyLine({ mode: 'capped', freeOverSubtotal: 50, buyerContributionCap: 3 }, t);
    expect(capped).toContain('at most 3.00');
    expect(capped).toContain('over 50.00');
  });

  it('says the cap and the threshold in the store’s money', () => {
    const capped = policyLine({ mode: 'capped', freeOverSubtotal: 50, buyerContributionCap: 3 }, t, 'KES');
    expect(capped).toContain('at most KES 3.00');
    expect(capped).toContain('over KES 50.00');
  });
});

describe('status words', () => {
  it('every status has merchant words and a drawable icon', () => {
    for (const s of ['Created', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed', 'Delivered', 'Disputed', 'Voided'] as const) {
      const p = orderStatus(s, t);
      expect(p.word.length).toBeGreaterThan(0);
      expect(p.icon.length).toBeGreaterThan(0);
    }
    expect(orderStatus('Created', t).tone).toBe('warn'); // the merchant still has to act
    expect(paidWord('ParcelPaid', t)).toEqual({ word: 'Paid', tone: 'ok' });
    expect(paidWord('Unpaid', t).tone).toBe('warn');
  });

  // 2026-12-09 — each step of an order's journey in the store's words (C2), never the server's code with its underscores out.
  it('says each step of the journey in the same words as the order’s status, the first step as Created', () => {
    for (const s of ['Created', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed', 'Delivered', 'Disputed', 'Voided', 'Returned', 'Lost'] as const) {
      expect(stepWord(s, t)).toBe(orderStatus(s, t).word);
    }
    expect(stepWord('CREATED', t)).toBe(orderStatus('Created', t).word);
    expect(stepWord('Ready_For_Pickup', t)).not.toBe('Ready For Pickup');
    // A code this build has never heard of: as it came, so it is still seen; never a word that is not its own.
    expect(stepWord('Held_At_Border', t)).toBe('Held At Border');
    expect(stepWord('toString', t)).toBe('toString');
  });

  it('the order’s journey on screen says each step through stepWord', () => {
    const screen = readFileSync('src/apps/vendor/screens/OrdersScreen.tsx', 'utf8');
    expect(screen).toContain('{stepWord(s.status, t)}');
    expect(screen).not.toMatch(/s\.status\.replace\(\/_\/g/);
  });
});

describe('mint wizard', () => {
  it('dims gate needs all four positive measurements', () => {
    expect(dimsComplete({ l: '20', w: '10', h: '5', kg: '1.2' })).toBe(true);
    expect(dimsComplete({ l: '20', w: '10', h: '', kg: '1.2' })).toBe(false);
    expect(dimsComplete({ l: '0', w: '10', h: '5', kg: '1.2' })).toBe(false);
  });

  it('hands the quote a measurement only when the form has a whole one', () => {
    // ITEM 9 — the quote prices on this, and the mint prices on the same centimetres. A half-filled form
    // must yield NOTHING rather than a partial measurement, or the price step would show a figure the
    // bill then contradicts.
    expect(measureOf({ l: '20', w: '10', h: '5', kg: '1.2' })).toEqual({ l: 20, w: 10, h: 5, kg: 1.2 });
    expect(measureOf({ l: '20', w: '10', h: '', kg: '1.2' })).toBeUndefined();
    expect(measureOf({ l: '20', w: '10', h: '0', kg: '1.2' })).toBeUndefined();
  });

  it('mintMissing walks the wizard order', () => {
    expect(mintMissing(EMPTY_MINT, t)).toContain('Measure');
    const measured = { ...EMPTY_MINT, l: '20', w: '10', h: '5', kg: '1' };
    expect(mintMissing(measured, t)).toContain('photo');
    expect(mintMissing({ ...measured, photoRef: 'p.jpg' }, t)).toContain('buyer collects');
    expect(mintMissing({ ...measured, photoRef: 'p.jpg', destDid: 'did:d' }, t)).toContain('drop-off');
    expect(mintMissing({ ...measured, photoRef: 'p.jpg', destDid: 'did:d', originDid: 'did:o' }, t)).toBeNull();
  });

  it('fromHandoff prefIlls the buyer side and pins the checkout id', () => {
    const f = fromHandoff(EMPTY_MINT, handoff({ buyerMobile: '+254700', externalOrderId: 'SO-9' }));
    expect(f.checkoutId).toBe('chk_1');
    expect(f.destDid).toBe('did:dest');
    expect(f.buyerMobile).toBe('+254700');
    expect(f.externalOrderId).toBe('SO-9');
  });

  it('handoffLine counts items and names the buyer', () => {
    expect(handoffLine(handoff({ items: [{ name: 'Shirt', qty: 2 }], externalOrderId: 'SO-1' }), t)).toBe('2 items · SO-1 · amina@example.com');
    expect(handoffLine(handoff(), t)).toBe('order · amina@example.com');
  });
});

describe('originRows', () => {
  it('prices open shops cheapest-first; unroutable sink, closed vanish — and the buyer’s own shop stays, marked here (2026-11-05)', () => {
    const pts = [
      point({ did: 'cheap', shopName: 'Cheap' }),
      point({ did: 'dear', shopName: 'Dear' }),
      point({ did: 'nowhere', shopName: 'Nowhere' }),
      point({ did: 'closed', shopName: 'Closed', openState: 'closed' }),
      point({ did: 'dest', shopName: 'Destination' }),
    ];
    const options: OriginOption[] = [
      { did: 'dear', quote: quote(7) },
      { did: 'cheap', quote: quote(3) },
      { did: 'nowhere', error: 'no route' },
      { did: 'dest', quote: quote(1) },
    ];
    const rows = originRows(pts, 'dest', options);
    // Handed in at the buyer's own shop and collected there: one stop, the cheapest, and the only row marked here.
    expect(rows.map((r) => r.point.did)).toEqual(['dest', 'cheap', 'dear', 'nowhere']);
    expect(rows.filter((r) => r.here).map((r) => r.point.did)).toEqual(['dest']);
    expect(rows[1].total).toBe(3);
    // A shop that takes no new parcels is not somewhere to hand one in, whatever it would have cost.
    expect(originRows([...pts, point({ did: 'held', shopName: 'Held', takesNew: false })], 'dest', [...options, { did: 'held', quote: quote(0.5) }]).map((r) => r.point.did)).toEqual(['dest', 'cheap', 'dear', 'nowhere']);
    expect(rows[3].total).toBeNull();
  });

  it('shows a shop with no place left as full, last, whatever it would cost (2026-11-05, pre-drop-off)', () => {
    const rows = originRows([point({ did: 'full', shopName: 'Full', freeSlots: 0 }), point({ did: 'room', shopName: 'Room', freeSlots: 3 })], 'dest', [{ did: 'full', quote: quote(1) }, { did: 'room', quote: quote(9) }]);
    expect(rows.map((r) => [r.point.did, !!r.full])).toEqual([['room', false], ['full', true]]);
  });

  it('carries the money each price is in — the quote’s — and none where there is no price', () => {
    const rows = originRows([point({ did: 'a', shopName: 'A' }), point({ did: 'b', shopName: 'B' })], 'dest', [{ did: 'a', quote: { ...quote(3), currency: 'ETB' } }, { did: 'b', error: 'no route' }]);
    expect(rows.map((r) => [r.point.did, r.currency])).toEqual([['a', 'ETB'], ['b', undefined]]);
  });
});

describe('price cards', () => {
  it('cheapest first, always', () => {
    const cards = priceCards(quote(), t);
    expect(cards.map((c) => c.key)).toEqual(['locked', 'flexible']);
    expect(cards[0].total).toBeLessThan(cards[1].total);
  });

  it('shows what the STORE WILL BE BILLED, not what the network earns', () => {
    // The defect this exists to prevent: the balance is charged the gross, and a console showing the
    // pre-tax total quotes one number and bills another the moment any sister sets a tax rate. It reads
    // as correct today only because every rate is still zero.
    const taxed = quote();
    taxed.locked = { ...taxed.locked, tax: 16, gross: taxed.locked.total + 16 };
    taxed.flexible = { ...taxed.flexible, tax: 20, gross: taxed.flexible.total + 20 };
    const cards = priceCards(taxed, t);
    expect(cards[0].total).toBe(taxed.locked.gross);
    expect(cards[1].total).toBe(taxed.flexible.gross);
  });

  it('priced from the country’s price card: one price, the list’s two zones under it (2026-11-08)', () => {
    const q = { ...quote(), zone: { version: 1, fromName: 'Westlands', toName: 'Thika', bandName: 'Near' } };
    q.flexible = q.locked;
    const cards = priceCards(q, t);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ key: 'locked', title: 'The price', sub: 'From the price list: Westlands to Thika (Near), whoever carries it', total: chargeOf(q.locked) });
  });

  it('falls back to the total for a quote taken before tax existed', () => {
    // Where the two were the same number to the cent, so the fallback is not a guess.
    expect(chargeOf({ transport: 1, base: 10, total: 12 })).toBe(12);
  });

  it('gives a merchant ONE fee line, and the tax, and nothing about the split', () => {
    const lines = feeLines({ transport: 1, base: 10, total: 12, fee: 2, tax: 1.92, gross: 13.92 }, t);
    expect(lines.map((l) => l.amount)).toEqual([2, 1.92]);
    // What the fee is MADE OF — cost of risk, profit on risk, margin — is for running the business and is
    // not customer-facing on either side. Nothing here can be divided back into a rate.
    expect(JSON.stringify(lines)).not.toMatch(/risk|margin|provision/i);
  });

  it('says nothing where there is nothing to say', () => {
    // A "Tax 0.00" line on every order in a country that charges none teaches a store to skim, and the
    // line that matters gets skimmed with it.
    expect(feeLines({ transport: 1, base: 10, total: 12, fee: 0, tax: 0, gross: 12 }, t)).toEqual([]);
    expect(feeLines({ transport: 1, base: 10, total: 12 }, t)).toEqual([]);
  });
});

/**
 * The client export and the server export are the SAME file.
 *
 * "Export selected" runs here; "export all" runs in vendorOrdersToCsv on the server. A column added to one
 * and not the other is not a cosmetic difference — it is two files with the same name and different shapes,
 * and whoever reconciles them cannot tell which one they are holding. The list below is copied from the
 * server's and is meant to be edited only in step with it.
 */
const SERVER_ORDER_HEADERS = ['Order', 'Shipment DID', 'Buyer', 'Products', 'Status', 'Paid', 'Destination', 'Shipping cost', 'Buyer charge', 'Currency', 'Created'];

const orderRow = (over: Partial<OrderRow> = {}): OrderRow => ({
  parcelId: 'PUD-1', status: 'Created', paidStatus: 'ParcelPaid', destZone: 'Kisumu', size: 'M',
  shipmentCost: 12.5, buyerCharge: 3, currency: 'KES', createdAt: '2026-08-26T10:00:00Z', ...over,
});

describe('the shipment export', () => {
  it('carries the server export’s columns, in the server export’s order', () => {
    expect(ORDER_CSV_HEADERS).toEqual(SERVER_ORDER_HEADERS);
  });

  it('takes the currency from the row, so a store selling in another market exports its own money', () => {
    const lines = orderRowsToCsv([orderRow(), orderRow({ parcelId: 'PUD-2', currency: 'ETB' })]).split('\r\n');
    expect(lines[0]).toBe(SERVER_ORDER_HEADERS.join(','));
    expect(lines[1].split(',')[SERVER_ORDER_HEADERS.indexOf('Currency')]).toBe('KES');
    expect(lines[2].split(',')[SERVER_ORDER_HEADERS.indexOf('Currency')]).toBe('ETB');
  });

  it('leaves the cell blank rather than guessing when a row carries no currency', () => {
    const lines = orderRowsToCsv([orderRow({ currency: undefined })]).split('\r\n');
    expect(lines[1].split(',')[SERVER_ORDER_HEADERS.indexOf('Currency')]).toBe('');
  });
});

describe('speaking', () => {
  it('reads balance, motion and the unpaid nudge', () => {
    expect(ordersSummary(12.5, 3, 0, t)).toBe('Balance 12.50. 3 orders on the move.');
    expect(ordersSummary(0, 1, 1, t)).toContain('1 unpaid — top up to release it.');
    expect(money(undefined, undefined)).toBe('0.00');
  });

  it('says the balance in the store’s money where it has one', () => {
    expect(ordersSummary(12.5, 3, 0, t, 'ETB')).toBe('Balance ETB 12.50. 3 orders on the move.');
    expect(money(12.5, 'KES')).toBe('KES 12.50');
  });
});

describe('a store’s own account', () => {
  it('is an email that looks like one and a password of at least eight characters', () => {
    expect(accountBlocker('orders@dukabora.example', 'maziwa-lala')).toBeNull();
    expect(accountBlocker('  orders@dukabora.example ', '12345678')).toBeNull();
    expect(accountBlocker('', 'maziwa-lala')).toBe('vendor.account.needEmail');
    expect(accountBlocker('orders', 'maziwa-lala')).toBe('vendor.account.needEmail');
    expect(accountBlocker('orders@dukabora', 'maziwa-lala')).toBe('vendor.account.needEmail');
    expect(accountBlocker('orders@dukabora.example', '1234567')).toBe('vendor.account.needPassword');
  });
  it('is asked for only where the server has said the store has none', () => {
    expect(needsAccount({ hasAccount: false })).toBe(true);
    expect(needsAccount({ hasAccount: true })).toBe(false);
    // Not known yet is not "no": a store is never told to set up an account it already has.
    expect(needsAccount({})).toBe(false);
    expect(needsAccount(null)).toBe(false);
    expect(needsAccount(undefined)).toBe(false);
  });
});

describe('what became of a message to the store’s own system', () => {
  const base = { id: 'cb_1', event: 'collected', url: 'https://store.example/hook', at: '2026-10-18T07:00:00.000Z' };

  it('says it arrived, that it is being sent, that it is tried again and when, or that it was given up — and why, in our words', () => {
    expect(callbackLine({ ...base, state: 'delivered', attempts: 1, deliveredAt: '2026-10-18T07:00:05.000Z' }, t)).toMatchObject({ warn: false, text: expect.stringMatching(/^Arrived /) });
    expect(callbackLine({ ...base, state: 'pending', attempts: 0 }, t)).toEqual({ warn: false, text: 'Being sent.' });
    const retrying = callbackLine({ ...base, state: 'pending', attempts: 2, nextTryAt: '2026-10-18T07:20:00.000Z', lastError: 'Your system answered 503' }, t);
    expect(retrying.warn).toBe(true);
    expect(retrying.text).toMatch(/^Not arrived yet: tried 2 times, tried again by itself .+\. Last time: Your system answered 503\.$/);
    expect(callbackLine({ ...base, state: 'failed', attempts: 8, lastError: 'No answer in time' }, t)).toEqual({ warn: true, text: 'Not arrived: given up after 8 tries. Put your system right, then send it again. Last time: No answer in time.' });
  });
});
