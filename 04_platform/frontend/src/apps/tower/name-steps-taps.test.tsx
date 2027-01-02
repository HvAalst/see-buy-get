// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { pastLink, tap, withText } from '../../shared/taps';
import { NameSteps, UnnamedPanel } from './screens/NameSteps';
import { keepName, takeNamingAsk, type HandList, type HandPayee, type HandRow, type HandSheet } from './nameSteps';
import { amount } from './queues';
import { stampDay } from './stamp';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-01 — A PAYMENT WITHOUT A NAME, TAPPED THROUGH (NameSteps.tsx; the owner: "recommend the next console steps to guard" … "Build them").
 * Held here: whoever looks sees only how the number on the receipt begins, what they read out is held against it by the server, one of us
 * credits a small sum and two a large one or one on our word, money that is nobody's goes back, and typed words outlive a refusal.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const AT = '2027-01-01T08:00:00.000Z';
const WHY = 'The owner showed the message of the payment on the phone.';
const amani = (over: Partial<HandPayee> = {}): HandPayee => ({ kind: 'agent', id: 'did:amani', name: 'Duka la Amani', line: 'Kibera', country: 'KE', twoAbove: 13000, callHeld: true, ...over });
const asked = (over: Partial<HandPayee> = {}) => amani({ fundingId: 'fnd_1', askedAmount: 2000, askedAt: AT, askedReference: 'KTR4Q', signsApart: 1, sameSum: true, ...over });
const sheet = (over: Partial<HandSheet> = {}): HandSheet => ({ id: 'pay_1', kind: 'unnamed', amount: 2000, currency: 'KES', at: AT, from: 'JANE W', reference: 'KTR40', because: 'unknownReference', through: 'mpesa', receiptStarts: 'QX1', likely: [asked()], seconds: [BRIAN], ...over });
const row = (over: Partial<HandRow> = {}): HandRow => ({ id: 'pay_1', kind: 'unnamed', amount: 2000, currency: 'KES', state: 'waits', to: asked(), proof: 'word', because: ['word'], why: WHY, by: AMINA, at: AT, yours: false, ...over });

