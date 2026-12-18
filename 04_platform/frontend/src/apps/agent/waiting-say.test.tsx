import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { WaitingToSay } from './screens/AcceptScreen';
import { money, waitingToSay } from './logic';

/*
 * 2026-12-18 — THE OWNER: "make sure it is communicated to senders and receivers that waiting costs money where we didn't tell them". A
 * walk-up sender books at the counter, so the counter says it before the parcel is taken in: the days free at the shop it goes to, a
 * day's fee after them, and what the sender pays if nobody collects it. Nothing where a day costs nothing there.
 */
const terms = { freeDays: 3, perDay: 50, currency: 'KES', maxDays: 14, backToSender: true, senderPaysDays: true };

describe('waiting costs, said at the counter before a walk-up is taken in', () => {
  it('says the days free, a day’s fee and the most days, and that the sender pays the days when it comes back', () => {
    const html = renderToString(<WaitingToSay lines={waitingToSay(terms, t)} />);
    expect(html).toContain(t('agent.accept.waitingTitle'));
    expect(html).toContain(t('agent.accept.waitingFree', { days: 3 }));
    expect(html).toContain(money(50, 'KES'));
    expect(html).toContain(t('agent.accept.waitingBackDays'));
    expect(html).not.toContain(t('agent.accept.waitingBackWay'));
  });

  it('where the country does not put the days on the sender, says only the way back', () => {
    const lines = waitingToSay({ ...terms, senderPaysDays: false }, t);
    expect(lines).toContain(t('agent.accept.waitingBackWay'));
    expect(lines).not.toContain(t('agent.accept.waitingBackDays'));
  });

  it('says nothing of coming back where a parcel is not offered back, and nothing at all where there are no terms', () => {
    expect(waitingToSay({ ...terms, backToSender: false }, t)).toHaveLength(2);
    expect(waitingToSay(null, t)).toEqual([]);
    expect(renderToString(<WaitingToSay lines={[]} />)).toBe('');
  });
});
