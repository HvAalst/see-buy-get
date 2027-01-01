// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { AccountChecked } from './partnerAccounts';
import type { MoneyStep, PayAccount } from './partnerMoneySteps';
import { PartnerMoneyPanel, PartnerMoneySteps } from './screens/PartnerMoneySteps';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-01 — A PARTNER'S BANK ACCOUNT AND ITS PAYMENT KEY, TAPPED THROUGH (PartnerMoneySteps.tsx; the owner: "continue with partner bank
 * account and payment key"). A small server that keeps one partner, and three people: its own, and two of us. Each act is seen in what comes
 * back to the others. What walking it found is held here: an account said to be right with its letter unopened, a key that opens an account
 * nobody checked, a test key taken for a live one, and a key that nobody knew was waiting.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const NAME = 'Sofia Parcels';

describe('a partner’s account and its key, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let calls: Array<[string, ...unknown[]]>;
  let waiting: (AccountChecked & { first?: string }) | null;
  let current: AccountChecked | null;
  let contacts: string[];
  let staff: string[];
  let key: { ends: string; by: string; test: boolean; same: 'yes' | 'no'; liveBy?: string } | null;
  let next: { ends: string; by: string; same: 'yes' | 'no' } | null;
  let pay: Partial<PayAccount>;
  let legalName: string | undefined;
  let owed: number;
  let holds: number | null;
  let joined: number;
  let refuse: Record<string, string>;
  let wanted: 'needed' | 'optional';
  let actions: TowerActions;
  let onLeave: ReturnType<typeof vi.fn>;

  const no = (detail: string) => ({ error: { code: 'INVALID_STATE', status: 409, detail, message: detail } });
  const account = (over: Partial<AccountChecked> = {}): AccountChecked => ({ accountId: 'pba_1', bankName: 'Revolut Business', holder: 'Sofia Parcels OOD', ends: '5678', currency: 'EUR', givenAt: '2027-01-01T08:00:00Z', givenBy: 'Ivana D.', number: 'BG80BNBG96611020345678', documentId: 'doc_1', ...over });
  const opened = (k: { ends: string; by: string; same: 'yes' | 'no' }) => ({ opensHolder: 'Sofia Parcels OOD', opensEnds: k.same === 'yes' ? '5678' : '9999', opensSame: k.same });

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    calls = [];
    waiting = null;
    current = null;
    contacts = [];
    staff = [AMINA, BRIAN];
    key = null;
    next = null;
    pay = {};
    legalName = 'Sofia Parcels OOD';
    owed = 0;
    holds = 100;
    joined = 1;
    refuse = {};
    wanted = 'needed';
    onLeave = vi.fn();
    vi.stubGlobal('open', () => ({ closed: false, close: () => undefined, location: { href: '' } }));
    window.open = globalThis.open;
    const act1 = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse[name]) return no(refuse[name]);
      return (does(...(args as never[])) as object | undefined) ?? { data: {} };
    };
    const answers: Record<string, unknown> = {
      partnerBank: async () => ({
        data: {
          account: {
            entityId: 'sofia', name: NAME, country: 'BG', legalName, wanted, currency: 'EUR', history: [],
            ...(waiting ? { waiting: { ...waiting, ...(waiting.first ? { firstBy: waiting.first, firstAt: '2027-01-01T09:00:00Z', firstMine: waiting.first === me, bothContacts: waiting.first !== me && contacts.includes(me) && contacts.includes(waiting.first) } : {}) } } : {}),
            ...(current ? { current } : {}),
          },
          colleagues: staff.filter((n) => n !== me).map((name) => ({ name, contact: contacts.includes(name) })),
          readerIsContact: contacts.includes(me),
        },
      }),
      partnerPaymentAccount: async () => ({
        data: {
          account: {
            provider: 'stand-in', test: true, currency: 'EUR', ready: [], feeOwed: 0, payoutProvider: 'revolut', paysTo: 'bank', payoutTest: !key?.liveBy, payoutBalance: 0, collectProvider: 'mollie', collect: { connected: false },
            ...(key ? { keyEnds: key.ends, keyTest: key.test, keyBy: key.by, keyAt: '2027-01-01T10:00:00Z', keyFrom: 'partner', keyMine: key.by === me, ...opened(key), ...(key.liveBy ? { liveBy: key.liveBy, liveAt: '2027-01-01T11:00:00Z' } : {}) } : {}),
            ...(holds != null && (next || (key && !key.test && !key.liveBy)) ? { waitingHolds: holds } : {}),
            ...(next ? { next: { ends: next.ends, by: next.by, at: '2027-01-01T12:00:00Z', from: 'partner', mine: next.by === me, ...opened(next) } } : {}),
            ...pay,
          },
          payments: [],
        },
      }),
      partnerMembers: async () => ({ data: { joined, items: [] } }),
      partnerPayouts: async () => ({ data: { currency: 'EUR', waiting: owed ? 1 : 0, waitingAmount: owed, shortAmount: 0, paidAmount: 0, rows: [] } }),
      partnerBankLetter: act1('letter', () => ({ data: new Blob(['x'], { type: 'application/pdf' }) })),
      decidePartnerAccount: act1('decide', (_id: string, b: { right: boolean }) => {
        if (!b.right) waiting = null;
        else if (!waiting!.first) waiting = { ...waiting!, first: me };
        else {
          current = { ...waiting!, confirmedAt: '2027-01-01T09:30:00Z' };
          waiting = null;
        }
      }),
      setPartnerPayoutKey: act1('putKey', (_id: string, k: string, test: boolean) => {
        if (key?.liveBy) next = { ends: k.slice(-4), by: me, same: 'yes' };
        else key = { ends: k.slice(-4), by: me, test, same: 'yes' };
      }),
      takePartnerPayoutKey: act1('takeKey', (_id: string, onlyNext?: boolean) => {
        if (!onlyNext) key = null;
        next = null;
      }),
      switchPartnerPayoutLive: act1('live', () => {
        key = next ? { ...next, test: false, liveBy: me } : { ...key!, liveBy: me };
        next = null;
      }),
      setPartnerFee: act1('fee', (_id: string, feePct: number) => void (pay = { ...pay, feePct, feeSetBy: me, feeSetAt: '2027-01-01T12:00:00Z' })),
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, enterCompany: vi.fn(async () => undefined) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const stateOf = () => ({ who: { mode: 'operator', name: me, named: true, roles: ['money'] }, catalogue: [{ code: 'BG', name: 'Bulgaria' }], entities: [{ entityId: 'sofia', name: NAME, kind: 'partner', jurisdiction: 'BG' }], entityId: 'sofia' }) as unknown as TowerState;
  const open = async (who = AMINA, openAt?: MoneyStep) => {
    me = who;
    await act(async () => render(null, host));
    await act(async () => render(<PartnerMoneySteps state={stateOf()} actions={actions} entityId="sofia" openAt={openAt} onLeave={onLeave} />, host));
    await settle();
  };
  const button = (words: string) => withText(host, 'button', words) as HTMLButtonElement | undefined;
  const press = async (words: string) => {
    await tap(button(words));
    await settle();
  };
  const tick = async (id: string) => {
    await act(async () => {
      const box = host.querySelector(`#${id}`) as HTMLInputElement;
      if (box.disabled) return;
      box.checked = !box.checked;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const type = async (id: string, words: string) => {
    await act(async () => {
      const el = host.querySelector(`#${id}`) as HTMLInputElement;
      el.value = words;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const choose = async (name: string) => {
    await tap([...host.querySelectorAll('[role="radio"]')].find((b) => b.textContent!.includes(name)));
    await settle();
  };
  const here = () => host.querySelector('[aria-current="step"] .twr-steps__name')?.textContent;
  const said = () => host.textContent ?? '';
  const made = (name: string) => calls.filter(([n]) => n === name);

  it('nobody gave an account: what its people do stands line by line, and where nobody there can sign in, that comes first', async () => {
    await open();
    expect(here()).toBe(t('tower.pm.given'));
    for (const k of ['tower.pm.given.1', 'tower.pm.given.2', 'tower.pm.given.3'] as const) expect(said()).toContain(t(k));
    // Said before it opens one: the key pays only from an account there.
    expect(said()).toContain(t('tower.pm.given.at', { provider: 'Revolut Business' }));
    expect(button(t('tower.nav.copeople'))).toBeUndefined();
    joined = 0;
    await open();
    await press(t('tower.nav.copeople'));
    expect(actions.enterCompany).toHaveBeenCalledWith('sofia', 'copeople');
  });

  it('it is not said to be right before its letter was opened, compared, and the company called; then a colleague confirms it', async () => {
    waiting = account();
    await open();
    expect(here()).toBe(t('tower.pm.check'));
    expect(said()).toContain('BG80 BNBG 9661 1020 3456 78');
    const right = () => button(t('tower.pacc.right'))!;
    expect(right().disabled).toBe(true);
    // Not even a tick before the letter was opened.
    await tick('pm-same');
    await tick('pm-called');
    expect(right().disabled).toBe(true);
    await press(t('tower.pacc.letter'));
    expect(made('letter')).toEqual([['letter', 'sofia', 'pba_1']]);
    expect(right().disabled).toBe(true);
    await tick('pm-same');
    expect(right().disabled).toBe(false);
    expect(said()).toContain(t('tower.pm.check.b.told', { names: BRIAN }));
    await press(t('tower.pacc.right'));
    expect(made('decide')).toEqual([['decide', 'sofia', { accountId: 'pba_1', right: true, by: AMINA }]]);
    // The first is told that a colleague goes on, and has no button to do it.
    expect(here()).toBe(t('tower.pacc.state.second'));
    expect(said()).toContain(t('tower.pm.second.mine'));
    expect(button(t('tower.pacc.confirm'))).toBeUndefined();

    await open(BRIAN);
    expect(here()).toBe(t('tower.pacc.state.second'));
    expect(button(t('tower.pacc.confirm'))!.disabled).toBe(true);
    await press(t('tower.pacc.letter'));
    await tick('pm-same');
    await press(t('tower.pacc.confirm'));
    expect(current?.confirmedAt).toBeDefined();
    expect(said()).toContain(t('tower.pm.second.said'));
  });

  it('a letter that could not be opened ticks nothing', async () => {
    waiting = account();
    refuse = { letter: 'The letter is gone.' };
    await open();
    await press(t('tower.pacc.letter'));
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('The letter is gone.');
    expect((host.querySelector('#pm-same') as HTMLInputElement).disabled).toBe(true);
  });

  it('sent back with a reason the company reads; while it is written nobody says "right" by a slip', async () => {
    waiting = account();
    await open();
    await press(t('tower.pacc.letter'));
    await tick('pm-same');
    await tick('pm-called');
    await press(t('tower.pacc.notRight'));
    expect(button(t('tower.pacc.right'))!.disabled).toBe(true);
    expect(button(t('tower.pacc.sendBack'))!.disabled).toBe(true);
    await type('pm-why', 'The name on the letter is another.');
    await press(t('tower.pacc.sendBack'));
    expect(made('decide')).toEqual([['decide', 'sofia', { accountId: 'pba_1', right: false, reason: 'The name on the letter is another.', by: AMINA }]]);
    expect(said()).toContain(t('tower.pm.sentBack', { company: NAME }));
  });

  it('what cannot be finished is said before the first part is done: nobody else keeps the money, both are its contacts, no registered name, another bank', async () => {
    waiting = account({ bankName: 'DSK Bank' });
    staff = [AMINA];
    legalName = undefined;
    await open();
    expect(said()).toContain(t('tower.pm.nobody'));
    expect(said()).toContain(t('tower.pm.noName', { company: NAME }));
    expect(said()).toContain(t('tower.pm.check.elsewhere', { provider: 'Revolut Business' }));
    await press(t('tower.nav.company'));
    expect(actions.enterCompany).toHaveBeenCalledWith('sofia', 'company');
    // One of its contacts is not told that the other contact can do the second part.
    staff = [AMINA, BRIAN];
    contacts = [AMINA, BRIAN];
    await open();
    expect(said()).toContain(t('tower.pm.nobody'));
    waiting = { ...account(), first: AMINA };
    await open(BRIAN, 'second');
    expect(said()).toContain(t('tower.pm.second.contacts', { who: AMINA, company: NAME }));
    expect(button(t('tower.pacc.confirm'))).toBeUndefined();
  });

  it('its own people put the key in, or it is typed here: live or test is chosen and never presumed; a refused key is wiped from the field', async () => {
    current = account({ confirmedAt: '2027-01-01T09:00:00Z' });
    await open(AMINA, 'key');
    expect(host.querySelector('#pm-key')).toBeNull();
    await choose(t('tower.pm.key.them'));
    for (const k of ['tower.pm.key.2', 'tower.pm.key.3'] as const) expect(said()).toContain(t(k));
    expect(host.querySelector('#pm-key')).toBeNull();
    await choose(t('tower.pm.key.us'));
    // No field before it is said which key it is.
    expect(host.querySelector('#pm-key')).toBeNull();
    await choose(t('tower.pm.key.live'));
    expect((host.querySelector('#pm-key') as HTMLInputElement).type).toBe('password');
    await type('pm-key', 'short');
    expect(button(t('tower.partner.pay.keySave'))!.disabled).toBe(true);
    refuse = { putKey: 'The provider does not know this key.' };
    await type('pm-key', 'practice-key-of-sofia-0001');
    await press(t('tower.partner.pay.keySave'));
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('The provider does not know this key.');
    expect((host.querySelector('#pm-key') as HTMLInputElement).value).toBe('');
    refuse = {};
    await type('pm-key', ' practice-key-of-sofia-0001 ');
    await press(t('tower.partner.pay.keySave'));
    expect(made('putKey')[1]).toEqual(['putKey', 'sofia', 'practice-key-of-sofia-0001', false]);
    // Whoever put it in is told that a colleague goes on.
    expect(here()).toBe(t('tower.pm.live'));
    expect(said()).toContain(t('tower.pm.live.mine'));
    expect(button(t('tower.pm.live.go'))).toBeUndefined();
    expect(said()).not.toContain('practice-key');
  });

  it('a test key kept: said what it is for, and the form is closed instead of asking for it again', async () => {
    current = account({ confirmedAt: '2027-01-01T09:00:00Z' });
    await open(AMINA, 'key');
    await choose(t('tower.pm.key.us'));
    await choose(t('tower.pm.key.test'));
    await type('pm-key', 'practice-key-of-sofia-0001');
    await press(t('tower.partner.pay.keySave'));
    expect(made('putKey')).toEqual([['putKey', 'sofia', 'practice-key-of-sofia-0001', true]]);
    expect(here()).toBe(t('tower.pm.key'));
    expect(said()).toContain(t('tower.pm.key.saidTest'));
    expect(said()).toContain(t('tower.pm.key.isTest'));
    expect(host.querySelector('#pm-key')).toBeNull();
  });

  it('a second person switches real money on, and sees what it opens and what waits; a test key is never switched on', async () => {
    current = account({ confirmedAt: '2027-01-01T09:00:00Z' });
    key = { ends: '0001', by: 'Ivana D.', test: false, same: 'yes' };
    owed = 140;
    await open(BRIAN);
    expect(here()).toBe(t('tower.pm.live'));
    expect(said()).toContain(t('tower.pm.opens.yes'));
    // More is owed than the account of this key holds: what the stand-in holds meanwhile is never said of it.
    expect(said()).toMatch(/holds [^ ]*100[^ ]*, and [^ ]*140[^ ]* waits to be paid\. What does not fit waits/);
    await press(t('tower.pm.live.go'));
    expect(made('live')).toEqual([['live', 'sofia']]);
    expect(said()).toContain(t('tower.pm.live.said'));
    key = { ends: '0001', by: 'Ivana D.', test: true, same: 'yes' };
    await open(BRIAN, 'live');
    expect(said()).toContain(t('tower.pm.live.test'));
    expect(button(t('tower.pm.live.go'))).toBeUndefined();
  });

  it('a newer key that opens an account nobody checked: said, ticked as meant before it goes on; one the provider no longer answers is said too', async () => {
    current = account({ confirmedAt: '2027-01-01T09:00:00Z' });
    key = { ends: '0001', by: 'Ivana D.', test: false, same: 'yes', liveBy: AMINA };
    next = { ends: '0002', by: 'Ivana D.', same: 'no' };
    await open(BRIAN);
    expect(said()).toContain(t('tower.pm.live.other', { company: NAME }));
    expect(said()).toMatch(/The account holds [^ ]*100/);
    holds = null;
    await open(BRIAN);
    expect(said()).toContain(t('tower.pm.live.silent', { provider: 'Revolut Business' }));
    expect(said()).not.toContain('The account holds');
    expect(button(t('tower.pm.live.go'))!.disabled).toBe(true);
    // The newer one alone can be taken away, while the other pays on.
    await press(t('tower.pm.key.takeNext'));
    expect(said()).toContain(t('tower.pm.take.b.whatIdle', { company: NAME }));
    await press(t('tower.pm.key.takeNext'));
    expect(made('takeKey')).toEqual([['takeKey', 'sofia', true]]);
    // The payments did not stop, and that is said.
    expect(said()).toContain(t('tower.pm.key.takenNext'));
    next = { ends: '0002', by: 'Ivana D.', same: 'no' };
    await open(BRIAN);
    await tick('pm-meant');
    await press(t('tower.pm.live.go'));
    expect(key).toMatchObject({ ends: '0002', liveBy: BRIAN });
    expect(next).toBeNull();
  });

  it('a key taken away: what stops is said first, and it takes a second press', async () => {
    key = { ends: '0001', by: 'Ivana D.', test: false, same: 'yes', liveBy: AMINA };
    current = account();
    await open(BRIAN, 'key');
    await press(t('tower.pm.key.take'));
    expect(made('takeKey')).toEqual([]);
    expect(said()).toContain(t('tower.pm.take.b.what', { company: NAME }));
    await press(t('tower.pm.key.take'));
    expect(made('takeKey')).toEqual([['takeKey', 'sofia', undefined]]);
    expect(said()).toContain(t('tower.pm.key.taken'));
  });

  it('our fee: what a percentage comes to is said before it is set', async () => {
    await open(AMINA, 'fee');
    expect(said()).toContain(t('tower.pm.fee.b.empty'));
    await type('pm-fee', '2.5');
    expect(said()).toMatch(/2\.5% of every payment into its account: [^ ]*2\.5/);
    await press(t('tower.partner.pay.feeSave'));
    expect(made('fee')).toEqual([['fee', 'sofia', 2.5]]);
    await press(t('tower.pm.toMoney'));
    expect(onLeave).toHaveBeenCalled();
    expect(actions.enterCompany).toHaveBeenCalledWith('sofia', 'money');
  });

  it('no provider in its country, no Mollie on our own server, or its own trips: said, and nobody is sent to a button that is not there', async () => {
    pay = { payoutProvider: undefined, collectProvider: undefined, collect: undefined, testCounts: false };
    for (const at of ['counters', 'key', 'live'] as const) {
      await open(AMINA, at);
      expect(said(), at).toContain(t('tower.pm.noProvider', { country: 'Bulgaria' }));
      expect(said(), at).toContain(t('tower.pm.noProvider.open'));
    }
    pay = { collect: { connected: false, off: true } as PayAccount['collect'] };
    await open(AMINA, 'counters');
    expect(said()).toContain(t('tower.pm.counters.off', { provider: 'Mollie' }));
    expect(said()).not.toContain(t('tower.pm.counters.1'));
    pay = {};
    wanted = 'optional';
    await open(AMINA, 'key');
    expect(said()).toContain(t('tower.pm.trips', { company: NAME }));
  });

  it('the way in says whose turn it is, and nothing to whoever the server does not answer', async () => {
    const api = (actions.client() as unknown as { api: never }).api;
    const onGo = vi.fn();
    const draw = async (who: string) => {
      me = who;
      await act(async () => render(null, host));
      await act(async () => render(<PartnerMoneyPanel api={api} entityId="sofia" onGo={onGo} />, host));
      await settle();
    };
    waiting = { ...account(), first: AMINA };
    await draw(BRIAN);
    expect(said()).toContain(t('tower.pm.said.yours', { at: 3, total: 7, name: t('tower.pacc.state.second') }));
    await press(t('tower.zp.goOn'));
    expect(onGo).toHaveBeenCalled();
    waiting = null;
    await draw(AMINA);
    expect(said()).toContain(t('tower.pm.said.waits', { at: 1, total: 7, name: t('tower.pm.given') }));
    await act(async () => render(null, host));
    await act(async () => render(<PartnerMoneyPanel api={{ partnerBank: async () => no('Not yours'), partnerPaymentAccount: async () => no('Not yours') } as never} entityId="sofia" onGo={onGo} />, host));
    await settle();
    expect(said()).toBe('');
  });

  it('is wired: the partner’s own page, its Money page, and nowhere else a form for its account, its key or our fee', () => {
    const src = (f: string) => readFileSync(join('src/apps/tower', f), 'utf8');
    expect(src('app.tsx')).toMatch(/<PartnerMoneySteps /);
    expect(src('screens/CompanyHappeningScreen.tsx')).toMatch(/<PartnerMoneyPanel /);
    expect(src('screens/MoneyScreen.tsx')).toMatch(/<PartnerMoneyPanel /);
    for (const f of ['screens/PartnerAccounts.tsx', 'screens/PartnerPaymentFold.tsx', 'screens/MoneyScreen.tsx']) expect(src(f), f).not.toMatch(/decidePartnerAccount|setPartnerPayoutKey|switchPartnerPayoutLive|setPartnerFee/);
  });
});
