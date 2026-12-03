// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { phoneZone, type SavedTrip } from './trips';
import { RoutesList, routeLine, timesLine } from './screens/Routes';
import { forgetTrips, keepTrips, keptTrips, markNearPending, nearPending, saveNearEarn, savedNearEarn } from './storage';
import { forgetFix } from '../../shared/position';
import { cash } from '../../shared/money';

// The map's own library is not what is tested here: the sheet it sits in is.
vi.mock('../../shared/ui/PlaceMapLeaflet', () => ({ PlaceMapLeaflet: () => null }));

/*
 * 2026-12-03 — MY ROUTES, TAPPED THROUGH (the owner, after signing in as a driver: "it should (like a contact page) open a
 * list with routes and a clear + Add new route. That opens a new slide up with a route name, starting point input field which
 * is by default the actual current location (Use my location). Heading to … Just the 'Find it on the map' btn is enough. And
 * a CTA Save this route. Next time they can just choose that route from their current location to a saved destination").
 */
const A = { label: 'Nairobi', lat: -1.286, lng: 36.817 };
const B = { label: 'Nakuru', lat: -0.303, lng: 36.08 };
const HERE = { lat: -1.1, lng: 36.6 };
const trip = (over: Partial<SavedTrip> = {}): SavedTrip =>
  ({ tripId: 'trip_out', setBy: 'driver', name: 'Morning run', from: A, to: B, days: [1, 3, 5], startTime: '05:30', zone: 'Africa/Nairobi', paused: false, skips: [], mine: true, next: { day: '2026-12-04', clock: '05:30', at: '2026-12-04T02:30:00.000Z' }, ...over }) as SavedTrip;
