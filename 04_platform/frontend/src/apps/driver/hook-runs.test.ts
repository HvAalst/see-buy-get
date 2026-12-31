// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import { followLink } from '../../shared/launch';
import { later, onShift, runDriverApp, settle, standInPhone, standInServer, type Reply } from './hookHarness';
import { markNearPending, nearPending, saveRadius, saveRoute, savedNearEarn, savedRadius } from './storage';
import type { SavedTrip } from './trips';

/*
 * 2026-12-03 — THE DRIVER APP, RUN (the owner: "fix as recommended", after the weakness that what the app does over time —
 * a second look near the driver, a change sent a moment after the last tap, the account's setting at the next open, a
 * route gone on from where the phone is — was checked by reading lines of its source). Here the app's own hook runs with a
 * stand-in server and a stand-in phone (hookHarness.ts): what it asks, in what order, and what the driver then sees.
 */
const A = { lat: -1.286, lng: 36.817 };
/** About 5.6 km north of A: further than a quarter of 5 km. */
const FAR = { lat: -1.236, lng: 36.817 };
/** About 330 m from A. */
const CLOSE = { lat: -1.283, lng: 36.817 };
const MARKET = { label: 'Market', lat: -1.2, lng: 36.9 };

const offerAt = (at: { lat: number; lng: number }) => ({ offerId: `offer_${at.lat.toFixed(3)}`, kind: 'freight', ref: 'F1', pickupLabel: 'Market', destLabel: 'Depot', weightKg: 10, detourKm: 1, minutesAway: 5 });
const nearby = (_did: string, body: { at: { lat: number; lng: number } }): Reply => ({ data: { remainingCapacityKg: 800, offers: [offerAt(body.at), offerAt({ lat: body.at.lat + 1, lng: 0 })] } });
const route = (over: Partial<SavedTrip> = {}): SavedTrip =>
  ({ tripId: 'route_market', setBy: 'driver', from: { label: 'Where I saved it', lat: A.lat, lng: A.lng }, fromHere: true, to: MARKET, days: [], zone: 'Africa/Nairobi', paused: false, skips: [], mine: true, minEarn: 300, ...over }) as SavedTrip;

/** No signal: the answer the app gets when a request cannot reach the server. */
const OFFLINE: Reply = { error: { code: 'NETWORK', status: 0, title: 'No signal', detail: 'offline', retryable: true } as unknown as Reply['error'] };

type App = Awaited<ReturnType<typeof runDriverApp>>;
let app: App | null = null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(async () => {
  await app?.stop();
  app = null;
  vi.useRealTimers();
});

