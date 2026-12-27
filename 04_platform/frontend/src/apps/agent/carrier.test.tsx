// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { bookedBlock, bookedExtras, carrierBlock, carrierExtras, carrierOf, carriersHere, cashStopSaid, isNear, paidHow, priceOf, sizeHere, soldSaid } from './carrier';
import './english';
import { openShop, runShopApp, SHOP, standInServer } from './hookHarness';
import { EMPTY_ACCEPT, money, takeInTermsNotice, type AcceptForm } from './logic';
import { AcceptScreen } from './screens/AcceptScreen';
import { BookedCarrierCard, CarrierCard } from './screens/CarrierCard';
import type { AgentActions, AgentState } from './useAgentApp';
import type { BookedCarrier, CarrierChoice, IntakePreview, TakeInTerms } from './types';

/*
 * 2026-12-26 — A PARCEL TAKEN IN FOR A CARRIER (the owner: "the partner app should handle this while the permission runs via staff
 * console"). Where we only match, a carrier with our permission sells the trip. Held to here: its name and its price for this very
 * parcel are said before it is taken in, worked out on this phone; cash is the carrier's and is said as that; paid straight, the
 * payment's reference goes with it; past the most it may hold, no more cash; and where no carrier may sell, that is said first and
 * nothing is taken in.
 */
const nile = (over: Partial<CarrierChoice> = {}): CarrierChoice => ({
  entityId: 'nile',
  name: 'Nile Couriers',
  currency: 'UGX',
  near: { S: 5000, M: 8000, L: 12000, HEAVY: 20000 },
  far: { S: 9000, M: 13000, L: 18000, HEAVY: 30000 },
  nearKm: 25,
  youEarn: 500,
  youHold: 0,
  ...over,
});
const lake = nile({ entityId: 'lake', name: 'Lake Runners', near: { S: 4500, M: 7000, L: 11000, HEAVY: 19000 } });
const terms = (carriers: CarrierChoice[] | undefined): TakeInTerms => ({ promise: 'theirs', jurisdiction: 'UG', level: 'matched', coverLimit: 0, coverBasis: 'none', currency: 'UGX', cashAccepted: false, paidOut: false, carrierPays: true, ...(carriers ? { carriers } : {}) });
const form = (over: Partial<AcceptForm> = {}): AcceptForm => ({ ...EMPTY_ACCEPT, ...over });
/** Two shops in Kampala, 5 km apart, and one in Jinja, 75 km away. */
const KAMPALA = { lat: 0.3136, lng: 32.5811 };
const NTINDA = { lat: 0.3536, lng: 32.6121 };
const JINJA = { lat: 0.4244, lng: 33.2042 };

describe('who carries it', () => {
  it('only where the promise is a carrier’s, and as the server said it: some, none, or not that kind of country', () => {
    expect(carriersHere(null)).toBeUndefined();
    expect(carriersHere({ ...terms([nile()]), promise: 'ours' })).toBeUndefined();
    expect(carriersHere(terms(undefined))).toBeUndefined();
    expect(carriersHere(terms([]))).toEqual([]);
  });

  it('the only one is the one; of several, the one chosen, and none by itself', () => {
    expect(carrierOf([nile()], '')?.entityId).toBe('nile');
    expect(carrierOf([nile(), lake], '')).toBeNull();
    expect(carrierOf([nile(), lake], 'lake')?.entityId).toBe('lake');
    expect(carrierOf([], 'nile')).toBeNull();
  });
});

describe('its price', () => {
  it('near only where both shops are known and that close together; else its farther price', () => {
    expect([isNear(KAMPALA, NTINDA, 25), isNear(KAMPALA, JINJA, 25), isNear(KAMPALA, undefined, 25), isNear(undefined, NTINDA, 25)]).toEqual([true, false, false, false]);
    expect([priceOf(nile(), 'M', true), priceOf(nile(), 'M', false)]).toEqual([8000, 13000]);
  });

  it('for the size the server worked out; none while nothing is measured', () => {
    expect(sizeHere({ size: 'L' }, null, { l: '', w: '', h: '', kg: '' })).toBe('L');
    expect(sizeHere(null, null, { l: '30', w: '20', h: '10', kg: '2' })).toBeNull();
  });
});

