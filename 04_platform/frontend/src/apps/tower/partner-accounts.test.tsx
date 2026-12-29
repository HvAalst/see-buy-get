// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { readinessLine } from './company';
import { accountsHint, inFours, lineSaid, sameName, stateOfView, waitsForPartner, waitsForUs, type AccountChecked, type AccountRow, type AccountStaffPage, type AccountStaffView, type StaffBank, type StaffLine } from './partnerAccounts';
import { PartnerAccountPanel, PartnerAccountsFold } from './screens/PartnerAccounts';
import { PartnerStatementsFold, payToLine } from './screens/PartnerStatementsFold';

/*
 * 2026-12-29 — THE ACCOUNT A PARTNER KEEPS FOR SEEBUYGET MONEY, IN THE CONSOLE (the owner: "a dedicated bank account so we can track on the
 * payments"; read only). Held to here: the whole number stands beside the letter and the registered name, with the two things to do before
 * anybody says it is right; the first who said so cannot confirm; "not right" goes with a reason the partner reads; a line is asked about,
 * never answered for the partner; what our books paid and the account does not show is said; and nothing here offers to pay.
 */
let host: HTMLElement;
let shown: Array<{ closed: boolean; href: string }> = [];
beforeEach(() => {
  shown = [];
  vi.stubGlobal('open', () => {
    const tab = { closed: false, href: '' };
    shown.push(tab);
    return {
      get closed() {
        return tab.closed;
      },
      close: () => (tab.closed = true),
      location: {
        set href(v: string) {
          tab.href = v;
        },
      },
    };
  });
  window.open = globalThis.open;
});
afterEach(() => {
  if (host) render(null, host);
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});
const flush = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const draw = async (node: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host));
  await flush();
};
const type = (el: Element | null, words: string) =>
  act(async () => {
    (el as HTMLInputElement).value = words;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
  });
const button = (words: string, at: ParentNode = host) => withText(at, 'button', words) as HTMLButtonElement | undefined;

const checked = (over: Partial<AccountChecked> = {}): AccountChecked => ({ accountId: 'pba_1', bankName: 'Awash Bank', holder: 'ADDIS COURIER P.L.C.', ends: '4400', currency: 'ETB', givenAt: '2026-12-20T09:00:00Z', givenBy: 'Liya M.', number: '0132045511224400', documentId: 'doc_1', ...over });
const view = (over: Partial<AccountStaffView> = {}): AccountStaffView => ({ entityId: 'addis', name: 'Addis Courier', country: 'ET', legalName: 'Addis Courier PLC', wanted: 'needed', currency: 'ETB', history: [{ at: '2026-12-20T09:00:00Z', by: 'Liya M.', what: 'given', ends: '4400' }], ...over });
const line = (over: Partial<StaffLine> = {}): StaffLine => ({ lineId: 'l1', day: '2026-12-22', amount: -1800, text: 'TRF 99120', who: 'Abebe Trading', state: 'open', ...over });
const bank = (over: Partial<StaffBank> = {}): StaffBank => ({ currency: 'ETB', files: [], from: '2026-12-13', to: '2026-12-26', totals: { lines: 3, in: 9000, out: -1800, throughProvider: 9400, fromProvider: 9000 } as StaffBank['totals'], open: [line()], lines: [line({ lineId: 'l2', amount: 9000, who: 'Chapa', state: 'said', as: 'provider', saidBy: 'Liya M.' })], linesAll: 1, notSeen: [], gaps: [], keptMonths: 24, ...over });
const api = (page: AccountStaffPage, over: object = {}) => ({
  partnerAccounts: vi.fn(async () => ({ data: { items: [] } })),
  partnerBank: vi.fn(async () => ({ data: page })),
  decidePartnerAccount: vi.fn(async (_id: string, _body: unknown) => ({ data: { account: view({ current: checked({ confirmedAt: '2026-12-29T09:00:00Z' }) }) } })),
  askPartnerLine: vi.fn(async (_id: string, _line: string, _body: unknown) => ({ data: page })),
  partnerBankLetter: vi.fn(async (_id: string, _account: string) => ({ data: new Blob(['x'], { type: 'application/pdf' }) })),
  ...over,
});
const row = (over: Partial<AccountRow> = {}): AccountRow => ({ entityId: 'addis', name: 'Addis Courier', country: 'ET', wanted: 'needed', state: 'confirmed', bankName: 'Awash Bank', ends: '4400', to: '2026-12-26', open: 0, notSeen: 0, ...over });

