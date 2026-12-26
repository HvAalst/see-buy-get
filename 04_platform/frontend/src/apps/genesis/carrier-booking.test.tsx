// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { settle } from '../../shared/hookHarness';
import { t } from '../../shared/i18n';
import { resetLaunchForTests } from '../../shared/launch';
import { tap } from '../../shared/taps';
import './english';
import { SHOP_A, SHOP_B, SHOP_C, personView, quoteOf, runSendApp, standInDoors, standInServer, wizardDoors, type Answer, type DoorAnswer } from './hookHarness';
import { carrierChosen, mintChecklist, money, toPay } from './logic';
import { CarrierOffers, CarrierStopped, howPaid, offersAloud } from './screens/CarrierOffers';
import { MoveDropOff } from './screens/MoveDropOff';
import { SendScreen } from './screens/SendScreen';
import type { CarrierOffer, CarrierQuoteView, ConsumerParcelView, QuoteView } from './types';
import type { SendActions } from './useSendApp';

/*
 * 2026-12-26 — A CARRIER'S TRIP BOOKED IN THE SEND APP (the owner: "The weaknesses should be fixed" — "a sender cannot book such a trip in
 * the Send app, only at a shop"). Where we only match, our own price is refused and the carriers that take this parcel are asked for.
 * Held to here: one carrier is the one, and of several none is chosen for the sender; nothing is booked before one is; the booking names
 * it at the price shown; a price that moved, or a carrier that stopped, brings the sender back to who sells now; and one that stopped
 * after the booking is said where the parcel is, before anybody walks to the shop.
 */
const nile: CarrierOffer = { entityId: 'nile', name: 'Nile Couriers', price: 5000, currency: 'UGX', straight: false };
const lake: CarrierOffer = { entityId: 'lake', name: 'Lake Runners', price: 4500, currency: 'UGX', straight: true };
const offers = (...carriers: CarrierOffer[]): CarrierQuoteView => ({ country: 'UG', size: 'M', near: true, carriers });
const REFUSED = { error: { code: 'FORBIDDEN', status: 403, title: 'Not sold here', detail: 'No SeeBuyGet company sells here.', retryable: false } };
const matched = (q: DoorAnswer, over: Record<string, DoorAnswer> = {}) => standInDoors(wizardDoors({ 'GET /v1/sbg/quote': REFUSED, 'GET /v1/sbg/quote/carriers': q, ...over }));
const booking = (over: Record<string, Answer> = {}) =>
  standInServer({ me: { data: personView() }, myParcels: { data: { sent: [], received: [], freights: [] } }, networkPointsMine: { data: [SHOP_A, SHOP_B, SHOP_C] }, createParcel: { data: { parcel: { parcelId: 'PUD-77', dropOff: { did: SHOP_A.did, shopName: SHOP_A.shopName, price: 5000, currency: 'UGX', carrier: { name: 'Nile Couriers', sells: true, straight: false } } }, code: { parcelId: 'PUD-77', qrPayload: 'x', svg: '<svg/>' }, price: { total: 5000, currency: 'UGX', routeMode: 'locked' } } }, ...over });

let app: Awaited<ReturnType<typeof runSendApp>> | null = null;
let host: HTMLElement | null = null;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLaunchForTests();
});
afterEach(async () => {
  await app?.stop();
  app = null;
  if (host) await act(async () => render(null, host!));
  host = null;
  document.body.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
});

async function toQuote(run: NonNullable<typeof app>) {
  await run.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2.5' }));
  await run.act((a) => a.submitParcel());
  await run.act((a) => a.pickFrom(SHOP_A.did));
  await run.act((a) => a.pickTo(SHOP_B.did));
}
/** From the price to the booking, as a sender goes. */
async function book(run: NonNullable<typeof app>) {
  await run.act((a) => a.setReceiver('+256700000001'));
  await run.act((a) => a.toBook());
  await run.act((a) => a.setNothingForbidden(true));
  await run.act((a) => a.submitMint());
}
const screen = () => renderToString(<SendScreen state={app!.state} actions={app!.actions} />);

