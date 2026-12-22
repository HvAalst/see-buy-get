// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { takeOfferPin } from '../../shared/account/PasskeyOffer';
import { standInPhone } from '../../shared/hookHarness';
import { t } from '../../shared/i18n';
import { followLink, resetLaunchForTests } from '../../shared/launch';
import { readDid, readPhone } from './api';
import './english';
import { PERSON, SHOP_A, SHOP_B, SHOP_C, later, personView, quoteOf, runSendApp, settle, signedIn, standInDoors, standInServer, wizardDoors, type Answer, type Reply } from './hookHarness';

/*
 * 2026-12-06 — THE SEND APP, RUN (the owner: "build in the order as recommended", the fifth of the five): its own hook runs
 * whole against a stand-in server, as the Driver, Shop, Hub and Fleet apps and the console do. What it asks the server and in
 * what order, what it keeps on the phone, and what an answer that comes too late is allowed to change: run, not read.
 */

const NOTHING = { sent: [], received: [], freights: [] };
/** A session the server ended: told by the mint, as the session's own client tells it. */
const ENDED = { code: 'UNAUTHORIZED', status: 401, title: 'Signed out', detail: 'Your session has ended.', retryable: false, params: { source: 'mint' } };
const NO_SIGNAL = { code: 'NETWORK', status: 0, title: 'No connection', detail: 'Nothing reached the server.', retryable: true };
const DIMS = { l: '30', w: '20', h: '10', kg: '2.5' };
const MEASURED = { l: '30', w: '20', h: '10', kg: '2.5' };
const MINTED = { parcel: { parcelId: 'PUD-77' }, code: { parcelId: 'PUD-77', qrPayload: 'sbg:parcel:PUD-77', svg: '<svg/>' }, price: { routeMode: 'locked' } };

let app: Awaited<ReturnType<typeof runSendApp>> | null = null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLaunchForTests();
  takeOfferPin(); // nothing held over from another test
});
afterEach(async () => {
  await app?.stop();
  app = null;
  localStorage.clear();
  sessionStorage.clear();
});

/** Measured, from shop A to shop B: the step where the price shows. */
async function toQuote(run: NonNullable<typeof app>, to = SHOP_B.did) {
  await run.act((a) => a.setDims(DIMS));
  await run.act((a) => a.submitParcel());
  await run.act((a) => a.pickFrom(SHOP_A.did));
  await run.act((a) => a.pickTo(to));
}