const route = (over: Partial<SavedTrip> = {}): SavedTrip => trip({ tripId: 'route_market', name: undefined, from: { label: 'Where I saved it', lat: HERE.lat, lng: HERE.lng }, fromHere: true, to: { label: 'Market', lat: -1.2, lng: 36.9 }, days: [], startTime: undefined, next: undefined, ...over });

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const type = async (el: Element | null, value: string) => {
  await act(async () => {
    (el as HTMLInputElement).value = value;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
/** Each time the phone is asked where it is. */
const asked = vi.fn();
/** The phone says where it is — or cannot. */
function phoneAt(point: { lat: number; lng: number } | null) {
  const geo = point
    ? { getCurrentPosition: (ok: (p: unknown) => void) => (asked(), ok({ coords: { latitude: point.lat, longitude: point.lng, accuracy: 10 }, timestamp: Date.now() })) }
    : undefined;
  Object.defineProperty(globalThis.navigator, 'geolocation', { value: geo, configurable: true });
  if (!point) delete (globalThis.navigator as { geolocation?: unknown }).geolocation;
}

describe('“My routes”, tapped through', () => {
  let host: HTMLElement;
  const mount = async (trips: SavedTrip[] | null, { onShift = false, over = {}, state = {} }: { onShift?: boolean; over?: Record<string, unknown>; state?: Record<string, unknown> } = {}) => {
    const actions = {
      loadTrips: vi.fn(async () => undefined),
      goTrip: vi.fn(async () => undefined),
      saveTrip: vi.fn(async (body: Record<string, unknown>) => ({ trip: route({ tripId: 'route_new', to: { label: String(body.toLabel), lat: Number(body.toLat), lng: Number(body.toLng) } }) })),
      changeTrip: vi.fn(async () => null),
      skipTrip: vi.fn(async () => undefined),
      pauseTrip: vi.fn(async () => undefined),
      removeTrip: vi.fn(async () => undefined),
      findNearby: vi.fn(async () => undefined),
      setRadius: vi.fn(),
      setNearEarn: vi.fn(),
      geocodePlace: vi.fn(async (q: string) => ({ location: q.startsWith('Depot') ? { lat: A.lat, lng: A.lng } : { lat: B.lat, lng: B.lng }, confidence: 'exact' as const, matched: q })),
      ...over,
    };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<RoutesList state={{ trips, tripsError: null, driver: {}, busy: null, form: { vehicleQr: '', radiusKm: 5, minEarn: '' }, session: { active: onShift, currency: 'KES' }, ...state } as never} actions={actions as never} onShift={onShift} />, host);
    });
    await settle();
    return actions;
  };
  beforeEach(() => {
    // Each test starts with a phone that has said nothing yet: a reading from the test before is no reading of this one.
    forgetFix();
    asked.mockReset();
    phoneAt(HERE);
  });
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const row = (id: string) => host.querySelector(`[data-route="${id}"]`)!;
  const card = () => document.querySelector('[data-route-card]');
  const form = () => document.querySelector('[data-route-form]')!;
  const times = () => document.querySelector('[data-route-times]')!;
  const button = (root: ParentNode, key: Parameters<typeof t>[0], vars?: Record<string, string>) => withText(root, 'button', t(key, vars as never));
  /** "Find it on the map" for where the route goes, and the place the map shows taken. */
  const findAndUse = async (root: Element) => {
    const finds = [...root.querySelectorAll('button')].filter((b) => b.textContent?.trim() === t('driver.route.findOnMap'));
    await tap(finds[finds.length - 1]);
    await settle();
    await tap(button(document, 'place.sheet.use'));
  };

  it('off a shift: each route by its name, and a tap opens it — the way there, and what can be done to it', async () => {
    const actions = await mount([trip(), route()]);
    expect(row('trip_out').textContent).toContain('Morning run');
    expect(row('trip_out').textContent).toContain(t('driver.home.legLine', { from: 'Nairobi', to: 'Nakuru' }));
    // A route with no days has no time line; one that starts where the phone is says so, never where it was saved.
    expect(row('route_market').textContent).toContain(t('driver.home.legLine', { from: t('driver.routes.here'), to: 'Market' }));
    expect(row('route_market').textContent).not.toContain('Where I saved it');
    expect(row('route_market').querySelector('.row__meta')).toBeNull();
    // No pencil off a shift: the row itself opens it, and nothing is gone on.
    expect(host.querySelector('[data-route-more]')).toBeNull();
    await tap(row('route_market').querySelector('[data-route-main]'));
    expect(actions.goTrip).not.toHaveBeenCalled();
    expect(card()!.getAttribute('data-route-card')).toBe('route_market');
    expect(card()!.textContent).toContain(t('driver.routes.offShift'));
    expect(button(card()!, 'driver.trips.go')).toBeFalsy();
    const maps = card()!.querySelector('a.openmaps') as HTMLAnchorElement;
    expect(decodeURIComponent(maps.href)).toContain('-1.2,36.9');
    for (const key of ['driver.routes.change', 'driver.routes.timesAdd', 'driver.trips.delete'] as const) expect(button(card()!, key)).toBeTruthy();
    // Nothing of an alarm on a route that has none; no way back from wherever the phone is.
    for (const key of ['driver.trips.pause', 'driver.trips.skipNext', 'driver.trips.addBack', 'driver.routes.times'] as const) expect(button(card()!, key)).toBeFalsy();
  });

  it('on a shift: one tap on a route goes on it; the pencil opens it, with “Go now”', async () => {
    const actions = await mount([trip(), route()], { onShift: true });
    await tap(row('route_market').querySelector('[data-route-main]'));
    expect(actions.goTrip).toHaveBeenCalledTimes(1);
    expect(actions.goTrip).toHaveBeenCalledWith(expect.objectContaining({ tripId: 'route_market' }));
    expect(card()).toBeNull();
    await tap(row('trip_out').querySelector('[data-route-more]'));
    expect(card()!.getAttribute('data-route-card')).toBe('trip_out');
    expect(row('trip_out').querySelector('[data-route-more]')!.getAttribute('aria-label')).toBe(t('driver.routes.moreAria', { name: 'Morning run' }));
    await tap(button(card()!, 'driver.trips.go'));
    await settle();
    expect(actions.goTrip).toHaveBeenLastCalledWith(expect.objectContaining({ tripId: 'trip_out' }));
    expect(card()).toBeNull();
  });

  it('adds a route in the owner’s order — its name, where the phone is, the place found on the map — and on a shift goes on it', async () => {
    const actions = await mount([], { onShift: true });
    expect(host.textContent).toContain(t('driver.routes.none'));
    await tap(withText(host, 'button', t('driver.routes.add')));
    await settle();
    expect(document.body.textContent).toContain(t('driver.routes.addTitle'));
    expect(form().getAttribute('data-route-form')).toBe('new');
    expect(form().querySelector('[data-route-start]')!.getAttribute('data-route-start')).toBe('here');
    expect(form().textContent).toContain(t('driver.route.hereLabel'));
    // The order the owner asked for: the name, where it starts, where it goes — and no second name field.
    const text = form().textContent!;
    expect(text.indexOf(t('driver.routes.name'))).toBeLessThan(text.indexOf(t('driver.route.fromLabel')));
    expect(text.indexOf(t('driver.route.fromLabel'))).toBeLessThan(text.indexOf(t('driver.route.toLabel')));
    expect(form().querySelectorAll('input').length).toBe(1);
    expect(form().querySelector('select')).toBeNull();
    const save = () => button(form(), 'driver.routes.save') as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    await type(form().querySelector('#route-name'), 'Nakuru market');
    expect(save().disabled).toBe(true); // named, not yet on the map
    await findAndUse(form());
    expect(actions.geocodePlace).toHaveBeenCalledWith('Nakuru market');
    expect(save().disabled).toBe(false);
    expect(form().textContent).toContain(t('driver.routes.saveGoHint'));
    await tap(save());
    await settle();
    expect(actions.saveTrip).toHaveBeenCalledTimes(1);
    expect(actions.saveTrip).toHaveBeenCalledWith({ name: '', fromLabel: t('driver.routes.savedStart'), fromLat: HERE.lat, fromLng: HERE.lng, toLabel: 'Nakuru market', toLat: B.lat, toLng: B.lng, days: [], fromHere: true, minEarn: 0, ...(phoneZone() ? { zone: phoneZone() } : {}) });
    expect(document.querySelector('[data-route-form]')).toBeNull();
    expect(actions.goTrip).toHaveBeenCalledWith(expect.objectContaining({ tripId: 'route_new' }));
  });

  it('a phone that cannot say where it is does not stop a route: saved to start where the phone is next time; off a shift, nothing is gone on', async () => {
    phoneAt(null);
    const actions = await mount([]);
    await tap(withText(host, 'button', t('driver.routes.add')));
    await settle();
    expect(form().textContent).toContain(t('driver.routes.locOff'));
    expect(button(form(), 'driver.route.locUse')).toBeTruthy();
    expect(form().textContent).not.toContain(t('driver.routes.saveGoHint'));
    await type(form().querySelector('#route-name'), 'Nakuru market');
    await findAndUse(form());
    await tap(button(form(), 'driver.routes.save'));
    await settle();
    expect(actions.saveTrip).toHaveBeenCalledWith(expect.objectContaining({ fromHere: true, fromLat: B.lat, fromLng: B.lng, toLat: B.lat }));
    expect(actions.goTrip).not.toHaveBeenCalled();
  });

  it('starts somewhere else: a start named and pinned is sent as its own, and “Use my location” takes it back', async () => {
    const actions = await mount([]);
    await tap(withText(host, 'button', t('driver.routes.add')));
    await settle();
    await tap(button(form(), 'driver.routes.elsewhere'));
    expect(form().querySelector('[data-route-start]')!.getAttribute('data-route-start')).toBe('named');
    await type(form().querySelector('#route-name'), 'Nakuru market');
    await type(form().querySelector('#route-from'), 'Depot gate');
    const findFrom = [...form().querySelectorAll('button')].find((b) => b.textContent?.trim() === t('driver.route.findOnMap'))!;
    await tap(findFrom);
    await settle();
    await tap(button(document, 'place.sheet.use'));
    await findAndUse(form());
    await tap(button(form(), 'driver.routes.save'));
    await settle();
    const body = actions.saveTrip.mock.calls[0][0] as Record<string, unknown>;
    expect(body).toMatchObject({ fromLabel: 'Depot gate', fromLat: A.lat, fromLng: A.lng, toLabel: 'Nakuru market', toLat: B.lat });
    expect(body).not.toHaveProperty('fromHere');
  });

  it('a route that did not save says so in the sheet, and the sheet stays with what was typed', async () => {
    const refusal = { code: 'INVALID_STATE', status: 409, title: 'Refused', detail: 'At most 20 trips', retryable: false };
    const actions = await mount([], { over: { saveTrip: vi.fn(async () => ({ failed: refusal })) } });
    await tap(withText(host, 'button', t('driver.routes.add')));
    await settle();
    await type(form().querySelector('#route-name'), 'Nakuru market');
    await findAndUse(form());
    const before = form().textContent!.length;
    await tap(button(form(), 'driver.routes.save'));
    await settle();
    expect(actions.saveTrip).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-route-form]')).not.toBeNull();
    expect(form().textContent!.length).toBeGreaterThan(before);
    expect((form().querySelector('#route-name') as HTMLInputElement).value).toBe('Nakuru market');
  });

  it('changes a route where it stands: everything it has goes back; a name of its own is kept until it is changed', async () => {
    const actions = await mount([trip()], { onShift: true });
    await tap(row('trip_out').querySelector('[data-route-more]'));
    await tap(button(card()!, 'driver.routes.change'));
    await settle();
    expect(form().getAttribute('data-route-form')).toBe('change');
    expect((form().querySelector('#route-name') as HTMLInputElement).value).toBe('Morning run');
    expect(form().querySelector('[data-route-start]')!.getAttribute('data-route-start')).toBe('named');
    await tap(button(form(), 'driver.routes.save'));
    await settle();
    expect(actions.changeTrip).toHaveBeenLastCalledWith(expect.objectContaining({ tripId: 'trip_out' }), { name: 'Morning run', fromLabel: 'Nairobi', fromLat: A.lat, fromLng: A.lng, toLabel: 'Nakuru', toLat: B.lat, toLng: B.lng, days: [1, 3, 5], startTime: '05:30', zone: 'Africa/Nairobi', minEarn: 0 });
    // Renamed: the new name is where it goes, and the old name is taken off.
    await tap(row('trip_out').querySelector('[data-route-more]'));
    await tap(button(card()!, 'driver.routes.change'));
    await settle();
    await type(form().querySelector('#route-name'), 'Nakuru town');
    await tap(button(form(), 'driver.routes.save'));
    await settle();
    expect(actions.changeTrip).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ name: '', toLabel: 'Nakuru town', toLat: B.lat, days: [1, 3, 5] }));
  });

  it('days and a time make a route a trip; taken off again, it stays a route', async () => {
    const actions = await mount([route(), trip()]);
    await tap(row('route_market').querySelector('[data-route-main]'));
    await tap(button(card()!, 'driver.routes.timesAdd'));
    expect(times().textContent).toContain(t('driver.routes.timesNone'));
    expect(times().querySelector('#trip-time')).toBeNull();
    await tap(withText(times(), 'button', t('driver.trips.day.1')));
    await tap(withText(times(), 'button', t('driver.trips.day.3')));
    expect((times().querySelector('#trip-time') as HTMLInputElement).value).toBe('05:30');
    await type(times().querySelector('#trip-time'), '06:00');
    await tap(withText(times(), 'button', t('driver.trips.saveGo')));
    await settle();
    expect(actions.changeTrip).toHaveBeenLastCalledWith(expect.objectContaining({ tripId: 'route_market' }), expect.objectContaining({ days: [1, 3], startTime: '06:00', fromHere: true, toLabel: 'Market' }));
    // A trip with its days all taken off: no time is sent, and it stays.
    await tap(row('trip_out').querySelector('[data-route-main]'));
    await tap(button(card()!, 'driver.routes.times'));
    for (const d of [1, 3, 5]) await tap(withText(times(), 'button', t(`driver.trips.day.${d}` as never)));
    await tap(withText(times(), 'button', t('driver.trips.saveGo')));
    await settle();
    const body = (actions.changeTrip.mock.calls.slice(-1)[0] as unknown[])[1] as Record<string, unknown>;
    expect(body).toMatchObject({ days: [], name: 'Morning run' });
    expect(body).not.toHaveProperty('startTime');
    expect(actions.removeTrip).not.toHaveBeenCalled();
  });

  it('the way back: of a trip, asked its time on the same days; of a route without days, saved at once', async () => {
    const actions = await mount([trip(), route({ tripId: 'route_depot', fromHere: false, from: A, to: { label: 'Depot', lat: -1.3, lng: 36.85 } })]);
    await tap(row('trip_out').querySelector('[data-route-main]'));
    await tap(button(card()!, 'driver.trips.addBack'));
    expect(times().textContent).toContain(t('driver.home.legLine', { from: 'Nakuru', to: 'Nairobi' }));
    expect((times().querySelector('#trip-time') as HTMLInputElement).value).toBe('16:00');
    await tap(withText(times(), 'button', t('driver.trips.saveGo')));
    await settle();
    expect(actions.saveTrip).toHaveBeenLastCalledWith(expect.objectContaining({ fromLabel: 'Nakuru', toLabel: 'Nairobi', days: [1, 3, 5], startTime: '16:00' }));
    await tap(row('route_depot').querySelector('[data-route-main]'));
    await tap(button(card()!, 'driver.trips.addBack'));
    await settle();
    const body = actions.saveTrip.mock.calls.slice(-1)[0][0] as Record<string, unknown>;
    expect(body).toMatchObject({ fromLabel: 'Depot', toLabel: 'Nairobi', days: [] });
    expect(body).not.toHaveProperty('startTime');
    expect(document.querySelector('[data-route-times]')).toBeNull();
  });

  it('a fleet’s driver has no days to give; a trip the fleet set is only read', async () => {
    const fleets = trip({ tripId: 'trip_fleet', setBy: 'fleet', mine: false, name: undefined, to: { label: 'Thika', lat: -1.03, lng: 37.07 } });
    await mount([route(), fleets], { state: { driver: { managerDid: 'did:fleet' } } });
    expect(row('trip_fleet').textContent).toContain(t('driver.trips.byFleet'));
    await tap(row('route_market').querySelector('[data-route-main]'));
    expect(button(card()!, 'driver.routes.timesAdd')).toBeFalsy();
    expect(button(card()!, 'driver.routes.change')).toBeTruthy();
    await tap(row('trip_fleet').querySelector('[data-route-main]'));
    for (const key of ['driver.routes.change', 'driver.routes.times', 'driver.trips.delete', 'driver.trips.pause'] as const) expect(button(card()!, key)).toBeFalsy();
  });

  /*
   * 2026-12-03, later — "LOADS NEAR ME" IS THE FIRST ROW (the owner: "Nr 2 check also the radius of near me. It doesn't look
   * like an actionable km in/decreaser").
   */
  const near = () => host.querySelector('[data-near]')!;
  const nearSheet = () => document.querySelector('[data-near-sheet]')!;

  it('“Loads near me” is the first row, before every route, and says how far it looks and the least it asks', async () => {
    await mount([route(), trip()], { state: { form: { vehicleQr: '', radiusKm: 7, minEarn: '500' } } });
    const rows = [...host.querySelectorAll('[data-near], [data-route]')];
    expect(rows[0].hasAttribute('data-near')).toBe(true);
    expect(rows).toHaveLength(3);
    expect(near().textContent).toContain(t('driver.routes.nearTitle'));
    expect(near().textContent).toContain(t('driver.routes.nearLine', { km: 7 }));
    expect(near().textContent).toContain(t('driver.routes.earnLine', { amount: cash(500, 'KES') }));
    // No switch between two halves of the screen any more.
    expect(document.querySelector('.pmap-toggle')).toBeNull();
  });

  it('off a shift: the row opens how far and the least pay, each kept as it changes; nothing is looked for', async () => {
    const actions = await mount([], { state: { form: { vehicleQr: '', radiusKm: 5, minEarn: '' } } });
    expect(near().querySelector('[data-near-more]')).toBeNull();
    await tap(near().querySelector('[data-near-main]'));
    expect(actions.findNearby).not.toHaveBeenCalled();
    expect(nearSheet().textContent).toContain(t('driver.route.radiusLabel'));
    expect(nearSheet().querySelector('.stepper__val')!.textContent).toBe(t('driver.route.radiusValue', { km: 5 }));
    // Two real buttons, said in words to a screen reader, each a step of one kilometre.
    const less = nearSheet().querySelector('[data-step-less]') as HTMLButtonElement;
    const more = nearSheet().querySelector('[data-step-more]') as HTMLButtonElement;
    expect([less.tagName, less.getAttribute('aria-label'), more.getAttribute('aria-label')]).toEqual(['BUTTON', t('driver.route.radiusLess'), t('driver.route.radiusMore')]);
    expect(less.querySelector('svg')).not.toBeNull();
    await tap(more);
    expect(actions.setRadius).toHaveBeenLastCalledWith(6);
    await tap(less);
    expect(actions.setRadius).toHaveBeenLastCalledWith(4);
    await type(nearSheet().querySelector('#near-earn'), '750');
    expect(actions.setNearEarn).toHaveBeenLastCalledWith('750');
    expect(nearSheet().textContent).toContain(t('driver.routes.nearOffShift'));
    expect(button(nearSheet(), 'driver.route.findNear')).toBeFalsy();
    await tap(button(nearSheet(), 'common.done'));
    expect(document.querySelector('[data-near-sheet]')).toBeNull();
  });

  it('stops at its ends: never under 1 km, never over the most it may look', async () => {
    const actions = await mount([], { state: { form: { vehicleQr: '', radiusKm: 1, minEarn: '' } } });
    await tap(near().querySelector('[data-near-main]'));
    expect((nearSheet().querySelector('[data-step-less]') as HTMLButtonElement).disabled).toBe(true);
    expect((nearSheet().querySelector('[data-step-more]') as HTMLButtonElement).disabled).toBe(false);
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    await mount([], { state: { form: { vehicleQr: '', radiusKm: 15, minEarn: '' } } });
    await tap(near().querySelector('[data-near-main]'));
    expect((nearSheet().querySelector('[data-step-more]') as HTMLButtonElement).disabled).toBe(true);
    expect(nearSheet().textContent).toContain(t('driver.routes.kmRange', { max: 15 }));
    expect(actions.setRadius).not.toHaveBeenCalled();
  });

  it('on a shift: one tap looks near the driver; the pencil opens the sheet, which looks too', async () => {
    const actions = await mount([trip()], { onShift: true });
    await tap(near().querySelector('[data-near-main]'));
    expect(actions.findNearby).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-near-sheet]')).toBeNull();
    expect(near().querySelector('[data-near-more]')!.getAttribute('aria-label')).toBe(t('driver.routes.nearMoreAria'));
    await tap(near().querySelector('[data-near-more]'));
    expect(nearSheet().textContent).not.toContain(t('driver.routes.nearOffShift'));
    await tap(button(nearSheet(), 'driver.route.findNear'));
    await settle();
    expect(actions.findNearby).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[data-near-sheet]')).toBeNull();
    expect(actions.goTrip).not.toHaveBeenCalled();
  });

  it('a route keeps its own least pay: set, shown on its row and in its sheet, and taken off again', async () => {
    const actions = await mount([trip({ minEarn: 2500 }), route()]);
    expect(row('trip_out').textContent).toContain(t('driver.routes.earnLine', { amount: cash(2500, 'KES') }));
    expect(row('route_market').querySelector('.row__meta')).toBeNull(); // none set: nothing said
    await tap(row('route_market').querySelector('[data-route-main]'));
    await tap(button(card()!, 'driver.routes.earnSet'));
    const earn = () => document.querySelector('[data-route-earn]')!;
    expect(earn().textContent).toContain(routeLine(route(), t));
    expect(button(earn(), 'driver.routes.earnAny')).toBeTruthy(); // blank: every load
    await type(earn().querySelector('#route-earn'), '1200');
    await tap(button(earn(), 'driver.trips.saveGo'));
    await settle();
    expect(actions.changeTrip).toHaveBeenLastCalledWith(expect.objectContaining({ tripId: 'route_market' }), expect.objectContaining({ minEarn: 1200, fromHere: true, toLabel: 'Market', days: [] }));
    expect(document.querySelector('[data-route-earn]')).toBeNull();
    // One with an amount: said in its sheet; emptied, it is sent as nothing — taken off.
    await tap(row('trip_out').querySelector('[data-route-main]'));
    expect(card()!.textContent).toContain(t('driver.routes.earnLine', { amount: cash(2500, 'KES') }));
    await tap(button(card()!, 'driver.routes.earnChange'));
    expect((earn().querySelector('#route-earn') as HTMLInputElement).value).toBe('2500');
    await type(earn().querySelector('#route-earn'), '');
    await tap(button(earn(), 'driver.routes.earnAny'));
    await settle();
    expect(actions.changeTrip).toHaveBeenLastCalledWith(expect.objectContaining({ tripId: 'trip_out' }), expect.objectContaining({ minEarn: 0, days: [1, 3, 5], startTime: '05:30', name: 'Morning run' }));
  });

  it('a least pay that did not save says so in its sheet; one the fleet set is only read', async () => {
    const refusal = { code: 'INVALID_INPUT', status: 400, title: 'Refused', detail: 'No', retryable: false };
    const fleets = trip({ tripId: 'trip_fleet', setBy: 'fleet', mine: false, minEarn: 3000 });
    await mount([route(), fleets], { over: { changeTrip: vi.fn(async () => refusal) } });
    await tap(row('route_market').querySelector('[data-route-main]'));
    await tap(button(card()!, 'driver.routes.earnSet'));
    await type(document.querySelector('#route-earn'), '900');
    await tap(button(document.querySelector('[data-route-earn]')!, 'driver.trips.saveGo'));
    await settle();
    expect(document.querySelector('[data-route-earn]')!.textContent).toContain('No');
    await tap(button(document.querySelector('[data-route-earn]')!, 'driver.trips.keep'));
    await tap(row('trip_fleet').querySelector('[data-route-main]'));
    expect(card()!.textContent).toContain(t('driver.routes.earnLine', { amount: cash(3000, 'KES') }));
    expect(button(card()!, 'driver.routes.earnChange')).toBeFalsy();
  });

  it('a new route opens knowing where the phone is, from a reading of the last two minutes, without asking again', async () => {
    // The shift's own watch read the phone a moment ago.
    const { currentPosition } = await import('../../shared/position');
    await currentPosition(100);
    expect(asked).toHaveBeenCalledTimes(1);
    await mount([]);
    await tap(withText(host, 'button', t('driver.routes.add')));
    await settle();
    expect(asked).toHaveBeenCalledTimes(1);
    expect(form().textContent).not.toContain(t('driver.route.locating'));
    expect(form().textContent).not.toContain(t('driver.routes.locOff'));
  });

  it('says it is being read, and says when it cannot be — with a way to ask again', async () => {
    await mount(null);
    expect(host.textContent).toContain(t('common.loading'));
    await act(async () => render(null, host));
    const refusal = { code: 'NETWORK', status: 0, title: 'No connection', detail: 'No connection', retryable: true };
    const actions = await mount(null, { state: { tripsError: refusal } });
    expect(host.textContent).not.toContain(t('common.loading'));
    expect(withText(host, 'button', t('driver.routes.add'))).toBeTruthy();
    const before = actions.loadTrips.mock.calls.length;
    await tap(withText(host, 'button', t('common.retry')));
    expect(actions.loadTrips.mock.calls.length).toBe(before + 1);
  });
});

