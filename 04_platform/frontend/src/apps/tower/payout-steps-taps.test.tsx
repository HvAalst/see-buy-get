// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { components } from '../../lib/sbg';
import { t, type MessageKey } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { becauseOf, keepPayout, payoutSteps, sumOf, wantsIn, type PayoutAnswerRow, type PayoutSheet } from './payoutSteps';
import { PayoutSteps, PayoutWaitsPanel } from './screens/PayoutSteps';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-02 — WHAT BECAME OF A PAYMENT, TAPPED THROUGH (PayoutSteps.tsx). Held here: nothing is written down before its number and the same amount
 * were typed from the statement; "it did not go" asks whether any money left, and money that left makes it paid; two of us where it can go out once
 * more; and the second person is not shown what the first one typed.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const ID = 'pay_1f2e3d4c';
const sheet = (over: Partial<PayoutSheet> = {}): PayoutSheet => ({
  payoutId: ID,
  company: 'SeeBuyGet Kenya',
  kind: 'driver',
  payee: 'Juma',
  amount: 4200,
  currency: 'KES',
  status: 'submitted',
  way: 'mpesa',
  to: '254712***678',
  day: '2027-01-01',
  raisedBy: AMINA,
  approvedBy: BRIAN,
  sentAt: '2027-01-01T08:00:00.000Z',
  twoAbove: 10000,
  seconds: [BRIAN],
  ...over,
});
const ask = (over: Partial<PayoutAnswerRow> = {}): PayoutAnswerRow => ({ became: 'failed', state: 'waits', because: ['again'], why: 'number', by: AMINA, at: '2027-01-02T08:00:00.000Z', yours: false, ...over });

describe('what became of a payment: what is worked out', () => {
  it('reads a sum as people type it, and holds it against the amount', () => {
    expect([sumOf('4200'), sumOf('4,200.00'), sumOf('4.200,00'), sumOf('4 200'), sumOf('about 4200')]).toEqual([4200, 4200, 4200, 4200, undefined]);
    const at = { amount: 4200, waitsUntil: undefined };
    expect(wantsIn('look', { became: 'paid', ref: 'SJK4', sum: '4200' }, at)).toBe('ref');
    expect(wantsIn('look', { became: 'paid', ref: 'SJK4M7X2QP', sum: '420' }, at)).toBe('sum');
    expect(wantsIn('look', { became: 'paid', ref: 'SJK4M7X2QP', sum: '4,200' }, at)).toBeNull();
    expect(wantsIn('look', { became: 'back', ref: 'SJK4M7X2QP', sum: '4,200' }, at)).toBe('why');
    expect(wantsIn('which', { became: 'failed', ref: '', sum: '' }, { amount: 4200, waitsUntil: '2027-01-02T20:00:00.000Z' })).toBe('wait');
  });
  it('asks two of us where the money can go out once more, or above what the country sets', () => {
    expect(becauseOf({ became: 'paid', ref: '', sum: '' }, { amount: 4200, twoAbove: 10000 })).toEqual([]);
    expect(becauseOf({ became: 'paid', ref: '', sum: '' }, { amount: 14200, twoAbove: 10000 })).toEqual(['sum']);
    expect(becauseOf({ became: 'failed', ref: '', sum: '' }, { amount: 1, twoAbove: 10000 })).toEqual(['again']);
  });
  it('one that waits for a second person, and one that is over, have only the decision left', () => {
    expect(payoutSteps(sheet({ ask: ask() }), { ref: '', sum: '' }, 'decide', false).map((x) => x.state)).toEqual(['done', 'done', 'waits']);
    expect(payoutSteps(sheet({ status: 'failed' }), { ref: '', sum: '' }, 'decide', false).map((x) => x.state)).toEqual(['done', 'done', 'done']);
  });
});