describe('what the take-in still needs', () => {
  const f = form();
  it('none here, none chosen, no price yet, no signal, no reference: each in words; then nothing', () => {
    expect(carrierBlock(undefined, f, null, true, t)).toBeNull();
    expect(carrierBlock([], f, null, true, t)).toBe(t('agent.carrier.noneTitle'));
    expect(carrierBlock([nile(), lake], f, 5000, true, t)).toBe(t('agent.carrier.pickFirst'));
    expect(carrierBlock([nile()], f, null, true, t)).toBe(t('agent.carrier.priceComing'));
    expect(carrierBlock([nile()], f, null, false, t)).toBe(t('agent.carrier.priceNeedsSignal'));
    expect(carrierBlock([nile()], f, 5000, true, t)).toBeNull();
    const direct = form({ carrierPaid: 'direct' });
    const till = [nile({ payTo: 'Till 4455' })];
    expect(carrierBlock(till, direct, 5000, true, t)).toBe(t('agent.carrier.referenceFirst', { carrier: 'Nile Couriers' }));
    expect(carrierBlock(till, form({ carrierPaid: 'direct', carrierReference: 'MM-1' }), 5000, true, t)).toBeNull();
  });

  it('past the most of its cash this shop may hold: straight to the carrier, or handed over first', () => {
    const stopped = nile({ cashStop: 'limit', youHold: 200000 });
    expect(cashStopSaid(stopped, t)).toBe(t('agent.carrier.stopLimit', { carrier: 'Nile Couriers', amount: money(200000, 'UGX') }));
    expect(cashStopSaid(nile({ cashStop: 'overdue', youHold: 900 }), t)).toBe(t('agent.carrier.stopOverdue', { carrier: 'Nile Couriers', amount: money(900, 'UGX') }));
    expect(cashStopSaid(nile(), t)).toBeNull();
    expect(carrierBlock([stopped], f, 5000, true, t)).toBe(t('agent.carrier.handOverFirst', { carrier: 'Nile Couriers' }));
    const till = { ...stopped, payTo: 'Till 4455' };
    expect(paidHow(till, f)).toBe('direct');
    expect(carrierBlock([till], f, 5000, true, t)).toBe(t('agent.carrier.referenceFirst', { carrier: 'Nile Couriers' }));
  });

  it('straight to a carrier that takes no such payment is cash all the same', () => {
    expect(paidHow(nile(), form({ carrierPaid: 'direct' }))).toBe('cash');
    expect(carrierExtras([nile()], form({ carrierPaid: 'direct', carrierReference: 'left over' }))).toEqual({ carrierEntityId: 'nile', carrierPaid: 'cash' });
    expect(carrierExtras([nile({ payTo: 'Till' })], form({ carrierPaid: 'direct', carrierReference: ' MM-1 ' }))).toEqual({ carrierEntityId: 'nile', carrierPaid: 'direct', carrierReference: 'MM-1' });
    expect(carrierExtras(undefined, f)).toEqual({});
  });

  it('the label sheet says whose cash it is, or that none is taken; the terms name who answers', () => {
    expect(soldSaid({ name: 'Nile Couriers', price: 5000, currency: 'UGX', paid: 'cash' }, t)).toBe(t('agent.carrier.soldCash', { carrier: 'Nile Couriers', amount: money(5000, 'UGX') }));
    expect(soldSaid({ name: 'Nile Couriers', price: 5000, currency: 'UGX', paid: 'direct' }, t)).toBe(t('agent.carrier.soldDirect', { carrier: 'Nile Couriers', amount: money(5000, 'UGX') }));
    expect(takeInTermsNotice(terms([nile()]), t, 'Nile Couriers').title).toBe(t('agent.carrier.answers', { carrier: 'Nile Couriers' }));
  });
});

let host: HTMLElement | null = null;
afterEach(() => {
  if (host) render(null, host);
  host = null;
  document.body.innerHTML = '';
});
const draw = async (node: Parameters<typeof render>[0]) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host!));
  return host;
};

