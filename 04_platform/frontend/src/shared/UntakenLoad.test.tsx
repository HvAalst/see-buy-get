// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../lib/sbg';
import { t } from './i18n';
import { tap } from './taps';
import { daysToPutOff, UntakenLoad, type LoadNobodyTook } from './UntakenLoad';

/*
 * 2026-12-29 — A LOAD THAT NO DRIVER TAKES, TAPPED THROUGH (the owner: "Build all three"): what its sender reads, and each change in one
 * tap, as the Send, Shop, Store and Business apps show it.
 */
const LOAD: LoadNobodyTook = { freightId: 'frt_1', code: 'FRT-T1', status: 'available', commitMode: 'instant', currency: 'KES', maxSpend: 5000, canCancel: true, untaken: { since: '2026-12-28T08:00:00.000Z', overdue: false, raiseTo: [5500, 6000] } };

let host: HTMLElement;
let sent: string[];
let answer: { error?: unknown };
let changed: number;
const sbg = {
  request: async (call: (c: unknown) => unknown) => {
    call({ POST: (path: string, o: { params: { path: { id: string } }; body: object }) => sent.push(`${path.split('/').pop()} ${o.params.path.id} ${JSON.stringify(o.body)}`) });
    return answer;
  },
} as unknown as SbgClient;

const show = (load: LoadNobodyTook, more: Partial<Parameters<typeof UntakenLoad>[0]> = {}) => act(async () => void render(<UntakenLoad load={load} sbg={sbg} onChanged={() => void changed++} {...more} />, host));
const buttons = () => [...host.querySelectorAll('button')].map((b) => b.textContent!.trim());
const press = (words: string) => tap([...host.querySelectorAll('button')].find((b) => b.textContent!.trim() === words));

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  sent = [];
  answer = {};
  changed = 0;
});
afterEach(async () => {
  await act(async () => void render(null, host));
  document.body.innerHTML = '';
});

describe('the days it can be put off to', () => {
  it('are the four after its day, at the hour it had; with that day over, or none named, the four after today', () => {
    const now = new Date(2026, 11, 29, 15, 0);
    const said = (d: Date[]) => d.map((x) => [x.getMonth() + 1, x.getDate(), x.getHours(), x.getMinutes()].join('-'));
    expect(said(daysToPutOff(new Date(2026, 11, 30, 9, 30).toISOString(), now))).toEqual(['12-31-9-30', '1-1-9-30', '1-2-9-30', '1-3-9-30']);
    expect(said(daysToPutOff(new Date(2026, 11, 27, 9, 30).toISOString(), now))[0]).toBe('12-30-9-30');
    expect(said(daysToPutOff(undefined, now))[0]).toBe('12-30-8-0');
    expect(said(daysToPutOff('nonsense', now))[0]).toBe('12-30-8-0');
  });
});

describe('a load that no driver takes', () => {
  it('says that nobody took it and what it pays now, and one tap pays more', async () => {
    await show(LOAD);
    expect(host.textContent).toContain(t('common.load.untaken.title'));
    expect(host.textContent).not.toContain(t('common.load.untaken.titleOverdue'));
    const more = buttons().find((b) => b.includes('5,500'))!;
    await press(more);
    expect(sent).toEqual(['offer-again frt_1 {"maxSpend":5500}']);
    expect(changed).toBe(1);
    // Read again, it no longer waits too long: what was done stays to be read, with nothing left to change.
    await show({ ...LOAD, maxSpend: 5500, untaken: undefined });
    expect(host.querySelector('[data-untaken]')).toBeNull();
    expect(host.textContent).toContain('5,500');
    expect(buttons()).toEqual([]);
  });

  it('at a shop’s counter says whose money it is', async () => {
    await show(LOAD);
    expect(host.textContent).not.toContain(t('common.load.untaken.counter'));
    await show(LOAD, { counter: true });
    expect(host.textContent).toContain(t('common.load.untaken.counter'));
  });

  it('one that is carried at each driver’s own rate can be opened to their prices; the day over is said as such', async () => {
    await show({ ...LOAD, maxSpend: undefined, untaken: { since: LOAD.untaken!.since, overdue: true, canOpen: true } });
    expect(host.textContent).toContain(t('common.load.untaken.titleOverdue'));
    await press(t('common.load.untaken.open'));
    expect(sent).toEqual(['offer-again frt_1 {"openToPrices":true}']);
  });

  it('another day is one tap, and the server gets the moment', async () => {
    await show({ ...LOAD, untaken: { since: LOAD.untaken!.since, overdue: false } });
    const days = [...host.querySelectorAll('button')].filter((b) => /\d{1,2}:\d\d/.test(b.textContent!));
    expect(days).toHaveLength(4);
    await tap(days[0]);
    const at = new Date(JSON.parse(sent[0].split(' ').slice(2).join(' ')).scheduledPickupAt);
    expect(at.getTime()).toBe(daysToPutOff(undefined)[0].getTime());
  });

  it('taking it back asks once more, names the load, and can be left', async () => {
    await show(LOAD);
    await press(t('common.load.untaken.back'));
    expect(sent).toEqual([]);
    expect(host.textContent).toContain(t('common.load.untaken.backAsk', { code: 'FRT-T1' }));
    await press(t('common.load.untaken.keep'));
    expect(host.textContent).not.toContain(t('common.load.untaken.backAsk', { code: 'FRT-T1' }));
    await press(t('common.load.untaken.back'));
    await press(t('common.load.untaken.backYes'));
    expect(sent).toEqual([`cancel frt_1 ${JSON.stringify({ reason: t('common.load.untaken.reason') })}`]);
  });

  it('a refusal is said where it was pressed, and nothing counts as changed', async () => {
    answer = { error: { code: 'INVALID_STATE', status: 409, message: 'A driver has taken it' } };
    await show(LOAD);
    await press(buttons().find((b) => b.includes('6,000'))!);
    expect(host.querySelector('[role="alert"]')!.textContent).not.toBe('');
    expect(changed).toBe(0);
    expect(host.querySelector('[data-untaken]')).not.toBeNull();
  });

  it('shows nothing on a load that does not wait — but the way to take it back, where the app has no other', async () => {
    await show({ ...LOAD, untaken: undefined });
    expect(host.innerHTML).toBe('');
    await show({ ...LOAD, untaken: undefined }, { always: true });
    expect(buttons()).toEqual([t('common.load.untaken.back')]);
    // With a driver on it, or waiting to be paid for, it is not taken back here.
    await show({ ...LOAD, status: 'claimed', untaken: undefined }, { always: true });
    expect(host.innerHTML).toBe('');
    await show({ ...LOAD, awaitingPayment: 'card', untaken: undefined }, { always: true });
    expect(host.innerHTML).toBe('');
  });

  it('in the Business app it is a panel of the console', async () => {
    await show(LOAD, { look: 'console' });
    expect(host.querySelector('section.cons__panel[data-untaken] .cons__panelt')!.textContent).toBe(t('common.load.untaken.title'));
    expect([...host.querySelectorAll('button')].every((b) => b.classList.contains('cbtn'))).toBe(true);
    await press(t('common.load.untaken.back'));
    await press(t('common.load.untaken.backYes'));
    expect(sent[0]).toContain('cancel frt_1');
  });
});