describe('who carries it', () => {
  it('the only one is the one; of several, the one chosen, and none by itself; what is paid follows from it', () => {
    expect(carrierChosen(offers(nile), null)?.entityId).toBe('nile');
    expect(carrierChosen(offers(nile, lake), null)).toBeNull();
    expect(carrierChosen(offers(nile, lake), 'lake')?.entityId).toBe('lake');
    // One chosen before that sells no more is nobody: the sender chooses again.
    expect(carrierChosen(offers(nile, lake), 'gone')).toBeNull();
    expect(toPay({ quote: null, carrierQuote: offers(nile, lake), carrierId: null })).toBeNull();
    expect(toPay({ quote: null, carrierQuote: offers(nile, lake), carrierId: 'lake' })).toEqual({ total: 4500, currency: 'UGX' });
    // Our own price, where we sell, is what is paid whatever was chosen before.
    expect(toPay({ quote: quoteOf(450) as unknown as QuoteView, carrierQuote: offers(nile), carrierId: 'nile' })).toEqual({ total: 450, currency: 'KES' });
  });

  it('our own price refused: the carriers are asked for with the same parcel, and shown; nothing else is asked where we sell', async () => {
    const doors = matched({ data: offers(nile) });
    app = await runSendApp(booking(), doors, { signedIn: true });
    await toQuote(app);
    expect(doors.called('GET /v1/sbg/quote/carriers').map((c) => c.query)).toEqual([{ origin: SHOP_A.did, dest: SHOP_B.did, size: 'M', l: '30', w: '20', h: '10', kg: '2.5' }]);
    expect(app.state).toMatchObject({ quoteState: 'ready', quote: null });
    const html = screen();
    for (const said of [t('send.carried.title', { carrier: 'Nile Couriers' }), money(5000, 'UGX'), howPaid(nile, t), t('send.carrier.answersTitle', { carrier: 'Nile Couriers' })]) expect(html).toContain(said);
    await app.stop();
    const ours = standInDoors(wizardDoors());
    app = await runSendApp(booking(), ours, { signedIn: true });
    await toQuote(app);
    expect(ours.called('GET /v1/sbg/quote/carriers')).toEqual([]);
  });

  it('no carrier sells there: that is said, in the server’s words, and nothing can be booked', async () => {
    app = await runSendApp(booking(), matched({ error: { ...REFUSED.error, detail: 'No carrier sells trips here now.' } }), { signedIn: true });
    await toQuote(app);
    expect(app.state.quoteState).toBe('error');
    expect(screen()).toContain('No carrier sells trips here now.');
    expect(screen()).not.toContain(t('send.quote.book'));
  });

  it('any other failure of our own price stays that: carriers are not asked for', async () => {
    const doors = standInDoors(wizardDoors({ 'GET /v1/sbg/quote': { error: { code: 'NETWORK', status: 503, title: 'x', detail: 'x', retryable: true } }, 'GET /v1/sbg/quote/carriers': { data: offers(nile) } }));
    app = await runSendApp(booking(), doors, { signedIn: true });
    await toQuote(app);
    expect(app.state.quoteState).toBe('error');
    expect(doors.called('GET /v1/sbg/quote/carriers')).toEqual([]);
  });
});

describe('booked with it', () => {
  it('names the carrier at the price shown; done says whose money it is', async () => {
    const server = booking();
    app = await runSendApp(server, matched({ data: offers(nile) }), { signedIn: true });
    await toQuote(app);
    await book(app);
    expect(server.called('createParcel')[0][0]).toMatchObject({ carrierEntityId: 'nile', expectedTotal: 5000, originPudoDid: SHOP_A.did, destPudoDid: SHOP_B.did });
    expect(app.state.step).toBe('done');
    expect(screen()).toContain(t('send.carrier.payCash', { price: money(5000, 'UGX'), carrier: 'Nile Couriers' }));
  });

  it('of several nothing is booked until one is chosen, and the button says so; then the one chosen, at its price', async () => {
    const server = booking();
    app = await runSendApp(server, matched({ data: offers(lake, nile) }), { signedIn: true });
    await toQuote(app);
    expect(screen()).toContain(t('send.carrier.titleMany'));
    expect(screen()).toContain(t('send.carrier.chooseFirst'));
    await book(app);
    expect(server.called('createParcel')).toEqual([]);
    await app.act((a) => a.backTo('quote'));
    await app.act((a) => a.pickCarrier('lake'));
    expect(screen()).not.toContain(t('send.carrier.chooseFirst'));
    await book(app);
    expect(server.called('createParcel')[0][0]).toMatchObject({ carrierEntityId: 'lake', expectedTotal: 4500 });
  });

  it('its price moved, or it sells no more: said, nothing booked, and back to who sells now', async () => {
    const moved = { code: 'PRICE_CHANGED', status: 409, title: 'x', detail: 'x', retryable: false };
    const stopped = { code: 'FIELD_REQUIRED', status: 400, title: 'x', detail: 'Choose another carrier.', retryable: false, params: { field: 'carrierEntityId' } };
    for (const [error, left, chosen] of [
      [moved, offers({ ...lake, price: 4800 }, nile), 'lake'],
      [stopped, offers(nile), null],
    ] as const) {
      const doors = matched({ data: offers(lake, nile) });
      app = await runSendApp(booking({ createParcel: { error } }), doors, { signedIn: true });
      await toQuote(app);
      await app.act((a) => a.pickCarrier('lake'));
      doors.answers['GET /v1/sbg/quote/carriers'] = { data: left };
      await book(app);
      await settle();
      expect(app.state).toMatchObject({ step: 'quote', minted: null, carrierId: chosen });
      expect(app.state.mintError?.code).toBe(error.code);
      expect(app.state.carrierQuote?.carriers).toEqual(left.carriers);
      if (error === moved) expect(screen()).toContain(t('send.carrier.changed'));
      await app.stop();
      app = null;
    }
  });

  it('another parcel starts with nobody chosen: a carrier never carries over to the next one', async () => {
    app = await runSendApp(booking(), matched({ data: offers(lake, nile) }), { signedIn: true });
    await toQuote(app);
    await app.act((a) => a.pickCarrier('lake'));
    await book(app);
    expect(app.state.step).toBe('done');
    await app.act((a) => a.startAgain());
    expect(app.state).toMatchObject({ step: 'parcel', carrierQuote: null, carrierId: null });
  });
});

