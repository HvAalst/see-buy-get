// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { hasWayBack, tripsInOrder, withTrip, type SavedTrip } from './trips';
import { TripsCard } from './screens/TripsCard';

/*
 * 2026-12-02 — A DRIVER'S SAVED TRIPS, LESS WORK (the owner: "'trips for drivers' inefficiencies"). Three things cost a
 * driver taps and data, and are held here on a page: a trip could not be changed — only deleted, and made again by going on
 * shift and setting the route once more; its way back could be saved only at the moment the trip was; and every tap on a
 * trip read the whole list again.
 */
const A = { label: 'Nairobi', lat: -1.286, lng: 36.817 };
const B = { label: 'Nakuru', lat: -0.303, lng: 36.08 };
const trip = (over: Partial<SavedTrip> = {}): SavedTrip =>
  ({ tripId: 'trip_out', setBy: 'driver', name: 'Morning run', from: A, to: B, days: [1, 3, 5], startTime: '05:30', zone: 'Africa/Nairobi', paused: false, skips: [], mine: true, next: { day: '2026-12-04', clock: '05:30', at: '2026-12-04T02:30:00.000Z' }, ...over }) as SavedTrip;

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const type = async (el: Element | null, value: string) => {
  await act(async () => {
    (el as HTMLInputElement).value = value;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('the list held on the phone', () => {
  it('takes the server’s answer for one trip and keeps the order: the next to run first', () => {
    const out = trip();
    const back = trip({ tripId: 'trip_back', from: B, to: A, startTime: '16:00', next: { day: '2026-12-04', clock: '16:00', at: '2026-12-04T13:00:00.000Z' } });
    expect(tripsInOrder([back, out]).map((x) => x.tripId)).toEqual(['trip_out', 'trip_back']);
    // Paused, it has no next run: it goes to the end, and the list is one trip longer by none.
    const paused = { ...out, paused: true, next: undefined } as SavedTrip;
    expect(withTrip([out, back], paused).map((x) => [x.tripId, x.paused])).toEqual([['trip_back', false], ['trip_out', true]]);
    expect(withTrip(null, out)).toEqual([out]);
    // Moved to a time before the other's next run, it is first again — the list is put in order, not added to.
    const early = { ...back, startTime: '04:00', next: { day: '2026-12-04', clock: '04:00', at: '2026-12-04T01:00:00.000Z' } } as SavedTrip;
    expect(withTrip([out, back], early).map((x) => x.tripId)).toEqual(['trip_back', 'trip_out']);
  });

  it('knows a trip whose way back is saved from one whose is not', () => {
    const out = trip();
    const back = trip({ tripId: 'trip_back', from: B, to: A });
    const elsewhere = trip({ tripId: 'trip_x', from: B, to: { label: 'Eldoret', lat: 0.514, lng: 35.27 } });
    expect(hasWayBack(out, [out, back])).toBe(true);
    expect(hasWayBack(out, [out, elsewhere])).toBe(false);
    expect(hasWayBack(out, [out])).toBe(false);
  });

  it('is not read again after a skip, a pause or a delete: the answer is put in the list', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8').replace(/\r\n/g, '\n');
    const part = hook.slice(hook.indexOf('const skipTrip = useCallback('), hook.indexOf('A TRIP, GONE ON NOW'));
    expect(part).not.toContain('loadTrips');
    expect(part.split('putTrip(r.data);').length).toBe(4);
  });
});

describe('“My trips”, tapped through', () => {
  let host: HTMLElement;
  const mount = async (trips: SavedTrip[], over: Record<string, unknown> = {}) => {
    const actions = { loadTrips: vi.fn(async () => undefined), changeTrip: vi.fn(async () => null), saveTrips: vi.fn(async () => null), skipTrip: vi.fn(), pauseTrip: vi.fn(), removeTrip: vi.fn(), goTrip: vi.fn(), ...over };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<TripsCard state={{ trips, driver: {}, busy: null } as never} actions={actions as never} onShift={false} />, host);
    });
    await settle();
    return actions;
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const row = (id: string) => host.querySelector(`[data-trip="${id}"]`)!;
  const pressed = (sheet: Element) => [...sheet.querySelectorAll('.field button')].filter((b) => b.className.includes('primary')).map((b) => b.textContent);

  it('changes a trip where it stands: the sheet opens with its days, time and name; only what changed is typed', async () => {
    const actions = await mount([trip()]);
    await tap(withText(row('trip_out'), 'button', t('driver.trips.change')));
    const sheet = document.querySelector('[data-trip-sheet="change"]')!;
    expect(document.body.textContent).toContain(t('driver.trips.changeTitle'));
    expect(pressed(sheet)).toEqual([t('driver.trips.day.1'), t('driver.trips.day.3'), t('driver.trips.day.5')]);
    expect((sheet.querySelector('#trip-time') as HTMLInputElement).value).toBe('05:30');
    expect((sheet.querySelector('#trip-name') as HTMLInputElement).value).toBe('Morning run');
    // The way back is a trip of its own: no time for it is asked here.
    expect(sheet.querySelector('#trip-back')).toBeNull();
    await type(sheet.querySelector('#trip-time'), '06:15');
    await tap(withText(sheet, 'button', t('driver.trips.day.6')));
    await type(sheet.querySelector('#trip-name'), '');
    await tap(withText(sheet, 'button', t('driver.trips.saveGo')));
    await settle();
    expect(actions.changeTrip).toHaveBeenCalledTimes(1);
    expect(actions.changeTrip).toHaveBeenCalledWith(expect.objectContaining({ tripId: 'trip_out' }), {
      days: [1, 3, 5, 6],
      zone: 'Africa/Nairobi',
      fromLabel: 'Nairobi',
      fromLat: A.lat,
      fromLng: A.lng,
      toLabel: 'Nakuru',
      toLat: B.lat,
      toLng: B.lng,
      startTime: '06:15',
      // Given back empty: the name is taken off.
      name: '',
    });
    expect(actions.saveTrips).not.toHaveBeenCalled();
    expect(document.querySelector('[data-trip-sheet]')).toBeNull();
  });

  it('a change that did not go says so in the sheet, and the sheet stays open with what was typed', async () => {
    const refusal = { code: 'INVALID_INPUT', status: 400, title: 'Refused', detail: 'Choose at least one day', retryable: false };
    const actions = await mount([trip()], { changeTrip: vi.fn(async () => refusal) });
    await tap(withText(row('trip_out'), 'button', t('driver.trips.change')));
    const sheet = () => document.querySelector('[data-trip-sheet="change"]');
    const before = sheet()!.textContent!.length;
    await type(sheet()!.querySelector('#trip-time'), '07:45');
    await tap(withText(sheet()!, 'button', t('driver.trips.saveGo')));
    await settle();
    expect(actions.changeTrip).toHaveBeenCalledTimes(1);
    expect(sheet()).not.toBeNull();
    expect(sheet()!.textContent!.length).toBeGreaterThan(before);
    expect((sheet()!.querySelector('#trip-time') as HTMLInputElement).value).toBe('07:45');
  });

  it('adds the way back in one tap from the trip: its ends turned round, on the same days', async () => {
    const actions = await mount([trip()]);
    await tap(withText(row('trip_out'), 'button', t('driver.trips.addBack')));
    const sheet = document.querySelector('[data-trip-sheet="new"]')!;
    expect(sheet.textContent).toContain(t('driver.trips.sheetBody', { from: 'Nakuru', to: 'Nairobi' }));
    expect(pressed(sheet)).toEqual([t('driver.trips.day.1'), t('driver.trips.day.3'), t('driver.trips.day.5')]);
    expect((sheet.querySelector('#trip-time') as HTMLInputElement).value).toBe('16:00');
    await type(sheet.querySelector('#trip-time'), '17:00');
    await tap(withText(sheet, 'button', t('driver.trips.saveGo')));
    await settle();
    expect(actions.saveTrips).toHaveBeenCalledTimes(1);
    const bodies = (actions.saveTrips as ReturnType<typeof vi.fn>).mock.calls[0][0] as Array<Record<string, unknown>>;
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ fromLabel: 'Nakuru', toLabel: 'Nairobi', fromLat: B.lat, toLat: A.lat, days: [1, 3, 5], startTime: '17:00' });
    expect(actions.changeTrip).not.toHaveBeenCalled();
  });

  it('offers the way back only where there is none yet, and nothing to change on a trip the fleet set', async () => {
    const back = trip({ tripId: 'trip_back', from: B, to: A, startTime: '16:00', name: undefined });
    const fleets = trip({ tripId: 'trip_fleet', setBy: 'fleet', mine: false, from: A, to: { label: 'Thika', lat: -1.03, lng: 37.07 } });
    await mount([trip(), back, fleets]);
    for (const id of ['trip_out', 'trip_back']) {
      expect(withText(row(id), 'button', t('driver.trips.change'))).toBeTruthy();
      expect(withText(row(id), 'button', t('driver.trips.addBack'))).toBeFalsy();
    }
    expect(withText(row('trip_fleet'), 'button', t('driver.trips.change'))).toBeFalsy();
    expect(withText(row('trip_fleet'), 'button', t('driver.trips.addBack'))).toBeFalsy();
  });
});
