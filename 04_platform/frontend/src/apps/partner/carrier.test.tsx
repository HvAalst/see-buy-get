// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { dayShort } from '../../shared/carrierPay';
import { t } from '../../shared/i18n';
import { cash } from '../../shared/money';
import { tap, withText } from '../../shared/taps';
import { deadlines, figure, isCarrier, leaves, missingOf, payNumber, payRows, payWayChange, payWayForm, priceForm, pricesReady, sectionShown, sectionsOf, type CarrierPayWay, type CarrierAccounts, type CarrierFee, type CarrierPermit, type CarrierPrices, type HandAccount, type PriceForm } from './carrier';
import { CarrierHomeBody, PermitPanel } from './screens/CarrierHome';
import { FeeBody } from './screens/FeePanel';
import { PayBody, PayScreen } from './screens/PayScreen';
import { PayWayBody, PayWayPanel, type PayWayActs } from './screens/PayWay';
import { PricesBody } from './screens/PricesScreen';

/*
 * 2026-12-26 — A CARRIER'S OWN OFFICE (the owner: "the partner app should handle this while the permission runs via staff console").
 * Held to here: the company asks for the permission after saying what it takes on; what it sets itself is a button and what our staff
 * put on its record is said as that; its prices are its own and can never lie under what its own shops earn; who to pay, on which
 * number, by when, and the payment it says it made — one by one or all with one reference, never past a refusal; and a partner that
 * stands in for us keeps the office it had.
 */
const tt = t as never;
const permit = (over: Partial<CarrierPermit> = {}): CarrierPermit => ({ entityId: 'nile', name: 'Nile Couriers', country: 'UG', state: 'none', sells: false, pauses: [], possible: true, missing: [], ...over });
const sum = (over: Partial<HandAccount['due']> = {}) => ({ amount: 0, steps: 0, earned: 0, cash: 0, ...over });
const hand = (over: Partial<HandAccount> = {}): HandAccount => ({ carrierEntityId: 'nile', carrierName: 'Nile Couriers', payeeId: 'did:driver', payeeKind: 'driver', name: 'Okello', currency: 'UGX', due: sum({ amount: 600, earned: 600, steps: 2, firstDay: '2026-12-14', lastDay: '2026-12-18' }), running: sum(), payBy: '2026-12-26', stopsOn: '2027-01-03', payOn: '+256700000001', overdue: false, ...over });
const accounts = (over: Partial<CarrierAccounts> = {}): CarrierAccounts => ({ currency: 'UGX', payDays: 7, toPay: 600, toPayHands: 1, cashOut: 0, overdue: 0, overdueHands: 0, hands: [hand()], history: [], ...over });
const money = (n: number) => cash(n, 'UGX');

describe('which office this is', () => {
  it('a carrier’s where it may ask, or has or had the permission; a partner that stands in for us keeps its own', () => {
    expect([isCarrier(null), isCarrier(permit()), isCarrier(permit({ possible: false })), isCarrier(permit({ possible: false, state: 'ended' }))]).toEqual([false, true, false, true]);
    expect(sectionsOf(true)).toEqual(['home', 'pay', 'prices', 'money']);
    expect(sectionsOf(false)).toEqual(['home', 'hands', 'money']);
    // A link from a notice to a section this office has not opens Home, never an empty page.
    expect([sectionShown('pay', true), sectionShown('pay', false), sectionShown('hands', true)]).toEqual(['pay', 'home', 'home']);
  });

  it('the app draws each section of it, and until the first read offers none', () => {
    const app = readFileSync(join('src', 'apps/partner/app.tsx'), 'utf8');
    for (const part of ["section === 'pay' ?", "section === 'prices' ?", '<PayScreen', '<PricesScreen', '<CarrierHome', 'const order = known ? sectionsOf(carrier, bank, mail) : [];']) expect(app).toContain(part);
  });
});

