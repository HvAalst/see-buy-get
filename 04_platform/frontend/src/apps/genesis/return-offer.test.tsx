// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatMoney, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { recordStaffTicks, setCriminalRecordAsked } from '../../shared/criminalRecordAsked';
import { ReturnOfferCard, type SenderReturnOffer } from './screens/ReturnOfferCard';

/*
 * 2026-12-18 (L20) — A PARCEL NOBODY COLLECTED, OFFERED BACK TO THE PERSON WHO SENT IT, in the Send app: what it costs, paid at the shop
 * it was handed in at as they collect it, by when they answer; yes or no in one tap each, sent to the parcel's own door.
 */
const offer: SenderReturnOffer = { offerId: 'ret_1', status: 'offered', amount: 250, currency: 'KES', until: '2026-12-21T10:00:00.000Z' };

describe('the offer to have a parcel back, in the Send app', () => {
  let host: HTMLElement;
  let calls: Array<{ path: string; body: unknown }>;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (o: SenderReturnOffer, onDone = vi.fn()) => {
    calls = [];
    const client = {
      request: async (fn: (c: unknown) => unknown) =>
        fn({
          POST: async (path: string, init: { params: { path: { id: string } }; body: unknown }) => {
            calls.push({ path: path.replace('{id}', init.params.path.id), body: init.body });
            return { data: { parcel: {} } };
          },
        }),
    };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<ReturnOfferCard parcelId="PUD-9" offer={o} client={client as never} onDone={onDone} />, host));
    return onDone;
  };

  it('says what it costs and by when; yes is sent to the parcel’s own door, and the parcel read again', async () => {
    const onDone = await mount(offer);
    const amount = formatMoney(250, 'KES');
    expect(host.textContent).toContain(t('send.returnOffer.title'));
    expect(host.textContent).toContain(t('send.returnOffer.noAnswer'));
    await tap(withText(host, 'button', t('send.returnOffer.yes', { amount })));
    expect(calls).toEqual([{ path: '/v1/sbg/identity/parcels/PUD-9/return-offer', body: { accept: true } }]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('no is one tap too; said no, it says so; accepted or lapsed, nothing', async () => {
    await mount(offer);
    await tap(withText(host, 'button', t('send.returnOffer.no')));
    expect(calls).toEqual([{ path: '/v1/sbg/identity/parcels/PUD-9/return-offer', body: { accept: false } }]);
    await act(async () => render(null, host));
    host.remove();
    await mount({ ...offer, status: 'declined' });
    expect(host.textContent).toBe(t('send.returnOffer.declined'));
    await act(async () => render(null, host));
    host.remove();
    await mount({ ...offer, status: 'expired' });
    expect(host.textContent).toBe('');
  });

  it('2026-12-18 — with the days it waited: the way back, the days with their count and a day’s rate, and the total, before they answer', async () => {
    await mount({ ...offer, amount: 280, way: 250, holding: 30, days: 3, perDay: 10 });
    const text = host.textContent ?? '';
    expect(text).toContain(t('send.returnOffer.lineWay'));
    expect(text).toContain(formatMoney(250, 'KES'));
    expect(text).toContain(t('send.returnOffer.lineDays', { days: 3, rate: formatMoney(10, 'KES') }));
    expect(text).toContain(formatMoney(30, 'KES'));
    expect(text).toContain(t('send.returnOffer.lineTotal'));
    expect(text).toContain(t('send.returnOffer.daysStop'));
    expect(withText(host, 'button', t('send.returnOffer.yes', { amount: formatMoney(280, 'KES') }))).toBeTruthy();
    await act(async () => render(null, host));
    host.remove();
    // Where the country leaves the days out: the way back alone, no lines.
    await mount(offer);
    expect(host.querySelector('[data-return-offer-lines]')).toBeNull();
  });

  it('the parcel screen shows it on a parcel its reader sent', () => {
    const screen = readFileSync('src/apps/genesis/screens/MyParcelsScreen.tsx', 'utf8');
    expect(screen).toContain("parcel.relation === 'sent' && parcel.returnOffer ? <ReturnOfferCard");
  });
});

/* 2026-12-18 (L95) — where only SeeBuyGet staff's tick clears a driver, the Fleet app's form asks no tick: it says staff check it. */
describe('a fleet office’s record tick where only staff’s counts', () => {
  it('is known per country from the server’s list; the form says staff check it instead of a tick', () => {
    setCriminalRecordAsked([{ country: 'KE', who: ['driver'], staffTicks: true }, { country: 'UG', who: ['driver'] }]);
    expect(recordStaffTicks('ke')).toBe(true);
    expect(recordStaffTicks('UG')).toBe(false);
    expect(recordStaffTicks(undefined)).toBe(false);
    setCriminalRecordAsked([]);
    const form = readFileSync('src/apps/fleet/screens/DriversScreen.tsx', 'utf8');
    expect(form.indexOf("t('fleet.drivers.recordStaffChecks')")).toBeGreaterThan(-1);
    expect(form.indexOf("criminalRecordAsked(state.dashboard?.country, 'driver') && recordStaffTicks(state.dashboard?.country)")).toBeLessThan(form.indexOf("t('fleet.drivers.criminalClear')"));
  });
});
