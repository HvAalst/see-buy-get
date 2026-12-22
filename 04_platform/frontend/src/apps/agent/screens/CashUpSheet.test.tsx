// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { clientError } from '../../../lib/sbg/errors';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { CashUpBody, CashUpSheet, shiftDay, whoOf, type CashUpView, type ReadCashUp } from './CashUpSheet';

/*
 * 2026-12-22 — THE CASH-UP (money slice 3): what the till should hold from a day, per person at the counter. Held to here: the
 * figure and its three parts as the server said them; the owner reads who took what and each line's person, a person at the counter
 * their own lines with no names; a line with no act on record says so; the day before reads on and the day after stops at today;
 * a failure is said with a way to try again.
 */
const tt = t as never;
const view = (over: Partial<CashUpView> = {}): CashUpView => ({
  day: '2026-12-22',
  today: '2026-12-22',
  clock: 'Europe/Amsterdam',
  currency: 'EUR',
  onlyYours: false,
  taken: 12,
  givenBack: 4,
  extraDays: 2,
  inTill: 10,
  count: 4,
  people: [
    { owner: true, you: true, count: 2, taken: 4, givenBack: 4, extraDays: 2, inTill: 2 },
    { name: 'Amina', count: 1, taken: 8, givenBack: 0, extraDays: 0, inTill: 8 },
  ],
  lines: [
    { at: '2026-12-22T15:00:00Z', kind: 'extra_days', parcelId: 'P-3', amount: 2, owner: true, you: true },
    { at: '2026-12-22T11:03:00Z', kind: 'given_back', parcelId: 'P-2', amount: 4, owner: true, you: true },
    { at: '2026-12-22T11:00:00Z', kind: 'taken', parcelId: 'P-2', amount: 4 },
    { at: '2026-12-22T10:00:00Z', kind: 'taken', parcelId: 'P-1', amount: 8, name: 'Amina' },
  ],
  ...over,
});

describe('the day', () => {
  it('says what the till should hold, its three parts, who took what, and every line with its person', () => {
    const text = renderToString(<CashUpBody view={view()} t={tt} />);
    expect(text).toContain(t('agent.cashUp.inTill'));
    expect(text).toContain(t('agent.cashUp.people'));
    expect(text).toContain('Amina');
    expect(text).toContain(t('agent.people.owner'));
    // A line with no act on record says so, never a guess.
    expect(text).toContain(t('agent.cashUp.unknown'));
    for (const k of ['taken', 'given_back', 'extra_days'] as const) expect(text).toContain(t(`agent.cashUp.kind.${k}`));
    expect(text).toContain('P-1');
    // Cash handed back is said as money out.
    expect(text).toMatch(/−[^<]*4/);
    expect(text).toContain(t('agent.cashUp.extraNote'));
    expect(text).toContain(t('agent.cashUp.walkUpNote'));
  });

  it('a person at the counter reads their own lines: no one’s rows, no names', () => {
    const own = view({ onlyYours: true, people: [{ name: 'Amina', you: true, count: 1, taken: 8, givenBack: 0, extraDays: 0, inTill: 8 }], lines: [{ at: '2026-12-22T10:00:00Z', kind: 'taken', parcelId: 'P-1', amount: 8, name: 'Amina', you: true }], taken: 8, givenBack: 0, extraDays: 0, inTill: 8, count: 1 });
    const text = renderToString(<CashUpBody view={own} t={tt} />);
    expect(text).not.toContain(t('agent.cashUp.people'));
    expect(text).not.toContain('Amina');
    expect(text).not.toContain(t('agent.cashUp.extraNote'));
  });

  it('says none on a day with no cash', () => {
    const text = renderToString(<CashUpBody view={view({ count: 0, people: [], lines: [], taken: 0, givenBack: 0, extraDays: 0, inTill: 0 })} t={tt} />);
    expect(text).toContain(t('agent.cashUp.none'));
    expect(text).not.toContain(t('agent.cashUp.walkUpNote'));
  });

  it('moves a day by whole days, across a month and a year', () => {
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(whoOf({}, tt)).toBe(t('agent.cashUp.unknown'));
  });
});

describe('the sheet', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (read: ReadCashUp, staff = false) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<CashUpSheet read={read} staff={staff} onClose={() => undefined} />, host));
  };
  const answer = (v: CashUpView) => ({ data: v, error: null, status: 200 });

  it('reads today as it opens, the day before on its button, and offers the day after only before today', async () => {
    const read = vi.fn(async (day?: string) => answer(day ? view({ day, count: 0, people: [], lines: [], taken: 0, givenBack: 0, extraDays: 0, inTill: 0 }) : view()));
    await mount(read);
    expect(read).toHaveBeenCalledWith(undefined);
    expect(withText(document.body, 'button', t('agent.cashUp.nextDay'))).toBeUndefined();
    await tap(withText(document.body, 'button', t('agent.cashUp.prevDay')));
    expect(read).toHaveBeenLastCalledWith('2026-12-21');
    expect(document.body.textContent).toContain(t('agent.cashUp.none'));
    await tap(withText(document.body, 'button', t('agent.cashUp.nextDay')));
    expect(read).toHaveBeenLastCalledWith('2026-12-22');
  });

  it('says a failure with a way to try again, and asks the same day again', async () => {
    let fail = true;
    const read = vi.fn(async () => (fail ? { data: null, error: clientError('NETWORK', 'down'), status: 0 } : answer(view())));
    await mount(read, true);
    expect(document.body.textContent).toContain(t('agent.cashUp.ledeStaff'));
    fail = false;
    await tap(withText(document.body, 'button', t('common.retry')));
    expect(read).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('Amina');
  });

  it('says none where the app could not ask', async () => {
    await mount(async () => ({ data: null, error: null }));
    expect(document.body.textContent).toContain(t('agent.cashUp.none'));
  });
});
