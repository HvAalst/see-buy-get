// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatMoney, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { CasesScreen } from './screens/CasesScreen';
import { stamp, standardStamps } from './stamp';
import { SALE_KIND, type CaseReach, type FlagCaseRow, type SaleForStaff } from './cases';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-30 — SOLD IN A CHAT, AND THE SELLER DOES NOT ANSWER, TAPPED THROUGH IN ITS CASE: the order with what both said, both to call,
 * one of two answers with the reason both read, and afterwards who decided and why. Everybody here is made up.
 */
const at = (h: number) => new Date(Date.UTC(2026, 11, 30, h, 0)).toISOString();
const CASE: FlagCaseRow = { caseId: 'case_7', kind: SALE_KIND, subject: 'SBG-TEST7', detail: 'buyer says KES 1500 is paid · seller has not confirmed it · at Duka Moja', severity: 'high', state: 'open', openedAt: at(10), openHours: 0, history: [{ at: at(10), act: 'opened' }] };
const SALE: SaleForStaff = { orderId: 'SO-1', vendorId: 'vnd_7', parcelId: 'SBG-TEST7', state: 'said_paid', seller: 'Wanjiku’s bags', buyer: 'Otieno', tail: '482', what: 'A brown bag', total: 1500, currency: 'KES', at: at(7), shopDid: 'did:shop', saidPaidAt: at(9), reference: 'QX12AB' };
const REACH: CaseReach = { parties: [{ party: 'seller', name: 'Wanjiku’s bags', held: true }, { party: 'buyer', name: 'Otieno', held: true }], opens: { kind: 'parcels', ref: 'SBG-TEST7' }, canAsk: false, canSay: false };

const SELLER = { vendorId: 'vnd_7', name: 'Wanjiku’s bags', country: 'KE', since: at(1), check: { state: 'ok' }, openLinks: 2, openOrders: 1, wentWell: 4, things: [] };

let host: HTMLElement;
let row: FlagCaseRow;
let seller: Record<string, unknown>;
let stops: unknown[];
let sale: SaleForStaff;
let answer: (paid: boolean, reason: string) => unknown;
const decided: unknown[][] = [];

const client = { api: { caseReach: async () => ({ data: REACH }), sellerForStaff: async () => ({ data: seller }), stopSeller: async (vendorId: string, body: { stop: boolean; reason?: string }) => {
  stops.push([vendorId, body]);
  const { stopped: _stopped, ...rest } = seller;
  seller = body.stop ? { ...rest, openLinks: 0, stopped: { at: at(11), by: 'Amina Otieno', reason: body.reason } } : { ...rest, openLinks: 2 };
  return { data: seller };
}, saleForStaff: async (parcelId: string) => (parcelId === sale.parcelId ? { data: sale } : { error: { code: 'NOT_FOUND', status: 404 } }) } };
const actions = {
  client: () => client,
  caseFilter: () => undefined,
  refresh: async () => undefined,
  decideSale: async (...said: [string, string, boolean, string]) => {
    decided.push(said);
    return answer(said[2], said[3]);
  },
} as unknown as TowerActions;

