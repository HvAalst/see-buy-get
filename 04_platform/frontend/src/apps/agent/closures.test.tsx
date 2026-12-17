// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { closureAsk, closureAskSaid, closureDaysByYear, closureDaysSaid, closureStanding, closureYear, fullDaysOf, localClock, meetsShopHours, shortNotice, thisYear, todayYmd, ymdPlus } from '../../shared/shopHours';
import { ClosuresSheet, closuresRowSub, shopClockOf } from './screens/ClosuresSheet';
import type { AgentState } from './useAgentApp';
import type { AgentView, ShopClosureView } from './types';

/*
 * 2026-12-15 — A SHOP'S HOURS AND THE DAYS IT PLANS TO BE CLOSED, in the Shop app (the owner, E6: "8 working hours for 5 days is also
 * common but it should not drop below it. Better practice would also be to plan vacation period in advance. never close
 * automatically."). The least is said as the server holds it; a closure is planned, shortened and called off from Shop settings, its
 * days said before it is sent, a short-notice one said as such.
 */
const day = { open: '08:00', close: '18:00' };
const NOW = Date.parse('2026-12-15T09:00:00Z');

describe('a shop’s least hours, as the app says them', () => {
  it('counts only the days of 8 hours or more: a short day never makes up for a missing one', () => {
    expect(fullDaysOf({ mon: day, tue: day, wed: day, thu: day, fri: { open: '08:00', close: '16:00' } })).toBe(5);
    expect(meetsShopHours({ mon: day, tue: day, wed: day, thu: day, fri: { open: '08:00', close: '15:59' }, sat: { open: '09:00', close: '13:00' } })).toBe(false);
    expect(meetsShopHours({ mon: { open: '06:00', close: '22:00' } })).toBe(false);
  });

  it('the hours sheet says the least and how many such days, and an approved shop cannot save hours below it', () => {
    const src = readFileSync(join(__dirname, 'screens', 'HomeScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toContain("t('agent.hours.rule', { days: least.days, hours: least.dayHours })");
    // 2026-12-17 — and hours the server would refuse (hours-sheet.test.tsx) are not sent either.
    expect(src).toContain('disabled={(held && !meets) || anyWrong}');
    // A refusal keeps the sheet open, to put it right.
    expect(src).toContain('if (await actions.saveHours(draft as Record<string, DayHours | null>)) onClose();');
  });
});

describe('a closure, before it is sent', () => {
  it('is whole days from today, its last on or after its first, 21 days at most; fewer than 14 days ahead is short notice', () => {
    expect(closureAsk({ from: '2026-12-29', to: '2027-01-04' }, NOW)).toBeNull();
    expect(closureAsk({ from: '2026-12-14', to: '2026-12-16' }, NOW)).toBe('past');
    expect(closureAsk({ from: '2026-12-20', to: '2026-12-19' }, NOW)).toBe('order');
    expect(closureAsk({ from: '2026-12-20', to: '2027-01-10' }, NOW)).toBe('long');
    expect(closureAsk({ from: '2026-12-20', to: '2027-01-09' }, NOW)).toBeNull();
    expect(closureAsk({ from: '', to: '2026-12-20' }, NOW)).toBe('day');
    expect(closureAsk({ from: '2026-12-20', to: '2026-12-21', reason: 'x'.repeat(201) }, NOW)).toBe('reason');
    expect(shortNotice('2026-12-28', NOW)).toBe(true);
    expect(shortNotice('2026-12-29', NOW)).toBe(false);
  });

  it('2026-12-16 (E11) — 42 days a calendar year, a closure across New Year in each year; fewer than 7 open days apart is one stretch of 21', () => {
    expect(closureDaysByYear({ from: '2026-12-30', to: '2027-01-02' })).toEqual({ '2026': 2, '2027': 2 });
    const feb = { from: '2027-02-01', to: '2027-02-21' };
    const apr = { from: '2027-04-01', to: '2027-04-21' };
    expect(closureYear('2027', [feb, apr])).toEqual({ year: '2027', used: 42, left: 0, most: 42 });
    expect(closureAskSaid({ from: '2027-06-01', to: '2027-06-01' }, NOW, { closures: [feb, apr] })).toEqual({ ask: 'year', year: '2027', left: 0 });
    // What the server already forgot still counts for its year.
    expect(closureAskSaid({ from: '2026-12-29', to: '2027-01-02' }, NOW, { closures: [], taken: { '2026': 40 } })).toEqual({ ask: 'year', year: '2026', left: 2 });
    expect(closureAsk({ from: '2026-12-30', to: '2027-01-02' }, NOW, { closures: [], taken: { '2026': 40 } })).toBeNull();
    // 11 days, two open days, 11 more: 22 in one stretch; a full week open between, two stretches.
    const jan = { from: '2027-01-04', to: '2027-01-14' };
    expect(closureAskSaid({ from: '2027-01-17', to: '2027-01-27' }, NOW, { closures: [jan] })).toEqual({ ask: 'stretch', days: 22 });
    expect(closureAsk({ from: '2027-01-22', to: '2027-02-01' }, NOW, { closures: [jan] })).toBeNull();
    // One called off before it started counts nothing.
    expect(closureAsk({ from: '2027-01-17', to: '2027-01-27' }, NOW, { closures: [{ ...jan, cancelledAt: '2026-12-15T09:00:00Z' }] })).toBeNull();
  });

  it('stands as coming, going on, over or called off — called off during it, it ended then', () => {
    expect(closureStanding({ from: '2026-12-20', to: '2026-12-22' }, NOW)).toBe('coming');
    expect(closureStanding({ from: '2026-12-14', to: '2026-12-16' }, NOW)).toBe('now');
    expect(closureStanding({ from: '2026-12-10', to: '2026-12-14' }, NOW)).toBe('over');
    expect(closureStanding({ from: '2026-12-20', to: '2026-12-22', cancelledAt: '2026-12-15T09:00:00Z' }, NOW)).toBe('calledOff');
    expect(closureStanding({ from: '2026-12-14', to: '2026-12-16', endedAt: '2026-12-15T08:00:00Z' }, NOW)).toBe('over');
  });
});

describe('Closed for some days, tapped', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const shop = (over: Partial<AgentView> = {}): AgentView => ({ agentId: 'ag_1', did: 'did:glos:agent:1', shopName: 'Mama Njeri', zone: 'Z-A', openState: 'open', pricePerParcel: 1.5, status: 'ACTIVE', balance: 10, ...over });
  const mount = async (agent: AgentView) => {
    const actions = { planClosure: vi.fn(async () => true), shortenClosure: vi.fn(async () => true), callOffClosure: vi.fn(async () => true) };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<ClosuresSheet open onClose={() => undefined} state={{ agent, busy: null } as unknown as AgentState} actions={actions} />, host));
    return actions;
  };
  const text = () => document.body.textContent ?? '';

  it('a shop not approved yet is told it plans its closures here once approved, and is offered no form', async () => {
    await mount(shop({ status: 'DRAFT' }));
    expect(text()).toContain(t('agent.closures.notYet'));
    expect(withText(document.body, 'button', t('agent.closures.plan'))).toBeUndefined();
  });

  it('plans one 14 days ahead by default — not short notice — and sends its days and why', async () => {
    const actions = await mount(shop());
    expect(text()).toContain(t('agent.closures.none'));
    expect(text()).not.toContain(t('agent.closures.shortNoticeTitle', { notice: 14 }));
    const reason = document.getElementById('closure-reason') as HTMLTextAreaElement;
    await act(async () => {
      reason.value = '  Family holiday ';
      reason.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(withText(document.body, 'button', t('agent.closures.plan')));
    const start = ymdPlus(todayYmd(Date.now(), localClock()), 14);
    expect(actions.planClosure).toHaveBeenCalledWith({ from: start, to: start, reason: 'Family holiday' });
  });

  it('a first day sooner than 14 days ahead is said to be short notice, and staff told; a last day before the first holds the plan', async () => {
    await mount(shop());
    const from = document.getElementById('closure-from') as HTMLInputElement;
    await act(async () => {
      from.value = todayYmd(Date.now(), localClock());
      from.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(text()).toContain(t('agent.closures.shortNoticeTitle', { notice: 14 }));
    expect(text()).toContain(t('agent.closures.shortNoticeBody'));
    const to = document.getElementById('closure-to') as HTMLInputElement;
    await act(async () => {
      from.value = ymdPlus(todayYmd(Date.now(), localClock()), 20);
      from.dispatchEvent(new Event('input', { bubbles: true }));
      to.value = ymdPlus(todayYmd(), 19);
      to.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(text()).toContain(t('agent.closures.ask.order'));
    expect((withText(document.body, 'button', t('agent.closures.plan')) as HTMLButtonElement).disabled).toBe(true);
  });

  it('one planned is listed with its days, short notice and why; made shorter, or called off after asking once more', async () => {
    const c: ShopClosureView = { closureId: 'clo_1', from: ymdPlus(todayYmd(), 3), to: ymdPlus(todayYmd(), 6), reason: 'A burial', plannedAt: new Date().toISOString(), shortNotice: true };
    const actions = await mount(shop({ closures: [c, { closureId: 'clo_old', from: '2020-01-01', to: '2020-01-02', plannedAt: '2019-12-01T00:00:00Z' }] }));
    expect(document.querySelectorAll('.closure')).toHaveLength(1);
    expect(text()).toContain(t('agent.closures.shortNotice'));
    expect(text()).toContain(t('agent.closures.yourReason', { reason: 'A burial' }));
    await tap(withText(document.body, 'button', t('agent.closures.shorten')));
    await tap(withText(document.body, 'button', t('agent.closures.saveShorter')));
    expect(actions.shortenClosure).toHaveBeenCalledWith('clo_1', ymdPlus(todayYmd(), 5));
    await tap(withText(document.body, 'button', t('agent.closures.callOff')));
    expect(text()).toContain(t('agent.closures.callOffAhead'));
    expect(actions.callOffClosure).not.toHaveBeenCalled();
    await tap(withText(document.body, 'button', t('agent.closures.callOffYes')));
    expect(actions.callOffClosure).toHaveBeenCalledWith('clo_1');
  });

  it('2026-12-16 (E11) — says the closed days this year has left, and holds back a closure over the year’s 42, saying what is left', async () => {
    const year = thisYear();
    const next = String(Number(year) + 1);
    const actions = await mount(shop({ closureDaysTaken: { [year]: 42, [next]: 42 } }));
    expect(text()).toContain(t('agent.closures.limits', { most: 42, max: 21, apart: 7 }));
    expect(text()).toContain(t('agent.closures.year', { year, used: 42, most: 42, left: 0 }));
    const said = closureAskSaid({ from: ymdPlus(todayYmd(Date.now(), localClock()), 14), to: ymdPlus(todayYmd(), 14) }, Date.now(), { closures: [], taken: { [year]: 42, [next]: 42 } })!;
    expect(text()).toContain(t('agent.closures.ask.year', { year: said.year!, left: 0, most: 42 }));
    const plan = withText(document.body, 'button', t('agent.closures.plan')) as HTMLButtonElement;
    expect(plan.disabled).toBe(true);
    await tap(plan);
    expect(actions.planClosure).not.toHaveBeenCalled();
  });

  it('the settings row says the next closure, or that none is planned', () => {
    expect(closuresRowSub(null, t)).toBe(t('agent.closures.rowNone'));
    const now = closuresRowSub({ closures: [{ closureId: 'c', from: '2026-12-14', to: '2026-12-16', plannedAt: '' } as ShopClosureView] }, t, NOW);
    expect(now).not.toBe(t('agent.closures.rowNone'));
    expect(now).toContain('2026');
    expect(closuresRowSub({ closures: [{ closureId: 'c', from: '2026-12-10', to: '2026-12-12', plannedAt: '' } as ShopClosureView] }, t, NOW)).toBe(t('agent.closures.rowNone'));
  });

  it('2026-12-17 — reads a closure’s days and the year on the clock its record carries, not the phone’s (an owner abroad)', () => {
    // 22:30 UTC on 17 December: already the 18th in Nairobi, still the 17th in Lima.
    const at = Date.parse('2026-12-17T22:30:00Z');
    const closures = [{ closureId: 'c', from: '2026-12-18', to: '2026-12-19', plannedAt: '' } as ShopClosureView];
    const days = closureDaysSaid(closures[0], (iso) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' }), 'Africa/Nairobi');
    expect(closuresRowSub({ closures, clock: 'Africa/Nairobi' }, t, at)).toBe(t('agent.closures.rowNow', days));
    expect(closuresRowSub({ closures, clock: 'America/Lima' }, t, at)).toBe(t('agent.closures.rowNext', days));
    expect(shopClockOf({ clock: 'Africa/Nairobi' })).toBe('Africa/Nairobi');
    expect(shopClockOf({})).toBe(localClock());
    // The year turns on the shop's wall: 22:00 UTC on 31 December is already the next year in Nairobi.
    expect(thisYear(Date.parse('2026-12-31T22:00:00Z'), 'Africa/Nairobi')).toBe('2027');
    expect(thisYear(Date.parse('2026-12-31T22:00:00Z'), 'America/Lima')).toBe('2026');
  });
});