describe('“Loads near me” on the move, run', () => {
  const start = async (over: Record<string, unknown> = {}) => {
    const phone = standInPhone();
    const server = standInServer(onShift({ suggestNearby: nearby, ...over }));
    app = await runDriverApp(server);
    return { phone, server };
  };

  it('searches at once with a reading whose speed nobody knows, asks the phone again, and looks again from where it is now when it has gone a good way', async () => {
    const { phone, server } = await start();
    await phone.had({ ...A, ageMs: 60_000 });
    server.clear();
    await app!.act((a) => a.findNearby());
    // At once, with the reading the phone had: nobody waits for the phone.
    expect(server.called('suggestNearby').map(([, body]) => (body as { at: unknown }).at)).toEqual([A]);
    expect(app!.state.screen).toBe('offers');
    expect(app!.state.offers[0].offerId).toBe(offerAt(A).offerId);
    // The patch is said on the shift before the search, and the server told.
    expect(app!.state.session.assignment?.work).toMatchObject({ kind: 'area', radiusKm: 5 });
    const names = server.calls.map((c) => c.name);
    expect(server.called('declareArea')).toEqual([[app!.did, 5]]);
    expect(names.indexOf('declareArea')).toBeLessThan(names.indexOf('suggestNearby'));
    // …while the phone is asked where it is now.
    expect(phone.waiting).toBe(1);
    await phone.answer(FAR);
    expect(server.called('suggestNearby').map(([, body]) => (body as { at: unknown }).at)).toEqual([A, FAR]);
    expect(app!.state.offers[0].offerId).toBe(offerAt(FAR).offerId);
    expect(app!.state.offerIndex).toBe(0);
  });

  it('looks no further when the newer reading is close by, and asks the phone nothing when its reading is fresh', async () => {
    const { phone, server } = await start();
    await phone.had({ ...A, ageMs: 60_000 });
    await app!.act((a) => a.findNearby());
    await phone.answer(CLOSE);
    expect(server.called('suggestNearby')).toHaveLength(1);
    // A reading from ten seconds ago is where the phone is: nothing asked, one search.
    await phone.had({ ...A, ageMs: 10_000 });
    server.clear();
    await app!.act((a) => a.findNearby());
    expect(phone.waiting).toBe(0);
    expect(server.called('suggestNearby')).toHaveLength(1);
  });

  it('never swaps a list the driver has started through', async () => {
    const { phone, server } = await start();
    await phone.had({ ...A, ageMs: 60_000 });
    await app!.act((a) => a.findNearby());
    await app!.act((a) => a.setOfferIndex(1));
    await phone.answer(FAR);
    expect(server.called('suggestNearby')).toHaveLength(2);
    expect(app!.state.offers[0].offerId).toBe(offerAt(A).offerId);
    expect(app!.state.offerIndex).toBe(1);
  });

  it('drops the second look of a search overtaken by another, and keeps the second look of the newer one', async () => {
    const { phone, server } = await start();
    await phone.had({ ...A, ageMs: 60_000 });
    await app!.act((a) => a.findNearby());
    await app!.act((a) => a.findNearby());
    expect(phone.waiting).toBe(2);
    expect(server.called('suggestNearby')).toHaveLength(2);
    // The first search's newer reading comes in: that search is no longer the one on screen.
    await phone.answer(FAR);
    expect(server.called('suggestNearby')).toHaveLength(2);
    // The second's does: looked again.
    await phone.answer(FAR);
    expect(server.called('suggestNearby')).toHaveLength(3);
  });

  it('lets a second look that comes back after another search change nothing', async () => {
    const second = later<Reply>();
    let n = 0;
    const { phone } = await start({ suggestNearby: (did: string, body: { at: { lat: number; lng: number } }) => (++n === 2 ? second.promise : nearby(did, body)) });
    await phone.had({ ...A, ageMs: 60_000 });
    await app!.act((a) => a.findNearby());
    await phone.answer(FAR);
    // Its answer is still on the way when the driver searches again, from a fresh reading.
    await phone.had({ ...CLOSE, ageMs: 5_000 });
    await app!.act((a) => a.findNearby());
    expect(n).toBe(3);
    second.resolve(nearby('', { at: FAR }));
    await settle();
    expect(app!.state.offers[0].offerId).toBe(offerAt(CLOSE).offerId);
  });

  it('never lands a second look near the driver on the offers of a road set since', async () => {
    const { phone, server } = await start();
    await phone.had({ ...A, ageMs: 60_000 });
    await app!.act((a) => a.findNearby());
    await app!.act((a) => a.goTrip(route()));
    expect(server.called('suggestWork')).toHaveLength(1);
    await phone.answer(FAR);
    expect(server.called('suggestNearby')).toHaveLength(1);
  });

  it('leaves the first list standing, and says nothing, when the second look fails', async () => {
    let n = 0;
    const { phone } = await start({ suggestNearby: (did: string, body: { at: { lat: number; lng: number } }) => (++n === 1 ? nearby(did, body) : OFFLINE) });
    await phone.had({ ...A, ageMs: 60_000 });
    await app!.act((a) => a.findNearby());
    await phone.answer(FAR);
    expect(n).toBe(2);
    expect(app!.state.offers[0].offerId).toBe(offerAt(A).offerId);
    expect(app!.state.error).toBeNull();
  });

  it('lets a second look that comes back after the driver moved on change nothing', async () => {
    const second = later<Reply>();
    let n = 0;
    const { phone } = await start({ suggestNearby: (did: string, body: { at: { lat: number; lng: number } }) => (++n === 1 ? nearby(did, body) : second.promise) });
    await phone.had({ ...A, ageMs: 60_000 });
    await app!.act((a) => a.findNearby());
    await phone.answer(FAR);
    await app!.act((a) => a.go('home'));
    second.resolve(nearby('', { at: FAR }));
    await settle();
    expect(app!.state.screen).toBe('home');
    expect(app!.state.offers[0].offerId).toBe(offerAt(A).offerId);
  });
});