async function show(over: Partial<TowerState> = {}) {
  const live = row.state === 'open' || row.state === 'taken';
  const state = { cases: live ? [row] : [], casesTotal: 1, casesWaiting: 1, caseKinds: null, caseWhich: 'live', caseKind: null, caseBusy: null, caseError: null, lostParcels: null, loading: false, ...over } as TowerState;
  await act(async () => {
    render(<CasesScreen state={state} actions={actions} />, host);
  });
  await settle();
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
async function open(over: Partial<TowerState> = {}) {
  await show(over);
  await tap(host.querySelector('.twr-queue button.ctbl__lead'));
  await settle();
}
const panel = () => host.querySelector('[data-sale-case]')!;
const press = (key: Parameters<typeof t>[0]) => tap(withText(panel(), 'button', t(key)));
/** The slide-up is drawn over the page, at the end of it. */
const sheet = () => document.querySelector('[role="dialog"]') as HTMLElement;
const send = (key: Parameters<typeof t>[0]) => withText(sheet(), 'button', t(key)) as HTMLButtonElement;
async function write(words: string) {
  const el = sheet().querySelector('textarea')!;
  await act(async () => {
    el.value = words;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  standardStamps();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.startsWith('(min-width'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  host = document.createElement('div');
  document.body.appendChild(host);
  row = CASE;
  sale = SALE;
  seller = SELLER;
  stops = [];
  decided.length = 0;
  answer = (paid, reason) => {
    const { saidPaidAt: _said, reference: _ref, notSeenAt: _seen, ...rest } = sale;
    sale = paid ? { ...sale, state: 'paid', paidAt: at(11), paidBy: 'staff', decidedBy: 'Amina Otieno', reason } : { ...rest, state: 'at_shop', staffNo: { at: at(11), name: 'Amina Otieno', reason } };
    row = { ...row, state: 'cleared', closedAt: at(11), history: [...row.history, { at: at(11), act: 'cleared', text: 'The flag is gone' }] };
    return { sale, row };
  };
});
afterEach(async () => {
  await act(async () => {
    render(null, host);
  });
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  standardStamps(false);
});

describe('the case of a seller who does not answer', () => {
  it('shows the order, what the buyer said and that the seller says nothing; both can be called', async () => {
    await open();
    const facts = panel().querySelector('[data-sale-facts]')!.textContent!;
    for (const said of ['A brown bag', formatMoney(1500, 'KES'), 'Wanjiku’s bags', 'Otieno', '482', stamp(at(9)), 'QX12AB', t('tower.sale.noAnswer')]) expect(facts).toContain(said);
    // The payment number and the digits keep their order in Arabic.
    expect([...panel().querySelectorAll('bdi[dir="ltr"]')].map((b) => b.textContent)).toEqual(['482', 'QX12AB']);
    expect(panel().querySelector('[data-sale-how]')!.textContent).toBe(t('tower.sale.how'));
    const call = host.querySelector('[data-case-reach]')!;
    expect([...call.querySelectorAll('tbody tr')].map((r) => r.textContent!.includes(t('tower.reach.party.seller')) || r.textContent!.includes(t('tower.reach.party.buyer')))).toEqual([true, true]);
    // Who to call comes before the decision.
    expect([...host.querySelectorAll('[data-case-reach], [data-sale-case]')].map((e) => Object.keys((e as HTMLElement).dataset)[0])).toEqual(['caseReach', 'saleCase']);
  });

  it('a seller who looked and does not see it; a buyer who gave no payment number', async () => {
    const { reference: _none, ...rest } = SALE;
    sale = { ...rest, state: 'not_seen', notSeenAt: at(10) };
    await open();
    const facts = panel().querySelector('[data-sale-facts]')!.textContent!;
    expect(facts).toContain(`${t('tower.sale.notSeen')} · ${stamp(at(10))}`);
    expect(facts).toContain(t('tower.sale.noReference'));
  });

  it('the money is there: a reason first, the order beside it; then who decided and why, and nothing left to decide', async () => {
    await open();
    await press('tower.sale.yes');
    expect(sheet().querySelector('[data-sale-facts]')!.textContent).toContain('QX12AB');
    expect(sheet().textContent).toContain(t('tower.sale.yesDoes'));
    expect(sheet().textContent).toContain(t('tower.sale.reasonHint'));
    expect(send('tower.sale.yes').disabled).toBe(true);
    await write(' ok ');
    expect(send('tower.sale.yes').disabled).toBe(true);
    await write(' The seller found it in their account ');
    await tap(send('tower.sale.yes'));
    await show();
    expect(decided).toEqual([['case_7', 'SBG-TEST7', true, 'The seller found it in their account']]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    const said = panel().querySelector('[data-sale-decided]')!.textContent!;
    for (const words of [t('tower.sale.seen'), 'Amina Otieno', stamp(at(11)), 'The seller found it in their account']) expect(said).toContain(words);
    expect(withText(panel(), 'button', t('tower.sale.yes'))).toBeUndefined();
    // The case closed itself with the decision, and stays open here as it now is.
    expect(withText(host, 'button', t('tower.cases.take'))).toBeUndefined();
    expect(host.querySelector('[data-case-facts]')!.textContent).toContain(t('tower.cases.closed'));
  });

  it('the money did not arrive: the parcel stays, and why is kept on the case', async () => {
    await open();
    await press('tower.sale.no');
    expect(sheet().textContent).toContain(t('tower.sale.noDoes'));
    await write('The buyer sent it to another number');
    await tap(send('tower.sale.no'));
    await show();
    expect(decided).toEqual([['case_7', 'SBG-TEST7', false, 'The buyer sent it to another number']]);
    const said = panel().querySelector('[data-sale-decided]')!.textContent!;
    for (const words of [t('tower.sale.no'), 'Amina Otieno', 'The buyer sent it to another number']) expect(said).toContain(words);
    expect(panel().querySelector('[data-sale-how]')).toBeNull();
  });

  it('the seller beside it: how it goes with them, stopped with a reason they read, and let go on', async () => {
    await open();
    const about = () => host.querySelector('[data-seller]')!;
    for (const said of ['Wanjiku’s bags', t('tower.seller.id.ok')]) expect(about().textContent).toContain(said);
    await tap(withText(about(), 'button', t('tower.seller.stop')));
    expect(sheet().textContent).toContain(t('tower.seller.stopDoes'));
    expect(send('tower.seller.stop').disabled).toBe(true);
    await write(' Three buyers paid and got nothing ');
    await tap(send('tower.seller.stop'));
    await settle();
    expect(stops).toEqual([['vnd_7', { stop: true, reason: 'Three buyers paid and got nothing' }]]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    for (const said of [t('tower.seller.stopped'), 'Amina Otieno', stamp(at(11)), 'Three buyers paid and got nothing']) expect(about().textContent).toContain(said);
    await tap(withText(about(), 'button', t('tower.seller.goOn')));
    await settle();
    expect(stops[1]).toEqual(['vnd_7', { stop: false }]);
    expect(about().textContent).not.toContain(t('tower.seller.stopped'));
  });

  it('what the server refuses is said beside the reason, which stays written; put away and opened again, it is still there', async () => {
    answer = () => ({ code: 'INVALID_STATE', title: 'Not now', detail: 'It is confirmed already', status: 409, retryable: false });
    await open();
    await press('tower.sale.yes');
    await write('The seller found it');
    await tap(send('tower.sale.yes'));
    expect(sheet().querySelector('[role="alert"]')!.textContent).toContain('It is confirmed already');
    expect(sheet().querySelector('textarea')!.value).toBe('The seller found it');
    await tap(document.querySelector('.sheet__backdrop'));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await press('tower.sale.no');
    expect(sheet().querySelector('textarea')!.value).toBe('The seller found it');
    expect(sheet().querySelector('[role="alert"]')).toBeNull();
  });

  it('the seller answered meanwhile: that is said, and there is nothing to decide', async () => {
    sale = { ...SALE, state: 'paid', paidAt: at(10), paidBy: 'seller' };
    await open();
    expect(panel().querySelector('[data-sale-facts]')!.textContent).toContain(`${t('tower.sale.seen')} · ${stamp(at(10))}`);
    expect(panel().querySelectorAll('button')).toHaveLength(0);
    expect(panel().querySelector('[data-sale-decided]')).toBeNull();
  });

  it('a case closed by hand while the order still waits can be decided; an order that cannot be read says so; another kind has no such part', async () => {
    row = { ...CASE, state: 'taken', owner: { name: 'Amina' } };
    await open();
    row = { ...CASE, state: 'done', closedAt: at(11) };
    await show({ cases: [row], caseWhich: 'closed' });
    expect(withText(panel(), 'button', t('tower.sale.yes'))).toBeDefined();
    row = { ...CASE, caseId: 'case_8', subject: 'SBG-OTHER' };
    await open();
    expect(panel().querySelector('[role="alert"]')).not.toBeNull();
    row = { ...CASE, caseId: 'case_9', kind: 'Uncollected' };
    await open();
    expect(host.querySelector('[data-sale-case]')).toBeNull();
  });
});