describe('what the console works out', () => {
  it('whose turn it is: ours while an account waits, the partner’s for one to give, a file, or a line', () => {
    expect([stateOfView({}), stateOfView({ waiting: checked() }), stateOfView({ waiting: checked({ firstBy: 'Ruth N.' }), current: checked() }), stateOfView({ current: checked() })]).toEqual(['none', 'first', 'second', 'confirmed']);
    expect([row({ state: 'first' }), row({ state: 'second' }), row()].map(waitsForUs)).toEqual([true, true, false]);
    // A carrier that sells its own trips may have one, and is not waited for.
    expect([row(), row({ open: 2 }), row({ notSeen: 1 }), row({ fileDueSince: '2026-12-27' }), row({ state: 'none' }), row({ state: 'none', wanted: 'optional' }), row({ state: 'first', open: 3 })].map(waitsForPartner)).toEqual([false, true, true, true, true, false, false]);
    expect(accountsHint([row({ state: 'first' }), row({ open: 2 }), row()], t)).toBe('1 waits for us · 1 waits for the partner');
    expect(accountsHint([row()], t)).toBe('Nothing waits');
  });

  it('the registered name, whatever the capitals and points; the number as it is read out', () => {
    expect(sameName('ADDIS COURIER P.L.C.', 'Addis Courier PLC')).toBe(true);
    expect(sameName('Abebe Bekele', 'Addis Courier PLC')).toBe(false);
    expect(sameName('', '')).toBe(false);
    expect(inFours('0132045511224400')).toBe('0132 0455 1122 4400');
    expect(inFours('12345')).toBe('1234 5');
  });

  it('what a line is: from our books, or in the partner’s words with who said it — or nothing yet', () => {
    expect(lineSaid(line({ state: 'known', match: { to: 'payout', reference: 'SBG-PAY-1', name: 'Bole shop' } as StaffLine['match'] }), t)).toBe('Paid to Bole shop, SBG-PAY-1');
    expect(lineSaid(line({ state: 'said', as: 'other', note: 'Deposit for the office', saidBy: 'Liya M.' }), t)).toBe('Something else, said by Liya M. · “Deposit for the office”');
    expect(lineSaid(line(), t)).toBe('');
  });

  it('where a week is paid: the confirmed account in full, or never to a number from a mail', () => {
    expect(payToLine(view({ current: checked() }), t)).toBe('Pay it to ADDIS COURIER P.L.C., Awash Bank, 0132 0455 1122 4400: the account two of us confirmed.');
    expect(payToLine(view({ waiting: checked() }), t)).toBe(t('tower.pacc.payToNone'));
    expect(payToLine(view({ wanted: 'optional' }), t)).toBeNull();
    expect(payToLine(null, t)).toBeNull();
  });

  it('what a partner still needs before it can start says the account, in the money of its country', () => {
    expect(readinessLine({ key: 'partner_account', done: false, vars: { currency: 'ETB' } } as never, t)).toBe(t('tower.company.ready.partnerAccount', { currency: 'ETB' }));
  });
});

