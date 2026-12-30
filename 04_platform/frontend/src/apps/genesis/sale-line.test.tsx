// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatMoney, t } from '../../shared/i18n';
import { MyParcelsScreen } from './screens/MyParcelsScreen';
import { saleSaid } from './screens/SaleLine';
import type { ConsumerParcelView } from './types';
import type { SendActions, SendState } from './useSendApp';

/*
 * 2026-12-30 — A PARCEL SOLD IN A CHAT, in My parcels: whoever bought it reads what they still pay the seller and whether they look first;
 * whoever sold it reads whether it is paid, and never that a code is theirs to pass on.
 */
const amount = formatMoney(1750, 'KES');
const parcel = { parcelId: 'PUD-7', relation: 'received', direction: 'outbound', status: 'Ready_For_Pickup', originZone: 'A', destZone: 'B', size: 'S', trackingKey: 'T-0A1B', vendorOrder: false, createdAt: '', updatedAt: '', timeline: [], sale: { total: 1750, currency: 'KES', lookFirst: true, paid: false } } as unknown as ConsumerParcelView;
const sold = (over: Partial<NonNullable<ConsumerParcelView['sale']>>, p: Partial<ConsumerParcelView> = {}) => saleSaid({ ...parcel, ...p, sale: { ...parcel.sale!, ...over } }, t);

describe('a parcel sold in a chat, in My parcels', () => {
  let host: HTMLElement | undefined;
  afterEach(async () => {
    if (host) {
      await act(async () => render(null, host!));
      host.remove();
      host = undefined;
    }
  });
  const open = async (over: Partial<ConsumerParcelView> = {}) => {
    const p = { ...parcel, ...over };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<MyParcelsScreen state={{ parcelsState: 'ready', parcels: { sent: p.relation === 'sent' ? [p] : [], received: p.relation === 'sent' ? [] : [p], freights: [] }, openParcelId: p.parcelId, openParcelDetail: p, openParcelState: 'ready', ratedParcels: [], points: [] } as unknown as SendState} actions={{ loadParcels: vi.fn(), notifications: null } as unknown as SendActions} />, host!));
    return host.textContent ?? '';
  };

  it('its buyer: what is still paid at the counter and whether they look first, above the code', async () => {
    const html = await open({ collectToken: { code: '4821', qrPayload: '' } });
    expect(html).toContain(t('genesis.sale.payTitle', { amount }));
    expect(html).toContain(t('genesis.sale.lookFirst'));
    expect(html.indexOf(t('genesis.sale.payTitle', { amount }))).toBeLessThan(html.indexOf(t('send.parcels.showToCollect')));
    expect(sold({ lookFirst: false })?.detail).toBe(t('genesis.sale.payFirst'));
    expect(sold({ waiting: true })).toMatchObject({ icon: 'clock', title: t('genesis.sale.waitingTitle', { amount }) });
    expect(sold({ paid: true })).toMatchObject({ tone: 'ok', icon: 'check', title: t('genesis.sale.paidTitle') });
    expect(sold({ unwanted: true })?.title).toBe(t('genesis.sale.leftTitle'));
  });

  it('its seller: that it was sold in a chat and whether it is paid; no code is theirs, and none is said to be coming', async () => {
    const html = await open({ relation: 'sent', tellReceiver: { shop: 'Mama Njeri' } });
    expect(html).toContain(t('genesis.sale.sentTitle'));
    expect(html).toContain(t('genesis.sale.sentUnpaid', { amount }));
    expect(html).toContain(t('genesis.sale.tell', { shop: 'Mama Njeri' }));
    expect(html).not.toContain(t('send.tell.detail', { shop: 'Mama Njeri' }));
    expect(html).not.toContain(t('send.parcels.passToReceiver'));
    const sent = (over: Partial<NonNullable<ConsumerParcelView['sale']>>) => sold(over, { relation: 'sent' })?.detail;
    expect(sent({ waiting: true })).toBe(t('genesis.sale.sentWaiting', { amount }));
    expect(sent({ paid: true })).toBe(t('genesis.sale.sentPaid', { amount }));
    expect(sent({ unwanted: true })).toBe(t('genesis.sale.sentLeft'));
  });

  it('nothing for a parcel nobody sold in a chat, nor for one called off, brought back or lost', async () => {
    expect(await open({ sale: undefined })).not.toContain(t('genesis.sale.payTitle', { amount }));
    for (const status of ['Voided', 'Returned', 'Lost'] as const) expect(sold({}, { status })).toBeNull();
  });
});