describe('a payment without a name, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let s: HandSheet;
  let list: HandList;
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  let actions: TowerActions;
  let onLeave: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    s = sheet();
    list = { items: [], waits: [], past: [], typed: [] };
    calls = [];
    refuse = null;
    onLeave = vi.fn();
    takeNamingAsk();
    const said = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse) return { data: null, error: { code: 'INVALID_STATE', status: 400, detail: refuse, message: refuse } };
      return { data: does(...(args as never[])), error: null };
    };
    const api = {
      handCredit: async () => ({ data: s, error: null }),
      handCredits: async () => ({ data: list, error: null }),
      findWhoPaid: said('find', (_id: string, q: string) => ({ items: 'duka la njeri'.includes(q.toLowerCase()) ? [amani({ id: 'did:njeri', name: 'Duka la Njeri', stopped: true })] : [] })),
      reachWhoPaid: said('reach', () => ({ held: true, phone: '+254700000009' })),
      sameReceipt: said('receipt', (_id: string, typed: string) => ({ same: typed === 'QX1ABCDEFG' })),
      nameIt: said('name', (_id: string, b: { proof: string }) => (b.proof === 'word' || s.amount > 13000 ? { state: 'waits' } : { state: 'credited', row: row({ state: 'credited' }) })),
      paymentWentBack: said('back', () => ({ state: 'waits' })),
      nameSecond: said('second', () => ({ state: 'credited', row: row({ state: 'credited' }) })),
      nameNot: said('not', () => ({ state: 'again' })),
      takeNameBack: said('takeBack', () => ({ state: 'again' })),
      typedPictureBlob: said('picture', () => new Blob(['x'])),
      notOnStatement: said('notThere', () => ({ told: true })),
    };
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(async () => undefined) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    for (const who of [AMINA, BRIAN]) keepName(who, 'pay_1', null);
  });
  const state = () => ({ catalogue: null, readAt: 1, funding: null, who: { name: me, mode: 'operator', roles: ['money'] } }) as unknown as TowerState;
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const draw = async () => {
    await act(async () => render(<NameSteps state={state()} actions={actions} id="pay_1" onLeave={onLeave} />, host));
    await settle();
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const press = async (b: Element | null | undefined) => {
    await tap(b as HTMLElement);
    await settle();
  };
  const choose = (said: string) => press([...host.querySelectorAll('[role="radio"]')].find((x) => (x.textContent ?? '').includes(said)));
  const type = async (css: string, value: string) => {
    const el = host.querySelector(css) as HTMLInputElement | HTMLTextAreaElement | null;
    if (!el) throw new Error(`no ${css}`);
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
  };
  const next = () => press(button('common.next'));
  const sent = (name: string) => calls.find(([x]) => x === name);

  it('whoever paid reads out the number on the receipt: the same, and one of us credits it. Only how it begins stands here', async () => {
    await draw();
    expect(text()).toContain('QX1…');
    expect(text()).toContain(t('tower.nm.came.hidden'));
    expect(text()).toContain(t('tower.nm.why.unknownReference'));
    await next();
    expect(button('common.next')!.disabled).toBe(true);
    expect(text()).toContain(t('tower.nm.p.apart', { n: 1 }));
    await choose('Duka la Amani');
    await next();
    await choose(t('tower.nm.how.receipt'));
    await type('#nm-receipt', 'QX1');
    expect(sent('receipt')).toBeUndefined();
    await type('#nm-receipt', 'QX1ZZZZ');
    expect(host.querySelector('[data-receipt="other"]')).not.toBeNull();
    expect(button('common.next')!.disabled).toBe(true);
    await type('#nm-receipt', 'QX1ABCDEFG');
    expect(host.querySelector('[data-receipt="same"]')).not.toBeNull();
    await next();
    expect(text()).toContain(t('tower.nm.b.one', { above: amount(13000, 'KES') }));
    expect(text()).toContain(t('tower.nm.b.asked', { amount: amount(2000, 'KES'), name: 'Duka la Amani' }));
    await press(button('tower.nm.do.credit'));
    expect(sent('name')).toEqual(['name', 'pay_1', { kind: 'agent', payee: 'did:amani', fundingId: 'fnd_1', proof: 'receipt', receipt: 'QX1ABCDEFG', by: AMINA }]);
    expect(text()).toContain(t('tower.nm.done.credited', { amount: amount(2000, 'KES'), name: 'Duka la Amani' }));
    await press(button('common.done'));
    expect(onLeave).toHaveBeenCalled();
  });

  it('the number of the shop is asked when it is pressed, and the payment says itself only what nearly fits', async () => {
    await draw();
    await next();
    await choose('Duka la Amani');
    await next();
    expect(text()).toContain(t('tower.nm.how.near.is', { n: 1 }));
    await choose(t('tower.nm.how.receipt'));
    expect(sent('reach')).toBeUndefined();
    await press(button('tower.st.call.shop'));
    expect(sent('reach')).toEqual(['reach', 'pay_1', 'did:amani']);
    expect((host.querySelector('a[href^="tel:"]') as HTMLAnchorElement).getAttribute('href')).toBe('tel:+254700000009');
    expect(text()).not.toContain('700000009');
  });

  it('somebody found by name, known in another way: a second person is asked, and what was typed outlives a refusal', async () => {
    await draw();
    await next();
    await type('#nm-find', 'n');
    expect(sent('find')).toBeUndefined();
    await type('#nm-find', 'njeri');
    expect(text()).toContain(t('tower.nm.p.stopped'));
    await choose('Duka la Njeri');
    await next();
    // Nothing of the payment points at them: that answer is not there.
    expect(text()).not.toContain(t('tower.nm.how.near'));
    await choose(t('tower.nm.how.word'));
    await type('#nm-why', 'too short');
    expect(button('common.next')!.disabled).toBe(true);
    await type('#nm-why', WHY);
    await next();
    expect(text()).toContain(t('tower.nm.decide.word'));
    expect(text()).toContain(t('tower.jn.b.oneOf', { names: BRIAN }));
    expect(button('tower.nm.do.credit')).toBeUndefined();
    refuse = 'The server is busy.';
    await press(button('tower.jn.do.second'));
    expect(text()).toContain('The server is busy.');
    refuse = null;
    await press(button('tower.jn.do.second'));
    expect(calls.filter(([x]) => x === 'name')[1]).toEqual(['name', 'pay_1', { kind: 'agent', payee: 'did:njeri', proof: 'word', why: WHY, by: AMINA }]);
    expect(text()).toContain(t('tower.nm.done.waits'));
  });

  it('a large sum asks a second person, and where nobody can be it, nothing can be pressed', async () => {
    s = sheet({ amount: 20000, seconds: [], likely: [asked({ signsApart: 1 })] });
    await draw();
    await next();
    await choose('Duka la Amani');
    await next();
    await choose(t('tower.nm.how.near'));
    await next();
    expect(text()).toContain(t('tower.nm.decide.sum', { above: amount(13000, 'KES') }));
    expect(text()).toContain(t('tower.nm.noSecond'));
    expect([button('tower.jn.do.second'), button('tower.nm.do.credit')]).toEqual([undefined, undefined]);
  });

  it('nobody of ours: it is sent back at the provider first, and its receipt and why are written here', async () => {
    await draw();
    await next();
    await choose(t('tower.nm.nobody'));
    await next();
    expect(text()).toContain(t('tower.nm.back.lede'));
    await type('#nm-sent', 'RT99X');
    await type('#nm-why', WHY);
    await next();
    expect(text()).toContain(t('tower.nm.decide.back'));
    await press(button('tower.jn.do.second'));
    expect(sent('back')).toEqual(['back', 'pay_1', { receipt: 'RT99X', why: WHY, by: AMINA }]);
  });

  it('the second person reads what was found, looks at it, and says yes; the first can only take the question back', async () => {
    me = BRIAN;
    s = sheet({ likely: [], ask: row() });
    await draw();
    expect(text()).toContain(t('tower.nm.asked', { by: AMINA, day: stampDay(AT) }));
    expect(text()).toContain(WHY);
    expect(button('tower.nm.do.credit')).toBeUndefined();
    await act(async () => (host.querySelector('#nm-looked') as HTMLInputElement).click());
    await press(button('tower.nm.do.credit'));
    expect(sent('second')).toEqual(['second', 'pay_1', { at: AT, by: BRIAN }]);

    await act(async () => render(null, host));
    me = AMINA;
    s = sheet({ likely: [], ask: row({ yours: true }) });
    await draw();
    expect(text()).toContain(t('tower.nm.yours', { names: BRIAN }));
    expect([host.querySelector('#nm-looked'), button('tower.nm.do.not')]).toEqual([null, undefined]);
    await press(button('tower.nm.do.askNoMore'));
    await type('#nm-no', 'It was the shop next door after all.');
    await press(button('tower.nm.do.again'));
    expect(sent('not')).toEqual(['not', 'pay_1', { at: AT, reason: 'It was the shop next door after all.', by: AMINA }]);
    expect(text()).toContain(t('tower.nm.done.again'));
  });

  it('one read on a statement: the second person finds its receipt there', async () => {
    me = BRIAN;
    s = { id: 'pay_1', kind: 'statement', amount: 20000, currency: 'KES', at: AT, because: 'nothing', likely: [], seconds: [], ask: row({ kind: 'statement', amount: 20000, proof: 'receipt', because: ['sum'], receipt: 'BANK-77', why: undefined }) };
    await draw();
    expect(text()).toContain(t('tower.nm.looked.in', { receipt: 'BANK-77', amount: amount(20000, 'KES') }));
    expect(text()).not.toContain(t('tower.nm.f.reference'));
    expect(text()).toContain(t('tower.nm.proof.statement'));
  });

  it('one credited to the wrong shop is taken back, with why', async () => {
    s = sheet({ likely: [], decided: row({ state: 'credited', second: BRIAN, decidedAt: AT }) });
    await draw();
    await press(button('tower.nm.do.takeBack'));
    await type('#nm-back', 'The shop next door had paid it.');
    expect(text()).toContain(t('tower.nm.tb.what', { amount: amount(2000, 'KES'), name: 'Duka la Amani' }));
    await press(withText(host.querySelector('.twr-before')!, 'button', t('tower.nm.do.takeBack')));
    expect(sent('takeBack')).toEqual(['takeBack', 'pay_1', { reason: 'The shop next door had paid it.', by: AMINA }]);
  });

  it('on the page of money: one button a row, what waits for a second person, and what was named behind its link', async () => {
    list = {
      items: [
        { id: 'pay_1', amount: 2000, currency: 'KES', at: AT, from: 'JANE W', reference: 'KTR40', because: 'unknownReference' },
        { id: 'pay_2', amount: 500, currency: 'KES', at: AT, because: 'noReference', waits: true },
      ],
      waits: [row({ id: 'pay_2', amount: 500 })],
      past: [row({ id: 'pay_3', state: 'credited', decidedAt: AT, second: BRIAN })],
      typed: [],
    };
    await act(async () => render(<UnnamedPanel state={state()} actions={actions} />, host));
    await settle();
    expect([...host.querySelectorAll('[data-open]')].map((x) => x.getAttribute('data-open'))).toEqual(['pay_1']);
    await press(host.querySelector('[data-open="pay_1"]'));
    expect(takeNamingAsk()).toBe('pay_1');
    await press(host.querySelector('[data-wait="pay_2"]'));
    expect(takeNamingAsk()).toBe('pay_2');
    expect(host.querySelector('[data-back="pay_3"]')).toBeNull();
    await press(pastLink(host, t('tower.nm.past')));
    await press(document.querySelector('[data-back="pay_3"]'));
    expect(takeNamingAsk()).toBe('pay_3');
  });

  it('the page of a company in another country leaves it out', async () => {
    list = { items: [{ id: 'pay_1', amount: 2000, currency: 'KES', at: AT, because: 'noReference' }], waits: [], past: [], typed: [] };
    const ke = { entityId: 'sbg-ke', name: 'SeeBuyGet Kenya', kind: 'sister' as const, currency: 'KES' };
    const et = { entityId: 'sbg-et', name: 'SeeBuyGet Ethiopia', kind: 'sister' as const, currency: 'ETB' };
    const at = async (company: typeof ke) => {
      await act(async () => render(<UnnamedPanel state={{ ...state(), entities: [ke, et] }} actions={actions} company={company} />, host));
      await settle();
      return host.querySelectorAll('[data-open]').length;
    };
    expect([await at(ke), await at(et)]).toEqual([1, 0]);
  });

  it('they typed its number in their own app: they stand first, how we know is chosen, and one of us credits it', async () => {
    s = sheet({ likely: [amani({ typedAt: AT })] });
    await draw();
    await next();
    expect(text()).toContain(t('tower.nm.p.typed', { day: stampDay(AT) }));
    await choose('Duka la Amani');
    await next();
    expect(host.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toContain(t('tower.nm.how.own'));
    await next();
    await press(button('tower.nm.do.credit'));
    expect(sent('name')).toEqual(['name', 'pay_1', { kind: 'agent', payee: 'did:amani', proof: 'own', by: AMINA }]);
  });

  it('a shop found its own: who it was says so. A number nobody paid with opens the statement, at what they asked to pay', async () => {
    const open = vi.fn();
    list = {
      items: [{ id: 'pay_1', amount: 2000, currency: 'KES', at: AT, because: 'noReference', typedBy: ['Duka la Amani', 'Duka la Njeri'] }],
      waits: [],
      past: [row({ id: 'pay_4', state: 'credited', proof: 'own', because: [], why: undefined, by: 'Duka la Amani' })],
      typed: [
        { who: 'agent~did:amani', kind: 'agent', name: 'Duka la Amani', receipt: 'QX7', at: AT, currency: 'KES', fundingId: 'fnd_7', askedAmount: 2000 },
        { who: 'vendor~ven_hana', kind: 'vendor', name: 'Hana Fashion', receipt: 'QX8', at: AT, currency: 'KES' },
      ],
    };
    await act(async () => render(<UnnamedPanel state={{ ...state(), funding: [{ fundingId: 'fnd_7' }] } as unknown as TowerState} actions={actions} onStatement={open} />, host));
    await settle();
    expect(text()).toContain(t('tower.nm.typedBy', { names: 'Duka la Amani, Duka la Njeri' }));
    expect(text()).toContain(t('tower.nm.typed.noRequest'));
    expect(host.querySelectorAll('[data-statement]')).toHaveLength(1);
    await press(host.querySelector('[data-statement="fnd_7"]'));
    expect(open).toHaveBeenCalledWith('fnd_7');
    await press(pastLink(host, t('tower.nm.past')));
    expect(document.body.textContent).toContain(t('tower.nm.by.own', { name: 'Duka la Amani', day: stampDay(AT) }));
  });

  it('the picture they sent stands beside how we know, through their own door, with what it is worth', async () => {
    s = sheet({ likely: [amani({ typedAt: AT, picture: 'med_1' })] });
    await draw();
    await next();
    await choose('Duka la Amani');
    expect(sent('picture')).toBeUndefined();
    await next();
    expect(sent('picture')).toEqual(['picture', 'agent~did:amani', 'med_1', 'thumb']);
    expect(text()).toContain(t('tower.nm.pic.note'));

    await act(async () => render(null, host));
    calls = [];
    me = BRIAN;
    s = sheet({ likely: [], ask: row({ to: { ...asked(), kind: 'vendor', id: 'ven_hana' }, picture: 'med_2' }) });
    await draw();
    expect(sent('picture')).toEqual(['picture', 'vendor~ven_hana', 'med_2', 'thumb']);
    expect(button('tower.nm.call.store')).not.toBeUndefined();
  });

  it('it is not on the statement: what was found is chosen, what they hear is said first, and a refusal keeps it there', async () => {
    list = { items: [], waits: [], past: [], typed: [{ who: 'vendor~ven_hana', kind: 'vendor', name: 'Hana Fashion', receipt: 'QX8', at: AT, currency: 'KES', picture: 'med_3' }] };
    await act(async () => render(<UnnamedPanel state={state()} actions={actions} />, host));
    await settle();
    expect(text()).toContain(t('tower.nm.kind.vendor'));
    expect(sent('picture')).toEqual(['picture', 'vendor~ven_hana', 'med_3', 'thumb']);
    expect(button('tower.nm.nf.do')).toBeUndefined();
    await press(button('tower.nm.nf.open'));
    expect(button('tower.nm.nf.do')).toBeUndefined();
    await choose(t('tower.nm.nf.elsewhere'));
    expect(text()).toContain(t('tower.nm.nf.whatElse', { name: 'Hana Fashion', receipt: 'QX8' }));
    refuse = 'It came in meanwhile.';
    await press(button('tower.nm.nf.do'));
    expect(text()).toContain('It came in meanwhile.');
    refuse = null;
    await press(button('tower.nm.nf.do'));
    expect(calls.filter(([x]) => x === 'notThere')[1]).toEqual(['notThere', 'vendor~ven_hana', { receipt: 'QX8', why: 'elsewhere', by: AMINA }]);
    expect(text()).toContain(t('tower.nm.nf.done', { name: 'Hana Fashion' }));
    expect(host.querySelector('[data-typed-one]')).toBeNull();
  });

  it('nothing without a name, nothing waiting and nothing named: nothing stands there', async () => {
    await act(async () => render(<UnnamedPanel state={state()} actions={actions} />, host));
    await settle();
    expect(text().trim()).toBe('');
  });
});
