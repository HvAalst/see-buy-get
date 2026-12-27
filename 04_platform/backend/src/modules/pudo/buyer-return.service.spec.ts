import { BuyerReturnService, DEFAULT_RETURN_WINDOW_DAYS, RETURN_ANSWER_DAYS, RETURN_CODE_DAYS } from './buyer-return.service';
import type { Parcel } from './pudo.types';

/**
 * 2026-12-15 — A RETURN A BUYER ASKS FOR (buyer-return.service.ts), its rules alone: who may ask, within which days, what the
 * store's yes holds, and what the counter is refused. The parcels, stores and shops around it are stand-ins holding only what the
 * service reads; the whole path through the real services and doors is test/buyer-return.e2e-spec.ts.
 */
const DAY = 86_400_000;
const COLLECTED = Date.parse('2026-12-01T10:00:00.000Z');
const BUYER = { personDid: 'did:person:buyer', phoneHash: 'hash-buyer' };

function world(policy: Record<string, unknown> = {}, balance = 1000) {
  const parcel = {
    parcelId: 'PUD-ORIG1',
    vendorId: 'v1',
    status: 'Delivered',
    deliveredAt: new Date(COLLECTED).toISOString(),
    scans: [],
    size: 'S',
    weightKg: 1,
    dimensionsCm: { l: 20, w: 15, h: 10 },
    declaredValue: 50,
    originAgentDid: 'shop-store',
    destAgentDid: 'shop-buyer',
    externalOrderId: 'ORD-9',
    receiverPersonDid: BUYER.personDid,
  } as unknown as Parcel;
  const made: Parcel[] = [];
  const parcels = {
    requireReceiver: jest.fn((id: string, who: { personDid: string }) => {
      if (id !== parcel.parcelId || who.personDid !== BUYER.personDid) throw new Error('Parcel not found');
      return parcel;
    }),
    get: jest.fn((id: string) => (id === parcel.parcelId ? parcel : made.find((p) => p.parcelId === id))),
    createInbound: jest.fn(() => {
      const p = { parcelId: `PUD-BACK${made.length + 1}`, shipmentCost: 7 } as unknown as Parcel;
      made.push(p);
      return { parcel: p, label: null, paid: true };
    }),
    createConsumerSend: jest.fn(() => {
      const p = { parcelId: `PUD-BACK${made.length + 1}`, shipmentCost: 7 } as unknown as Parcel;
      made.push(p);
      return { parcel: p, code: {} };
    }),
    markBuyerReturn: jest.fn(),
    intakeInbound: jest.fn((id: string) => made.find((p) => p.parcelId === id)),
    intakeConsumerSend: jest.fn((id: string) => made.find((p) => p.parcelId === id)),
  };
  let wallet = balance;
  const vendors = {
    has: (id: string) => id === 'v1',
    get: () => ({ vendorId: 'v1', did: 'did:vendor:v1', name: 'Duka Store', country: 'KE', contactMobile: '+254700000001', shippingPolicy: { mode: 'vendor_pays', ...policy } }),
    balanceOf: () => wallet,
    notify: jest.fn(),
  };
  const shops: Record<string, { did: string; shopName: string; open: boolean }> = {
    'shop-buyer': { did: 'shop-buyer', shopName: 'Buyer Corner', open: true },
    'shop-store': { did: 'shop-store', shopName: 'Store Corner', open: true },
    'shop-other': { did: 'shop-other', shopName: 'Other Corner', open: true },
  };
  const agents = {
    find: (did: string) => shops[did],
    get: (did: string) => shops[did],
    countryOf: () => 'KE',
    assertNamedAtMint: (did: string) => {
      if (!shops[did].open) throw new Error('closed');
    },
  };
  const routing = {
    quoteShipment: jest.fn(() => ({ locked: { gross: 7 }, currency: 'KES', insurance: { premiumPct: 0, freeLimit: 0 }, crossesBorder: false, withinUnion: false })),
  };
  let held: { quoteId: string; expiresAt: string; fromPointId: string; toPointId: string; quote: unknown } | undefined;
  const quotes = {
    hold: jest.fn((input: { fromPointId: string; toPointId: string; quote: unknown; holdForMs: number }, now: number) => {
      held = { quoteId: 'q1', expiresAt: new Date(now + input.holdForMs).toISOString(), fromPointId: input.fromPointId, toPointId: input.toPointId, quote: input.quote };
      return held;
    }),
    require: jest.fn(() => held),
    markRedeemed: jest.fn(),
  };
  // The photos still kept (2026-12-16: support's door serves only those); a test deletes one by taking it off this list.
  const kept = new Set<string>(['m1', 'm2', 'm3']);
  const media = { requireHeld: jest.fn(), adopt: jest.fn(), anchorParcelTerminal: jest.fn(), mayAdopt: jest.fn(() => true), get: (id: string) => (kept.has(id) ? { mediaId: id } : undefined) };
  const notifications = { notify: jest.fn(() => Promise.resolve()) };
  const service = new BuyerReturnService(parcels as never, vendors as never, agents as never, routing as never, quotes as never, media as never, notifications as never);
  return { service, parcel, parcels, vendors, shops, routing, quotes, media, kept, notifications, setBalance: (n: number) => (wallet = n) };
}