describe('an account that waits for one of us', () => {
  it('stands with its whole number, the registered name beside it and the two things to do; one tap says it is right', async () => {
    const a = api({ account: view({ waiting: checked() }) });
    await draw(<PartnerAccountPanel entityId="addis" api={a as never} by="Ada O." />);
    for (const said of ['Awash Bank', '0132 0455 1122 4400', '(ETB)', t('tower.pacc.holder.same'), 'Liya M.', t('tower.pacc.step.letter'), t('tower.pacc.step.call'), t('tower.pacc.state.first')]) expect(host.textContent).toContain(said);
    await tap(button(t('tower.pacc.right')));
    await flush();
    expect(a.decidePartnerAccount.mock.calls).toEqual([['addis', { accountId: 'pba_1', right: true, by: 'Ada O.' }]]);
    // The page as it stands after it.
    expect(host.textContent).toContain(t('tower.pacc.state.confirmed'));
    expect(button(t('tower.pacc.right'))).toBeUndefined();
  });

  it('another name on it, or a number somebody else gave too, is said in words', async () => {
    await draw(<PartnerAccountPanel entityId="addis" api={api({ account: view({ waiting: checked({ holder: 'Abebe Bekele', alsoOf: 'Nile Couriers' }) }) }) as never} />);
    expect(host.textContent).toContain('Registered as Addis Courier PLC');
    expect(host.textContent).toContain('Nile Couriers gave this number too');
  });

  it('whoever said so first cannot confirm, and is told who can; a different one can', async () => {
    await draw(<PartnerAccountPanel entityId="addis" api={api({ account: view({ waiting: checked({ firstBy: 'Ada O.', firstAt: '2026-12-21T09:00:00Z', firstMine: true }) }) }) as never} />);
    expect(host.textContent).toContain(t('tower.pacc.firstMine'));
    expect(button(t('tower.pacc.confirm'))).toBeUndefined();
    expect(button(t('tower.pacc.right'))).toBeUndefined();
    render(null, host);
    await draw(<PartnerAccountPanel entityId="addis" api={api({ account: view({ waiting: checked({ firstBy: 'Ruth N.', firstAt: '2026-12-21T09:00:00Z' }) }) }) as never} />);
    expect(button(t('tower.pacc.confirm'))).toBeDefined();
  });

  it('"not right" goes with a reason, which the partner reads', async () => {
    const a = api({ account: view({ waiting: checked() }) });
    await draw(<PartnerAccountPanel entityId="addis" api={a as never} />);
    await tap(button(t('tower.pacc.notRight')));
    // While a reason is written nobody says "right" by a slip.
    expect(button(t('tower.pacc.right'))!.disabled).toBe(true);
    expect(button(t('tower.pacc.sendBack'))!.disabled).toBe(true);
    await type(host.querySelector('#pacc-why-pba_1'), 'The name on the letter is another.');
    await tap(button(t('tower.pacc.sendBack')));
    await flush();
    expect(a.decidePartnerAccount.mock.calls).toEqual([['addis', { accountId: 'pba_1', right: false, reason: 'The name on the letter is another.' }]]);
  });

  it('the letter opens in a tab of its own; a refusal is said and leaves no empty tab', async () => {
    const a = api({ account: view({ waiting: checked() }) });
    await draw(<PartnerAccountPanel entityId="addis" api={a as never} />);
    await tap(button(t('tower.pacc.letter')));
    await flush();
    expect(a.partnerBankLetter).toHaveBeenCalledWith('addis', 'pba_1');
    expect(shown).toHaveLength(1);
    expect(shown[0].href).toMatch(/^blob:/);
    render(null, host);
    const refused = api({ account: view({ waiting: checked() }) }, { partnerBankLetter: async () => ({ error: { code: 'NOT_FOUND', status: 404, title: 'x', detail: 'The letter is gone.', retryable: false } }) });
    await draw(<PartnerAccountPanel entityId="addis" api={refused as never} />);
    await tap(button(t('tower.pacc.letter')));
    await flush();
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('The letter is gone.');
    expect(shown[1].closed).toBe(true);
  });

  it('a new account beside the one in use: both are shown, and which is which', async () => {
    await draw(<PartnerAccountPanel entityId="addis" api={api({ account: view({ waiting: checked({ accountId: 'pba_2', number: '999988887777' }), current: checked({ confirmedAt: '2026-12-01T09:00:00Z' }) }) }) as never} />);
    expect(host.textContent).toContain(t('tower.pacc.checkOther'));
    expect(host.textContent).toContain(t('tower.pacc.inUse'));
    expect([...host.querySelectorAll('[data-account]')].map((e) => e.getAttribute('data-account'))).toEqual(['pba_2', 'pba_1']);
  });
});