describe('“Loads near me” kept with the account, run', () => {
  it('sends a change 1.2 seconds after the last tap, once, and takes the mark off only when it has landed', async () => {
    standInPhone();
    const server = standInServer(onShift());
    app = await runDriverApp(server);
    server.clear();
    await app.act((a) => a.setRadius(9));
    await app.act((a) => a.setNearEarn('400'));
    expect(savedRadius(app.did)).toBe(9);
    expect(savedNearEarn(app.did)).toBe(400);
    expect(nearPending(app.did)).toBe(true);
    expect(server.called('setNear')).toEqual([]);
    await new Promise((done) => setTimeout(done, 1_300));
    await settle();
    expect(server.called('setNear')).toEqual([[app.did, 9, 400]]);
    expect(nearPending(app.did)).toBe(false);
  });

  it('keeps the mark when the send fails, so the next open sends it', async () => {
    standInPhone();
    const server = standInServer(onShift({ setNear: OFFLINE }));
    app = await runDriverApp(server);
    await app.act((a) => a.setRadius(7));
    await new Promise((done) => setTimeout(done, 1_300));
    await settle();
    expect(server.called('setNear')).toHaveLength(1);
    expect(nearPending(app.did)).toBe(true);
  });

  it('at the next open: the account’s, kept on the phone too, and nothing sent', async () => {
    standInPhone();
    const server = standInServer(onShift());
    (server.answers.session as { data: Record<string, unknown> }).data.near = { radiusKm: 7, minEarn: 300 };
    app = await runDriverApp(server);
    expect(app.state.form.radiusKm).toBe(7);
    expect(app.state.form.minEarn).toBe('300');
    expect(savedRadius(app.did)).toBe(7);
    expect(server.called('setNear')).toEqual([]);
  });

  it('at the next open with a change on the phone not yet sent: the phone’s, and it goes up', async () => {
    standInPhone();
    saveRadius('did:sbg:driver:amos', 9);
    markNearPending('did:sbg:driver:amos', true);
    const server = standInServer(onShift());
    (server.answers.session as { data: Record<string, unknown> }).data.near = { radiusKm: 7, minEarn: 300 };
    app = await runDriverApp(server);
    expect(app.state.form.radiusKm).toBe(9);
    // The phone's kept as it is: the account's older one never written over it.
    expect(savedRadius(app.did)).toBe(9);
    expect(server.called('setNear').map((args) => args.slice(0, 2))).toEqual([[app.did, 9]]);
    expect(nearPending(app.did)).toBe(false);
  });
});

