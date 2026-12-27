// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComponentChildren } from 'preact';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { SendActions, SendState } from './useSendApp';
import { formsHere } from '../../shared/keptForm';
import { trackingLink } from './logic';
import { EMPTY_PERSON_LOAD } from './personLoads';
import { MyParcelsScreen } from './screens/MyParcelsScreen';
import { LoadPostScreen, PersonLoadsGroup } from './screens/PersonLoad';
import { SendScreen } from './screens/SendScreen';
import { TrackingCode } from './screens/TrackingCode';

/*
 * 2026-12-27 — THE TRACKING CODE STANDS WHERE THE LOAD OR THE PARCEL IS (the owner, of a load in "My parcels": "I am missing the tracking code
 * on this page"). Held to here: a load the person posted, a load on its way to them and a parcel all show it under one name; a tap copies the
 * code and nothing else; the link passed on is the public page's, and never carries the delivery code; what is called off is not followed.
 */
const CODE = 'T-0A1B2C3D4E';

describe('the tracking code in the Send app', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  const mount = async (what: ComponentChildren) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(what, host));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  };
  /** A phone's two ways of passing words on, each written down. */
  const phone = (withShare = true) => {
    const copied: string[] = [];
    const shared: Array<{ text?: string; url?: string }> = [];
    vi.stubGlobal('navigator', { ...(withShare ? { share: async (d: { text?: string; url?: string }) => void shared.push(d) } : {}), clipboard: { writeText: async (s: string) => void copied.push(s) } });
    return { copied, shared };
  };
  const loads = (...items: Array<Record<string, unknown>>) => {
    const rows = items.map((x, i) => ({ freightId: `frt_${i}`, code: `FRT-00${i + 1}`, description: 'Box', destLabel: 'Haven 9, Katwijk', status: 'in_transit', trackingKey: CODE, ...x }));
    const raw = { GET: async (path: string) => ({ data: path === '/v1/sbg/dispatch/posted' ? { items: rows } : {}, error: null }), POST: async () => ({ data: {}, error: null }) };
    return { request: (fn: (c: unknown) => unknown) => fn(raw) } as unknown as SbgClient;
  };
  const parcels = (over: Partial<SendState>) =>
    mount(<MyParcelsScreen state={{ parcelsState: 'ready', parcels: { sent: [], received: [], freights: [] }, openParcelId: null, ratedParcels: [], points: [], ...over } as unknown as SendState} actions={{ loadParcels: vi.fn(), notifications: null } as unknown as SendActions} />);
  const code = () => withText(host, 'button', CODE);

  it('a load they posted: the code under its name, copied by one tap, and said so', async () => {
    const { copied, shared } = phone();
    await mount(<PersonLoadsGroup client={loads({ deliveryCode: '482913' })} upload={async () => 'm'} />);
    expect(host.textContent).toContain(t('send.track.codeLabel'));
    expect(code()?.getAttribute('aria-label')).toBe(t('send.tracking.copy', { code: CODE }));
    await tap(code());
    expect(copied).toEqual([CODE]);
    expect(shared).toEqual([]);
    expect(withText(host, 'button', t('send.tracking.copied'))).toBeTruthy();
  });

  it('its link is passed on with words before it, and never carries the delivery code', async () => {
    const { shared } = phone();
    await mount(<PersonLoadsGroup client={loads({ deliveryCode: '482913' })} upload={async () => 'm'} />);
    await tap(withText(host, 'button', t('send.tracking.share')));
    expect(shared).toEqual([{ text: t('send.tracking.shareText', { code: 'FRT-001' }), url: trackingLink(CODE) }]);
    expect(shared[0].url).toMatch(/\/send\/\?track=T-0A1B2C3D4E$/);
    expect(JSON.stringify(shared)).not.toContain('482913');
  });

  it('a phone that cannot share copies the link instead', async () => {
    const { copied } = phone(false);
    await mount(<TrackingCode code={CODE} of="FRT-001" />);
    await tap(withText(host, 'button', t('send.tracking.share')));
    expect(copied).toEqual([trackingLink(CODE)]);
    expect(withText(host, 'button', t('send.toast.linkCopied'))).toBeTruthy();
  });

  it('called off: the code stays to name it by, and there is no link to follow; without a code there is nothing', async () => {
    phone();
    await mount(<PersonLoadsGroup client={loads({ status: 'cancelled' }, { trackingKey: undefined })} upload={async () => 'm'} />);
    const [off, none] = [...host.querySelectorAll('.card')];
    expect(withText(off, 'button', CODE)).toBeTruthy();
    expect(withText(off, 'button', t('send.tracking.share'))).toBeUndefined();
    expect(none.textContent).not.toContain(t('send.track.codeLabel'));
  });

  it('the page after a load is posted, and after a parcel is booked, has it too', async () => {
    phone();
    // The load as they filled it in, back on the form; the sender is said again, and it is posted.
    const pin = { lat: 52.2, lng: 4.4 };
    const blank = EMPTY_PERSON_LOAD('+31600000000', '3');
    const filled = { ...blank, lines: [{ ...blank.lines[0], count: '1', weightKg: '3', lengthCm: '40', widthCm: '30', heightCm: '20' }], description: 'A box of tools', from: { label: 'Leiden', pin }, to: { label: 'Katwijk', pin }, senderName: 'Sam de Vries', senderAddress: 'Kerkstraat 1, Leiden' };
    formsHere('send', 'p1')!.keep('load', filled);
    const raw = { GET: async (path: string) => ({ data: path === '/v1/sbg/account/me' ? { displayName: 'Sam de Vries', address: 'Kerkstraat 1, Leiden' } : {} }), POST: async () => ({ data: { freightId: 'frt_1', code: 'FRT-001', trackingKey: CODE } }) };
    const client = { request: (fn: (c: unknown) => unknown) => fn(raw) } as unknown as SbgClient;
    await mount(<LoadPostScreen state={{ authPhone: '+31600000000', dims: { kg: '3' }, identity: { personId: 'p1' } } as unknown as SendState} actions={{ go: vi.fn() } as unknown as SendActions} client={client} />);
    await tap(withText(host, 'button', t('send.load.senderYes')));
    await tap(withText(host, 'button', t('send.load.post')));
    expect(host.textContent).toContain(t('send.load.posted'));
    expect(code()).toBeTruthy();
    await act(async () => render(null, host));
    host.remove();

    const minted = { parcel: { parcelId: 'PUD-9', trackingKey: CODE }, price: { total: 4, currency: 'EUR' } };
    await mount(<SendScreen state={{ step: 'done', minted, points: [] } as unknown as SendState} actions={{ go: vi.fn(), startAgain: vi.fn(), bookingPay: async () => null } as unknown as SendActions} />);
    expect(host.textContent).toContain(t('send.done.title'));
    expect(host.textContent!.split(CODE)).toHaveLength(2);
  });

  it('a load on its way to them shows its code', async () => {
    phone();
    await parcels({ parcels: { sent: [], received: [], freights: [{ freightId: 'f', code: 'FRT-007', status: 'in_transit', cargoClass: 'pallet', destLabel: 'Katwijk', weightKg: 40, trackingKey: CODE, equipmentGaps: [], createdAt: '', timeline: [] }] } } as never);
    expect(code()).toBeTruthy();
    expect(withText(host, 'button', t('send.tracking.share'))).toBeUndefined();
  });

  it('a parcel: the code stands above its journey, once, and its link names the parcel', async () => {
    const { shared } = phone();
    const parcel = { parcelId: 'PUD-9', relation: 'sent', direction: 'outbound', status: 'On_Bus', originZone: 'A', destZone: 'B', size: 'S', trackingKey: CODE, vendorOrder: false, createdAt: '', updatedAt: '', timeline: [] };
    await parcels({ parcels: { sent: [parcel], received: [], freights: [] }, openParcelId: 'PUD-9', openParcelDetail: parcel, openParcelState: 'ready' } as never);
    expect(host.textContent!.split(CODE)).toHaveLength(2);
    expect(host.innerHTML.indexOf(CODE)).toBeLessThan(host.innerHTML.indexOf('class="ladder"'));
    await tap(withText(host, 'button', t('send.tracking.share')));
    expect(shared).toEqual([{ text: t('send.tracking.shareText', { code: 'PUD-9' }), url: trackingLink(CODE) }]);
  });
});