describe('its lines', () => {
  const page = (over: Partial<StaffBank> = {}): AccountStaffPage => ({ account: view({ current: checked({ confirmedAt: '2026-12-01T09:00:00Z' }) }), bank: bank(over) });

  it('those nobody explained first, with a question to ask; never an answer for the partner', async () => {
    const a = api(page());
    await draw(<PartnerAccountPanel entityId="addis" api={a as never} by="Ada O." />);
    expect(host.textContent).toContain('1 line is not explained.');
    const open = host.querySelector('[data-line="l1"]')!;
    for (const said of ['Abebe Trading', 'TRF 99120', t('tower.pacc.open')]) expect(open.textContent).toContain(said);
    expect(open.textContent!.replace(/\s/g, ' ')).toMatch(/− ?.*1,800/);
    await tap(button(t('tower.pacc.ask'), open));
    expect(button(t('tower.pacc.askSend'))!.disabled).toBe(true);
    await type(host.querySelector('#pacc-ask-l1'), 'What did you pay here?');
    await tap(button(t('tower.pacc.askSend')));
    await flush();
    expect(a.askPartnerLine.mock.calls).toEqual([['addis', 'l1', { question: 'What did you pay here?', by: 'Ada O.' }]]);
  });

  it('one that was asked says so and is not asked twice', async () => {
    await draw(<PartnerAccountPanel entityId="addis" api={api(page({ open: [line({ asked: { question: 'What is this?', by: 'Ruth N.', at: '2026-12-27T09:00:00Z' } as StaffLine['asked'] })] })) as never} />);
    expect(host.querySelector('[data-line="l1"]')!.textContent).toContain('Asked: “What is this?” · Ruth N.');
    expect(button(t('tower.pacc.ask'))).toBeUndefined();
  });

  it('what our books paid and the account does not show, days between two files, and a file that is late', async () => {
    await draw(
      <PartnerAccountPanel
        entityId="addis"
        api={api(page({ open: [], fileDueSince: '2026-12-27', gaps: [{ after: '2026-12-05', before: '2026-12-13', held: 500, then: 200 }], notSeen: [{ day: '2026-12-16', amount: -350, match: { to: 'payout', reference: 'SBG-PAY-7', name: 'Bole shop' } as never }] })) as never}
      />,
    );
    for (const said of ['1 amount our books paid is not on the account.', 'Paid to Bole shop, SBG-PAY-7', 'Days are missing between', 'The next file is wanted since', t('tower.pacc.allSaid')]) expect(host.textContent).toContain(said);
  });

  it('nothing on the whole page offers to pay or to move money', async () => {
    await draw(<PartnerAccountPanel entityId="addis" api={api(page()) as never} />);
    const words = [...host.querySelectorAll('button')].map((b) => b.textContent!.trim());
    expect(words.filter((w) => /\bpay\b|transfer|\bmove\b/i.test(w))).toEqual([]);
  });
});

