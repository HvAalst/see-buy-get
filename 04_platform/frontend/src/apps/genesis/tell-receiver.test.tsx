// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, formatMoney, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { parcelRowLine, trackingLink } from './logic';
import { MyParcelsScreen } from './screens/MyParcelsScreen';
import { tellWords } from './screens/TellReceiver';
import type { ConsumerParcelView } from './types';
import type { SendActions, SendState } from './useSendApp';

/*
 * 2026-12-29 — A PARCEL AT THE SHOP WHOSE RECEIVER COULD NOT BE TOLD (the owner: "Build all three"): its sender sends one message with all the
 * counter asks for. Held to here: what is in it, that a phone that cannot share copies the whole of it, and that nobody else is offered it.
 */
const waiting = { freeDays: 3, perDay: 10, currency: 'KES', maxDays: 14, backToSender: true, senderPaysDays: true, freeUntil: '2027-01-02T10:00:00.000Z' };
const parcel = {
  parcelId: 'PUD-9', relation: 'sent', direction: 'outbound', status: 'Ready_For_Pickup', originZone: 'A', destZone: 'B', size: 'S', trackingKey: 'T-0A1B', vendorOrder: false, createdAt: '', updatedAt: '', timeline: [],
  tellReceiver: { shop: 'Mama Njeri', address: 'Moi Avenue 4' }, collectToken: { code: '4821', qrPayload: '' }, waiting,
} as unknown as ConsumerParcelView;

describe('the sender tells the receiver we could not reach', () => {
  let host: HTMLElement | undefined;
  afterEach(async () => {
    if (host) {
      await act(async () => render(null, host!));
      host.remove();
      host = undefined;
    }
    vi.unstubAllGlobals();
  });
  const open = async (over: Partial<ConsumerParcelView> = {}, openParcelState = 'ready') => {
    const p = { ...parcel, ...over };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<MyParcelsScreen state={{ parcelsState: 'ready', parcels: { sent: [p], received: [], freights: [] }, openParcelId: 'PUD-9', openParcelDetail: p, openParcelState, ratedParcels: [], points: [] } as unknown as SendState} actions={{ loadParcels: vi.fn(), notifications: null } as unknown as SendActions} />, host!));
  };
  const words = [
    t('send.tell.shareAt', { place: 'Mama Njeri, Moi Avenue 4' }),
    t('send.tell.shareCode', { code: '4821' }),
    t('send.tell.shareFree', { when: formatDate(waiting.freeUntil, { dateStyle: 'medium', timeStyle: 'short' }) }),
  ].join(' ');

  it('says the place, the code and until when it is free; past that, what a day costs; and no code that is held back', () => {
    expect(tellWords(parcel, t)).toBe(words);
    const late = { ...parcel, waiting: { ...waiting, freeUntil: undefined, owed: 20, days: 2 } } as ConsumerParcelView;
    expect(tellWords(late, t)).toContain(t('send.tell.shareCost', { rate: formatMoney(10, 'KES') }));
    expect(tellWords({ ...parcel, collectToken: undefined }, t)).not.toMatch(/4821|code/i);
    expect(tellWords({ ...parcel, tellReceiver: undefined }, t)).toBe('');
  });

  it('one tap opens the phone’s own share sheet with the message and the link', async () => {
    const shared: unknown[] = [];
    vi.stubGlobal('navigator', { share: async (d: unknown) => void shared.push(d), clipboard: { writeText: async () => undefined } });
    await open();
    await tap(withText(host!, 'button', t('send.tell.button')));
    expect(shared).toEqual([{ text: words, url: trackingLink('T-0A1B') }]);
  });

  it('a device that cannot share copies the whole message, not the link alone', async () => {
    const copied: string[] = [];
    vi.stubGlobal('navigator', { clipboard: { writeText: async (s: string) => void copied.push(s) } });
    await open();
    await tap(withText(host!, 'button', t('send.tell.button')));
    expect(copied).toEqual([`${words} ${trackingLink('T-0A1B')}`]);
    expect(withText(host!, 'button', t('send.tell.copied'))).toBeTruthy();
  });

  it('is offered only where the server says so, and not before the parcel itself was read', async () => {
    await open({ tellReceiver: undefined });
    expect(host!.textContent).not.toContain(t('send.tell.title'));
    await act(async () => render(null, host!));
    host!.remove();
    await open({}, 'loading');
    expect(host!.textContent).not.toContain(t('send.tell.title'));
  });

  it('its row in the list says it waits for the sender', () => {
    expect(parcelRowLine(parcel, t)).toContain(t('send.tell.short'));
    expect(parcelRowLine({ ...parcel, tellReceiver: undefined }, t)).not.toContain(t('send.tell.short'));
  });
});