describe('My routes, run', () => {
  it('goes on a route from the phone’s reading at once: the road said on the shift, the server told, the route’s least pay asked', async () => {
    const phone = standInPhone();
    const server = standInServer(onShift());
    app = await runDriverApp(server);
    await phone.had({ ...CLOSE, ageMs: 5_000 });
    server.clear();
    await app.act((a) => a.goTrip(route()));
    expect(phone.waiting).toBe(0);
    const [[, leg]] = server.called('declareLeg') as Array<[string, { fromLabel: string; from: unknown; toLabel: string }]>;
    expect(leg).toMatchObject({ fromLabel: t('driver.route.hereLabel'), from: CLOSE, toLabel: 'Market' });
    expect(server.called('suggestWork')).toEqual([[app.did, { from: CLOSE, to: { lat: MARKET.lat, lng: MARKET.lng }, minEarn: 300 }]]);
    expect(app.state.session.assignment?.work).toMatchObject({ kind: 'leg', toLabel: 'Market' });
    expect(app.state.route?.tripId).toBe('route_market');
  });

  it('sets nothing at the route’s end already, and holds it for the shift when off one', async () => {
    const phone = standInPhone();
    const server = standInServer(onShift());
    app = await runDriverApp(server);
    await phone.had({ lat: MARKET.lat, lng: MARKET.lng, ageMs: 5_000 });
    server.clear();
    await app.act((a) => a.goTrip(route()));
    expect(server.called('declareLeg')).toEqual([]);
    expect(app.state.toasts[app.state.toasts.length - 1]?.title).toBe(t('driver.toast.routeThere', { place: 'Market' }));
    await app.stop();

    standInPhone();
    const off = standInServer(onShift({ session: { data: { active: false } } }));
    app = await runDriverApp(off);
    off.clear();
    await app.act((a) => a.goTrip(route()));
    expect(off.calls).toEqual([]);
    expect(app.state.pendingTrip?.tripId).toBe('route_market');
    expect(app.state.screen).toBe('home');
  });

  it('repeats a road gone on from a saved route from where the phone is now, not where it was', async () => {
    const phone = standInPhone();
    const server = standInServer(onShift({ trips: { data: [route()] } }));
    app = await runDriverApp(server);
    await app.act((a) => a.loadTrips());
    await phone.had({ ...CLOSE, ageMs: 5_000 });
    await app.act((a) => a.goTrip(app!.state.trips![0]));
    await phone.had({ ...FAR, ageMs: 5_000 });
    server.clear();
    await app.act((a) => a.repeatRoute());
    expect((server.called('declareLeg')[0][1] as { from: unknown }).from).toEqual(FAR);
  });

  it('repeats a road typed once, from no saved route, as it was: said on the shift and the server told', async () => {
    standInPhone();
    saveRoute('did:sbg:driver:amos', { from: A, to: { lat: MARKET.lat, lng: MARKET.lng }, fromLabel: 'Depot', toLabel: 'Market' });
    const server = standInServer(onShift());
    app = await runDriverApp(server);
    server.clear();
    await app.act((a) => a.repeatRoute());
    expect(server.called('declareLeg')).toEqual([[app.did, { fromLabel: 'Depot', from: A, toLabel: 'Market', to: { lat: MARKET.lat, lng: MARKET.lng } }]]);
    expect(server.called('suggestWork')).toEqual([[app.did, { from: A, to: { lat: MARKET.lat, lng: MARKET.lng } }]]);
    expect(app.state.session.assignment?.work).toMatchObject({ kind: 'leg', fromLabel: 'Depot', toLabel: 'Market' });
  });

  it('puts the server’s answer to an act in the list held: one request, never a second read of the list', async () => {
    standInPhone();
    const day = '2026-12-04';
    const server = standInServer(
      onShift({
        trips: { data: [route()] },
        skipTrip: { data: route({ skips: [day] }) },
        pauseTrip: { data: route({ skips: [day], paused: true }) },
        updateTrip: { data: route({ skips: [day], paused: true, name: 'To market' }) },
      }),
    );
    app = await runDriverApp(server);
    await app.act((a) => a.loadTrips());
    server.clear();
    await app.act((a) => a.skipTrip(route(), day, true));
    await app.act((a) => a.pauseTrip(route(), true));
    await app.act((a) => a.changeTrip(route(), { name: 'To market' }));
    expect(server.calls.map((c) => c.name)).toEqual(['skipTrip', 'pauseTrip', 'updateTrip']);
    expect(app.state.trips).toHaveLength(1);
    expect(app.state.trips![0]).toMatchObject({ skips: [day], paused: true, name: 'To market' });
  });

  it('shows the list the phone kept while the server is asked, says a read that failed, and forgets it at sign-out', async () => {
    standInPhone();
    const read = later<Reply>();
    const server = standInServer(onShift({ trips: () => read.promise }));
    app = await runDriverApp(server);
    localStorage.setItem(`glos-driver-trips:${app.did}`, JSON.stringify([route()]));
    let loading: Promise<void> = Promise.resolve();
    await app.act((a) => void (loading = a.loadTrips()));
    expect(app.state.trips?.map((x) => x.tripId)).toEqual(['route_market']);
    read.resolve(OFFLINE);
    await loading;
    await settle();
    expect(app.state.tripsError).toMatchObject({ code: 'NETWORK' });
    expect(app.state.trips).toHaveLength(1);
    await app.act((a) => a.signOut());
    expect(localStorage.getItem(`glos-driver-trips:did:sbg:driver:amos`)).toBeNull();
  });
});

