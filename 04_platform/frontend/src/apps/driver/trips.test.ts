import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { draftOf, hasWayBack, nextWords, routeBody, routeTitle, startOf, tripDaysWords, tripsInOrder, wayBackOf, withTrip, type SavedTrip } from './trips';

/*
 * 2026-11-12 — SAVED TRIPS (the owner: "driving route a to b monday to saturday from 5:30 AM and from b to a monday to
 * saturday from 16:00 PM"): what the Driver app says of a trip. 2026-12-03 — ONE LIST OF ROUTES (the owner: "like a contact
 * page … Next time they can just choose that route from their current location to a saved destination"): a route is a
 * trip that may have no days, may start where the phone is, and is sent whole each time.
 */
const A = { label: 'Nairobi', lat: -1.286, lng: 36.817 };
const B = { label: 'Nakuru', lat: -0.303, lng: 36.08 };
const trip = (over: Partial<SavedTrip> = {}): SavedTrip =>
  ({ tripId: 'trip_out', setBy: 'driver', from: A, to: B, days: [1, 3, 5], startTime: '05:30', zone: 'Africa/Nairobi', paused: false, skips: [], mine: true, ...over }) as SavedTrip;

describe('a saved trip, said', () => {
  it('says its days short, Sunday first', () => {
    expect(tripDaysWords([1, 2, 3, 4, 5, 6], t, 'driver.trips')).toBe('Mon–Sat');
    expect(tripDaysWords([5, 1, 3], t, 'driver.trips')).toBe('Mon, Wed, Fri');
    expect(tripDaysWords([0, 1, 2, 3, 4, 5, 6], t, 'driver.trips')).toBe('Every day');
    expect(tripDaysWords([0, 6], t, 'driver.trips')).toBe('Sun, Sat');
  });
  it('says when it next runs: today, tomorrow, or its weekday', () => {
    expect(nextWords({ day: '2026-11-12', clock: '16:00' }, '2026-11-12', t, 'driver.trips')).toBe('today at 16:00');
    expect(nextWords({ day: '2026-11-13', clock: '05:30' }, '2026-11-12', t, 'driver.trips')).toBe('tomorrow at 05:30');
    expect(nextWords({ day: '2026-11-16', clock: '05:30' }, '2026-11-12', t, 'driver.trips')).toBe('Mon 16 at 05:30');
    expect(nextWords(undefined, '2026-11-12', t, 'driver.trips')).toBeNull();
  });
  it('is called by its name where it has one, else by where it goes', () => {
    expect(routeTitle(trip())).toBe('Nakuru');
    expect(routeTitle(trip({ name: ' Morning run ' }))).toBe('Morning run');
    expect(routeTitle(trip({ name: '  ' }))).toBe('Nakuru');
  });
});

describe('a route, sent', () => {
  it('sends all of it, each time: a field left out would be a field taken off', () => {
    expect(routeBody({ from: A, fromHere: false, to: B, days: [5, 1, 3, 1], startTime: '05:30', zone: 'Africa/Nairobi', name: ' Morning run ' })).toEqual({
      name: 'Morning run',
      fromLabel: 'Nairobi',
      fromLat: A.lat,
      fromLng: A.lng,
      toLabel: 'Nakuru',
      toLat: B.lat,
      toLng: B.lng,
      days: [1, 3, 5],
      startTime: '05:30',
      zone: 'Africa/Nairobi',
      minEarn: 0,
    });
    // No name given goes as empty: the server takes an empty name as one taken off.
    expect(routeBody({ from: A, fromHere: false, to: B, days: [1], startTime: '05:30' })).toMatchObject({ name: '' });
  });
  it('a route with no days sends no time, whatever is held; one that starts where the phone is says so', () => {
    const body = routeBody({ from: { ...A, label: 'Where I saved it' }, fromHere: true, to: B, days: [], startTime: '05:30' })!;
    expect(body).toMatchObject({ days: [], fromHere: true, fromLabel: 'Where I saved it' });
    expect(body).not.toHaveProperty('startTime');
    expect(routeBody({ from: A, fromHere: false, to: B, days: [] })).not.toHaveProperty('fromHere');
  });
  it('is nothing until complete: both ends named, and a time where there are days', () => {
    expect(routeBody({ from: A, fromHere: false, to: { ...B, label: ' ' }, days: [] })).toBeNull();
    expect(routeBody({ from: { ...A, label: '' }, fromHere: false, to: B, days: [] })).toBeNull();
    expect(routeBody({ from: A, fromHere: false, to: B, days: [1] })).toBeNull();
    expect(routeBody({ from: A, fromHere: false, to: B, days: [1], startTime: '5:30' })).toBeNull();
    expect(routeBody({ from: A, fromHere: false, to: B, days: [9] })).not.toBeNull();
  });
  it('sends the least a load must pay on the route, and nothing as 0: a field left out would be one kept', () => {
    expect(routeBody({ from: A, fromHere: false, to: B, days: [], minEarn: 2500 })).toMatchObject({ minEarn: 2500 });
    expect(routeBody({ from: A, fromHere: false, to: B, days: [] })).toMatchObject({ minEarn: 0 });
    expect(routeBody({ from: A, fromHere: false, to: B, days: [], minEarn: -5 })).toMatchObject({ minEarn: 0 });
    expect(routeBody({ ...draftOf(trip({ minEarn: 900 })), days: [] })).toMatchObject({ minEarn: 900 });
  });
  it('changes one thing about a route and sends the rest as it stands', () => {
    const it2 = trip({ name: 'Morning run', fromHere: true });
    expect(routeBody({ ...draftOf(it2), days: [] })).toEqual({ name: 'Morning run', fromLabel: 'Nairobi', fromLat: A.lat, fromLng: A.lng, toLabel: 'Nakuru', toLat: B.lat, toLng: B.lng, days: [], fromHere: true, zone: 'Africa/Nairobi', minEarn: 0 });
  });
  it('turns a route round for its way back: on the same days at the time given, or with none', () => {
    expect(wayBackOf(trip(), '16:00')).toEqual({ from: B, fromHere: false, to: A, days: [1, 3, 5], startTime: '16:00', zone: 'Africa/Nairobi' });
    expect(wayBackOf(trip())).toMatchObject({ from: B, to: A, days: [] });
  });
});

