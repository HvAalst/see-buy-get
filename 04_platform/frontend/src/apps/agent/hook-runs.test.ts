// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'preact/test-utils';
import { SHOP, later, openShop, runShopApp, settle, standInServer } from './hookHarness';

/*
 * 2026-12-03 — THE SHOP APP RUN BY ITS TESTS (the owner: "make the changes as recommended"): what the counter does over
 * time and in order — a payment by phone read again until it is paid, a walk-up's price said as the form fills, a freight
 * booking sent from the form as it stands, a person's booking labelled once taken in — was checked by reading lines of
 * the app's source. Here the app's own hook runs whole, against a stand-in server that writes down every call.
 */

const OTHER = 'did:sbg:pudo:mama';
const NOT_FOUND = { error: { code: 'NOT_FOUND', status: 404, title: 'Not found', retryable: false } as never };

/** What the counter says before a take-in: our promise, our cover, cash taken — and here, paid by phone first. */
function terms(payByPhone?: { qr?: boolean }) {
  return { promise: 'ours', jurisdiction: 'KE', level: 'full', coverLimit: 5000, coverBasis: 'declared', currency: 'KES', cashAccepted: true, paidOut: true, ...(payByPhone ? { payByPhone: { to: 'Partner Ltd', price: 250, currency: 'KES', ...payByPhone } } : {}) };
}

/** A payment as the server tells it: asked `agoMs` ago, in the state given. */
function payment(state: 'asked' | 'paid', askedAt: string, byQr = false) {
  return { paymentId: 'pay_1', state, phoneEnds: byQr ? '' : '123', amount: 250, currency: 'KES', test: true, askedAt, ...(byQr ? { byQr: true } : {}) };
}

/** The pretend clock moved on, and what it set going landed. */
async function wait(ms: number) {
  await act(async () => void vi.advanceTimersByTime(ms));
  await settle();
}

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear(); // a take-in begun in one check is not found again in the next
});

/*
 * 2026-12-13 — WHAT STAYED AT THE COUNTER, AND WHY: the parcels the driver's vehicle could not take are kept on the hand-over screen
 * with the server's reason for each, after any question about parcels going another way; read, the counter goes home.
 */
describe('a hand-over the vehicle could not take whole, as the app runs it', () => {
  const handed = (rejected: Array<{ parcelId: string; reason: string; planned?: string }>) =>
    standInServer(openShop({ handover: { data: { manifestId: 'man_1', driverBadgeId: 'DRV-1', vehicle: 'bus', handed: ['PUD-1'], rejected, expected: [], missed: [], shortShipped: false } } }));
  const handOver = async (server: ReturnType<typeof standInServer>) => {
    const app = await runShopApp(server);
    await app.act((a) => a.go('handover'));
    await app.act((a) => a.setHandover({ badge: 'drv-1' }));
    for (const id of ['PUD-1', 'PUD-2', 'PUD-3']) await app.act((a) => a.toggleHandover(id));
    await app.act((a) => a.submitHandover());
    return app;
  };

  it('keeps each parcel left with its reason on the screen; read, it goes home', async () => {
    const app = await handOver(handed([{ parcelId: 'PUD-2', reason: 'vehicle_full' }, { parcelId: 'PUD-3', reason: 'in_a_bag' }]));
    expect(app.state.handover.left).toEqual([{ parcelId: 'PUD-2', reason: 'vehicle_full' }, { parcelId: 'PUD-3', reason: 'in_a_bag' }]);
    expect(app.state.screen).toBe('handover');
    await app.act((a) => a.closeLeftHandover());
    expect([app.state.screen, app.state.handover.left]).toEqual(['home', []]);
    await app.stop();
  });

  it('asks first about one going another way, then says what stayed when it is kept for its own way', async () => {
    const app = await handOver(handed([{ parcelId: 'PUD-2', reason: 'off_plan', planned: 'Nakuru Hub' }, { parcelId: 'PUD-3', reason: 'fragile_not_allowed_on_vehicle' }]));
    expect(app.state.handover.offPlan).toEqual([{ parcelId: 'PUD-2', planned: 'Nakuru Hub' }]);
    expect(app.state.handover.left).toEqual([{ parcelId: 'PUD-3', reason: 'fragile_not_allowed_on_vehicle' }]);
    await app.act((a) => a.keepOffPlanHandover());
    expect([app.state.handover.offPlan, app.state.handover.left]).toEqual([[], [{ parcelId: 'PUD-3', reason: 'fragile_not_allowed_on_vehicle' }]]);
    await app.stop();
  });

  it('sent another way with a reason: what the vehicle still could not take joins what stayed before', async () => {
    let calls = 0;
    const server = standInServer(
      openShop({
        handover: () => {
          calls += 1;
          return calls === 1
            ? { data: { manifestId: 'man_1', driverBadgeId: 'DRV-1', vehicle: 'bus', handed: ['PUD-1'], rejected: [{ parcelId: 'PUD-2', reason: 'off_plan', planned: 'Nakuru Hub' }, { parcelId: 'PUD-3', reason: 'vehicle_full' }], expected: [], missed: [], shortShipped: false } }
            : { data: { manifestId: 'man_1', driverBadgeId: 'DRV-1', vehicle: 'bus', handed: [], rejected: [{ parcelId: 'PUD-2', reason: 'over_20kg_for_vehicle' }], expected: [], missed: [], shortShipped: false } };
        },
      }),
    );
    const app = await handOver(server);
    await app.act((a) => a.submitOffPlanHandover('no_transport'));
    expect(calls).toBe(2);
    expect(app.state.handover.left).toEqual([{ parcelId: 'PUD-3', reason: 'vehicle_full' }, { parcelId: 'PUD-2', reason: 'over_20kg_for_vehicle' }]);
    expect(app.state.screen).toBe('handover');
    await app.stop();
  });

  it('everything taken: home at once, nothing left to say', async () => {
    const app = await handOver(handed([]));
    expect([app.state.screen, app.state.handover.left]).toEqual(['home', []]);
    await app.stop();
  });
});