describe('opening the Send app', () => {
  it('nobody signed in: it opens on Send, makes no client and asks the server nothing', async () => {
    const server = standInServer();
    const doors = standInDoors();
    app = await runSendApp(server, doors);
    expect(app.state.screen).toBe('send');
    expect(app.state.identity).toBeNull();
    expect(app.made).toEqual([]);
    expect(server.calls).toEqual([]);
    expect(doors.calls).toEqual([]);
  });

  it('a session on this phone: made for that person, who they are asked, then their parcels; one waiting at a shop read ahead for its code', async () => {
    const received = [
      { parcelId: 'PUD-1', status: 'Ready_For_Pickup' },
      { parcelId: 'PUD-2', status: 'On_Bus' },
      { parcelId: 'PUD-3', status: 'Unclaimed' },
    ];
    const server = standInServer({ me: { data: personView() }, myParcels: { data: { ...NOTHING, received } } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    expect(app.made).toEqual([PERSON.did]);
    const names = server.calls.map((c) => c.name);
    expect(names.indexOf('me')).toBeLessThan(names.indexOf('myParcels'));
    // The collection code travels only with a parcel's own detail: read now, while there is signal, for the counter.
    expect(server.called('parcel')).toEqual([['PUD-1'], ['PUD-3']]);
    expect(app.state.identity?.personId).toBe(PERSON.did);
    expect(app.state.parcelsState).toBe('ready');
    expect(app.state.restoring).toBe(false);
  });

  it('a session the server ended: signed out and said so, the phone forgets who it was, nothing more asked', async () => {
    const server = standInServer({ me: { error: ENDED } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    expect(app.state.identity).toBeNull();
    expect(app.state.authError?.detail).toBe('Your session has ended.');
    expect(readDid()).toBeNull();
    expect(server.called('myParcels')).toEqual([]);
  });

  it('no signal at the start: still theirs on this phone, and asked again when the signal is back', async () => {
    const server = standInServer({ me: { error: NO_SIGNAL }, myParcels: { data: NOTHING } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    expect(app.state.identity).toBeNull();
    expect(app.state.restoring).toBe(false);
    expect(app.state.parcelsError?.code).toBe('NETWORK');
    expect(readDid()).toBe(PERSON.did);
    server.answers.me = { data: personView() };
    await app.act(() => globalThis.dispatchEvent(new Event('online')));
    expect(server.called('me')).toHaveLength(2);
    expect(app.state.identity?.personId).toBe(PERSON.did);
    expect(server.called('myParcels')).toHaveLength(1);
  });
});

describe('signing in', () => {
  it('with the number and the PIN: the session made for them with its token, kept on the phone, then their parcels; no fingerprint offered', async () => {
    const server = standInServer({ me: { data: personView() }, myParcels: { data: NOTHING } });
    const doors = standInDoors({ 'POST /v1/sbg/identity/login': { data: signedIn() } });
    app = await runSendApp(server, doors);
    await app.act((a) => a.setAuthPhone('+254 712 345 678'));
    await app.act((a) => a.setAuthPin('13570'));
    await app.act((a) => a.submitLogin());
    expect(doors.called('POST /v1/sbg/identity/login').map((c) => c.body)).toEqual([expect.objectContaining({ phone: PERSON.phone, pin: '13570' })]);
    expect(new Set(app.made)).toEqual(new Set([PERSON.did]));
    expect(app.seeded).toEqual([{ access_token: 'tok-wanjiru', expires_in: 3600 }]);
    expect(readDid()).toBe(PERSON.did);
    expect(readPhone()).toBe(PERSON.phone);
    expect(app.state.identity?.personId).toBe(PERSON.did);
    expect(app.state.screen).toBe('parcels');
    expect(server.called('myParcels')).toHaveLength(1);
    // The fingerprint is offered only right after a code: a PIN alone proves nothing new about this phone.
    expect(takeOfferPin()).toBeNull();
  });

  it('a PIN the server refuses: said, nobody signed in, no session made', async () => {
    const doors = standInDoors({ 'POST /v1/sbg/identity/login': { error: { code: 'PIN_WRONG', status: 401, title: 'Wrong PIN', detail: 'That PIN is not right.', retryable: false } } });
    app = await runSendApp(standInServer(), doors);
    await app.act((a) => a.setAuthPhone(PERSON.phone));
    await app.act((a) => a.setAuthPin('13570'));
    await app.act((a) => a.submitLogin());
    expect(app.state.authError?.detail).toBe('That PIN is not right.');
    expect(app.state.identity).toBeNull();
    expect(app.made).toEqual([]);
    expect(readDid()).toBeNull();
  });

  it('signing up: a code sent and typed, a PIN chosen; a first PIN asks for a recovery email as the next step, not an error; then signed in, and the fingerprint offered once', async () => {
    const server = standInServer({ me: { data: personView() }, myParcels: { data: NOTHING } });
    const emailFirst = { code: 'FIELD_REQUIRED', status: 400, title: 'Recovery email needed', detail: 'A first PIN needs a recovery email.', retryable: false, params: { field: 'email' } };
    const doors = standInDoors({
      'POST /v1/sbg/auth/phone/request': { data: { sent: true } },
      'POST /v1/sbg/auth/phone/verify': { data: { verified: true } },
      // As the server does: no recovery email, no first PIN.
      'POST /v1/sbg/identity/enroll': (call) => ((call.body as { email?: string }).email ? { data: signedIn({ isNew: true }) } : { error: emailFirst }),
    });
    app = await runSendApp(server, doors);
    await app.act((a) => a.setAuthMode('enroll'));
    await app.act((a) => a.setAuthPhone(PERSON.phone));
    await app.act((a) => a.requestCode());
    expect(doors.called('POST /v1/sbg/auth/phone/request').map((c) => c.body)).toEqual([{ phone: PERSON.phone }]);
    expect(app.state.authStep).toBe('code');
    await app.act((a) => a.setAuthCode('123456'));
    await app.act((a) => a.submitCode());
    expect(doors.called('POST /v1/sbg/auth/phone/verify').map((c) => c.body)).toEqual([{ phone: PERSON.phone, code: '123456' }]);
    expect(app.state.authStep).toBe('pin');
    expect(app.state.authCode).toBe('');
    await app.act((a) => a.setAuthPin('13570'));
    await app.act((a) => a.submitEnroll());
    expect(app.state.authStep).toBe('email');
    expect(app.state.authError).toBeNull();
    expect(app.state.authPin).toBe('13570');
    expect(app.made).toEqual([]);
    await app.act((a) => a.setAuthEmail(' wanjiru@example.com '));
    await app.act((a) => a.setAuthEmailCode('654321'));
    await app.act((a) => a.submitEnroll());
    const sent = doors.called('POST /v1/sbg/identity/enroll').map((c) => c.body as Record<string, unknown>);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ phone: PERSON.phone, pin: '13570', email: 'wanjiru@example.com', emailCode: '654321' });
    expect(app.state.identity?.personId).toBe(PERSON.did);
    expect(app.seeded).toEqual([{ access_token: 'tok-wanjiru', expires_in: 3600 }]);
    expect(takeOfferPin()).toBe('13570');
    expect(takeOfferPin()).toBeNull();
  });

  it('a parcel a tapped notice opened before signing in waits, and opens once they are signed in', async () => {
    const server = standInServer({ me: { data: personView() }, myParcels: { data: NOTHING }, parcel: { data: { parcelId: 'PUD-9', status: 'Ready_For_Pickup' } } });
    const doors = standInDoors({ 'POST /v1/sbg/identity/login': { data: signedIn() } });
    app = await runSendApp(server, doors);
    await app.act(() => followLink('/send/?parcel=PUD-9'));
    expect(server.calls).toEqual([]);
    expect(app.state.openParcelId).toBeNull();
    await app.act((a) => a.setAuthPhone(PERSON.phone));
    await app.act((a) => a.setAuthPin('13570'));
    await app.act((a) => a.submitLogin());
    expect(server.called('parcel')).toContainEqual(['PUD-9']);
    expect(app.state.screen).toBe('parcels');
    expect(app.state.openParcelId).toBe('PUD-9');
    expect(app.state.openParcelState).toBe('ready');
  });
});

describe('measuring and pricing a parcel', () => {
  it('the measurements classified, the shops read, and the price asked with the same measurements; “near me” prices from the shop it starts at, never the phone', async () => {
    const phone = standInPhone();
    const doors = standInDoors(wizardDoors());
    app = await runSendApp(standInServer(), doors);
    await app.act((a) => a.setDims(DIMS));
    await app.act((a) => a.submitParcel());
    expect(doors.called('POST /v1/sbg/size/classify').map((c) => c.body)).toEqual([{ l: 30, w: 20, h: 10, kg: 2.5 }]);
    expect(app.state.derived?.size).toBe('M');
    expect(app.state.step).toBe('from');
    expect(doors.called('GET /v1/sbg/network/points')).toHaveLength(1);
    expect(app.state.points.map((p) => p.did)).toEqual([SHOP_A.did, SHOP_B.did, SHOP_C.did]);
    await app.act((a) => a.pickFrom(SHOP_A.did));
    await app.act((a) => a.pickTo(SHOP_B.did));
    expect(doors.called('GET /v1/sbg/quote').map((c) => c.query)).toEqual([{ origin: SHOP_A.did, dest: SHOP_B.did, size: 'M', ...MEASURED }]);
    expect(app.state.step).toBe('quote');
    expect(app.state.quote?.locked.gross).toBe(450);
    await app.act((a) => a.setFragile(true));
    await app.act((a) => a.setNearMe(true));
    expect(doors.called('GET /v1/sbg/quote')[1].query).toEqual({ origin: SHOP_A.did, dest: SHOP_B.did, size: 'M', ...MEASURED, fragile: 'true', near: `${SHOP_A.location.lat},${SHOP_A.location.lng}` });
    expect(phone.waiting).toBe(0);
  });

  it('a price that arrives after another shop was chosen is dropped', async () => {
    const held = later<Reply>();
    let asked = 0;
    const doors = standInDoors(wizardDoors({ 'GET /v1/sbg/quote': () => (++asked === 1 ? held.promise : { data: quoteOf(990) }) }));
    app = await runSendApp(standInServer(), doors);
    await toQuote(app, SHOP_B.did);
    expect(app.state.quoteState).toBe('loading');
    await app.act((a) => a.pickTo(SHOP_C.did));
    expect(app.state.quote?.locked.gross).toBe(990);
    held.resolve({ data: quoteOf(450) });
    await settle();
    expect(app.state.quote?.locked.gross).toBe(990);
    expect(app.state.toDid).toBe(SHOP_C.did);
  });

  it('signed in, the shops come from the account’s own view (a tester sees a country being tested), not the open list', async () => {
    const server = standInServer({ me: { data: personView() }, myParcels: { data: NOTHING }, networkPointsMine: { data: [SHOP_A, SHOP_B] } });
    const doors = standInDoors(wizardDoors());
    app = await runSendApp(server, doors, { signedIn: true });
    await app.act((a) => a.setDims(DIMS));
    await app.act((a) => a.submitParcel());
    expect(server.called('networkPointsMine')).toHaveLength(1);
    expect(doors.called('GET /v1/sbg/network/points')).toEqual([]);
    expect(app.state.points.map((p) => p.did)).toEqual([SHOP_A.did, SHOP_B.did]);
  });
});

describe('booking it', () => {
  const bookingServer = (over: Record<string, Answer> = {}) =>
    standInServer({ me: { data: personView() }, myParcels: { data: NOTHING }, networkPointsMine: { data: [SHOP_A, SHOP_B, SHOP_C] }, createParcel: { data: MINTED }, ...over });

  it('sent as it was priced: the gross shown, the measurements, “near me”; done names the shop it was booked at, and the list is read again', async () => {
    const server = bookingServer();
    app = await runSendApp(server, standInDoors(wizardDoors()), { signedIn: true });
    await toQuote(app);
    await app.act((a) => a.setNearMe(true));
    await app.act((a) => a.setReceiver('+254 700 000 001'));
    await app.act((a) => a.toBook());
    server.clear();
    // 2026-12-13 — not booked until the sender says nothing in it is on the list of goods we never carry.
    await app.act((a) => a.submitMint());
    expect(server.called('createParcel')).toEqual([]);
    await app.act((a) => a.setNothingForbidden(true));
    await app.act((a) => a.submitMint());
    expect(server.called('createParcel')).toEqual([
      [{ receiverMobile: '+254700000001', originPudoDid: SHOP_A.did, destPudoDid: SHOP_B.did, dimensionsCm: { l: 30, w: 20, h: 10 }, weightKg: 2.5, near: SHOP_A.location, expectedTotal: 450, nothingForbidden: true }],
    ]);
    expect(app.state.step).toBe('done');
    expect(app.state.minted?.parcel.parcelId).toBe('PUD-77');
    expect(app.state.mintedFromName).toBe(SHOP_A.shopName);
    expect(server.called('myParcels')).toHaveLength(1);
  });

  it('the price moved since it was shown: said, nothing booked, and the new price asked for the sender to agree to', async () => {
    const server = bookingServer({ createParcel: { error: { code: 'PRICE_CHANGED', status: 409, title: 'The price changed', detail: 'It is now KES 480.', retryable: false } } });
    const doors = standInDoors(wizardDoors());
    app = await runSendApp(server, doors, { signedIn: true });
    await toQuote(app);
    await app.act((a) => a.setReceiver('+254700000001'));
    await app.act((a) => a.toBook());
    await app.act((a) => a.setNothingForbidden(true));
    doors.answers['GET /v1/sbg/quote'] = { data: quoteOf(480) };
    doors.clear();
    await app.act((a) => a.submitMint());
    expect(app.state.mintError?.code).toBe('PRICE_CHANGED');
    expect(app.state.minted).toBeNull();
    expect(doors.called('GET /v1/sbg/quote')).toHaveLength(1);
    expect(app.state.step).toBe('quote');
    expect(app.state.quote?.locked.gross).toBe(480);
  });

  it('a booking left while it is being sent does not jump to done when the answer comes', async () => {
    const held = later<Reply>();
    const server = bookingServer({ createParcel: () => held.promise });
    app = await runSendApp(server, standInDoors(wizardDoors()), { signedIn: true });
    await toQuote(app);
    await app.act((a) => a.setReceiver('+254700000001'));
    await app.act((a) => a.toBook());
    await app.act((a) => a.setNothingForbidden(true));
    await app.act((a) => void a.submitMint());
    expect(app.state.mintBusy).toBe(true);
    await app.act((a) => a.backTo('quote'));
    held.resolve({ data: MINTED });
    await settle();
    expect(app.state.step).toBe('quote');
    expect(app.state.minted).toBeNull();
  });

  it('signing out after booking: the receiver’s number and the code do not stay for the next person on the phone', async () => {
    const server = bookingServer();
    app = await runSendApp(server, standInDoors(wizardDoors()), { signedIn: true });
    await toQuote(app);
    await app.act((a) => a.setReceiver('+254700000001'));
    await app.act((a) => a.toBook());
    await app.act((a) => a.setNothingForbidden(true));
    await app.act((a) => a.submitMint());
    expect(app.state.minted).not.toBeNull();
    await app.act((a) => a.signOut());
    expect(app.state.identity).toBeNull();
    expect(app.state.minted).toBeNull();
    expect(app.state.receiverMobile).toBe('');
    expect(app.state.step).toBe('parcel');
    expect(app.state.screen).toBe('send');
    expect(readDid()).toBeNull();
  });
});

describe('tracking', () => {
  it('the code asked as typed, in capitals; an answer to an older code is dropped, and only the code answered is remembered', async () => {
    const held = later<Reply>();
    const doors = standInDoors({
      'GET /v1/sbg/track/T-1': () => held.promise,
      'GET /v1/sbg/track/T-2': { data: { parcelId: 'T-2', status: 'On_Bus' } },
    });
    app = await runSendApp(standInServer(), doors);
    await app.act((a) => void a.runTrack(' t-1 '));
    expect(app.state.screen).toBe('track');
    expect(app.state.key).toBe('T-1');
    expect(app.state.trackState).toBe('loading');
    await app.act((a) => a.runTrack('t-2'));
    expect(app.state.result).toEqual({ parcelId: 'T-2', status: 'On_Bus' });
    held.resolve({ data: { parcelId: 'T-1', status: 'Delivered' } });
    await settle();
    expect(app.state.result).toEqual({ parcelId: 'T-2', status: 'On_Bus' });
    expect(app.state.key).toBe('T-2');
    expect(app.state.recent).toEqual(['T-2']);
  });
});

/*
 * 2026-12-06 — THE MONEY A SENDER MOVES (the owner: "fixthe recommended weaknesses", the fourth of the five): whether a booking
 * can be paid online and where to go to pay, calling a booking off before it is handed in, and moving a parcel dropped off at
 * another shop at the price the sender was shown. What is sent, what comes back to the screen, what is read again, and a
 * session the server ended signing the person out: run, not read.
 */
describe('paying, calling off and moving a booking', () => {
  const PAY = { offered: true, amount: 12.5, currency: 'EUR', status: 'open', checkoutUrl: 'https://pay.example/checkout/tr_1' };
  const PARCEL = { parcelId: 'PUD-77', status: 'Booked' };
  const MOVE = { parcelId: 'PUD-77', from: { did: SHOP_A.did, shopName: SHOP_A.shopName }, to: { did: SHOP_C.did, shopName: SHOP_C.shopName }, was: 450, now: 480, difference: 30, currency: 'KES', pays: 'counter', canMove: true };
  const refusedWith = (detail: string, title = 'Not now') => ({ code: 'INVALID_STATE', status: 400, title, detail, retryable: false });
  const signedInServer = (over: Record<string, Answer> = {}) => standInServer({ me: { data: personView() }, myParcels: { data: NOTHING }, parcel: { data: PARCEL }, ...over });
  const names = (server: ReturnType<typeof standInServer>) => server.calls.map((c) => c.name);
  /** Do something as the person does, and keep what it answered: the screen acts on that answer. */
  async function answered<T>(run: NonNullable<typeof app>, fn: (a: NonNullable<typeof app>['actions']) => Promise<T>): Promise<T> {
    let got: T | undefined;
    await run.act(async (a) => {
      got = await fn(a);
    });
    return got as T;
  }
  /** Signed out by a session the server ended: nobody on the phone, and who it was forgotten. */
  const signedOut = (run: NonNullable<typeof app>) => {
    expect(run.state.identity).toBeNull();
    expect(readDid()).toBeNull();
  };

  it('whether a booking can be paid online: asked for that booking and handed back as the server said; a refusal is no answer; an ended session signs out', async () => {
    const server = signedInServer({ bookingPay: { data: PAY } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    server.clear();
    expect(await answered(app, (a) => a.bookingPay('PUD-77'))).toEqual(PAY);
    // A look: that booking asked, nothing else, nothing read again.
    expect(server.called('bookingPay')).toEqual([['PUD-77']]);
    expect(names(server)).toEqual(['bookingPay']);
    server.answers.bookingPay = { error: refusedWith('This parcel is no longer a booking.') };
    expect(await answered(app, (a) => a.bookingPay('PUD-77'))).toBeNull();
    expect(app.state.identity).not.toBeNull();
    server.answers.bookingPay = { error: ENDED };
    expect(await answered(app, (a) => a.bookingPay('PUD-77'))).toBeNull();
    signedOut(app);
  });

  it('2026-12-22 — what the person paid: the list as the server said it, nothing else asked; unreadable is null, never an empty list; an ended session signs out', async () => {
    const ROW = { parcelId: 'PUD-77', amount: 7.95, currency: 'EUR', way: 'counter', at: '2026-12-22T10:00:00Z', status: 'On_Bus' };
    const server = signedInServer({ myPayments: { data: { items: [ROW] } } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    server.clear();
    expect(await answered(app, (a) => a.myPayments())).toEqual([ROW]);
    expect(names(server)).toEqual(['myPayments']);
    server.answers.myPayments = { data: { items: [] } };
    expect(await answered(app, (a) => a.myPayments())).toEqual([]);
    server.answers.myPayments = { error: refusedWith('Not now.') };
    expect(await answered(app, (a) => a.myPayments())).toBeNull();
    expect(app.state.identity).not.toBeNull();
    server.answers.myPayments = { error: ENDED };
    expect(await answered(app, (a) => a.myPayments())).toBeNull();
    signedOut(app);
  });

  it('paying it now: where to go to pay; the server’s words when it will not; no place to pay said as a failure, never as done; an ended session signs out', async () => {
    const server = signedInServer({ payBooking: { data: PAY } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    server.clear();
    expect(await answered(app, (a) => a.payBooking('PUD-77'))).toEqual({ checkoutUrl: 'https://pay.example/checkout/tr_1' });
    expect(server.called('payBooking')).toEqual([['PUD-77']]);
    expect(names(server)).toEqual(['payBooking']);
    server.answers.payBooking = { error: refusedWith('Paying online is not offered here.') };
    expect(await answered(app, (a) => a.payBooking('PUD-77'))).toEqual({ error: 'Paying online is not offered here.' });
    // Refused with a title alone: the title is the server's English label for that kind of refusal, never said (2026-12-08) —
    // the app's own line for its code is, in the reader's language.
    server.answers.payBooking = { error: { code: 'INVALID_STATE', status: 400, title: 'Already paid', detail: '', retryable: false } };
    expect(await answered(app, (a) => a.payBooking('PUD-77'))).toEqual({ error: t('error.not_now') });
    // An answer with nowhere to go to pay: said as a failure in the app's own words.
    server.answers.payBooking = { data: { offered: true, status: 'failed' } };
    expect(await answered(app, (a) => a.payBooking('PUD-77'))).toEqual({ error: t('send.pay.failed') });
    server.answers.payBooking = { error: ENDED };
    expect(await answered(app, (a) => a.payBooking('PUD-77'))).toEqual({});
    signedOut(app);
  });

  it('calling a booking off: done is no words, then the parcel and the list read again; refused, the server’s words and nothing read again', async () => {
    const server = signedInServer({ cancelBooking: { data: { parcelId: 'PUD-77', status: 'Cancelled' } } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    server.clear();
    expect(await answered(app, (a) => a.cancelBooking('PUD-77'))).toBeNull();
    expect(server.called('cancelBooking')).toEqual([['PUD-77']]);
    // What the sender sees is read again from the server: the parcel itself, and their list.
    expect(server.called('parcel')).toEqual([['PUD-77']]);
    expect(server.called('myParcels')).toHaveLength(1);
    expect(app.state.openParcelId).toBe('PUD-77');
    expect(app.state.openParcelDetail).toEqual(PARCEL);
    server.clear();
    server.answers.cancelBooking = { error: refusedWith('It is handed in already: the shop has it.') };
    expect(await answered(app, (a) => a.cancelBooking('PUD-77'))).toBe('It is handed in already: the shop has it.');
    expect(names(server)).toEqual(['cancelBooking']);
    server.answers.cancelBooking = { error: ENDED };
    expect(await answered(app, (a) => a.cancelBooking('PUD-77'))).toBeNull();
    signedOut(app);
  });

  it('what moving it would cost: asked for that parcel and that shop, nothing done; a refusal is no answer; an ended session signs out', async () => {
    const server = signedInServer({ movePreview: { data: MOVE } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    server.clear();
    expect(await answered(app, (a) => a.movePreview('PUD-77', SHOP_C.did))).toEqual(MOVE);
    expect(server.called('movePreview')).toEqual([['PUD-77', SHOP_C.did]]);
    expect(names(server)).toEqual(['movePreview']);
    server.answers.movePreview = { error: refusedWith('That shop is closed.') };
    expect(await answered(app, (a) => a.movePreview('PUD-77', SHOP_C.did))).toBeNull();
    expect(app.state.identity).not.toBeNull();
    server.answers.movePreview = { error: ENDED };
    expect(await answered(app, (a) => a.movePreview('PUD-77', SHOP_C.did))).toBeNull();
    signedOut(app);
  });

  it('moving it at the price shown: that price sent as shown; done, the parcel and the list read again; refused, the server’s words or the app’s own', async () => {
    const server = signedInServer({ moveParcel: { data: { parcelId: 'PUD-77' } } });
    app = await runSendApp(server, standInDoors(), { signedIn: true });
    server.clear();
    expect(await answered(app, (a) => a.moveParcel('PUD-77', SHOP_C.did, 480))).toBeNull();
    // The price the sender agreed to goes with it: the server refuses a move whose price has changed since.
    expect(server.called('moveParcel')).toEqual([['PUD-77', SHOP_C.did, 480]]);
    expect(server.called('parcel')).toEqual([['PUD-77']]);
    expect(server.called('myParcels')).toHaveLength(1);
    expect(app.state.openParcelDetail).toEqual(PARCEL);
    server.clear();
    server.answers.moveParcel = { error: { code: 'PRICE_CHANGED', status: 409, title: 'The price changed', detail: 'It is now KES 500.', retryable: false } };
    expect(await answered(app, (a) => a.moveParcel('PUD-77', SHOP_C.did, 480))).toBe('It is now KES 500.');
    expect(names(server)).toEqual(['moveParcel']);
    // Refused with no words at all: the app's own line for its code (2026-12-08; before, one line for every refusal).
    server.answers.moveParcel = { error: { code: 'INVALID_STATE', status: 400, title: '', detail: '', retryable: false } };
    expect(await answered(app, (a) => a.moveParcel('PUD-77', SHOP_C.did, 480))).toBe(t('error.not_now'));
    server.answers.moveParcel = { error: ENDED };
    expect(await answered(app, (a) => a.moveParcel('PUD-77', SHOP_C.did, 480))).toBeNull();
    signedOut(app);
  });
});