const askAt = COLLECTED + 3 * DAY;

describe('a return a buyer asks for', () => {
  it('is open to the buyer for the store’s days after collection, 14 where the store names none', () => {
    const { service } = world();
    expect(DEFAULT_RETURN_WINDOW_DAYS).toBe(14);
    expect(service.terms('PUD-ORIG1', BUYER, askAt)).toMatchObject({ can: 'yes', windowDays: 14, paidBy: 'vendor', shop: { did: 'shop-buyer' } });
    expect(service.terms('PUD-ORIG1', BUYER, COLLECTED + 15 * DAY)).toMatchObject({ can: 'closed' });
    expect(world({ returnWindowDays: 30 }).service.terms('PUD-ORIG1', BUYER, COLLECTED + 15 * DAY)).toMatchObject({ can: 'yes', windowDays: 30 });
    expect(world({ returnWindowDays: 0 }).service.terms('PUD-ORIG1', BUYER, askAt)).toMatchObject({ can: 'none' });
  });

  it('is nobody else’s to ask: another person is told the parcel does not exist', () => {
    const { service } = world();
    expect(() => service.terms('PUD-ORIG1', { personDid: 'did:person:other', phoneHash: 'x' }, askAt)).toThrow(/not found/);
  });

  it('is refused outside the window, with nothing kept and the store not told', () => {
    const { service, vendors, notifications } = world();
    expect(() => service.ask('PUD-ORIG1', BUYER, { reason: 'Too small' }, COLLECTED + 20 * DAY)).toThrow(/up to 14 days after collection, and this parcel was collected on/);
    expect(service.forStore('v1')).toEqual([]);
    expect(vendors.notify).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('is refused before collection, and where the store takes none', () => {
    const w = world();
    (w.parcel as { status: string }).status = 'Ready_For_Pickup';
    expect(() => w.service.ask('PUD-ORIG1', BUYER, { reason: 'Too small' }, askAt)).toThrow(/once you have collected/);
    expect(() => world({ returnWindowDays: 0 }).service.ask('PUD-ORIG1', BUYER, { reason: 'Too small' }, askAt)).toThrow(/takes no returns through SeeBuyGet/);
  });

  it('needs a reason, three photos at most, and is asked once', () => {
    const { service, vendors, notifications } = world();
    expect(() => service.ask('PUD-ORIG1', BUYER, { reason: ' ' }, askAt)).toThrow(/Say why/);
    expect(() => service.ask('PUD-ORIG1', BUYER, { reason: 'Broken', photoRefs: ['a', 'b', 'c', 'd'] }, askAt)).toThrow(/Three photos at most/);
    const asked = service.ask('PUD-ORIG1', BUYER, { reason: 'Broken  on arrival', photoRefs: ['m1'] }, askAt);
    expect(asked).toMatchObject({ state: 'asked', reason: 'Broken on arrival', photoCount: 1, fromShop: 'Buyer Corner' });
    expect(asked).not.toHaveProperty('code');
    expect(vendors.notify).toHaveBeenCalledWith('v1', 'return.requested', expect.not.objectContaining({ buyerPhoneHash: expect.anything() }));
    expect(notifications.notify).toHaveBeenCalledWith('did:vendor:v1', expect.objectContaining({ kind: 'return_asked', link: '/?go=orders' }));
    expect(() => service.ask('PUD-ORIG1', BUYER, { reason: 'Again' }, askAt)).toThrow(/asked for already/);
  });

  it('accepted by a store that pays: priced from the parcel’s own box, held for the code’s days, a code good once', () => {
    const { service, routing, quotes, notifications } = world();
    const asked = service.ask('PUD-ORIG1', BUYER, { reason: 'Wrong colour' }, askAt);
    const row = service.accept(asked.returnId, 'v1', 'Mary', {}, askAt + DAY);
    expect(row).toMatchObject({ state: 'accepted', toShop: 'Store Corner', price: { amount: 7, currency: 'KES' }, decidedBy: 'Mary' });
    expect(routing.quoteShipment).toHaveBeenCalledWith('shop-buyer', 'shop-store', 'S', expect.any(Number), expect.objectContaining({ kg: 1, dims: { l: 20, w: 15, h: 10 }, vendorId: 'v1' }));
    expect(quotes.hold).toHaveBeenCalledWith(expect.objectContaining({ vendorId: 'v1', fromPointId: 'shop-buyer', toPointId: 'shop-store', holdForMs: RETURN_CODE_DAYS * DAY }), askAt + DAY);
    const mine = service.terms('PUD-ORIG1', BUYER, askAt + DAY).current!;
    expect(mine.code).toMatch(/^RET-[0-9A-F]{10}$/);
    // The store's own price for its return is the store's: the buyer is not shown it.
    expect(mine).not.toHaveProperty('price');
    expect(notifications.notify).toHaveBeenLastCalledWith(BUYER.personDid, expect.objectContaining({ kind: 'return_answered', link: '/?parcel=PUD-ORIG1' }));
  });

  it('a store that pays is refused its yes while its balance is short of the return', () => {
    const w = world({}, 3);
    const asked = w.service.ask('PUD-ORIG1', BUYER, { reason: 'Wrong colour' }, askAt);
    expect(() => w.service.accept(asked.returnId, 'v1', 'Mary', {}, askAt + DAY)).toThrow(/Top up first: the return costs 7.00 KES/);
    expect(w.quotes.hold).not.toHaveBeenCalled();
    expect(w.service.forStore('v1', askAt + DAY)[0].state).toBe('asked');
  });

  it('is another store’s to answer: one not its own does not exist', () => {
    const { service } = world();
    const asked = service.ask('PUD-ORIG1', BUYER, { reason: 'Wrong colour' }, askAt);
    expect(() => service.accept(asked.returnId, 'v2', 'Eve', {}, askAt + DAY)).toThrow(/no such return/);
    expect(() => service.decline(asked.returnId, 'v2', 'Eve', 'No thanks', askAt + DAY)).toThrow(/no such return/);
  });

  it('declined with a reason the buyer reads, and no code', () => {
    const { service, notifications } = world();
    const asked = service.ask('PUD-ORIG1', BUYER, { reason: 'Wrong colour' }, askAt);
    expect(() => service.decline(asked.returnId, 'v1', 'Mary', '', askAt + DAY)).toThrow(/Say why you decline/);
    service.decline(asked.returnId, 'v1', 'Mary', 'Worn and washed', askAt + DAY);
    const mine = service.terms('PUD-ORIG1', BUYER, askAt + DAY).current!;
    expect(mine).toMatchObject({ state: 'declined', declineReason: 'Worn and washed' });
    expect(mine).not.toHaveProperty('code');
    expect(() => service.accept(asked.returnId, 'v1', 'Mary', {}, askAt + DAY)).toThrow(/not waiting/);
    expect(notifications.notify).toHaveBeenLastCalledWith(BUYER.personDid, expect.objectContaining({ kind: 'return_answered' }));
  });

  it('lapses unanswered after the store’s days, and may then be asked again', () => {
    const { service } = world({ returnWindowDays: 30 });
    const asked = service.ask('PUD-ORIG1', BUYER, { reason: 'Wrong colour' }, askAt);
    const later = askAt + RETURN_ANSWER_DAYS * DAY;
    expect(() => service.accept(asked.returnId, 'v1', 'Mary', {}, later)).toThrow(/not waiting/);
    expect(service.terms('PUD-ORIG1', BUYER, later)).toMatchObject({ can: 'yes', current: { state: 'lapsed' } });
  });

  describe('at the counter', () => {
    function accepted(policy: Record<string, unknown> = {}) {
      const w = world(policy);
      const asked = w.service.ask('PUD-ORIG1', BUYER, { reason: 'Wrong colour' }, askAt);
      w.service.accept(asked.returnId, 'v1', 'Mary', {}, askAt + DAY);
      const code = w.service.terms('PUD-ORIG1', BUYER, askAt + DAY).current!.code!;
      return { ...w, code, returnId: asked.returnId };
    }

    it('only at the shop it was asked at, with a photo, and once', () => {
      const w = accepted();
      expect(() => w.service.atCounter(w.code, 'shop-other', askAt + 2 * DAY)).toThrow(/handed in at Buyer Corner, not here/);
      expect(() => w.service.atCounter('RET-NOPE', 'shop-buyer', askAt + 2 * DAY)).toThrow(/No return has that code/);
      expect(w.service.atCounter(w.code.toLowerCase(), 'shop-buyer', askAt + 2 * DAY)).toMatchObject({ storeName: 'Duka Store', toShop: 'Store Corner', paidBy: 'vendor' });
      expect(() => w.service.takeIn(w.code, 'shop-buyer', '', askAt + 2 * DAY)).toThrow(/Take a photo/);
      const done = w.service.takeIn(w.code, 'shop-buyer', 'photo-1', askAt + 2 * DAY);
      expect(done).toMatchObject({ parcelId: 'PUD-BACK1' });
      expect(done).not.toHaveProperty('cashTaken');
      expect(w.parcels.createInbound).toHaveBeenCalledWith(expect.objectContaining({ vendorId: 'v1', originAgentDid: 'shop-buyer', destAgentDid: 'shop-store', buyerMobile: '+254700000001', photoOfParcel: 'PUD-ORIG1', routeMode: 'locked' }));
      expect(w.parcels.markBuyerReturn).toHaveBeenCalledWith('PUD-BACK1', { personDid: BUYER.personDid, returnOf: 'PUD-ORIG1', returnId: w.returnId });
      expect(w.quotes.markRedeemed).toHaveBeenCalledWith('q1', 'PUD-BACK1');
      expect(() => w.service.takeIn(w.code, 'shop-buyer', 'photo-2', askAt + 2 * DAY)).toThrow(/handed in already, as PUD-BACK1/);
      expect(w.parcels.createInbound).toHaveBeenCalledTimes(1);
    });

    it('where the buyer pays: made as the buyer’s own booking, its cash taken at the counter', () => {
      const w = accepted({ returnsPaidBy: 'buyer' });
      expect(w.service.terms('PUD-ORIG1', BUYER, askAt + DAY).current).toMatchObject({ paidBy: 'buyer', price: { amount: 7, currency: 'KES' } });
      expect(w.routing.quoteShipment).toHaveBeenCalledWith('shop-buyer', 'shop-store', 'S', expect.any(Number), expect.objectContaining({ consumer: true }));
      expect(w.service.atCounter(w.code, 'shop-buyer', askAt + 2 * DAY)).toMatchObject({ paidBy: 'buyer', cashDue: 7 });
      const done = w.service.takeIn(w.code, 'shop-buyer', 'photo-1', askAt + 2 * DAY);
      expect(done).toMatchObject({ cashTaken: 7 });
      expect(w.parcels.createConsumerSend).toHaveBeenCalledWith(expect.objectContaining({ senderPersonDid: BUYER.personDid, receiverMobile: '+254700000001' }));
      expect(w.parcels.intakeConsumerSend).toHaveBeenCalledWith('PUD-BACK1', 'shop-buyer', 'photo-1', undefined, undefined, {});
      expect(w.parcels.createInbound).not.toHaveBeenCalled();
    });

    it('2026-12-27 — paid by phone or QR code at the counter: asked by the return’s own code, handed on with the take-in, and no cash said', () => {
      const w = accepted({ returnsPaidBy: 'buyer' });
      expect(w.service.toPay(w.code, 'shop-buyer', askAt + 2 * DAY)).toEqual({ ref: w.code, amount: 7, currency: 'KES' });
      expect(() => w.service.toPay(w.code, 'shop-other', askAt + 2 * DAY)).toThrow(/handed in at Buyer Corner, not here/);
      w.parcels.intakeConsumerSend.mockImplementationOnce((id: string) => Object.assign(w.parcels.get(id)!, { paidAtCounter: { paymentId: 'cp_1' } }));
      const done = w.service.takeIn(w.code, 'shop-buyer', 'photo-1', askAt + 2 * DAY, 'cp_1');
      expect(w.parcels.intakeConsumerSend).toHaveBeenCalledWith('PUD-BACK1', 'shop-buyer', 'photo-1', undefined, undefined, { paymentId: 'cp_1', paidAs: { for: 'buyer_return', ref: w.code } });
      expect(done).toMatchObject({ parcelId: 'PUD-BACK1' });
      expect(done).not.toHaveProperty('cashTaken');
    });

    it('where the store pays, the buyer is asked nothing at the counter', () => {
      const w = accepted();
      expect(() => w.service.toPay(w.code, 'shop-buyer', askAt + 2 * DAY)).toThrow(/There is nothing to pay here for/);
    });

    it('a store gone short since its yes: refused, the store told, the code still good', () => {
      const w = accepted();
      w.setBalance(1);
      expect(() => w.service.takeIn(w.code, 'shop-buyer', 'photo-1', askAt + 2 * DAY)).toThrow(/balance is short/);
      expect(w.parcels.createInbound).not.toHaveBeenCalled();
      expect(w.notifications.notify).toHaveBeenLastCalledWith('did:vendor:v1', expect.objectContaining({ kind: 'return_asked' }));
      w.setBalance(100);
      expect(w.service.takeIn(w.code, 'shop-buyer', 'photo-1', askAt + 2 * DAY)).toMatchObject({ parcelId: 'PUD-BACK1' });
    });

    it('a code past its days has lapsed', () => {
      const w = accepted();
      expect(() => w.service.takeIn(w.code, 'shop-buyer', 'photo-1', askAt + DAY + RETURN_CODE_DAYS * DAY)).toThrow(/code ran out on/);
      expect(w.parcels.createInbound).not.toHaveBeenCalled();
    });

    it('a failure while it is made keeps nothing: the code is good again', () => {
      const w = accepted();
      w.parcels.intakeInbound.mockImplementationOnce(() => {
        throw new Error('shelf full');
      });
      expect(() => w.service.takeIn(w.code, 'shop-buyer', 'photo-1', askAt + 2 * DAY)).toThrow(/shelf full/);
      expect(w.service.get(w.returnId)).toMatchObject({ state: 'accepted' });
      expect(w.service.get(w.returnId)).not.toHaveProperty('returnParcelId');
    });
  });

  it('staff read each row with its country and the buyer’s photos still kept — those of that return alone, for their own door', () => {
    const { service, kept } = world();
    const asked = service.ask('PUD-ORIG1', BUYER, { reason: 'Wrong colour', photoRefs: ['m1', 'm2'] }, askAt);
    const [row] = service.forStaff(askAt);
    expect(row).toMatchObject({ country: 'KE', storeName: 'Duka Store', state: 'asked', photoCount: 2, photoRefs: ['m1', 'm2'] });
    // 2026-12-16 — support's door serves this return's own photos, and nothing for a return that does not exist.
    expect(service.staffPhotos(asked.returnId)).toEqual(['m1', 'm2']);
    expect(service.staffPhotos('brt_nope')).toEqual([]);
    expect(service.countryOf(asked.returnId)).toBe('KE');
    expect(service.countryOf('brt_nope')).toBeNull();
    // A photo deleted with its proof (90 days after the ask) is neither listed nor served; the count still says what the buyer sent.
    kept.delete('m2');
    expect(service.staffPhotos(asked.returnId)).toEqual(['m1']);
    expect(service.forStaff(askAt)[0]).toMatchObject({ photoCount: 2, photoRefs: ['m1'] });
  });
});
