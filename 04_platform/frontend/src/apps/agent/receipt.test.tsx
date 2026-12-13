import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { TakenInLabel } from './screens/TakenInLabel';
import { receiptUrl } from './logic';

/*
 * 2026-12-13 — THE SENDER'S RECEIPT AT THE COUNTER (the counter reviewed by common practice: proof of hand-in for every walk-up).
 * Taken in, the counter's screen shows a QR code the sender's phone camera reads: it opens the parcel's public tracking, with
 * no app and no text message (texts carry only codes). The same tracking code is printed under it and on the label.
 */
describe('the sender’s receipt at the counter', () => {
  it('opens the Send app’s tracking for that code on this site, and nothing else', () => {
    expect(receiptUrl('T-4821', 'https://seebuyget.com')).toBe('https://seebuyget.com/send/?track=T-4821');
    expect(receiptUrl(' T 48/21 ', 'https://seebuyget.com')).toBe('https://seebuyget.com/send/?track=T%2048%2F21');
  });

  it('shows a QR code with the tracking code under it, and says what it is for', () => {
    const html = renderToString(<TakenInLabel label={{ parcelId: 'PUD-1', svg: '<svg></svg>', trackingKey: 'T-4821' }} />);
    expect(html).toContain('qr__svg');
    expect(html).toContain(t('agent.accept.receiptHint'));
    expect(html).toContain(t('agent.accept.receiptQrLabel', { key: 'T-4821' }));
    expect(html).toContain(t('agent.accept.trackingKey', { key: 'T-4821' }));
  });

  it('shows no receipt when there is no tracking code yet', () => {
    const html = renderToString(<TakenInLabel label={{ parcelId: 'PUD-2', svg: '<svg></svg>' }} />);
    expect(html).not.toContain('qr__svg');
    expect(html).not.toContain(t('agent.accept.receiptHint'));
  });
});