/*
 * 2026-12-13 — A BOOKED PARCEL REFUSED AT THE COUNTER: why and the photo sent for the parcel on the take-in, and the take-in
 * cleared for the next one; refused by the server, the form stays as it was.
 */
describe('a booked parcel refused at the counter, as the app runs it', () => {
  const booked = { data: { parcelId: 'PUD-RF1', kind: 'peer_send', status: 'Created', intakeReady: true, size: 'S', weightKg: 1, fragile: false, destZone: 'Z', cashDue: 0, currency: 'KES', weighs: false } };
  it('sends why and the photo for the parcel on the take-in, then clears it for the next one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const server = standInServer(openShop({ takeInTerms: { data: terms({}) }, intakePreview: booked, refuseAtCounter: { data: { parcelId: 'PUD-RF1', reason: 'other', refusedAt: '2026-12-13T10:00:00Z' } } }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setAccept({ parcelId: 'pud-rf1' }));
    await wait(2_000);
    expect(app.state.preMintState).toBe('ready');
    let done = false;
    await app.act(async (a) => void (done = await a.refuseAtCounter('other', 'media_1', 'smells of fuel')));
    expect(done).toBe(true);
    expect(server.called('refuseAtCounter')).toEqual([['PUD-RF1', { reason: 'other', photoRef: 'media_1', note: 'smells of fuel' }]]);
    expect([app.state.preMint, app.state.preMintState, app.state.accept.parcelId]).toEqual([null, 'idle', '']);
    await app.stop();
  });

  it('refused by the server: the parcel stays on the take-in, and nothing is said to be done', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const server = standInServer(openShop({ takeInTerms: { data: terms({}) }, intakePreview: booked, refuseAtCounter: { error: { code: 'INVALID_STATE', status: 400, title: 'x', retryable: false } as never } }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setAccept({ parcelId: 'pud-rf1' }));
    await wait(2_000);
    let done = true;
    await app.act(async (a) => void (done = await a.refuseAtCounter('damaged', 'media_1')));
    expect(done).toBe(false);
    expect(app.state.preMint?.parcelId).toBe('PUD-RF1');
    await app.stop();
  });
});

/*
 * 2026-12-22 — A TOP-UP WITH A PAYMENT PAGE (the money audit): in the Netherlands the top-up is paid on a page of the payment
 * hub (iDEAL), and the app has to open it. It did not: the reference was shown and nothing could be paid. With a page, it opens;
 * without one, the reference to quote is said, as before.
 */