describe('no account', () => {
  it('says who gives it and where; sent back says why; a carrier does not have to; a country that asks none shows nothing', async () => {
    const said = async (over: Partial<AccountStaffView>) => {
      if (host) render(null, host);
      await draw(<PartnerAccountPanel entityId="addis" api={api({ account: view({ history: [], ...over }) }) as never} />);
      return host.textContent ?? '';
    };
    expect(await said({})).toContain(t('tower.pacc.none'));
    expect(await said({ turnedDown: { bankName: 'Awash Bank', ends: '4400', at: '2026-12-21T09:00:00Z', reason: 'Another name.' } as AccountStaffView['turnedDown'] })).toContain('“Another name.”');
    expect(await said({ wanted: 'optional' })).toContain(t('tower.pacc.optional'));
    expect(await said({ wanted: 'off' })).toBe('');
  });
});

describe('every partner’s account', () => {
  it('opens by itself when one waits for us; a row says what stands open and opens the partner', async () => {
    const onCompany = vi.fn();
    const items = [row({ entityId: 'nile', name: 'Nile Couriers', country: 'UG', state: 'first' }), row({ open: 2, notSeen: 1 })];
    await draw(<PartnerAccountsFold api={api({ account: view() }, { partnerAccounts: async () => ({ data: { items } }) }) as never} onCompany={onCompany} />);
    expect(host.querySelector('.cfold')!.getAttribute('aria-expanded')).toBe('true');
    const rows = [...host.querySelectorAll('tbody tr')];
    for (const said of ['Nile Couriers', 'Uganda', t('tower.pacc.state.first')]) expect(rows[0].textContent).toContain(said);
    for (const said of ['Awash Bank, ending in 4400', '2 lines not explained.', '1 amount not on the account.']) expect(rows[1].textContent).toContain(said);
    // The whole number is on the partner's own page only.
    expect(host.textContent).not.toContain('0132');
    await tap(button('Nile Couriers'));
    expect(onCompany).toHaveBeenCalledWith('nile');
  });

  it('nothing is drawn with no partner, or where it could not be read', async () => {
    await draw(<PartnerAccountsFold api={api({ account: view() }) as never} onCompany={() => undefined} />);
    expect(host.textContent).toBe('');
    render(null, host);
    await draw(<PartnerAccountsFold api={api({ account: view() }, { partnerAccounts: async () => ({ error: { code: 'X', status: 500, title: 'x', detail: 'x', retryable: true } }) }) as never} onCompany={() => undefined} />);
    expect(host.textContent).toBe('');
  });
});

describe('where a week is paid', () => {
  it('stands above the weeks, for our own staff; a company of ours that reads its own page is not asked', async () => {
    const load = async () => ({ data: { statements: [{ statementId: 'pst_due', sellerName: 'SeeBuyGet Nederland', weekStart: '2026-12-13', weekEnd: '2026-12-19', amount: 40, currency: 'EUR', steps: 3, closed: true }], unpaid: { EUR: 40 } } });
    const open = async () => {
      const fold = host.querySelector('.cfold');
      if (fold?.getAttribute('aria-expanded') !== 'true') await tap(fold);
      return host.textContent ?? '';
    };
    await draw(<PartnerStatementsFold entityId="addis" load={load as never} paid={vi.fn() as never} account={async () => ({ data: { account: view({ current: checked() }) } }) as never} />);
    expect(await open()).toContain('0132 0455 1122 4400');
    render(null, host);
    await draw(<PartnerStatementsFold entityId="addis" load={load as never} paid={vi.fn() as never} />);
    expect(await open()).not.toContain('Awash');
  });

  it('is wired: a partner’s own page and the list of companies, both for whoever keeps the money', () => {
    const src = (f: string) => readFileSync(join('src/apps/tower/screens', f), 'utf8');
    expect(src('CompanyHappeningScreen.tsx')).toMatch(/staff && keepsMoney && client && company\.kind === 'partner' \? <PartnerAccountPanel/);
    expect(src('CompaniesScreen.tsx')).toMatch(/isOperator && holds\(state\.who\?\.roles, 'money'\) \? <PartnerAccountsFold/);
    expect(src('MoneyScreen.tsx')).toMatch(/account=\{isOperator \? \(id\) => client\.api\.partnerBank\(id\) : undefined\}/);
  });
});
