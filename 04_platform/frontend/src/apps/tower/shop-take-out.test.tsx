// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { limitsProblem, ShopTakeOutFold, type ShopTakeOutSetting } from './screens/ShopTakeOutFold';
import { inLineOf, mayPutBack, ShopTakeOutsWaiting, takeOutsInLineId, takeOutWaitingLine, type ShopTakeOutWaitingRow } from './screens/ShopTakeOutsWaiting';
import { amount } from './queues';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-16 (G-3, G-4) — A SHOP TAKING OUT WHAT IT EARNED, AS STAFF SEE IT.
 *  - On Rates, "Shops take out what they earned" says the least and the most one take-out may be, and the way's own bounds; new
 *    figures are proposed by one administrator and approved by another, as switching it on is — the one who proposed them has no
 *    approve button. Figures outside the way's bounds, the least above the most, or cents, are said before anything is asked.
 *  - On Money, "Shops' take-outs waiting to be paid": where each stands and why a run passed it by; "Put back" asks why first,
 *    and is not offered for one already sent.
 */
const setting = (over: Partial<ShopTakeOutSetting> = {}): ShopTakeOutSetting => ({
  entityId: 'sbg-ke',
  country: 'KE',
  on: true,
  way: 'mpesa',
  canSwitchOn: true,
  onSince: '2026-12-15T07:00:00Z',
  history: [],
  currency: 'KES',
  least: 10,
  most: 150_000,
  wayLeast: 10,
  wayMost: 150_000,
  ...over,
});

const row = (over: Partial<ShopTakeOutWaitingRow> = {}): ShopTakeOutWaitingRow => ({
  takeOutId: 'tko_1',
  did: 'did:glos:duka',
  shopName: 'Duka Moja',
  amount: 3000,
  currency: 'KES',
  askedAt: '2026-12-15T07:00:00Z',
  payment: 'not_raised',
  ...over,
});

describe('the least and the most per take-out', () => {
  it('is said wrong before it is asked: outside the way, the least above the most, cents, or nothing changed', () => {
    const s = setting();
    expect(limitsProblem(100, 50_000, s)).toBeNull();
    expect(limitsProblem(5, 50_000, s)).toBe('tower.shopTakeOut.limits.outside');
    expect(limitsProblem(100, 150_001, s)).toBe('tower.shopTakeOut.limits.outside');
    expect(limitsProblem(500, 100, s)).toBe('tower.shopTakeOut.limits.leastAboveMost');
    expect(limitsProblem(10.5, 100, s)).toBe('tower.shopTakeOut.limits.whole');
    expect(limitsProblem(10, 150_000, s)).toBe('tower.shopTakeOut.limits.same');
  });
});