describe('the permission', () => {
  const item = (key: string, label = 'x', vars?: Record<string, unknown>) => ({ key, met: false, label, ...(vars ? { vars } : {}) });

  it('what is missing: its prices are its own to set, its record goes to our office, its own yes and its people are not said', () => {
    const m = missingOf(permit({ missing: [item('legal_name'), item('registered_address'), item('doc:tax_registration_certificate'), item('licence:TL-9'), item('carrier_prices'), item('carrier_agreed'), item('carrier_people'), item('country:permit', 'Transport licence', { name: 'Courier licence' })] as never }));
    expect(m.prices).toBe(true);
    expect(m.forStaff).toEqual([{ key: 'partner.sell.missing.record' }, { key: 'partner.sell.missing.docTax' }, { key: 'partner.sell.missing.licence', vars: { number: 'TL-9' } }, { key: 'partner.sell.missing.other', vars: { name: 'Courier licence' } }]);
  });

  it('a rule of the country our own staff still set is said as theirs, never asked of the company as a paper', () => {
    const p = permit({ state: 'asked', askedAt: '2026-12-20T08:00:00Z', agreedAt: '2026-12-20T08:00:00Z', missing: [item('checklist:unclaimed', 'The rule for goods nobody collects', { country: 'UG' })] as never });
    expect(missingOf(p)).toEqual({ prices: false, forStaff: [], country: true });
    const html = renderToString(<PermitPanel p={p} payDays={7} busy={false} error={null} onAsk={() => undefined} onGo={() => undefined} t={tt} />);
    expect(html).toContain(t('partner.sell.missing.country', { country: 'Uganda' }));
    expect(html).not.toContain('The rule for goods nobody collects');
    expect(html).not.toContain(t('partner.sell.missing.send'));
  });

  it('given, paused, asked and taken back each say what follows', () => {
    const html = (p: CarrierPermit) => renderToString(<PermitPanel p={p} payDays={7} busy={false} error={null} onAsk={() => undefined} onGo={() => undefined} t={tt} />);
    const given = html(permit({ state: 'given', sells: true, agreedAt: '2026-12-20T08:00:00Z', terms: { feePct: 8, arrivals: true } as never }));
    expect(given).toContain(t('partner.sell.state.sells'));
    expect(given).toContain(t('partner.sell.feeIs', { pct: 8 }));
    expect(given).not.toContain(t('partner.sell.takes.ask'));
    const paused = html(permit({ state: 'given', sells: false, pauses: ['unpaid'], agreedAt: '2026-12-20T08:00:00Z' }));
    expect(paused).toContain(t('partner.sell.why.unpaid'));
    expect(paused).toContain(t('partner.sell.goesOn'));
    expect(paused).toContain(t('partner.sell.openPay'));
    expect(html(permit({ state: 'asked', askedAt: '2026-12-22T08:00:00Z', agreedAt: '2026-12-22T08:00:00Z' }))).toContain(t('partner.sell.state.asked'));
    const ended = html(permit({ state: 'ended', endedReason: 'Its policy was withdrawn' }));
    expect(ended).toContain('Its policy was withdrawn');
    // Taken back: it may ask again, having said once more what it takes on.
    expect(ended).toContain(t('partner.sell.takes.ask'));
  });
});

