// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { cash } from '../../shared/money';
import { tap, withText } from '../../shared/taps';
import { carriersHint, carriersWaiting, handsOpen, missingSaid, permitState, permitStateOf, termsBody, termsForm, termsReady, type CarrierAccounts, type CarrierFees, type CarrierPermit, type CarrierRow } from './carriers';
import { joiningWaiting } from './fleets';
import { CarrierPermitFold } from './screens/CarrierPermitFold';
import { CarriersFold } from './screens/CarriersFold';
import { CarrierFeesBody, CarrierWeeksBody, CarrierWeeksFold, weeksHint } from './screens/CarrierWeeksFold';

/*
 * 2026-12-26 — A CARRIER'S PERMISSION, FROM THE CONSOLE (the owner: "the partner app should handle this while the permission runs via
 * staff console"). Held to here: one member of staff puts the terms forward and a different one confirms, never while anything is
 * missing; it is taken back by one, with why; what waits for the reader is counted, never what waits for somebody else; and the weeks
 * and our own fee are read here, with nothing that pays anybody.
 */
const tt = t as never;
const permit = (over: Partial<CarrierPermit> = {}): CarrierPermit => ({ entityId: 'nile', name: 'Nile Couriers', country: 'UG', state: 'none', sells: false, pauses: [], possible: true, missing: [], ...over });
const row = (over: Partial<CarrierRow> = {}): CarrierRow => ({ entityId: 'nile', name: 'Nile Couriers', country: 'UG', state: 'given', sells: true, pauses: [], overdue: 0, overdueHands: 0, notReceived: 0, currency: 'UGX', ...over });
const money = (n: number) => cash(n, 'UGX');

describe('how a permission stands', () => {
  it('one word and one tone for each', () => {
    const said = [
      permitState(row()),
      permitState(row({ sells: false, pauses: ['unpaid'] })),
      permitState(row({ state: 'asked', sells: false, waits: 'look' })),
      permitState(row({ state: 'asked', sells: false, waits: 'confirm' })),
      permitState(row({ state: 'ended', sells: false })),
      permitState(permit()),
    ].map((s) => [s.word, s.tone]);
    expect(said).toEqual([
      ['tower.sells.state.sells', 'ok'],
      ['tower.sells.state.paused', 'warn'],
      ['tower.sells.state.asked', 'info'],
      ['tower.sells.state.confirm', 'info'],
      ['tower.sells.state.ended', 'quiet'],
      ['tower.sells.state.none', 'quiet'],
    ]);
    // New terms put forward for one that sells already: that is what waits.
    expect(permitStateOf(permit({ state: 'given', sells: true, pending: { feePct: 9, arrivals: false } })).word).toBe('tower.sells.state.confirm');
  });

  it('what waits for the reader, never what they put forward themselves; and it is counted under Joining the network', () => {
    const rows = [row({ entityId: 'a', waits: 'look' }), row({ entityId: 'b', waits: 'confirm', mine: true }), row({ entityId: 'c', waits: 'confirm' }), row({ entityId: 'd', overdueHands: 2, overdue: 900 })];
    expect(carriersWaiting(rows)?.map((r) => r.entityId)).toEqual(['a', 'c']);
    expect(carriersWaiting(null)).toBeNull();
    const counted = (carriers: CarrierRow[] | null) => joiningWaiting([], [], [], [], null, null, null, null, null, null, carriers);
    expect([counted(null), counted(carriersWaiting(rows))]).toEqual([0, 2]);
    expect(readFileSync(join('src', 'apps/tower/app.tsx'), 'utf8').match(/joiningWaiting\([^\n]*carriersWaiting\(state\.carriers\), state\.sellerIds, state\.things\)/g)).toHaveLength(2);
    expect(carriersHint(rows, tt)).toBe([t('tower.sells.list.waits', { n: 2 }), t('tower.sells.list.late', { n: 1 }), t('tower.sells.list.sell', { n: 4 })].join(' · '));
  });

  it('what is missing: the three only a carrier has in their own words, its record as a count — the same page lists it already', () => {
    const lines = missingSaid([...['legal_name', 'tax_registration', 'checklist:unclaimed', 'carrier_agreed'].map((key) => ({ key, met: false, label: 'x' }))], tt);
    expect(lines).toEqual([t('tower.sells.ready.agreed'), t('tower.sells.missingRecord', { n: 3 })]);
    expect(missingSaid([], tt)).toEqual([]);
  });
});