describe('topping up the balance, as the app runs it', () => {
  it('opens the payment page when the answer has one, and says the reference when it has none', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...globalThis.location, hash: '', assign });
    try {
      const page = { reference: 'TOP-1', amount: 50, currency: 'EUR', status: 'open', link: 'https://pay.example/checkout/tr_9' };
      const server = standInServer(openShop({ topUp: { data: page } }));
      const app = await runShopApp(server);
      await app.act((a) => a.topUp(50));
      expect(server.called('topUp')).toEqual([[SHOP, 50, undefined]]);
      expect(assign).toHaveBeenCalledWith('https://pay.example/checkout/tr_9');
      expect(app.state.funding).toMatchObject({ link: 'https://pay.example/checkout/tr_9' });
      server.answers.topUp = { data: { reference: 'TOP-2', amount: 50, currency: 'KES', status: 'asked' } };
      await app.act((a) => a.topUp(50, '0700 000 123'));
      expect(assign).toHaveBeenCalledTimes(1);
      expect(app.state.toasts.some((x) => (x.detail ?? '').includes('TOP-2'))).toBe(true);
      await app.stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('a payment by phone at the counter, as the app runs it', () => {
  it('asks the sender’s phone for the parcel on the sticker, then reads it every three seconds until it is paid', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const askedAt = new Date().toISOString();
    let reads = 0;
    const server = standInServer(
      openShop({
        takeInTerms: { data: terms({}) },
        intakePreview: NOT_FOUND,
        askPhonePayment: { data: payment('asked', askedAt) },
        phonePayment: () => ({ data: payment(++reads >= 2 ? 'paid' : 'asked', askedAt) }),
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setAccept({ parcelId: ' pud-ab12cd ' }));
    await app.act((a) => a.askPhonePayment(' 0700 000 123 '));
    expect(server.called('askPhonePayment')).toEqual([[SHOP, 'PUD-AB12CD', '0700 000 123']]);
    expect(app.state.phonePay).toMatchObject({ paymentId: 'pay_1', state: 'asked', parcelId: 'PUD-AB12CD' });

    await wait(2_999);
    expect(server.called('phonePayment')).toHaveLength(0);
    await wait(1);
    expect(server.called('phonePayment')).toEqual([['pay_1']]);
    expect(app.state.phonePay?.state).toBe('asked');
    await wait(3_000);
    expect(server.called('phonePayment')).toHaveLength(2);
    expect(app.state.phonePay).toMatchObject({ state: 'paid', parcelId: 'PUD-AB12CD' });
    // Paid: never read again.
    await wait(60_000);
    expect(server.called('phonePayment')).toHaveLength(2);
    await app.stop();
  });

  /** A counter that has asked for a payment the server says was asked `msAgo` before — kept at that one moment. */
  async function asking(byQr: boolean, msAgo: number) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const askedAt = new Date(Date.now() - msAgo).toISOString();
    const server = standInServer(
      openShop({ takeInTerms: { data: terms(byQr ? { qr: true } : {}) }, intakePreview: NOT_FOUND, askPhonePayment: { data: payment('asked', askedAt, byQr) }, phonePayment: () => ({ data: payment('asked', askedAt, byQr) }) }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await app.act((a) => a.askPhonePayment(byQr ? '' : '0700000123'));
    return { server, app };
  }

  it('gives up a phone’s prompt three minutes after it was asked', async () => {
    // Asked 2 min 50 s ago: read at 2:53, 2:56, 2:59 and 3:02 — and not after.
    const { server, app } = await asking(false, 170_000);
    for (let i = 0; i < 5; i++) await wait(3_000);
    expect(server.called('phonePayment')).toHaveLength(4);
    await wait(60_000);
    expect(server.called('phonePayment')).toHaveLength(4);
    await app.stop();
  });

  it('asks no phone for a page from a QR code, and reads it past three minutes', async () => {
    const { server, app } = await asking(true, 170_000);
    expect(server.called('askPhonePayment')).toEqual([[SHOP, 'PUD-AB12CD', undefined]]);
    for (let i = 0; i < 5; i++) await wait(3_000);
    expect(server.called('phonePayment')).toHaveLength(5);
    await app.stop();
  });

  it('gives up a page from a QR code sixteen minutes after it was asked', async () => {
    // Asked 15 min 50 s ago: read four times, the last at 16:02 — and not after.
    const { server, app } = await asking(true, 950_000);
    for (let i = 0; i < 5; i++) await wait(3_000);
    expect(server.called('phonePayment')).toHaveLength(4);
    await wait(60_000);
    expect(server.called('phonePayment')).toHaveLength(4);
    await app.stop();
  });

  it('asks nothing without a sticker, nor of a phone with no number', async () => {
    const server = standInServer(openShop({ takeInTerms: { data: terms({}) } }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.askPhonePayment('0700000123'));
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await app.act((a) => a.askPhonePayment('   '));
    expect(server.called('askPhonePayment')).toEqual([]);
    await app.stop();
  });

  it('sends the paid payment with the take-in, and none while it is only asked', async () => {
    const askedAt = new Date().toISOString();
    const server = standInServer(
      openShop({
        takeInTerms: { data: terms({}) },
        intakePreview: NOT_FOUND,
        askPhonePayment: { data: payment('asked', askedAt) },
        accept: { data: { parcelId: 'PUD-AB12CD' } },
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD', destPudoDid: OTHER }));
    await app.act((a) => a.askPhonePayment('0700000123'));
    // 2026-12-13 — not taken in until the counter has asked the sender about the goods we never carry.
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toHaveLength(0);
    await app.act((a) => a.setAccept({ nothingForbidden: true }));
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toHaveLength(1);
    expect(server.called('accept')[0][0]).toMatchObject({ nothingForbidden: true });
    expect(server.called('accept')[0][0]).not.toHaveProperty('paymentId');

    server.answers.askPhonePayment = { data: payment('paid', askedAt) };
    await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD', destPudoDid: OTHER, nothingForbidden: true }));
    await app.act((a) => a.askPhonePayment('0700000123'));
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')).toHaveLength(2);
    expect(server.called('accept')[1][0]).toMatchObject({ parcelId: 'PUD-AB12CD', paymentId: 'pay_1' });
    // Taken in: the payment is the parcel's now, and the next take-in starts with none.
    expect(app.state.phonePay).toBeNull();
    await app.stop();
  });
});

describe('a walk-up’s price, said as the take-in fills', () => {
  it('says the price of a walk-up on a road route, as it does a card’s; none where the route sets no price; always for one collected here', async () => {
    const server = standInServer(openShop({ classify: { data: { size: 'S', dedicated: false } }, walkUpQuote: { data: { byRoad: { route: 'NL-BG' }, locked: { gross: 41.5 }, currency: 'EUR' } } }));
    const app = await runShopApp(server);
    await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
    await app.act((a) => a.deriveSize());
    expect(server.called('walkUpQuote')).toEqual([]);
    await app.act((a) => a.setAccept({ destPudoDid: OTHER }));
    expect(server.called('walkUpQuote')).toEqual([[SHOP, OTHER, { l: 30, w: 20, h: 10, kg: 2 }, undefined]]);
    expect(app.state.acceptPrice).toEqual({ gross: 41.5, currency: 'EUR' });

    // A price worked out, but by none of the country's card, a border or a road: the shop's own, which nobody here says.
    server.answers.walkUpQuote = { data: { locked: { gross: 9 }, currency: 'EUR' } };
    await app.act((a) => a.setAccept({ fragile: true }));
    expect(server.called('walkUpQuote').slice(-1)[0]).toEqual([SHOP, OTHER, { l: 30, w: 20, h: 10, kg: 2 }, true]);
    expect(app.state.acceptPrice).toBeNull();

    // Collected at this very shop: its price is always said.
    await app.act((a) => a.setAccept({ destPudoDid: SHOP }));
    expect(app.state.acceptPrice).toEqual({ gross: 9, currency: 'EUR' });
    await app.stop();
  });

  it('2026-12-18 — says what waiting at the shop it goes to costs, from the same quote, and forgets it once the parcel is taken in or the shop cleared', async () => {
    const waiting = { freeDays: 3, perDay: 50, currency: 'KES', maxDays: 14, backToSender: true, senderPaysDays: true };
    const server = standInServer(openShop({ classify: { data: { size: 'S', dedicated: false } }, walkUpQuote: { data: { zone: 'KE-NBO', locked: { gross: 300 }, currency: 'KES', waiting } } }));
    const app = await runShopApp(server);
    await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
    await app.act((a) => a.deriveSize());
    expect(app.state.acceptWaiting).toBeNull();
    await app.act((a) => a.setAccept({ destPudoDid: OTHER }));
    expect(app.state.acceptWaiting).toEqual(waiting);
    // A shop where a day costs nothing: the quote carries no terms, and nothing is said.
    server.answers.walkUpQuote = { data: { zone: 'KE-NBO', locked: { gross: 300 }, currency: 'KES' } };
    await app.act((a) => a.setAccept({ destPudoDid: 'did:sbg:pudo:third' }));
    expect(app.state.acceptWaiting).toBeNull();
    server.answers.walkUpQuote = { data: { zone: 'KE-NBO', locked: { gross: 300 }, currency: 'KES', waiting } };
    await app.act((a) => a.setAccept({ destPudoDid: OTHER }));
    expect(app.state.acceptWaiting).toEqual(waiting);
    await app.act((a) => a.setAccept({ destPudoDid: '' }));
    expect(app.state.acceptWaiting).toBeNull();
    await app.stop();
  });

  it('keeps the latest answer when an older one comes after it', async () => {
    const first = later();
    const server = standInServer(
      openShop({
        classify: { data: { size: 'S', dedicated: false } },
        walkUpQuote: (...args: unknown[]) => (args[1] === OTHER ? first.promise : { data: { zone: 'KE-NBO', locked: { gross: 300 }, currency: 'KES' } }),
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
    await app.act((a) => a.deriveSize());
    await app.act((a) => a.setAccept({ destPudoDid: OTHER }));
    await app.act((a) => a.setAccept({ destPudoDid: 'did:sbg:pudo:third' }));
    expect(app.state.acceptPrice).toEqual({ gross: 300, currency: 'KES' });
    await act(async () => first.resolve({ data: { zone: 'KE-NBO', locked: { gross: 999 }, currency: 'KES' } }));
    await settle();
    expect(app.state.acceptPrice).toEqual({ gross: 300, currency: 'KES' });
    await app.stop();
  });
});

describe('freight booked at the counter', () => {
  const freight = () => standInServer(openShop({ classify: { data: { size: 'P4', dedicated: true } }, bookFreight: { data: { freightId: 'frt_1', code: 'FRT-1' } } }));

  it('books it from the take-in’s answers as they stand when the button is pressed', async () => {
    const server = freight();
    const app = await runShopApp(server);
    await app.act((a) => a.setDims({ l: '120', w: '100', h: '100', kg: '300' }));
    await app.act((a) => a.deriveSize());
    await app.act((a) => a.setAccept({ destPudoDid: OTHER, budgetCap: '5000', packaging: 'palletised' }));
    await app.act((a) => a.setAccept({ budgetCap: '6500,50', contactName: ' Wanjiru ' }));
    await app.act((a) => a.submitBookFreight());
    expect(server.called('bookFreight')).toHaveLength(1);
    expect(server.called('bookFreight')[0][0]).toMatchObject({ agentDid: SHOP, destPudoDid: OTHER, budgetCap: 6500.5, packaging: 'palletised', contactName: 'Wanjiru', dimensionsCm: { l: 120, w: 100, h: 100 }, weightKg: 300 });
    expect(app.state.bookedFreight).toMatchObject({ code: 'FRT-1' });
    await app.stop();
  });

  it('books nothing for a load that fits the bus, nor while a question is unanswered', async () => {
    const server = freight();
    const app = await runShopApp(server);
    await app.act((a) => a.setDims({ l: '120', w: '100', h: '100', kg: '300' }));
    await app.act((a) => a.deriveSize());
    await app.act((a) => a.setAccept({ destPudoDid: OTHER, budgetCap: '5000' }));
    await app.act((a) => a.submitBookFreight()); // how it is packed: not said
    server.answers.classify = { data: { size: 'S', dedicated: false } };
    await app.act((a) => a.setAccept({ packaging: 'palletised' }));
    await app.act((a) => a.deriveSize());
    await app.act((a) => a.submitBookFreight()); // it fits the bus
    expect(server.called('bookFreight')).toEqual([]);
    await app.stop();
  });
});

describe('a booking made in the Send app, taken in at the counter', () => {
  async function takeIn(kind: 'peer_send' | 'vendor_order', more: Record<string, unknown> = {}, weighed = '', scanned = false) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const server = standInServer(
      openShop({
        intakePreview: { data: { parcelId: 'PUD-AB12CD', kind, cashDue: 300, currency: 'KES', destShopName: 'Mama Shop', ...more } },
        intake: { data: { label: { svg: '<svg>label</svg>' }, trackingKey: 'TK-1' } },
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    if (scanned) await app.act((a) => a.stickerByCamera());
    await wait(350);
    expect(app.state.preMintState).toBe('ready');
    if (weighed) {
      await app.act((a) => a.setIntakeWeighed(weighed));
      await wait(350);
    }
    await app.act((a) => a.setIntakePhoto('photo_1'));
    await app.act((a) => a.submitIntake());
    return { server, app };
  }

  it('paid at the counter: its label, made only now, kept to print', async () => {
    const { server, app } = await takeIn('peer_send');
    expect(server.called('intake')).toHaveLength(1);
    expect(server.called('intake')[0].slice(0, 2)).toEqual(['PUD-AB12CD', 'photo_1']);
    expect(app.state.intakeDone).toMatchObject({ parcelId: 'PUD-AB12CD', kind: 'peer_send', label: { parcelId: 'PUD-AB12CD', svg: '<svg>label</svg>', trackingKey: 'TK-1' } });
    await app.stop();
  });

  it('a store’s order, paid already, came with its label: none is made here; 2026-12-13 — photographed as it is handed in', async () => {
    const { server, app } = await takeIn('vendor_order');
    expect(server.called('intake')[0].slice(0, 2)).toEqual(['PUD-AB12CD', 'photo_1']);
    expect(server.called('intake')[0][4]).toBeUndefined();
    expect(app.state.intakeDone).toMatchObject({ parcelId: 'PUD-AB12CD', kind: 'vendor_order' });
    expect(app.state.intakeDone).not.toHaveProperty('label');
    await app.stop();
  });

  it('2026-12-13: a store’s order weighed on a scale that counts sends its weight with the take-in, and waits on no price', async () => {
    const { server, app } = await takeIn('vendor_order', { weighs: true, weightKg: 2 }, '3,6');
    expect(server.called('intake')).toHaveLength(1);
    expect(server.called('intake')[0][4]).toBe(3.6);
    await app.stop();
  });

  it('2026-12-13: says how the sticker was read, typed into the box or by the camera, for the pilot board', async () => {
    const typed = await takeIn('peer_send');
    expect(typed.server.called('intake')[0][5]).toBe('typed');
    await typed.app.stop();
    const scanned = await takeIn('peer_send', {}, '', true);
    expect(scanned.server.called('intake')[0][5]).toBe('scanned');
    await scanned.app.stop();
  });

  it('2026-12-13: a store’s order with no photo is not taken in', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const server = standInServer(openShop({ intakePreview: { data: { parcelId: 'PUD-AB12CD', kind: 'vendor_order', cashDue: 0, currency: 'KES' } } }));
    const app = await runShopApp(server);
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await wait(350);
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')).toEqual([]);
    await app.stop();
  });

  it('takes in nothing before the booking is read, nor a person’s booking with no photo', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const server = standInServer(openShop({ intakePreview: { data: { parcelId: 'PUD-AB12CD', kind: 'peer_send', cashDue: 300, currency: 'KES' } } }));
    const app = await runShopApp(server);
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await app.act((a) => a.setIntakePhoto('photo_1'));
    await app.act((a) => a.submitIntake()); // still being read
    await wait(350);
    await app.act((a) => a.setIntakePhoto(''));
    await app.act((a) => a.submitIntake()); // no photo
    expect(server.called('intake')).toEqual([]);
    await app.stop();
  });

  it('2026-12-07: weighed on a scale that counts, a price refused at that weight is said under it in the server’s words and nothing is taken in; a weight that prices clears it (the third review of W5)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const REFUSED = 'Parcels to Bulgaria are not sent from Netherlands yet: no route between them is on';
    const server = standInServer(
      openShop({
        intakePreview: (_id: string, kg?: number) =>
          kg === 3
            ? { error: { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: REFUSED, retryable: false } as never }
            : { data: { parcelId: 'PUD-AB12CD', kind: 'peer_send', cashDue: 27.5, currency: 'EUR', weighs: true, ...(kg ? { weighedKg: kg } : {}) } },
        intake: { data: { trackingKey: 'TK-1' } },
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await wait(350);
    expect(app.state.preMintState).toBe('ready');
    await app.act((a) => a.setIntakePhoto('photo_1'));
    await app.act((a) => a.setIntakeWeighed('3'));
    await wait(0);
    expect(app.state.intakeWeighError).toMatchObject({ detail: REFUSED });
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')).toEqual([]);
    // A weight that prices: the refusal goes, and the parcel is taken in at it.
    await app.act((a) => a.setIntakeWeighed('2'));
    await wait(0);
    expect(app.state.intakeWeighError).toBeNull();
    expect(app.state.preMint?.weighedKg).toBe(2);
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')).toHaveLength(1);
    await app.stop();
  });

  it('2026-12-07: the weight typed, and a refusal at it, go with the parcel — the next sticker scanned, or the code cleared, starts with neither (found while fixing the third review of W5)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const REFUSED = 'Parcels to Bulgaria are not sent from Netherlands yet: no route between them is on';
    const server = standInServer(
      openShop({
        intakePreview: (id: string, kg?: number) =>
          kg === 3
            ? { error: { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: REFUSED, retryable: false } as never }
            : { data: { parcelId: id, kind: 'peer_send', cashDue: 27.5, currency: 'EUR', weighs: true, ...(kg ? { weighedKg: kg } : {}) } },
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    await wait(350);
    await app.act((a) => a.setIntakeWeighed('3'));
    await wait(0);
    expect(app.state.intakeWeighError).toMatchObject({ detail: REFUSED });
    // Another sticker: at once, neither the weight nor its refusal — and its price is the booking's, never asked at the old weight.
    await app.act((a) => a.setAccept({ parcelId: 'PUD-XY34ZW' }));
    expect(app.state.intakeWeighed).toBe('');
    expect(app.state.intakeWeighError).toBeNull();
    await wait(350);
    expect(app.state.preMint).toMatchObject({ parcelId: 'PUD-XY34ZW', weighs: true });
    expect(app.state.preMint?.weighedKg).toBeUndefined();
    // The code cleared: the same.
    await app.act((a) => a.setIntakeWeighed('3'));
    await wait(0);
    expect(app.state.intakeWeighError).toMatchObject({ detail: REFUSED });
    await app.act((a) => a.setAccept({ parcelId: '' }));
    expect(app.state.intakeWeighed).toBe('');
    expect(app.state.intakeWeighError).toBeNull();
    await app.stop();
  });
});

/*
 * 2026-12-04 — A BAG RECEIVED ON ITS SEAL, a wrong number at a time (the review of 12-04): the third wrong seal number in a
 * row holds the bag for SeeBuyGet operations. The counter is told how many so far, and at the hold the bag is looked at
 * again — its held note shows, the form goes — and the server's own sentence is the error.
 */
describe('a bag received on its seal, a wrong number at a time', () => {
  const HELD_WORDS = 'Bag BAG-7Q2 is held for SeeBuyGet operations: keep it apart, as it is.';
  const hold = { since: '2026-12-04T08:00:00.000Z', finding: 'seal_not_as_written', stage: 'counter', exceptionId: 'tex_1', where: 'at Kilima Shop' };
  const receipt = { sealNumber: 'KE 1234567', photoRef: 'med_1', asClosed: true };

  it('says how many wrong numbers so far; at the third, the bag looked at again shows it held, with the server’s words', async () => {
    let tries = 0;
    const server = standInServer(
      openShop({
        bag: () => ({ data: { closedWith: 'seal', ...(tries >= 3 ? { held: hold } : {}) } }),
        receiveBag: () => {
          tries += 1;
          return tries < 3
            ? { error: { code: 'SEAL_MISMATCH', status: 409, title: '', detail: 'Not the seal it was closed with', retryable: false, params: { wrong: tries, holdsAt: 3 } } as never }
            : { error: { code: 'UNIT_HELD', status: 409, title: '', detail: HELD_WORDS, retryable: false } as never };
        },
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.setReceiveBag('BAG-7Q2'));
    await app.act((a) => a.setReceiveCheck('ABC234'));
    await app.act((a) => a.lookBag());
    expect(app.state.receivebag.bag).toEqual({ closedWith: 'seal' });

    await app.act((a) => a.submitReceiveBag(receipt));
    expect(app.state.receivebag).toMatchObject({ mismatch: 'KE 1234567', tries: { wrong: 1, holdsAt: 3 } });
    await app.act((a) => a.submitReceiveBag(receipt));
    expect(app.state.receivebag.tries).toEqual({ wrong: 2, holdsAt: 3 });
    expect(app.state.error).toBeNull();

    server.clear();
    await app.act((a) => a.submitReceiveBag(receipt));
    expect(server.called('bag')).toEqual([['BAG-7Q2']]);
    expect(app.state.receivebag.bag).toEqual({ closedWith: 'seal', held: hold });
    expect(app.state.receivebag.mismatch).toBeUndefined();
    expect(app.state.receivebag.tries).toBeUndefined();
    expect(app.state.error).toMatchObject({ code: 'UNIT_HELD', detail: HELD_WORDS });
    await app.stop();
  });

  it('a mismatch the server sent no count with says none', async () => {
    const server = standInServer(
      openShop({
        bag: { data: { closedWith: 'seal' } },
        receiveBag: { error: { code: 'SEAL_MISMATCH', status: 409, title: '', detail: 'Not the seal it was closed with', retryable: false } as never },
      }),
    );
    const app = await runShopApp(server);
    await app.act((a) => a.setReceiveBag('BAG-7Q2'));
    await app.act((a) => a.setReceiveCheck('ABC234'));
    await app.act((a) => a.lookBag());
    await app.act((a) => a.submitReceiveBag(receipt));
    expect(app.state.receivebag.mismatch).toBe('KE 1234567');
    expect(app.state.receivebag.tries).toBeUndefined();
    await app.stop();
  });
});

/*
 * 2026-12-04 — WHO A BADGE IS, at the counter (the owner: "go ahead with your suggestions only"): the screens ask the app
 * with what is in the pass field; the app asks the server with exactly that, and nothing for an empty field.
 */
describe('who a badge is, read at the counter', () => {
  it('asks the server with the pass as it was scanned, and gives back its answer as it came', async () => {
    const who = { badgeId: 'DRV-7CFC59B2', name: 'Amos Kiprotich', plate: 'KMEA 123B' };
    const server = standInServer(openShop({ readBadge: { data: who } }));
    const app = await runShopApp(server);
    server.clear();
    expect(await app.actions.readBadge('DRV-7CFC59B2-482913')).toEqual({ data: who, error: null });
    expect(server.called('readBadge')).toEqual([['DRV-7CFC59B2-482913']]);
    expect(await app.actions.readBadge('')).toBeNull();
    expect(server.called('readBadge')).toHaveLength(1);
    await app.stop();
  });

  // 2026-12-06 — the number on the driver's card, where no badge photo is shown: the pass and the number exactly as given, and
  // the answer "from another country"; nothing asked without a pass or a number.
  it('checks the number on the driver’s card with the pass in the field, and gives back the answer as it came', async () => {
    const server = standInServer(openShop({ checkBadgeId: { data: { matches: true } } }));
    const app = await runShopApp(server);
    server.clear();
    expect(await app.actions.checkBadgeId('DRV-7CFC59B2-482913', 'KE-30001', false)).toEqual({ data: { matches: true }, error: null });
    expect(server.called('checkBadgeId')).toEqual([['DRV-7CFC59B2-482913', 'KE-30001', false]]);
    server.answers.checkBadgeId = { data: { matches: false } };
    expect(await app.actions.checkBadgeId('DRV-7CFC59B2-482913', '123456782', true)).toEqual({ data: { matches: false }, error: null });
    expect(server.called('checkBadgeId')[1]).toEqual(['DRV-7CFC59B2-482913', '123456782', true]);
    expect(await app.actions.checkBadgeId('', 'KE-30001', false)).toBeNull();
    expect(await app.actions.checkBadgeId('DRV-7CFC59B2-482913', '', false)).toBeNull();
    expect(server.called('checkBadgeId')).toHaveLength(2);
    await app.stop();
  });
});