describe('the Romania watch, run', () => {
  it('keeps what each answer to a position says, and asks every minute once it says so', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const phone = standInPhone();
    const telemetry = { roStatus: 'ACTIVE_IN_RO', everyMinute: true };
    const server = standInServer(onShift({ locate: { data: { telemetry } } }));
    app = await runDriverApp(server);
    expect(phone.watching).toBe(1);
    // Every four minutes while nothing is said: a minute passes, nothing is asked.
    vi.advanceTimersByTime(60_000);
    expect(phone.waiting).toBe(0);
    await phone.moved(A);
    expect(server.called('locate')).toHaveLength(1);
    expect(app.state.telemetry).toEqual(telemetry);
    // Now every minute.
    vi.advanceTimersByTime(60_000);
    expect(phone.waiting).toBe(1);
  });
});

/*
 * 2026-12-04 — A BAG TAKEN ON WITHOUT SIGNAL (the review of 12-04): the outbox keeps it on the phone (202) and it is checked
 * when it goes — its seal number, its QR code — so it is said as that, never as on board; a number typed with its check
 * code is not kept at all, and its refusal comes back to the sheet that asked, where the driver still stands at the bag.
 */
describe('a bag taken on without signal, run', () => {
  const driverWithBadge = { me: { data: { did: 'did:sbg:driver:amos', displayName: 'Amos', status: 'active', badgeId: 'DRV-1' } } };

  it('says a bag kept on this phone is not yet confirmed — not on board', async () => {
    standInPhone();
    const server = standInServer(onShift({ ...driverWithBadge, loadBag: { data: { queued: true }, status: 202 } }));
    app = await runDriverApp(server);
    let refusal: unknown = 'unset';
    await app.act(async (a) => void (refusal = await a.loadBag('BAG-7', undefined, { qr: 'sbg:tote:BAG-7:ABCDEFGHJKMNPQRSTUVWXYZ2' })));
    expect(server.called('loadBag')).toHaveLength(1);
    expect(refusal).toBeNull();
    const last = app.state.toasts[app.state.toasts.length - 1];
    expect(last).toMatchObject({ title: t('driver.toast.bagLoadQueued', { ref: 'BAG-7' }), detail: t('driver.toast.bagLoadQueuedDetail') });
  });

  it('hands a number typed with its check code that found no signal back to the sheet, with nothing said as kept', async () => {
    standInPhone();
    const server = standInServer(onShift({ ...driverWithBadge, loadBag: OFFLINE }));
    app = await runDriverApp(server);
    const before = app.state.toasts.length;
    let refusal: unknown = null;
    await app.act(async (a) => void (refusal = await a.loadBag('BAG-7', undefined, { check: 'K7M2QX' })));
    expect(refusal).toMatchObject({ code: 'NETWORK' });
    expect(app.state.toasts.slice(before).map((x) => x.title)).not.toContain(t('driver.toast.bagLoadQueued', { ref: 'BAG-7' }));
  });

  it('hands a QR code scanned that the phone did not keep (its position not sure) back to the sheet, not to the top of the screen', async () => {
    standInPhone();
    const server = standInServer(onShift({ ...driverWithBadge, loadBag: OFFLINE }));
    app = await runDriverApp(server);
    let refusal: unknown = null;
    await app.act(async (a) => void (refusal = await a.loadBag('BAG-7', undefined, { qr: 'sbg:tote:BAG-7:ABCDEFGHJKMNPQRSTUVWXYZ2' })));
    expect(refusal).toMatchObject({ code: 'NETWORK' });
    expect(app.state.error).toBeNull();
  });

  it('asks the loads again when no answer came in time — the bag may be on board — and hands it back to the sheet', async () => {
    standInPhone();
    const TIMEOUT: Reply = { error: { code: 'TIMEOUT', status: 0, title: 'No answer', detail: 'timeout', retryable: true } as unknown as Reply['error'] };
    const server = standInServer(onShift({ ...driverWithBadge, loadBag: TIMEOUT }));
    app = await runDriverApp(server);
    server.clear();
    let refusal: unknown = null;
    await app.act(async (a) => void (refusal = await a.loadBag('BAG-7', undefined, { qr: 'sbg:tote:BAG-7:ABCDEFGHJKMNPQRSTUVWXYZ2' })));
    expect(refusal).toMatchObject({ code: 'TIMEOUT' });
    expect(server.called('claims').length).toBeGreaterThan(0);
  });
});

/*
 * 2026-12-05 — A NEW BADGE PHOTO, SENT (the owner: "Improve as recommended"): a courier sends their face with a photo of
 * their ID; the app says it is with SeeBuyGet and reads the driver again, so the menu says a new one is being checked. A
 * refusal goes back to the sheet that sent it, and nothing is said as sent.
 */