describe('where a route is gone on from', () => {
  const here = { lat: -1.0, lng: 36.5 };
  it('its own start, where it has one — whatever the phone says', () => {
    expect(startOf(trip(), here, 'Where I am now')).toEqual({ from: A, saved: false });
  });
  it('where the phone is, for one that starts there; standing at its end, nowhere', () => {
    expect(startOf(trip({ fromHere: true }), here, 'Where I am now')).toEqual({ from: { label: 'Where I am now', lat: -1.0, lng: 36.5 }, saved: false });
    expect(startOf(trip({ fromHere: true }), { lat: B.lat + 0.0005, lng: B.lng }, 'Where I am now')).toEqual({ there: true });
  });
  it('with no position, where it was saved — unless it was saved at its end', () => {
    expect(startOf(trip({ fromHere: true }), null, 'Where I am now')).toEqual({ from: A, saved: true });
    expect(startOf(trip({ fromHere: true, from: { ...B, label: 'Where I saved it' } }), null, 'Where I am now')).toEqual({ noHere: true });
  });
});

describe('the list held on the phone', () => {
  it('is read like contacts: by what each route is called, whatever runs next', () => {
    const market = trip({ tripId: 'trip_m', to: { label: 'market', lat: 0, lng: 37 }, days: [], startTime: undefined });
    const nakuru = trip({ tripId: 'trip_n', next: { day: '2026-12-04', clock: '05:30', at: '2026-12-04T02:30:00.000Z' } });
    const depot = trip({ tripId: 'trip_d', name: 'Depot', next: { day: '2026-12-09', clock: '05:30', at: '2026-12-09T02:30:00.000Z' } });
    expect(tripsInOrder([nakuru, market, depot]).map((x) => x.tripId)).toEqual(['trip_d', 'trip_m', 'trip_n']);
    // Two with one name: by the time they leave, then for good.
    const late = trip({ tripId: 'trip_late', startTime: '16:00' });
    expect(tripsInOrder([late, trip()]).map((x) => x.tripId)).toEqual(['trip_out', 'trip_late']);
  });
  it('takes the server’s answer for one route and puts it where its name puts it', () => {
    const out = trip();
    const back = trip({ tripId: 'trip_back', from: B, to: A });
    expect(withTrip([out, back], { ...out, paused: true }).map((x) => [x.tripId, x.paused])).toEqual([['trip_back', false], ['trip_out', true]]);
    expect(withTrip(null, out)).toEqual([out]);
    // Renamed, it moves: the list is put in order, not added to.
    expect(withTrip([back, out], { ...back, name: 'Zebra road' }).map((x) => x.tripId)).toEqual(['trip_out', 'trip_back']);
    expect(withTrip([back, out], { ...out, name: 'Aardvark lane' }).map((x) => x.tripId)).toEqual(['trip_out', 'trip_back']);
  });
  it('knows a route whose way back is saved: from its end to its start, or to its start from wherever the phone is', () => {
    const out = trip();
    const elsewhere = trip({ tripId: 'trip_x', from: B, to: { label: 'Eldoret', lat: 0.514, lng: 35.27 } });
    expect(hasWayBack(out, [out, trip({ tripId: 'trip_back', from: B, to: A })])).toBe(true);
    expect(hasWayBack(out, [out, trip({ tripId: 'trip_home', from: { label: 'Where I saved it', lat: 0, lng: 0 }, to: A, fromHere: true })])).toBe(true);
    expect(hasWayBack(out, [out, elsewhere])).toBe(false);
    expect(hasWayBack(out, [out])).toBe(false);
  });
});