describe('the card at the counter', () => {
  const card = (carriers: CarrierChoice[], f: AcceptForm, price: number | null, onEarnings?: () => void) =>
    renderToString(<CarrierCard carriers={carriers} form={f} size="S" from={KAMPALA} to={NTINDA} price={price} onForm={() => undefined} onEarnings={onEarnings} />);
  const chosen = form({ destPudoDid: 'did:other' });

  it('one carrier: its name, what this shop earns, its price and whose cash it is — nothing to choose', () => {
    const html = card([nile()], chosen, 5000);
    for (const said of ['Nile Couriers', t('agent.carrier.youEarn', { amount: money(500, 'UGX') }), money(5000, 'UGX'), t('agent.carrier.cashNote', { carrier: 'Nile Couriers' })]) expect(html).toContain(said);
    expect(html).not.toContain('aria-pressed');
    expect(html).not.toContain(t('agent.carrier.how'));
  });

  it('nothing measured, or no shop chosen: that is said, and no price', () => {
    const html = card([nile()], form(), null);
    expect(html).toContain(t('agent.carrier.priceAfter'));
    expect(html).not.toContain(money(5000, 'UGX'));
  });

  it('several: each with its price for this parcel, chosen with one tap', async () => {
    const onForm = vi.fn();
    const el = await draw(<CarrierCard carriers={[nile(), lake]} form={chosen} size="S" from={KAMPALA} to={NTINDA} price={null} onForm={onForm} />);
    const rows = [...el.querySelectorAll('button.row')];
    expect(rows.map((r) => r.querySelector('.row__end')?.textContent)).toEqual([money(5000, 'UGX'), money(4500, 'UGX')]);
    await tap(rows[1]);
    expect(onForm).toHaveBeenCalledWith({ carrierEntityId: 'lake' });
  });

  it('stopped: why, and the way to hand the cash over — for whoever may see the earnings', () => {
    const stopped = nile({ cashStop: 'overdue', youHold: 900 });
    expect(card([stopped], chosen, 5000, () => undefined)).toContain(t('agent.carrier.toEarnings'));
    const staff = card([stopped], chosen, 5000);
    expect(staff).toContain(t('agent.carrier.stopOverdue', { carrier: 'Nile Couriers', amount: money(900, 'UGX') }));
    expect(staff).not.toContain(t('agent.carrier.toEarnings'));
    expect(staff).not.toContain(t('agent.carrier.cashNote', { carrier: 'Nile Couriers' }));
  });
});

describe('the take-in screen', () => {
  const screen = async (carriers: CarrierChoice[]) => {
    const state = { ...(await base()), takeInTerms: terms(carriers), takeInTermsState: 'ready' } as AgentState;
    const actions = new Proxy({}, { get: () => () => undefined }) as unknown as AgentActions;
    return renderToString(<AcceptScreen state={state} actions={actions} />);
  };
  const base = async (): Promise<AgentState> => {
    const app = await runShopApp(standInServer(openShop()));
    const state = app.state;
    await app.stop();
    return state;
  };

  it('no carrier may sell here: said first, before anything is filled in, and as the reason on the button', async () => {
    const html = await screen([]);
    const said = t('agent.carrier.noneTitle');
    expect(html.indexOf(said)).toBeGreaterThan(-1);
    expect(html.indexOf(said)).toBeLessThan(html.indexOf('id="sticker"'));
    expect(html.split(said).length - 1).toBeGreaterThan(1);
    // The country by its name, never its code.
    expect(html).toContain('In Uganda a local carrier sells the trips');
  });

  it('a carrier may: who carries it is asked on the way', async () => {
    const html = await screen([nile()]);
    expect(html).toContain('Nile Couriers');
    expect(html).not.toContain(t('agent.carrier.noneTitle'));
  });
});

/* --------------------------------------------------------------- the app's own hook, run -- */

