// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, formatMoney, t } from '../../shared/i18n';
import { WaitingCard, waitingLines } from './screens/WaitingCard';
import type { WaitingTerms } from './types';

/*
 * 2026-12-18 — WHAT WAITING AT THE SHOP COSTS, SAID BEFORE IT RUNS (the owner: "make sure it is communicated to senders and receivers that
 * waiting costs money where we didn't tell them"): the server's figures, in the reader's words, on the booking, the parcel and its page.
 */
const terms: WaitingTerms = { freeDays: 3, perDay: 10, currency: 'KES', maxDays: 14, backToSender: true, senderPaysDays: true };

describe('what waiting at the shop costs, in the Send app', () => {
  it('to a sender before booking: the days free, a day after them, who pays, and what they pay if nobody comes', () => {
    const lines = waitingLines(terms, 'sender', t);
    expect(lines).toEqual([
      t('send.waiting.free', { days: 3 }),
      t('send.waiting.after', { rate: formatMoney(10, 'KES'), max: 14 }),
      t('send.waiting.backPaysDays'),
    ]);
    // The country leaves the days out of a sender's return: the way back only.
    expect(waitingLines({ ...terms, senderPaysDays: false }, 'sender', t)[2]).toBe(t('send.waiting.backPaysWay'));
    // Not offered back where the country turned that off: nothing said of it.
    expect(waitingLines({ ...terms, backToSender: false }, 'sender', t)).toHaveLength(2);
  });

  it('to its receiver: until when it is free; once past, what it has cost so far and a day more', () => {
    const free = waitingLines({ ...terms, freeUntil: '2026-12-20T10:00:00.000Z' }, 'other', t);
    expect(free[0]).toBe(t('send.waiting.freeUntil', { when: formatDate('2026-12-20T10:00:00.000Z', { dateStyle: 'medium', timeStyle: 'short' }) }));
    expect(free[2]).toBe(t('send.waiting.backToItsSender'));
    const past = waitingLines({ ...terms, owed: 20, days: 2 }, 'other', t);
    expect(past[0]).toBe(t('send.waiting.soFar', { amount: formatMoney(20, 'KES'), days: 2 }));
    expect(past[1]).toBe(t('send.waiting.perDayMore', { rate: formatMoney(10, 'KES'), max: 14 }));
  });

  let host: HTMLElement | undefined;
  afterEach(async () => {
    if (host) {
      await act(async () => render(null, host!));
      host.remove();
      host = undefined;
    }
  });

  it('nothing at all where the server sent no terms (a day costs nothing there)', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<WaitingCard reader="sender" />, host!));
    expect(host.textContent).toBe('');
    await act(async () => render(<WaitingCard waiting={terms} reader="sender" />, host!));
    expect(host.textContent).toContain(t('send.waiting.title'));
  });

  it('is on the booking’s price, the parcel (sender and receiver) and its tracking page', () => {
    expect(readFileSync('src/apps/genesis/screens/SendScreen.tsx', 'utf8')).toContain('<WaitingCard waiting={q.waiting} reader="sender" />');
    expect(readFileSync('src/apps/genesis/screens/MyParcelsScreen.tsx', 'utf8')).toContain("<WaitingCard waiting={parcel.waiting} reader={parcel.relation === 'sent' ? 'sender' : 'other'} />");
    expect(readFileSync('src/apps/genesis/screens/TrackScreen.tsx', 'utf8')).toContain('<WaitingCard waiting={res.waiting} reader="other" />');
  });
});
