// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import './english';
import { cutOffBody, cutOffDaysLine, cutOffForm, cutOffFormOk, loadOutBagLine, loadOutPage, loadOutVehicle, nextCutOffLine, stopName, stopsClosingSoon, type HubCutOffStop, type HubCutOffsView, type HubLoadOutView } from './outOnTime';

/*
 * 2026-12-08 — OUT ON TIME IN THE HUB APP (hub plan part 5). Held to here: a stop's week is edited Sunday first and sent with only
 * the days that have a time; a time that is not one is not saved; the half hour before a cut-off is said only for a stop with
 * bags; the load-out list on paper says the vehicle, the driver, each bag with its seal and parcels — escaped, in black on white,
 * never a colour.
 */
const stop = (over: Partial<HubCutOffStop> = {}): HubCutOffStop => ({ nextStopId: 's1', label: 'Nakuru', kind: 'pudo', days: {}, bags: 0, parcels: 0, ...over });

describe('cut-off times, as the Hub app says them', () => {
  it('edits a week Sunday first, and sends only the days with a time', () => {
    const form = cutOffForm({ mon: '16:00', fri: '09:30' });
    expect(Object.keys(form)).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
    expect(form).toMatchObject({ sun: '', mon: '16:00', fri: '09:30' });
    expect(cutOffBody({ ...form, tue: ' 08:00 ' })).toEqual({ mon: '16:00', tue: '08:00', fri: '09:30' });
    expect(cutOffBody(cutOffForm(undefined))).toEqual({});
  });

  it('saves no time that is not one', () => {
    expect(cutOffFormOk(cutOffForm({ mon: '16:00' }))).toBe(true);
    expect(cutOffFormOk({ ...cutOffForm(undefined), wed: '24:00' })).toBe(false);
    expect(cutOffFormOk({ ...cutOffForm(undefined), wed: '4pm' })).toBe(false);
  });

  it('says a stop’s days and its next one, and the stop with its bay', () => {
    expect(cutOffDaysLine(stop(), t)).toBe('No cut-off');
    expect(cutOffDaysLine(stop({ days: { fri: '12:00', mon: '16:00' } }), t)).toBe('Mon 16:00 · Fri 12:00');
    expect(nextCutOffLine(stop(), t)).toBeNull();
    expect(nextCutOffLine(stop({ next: { day: '2026-12-08', weekday: 'tue', clock: '16:00', at: '2026-12-08T13:00:00.000Z' } }), t)).toBe('Next: Tue 16:00');
    expect(stopName(stop({ bay: 'Bay 4' }))).toBe('Nakuru (Bay 4)');
  });

  it('says the half hour before a cut-off only for a stop with bags filling', () => {
    const soon = { day: '2026-12-08', weekday: 'tue' as const, clock: '16:00', at: '2026-12-08T13:00:00.000Z', soon: true };
    const view: HubCutOffsView = { mdpId: 'm', required: true, missing: false, stops: [stop({ nextStopId: 'a', next: soon, bags: 2, parcels: 5 }), stop({ nextStopId: 'b', next: soon }), stop({ nextStopId: 'c', next: { ...soon, soon: undefined }, bags: 1 })] };
    expect(stopsClosingSoon(view).map((s) => s.nextStopId)).toEqual(['a']);
    expect(stopsClosingSoon(null)).toEqual([]);
  });
});

describe('the load-out list', () => {
  const list: HubLoadOutView = {
    loadOutId: 'lo_1',
    mdpId: 'MDP-1',
    hubName: 'Central <Sort>',
    driverDid: 'did:driver:juma',
    driverName: 'Juma',
    plate: 'KDA 123A',
    trailerPlate: 'ZD 9',
    bags: [
      { code: 'BAG-1', to: 'Nakuru', closedWith: 'seal', sealNumber: 'KE 123', parcels: ['P1', 'P2'] },
      { code: 'BAG-2', closedWith: 'photo', parcels: ['P3'] },
    ],
    parcels: 3,
    at: '2026-12-08T10:00:00.000Z',
    by: 'Otieno',
  };

  it('says the vehicle with its trailer, and each bag’s stop, seal and parcels', () => {
    expect(loadOutVehicle(list, t)).toBe('KDA 123A with trailer ZD 9');
    expect(loadOutVehicle({ ...list, plate: undefined }, t)).toBe('No plate kept');
    expect(loadOutBagLine(list.bags[0], t)).toBe('to Nakuru · seal KE 123 · 2 parcels');
    expect(loadOutBagLine(list.bags[1], t)).toBe('closed on a photo · 1 parcel');
  });

  it('prints the vehicle, the driver, the time and each bag — escaped, black on white, with a line to sign', () => {
    const page = loadOutPage(list, t, 'en', '8 Dec 2026, 13:00');
    expect(page).toContain('Load-out list — Central &lt;Sort&gt;');
    expect(page).not.toContain('<Sort>');
    for (const said of ['KDA 123A with trailer ZD 9', 'Juma', '8 Dec 2026, 13:00', 'Otieno', '2 bags, 3 parcels', 'BAG-1', 'KE 123', 'P1, P2', 'BAG-2', 'closed on a photo', 'Driver’s signature']) expect(page).toContain(said);
    // Never confirmed yet: not said as confirmed.
    expect(page).not.toContain('Confirmed by the driver');
    expect(loadOutPage({ ...list, confirmedAt: '2026-12-08T10:05:00.000Z' }, t, 'en', 'x')).toContain('Confirmed by the driver');
    // Black on white: no colour but those two.
    const colours = page.match(/#[0-9a-f]{3,6}\b/gi) ?? [];
    expect(new Set(colours.map((c) => c.toLowerCase()))).toEqual(new Set(['#fff', '#000']));
  });
});