describe('a new badge photo, run', () => {
  const sentAt = '2026-12-05T08:00:00.000Z';

  it('sends the face and the ID, says so, and reads the driver again — the new one shown as being checked', async () => {
    let sent = false;
    const server = standInServer(
      onShift({
        me: () => ({ data: { did: 'did:sbg:driver:amos', displayName: 'Amos', status: 'active', ...(sent ? { portraitSent: { sentAt, sentBy: 'driver' } } : {}) } }),
        sendBadgePhoto: () => {
          sent = true;
          return { data: { did: 'did:sbg:driver:amos' } };
        },
      }),
    );
    app = await runDriverApp(server);
    server.clear();
    let refusal: unknown = 'not answered';
    await app.act(async (a) => void (refusal = await a.sendBadgePhoto('med_face', 'med_id')));
    expect(refusal).toBeNull();
    expect(server.called('sendBadgePhoto')).toEqual([[app.did, 'med_face', 'med_id']]);
    expect(app.state.toasts[app.state.toasts.length - 1]).toMatchObject({ title: t('driver.badgePhoto.sentToast'), detail: t('driver.badgePhoto.sentDetail') });
    expect(server.called('me').length).toBeGreaterThan(0);
    expect(app.state.driver?.portraitSent).toEqual({ sentAt, sentBy: 'driver' });
    expect(app.state.busy).toBeNull();
  });

  it('says it is sending while SeeBuyGet has not answered, and stops once it has', async () => {
    const held = later<Reply>();
    const server = standInServer(onShift({ sendBadgePhoto: () => held.promise }));
    app = await runDriverApp(server);
    let sending: Promise<unknown> = Promise.resolve();
    await app.act((a) => {
      sending = a.sendBadgePhoto('med_face', 'med_id');
    });
    expect(app.state.busy).toBe('badge-photo');
    held.resolve({ data: { did: app.did } });
    await app.act(async () => {
      await sending;
    });
    expect(app.state.busy).toBeNull();
  });

  it('a refusal goes back to the sheet: nothing said as sent, nothing read again', async () => {
    const refused: Reply = { error: { code: 'INVALID_INPUT', status: 400, title: 'Refused', detail: 'This photo is not one you added', retryable: false } as unknown as Reply['error'] };
    const server = standInServer(onShift({ sendBadgePhoto: refused }));
    app = await runDriverApp(server);
    server.clear();
    const before = app.state.toasts.length;
    let refusal: unknown = null;
    await app.act(async (a) => void (refusal = await a.sendBadgePhoto('med_face', 'med_id')));
    expect(refusal).toMatchObject({ code: 'INVALID_INPUT', detail: 'This photo is not one you added' });
    expect(app.state.toasts.slice(before).map((x) => x.title)).not.toContain(t('driver.badgePhoto.sentToast'));
    expect(server.called('me')).toEqual([]);
    expect(app.state.busy).toBeNull();
  });

  it('reads the photo counters see for the driver signed in, and says no answer as null', async () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgo=';
    const server = standInServer(onShift({ badgePhotoShown: { data: { photo: PNG, checkedAt: sentAt } } }));
    app = await runDriverApp(server);
    expect(await app.actions.badgePhotoShown()).toEqual({ photo: PNG, checkedAt: sentAt });
    expect(server.called('badgePhotoShown')).toEqual([[app.did]]);
    server.answers.badgePhotoShown = OFFLINE;
    expect(await app.actions.badgePhotoShown()).toBeNull();
  });
});

/*
 * 2026-12-05 — "THIS IS NOT ME", RUN (the owner: "build in the order as recommended", the fourth of the five): said for the
 * driver signed in, it says the photo is off every counter and reads the driver again, so the menu says it is being looked
 * at; a refusal goes back to the sheet that asked, nothing said as done and nothing read again.
 */