describe('a route, said in a line', () => {
  it('from where the phone is, or from its own start; its days and time, or nothing', () => {
    expect(routeLine(route(), t)).toBe(t('driver.home.legLine', { from: t('driver.routes.here'), to: 'Market' }));
    expect(routeLine(trip(), t)).toBe(t('driver.home.legLine', { from: 'Nairobi', to: 'Nakuru' }));
    expect(timesLine(route(), '2026-12-03', t)).toBeNull();
    expect(timesLine(trip(), '2026-12-03', t)).toBe(`${t('driver.trips.line', { time: '05:30', days: 'Mon, Wed, Fri' })} · ${t('driver.trips.next', { when: t('driver.trips.tomorrow', { clock: '05:30' }) })}`);
    expect(timesLine(trip({ paused: true }), '2026-12-03', t)).toContain(t('driver.trips.paused'));
  });
});

describe('the list kept on the phone, and the two drop-down lists gone', () => {
  it('keeps the list per driver, gives it back, and forgets it at sign-out', () => {
    keepTrips('did:a', [trip()]);
    expect(keptTrips<SavedTrip>('did:a')![0].tripId).toBe('trip_out');
    expect(keptTrips('did:b')).toBeNull();
    forgetTrips('did:a');
    expect(keptTrips('did:a')).toBeNull();
    localStorage.setItem('glos-driver-trips:did:c', 'not json');
    expect(keptTrips('did:c')).toBeNull();
    // Something kept that is not a list is no list at all.
    localStorage.setItem('glos-driver-trips:did:d', '{"tripId":"trip_out"}');
    expect(keptTrips('did:d')).toBeNull();
  });
  it('keeps the least a load near me must pay, per driver, until it is taken off (2026-12-03)', () => {
    saveNearEarn('did:a', 750);
    expect(savedNearEarn('did:a')).toBe(750);
    expect(savedNearEarn('did:b')).toBeNull();
    saveNearEarn('did:a', undefined);
    expect(savedNearEarn('did:a')).toBeNull();
    expect(localStorage.getItem('glos-driver-near-earn:did:a')).toBeNull();
    localStorage.setItem('glos-driver-near-earn:did:c', '0');
    expect(savedNearEarn('did:c')).toBeNull();
    localStorage.setItem('glos-driver-near-earn:did:c', 'lots');
    expect(savedNearEarn('did:c')).toBeNull();
  });
  it('marks near me as not yet sent to the account, per driver, until it is (2026-12-03)', () => {
    expect(nearPending('did:a')).toBe(false);
    markNearPending('did:a', true);
    expect(nearPending('did:a')).toBe(true);
    expect(nearPending('did:b')).toBe(false);
    markNearPending('did:a', false);
    expect(nearPending('did:a')).toBe(false);
    expect(localStorage.getItem('glos-driver-near-pending:did:a')).toBeNull();
  });
  it('kept as it changes in the hook, on the phone and the account, and read back at the next start without writing over what is typed', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8').replace(/\r\n/g, '\n');
    const part = (from: string, to: string) => hook.slice(hook.indexOf(from), hook.indexOf(to));
    const radius = part('const setRadius = useCallback(', 'const setNearEarn = useCallback(');
    const earn = part('const setNearEarn = useCallback(', '/* -------------------------------------------------------------- mutations */');
    expect(radius).toContain('if (did) saveRadius(did, radiusKm);');
    expect(earn).toContain('if (did) saveNearEarn(did, minEarnFilter(minEarn));');
    // 2026-12-03 — and to the account, a moment after the last change: marked unsent first, sent once.
    for (const set of [radius, earn]) expect(set).toContain('keepNear();');
    const keep = part('const keepNear = useCallback(', 'const setRadius = useCallback(');
    expect(keep).toContain('markNearPending(did, true);');
    expect(keep).toContain('clearTimeout(nearTimer.current)');
    expect(keep).toContain('void sendNear(f.radiusKm, minEarnFilter(f.minEarn));');
    expect(keep.indexOf('nearSeq.current += 1;')).toBeGreaterThan(-1);
    const send = part('const sendNear = useCallback(', 'const refresh = useCallback(');
    expect(send).toContain('client.api.setNear(did, radiusKm, minEarn ?? 0)');
    // Cleared only by a send that was not overtaken by a later change.
    expect(send).toContain('if (!r.error && mine === nearSeq.current) markNearPending(did, false);');
    expect(send.indexOf('markNearPending(did, true);')).toBeLessThan(send.indexOf('client.api.setNear('));
    // At the next start: the account's, unless the phone holds a change not yet sent — then the phone's goes up.
    const open = part('const refresh = useCallback(', 'Follow the phone while the shift lasts.');
    expect(open).toContain('const near = nearOnOpen(session.near, { radiusKm: savedRadius(did), minEarn: savedNearEarn(did) }, nearPending(did));');
    expect(open).toContain('radiusKm: near.radiusKm,');
    expect(open).toContain("minEarn: s.form.minEarn !== '' ? s.form.minEarn : String(near.minEarn ?? ''),");
    expect(open).toContain('if (near.push) void sendNear(near.radiusKm, near.minEarn);');
    expect(open).toContain('if (session.near && !near.push) {');
    // A held trip that starts where the phone is says so, never where it was saved.
    expect(readFileSync('src/apps/driver/screens/HomeScreen.tsx', 'utf8')).toContain("from: state.pendingTrip.fromHere ? t('driver.routes.here') : state.pendingTrip.from.label");
  });
  it('shows what the phone kept while the server is asked, says a failed read, and forgets it at sign-out', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8').replace(/\r\n/g, '\n');
    const load = hook.slice(hook.indexOf('const loadTrips = useCallback('), hook.indexOf('const putTrip = useCallback('));
    expect(load).toContain('keptTrips<SavedTrip>(did)');
    expect(load).toContain('setState((s) => ({ ...s, tripsError }))');
    expect(load).toContain('keepTrips(did, state.trips)');
    expect(hook.slice(hook.indexOf('const signOut = useCallback('), hook.indexOf('/* ------------------------------------------------------------ navigation */'))).toContain('forgetTrips(did)');
  });
  it('goes on a route from where the phone is only where it starts there; at its end, or with no start at all, sets nothing', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8').replace(/\r\n/g, '\n');
    const go = hook.slice(hook.indexOf('const goTrip = useCallback('), hook.indexOf('const linkedTrip = useRef'));
    // 2026-12-03 — a reading from the last two minutes at once; the phone is asked only where there is none.
    expect(go).toContain("startOf(trip, trip.fromHere ? await herePosition(8_000) : null, t('driver.route.hereLabel'))");
    // What this route asks a load to pay — never a box typed for something else.
    expect(go).toContain('await runSuggest(route.from, route.to, trip.minEarn);');
    expect(go).toContain('tripId: trip.tripId };');
    expect(go).toContain("if ('there' in start) return pushToast(");
    expect(go).toContain("if ('noHere' in start) return pushToast(");
    expect(go).toContain("if (start.saved) pushToast({ tone: 'warn', icon: 'pin', title: t('driver.toast.noLocation'), detail: t('driver.toast.routeFromSaved') });");
    expect(go.indexOf("'noHere' in start")).toBeLessThan(go.indexOf('saveRoute(did, route)'));
  });
  it('puts the server’s answer to every act in the list held: no second read of the whole list', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8').replace(/\r\n/g, '\n');
    const part = (from: string, to: string) => hook.slice(hook.indexOf(from), hook.indexOf(to));
    for (const [from, to] of [
      ['const saveTrip = useCallback(', 'const skipTrip = useCallback('],
      ['const skipTrip = useCallback(', 'const pauseTrip = useCallback('],
      ['const pauseTrip = useCallback(', 'const removeTrip = useCallback('],
      ['const changeTrip = useCallback(', 'const sayLeg = useCallback('],
    ]) {
      expect(part(from, to)).toContain('putTrip(r.data);');
      expect(part(from, to)).not.toContain('loadTrips(');
    }
    expect(part('const putTrip = useCallback(', 'const saveTrip = useCallback(')).toContain('withTrip(s.trips, changed)');
  });
  it('repeats a road gone on from a saved route by going on the route again, from where the phone is now', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8').replace(/\r\n/g, '\n');
    const again = hook.slice(hook.indexOf('const repeatRoute = useCallback('), hook.indexOf('const setOfferIndex = useCallback('));
    expect(again).toContain('const trip = r.tripId ? stateRef.current.trips?.find((x) => x.tripId === r.tripId) : undefined;');
    expect(again).toContain('if (trip) return goTrip(trip);');
    expect(again.indexOf('if (trip) return goTrip(trip);')).toBeLessThan(again.indexOf('client.api.declareLeg('));
    // Near me asks the phone the same way, and is said on the shift at once.
    const near = hook.slice(hook.indexOf('const findNearby = useCallback('), hook.indexOf('const repeatRoute = useCallback('));
    // 2026-12-04 — and checks a reading of no known speed as it goes: the newer one to secondLook, with where it looked.
    expect(near).toContain('const at = await herePosition(10_000, second.moved);');
    expect(near).toContain('const second = secondLook(radiusKm, () => mine === searchSeq.current, (at) => void lookAgainNear(mine, at, radiusKm));');
    expect(near.indexOf('setState((s) => withOffers(s, v));')).toBeLessThan(near.indexOf('second.looked(at);'));
    expect(near.indexOf('second.looked(at);')).toBeGreaterThan(0);
  });

  it('looks again near the driver quietly: never over another search, a failed look, or a list the driver has started through (2026-12-04)', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8').replace(/\r\n/g, '\n');
    const again = hook.slice(hook.indexOf('const lookAgainNear = useCallback('), hook.indexOf('const findNearby = useCallback('));
    expect(again).toContain('if (r.error || mine !== searchSeq.current) return;');
    expect(again).toContain("setState((s) => (s.screen !== 'offers' || s.offerIndex !== 0 ? s : withOffers(s, v)));");
    // Every search for work counts one up, so a second look never lands on a road's offers.
    const route = hook.slice(hook.indexOf('const runSuggest = useCallback('), hook.indexOf('/* ------------------------------------------------- the hold on'));
    expect(route).toContain('searchSeq.current += 1;');
    const near = hook.slice(hook.indexOf('const findNearby = useCallback('), hook.indexOf('const repeatRoute = useCallback('));
    expect(near).toContain('const mine = (searchSeq.current += 1);');
  });
  it('asks nobody for a list of shops and hubs, and shows no drop-down list for a route', () => {
    const hook = readFileSync('src/apps/driver/useDriverApp.ts', 'utf8');
    for (const gone of ['loadNodes', 'submitRoute', 'CUSTOM_PLACE', 'client.api.mdps()']) expect(hook).not.toContain(gone);
    const screen = readFileSync('src/apps/driver/screens/RouteScreen.tsx', 'utf8') + readFileSync('src/apps/driver/screens/Routes.tsx', 'utf8');
    expect(screen).not.toContain('<select');
    // Nor the switch between two halves, a box for every route's least pay, or a "Repeat" of a road the list holds.
    const find = readFileSync('src/apps/driver/screens/RouteScreen.tsx', 'utf8');
    for (const gone of ['pmap-toggle', 'min-earn', 'driver.repeat', 'repeatRoute']) expect(find).not.toContain(gone);
    expect(screen).toContain('<RoutesList state={state} actions={actions} onShift />');
    expect(readFileSync('src/apps/driver/screens/HomeScreen.tsx', 'utf8')).toContain('<RoutesList state={state} actions={actions} onShift={false} />');
  });
});