describe('its prices', () => {
  const prices: CarrierPrices = { payWay: {}, currency: 'UGX', nearKm: 25, pays: { takeIn: 40, handover: 40, shelving: 20, release: 40, bagLoad: 25 }, paysSet: false };
  const filled: PriceForm = {
    near: { S: '5000', M: '8 000', L: '12000', HEAVY: '20000' },
    far: { S: '9000', M: '13000', L: '18000', HEAVY: '30000' },
    pays: { takeIn: '500', handover: '500', shelving: '250', release: '500', bagLoad: '300' },
    cashLimit: '200000',
  };

  it('a list never set starts empty, never at another country’s figures; one that was, as it is', () => {
    expect(priceForm(prices)).toMatchObject({ near: { S: '', HEAVY: '' }, pays: { takeIn: '', bagLoad: '' }, cashLimit: '' });
    expect(priceForm({ ...prices, paysSet: true, near: { S: 1, M: 2, L: 3, HEAVY: 4 } })).toMatchObject({ near: { S: '1', HEAVY: '4' }, pays: { takeIn: '40' } });
  });

  it('a figure is read with a comma or a space, and never guessed from anything else', () => {
    expect([figure('8 000'), figure('12,50'), figure(''), figure('abc'), figure('-5'), figure('1.2.3')]).toEqual([8000, 12.5, null, null, null, null]);
  });

  it('every size near and farther, every step, a limit above zero — and never a price under what its own shops earn', () => {
    expect(leaves(filled)).toEqual({ least: 5000, shops: 1750, left: 3250 });
    expect(pricesReady(filled)).toEqual({
      body: {
        near: { S: 5000, M: 8000, L: 12000, HEAVY: 20000 },
        far: { S: 9000, M: 13000, L: 18000, HEAVY: 30000 },
        pays: { takeIn: 500, handover: 500, shelving: 250, release: 500, bagLoad: 300 },
        cashLimit: 200000,
      },
    });
    expect(pricesReady({ ...filled, far: { ...filled.far, L: '' } })).toEqual({ missing: 'prices' });
    expect(pricesReady({ ...filled, near: { ...filled.near, S: '0' } })).toEqual({ missing: 'prices' });
    expect(pricesReady({ ...filled, pays: { ...filled.pays, bagLoad: '' } })).toEqual({ missing: 'pays' });
    expect(pricesReady({ ...filled, cashLimit: '0' })).toEqual({ missing: 'limit' });
    expect(pricesReady({ ...filled, near: { ...filled.near, S: '1750' } })).toEqual({ missing: 'tooMuch' });
    // A step may pay nothing: that is a price too.
    expect(pricesReady({ ...filled, pays: { ...filled.pays, shelving: '0' } })).toHaveProperty('body');
  });

  it('what is left of the lowest price is said while it is typed, and why it cannot be saved', () => {
    const html = (form: PriceForm) => renderToString(<PricesBody prices={prices} form={form} onForm={() => undefined} busy={false} error={null} saved={false} onSave={() => undefined} t={tt} />);
    expect(html(filled)).toContain(t('partner.sell.prices.left', { least: money(5000), shops: money(1750), left: money(3250) }));
    const over = html({ ...filled, near: { ...filled.near, S: '1000' } });
    expect(over).toContain(t('partner.sell.prices.shopsMore', { least: money(1000), shops: money(1750) }));
    expect(over).toContain(t('partner.sell.prices.tooMuch'));
    expect(over).toMatch(/<button[^>]*disabled[^>]*>[^<]*Save the prices/);
  });
});