describe('the fold and the waiting list', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const actionsWith = (api: Record<string, unknown>) => ({ client: () => ({ api }) }) as unknown as TowerActions;
  const settle = () => act(async () => new Promise((done) => setTimeout(done, 0)));
  const type = async (id: string, value: string) => {
    const box = host.querySelector(`#${id}`) as HTMLInputElement;
    await act(async () => {
      box.value = value;
      box.dispatchEvent(new Event('input'));
    });
  };

  it('says the figures in force and proposes new ones by one administrator', async () => {
    const propose = vi.fn(async () => ({ data: setting({ limitsWaitingLeast: 100, limitsWaitingMost: 50_000, limitsWaitingSince: '2026-12-16T07:00:00Z', limitsWaitingBy: 'Amina', limitsWaitingMine: true }) }));
    const api = { shopTakeOut: async () => ({ data: setting() }), proposeShopTakeOutLimits: propose, approveShopTakeOutLimits: vi.fn(), declineShopTakeOutLimits: vi.fn() };
    await act(async () => render(<ShopTakeOutFold entityId="sbg-ke" editable actions={actionsWith(api)} />, host));
    await settle();
    // The fold opens on a tap of its title: its body is drawn closed.
    const summary = host.querySelector('button.cfold');
    if (summary && !host.querySelector('#take-out-least')) await tap(summary);
    expect(host.textContent).toContain(t('tower.shopTakeOut.limits.now', { least: amount(10, 'KES'), most: amount(150_000, 'KES') }));
    expect(host.textContent).toContain(t('tower.shopTakeOut.limits.way', { least: amount(10, 'KES'), most: amount(150_000, 'KES') }));
    const proposeButton = () => withText(host, 'button', t('tower.shopTakeOut.limits.propose')) as HTMLButtonElement;
    // Nothing changed yet: nothing to propose.
    expect(proposeButton().disabled).toBe(true);
    await type('take-out-least', '5');
    expect(host.textContent).toContain(t('tower.shopTakeOut.limits.outside', { least: amount(10, 'KES'), most: amount(150_000, 'KES') }));
    expect(proposeButton().disabled).toBe(true);
    await type('take-out-least', '100');
    await type('take-out-most', '50000');
    await tap(proposeButton());
    expect(propose).toHaveBeenCalledWith('sbg-ke', 100, 50_000);
    // Proposed by the reader: said, with no approve button — a different administrator approves it.
    expect(host.textContent).toContain(t('tower.shopTakeOut.waitingMine'));
    expect(withText(host, 'button', t('tower.shopTakeOut.limits.approve'))).toBeUndefined();
    expect(withText(host, 'button', t('tower.shopTakeOut.withdraw'))).toBeTruthy();
  });

  it('offers a second administrator the approval of figures another proposed', async () => {
    const approve = vi.fn(async () => ({ data: setting({ least: 100, most: 50_000 }) }));
    const waiting = setting({ limitsWaitingLeast: 100, limitsWaitingMost: 50_000, limitsWaitingSince: '2026-12-16T07:00:00Z', limitsWaitingBy: 'Amina', limitsWaitingMine: false });
    const api = { shopTakeOut: async () => ({ data: waiting }), approveShopTakeOutLimits: approve, declineShopTakeOutLimits: vi.fn() };
    await act(async () => render(<ShopTakeOutFold entityId="sbg-ke" editable actions={actionsWith(api)} />, host));
    await settle();
    const summary = host.querySelector('button.cfold');
    if (summary && !withText(host, 'button', t('tower.shopTakeOut.limits.approve'))) await tap(summary);
    await tap(withText(host, 'button', t('tower.shopTakeOut.limits.approve')));
    expect(approve).toHaveBeenCalledWith('sbg-ke');
    expect(host.textContent).toContain(t('tower.shopTakeOut.limits.now', { least: amount(100, 'KES'), most: amount(50_000, 'KES') }));
  });

  it('lists the take-outs waiting, says why a run passed one by, and puts one back only with why', async () => {
    const passed = row({ passedBy: { reason: 'cash_short', at: '2026-12-16T03:00:00Z', runs: 2, backAfter: 3 } });
    expect(takeOutWaitingLine(passed, t)).toContain(t('tower.money.takeOuts.passedBy', { runs: 2, of: 3, why: t('tower.money.takeOuts.why.cash_short') }));
    expect(mayPutBack(row({ payment: 'sent' }))).toBe(false);
    expect(mayPutBack(row({ payment: 'raised' }))).toBe(true);
    const putBack = vi.fn(async () => ({ data: [row({ takeOutId: 'tko_2', did: 'did:glos:other', shopName: 'Duka Mbili', payment: 'sent' })] as unknown, error: null, status: 200 }));
    const api = { shopTakeOutsWaiting: async () => ({ data: [passed, row({ takeOutId: 'tko_2', did: 'did:glos:other', shopName: 'Duka Mbili', payment: 'sent' })] as unknown, error: null, status: 200 }), putBackShopTakeOut: putBack };
    await act(async () => render(<ShopTakeOutsWaiting entityId="sbg-ke" api={api} />, host));
    await settle();
    expect(host.textContent).toContain('Duka Moja');
    expect(host.textContent).toContain(t('tower.money.takeOuts.why.cash_short'));
    // One "Put back" only: the one sent has none.
    expect([...host.querySelectorAll('button')].filter((b) => b.textContent === t('tower.money.takeOuts.putBack'))).toHaveLength(1);
    await tap(withText(host, 'button', t('tower.money.takeOuts.putBack')));
    const confirm = () => withText(host, 'button', t('tower.money.takeOuts.confirm')) as HTMLButtonElement;
    expect(confirm().disabled).toBe(true);
    const reason = host.querySelector(`input[aria-label="${t('tower.money.takeOuts.reason')}"]`) as HTMLInputElement;
    await act(async () => {
      reason.value = 'Number keeps changing';
      reason.dispatchEvent(new Event('input'));
    });
    await tap(confirm());
    expect(putBack).toHaveBeenCalledWith('sbg-ke', 'tko_1', 'Number keeps changing');
    expect(host.textContent).not.toContain('Duka Moja');
  });

  it('2026-12-17 (s4) — refused because the shop cancelled it meanwhile: says why, and reads the list again so the row goes', async () => {
    let reads = 0;
    const waiting = async () => ({ data: (reads++ === 0 ? [row({ payment: 'raised' })] : []) as unknown, error: null, status: 200 });
    const refusal = { code: 'INVALID_STATE', status: 400, title: 'Invalid state', detail: 'It is already back in the balance.', retryable: false };
    const putBack = vi.fn(async () => ({ data: null, error: refusal as never, status: 400 }));
    await act(async () => render(<ShopTakeOutsWaiting entityId="sbg-ke" api={{ shopTakeOutsWaiting: waiting, putBackShopTakeOut: putBack }} />, host));
    await settle();
    expect(host.textContent).toContain('Duka Moja');
    await tap(withText(host, 'button', t('tower.money.takeOuts.putBack')));
    const reason = host.querySelector(`input[aria-label="${t('tower.money.takeOuts.reason')}"]`) as HTMLInputElement;
    await act(async () => {
      reason.value = 'Number keeps changing';
      reason.dispatchEvent(new Event('input'));
    });
    await tap(withText(host, 'button', t('tower.money.takeOuts.confirm')));
    await settle();
    expect(putBack).toHaveBeenCalledTimes(1);
    expect(reads).toBe(2);
    expect(host.textContent).toContain('already back');
    expect(host.textContent).not.toContain('Duka Moja');
    expect(withText(host, 'button', t('tower.money.takeOuts.putBack'))).toBeUndefined();
  });

  it('2026-12-17 (w5) — a take-out not yet sent says the shop may still call it back; one sent does not', async () => {
    const api = {
      shopTakeOutsWaiting: async () => ({ data: [row({ payment: 'not_raised' }), row({ takeOutId: 'tko_2', shopName: 'Duka Mbili', payment: 'raised' }), row({ takeOutId: 'tko_3', shopName: 'Duka Tatu', payment: 'sent' })] as unknown, error: null, status: 200 }),
      putBackShopTakeOut: vi.fn(),
    };
    await act(async () => render(<ShopTakeOutsWaiting entityId="sbg-ke" api={api as never} />, host));
    await settle();
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows.map((r) => (r.textContent ?? '').includes(t('tower.money.takeOuts.shopMayCallBack')))).toEqual([true, true, false]);
  });

  it('2026-12-17 (y6) — the nights that brought this company’s take-outs in line are said above the list; the notice’s company is marked "This one"', async () => {
    const fixes = [
      { entityId: 'sbg-ke', country: 'KE', day: '2026-12-15', at: '2026-12-15T01:10:00Z', count: 1 },
      { entityId: 'sbg-ke', country: 'KE', day: '2026-12-16', at: '2026-12-16T01:10:00Z', count: 2 },
      { entityId: 'sbg-nl', country: 'NL', day: '2026-12-16', at: '2026-12-16T01:10:00Z', count: 5 },
      { entityId: 'sbg-ke', country: 'KE', day: '2026-12-14', at: '2026-12-14T01:10:00Z', count: 0 },
    ];
    // Another company's nights, and a night that put nothing right, are not this company's lines; the newest comes first.
    expect(inLineOf(fixes, 'sbg-ke').map((r) => r.day)).toEqual(['2026-12-16', '2026-12-15']);
    expect(inLineOf(null, 'sbg-ke')).toEqual([]);
    (Element.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = () => undefined;
    const api = {
      shopTakeOutsWaiting: async () => ({ data: [] as unknown, error: null, status: 200 }),
      putBackShopTakeOut: vi.fn(),
      shopTakeOutsInLine: async () => ({ data: fixes as unknown, error: null, status: 200 }),
    };
    await act(async () => render(<ShopTakeOutsWaiting entityId="sbg-ke" api={api as never} sought={{ entityId: 'sbg-ke', seq: 1 }} />, host));
    await settle();
    const list = host.querySelector(`#${takeOutsInLineId('sbg-ke')}`);
    expect(list).toBeTruthy();
    const lines = [...list!.querySelectorAll('tbody tr')];
    expect(lines).toHaveLength(2);
    expect(lines[0].textContent).toContain(t('tower.money.takeOuts.inLine.tag'));
    // The hint that explains the list stands once, beside the table.
    expect(list!.querySelectorAll('p.chint')).toHaveLength(1);
    expect(list!.textContent).toContain(t('tower.money.takeOuts.inLine.why'));
    // Marked in words and by its outline, not by a colour alone.
    expect(lines[0].getAttribute('aria-current')).toBe('true');
    expect(lines[0].textContent).toContain(t('common.thisOne'));
    expect(lines[1].getAttribute('aria-current')).toBeNull();
    // Opened for another company: the lines are said, none is marked.
    await act(async () => render(<ShopTakeOutsWaiting entityId="sbg-ke" api={api as never} sought={{ entityId: 'sbg-nl', seq: 2 }} />, host));
    await settle();
    expect(host.querySelectorAll(`#${takeOutsInLineId('sbg-ke')} tbody tr`)).toHaveLength(2);
    expect(host.querySelector('tr[aria-current="true"]')).toBeNull();
    expect(host.textContent).not.toContain(t('common.thisOne'));
  });

  it('2026-12-17 (y6) — without a night that put anything right, no line is drawn', async () => {
    const api = {
      shopTakeOutsWaiting: async () => ({ data: [] as unknown, error: null, status: 200 }),
      putBackShopTakeOut: vi.fn(),
      shopTakeOutsInLine: async () => ({ data: [] as unknown, error: null, status: 200 }),
    };
    await act(async () => render(<ShopTakeOutsWaiting entityId="sbg-ke" api={api as never} />, host));
    await settle();
    expect(host.querySelector(`#${takeOutsInLineId('sbg-ke')}`)).toBeNull();
    expect(host.textContent).not.toContain(t('tower.money.takeOuts.inLine.tag'));
  });
});