const OTHER = 'did:sbg:pudo:mama';
const ug = (carriers: CarrierChoice[], over: Parameters<typeof openShop>[0] = {}) =>
  openShop({
    me: { data: { did: SHOP, displayName: 'Kampala Duka', status: 'active', country: 'UG', zone: 'UG-KLA', location: KAMPALA } },
    networkPoints: { data: [{ did: OTHER, shopName: 'Ntinda', zone: 'UG-KLA', country: 'UG', openState: 'open', pricePerParcel: 0, location: NTINDA }] },
    takeInTerms: { data: terms(carriers) },
    classify: { data: { size: 'S', dedicated: false } },
    intakePreview: { error: { code: 'NOT_FOUND', status: 404, title: 'Not found', retryable: false } as never },
    ...over,
  });
async function filled(server: ReturnType<typeof standInServer>) {
  const app = await runShopApp(server);
  await app.act((a) => a.go('accept'));
  await app.act((a) => a.setDims({ l: '30', w: '20', h: '10', kg: '2' }));
  await app.act((a) => a.deriveSize());
  await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD', destPudoDid: OTHER, nothingForbidden: true }));
  await app.act((a) => a.setTermsTold(true));
  return app;
}

describe('taken in for it', () => {
  it('at the carrier’s own price, worked out here and never asked of our price card; the sale is on the label sheet', async () => {
    const server = standInServer(ug([nile()], { accept: { data: { parcelId: 'PUD-AB12CD', shipmentCost: 5000, currency: 'UGX', carrier: { name: 'Nile Couriers', price: 5000, currency: 'UGX', paid: 'cash' } } } }));
    const app = await filled(server);
    expect(app.state.acceptPrice).toEqual({ gross: 5000, currency: 'UGX' });
    expect(server.called('walkUpQuote')).toEqual([]);
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')[0][0]).toMatchObject({ carrierEntityId: 'nile', carrierPaid: 'cash', expectedTotal: 5000 });
    expect(app.state.acceptedLabel?.sold).toMatchObject({ name: 'Nile Couriers', paid: 'cash' });
    // Its cash is said once, as the carrier's: never a second time as our own.
    expect(app.state.acceptedLabel?.cash).toBeUndefined();
    await app.stop();
  });

  it('nothing is sent while no carrier is chosen, the reference is missing, or none may sell', async () => {
    for (const [carriers, more] of [
      [[nile(), lake], {}],
      [[nile({ payTo: 'Till 4455' })], { carrierPaid: 'direct' as const }],
      [[], {}],
    ] as const) {
      const server = standInServer(ug([...carriers]));
      const app = await filled(server);
      await app.act((a) => a.setAccept(more));
      await app.act((a) => a.submitAccept());
      expect(server.called('accept'), `${carriers.length} carriers`).toEqual([]);
      await app.stop();
    }
  });

  it('of several, the one chosen, at its price; paid straight, with the payment’s reference', async () => {
    const server = standInServer(ug([nile(), { ...lake, payTo: 'Till 9' }], { accept: { data: { parcelId: 'PUD-AB12CD' } } }));
    const app = await filled(server);
    await app.act((a) => a.setAccept({ carrierEntityId: 'lake', carrierPaid: 'direct', carrierReference: 'MM-12' }));
    expect(app.state.acceptPrice).toEqual({ gross: 4500, currency: 'UGX' });
    await app.act((a) => a.submitAccept());
    expect(server.called('accept')[0][0]).toMatchObject({ carrierEntityId: 'lake', carrierPaid: 'direct', carrierReference: 'MM-12', expectedTotal: 4500 });
    await app.stop();
  });
});

/*
 * 2026-12-26 — THE SENDER CHOSE THE CARRIER IN THE SEND APP (the owner: "The weaknesses should be fixed"): the counter takes the price that
 * was booked, in cash for the carrier or straight to it with the reference; a carrier that stopped since takes nothing in, and nobody
 * pays; and a country put on hold says so, before anything is measured.
 */
const booked = (over: Partial<BookedCarrier> = {}): BookedCarrier => ({ entityId: 'nile', name: 'Nile Couriers', currency: 'UGX', price: 5000, sells: true, youEarn: 500, youHold: 0, ...over });
const theirs = (carrier: BookedCarrier, over: Partial<IntakePreview> = {}) => ({ parcelId: 'PUD-AB12CD', kind: 'peer_send', status: 'Created', intakeReady: true, size: 'S', weightKg: 1, fragile: false, destZone: 'Z', cashDue: carrier.price, currency: 'UGX', weighs: false, carrier, ...over }) as unknown as IntakePreview;

