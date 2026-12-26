import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { trackSummary } from './logic';
import { receiptHtml } from './payments';
import { TrackScreen } from './screens/TrackScreen';
import type { PaymentRow, TrackView } from './types';
import type { SendActions, SendState } from './useSendApp';

/*
 * 2026-12-26 — WHO CARRIES IT, WHERE WE ONLY MATCH (the owner: "the partner app should handle this"). The carrier that sold the trip is
 * named to whoever follows the parcel, as the one that answers for it — shown and read aloud — and the sender's receipt names it as
 * the one that was paid. A parcel we sold ourselves says nothing of the kind.
 */
const parcel = (over: Partial<TrackView> = {}): TrackView => ({ ref: 'PUD-1', status: 'On_Bus', size: 'M', destination: 'Ntinda Duka', destZone: 'UG-KLA', steps: [], ...over }) as TrackView;
const tracked = (v: TrackView) => renderToString(<TrackScreen state={{ result: v, key: 'K', recent: [] } as unknown as SendState} actions={{} as SendActions} />);

describe('a parcel a carrier sold', () => {
  const title = t('send.carried.title', { carrier: 'Nile Couriers' });

  it('the tracking page names it and says it answers for the parcel; one we sold says nothing', () => {
    const html = tracked(parcel({ carriedBy: 'Nile Couriers' }));
    expect(html).toContain(title);
    expect(html).toContain(t('send.carried.detail'));
    expect(tracked(parcel())).not.toContain(t('send.carried.detail'));
  });

  it('and it is read aloud as it is shown', () => {
    expect(trackSummary(parcel({ carriedBy: 'Nile Couriers' }), t)).toContain(`${title}. ${t('send.carried.detail')}`);
    expect(trackSummary(parcel(), t)).not.toContain(t('send.carried.detail'));
  });

  it('its own page in Send names it too, to sender and receiver alike', () => {
    const screen = readFileSync('src/apps/genesis/screens/MyParcelsScreen.tsx', 'utf8');
    expect(screen).toContain(`{parcel.carriedBy ? <Note tone="info" icon="truck" title={t('send.carried.title', { carrier: parcel.carriedBy })} detail={t('send.carried.detail')} /> : null}`);
  });

  it('the receipt names the carrier as the one paid, never SeeBuyGet', () => {
    const row: PaymentRow = { amount: 5000, currency: 'UGX', way: 'carrier', at: '2026-12-26T09:00:00.000Z', parcelId: 'PUD-1', status: 'On_Bus' as never, seller: { name: 'Nile Couriers', country: 'UG' } };
    const html = receiptHtml(row, t);
    expect(html).toContain('Nile Couriers');
    expect(html).toContain(t('send.payments.way.carrier'));
    expect(html).not.toContain('SeeBuyGet');
  });
});