describe('said in words', () => {
  it('each carrier with its price and how it is paid, one tap to choose, the one chosen marked by more than its look', async () => {
    const onPick = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<CarrierOffers q={offers(lake, nile)} chosen="nile" onPick={onPick} />, host!));
    const rows = [...host.querySelectorAll('button.row')];
    expect(rows.map((r) => [r.querySelector('.row__end')!.textContent, r.getAttribute('aria-pressed')])).toEqual([
      [money(4500, 'UGX'), 'false'],
      [money(5000, 'UGX'), 'true'],
    ]);
    expect(rows[0].textContent).toContain(t('send.carrier.either', { carrier: 'Lake Runners' }));
    await tap(rows[0]);
    expect(onPick).toHaveBeenCalledWith('lake');
    expect(offersAloud(offers(lake, nile), t)).toContain(`${t('send.carried.title', { carrier: 'Lake Runners' })}: ${money(4500, 'UGX')}.`);
  });

  it('what to do at the shop names whose money it is, and whether it may be paid straight; our own parcel reads as before', () => {
    expect(mintChecklist('Mama', 4500, 'UGX', t, { name: 'Lake Runners', straight: true })[1]).toBe(t('send.carrier.payEither', { price: money(4500, 'UGX'), carrier: 'Lake Runners' }));
    expect(mintChecklist('Mama', 450, 'KES', t)[1]).toBe(t('send.logic.mintPay', { price: money(450, 'KES') }));
  });

  it('a carrier that stopped after the booking is said on the parcel; one that sells, and a parcel handed in, say nothing', () => {
    const parcel = (sells: boolean | null) => ({ parcelId: 'P', relation: 'sent', ...(sells === null ? {} : { dropOff: { did: 'd', shopName: 's', price: 5000, currency: 'UGX', carrier: { name: 'Nile Couriers', sells, straight: false } } }) }) as unknown as ConsumerParcelView;
    const html = (p: ConsumerParcelView) => renderToString(<CarrierStopped parcel={p} />);
    expect(html(parcel(false))).toContain(t('send.carrier.stoppedTitle', { carrier: 'Nile Couriers' }));
    expect(html(parcel(false))).toContain(t('send.carrier.stopped'));
    expect([html(parcel(true)), html(parcel(null))]).toEqual(['', '']);
    // Nor is another shop offered for it: no shop takes it in for that carrier.
    const move = (p: ConsumerParcelView) => renderToString(<MoveDropOff parcel={p} points={[]} preview={() => Promise.resolve(null)} move={() => Promise.resolve(null)} />);
    expect(move(parcel(false))).toBe('');
    expect(move(parcel(true))).toContain(t('send.move.open', { shop: 's' }));
  });
});

/** The screen takes the app's own actions: named here so a renamed one is a type error, not a silent pass. */
export type Uses = Pick<SendActions, 'pickCarrier' | 'startAgain'>;