describe('where a sender pays it directly', () => {
  const CODE = 'WALLET:NILE:0772000111';
  const kept: CarrierPayWay = { payTo: 'Till 4455', setAt: '2026-12-20T08:00:00Z', setBy: 'Chantal' };
  const none: PayWayActs = { onForm: () => undefined, onScan: () => undefined, onPicture: () => undefined, onSave: () => undefined };
  const html = (k: CarrierPayWay, form = payWayForm(k), more: { problem?: string; saved?: boolean } = {}) => renderToString(<PayWayBody kept={k} form={form} busy={false} problem={more.problem ?? null} saved={more.saved ?? false} acts={none} t={tt} />);
  const draw = async (node: ComponentChildren) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(node, host!));
    return host;
  };
  let host: HTMLElement | null = null;
  afterEach(async () => {
    if (host) await act(async () => render(null, host!));
    host?.remove();
    host = null;
    document.body.innerHTML = '';
  });

  it('only what changed goes to the server, an emptied one as empty; nothing changed is nothing to send', () => {
    expect(payWayChange(kept, payWayForm(kept))).toBeNull();
    expect(payWayChange(kept, { payTo: ' Till 4455 ', code: '' })).toBeNull();
    expect(payWayChange(kept, { payTo: 'Till 4455', code: CODE })).toEqual({ code: CODE });
    expect(payWayChange({ ...kept, code: CODE }, { payTo: '', code: '' })).toEqual({ payTo: '', code: '' });
    expect(payWayChange({}, { payTo: 'Till 1', code: '' })).toEqual({ payTo: 'Till 1' });
  });

  it('a first one says nothing of a wait; a change says before it is saved that shops show it a day later', () => {
    const first = html({}, { payTo: 'Till 1', code: '' });
    expect(first).not.toContain(t('partner.sell.payWay.dayLater'));
    expect(first).toContain(t('partner.sell.payWay.codeHint'));
    expect(html(kept, { payTo: 'Till 9', code: '' })).toContain(t('partner.sell.payWay.dayLater'));
    expect(html(kept)).not.toContain(t('partner.sell.payWay.dayLater'));
    expect(html(kept)).toMatch(/<button[^>]*disabled[^>]*>[^<]*Save where senders pay/);
  });

  it('while it waits: from when, and what to do if nobody here did it; the code drawn as the shop shows it, with the name in it', () => {
    const waiting = html({ ...kept, code: CODE, payee: 'NILE COURIERS', pausedUntil: '2026-12-27T09:00:00Z' }, undefined, { saved: true });
    expect(waiting).toContain('You changed this. For your safety, shops show it from');
    expect(waiting).toContain(t('partner.sell.payWay.payee', { name: 'NILE COURIERS' }));
    expect(waiting).toContain(t('partner.sell.payWay.savedLater'));
    expect(waiting).toMatch(/<svg[^>]*>.*<path/s);
    // One just scanned: whose it is nobody read yet, so it is tried before it is saved.
    const scanned = html({ ...kept, code: CODE, payee: 'NILE COURIERS' }, { payTo: 'Till 4455', code: 'WALLET:OTHER' });
    expect(scanned).toContain(t('partner.sell.payWay.tryIt'));
    expect(scanned).not.toContain('NILE COURIERS');
  });

  it('saved with one tap, and refused in the server’s own words with what was typed still there', async () => {
    const setPayWay = vi.fn().mockResolvedValueOnce({ error: { kind: 'problem', status: 400, code: 'VALIDATION_FAILED', title: 'x', detail: 'This code was made for one payment.' } });
    const refresh = vi.fn(async () => undefined);
    const prices = { payWay: kept };
    const el = await draw(<PayWayPanel state={{ prices } as never} actions={{ partnerClient: () => ({ setPayWay }), refresh } as never} />);
    const input = el.querySelector<HTMLInputElement>('#carrier-payto')!;
    await act(async () => {
      input.value = 'Till 9';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(withText(el, 'button', t('partner.sell.payWay.save')));
    await act(async () => undefined);
    expect(setPayWay).toHaveBeenCalledWith({ payTo: 'Till 9' });
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('This code was made for one payment.');
    expect(input.value).toBe('Till 9');
    setPayWay.mockResolvedValueOnce({ data: { payWay: { ...kept, payTo: 'Till 9', pausedUntil: '2099-01-01T00:00:00Z' } } });
    await tap(withText(el, 'button', t('partner.sell.payWay.save')));
    await act(async () => undefined);
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('taking the code off is a change like any other, and the picture never leaves the phone', async () => {
    const onForm = vi.fn();
    const onPicture = vi.fn();
    const el = await draw(<PayWayBody kept={{ ...kept, code: CODE }} form={{ payTo: 'Till 4455', code: CODE }} busy={false} problem={null} saved={false} acts={{ ...none, onForm, onPicture }} t={tt} />);
    await tap(withText(el, 'button', t('partner.sell.payWay.takeOff')));
    expect(onForm).toHaveBeenCalledWith({ payTo: 'Till 4455', code: '' });
    const input = el.querySelector<HTMLInputElement>('#carrier-paycode-picture')!;
    expect(input.getAttribute('capture')).toBeNull();
    const source = readFileSync(join('src', 'apps/partner/screens/PayWay.tsx'), 'utf8');
    expect(source).toContain('codeInPicture(file)');
    expect(source).not.toMatch(/uploadPhoto|sbg\/media/);
  });
});

describe('whom to pay', () => {
  it('the first day, and the day its shops would stop — from those that are late only', () => {
    expect(deadlines(accounts())).toEqual({ by: '2026-12-26', stops: undefined });
    expect(deadlines(accounts({ hands: [hand(), hand({ payeeId: 'b', overdue: true, payBy: '2026-12-19', stopsOn: '2026-12-27' })] }))).toEqual({ by: '2026-12-19', stops: '2026-12-27' });
  });

  it('somebody waiting past the day is said on Home too, with the day the shops stop — and once they have, only why', () => {
    const late = accounts({ overdue: 600, overdueHands: 1, hands: [hand({ overdue: true })] });
    const home = (p: CarrierPermit) => renderToString(<CarrierHomeBody permit={p} accounts={late} owed={null} failed={false} live="live" busy={false} error={null} onAsk={() => undefined} onGo={() => undefined} t={tt} />);
    const said = t('partner.sell.pay.late', { n: 1, date: dayShort('2027-01-03') });
    expect(home(permit({ state: 'given', sells: true }))).toContain(said);
    const stopped = home(permit({ state: 'given', sells: false, pauses: ['unpaid'] }));
    expect(stopped).not.toContain(said);
    expect(stopped).toContain(t('partner.sell.why.unpaid'));
  });

  it('2026-12-29 — no number to pay on: the carrier reads that we asked for one and when, never that it has to find a way itself; and that cash will do', () => {
    const body = (h: HandAccount) => renderToString(<PayBody accounts={accounts({ hands: [h] })} failed={false} live="live" acts={{} as never} t={tt} />);
    const none = { payOn: undefined, waitsForNumber: true, payBy: undefined } as const;
    expect(body(hand({ ...none, numberAskedAt: '2026-12-20T06:00:00.000Z' }))).toContain(t('partner.sell.pay.noNumberAsked', { date: dayShort('2026-12-20') }));
    expect(body(hand(none))).toContain(t('partner.sell.pay.noNumber'));
    // Set, and changed less than a day ago: not shown yet, and never said to be missing.
    expect(body(hand({ payOn: undefined }))).toContain(t('partner.sell.pay.numberNew'));
    expect(body(hand({ payOn: undefined }))).not.toContain(t('partner.sell.pay.noNumber'));
    for (const l of ['partner.sell.pay.noNumber', 'partner.sell.pay.noNumberAsked'] as const) expect(t(l, { date: '' })).toContain('in cash');
  });

  it('the number money is sent to is held left to right inside the sentence, whatever the language', () => {
    const html = renderToString(<PayBody accounts={accounts({ hands: [hand({ payOn: '+256 700 000 001' })] })} failed={false} live="live" acts={{} as never} t={tt} />);
    expect(html).toContain('\u2066+256 700 000 001\u2069');
  });

  it('2026-12-29 (E14) — whoever never said where the money goes: owed, no day to pay it by, and said not to be late', () => {
    const body = (hands: HandAccount[]) => renderToString(<PayBody accounts={accounts({ toPay: 600 * hands.length, toPayHands: hands.length, hands })} failed={false} live="live" acts={{} as never} t={tt} />);
    const none = hand({ payeeId: 'b', payOn: undefined, waitsForNumber: true, payBy: undefined, stopsOn: undefined });
    const both = body([hand(), none]);
    expect(both).toContain(t('partner.sell.pay.waitsNumber', { n: 1 }));
    expect(both).toContain(t('partner.sell.pay.hands', { n: 2, date: dayShort('2026-12-26') }));
    // Nobody can be paid yet: no day is named at all.
    const alone = body([none]);
    expect(alone).toContain(t('partner.sell.pay.waitsNumber', { n: 1 }));
    expect(alone).not.toContain(dayShort('2026-12-26'));
    expect(body([hand()])).not.toContain(t('partner.sell.pay.waitsNumber', { n: 1 }));
    expect(renderToString(<CarrierHomeBody permit={permit()} accounts={null} owed={null} failed={false} live="live" busy={false} error={null} onAsk={() => undefined} onGo={() => undefined} t={tt} />)).toContain(t('partner.sell.takes.number'));
  });

  it('2026-12-29 — a new week to pay and an old payment that never came: each button right under what it is about', () => {
    const open = { settlementId: 'cs_1', carrierEntityId: 'nile', carrierName: 'Nile Couriers', payeeId: 'did:driver', payeeKind: 'driver', name: 'Okello', currency: 'UGX', amount: 900, from: 'carrier', steps: 2, earned: 900, cash: 0, firstDay: '2026-12-07', lastDay: '2026-12-11', way: 'phone', saidAt: '2026-12-14T08:00:00Z', state: 'not_received', stopsOn: '2026-12-29' } as never;
    const html = renderToString(<PayBody accounts={accounts({ hands: [hand({ open })] })} failed={false} live="live" acts={{} as never} t={tt} />);
    const at = [t('partner.sell.pay.iPaid'), t('partner.sell.pay.denied', { amount: money(900) }), t('partner.sell.pay.again')].map((w) => html.indexOf(w));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('a payment that never came is said with the day its shops stop, and the word to say it again', () => {
    const open = { settlementId: 'cs_1', carrierEntityId: 'nile', carrierName: 'Nile Couriers', payeeId: 'did:driver', payeeKind: 'driver', name: 'Okello', currency: 'UGX', amount: 600, from: 'carrier', steps: 2, earned: 600, cash: 0, firstDay: '2026-12-14', lastDay: '2026-12-18', way: 'phone', saidAt: '2026-12-21T08:00:00Z', state: 'not_received', note: 'Nothing on my phone', stopsOn: '2026-12-29' } as never;
    const html = renderToString(<PayBody accounts={accounts({ toPay: 0, toPayHands: 0, hands: [hand({ due: sum(), open })] })} failed={false} live="live" acts={{} as never} t={tt} />);
    expect(html).toContain('Nothing on my phone');
    expect(html).toContain(t('partner.sell.pay.deniedStops', { date: dayShort('2026-12-29') }));
    expect(html).toContain(t('partner.sell.pay.again'));
    // With nothing new due, the head says the money that never came: nobody is paid while somebody waits. So does Home.
    expect(html).toContain(t('partner.sell.pay.notCome', { amount: money(600) }));
    expect(html).not.toContain(t('partner.sell.pay.none'));
    const home = renderToString(<CarrierHomeBody permit={permit({ state: 'given', sells: true })} accounts={accounts({ toPay: 0, toPayHands: 0, hands: [hand({ due: sum(), open })] })} owed={null} failed={false} live="live" busy={false} error={null} onAsk={() => undefined} onGo={() => undefined} t={tt} />);
    expect(home).toContain(t('partner.sell.pay.notCome', { amount: money(600) }));
    // More due beside it: both are said. Said to be paid again: it waits for an answer, and is no longer counted.
    expect(renderToString(<PayBody accounts={accounts({ hands: [hand(), hand({ payeeId: 'b', due: sum(), open })] })} failed={false} live="live" acts={{} as never} t={tt} />)).toContain(t('partner.sell.pay.notCome', { amount: money(600) }));
    expect(renderToString(<PayBody accounts={accounts({ toPay: 0, toPayHands: 0, hands: [hand({ due: sum(), open: { ...(open as object), state: 'said', again: 1 } as never })] })} failed={false} live="live" acts={{} as never} t={tt} />)).toContain(t('partner.sell.pay.none'));
    // Said a second time and denied again: no day to put it right in — its shops have stopped, and what starts them again is said.
    const twice = renderToString(<PayBody accounts={accounts({ toPay: 0, toPayHands: 0, hands: [hand({ due: sum(), open: { ...(open as object), again: 1 } as never })] })} failed={false} live="live" acts={{} as never} t={tt} />);
    expect(twice).toContain(t('partner.sell.pay.deniedTwice'));
    expect(twice).not.toContain(t('partner.sell.pay.deniedStops', { date: dayShort('2026-12-29') }));
  });

  it('late is said as how many wait, never as an amount', () => {
    const late = accounts({ toPay: 1600, toPayHands: 2, overdue: 1600, overdueHands: 2, hands: [hand({ overdue: true }), hand({ payeeId: 'b', name: 'Hub Jinja', payeeKind: 'hub', due: sum({ amount: 1000, steps: 4 }), overdue: true })] });
    const html = renderToString(<PayBody accounts={late} failed={false} live="live" acts={{} as never} t={tt} />);
    expect(html).toContain(t('partner.sell.pay.late', { n: 2, date: dayShort('2027-01-03') }));
    expect(html).toContain(t('partner.sell.pay.on', { number: payNumber('+256700000001') }));
    expect(html).toContain(t('partner.sell.pay.everybody'));
  });

  it('the list for its bank or phone money: who, on which number, how much — and nobody it owes nothing', () => {
    const shop = hand({ payeeId: 's', name: 'Duka', payeeKind: 'shop', due: sum({ amount: -900, cash: 1000, earned: 100 }) });
    expect(payRows(accounts({ hands: [hand(), shop] }), (h) => h.payeeKind)).toEqual([['Okello', 'driver', '+256700000001', 600, 'UGX', 2, '2026-12-14', '2026-12-18']]);
  });
});

describe('our fee', () => {
  it('this month, what waits and why, and each invoice to open — said unpaid until our staff mark it', () => {
    const fee: CarrierFee = { currency: 'UGX', feePct: 8, counting: 400, parcels: 5, waiting: 900, waitsFor: 'no_company', unpaid: 1200, invoices: [{ invoiceId: 'cf_1', number: '2026-CAR-0001', test: false, month: '2026-11', issuedAt: '2026-12-01T06:00:00Z', payBy: '2026-12-15', currency: 'UGX', amount: 1200, parcels: 15, sellerName: 'SeeBuyGet Kenya' }] };
    const html = renderToString(<FeeBody fee={fee} onOpen={() => undefined} t={tt} />);
    for (const said of [money(400), money(900), money(1200), '2026-CAR-0001', t('partner.sell.fee.waitsFor')]) expect(html).toContain(said);
  });
});

/* ------------------------------------------------------------------------------ tapped -- */

let host: HTMLElement;
afterEach(() => {
  if (host) render(null, host);
  document.body.innerHTML = '';
});
const draw = async (node: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host));
};
const button = (text: string) => withText(document.body, 'button', text) as HTMLButtonElement | undefined;
const holding = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text));
const typeRef = async (value: string) => {
  const el = document.querySelector('[role="dialog"] input.cinput') as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('asked and paid', () => {
  it('asks for the permission only once the company said it takes this on', async () => {
    const onAsk = vi.fn();
    await draw(<CarrierHomeBody permit={permit()} accounts={accounts({ toPay: 0, toPayHands: 0, hands: [] })} owed={null} failed={false} live="live" busy={false} error={null} onAsk={onAsk} onGo={() => undefined} t={tt} />);
    expect(host.textContent).toContain(t('partner.sell.takes.pays', { n: 7 }));
    expect(button(t('partner.sell.takes.ask'))!.disabled).toBe(true);
    const tick = host.querySelector('input[type="checkbox"]') as HTMLInputElement;
    await act(async () => tick.click());
    await tap(button(t('partner.sell.takes.ask')));
    expect(onAsk).toHaveBeenCalledTimes(1);
  });

  const two = () => accounts({ toPay: 1600, toPayHands: 2, hands: [hand(), hand({ payeeId: 'did:hub', name: 'Hub Jinja', payeeKind: 'hub', due: sum({ amount: 1000, steps: 4 }) })] });
  const office = (answers: Array<{ data?: unknown; error?: unknown }>, owed: CarrierAccounts = two()) => {
    const sayPaid = vi.fn(async (_payeeId: string, _body: unknown) => answers.shift() ?? { data: {} });
    const refresh = vi.fn(async () => undefined);
    const client = { sayPaid };
    return { sayPaid, refresh, node: <PayScreen state={{ accounts: owed, owedFailed: false, live: 'live' } as never} actions={{ partnerClient: () => client, refresh } as never} /> };
  };
  const refusal = { error: { code: 'PRICE_CHANGED', message: 'The amount changed.', status: 409 } };

  it('one of them: how and with which reference, at the figure on the screen', async () => {
    const o = office([]);
    await draw(o.node);
    await tap(holding(t('partner.sell.pay.iPaid')));
    const confirm = () => button(t('partner.sell.sheet.confirm', { amount: money(600) }))!;
    expect(confirm().disabled).toBe(true);
    await typeRef('MM-5');
    await tap(confirm());
    expect(o.sayPaid.mock.calls).toEqual([['did:driver', { way: 'phone', reference: 'MM-5', expected: 600 }]]);
    expect(o.refresh).toHaveBeenCalled();
  });

  it('everybody with one reference, one after another; a refusal is said on the sheet, which stays open', async () => {
    const o = office([{ data: {} }, refusal]);
    await draw(o.node);
    await tap(holding(t('partner.sell.pay.everybody')));
    await typeRef('RUN-1');
    await tap(button(t('partner.sell.sheet.confirm', { amount: money(1600) })));
    expect(o.sayPaid.mock.calls.map((c) => c[0])).toEqual(['did:driver', 'did:hub']);
    expect(document.querySelector('[role="dialog"] .cerr')).not.toBeNull();
  });

  it('2026-12-29 — everybody by phone or bank is everybody with a number: one without is left out and said so, and comes along in cash', async () => {
    const none = hand({ payeeId: 'did:late', name: 'Musa', due: sum({ amount: 200 }), payOn: undefined, waitsForNumber: true, payBy: undefined });
    const o = office([], accounts({ toPay: 1800, toPayHands: 3, hands: [...two().hands, none] }));
    await draw(o.node);
    await tap(holding(t('partner.sell.pay.everybody')));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(t('partner.sell.sheet.without', { n: 1 }));
    await typeRef('RUN-3');
    expect(button(t('partner.sell.sheet.confirm', { amount: money(1800) }))).toBeUndefined();
    // A radio is chosen by a click of its own, not by a dispatched event.
    const choose = (n: number) => act(async () => document.querySelectorAll<HTMLInputElement>('[role="dialog"] input[type="radio"]')[n].click());
    await choose(2);
    expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain(t('partner.sell.sheet.without', { n: 1 }));
    expect(button(t('partner.sell.sheet.confirm', { amount: money(1800) }))).toBeTruthy();
    await choose(0);
    await tap(button(t('partner.sell.sheet.confirm', { amount: money(1600) })));
    expect(o.sayPaid.mock.calls.map((c) => c[0])).toEqual(['did:driver', 'did:hub']);
  });

  it('and never past a refusal: whoever comes after it is not said paid', async () => {
    const o = office([refusal]);
    await draw(o.node);
    await tap(holding(t('partner.sell.pay.everybody')));
    await typeRef('RUN-2');
    await tap(button(t('partner.sell.sheet.confirm', { amount: money(1600) })));
    expect(o.sayPaid).toHaveBeenCalledTimes(1);
  });
});