describe('the terms', () => {
  it('start from what is in force or put forward; the first time the fee is empty, never guessed', () => {
    expect(termsForm(permit())).toEqual({ feePct: '', feeEntityId: '', arrivals: false });
    expect(termsForm(permit({ terms: { feePct: 8, arrivals: true, feeEntityId: 'sbg-ke' } }))).toEqual({ feePct: '8', feeEntityId: 'sbg-ke', arrivals: true });
    expect(termsForm(permit({ terms: { feePct: 8, arrivals: true }, pending: { feePct: 6.5, arrivals: false } }))).toMatchObject({ feePct: '6.5', arrivals: false });
  });

  it('a fee from 0 to 50, with a comma or a point; nothing else is sent', () => {
    const f = (feePct: string) => ({ feePct, feeEntityId: '', arrivals: false });
    expect(['', 'x', '-1', '51', '0', '7,5', '50'].map((v) => termsReady(f(v)))).toEqual([false, false, false, false, true, true, true]);
    expect(termsBody({ feePct: '7,5', feeEntityId: '', arrivals: true })).toEqual({ feePct: 7.5, arrivals: true });
    expect(termsBody({ feePct: '8', feeEntityId: 'sbg-ke', arrivals: false })).toEqual({ feePct: 8, arrivals: false, feeEntityId: 'sbg-ke' });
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
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
const typeInto = async (el: HTMLInputElement, value: string) =>
  act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const fieldOf = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))!.closest('label')!.querySelector('input') as HTMLInputElement;
const openFold = async () => {
  const head = host.querySelector('button[aria-expanded="false"], summary');
  if (head) await tap(head);
};

describe('given by two, taken back by one', () => {
  const fold = (first: CarrierPermit, may = true) => {
    const api = {
      carrierPermit: vi.fn(async () => ({ data: first })),
      carrierPermitForward: vi.fn(async (_id: string, _body: unknown) => ({ data: permit({ state: 'asked', pending: { feePct: 8, arrivals: false }, pendingBy: 'Amina Otieno', pendingAt: '2026-12-26T08:00:00Z', pendingMine: true }) })),
      carrierPermitDecide: vi.fn(async (_id: string, _body: unknown) => ({ data: permit({ state: 'given', sells: true, terms: { feePct: 8, arrivals: false } }) })),
      carrierPermitEnd: vi.fn(async (_id: string, _body: unknown) => ({ data: permit({ state: 'ended', endedReason: 'x' }) })),
    };
    const onChanged = vi.fn();
    return { api, onChanged, node: <CarrierPermitFold entityId="nile" api={api as never} companies={[{ entityId: 'sbg-ke', name: 'SeeBuyGet Kenya' }]} may={may} onChanged={onChanged} /> };
  };

  it('nothing on a partner that never can and never asked', async () => {
    const f = fold(permit({ possible: false }));
    await draw(f.node);
    expect(host.textContent).toBe('');
  });

  it('put forward with the fee agreed; then it is for a different member of staff, and the reader may only take it back', async () => {
    const f = fold(permit({ state: 'asked', askedAt: '2026-12-25T08:00:00Z' }));
    await draw(f.node);
    if (!button('tower.sells.forward')) await openFold();
    expect(button('tower.sells.forward')!.disabled).toBe(true);
    await typeInto(fieldOf('tower.sells.f.feePct'), '8');
    await tap(button('tower.sells.forward'));
    expect(f.api.carrierPermitForward.mock.calls).toEqual([['nile', { feePct: 8, arrivals: false }]]);
    expect(f.onChanged).toHaveBeenCalled();
    expect(button('tower.sells.confirm')).toBeUndefined();
    expect(button('tower.sells.takeBackMine')).toBeDefined();
    expect(host.textContent).toContain(t('tower.sells.another'));
  });

  it('confirmed by another, in one tap — never while something is missing, which is said', async () => {
    const waits = permit({ state: 'asked', pending: { feePct: 8, arrivals: false }, pendingBy: 'Amina Otieno', pendingAt: '2026-12-26T08:00:00Z' });
    const blocked = fold({ ...waits, missing: [{ key: 'carrier_prices', met: false, label: 'x' }] });
    await draw(blocked.node);
    if (!button('tower.sells.confirm')) await openFold();
    expect(button('tower.sells.confirm')!.disabled).toBe(true);
    expect(host.querySelector('[data-permit-missing]')!.textContent).toContain(t('tower.sells.ready.prices'));
    render(null, host);
    const f = fold(waits);
    await draw(f.node);
    if (!button('tower.sells.confirm')) await openFold();
    await tap(button('tower.sells.confirm'));
    expect(f.api.carrierPermitDecide.mock.calls).toEqual([['nile', { give: true }]]);
  });

  it('not given only with why', async () => {
    const f = fold(permit({ state: 'asked', pending: { feePct: 8, arrivals: false }, pendingBy: 'Amina Otieno', pendingAt: '2026-12-26T08:00:00Z' }));
    await draw(f.node);
    if (!button('tower.sells.notGiven')) await openFold();
    await tap(button('tower.sells.notGiven'));
    expect(button('tower.sells.sendNo')!.disabled).toBe(true);
    await typeInto(fieldOf('tower.sells.f.why'), 'No insurance for its vans');
    await tap(button('tower.sells.sendNo'));
    expect(f.api.carrierPermitDecide.mock.calls).toEqual([['nile', { give: false, note: 'No insurance for its vans' }]]);
  });

  it('taken back by one, with a reason the company reads; somebody who may not sees no button at all', async () => {
    const given = permit({ state: 'given', sells: true, terms: { feePct: 8, arrivals: false } });
    const f = fold(given);
    await draw(f.node);
    if (!button('tower.sells.end')) await openFold();
    await tap(button('tower.sells.end'));
    await typeInto(fieldOf('tower.sells.f.endWhy'), 'too short');
    expect(button('tower.sells.endSend')!.disabled).toBe(true);
    await typeInto(fieldOf('tower.sells.f.endWhy'), 'It left two shops unpaid for a month');
    await tap(button('tower.sells.endSend'));
    expect(f.api.carrierPermitEnd.mock.calls).toEqual([['nile', { reason: 'It left two shops unpaid for a month' }]]);
    render(null, host);
    await draw(fold(given, false).node);
    if (!host.textContent?.includes('8%')) await openFold();
    expect(host.textContent).toContain('8%');
    expect(button('tower.sells.end')).toBeUndefined();
    expect(button('tower.sells.changeTerms')).toBeUndefined();
  });
});

const sum = (over = {}) => ({ amount: 0, steps: 0, earned: 0, cash: 0, ...over });
const hand = (over: Partial<CarrierAccounts['hands'][number]> = {}): CarrierAccounts['hands'][number] => ({ carrierEntityId: 'nile', carrierName: 'Nile Couriers', payeeId: 'did:driver', payeeKind: 'driver', name: 'Okello', currency: 'UGX', due: sum({ amount: 600, earned: 600, steps: 2 }), running: sum(), payBy: '2026-12-26', overdue: false, ...over });
const accounts = (over: Partial<CarrierAccounts> = {}): CarrierAccounts => ({ currency: 'UGX', payDays: 7, toPay: 600, toPayHands: 1, cashOut: 1500, overdue: 0, overdueHands: 0, hands: [hand()], history: [], ...over });

describe('how its weeks stand', () => {
  it('late first, then what never came, then whoever is owed; the settled are left out', () => {
    const open = { settlementId: 's', state: 'not_received' } as never;
    const list = handsOpen({ hands: [hand({ payeeId: 'settled', due: sum() }), hand({ payeeId: 'owed' }), hand({ payeeId: 'never', open }), hand({ payeeId: 'late', overdue: true }), hand({ payeeId: 'running', due: sum(), running: sum({ amount: 40 }) })] });
    expect(list.map((h) => h.payeeId)).toEqual(['late', 'never', 'owed', 'running']);
  });

  it('late is money, as every figure beside it — not how many people', () => {
    const late = accounts({ toPay: 1600, toPayHands: 2, overdue: 1600, overdueHands: 2, hands: [hand({ overdue: true }), hand({ payeeId: 'b', due: sum({ amount: 1000 }), overdue: true })] });
    expect(weeksHint(late, tt)).toBe(t('tower.sells.weeks.hintLate', { amount: money(1600) }));
    expect(renderToString(<CarrierWeeksBody a={late} t={tt} />)).toContain(money(1600));
    expect(weeksHint(accounts(), tt)).toBe(t('tower.sells.weeks.hintToPay', { amount: money(600), n: 1 }));
    expect(weeksHint(accounts({ toPay: 0, toPayHands: 0 }), tt)).toBe(t('tower.sells.weeks.hintPaid'));
    // Said to be paid, and it never came: not "Everybody is paid".
    const never = accounts({ toPay: 0, toPayHands: 0, hands: [hand({ due: sum(), open: { settlementId: 's', from: 'carrier', state: 'not_received', amount: 700, currency: 'UGX' } as never })] });
    expect(weeksHint(never, tt)).toBe(t('tower.sells.weeks.hintNotCome', { amount: money(700) }));
    expect(renderToString(<CarrierWeeksBody a={never} t={tt} />)).toContain(t('tower.sells.weeks.f.notCome'));
    expect(renderToString(<CarrierWeeksBody a={accounts()} t={tt} />)).not.toContain(t('tower.sells.weeks.f.notCome'));
  });

  it('2026-12-29 (E14) — one that never said where its money goes waits for a number: no day, not late, and said why', () => {
    const waits = renderToString(<CarrierWeeksBody a={accounts({ hands: [hand({ waitsForNumber: true, payBy: undefined })] })} t={tt} />);
    expect(waits).toContain(t('tower.sells.weeks.waitsNumber'));
    expect(waits).toContain(t('tower.sells.weeks.numberNote'));
    expect(waits).not.toContain(t('tower.sells.weeks.late'));
    expect(renderToString(<CarrierWeeksBody a={accounts()} t={tt} />)).not.toContain(t('tower.sells.weeks.numberNote'));
  });

  it('is read only: it pays people itself, and nothing here pays anybody', () => {
    const html = renderToString(<CarrierWeeksBody a={accounts()} t={tt} />);
    expect(html).toContain('Okello');
    expect(html).toContain(money(1500));
    expect(html.replace(/<input/g, '')).not.toMatch(/<button[^>]*cbtn/);
  });

  const fees = (over: Partial<CarrierFees> = {}): CarrierFees => ({ currency: 'UGX', feePct: 8, counting: 400, parcels: 5, waiting: 0, unpaid: 1200, invoices: [{ invoiceId: 'cf_1', number: '2026-CAR-0001', test: false, month: '2026-11', issuedAt: '2026-12-01T06:00:00Z', payBy: '2026-12-15', currency: 'UGX', amount: 1200, parcels: 15, sellerName: 'SeeBuyGet Kenya' }], ...over });

  it('our fee: marked paid only with the transfer’s reference; why a month waits for its invoice', async () => {
    const onPaid = vi.fn();
    await draw(<CarrierFeesBody f={fees({ waiting: 900, waitsFor: 'no_company' })} onOpen={() => undefined} onPaid={onPaid} t={tt} />);
    expect(host.textContent).toContain(t('tower.sells.fees.noCompany'));
    const mark = () => button('tower.partner.statementMarkPaid')!;
    expect(mark().disabled).toBe(true);
    await typeInto(host.querySelector(`input[aria-label="${t('tower.partner.statementReference')}"]`) as HTMLInputElement, 'BANK-9');
    await tap(mark());
    expect(onPaid.mock.calls).toEqual([['cf_1', 'BANK-9']]);
  });

  it('on its Money page only once it has, or had, the permission', async () => {
    const api = (state: string) => ({ carrierPermit: vi.fn(async () => ({ data: permit({ state: state as never }) })), carrierAccounts: vi.fn(async () => ({ data: accounts() })), carrierFees: vi.fn(async () => ({ data: fees() })), carrierFeePaid: vi.fn(), carrierFeePage: vi.fn() });
    const asked = api('asked');
    await draw(<CarrierWeeksFold entityId="nile" api={asked as never} />);
    expect(host.textContent).toBe('');
    expect(asked.carrierAccounts).not.toHaveBeenCalled();
    render(null, host);
    await draw(<CarrierWeeksFold entityId="nile" api={api('ended') as never} />);
    expect(host.textContent).toContain(t('tower.sells.weeks.title'));
    expect(host.textContent).toContain(t('tower.sells.fees.title'));
  });
});

describe('the list of them', () => {
  it('under Joining the network only what waits for the reader; under Companies all of them, each opening its record', async () => {
    const rows = [row({ entityId: 'a', name: 'Asked Ltd', state: 'asked', sells: false, waits: 'look' }), row({ entityId: 'b', name: 'Nile Couriers', overdue: 900, overdueHands: 2, notReceived: 1 })];
    await draw(<CarriersFold rows={rows} onOpen={() => undefined} waiting />);
    expect(host.textContent).toContain('Asked Ltd');
    expect(host.textContent).not.toContain('Nile Couriers');
    // On that page only those waiting are listed, so only they are counted beside its name; the country by its name.
    expect(host.textContent).not.toContain(t('tower.sells.list.sell', { n: rows.filter((r) => r.sells).length }));
    expect(host.textContent).toContain('Uganda');
    render(null, host);
    const onOpen = vi.fn();
    await draw(<CarriersFold rows={rows} onOpen={onOpen} />);
    expect(host.textContent).toContain(t('tower.sells.list.lateCell', { amount: money(900), n: 2 }));
    expect(host.textContent).toContain(t('tower.sells.list.notReceived', { n: 1 }));
    await tap(withText(host, 'button', 'Nile Couriers') ?? [...host.querySelectorAll('tr')].find((r) => r.textContent?.includes('Nile Couriers')));
    expect(onOpen).toHaveBeenCalledWith('b');
    render(null, host);
    await draw(<CarriersFold rows={[]} onOpen={() => undefined} />);
    expect(host.textContent).toBe('');
  });
});