describe('“This is not me”, run', () => {
  const saidAt = '2026-12-05T09:00:00.000Z';

  it('is said for the driver signed in, says so, and reads the driver again — the photo shown as being looked at', async () => {
    let said = false;
    const server = standInServer(
      onShift({
        me: () => ({
          data: {
            did: 'did:sbg:driver:amos',
            displayName: 'Amos',
            status: 'active',
            ...(said ? { portraitDisputed: { photoRef: 'med_now', addedAt: saidAt, saidAt } } : { portrait: { photoRef: 'med_now', addedAt: saidAt } }),
          },
        }),
        badgePhotoNotMe: () => {
          said = true;
          return { data: { did: 'did:sbg:driver:amos' } };
        },
      }),
    );
    app = await runDriverApp(server);
    server.clear();
    let refusal: unknown = 'not answered';
    await app.act(async (a) => void (refusal = await a.badgePhotoNotMe()));
    expect(refusal).toBeNull();
    expect(server.called('badgePhotoNotMe')).toEqual([[app.did]]);
    expect(app.state.toasts[app.state.toasts.length - 1]).toMatchObject({ title: t('driver.badgePhoto.notMeToast'), detail: t('driver.badgePhoto.notMeToastDetail') });
    expect(server.called('me').length).toBeGreaterThan(0);
    expect(app.state.driver?.portraitDisputed).toEqual({ photoRef: 'med_now', addedAt: saidAt, saidAt });
    expect(app.state.driver?.portrait).toBeUndefined();
    expect(app.state.busy).toBeNull();
  });

  it('says it is asking while SeeBuyGet has not answered, and stops once it has', async () => {
    const held = later<Reply>();
    const server = standInServer(onShift({ badgePhotoNotMe: () => held.promise }));
    app = await runDriverApp(server);
    let asking: Promise<unknown> = Promise.resolve();
    await app.act((a) => {
      asking = a.badgePhotoNotMe();
    });
    expect(app.state.busy).toBe('badge-photo-not-me');
    held.resolve({ data: { did: app.did } });
    await app.act(async () => {
      await asking;
    });
    expect(app.state.busy).toBeNull();
  });

  it('a refusal goes back to the sheet: nothing said as done, nothing read again', async () => {
    const refused: Reply = { error: { code: 'INVALID_STATE', status: 400, title: 'Refused', detail: 'Counters show no badge photo of you: there is nothing to take off', retryable: false } as unknown as Reply['error'] };
    const server = standInServer(onShift({ badgePhotoNotMe: refused }));
    app = await runDriverApp(server);
    server.clear();
    const before = app.state.toasts.length;
    let refusal: unknown = null;
    await app.act(async (a) => void (refusal = await a.badgePhotoNotMe()));
    expect(refusal).toMatchObject({ code: 'INVALID_STATE', detail: 'Counters show no badge photo of you: there is nothing to take off' });
    expect(app.state.toasts.slice(before).map((x) => x.title)).not.toContain(t('driver.badgePhoto.notMeToast'));
    expect(server.called('me')).toEqual([]);
    expect(app.state.busy).toBeNull();
  });
});

describe('an offer opened from its notice, run', () => {
  const open = async (over: Record<string, unknown> = {}) => {
    const server = standInServer(onShift({ activeOffers: { data: [offerAt(A), offerAt(FAR)] }, ...over }));
    app = await runDriverApp(server);
    return server;
  };

  it('opens the bag the notice is about, among whatever else waits for an answer', async () => {
    await open();
    await app!.act(() => void followLink(`/?offer=${offerAt(FAR).offerId}`));
    await settle();
    expect(app!.state.screen).toBe('offers');
    expect(app!.state.offers[app!.state.offerIndex].offerId).toBe(offerAt(FAR).offerId);
    expect(app!.state.toasts.map((x) => x.title)).not.toContain(t('driver.offers.gone'));
  });

  it('says it has gone when somebody else took it, and opens where work is looked for', async () => {
    await open({ activeOffers: { data: [] } });
    await app!.act(() => void followLink('/?offer=offer_taken'));
    await settle();
    expect(app!.state.screen).toBe('route');
    expect(app!.state.toasts.map((x) => x.title)).toContain(t('driver.offers.gone'));
  });

  it('says nothing is gone when it could not ask: no signal is not an answer', async () => {
    await open({ activeOffers: OFFLINE });
    await app!.act(() => void followLink('/?offer=offer_taken'));
    await settle();
    expect(app!.state.toasts.map((x) => x.title)).not.toContain(t('driver.offers.gone'));
  });
});