describe('booked with a carrier in the Send app', () => {
  it('what it still needs: the reference where it was paid straight, the cash handed over first, and nothing at all from one that stopped', () => {
    const f = form();
    expect(bookedBlock(undefined, f, t)).toBeNull();
    expect(bookedBlock(booked(), f, t)).toBeNull();
    expect(bookedBlock(booked({ payTo: 'Till 4455' }), form({ carrierPaid: 'direct' }), t)).toBe(t('agent.carrier.referenceFirst', { carrier: 'Nile Couriers' }));
    expect(bookedBlock(booked({ cashStop: 'limit', youHold: 9 }), f, t)).toBe(t('agent.carrier.handOverFirst', { carrier: 'Nile Couriers' }));
    expect(bookedBlock(booked({ sells: false }), f, t)).toBe(t('agent.carrier.stoppedTitle', { carrier: 'Nile Couriers' }));
    expect(bookedExtras(undefined, f)).toEqual({});
    expect(bookedExtras(booked(), form({ carrierReference: 'left over' }))).toEqual({ carrierPaid: 'cash' });
    expect(bookedExtras(booked({ payTo: 'Till' }), form({ carrierPaid: 'direct', carrierReference: ' MM-7 ' }))).toEqual({ carrierPaid: 'direct', carrierReference: 'MM-7' });
  });

  it('the card: its price as booked, what the shop earns, whose cash it is — or, stopped, only what the sender does instead', () => {
    const card = (c: BookedCarrier) => renderToString(<BookedCarrierCard c={c} sub="as booked" form={form()} onForm={() => undefined} />);
    for (const said of ['Nile Couriers', money(5000, 'UGX'), 'as booked', t('agent.carrier.youEarn', { amount: money(500, 'UGX') }), t('agent.carrier.cashNote', { carrier: 'Nile Couriers' })]) expect(card(booked())).toContain(said);
    const stopped = card(booked({ sells: false }));
    expect(stopped).toContain(t('agent.carrier.stopped'));
    expect(stopped).not.toContain(money(5000, 'UGX'));
  });

  const looked = async (preview: IntakePreview, over: Parameters<typeof openShop>[0] = {}) => {
    const server = standInServer(ug([nile()], { intakePreview: { data: preview }, intake: { data: { parcelId: 'PUD-AB12CD' } }, ...over }));
    const app = await runShopApp(server);
    await app.act((a) => a.go('accept'));
    await app.act((a) => a.setAccept({ parcelId: 'PUD-AB12CD' }));
    // Looked up once the number has stood for a moment.
    await act(async () => void (await new Promise((done) => setTimeout(done, 400))));
    expect(app.state.preMintState).toBe('ready');
    await app.act((a) => a.setIntakePhoto('photo_1'));
    return { app, server };
  };
  const drawn = (state: AgentState) => renderToString(<AcceptScreen state={state} actions={new Proxy({}, { get: () => () => undefined }) as unknown as AgentActions} />);
  /** Whether the button that takes it in can be tapped, read off the screen as drawn. */
  const canTakeIn = (html: string, words: string) => {
    const button = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].find((m) => m[2].includes(words));
    expect(button, words).toBeTruthy();
    return !/\sdisabled\b/.test((button as RegExpMatchArray)[1]);
  };

  it('taken in for cash: how it was paid goes with it, and what is said after names whose cash it is', async () => {
    const { app, server } = await looked(theirs(booked()));
    expect(drawn(app.state)).toContain(t('agent.carrier.priceBooked', { carrier: 'Nile Couriers' }));
    expect(canTakeIn(drawn(app.state), t('agent.accept.collectAndTakeIn', { amount: money(5000, 'UGX') }))).toBe(true);
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')[0][6]).toEqual({ carrierPaid: 'cash' });
    expect(app.state.intakeDone?.sold).toMatchObject({ name: 'Nile Couriers', price: 5000, paid: 'cash' });
    await app.stop();
  });

  it('paid straight: not before the reference is there, then with it; the button asks for no cash', async () => {
    const { app, server } = await looked(theirs(booked({ payTo: 'Till 4455' })));
    await app.act((a) => a.setAccept({ carrierPaid: 'direct' }));
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')).toEqual([]);
    expect(drawn(app.state)).not.toContain(t('agent.accept.collectAndTakeIn', { amount: money(5000, 'UGX') }));
    await app.act((a) => a.setAccept({ carrierReference: 'MM-7' }));
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')[0][6]).toEqual({ carrierPaid: 'direct', carrierReference: 'MM-7' });
    await app.stop();
  });

  it('a carrier that stopped since: nothing is taken in, no cash is asked for, no photo, and why is read', async () => {
    const { app, server } = await looked(theirs(booked({ sells: false })));
    await app.act((a) => a.submitIntake());
    expect(server.called('intake')).toEqual([]);
    const html = drawn(app.state);
    expect(html).toContain(t('agent.carrier.stoppedTitle', { carrier: 'Nile Couriers' }));
    expect(html).toContain(t('agent.carrier.stopped'));
    expect(html).not.toContain(t('agent.accept.collectAndTakeIn', { amount: money(5000, 'UGX') }));
    // And the button says so too: it cannot be tapped, rather than tapped for nothing.
    expect(canTakeIn(html, t('agent.accept.takeIn'))).toBe(false);
    // Nor is a photo of it asked for: it is not taken in.
    await app.act((a) => a.setIntakePhoto(''));
    expect(drawn(app.state)).not.toContain(t('agent.accept.photoFirst'));
    await app.stop();
  });

  it('on hold: said as that, with what goes on — and no asking for a country that is open already', () => {
    const said = takeInTermsNotice({ ...terms([]), promise: 'none', onHold: true } as TakeInTerms, t);
    expect(said.title).toBe(t('agent.accept.holdTitle'));
    expect(said.detail).toBe(t('agent.accept.holdDetail', { country: 'Uganda' }));
  });
});