describe('what became of a payment, step by step', () => {
  let host: HTMLElement;
  let now: PayoutSheet;
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  let answer: 'done' | 'waits' | 'again';
  let actions: TowerActions;
  let onLeave: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    now = sheet();
    calls = [];
    refuse = null;
    answer = 'done';
    onLeave = vi.fn();
    for (const who of [AMINA, BRIAN]) keepPayout(who, ID, null);
    const said = (name: string) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse) return { data: null, error: { code: 'CONFLICT', status: 409, detail: refuse, message: refuse } };
      return { data: { state: answer, sheet: now }, error: null };
    };
    const client = {
      api: {
        payoutAnswer: async () => ({ data: now, error: null }),
        sayPayout: said('say'),
        payoutSecond: said('second'),
        payoutNot: said('not'),
        payoutWaits: async () => ({
          data: {
            waits: [
              { payoutId: ID, payee: 'Juma', kind: 'driver', amount: 4200, currency: 'KES', became: 'failed', by: AMINA, at: '2027-01-02T08:00:00.000Z', yours: false },
              { payoutId: 'pay_eth', kind: 'fleet', amount: 900, currency: 'ETB', became: 'back', by: BRIAN, at: '2027-01-02T08:00:00.000Z', yours: true },
            ] satisfies Array<components['schemas']['PayoutWaitRow']>,
          },
          error: null,
        }),
      },
    };
    actions = { client: () => client, refresh: vi.fn(async () => undefined) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const draw = async (over: Partial<PayoutSheet> = {}, me = AMINA) => {
    now = sheet(over);
    await act(async () => render(<PayoutSteps state={{ who: { name: me } } as unknown as TowerState} actions={actions} id={ID} onLeave={onLeave} />, host));
    await settle();
  };
  const text = () => host.textContent ?? '';
  const button = (key: MessageKey, params?: Record<string, string>) => withText(host, 'button', t(key, params)) as HTMLButtonElement | undefined;
  const press = async (b: Element | null | undefined) => {
    if (!b) throw new Error('nothing to press');
    await tap(b as HTMLElement);
    await settle();
  };
  const choose = (key: MessageKey) => press([...host.querySelectorAll('[role="radio"]')].find((x) => x.querySelector('.twr-choice__t')?.textContent === t(key)));
  const next = () => press(button('common.next'));
  const type = async (id: string, value: string) => {
    const box = host.querySelector(`#${id}`) as HTMLInputElement;
    box.value = value;
    await act(async () => void box.dispatchEvent(new Event('input', { bubbles: true })));
    await settle();
  };

  it('paid: who and how much first, then its number and the same amount, and only then one press', async () => {
    await draw();
    expect(text()).toContain('Juma');
    expect(text()).toContain('254712***678');
    expect(button('common.next')!.disabled).toBe(true);
    await choose('tower.po.paid');
    await next();
    expect(text()).toContain(t('tower.po.look.mpesa'));
    await type('po-ref', 'SJK4M7X2QP');
    await type('po-sum', '420');
    expect(host.querySelector('[data-sum]')?.getAttribute('data-sum')).toBe('other');
    expect(button('common.next')!.disabled).toBe(true);
    await type('po-sum', '4,200');
    expect(text()).toContain(t('tower.po.sum.same'));
    await next();
    expect(calls).toEqual([]);
    now = sheet({ status: 'settled', last: ask({ became: 'paid', state: 'done', because: [], why: undefined }) });
    await press(button('tower.po.yes.paid'));
    expect(calls).toEqual([['say', ID, { became: 'paid', ref: 'SJK4M7X2QP', amount: 4200, by: AMINA }]]);
    expect(host.querySelector('.twr-done')?.textContent).toMatch(/Juma.*4,200/);
    await press(button('common.done'));
    expect(onLeave).toHaveBeenCalledWith('KES');
  });

  it('it did not go: whether any money left is asked, with why, and a second person; money that left makes it paid', async () => {
    await draw();
    await choose('tower.po.failed');
    await next();
    expect(host.querySelector('#po-ref')).toBeNull();
    await choose('tower.po.left.yes');
    expect(host.querySelector('#po-ref')).not.toBeNull(); // it was paid: its number is asked
    await press(button('common.back'));
    await choose('tower.po.failed');
    await next();
    await choose('tower.po.left.no');
    expect(button('common.next')!.disabled).toBe(true);
    await choose('tower.po.why.number');
    expect(text()).toContain(t('tower.po.why.asked'));
    await next();
    expect(text()).toContain(t('tower.po.decide.again'));
    expect(text()).toContain(BRIAN);
    answer = 'waits';
    now = sheet({ ask: ask({ yours: true }) });
    await press(button('tower.jn.do.second'));
    expect(calls).toEqual([['say', ID, { became: 'failed', nothingLeft: true, why: 'number', by: AMINA }]]);
    expect(text()).toContain(t('tower.po.done.waits'));
  });

  it('M-Pesa may still answer: until then nobody goes on with "it did not go"', async () => {
    await draw({ waitsUntil: '2027-01-02T20:00:00.000Z' });
    await choose('tower.po.failed');
    expect(button('common.next')!.disabled).toBe(true);
    await choose('tower.po.paid');
    expect(button('common.next')!.disabled).toBe(false);
  });

  it('nobody else works with money there: it is said, and there is no button', async () => {
    await draw({ status: 'settled', seconds: [], ref: 'SJK4M7X2QP' });
    await next(); // one that was paid can only have come back
    expect(text()).toContain(t('tower.po.refBack.hint'));
    await type('po-ref', 'BACK778899');
    await type('po-sum', '4200');
    await choose('tower.po.why.closed');
    await next();
    expect(text()).toContain(t('tower.nm.noSecond'));
    expect(button('tower.jn.do.second')).toBeUndefined();
  });

  it('the second person types how its number ends, and is not shown what the first one typed', async () => {
    await draw({ ask: ask({ became: 'paid', because: ['sum'], why: undefined }) }, BRIAN);
    expect(text()).toContain(t('tower.po.ends.hint', { by: AMINA }));
    expect(button('tower.po.yes.paid')).toBeUndefined();
    await type('po-ends', 'X2QP');
    refuse = 'The last signs are not the same.';
    await press(button('tower.po.yes.paid'));
    expect(text()).toContain(refuse);
    expect((host.querySelector('#po-ends') as HTMLInputElement).value).toBe('X2QP'); // what was typed is not lost
    expect(calls).toEqual([['second', ID, { at: '2027-01-02T08:00:00.000Z', ends: 'X2QP', by: BRIAN }]]);
  });

  it('the second person found another thing: why is chosen, and nothing moves', async () => {
    await draw({ ask: ask() }, BRIAN);
    await press(button('tower.nm.do.not'));
    await choose('tower.po.not.there');
    answer = 'again';
    await press(button('tower.po.do.not', { by: AMINA }));
    expect(calls).toEqual([['not', ID, { at: '2027-01-02T08:00:00.000Z', why: 'there', by: BRIAN }]]);
    expect(text()).toContain(t('tower.po.done.again'));
  });

  it('on “Money”, those that wait stand by name, at a company only the ones in its money', async () => {
    const state = { who: { name: BRIAN }, entities: [{ entityId: 'sbg-ke', kind: 'sister', jurisdiction: 'KE', currency: 'KES' }, { entityId: 'sbg-et', kind: 'sister', jurisdiction: 'ET', currency: 'ETB' }] } as unknown as TowerState;
    await act(async () => render(<PayoutWaitsPanel state={state} actions={actions} />, host));
    await settle();
    expect([...host.querySelectorAll('[data-wait]')].map((x) => x.getAttribute('data-wait'))).toEqual([ID, 'pay_eth']);
    expect(text()).toContain('Juma');
    await act(async () => render(<PayoutWaitsPanel state={state} actions={actions} company={state.entities![0] as never} />, host));
    await settle();
    expect([...host.querySelectorAll('[data-wait]')].map((x) => x.getAttribute('data-wait'))).toEqual([ID]);
  });
});
