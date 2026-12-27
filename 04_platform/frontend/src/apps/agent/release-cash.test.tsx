import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { ReleaseScreen } from './screens/ReleaseScreen';
import { CollectBody } from './screens/CollectScreen';
import { money } from './logic';
import type { ParcelView } from './types';
import type { AgentActions, AgentState } from './useAgentApp';

/*
 * WHAT THE COUNTER TAKES IN CASH, said before it hands a parcel over by its four-digit code (2026-10-27): a person's goods
 * turned round at a hub pay their way back here, and a parcel past its free days its holding fee — the same figures the
 * person's own app shows them.
 */
/** 2026-12-27 — nothing but cash works here: the app before it could be paid by phone or QR code (counterPay.ts). */
const CASH_ONLY = { takeInTerms: null, phonePay: null, payCashFor: '', payMoved: null, gate: null };
const BY_QR = { ...CASH_ONLY, takeInTerms: { counterPay: { by: 'qr', currency: 'EUR' }, cashAccepted: true } };
const at = (parcel: Partial<ParcelView>, pays: object = CASH_ONLY) =>
  renderToString(
    <ReleaseScreen
      state={
        {
          release: { stickerId: 'PUD-1', parcel: { parcelId: 'PUD-1', size: 'M', status: 'Ready_For_Pickup', destZone: 'Z', ...parcel }, otp: '', stars: 0, photoRef: '' },
          collect: { code: '1234', found: null },
          error: null,
          busy: null,
          shopParcels: [],
          ...pays,
        } as unknown as AgentState
      }
      actions={{} as AgentActions}
    />,
  );

describe('the counter is told what to take in cash before the hand-over', () => {
  it('a person’s goods turned round at a hub: their way back', () => {
    const html = at({ payAtCollection: { amount: 180, currency: 'KES' } });
    expect(html).toContain(t('agent.release.wayBackTitle', { amount: money(180, 'KES') }));
    expect(html).toContain(t('agent.release.wayBackDetail'));
    // Before the code is asked for, never after it.
    expect(html.indexOf(t('agent.release.wayBackTitle', { amount: money(180, 'KES') }))).toBeLessThan(html.indexOf(t('agent.release.enterCode')));
  });

  it('a parcel from abroad: our clearance fee and the last leg, said as that — not as a way back (2026-11-19)', () => {
    const html = at({ payAtCollection: { amount: 1850, currency: 'ETB' }, crossedFrom: 'KE' });
    expect(html).toContain(t('agent.release.abroadTitle', { amount: money(1850, 'ETB') }));
    expect(html).toContain(t('agent.release.abroadDetail'));
    expect(html).not.toContain(t('agent.release.wayBackDetail'));
  });

  it('past its free days: the holding fee as well', () => {
    const html = at({ status: 'Unclaimed', payAtCollection: { amount: 180, currency: 'KES' }, holdingOwed: 40, holdingCurrency: 'KES' });
    expect(html).toContain(t('agent.release.wayBackTitle', { amount: money(180, 'KES') }));
    expect(html).toContain(t('agent.collect.holdingTitle', { amount: money(40, 'KES') }));
  });

  it('nothing owed: nothing said', () => {
    const html = at({});
    expect(html).toContain(t('agent.release.enterCode'));
    expect(html).not.toContain(t('agent.release.wayBackDetail'));
    expect(html).not.toContain(t('agent.collect.holdingDetail'));
  });
});

/** The button with these words, and whether it can be tapped. */
const off = (html: string, words: string) => {
  const button = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].find((m) => m[2].includes(words));
  expect(button, words).toBeTruthy();
  return /\sdisabled\b/.test((button as RegExpMatchArray)[1]);
};
describe('2026-12-27 — paid by phone or QR code before the hand-over, where that works', () => {
  const back = { payAtCollection: { amount: 6, currency: 'EUR' } };
  it('said as to be paid, not as cash to take; asked for above the code; not handed over before', () => {
    const html = at(back, BY_QR);
    expect(html).toContain(t('agent.counterPay.dueWayBack', { amount: money(6, 'EUR') }));
    expect(html).toContain(t('agent.counterPay.why.wayBack'));
    expect(html).not.toContain(t('agent.release.wayBackDetail'));
    expect(html.indexOf(t('agent.counterPay.askQr', { amount: money(6, 'EUR') }))).toBeLessThan(html.indexOf(t('agent.release.enterCode')));
    expect(html).toContain(t('agent.counterPay.first'));
    expect(at({ ...back, crossedFrom: 'KE' }, BY_QR)).toContain(t('agent.counterPay.dueAbroad', { amount: money(6, 'EUR') }));
  });
  it('cash chosen for it: the cash is said, as it was', () => {
    const html = at(back, { ...BY_QR, payCashFor: 'collection|PUD-1' });
    expect(html).toContain(t('agent.release.wayBackTitle', { amount: money(6, 'EUR') }));
    expect(html).not.toContain(t('agent.counterPay.first'));
  });
});

// 2026-12-14 — found writing the lesson on returns: collected by a code (the order's, or somebody named), it was handed over
// without the cash being asked for. The lookup now says it, and the screen says it before the hand-over.
describe('collected by a code: the counter is told what to take in cash too', () => {
  const found = (over: Record<string, unknown>, pays: object = CASH_ONLY) =>
    renderToString(
      <CollectBody
        state={
          {
            collect: { code: 'COL-1', found: { parcel: { parcelId: 'PUD-2', size: 'M', status: 'Ready_For_Pickup', destZone: 'Z' }, binSlot: 'A1', ...over }, disputing: false, reason: '', photoRef: '', handPhotoRef: '', nameChecked: false },
            error: null,
            busy: null,
            ...pays,
          } as unknown as AgentState
        }
        actions={{} as AgentActions}
      />,
    );
  it('its way back, before the hand-over button', () => {
    const html = found({ payAtCollection: { amount: 180, currency: 'KES' } });
    expect(html).toContain(t('agent.release.wayBackTitle', { amount: money(180, 'KES') }));
    expect(html.indexOf(t('agent.release.wayBackTitle', { amount: money(180, 'KES') }))).toBeLessThan(html.indexOf(t('agent.collect.checkContents')));
  });
  it('2026-12-27 — by phone or QR code where that works: the hand-over waits for it, and not where cash was chosen', () => {
    const due = { payAtCollection: { amount: 6, currency: 'EUR' } };
    const html = found(due, BY_QR);
    expect(html).toContain(t('agent.counterPay.dueWayBack', { amount: money(6, 'EUR') }));
    expect(off(html, t('agent.collect.handOverGood'))).toBe(true);
    const cash = found(due, { ...BY_QR, payCashFor: 'collection|PUD-2' });
    expect(cash).toContain(t('agent.release.wayBackTitle', { amount: money(6, 'EUR') }));
    expect(off(cash, t('agent.collect.handOverGood'))).toBe(false);
  });
  it('nothing owed: nothing said', () => {
    expect(found({})).not.toContain(t('agent.release.wayBackDetail'));
  });
});