describe('choosing how it is paid', () => {
  it('2026-12-27 — straight to it first where it takes that, its number said with it; cash is the second choice', async () => {
    const onForm = vi.fn();
    const node = (f: AcceptForm) => <CarrierCard carriers={[nile({ payTo: 'Till 4455' })]} form={f} size="S" from={KAMPALA} to={NTINDA} price={5000} onForm={onForm} />;
    const el = await draw(node(form({ destPudoDid: OTHER })));
    expect(el.textContent).toContain('Till 4455');
    expect(el.querySelector('#carrier-ref')).not.toBeNull();
    // The way without cash stands first.
    expect(el.textContent!.indexOf(t('agent.carrier.direct', { carrier: 'Nile Couriers' }))).toBeLessThan(el.textContent!.indexOf(t('agent.carrier.cash')));
    const cash = withText(el, 'button, label', t('agent.carrier.cash'));
    await tap(cash?.querySelector('input') ?? cash);
    expect(onForm).toHaveBeenCalledWith({ carrierPaid: 'cash' });
    await act(async () => render(node(form({ destPudoDid: OTHER, carrierPaid: 'cash' })), el));
    expect(el.textContent).not.toContain('Till 4455');
    expect(el.querySelector('#carrier-ref')).toBeNull();
    expect(el.textContent).toContain(t('agent.carrier.cashNote', { carrier: 'Nile Couriers' }));
  });

  it('2026-12-27 — nothing chosen: straight to it where it can be paid so, cash where it cannot; no cash in its country, and that is said', () => {
    expect([paidHow(nile({ payTo: 'Till' }), form()), paidHow(nile({ payCode: 'W' }), form()), paidHow(nile(), form())]).toEqual(['direct', 'direct', 'cash']);
    const none = nile({ payTo: 'Till 4455', payCode: 'WALLET', payee: 'NILE COURIERS LTD', cashStop: 'country' });
    expect(paidHow(none, form({ carrierPaid: 'cash' }))).toBe('direct');
    expect(cashStopSaid(none, t)).toBe(t('agent.carrier.stopCountry', { carrier: 'Nile Couriers' }));
    const html = renderToString(<CarrierCard carriers={[none]} form={form({ destPudoDid: OTHER })} size="S" from={KAMPALA} to={NTINDA} price={5000} onForm={() => undefined} onEarnings={() => undefined} />);
    expect(html).toContain(t('agent.carrier.stopCountry', { carrier: 'Nile Couriers' }));
    // No choice, nothing to hand over first, and no word of taking cash where the name does not match.
    for (const not of [t('agent.carrier.how'), t('agent.carrier.toEarnings'), t('agent.carrier.payeeCheck', { name: 'NILE COURIERS LTD' }), t('agent.carrier.stopDirect', { carrier: 'Nile Couriers' })]) expect(html).not.toContain(not);
    expect(html).toContain(t('agent.carrier.payeeCheckOnly', { name: 'NILE COURIERS LTD' }));
    expect(renderToString(<CarrierCard carriers={[{ ...none, payee: undefined }]} form={form({ destPudoDid: OTHER })} size="S" from={KAMPALA} to={NTINDA} price={5000} onForm={() => undefined} />)).toContain(t('agent.carrier.payeeAskOnly', { carrier: 'Nile Couriers' }));
  });

  it('2026-12-26 — its own payment code: drawn for the sender to scan, with the amount to type and the name their phone must show', () => {
    const CODE = 'WALLET:NILE:0772000111';
    const html = (over: Partial<CarrierChoice>, f: Partial<AcceptForm> = { carrierPaid: 'direct' }) =>
      renderToString(<CarrierCard carriers={[nile(over)]} form={form({ destPudoDid: OTHER, ...f })} size="S" from={KAMPALA} to={NTINDA} price={5000} onForm={() => undefined} />);
    expect(paidHow(nile({ payCode: CODE }), form({ carrierPaid: 'direct' }))).toBe('direct');
    const shown = html({ payCode: CODE, payee: 'NILE COURIERS LTD' });
    expect(shown).toContain('class="paycode"');
    expect(shown).toContain(t('agent.carrier.payCodeLabel', { carrier: 'Nile Couriers' }));
    expect(shown).toContain(t('agent.carrier.scanToPay', { amount: money(5000, 'UGX') }));
    expect(shown).toContain(t('agent.carrier.payeeCheck', { name: 'NILE COURIERS LTD' }));
    expect(shown).toContain('id="carrier-ref"');
    // No name in the code: the sender's phone is asked for it, and it must be the carrier's. Nothing to type beside it is said either.
    const nameless = html({ payCode: CODE });
    expect(nameless).toContain(t('agent.carrier.payeeAsk', { carrier: 'Nile Couriers' }));
    expect(nameless).not.toContain(t('agent.carrier.orPayTo'));
    expect(html({ payCode: CODE, payTo: 'Till 4455' })).toContain(t('agent.carrier.orPayTo'));
    // Paid in cash, no code is shown.
    expect(html({ payCode: CODE }, { carrierPaid: 'cash' })).not.toContain('class="paycode"');
  });

  it('2026-12-26 — where it is paid was changed since yesterday: cash only, and why; over its cash too, it is handed over first', () => {
    const paused = nile({ payPausedUntil: '2099-01-01T10:00:00Z' });
    const html = renderToString(<CarrierCard carriers={[paused]} form={form({ destPudoDid: OTHER, carrierPaid: 'direct' })} size="S" from={KAMPALA} to={NTINDA} price={5000} onForm={() => undefined} />);
    expect(html).toContain('Nile Couriers changed where it is paid');
    expect(html).toContain(t('agent.carrier.cashNote', { carrier: 'Nile Couriers' }));
    expect(html).not.toContain(t('agent.carrier.how'));
    expect(carrierExtras([paused], form({ carrierPaid: 'direct', carrierReference: 'MM-1' }))).toEqual({ carrierEntityId: 'nile', carrierPaid: 'cash' });
    expect(carrierBlock([nile({ payPausedUntil: '2099-01-01T10:00:00Z', cashStop: 'limit', youHold: 900 })], form(), 5000, true, t)).toBe(t('agent.carrier.handOverFirst', { carrier: 'Nile Couriers' }));
  });
});
