// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import { runHook } from '../../shared/hookHarness';
import { turnedOffHere } from '../../shared/push';
import { useLiveTick } from '../../shared/useLiveTick';
import type { SbgError } from '../../lib/sbg';
import { clearCreds, saveCreds } from './api';
import type { FleetForm } from './fleets';
import { openTowerApp, runTowerApp, settle, standInServer, STAFF } from './hookHarness';
import type { BadgePhotoRow } from './queues';
import { LISTING_PAGE } from '../../shared/ui/Listing';
import { errorSentence } from '../../shared/ui/ErrorNote';
import { readFileSync } from 'node:fs';
import { signInSaid } from './useTowerApp';

/*
 * 2026-12-05 — THE CONSOLE'S OWN HOOK, RUN (the owner: "build in the order as recommended", the second of the five): what
 * the console does when a member of staff acts is read from what it sends the server and what it shows after — as the Shop,
 * Driver, Hub and Fleet apps' hooks are run — not from its source. First: opening for the member of staff signed in in this
 * tab, and the two acts of the Dutch ID number round whose answer passed through the hook untested (a badge photo accepted
 * with the number read off the photo; a fleet registered with its owner's number).
 */
const SENT = '2026-12-05T08:00:00.000Z';
const BSN = '111222333';
const BSN_REFUSED: SbgError = { code: 'INVALID_INPUT', status: 400, title: 'INVALID_INPUT', detail: 'That looks like a Dutch citizen service number (BSN).', retryable: false, params: { field: 'idNumber', bsn: true } };
const waiting = (over: Partial<BadgePhotoRow> = {}): BadgePhotoRow => ({
  did: 'did:glos:amos',
  displayName: 'Amos Kiprotich',
  workCountry: 'NL',
  sent: { photoRef: 'med_face', idPhotoRef: 'med_id', sentAt: SENT, sentBy: 'driver' },
  ...over,
});
const FLEET: FleetForm = {
  companyName: ' Kilima Logistics ',
  jurisdiction: 'nl',
  contactPhone: '+31 6 1234 5678',
  ownerFullName: 'Kilima Owner',
  ownerNationalId: BSN,
  depotAddress: 'Havenweg 1',
  businessRegistrationNo: 'KVK-1',
  transportOperatorLicence: 'NIWO-1',
  taxId: 'NL-TAX-1',
};

describe('the console, run', () => {
  beforeEach(() => {
    // The live view is a long read through fetch: here it never answers, and nothing else reaches a network.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });

  it('with nobody signed in in this tab, opens on the sign-in and asks the server nothing', async () => {
    const server = standInServer();
    const app = await openTowerApp(server);
    expect(app.state.phase).toBe('signin');
    expect(server.calls).toEqual([]);
    await app.stop();
  });

  it('the setup key that reaches only the staff list: that one screen, and nothing else asked', async () => {
    saveCreds({ mode: 'operator', name: 'Setup' });
    const server = standInServer({ staff: { data: { items: [], setupOnly: true } } });
    const app = await openTowerApp(server);
    expect(app.state.phase).toBe('ready');
    expect(app.state.who).toMatchObject({ mode: 'operator', name: 'Setup', setupOnly: true });
    expect(server.calls.map((c) => c.name)).toEqual(['staff']);
    await app.stop();
  });

  it('a company’s administrator: asked whose the session is, and opened on what is happening at their own company (2026-12-25)', async () => {
    saveCreds({ mode: 'company', email: 'admin@kilima.test' });
    const server = standInServer({ 'GET /v1/sbg/entities/admins/me': { data: { name: 'Kilima Imports', entityId: 'ent_kilima' } }, entities: { data: [{ entityId: 'ent_other', kind: 'sister', name: 'Another of the group' }, { entityId: 'ent_kilima', kind: 'sister', name: 'Kilima Imports' }] } });
    const app = await openTowerApp(server);
    expect(app.state.phase).toBe('ready');
    expect(app.state.who).toMatchObject({ mode: 'company', name: 'Kilima Imports', entityId: 'ent_kilima' });
    // Their own company is the open one, wherever it stands in the list: its pages are their console.
    expect(app.state.companyId).toBe('ent_kilima');
    expect(app.state.entityId).toBe('ent_kilima');
    expect(app.state.screen).toBe('cohappening');
    // Not network staff: none of staff's queues is asked for.
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    expect(server.called('GET /v1/sbg/operators/me')).toHaveLength(0);
    await app.stop();
  });

  it('opens for the member of staff signed in in this tab: asks who they are, and reads only what their roles reach', async () => {
    const server = standInServer({ badgePhotoQueue: { data: { items: [waiting()] } } });
    const app = await runTowerApp(server, { roles: ['vetting'], countries: ['NL'] });
    expect(app.state.phase).toBe('ready');
    expect(app.state.who).toMatchObject({ name: STAFF.name, named: true, roles: ['vetting'], countries: ['NL'] });
    expect(server.called('GET /v1/sbg/operators/me')).toHaveLength(1);
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    expect(app.state.badgePhotos).toEqual([waiting()]);
    // Support's reads are not asked of somebody who holds vetting alone.
    expect(server.called('disputes')).toHaveLength(0);
    await app.stop();
  });

  it('a session that has ended opens on the sign-in, saying so', async () => {
    const server = standInServer({ 'GET /v1/sbg/operators/me': { error: { code: 'UNAUTHENTICATED', status: 401, title: 'UNAUTHENTICATED', detail: '', retryable: false } } });
    const app = await runTowerApp(server);
    expect(app.state.phase).toBe('signin');
    expect(app.state.signInNote).toBe(t('tower.signIn.ended'));
    await app.stop();
  });

  it('a badge photo accepted: the number as read, "from another country" only once said, and who decided; the list read again', async () => {
    const server = standInServer({ badgePhotoQueue: { data: { items: [waiting()] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.decideBadgePhoto('did:glos:amos', { accepted: true, idNumber: 'NX4B7K2P9' }))).toBeNull();
    expect(server.called('decideBadgePhoto')).toEqual([['did:glos:amos', { accepted: true, idNumber: 'NX4B7K2P9', by: STAFF.name }]]);
    expect(app.state.done).toBe(t('tower.badgePhotos.accepted'));
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    server.clear();
    await app.act((a) => a.decideBadgePhoto('did:glos:amos', { accepted: true, idNumber: BSN, foreignDocument: true }));
    expect(server.called('decideBadgePhoto')).toEqual([['did:glos:amos', { accepted: true, idNumber: BSN, foreignDocument: true, by: STAFF.name }]]);
    server.clear();
    await app.act((a) => a.decideBadgePhoto('did:glos:amos', { accepted: true, idNumber: BSN, foreignDocument: false }));
    expect(server.called('decideBadgePhoto')[0]?.[1]).not.toHaveProperty('foreignDocument');
    server.clear();
    await app.act((a) => a.decideBadgePhoto('did:glos:amos', { accepted: false, reason: 'Cover the BSN and send it again' }));
    expect(server.called('decideBadgePhoto')).toEqual([['did:glos:amos', { accepted: false, reason: 'Cover the BSN and send it again', by: STAFF.name }]]);
    expect(app.state.done).toBe(t('tower.badgePhotos.sentBack'));
    await app.stop();
  });

  it('a badge photo the server refuses: the refusal goes back to the row; nothing said as done, nothing read again', async () => {
    const server = standInServer({ badgePhotoQueue: { data: { items: [waiting()] } }, decideBadgePhoto: { error: BSN_REFUSED } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.decideBadgePhoto('did:glos:amos', { accepted: true, idNumber: BSN }))).toEqual(BSN_REFUSED);
    expect(app.state.queueError).toBe(BSN_REFUSED.detail);
    expect(app.state.done).not.toBe(t('tower.badgePhotos.accepted'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
  });

  it('a fleet registered: the form as the server is sent it, "from another country" only once said; a refusal goes back to the form', async () => {
    const server = standInServer();
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.registerFleet(FLEET))).toBe(true);
    expect(server.called('registerFleet')[0]?.[0]).toMatchObject({ companyName: 'Kilima Logistics', jurisdiction: 'NL', ownerNationalId: BSN });
    expect(server.called('registerFleet')[0]?.[0]).not.toHaveProperty('ownerForeignDocument');
    expect(app.state.fleetNote).toEqual({ tone: 'ok', text: t('tower.fleets.registered', { name: 'Kilima Logistics' }) });
    expect(server.called('fleetsSettingUp')).toHaveLength(1);
    server.clear();
    await app.act((a) => a.registerFleet(FLEET, { ownerForeignDocument: true }));
    expect(server.called('registerFleet')[0]?.[0]).toMatchObject({ ownerNationalId: BSN, ownerForeignDocument: true });

    server.answers.registerFleet = { error: { ...BSN_REFUSED, params: { field: 'ownerNationalId', bsn: true } } };
    server.clear();
    const onRefused = vi.fn();
    expect(await app.act((a) => a.registerFleet(FLEET, { onRefused }))).toBe(false);
    expect(onRefused).toHaveBeenCalledWith(expect.objectContaining({ params: { field: 'ownerNationalId', bsn: true } }));
    expect(app.state.fleetNote).toEqual({ tone: 'err', text: BSN_REFUSED.detail });
    expect(server.called('fleetsSettingUp')).toHaveLength(0);
    await app.stop();
  });

  // 2026-12-07 — the owner: "Still many weaknesses, fix them as well", W5: a fleet stopped by one of us, and let work again.
  it('a fleet stopped, and let work again: each with why and who; said; the fleets read again — a refusal back to the row; its history for the row that asks', async () => {
    const ALREADY: SbgError = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'SeeBuyGet staff have stopped this fleet already', retryable: false };
    const STEPS = [{ act: 'stopped', at: SENT, by: 'Juma Mwangi', reason: 'Two parcels went missing' }];
    const server = standInServer({ fleetStaffHistory: { data: { did: 'did:glos:kilima', items: STEPS } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.stopFleet('did:glos:kilima', 'Two parcels went missing', 'Kilima Logistics'))).toBeNull();
    expect(server.called('stopFleet')).toEqual([['did:glos:kilima', { reason: 'Two parcels went missing', by: STAFF.name }]]);
    expect(server.called('letFleetWorkAgain')).toHaveLength(0);
    expect(app.state.fleetNote).toEqual({ tone: 'ok', text: t('tower.fleets.stop.done', { name: 'Kilima Logistics' }) });
    expect(app.state.busyId).toBeNull();
    expect(server.called('fleetsSettingUp')).toHaveLength(1);
    server.clear();
    // With the stop it lifts, as the row showed it (the second review of W5).
    expect(await app.act((a) => a.letFleetWorkAgain('did:glos:kilima', 'Both found at its depot', 'Kilima Logistics', SENT))).toBeNull();
    expect(server.called('letFleetWorkAgain')).toEqual([['did:glos:kilima', { reason: 'Both found at its depot', by: STAFF.name, stoppedAt: SENT }]]);
    expect(server.called('stopFleet')).toHaveLength(0);
    expect(app.state.fleetNote).toEqual({ tone: 'ok', text: t('tower.fleets.stop.againDone', { name: 'Kilima Logistics' }) });
    expect(server.called('fleetsSettingUp')).toHaveLength(1);
    // Refused: handed back to the row that asked — nothing said as done, nothing read again.
    server.answers.stopFleet = { error: ALREADY };
    server.clear();
    expect(await app.act((a) => a.stopFleet('did:glos:kilima', 'Again', 'Kilima Logistics'))).toEqual(ALREADY);
    expect(app.state.fleetNote).toBeNull();
    expect(app.state.busyId).toBeNull();
    expect(server.called('fleetsSettingUp')).toHaveLength(0);
    // The history: one fleet's, asked when its row opens it, and handed to that row — a failed read is the error, never "none".
    let steps: unknown = null;
    await app.act(async (a) => void (steps = await a.fleetStaffHistory('did:glos:kilima')));
    expect(steps).toEqual(STEPS);
    expect(server.called('fleetStaffHistory')).toEqual([['did:glos:kilima']]);
    server.answers.fleetStaffHistory = { error: ALREADY };
    await app.act(async (a) => void (steps = await a.fleetStaffHistory('did:glos:kilima')));
    expect(steps).toEqual(ALREADY);
    await app.stop();
  });
});

/*
 * 2026-12-05 — "THIS IS NOT ME", A PHOTO TAKEN OFF, A RENEWED CARD, RUN (the owner: "build in the order as recommended", the
 * fourth of the five): the drivers who said a photo is not them come in the badge photos' own answer; taking one off or
 * putting it back sends the reason and who did it, says what it came to and reads the lists again; a driver is found by the
 * badge number as typed; a renewed card's number is read, then read again by somebody else, each with who read it. A refusal
 * goes back to the row: nothing said as done, nothing read again.
 */
describe('the console, a badge photo said not to be the driver, taken off, or a renewed card', () => {
  const DISPUTED = { did: 'did:glos:neema', displayName: 'Neema Wanjiru', badgeId: 'DRV-1A2B3C4D', workCountry: 'KE', disputed: { photoRef: 'med_now', addedAt: SENT, saidAt: SENT } };
  const NOT_SHOWN: SbgError = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'Counters show no badge photo of this driver: there is nothing to take off', retryable: false };
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });

  it('reads the drivers who said a photo is not them in the badge photos’ own answer — none said as none, a failed read as unread', async () => {
    const server = standInServer({ badgePhotoQueue: { data: { items: [waiting()], disputed: [DISPUTED] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    expect(app.state.badgePhotos).toEqual([waiting()]);
    expect(app.state.badgeDisputes).toEqual([DISPUTED]);
    await app.stop();
    const none = await runTowerApp(standInServer({ badgePhotoQueue: { data: { items: [] } } }), { roles: ['vetting'] });
    expect(none.state.badgeDisputes).toEqual([]);
    await none.stop();
    const failed = await runTowerApp(standInServer({ badgePhotoQueue: { error: NOT_SHOWN } }), { roles: ['vetting'] });
    expect(failed.state.badgeDisputes).toBeNull();
    await failed.stop();
  });

  it('a photo taken off, or put back: the reason and who did it; said; the lists read again', async () => {
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [DISPUTED] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.takeOffBadgePhoto('did:glos:neema', 'Not the driver: their office says so'))).toBeNull();
    expect(server.called('takeOffBadgePhoto')).toEqual([['did:glos:neema', { reason: 'Not the driver: their office says so', by: STAFF.name }]]);
    expect(app.state.done).toBe(t('tower.badgePhotos.takenOff'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    server.clear();
    expect(await app.act((a) => a.putBackBadgePhoto('did:glos:neema', 'We called the driver: it is them'))).toBeNull();
    expect(server.called('putBackBadgePhoto')).toEqual([['did:glos:neema', { reason: 'We called the driver: it is them', by: STAFF.name }]]);
    expect(app.state.done).toBe(t('tower.badgePhotos.putBack'));
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    await app.stop();
  });

  it('a photo the server will not take off or put back: the refusal goes back to the row; nothing said as done, nothing read again', async () => {
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [DISPUTED] } }, takeOffBadgePhoto: { error: NOT_SHOWN }, putBackBadgePhoto: { error: NOT_SHOWN } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.takeOffBadgePhoto('did:glos:neema', 'Not the driver'))).toEqual(NOT_SHOWN);
    expect(app.state.queueError).toBe(NOT_SHOWN.detail);
    expect(app.state.done).not.toBe(t('tower.badgePhotos.takenOff'));
    expect(app.state.busyId).toBeNull();
    expect(await app.act((a) => a.putBackBadgePhoto('did:glos:neema', 'It is them'))).toEqual(NOT_SHOWN);
    expect(app.state.done).not.toBe(t('tower.badgePhotos.putBack'));
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
  });

  // 2026-12-06 — the call button's number (the owner: "fixthe recommended weaknesses", the third of the five).
  it('the number behind the call button: asked for that driver alone, handed back to the row, and kept nowhere in the console', async () => {
    const reach = { who: 'driver', held: true, phone: '+254712345678' };
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [{ ...DISPUTED, reach: 'driver' }] } }, badgePhotoReach: { data: reach } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    // Opening the list asks no number.
    expect(server.called('badgePhotoReach')).toHaveLength(0);
    server.clear();
    expect(await app.act((a) => a.badgePhotoReach('did:glos:neema'))).toEqual(reach);
    expect(server.called('badgePhotoReach')).toEqual([['did:glos:neema']]);
    // A look, not an act: nothing busy, nothing said, no list read again — and the number in no part of the console's state.
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    expect(JSON.stringify(app.state)).not.toContain('712345678');
    // Refused: the refusal, to the row alone.
    server.answers.badgePhotoReach = { error: NOT_SHOWN };
    expect(await app.act((a) => a.badgePhotoReach('did:glos:neema'))).toEqual(NOT_SHOWN);
    expect(app.state.queueError).toBeNull();
    await app.stop();
  });

  // 2026-12-06 — a driver's badge photo history (the owner: "fixthe recommended weaknesses", the fifth of the five).
  it('a driver’s badge photo history: asked for that driver alone, its steps handed to the row as the server wrote them, and kept nowhere in the console', async () => {
    const steps = [
      { act: 'takenOff', at: SENT, who: 'staff', by: 'Amina', reason: 'Somebody else’s face', disputed: true },
      { act: 'notMe', at: SENT, who: 'driver' },
    ];
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [DISPUTED] } }, badgePhotoHistory: { data: { did: 'did:glos:neema', items: steps } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    // Opening the list asks no history.
    expect(server.called('badgePhotoHistory')).toHaveLength(0);
    server.clear();
    expect(await app.act((a) => a.badgePhotoHistory('did:glos:neema'))).toEqual(steps);
    expect(server.called('badgePhotoHistory')).toEqual([['did:glos:neema']]);
    // A look, not an act: nothing busy, nothing said, no list read again, and no step in the console's state.
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    expect(JSON.stringify(app.state)).not.toContain('Somebody else’s face');
    // None yet: an empty history, which the row says.
    server.answers.badgePhotoHistory = { data: { did: 'did:glos:neema', items: [] } };
    expect(await app.act((a) => a.badgePhotoHistory('did:glos:neema'))).toEqual([]);
    // Refused: the refusal, to the row alone.
    server.answers.badgePhotoHistory = { error: NOT_SHOWN };
    expect(await app.act((a) => a.badgePhotoHistory('did:glos:neema'))).toEqual(NOT_SHOWN);
    expect(app.state.queueError).toBeNull();
    await app.stop();
  });

  // 2026-12-06 — ID numbers typed at counters that were not the driver's (the owner: "fix 3 and 4", the third).
  it('ID numbers at counters that were not the driver’s: read in the badge photos’ own answer; looked into with what was found and who; said; the lists read again', async () => {
    const MISSED = { did: 'did:glos:otieno', displayName: 'Otieno Odhiambo', badgeId: 'DRV-5E6F7A8B', misses: { count: 3, since: SENT, toldAt: SENT, places: [{ at: SENT, name: 'Mawe Shop' }] } };
    const NOTHING_WAITS: SbgError = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'Nothing waits about this driver’s ID numbers: somebody has looked into it already', retryable: false };
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [], idMisses: [MISSED] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    expect(app.state.badgeIdMisses).toEqual([MISSED]);
    server.clear();
    expect(await app.act((a) => a.badgeIdMissesSeen('did:glos:otieno', 'Called the shop: another driver was in front of them'))).toBeNull();
    expect(server.called('badgeIdMissesSeen')).toEqual([['did:glos:otieno', { reason: 'Called the shop: another driver was in front of them', by: STAFF.name }]]);
    expect(app.state.done).toBe(t('tower.badgePhotos.idMisses.seenDone'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    // Refused: back to the row; nothing said as done, nothing read again.
    server.answers.badgeIdMissesSeen = { error: NOTHING_WAITS };
    server.clear();
    await app.act(async () => undefined);
    const before = app.state.done;
    expect(await app.act((a) => a.badgeIdMissesSeen('did:glos:otieno', 'Again'))).toEqual(NOTHING_WAITS);
    expect(app.state.queueError).toBe(NOTHING_WAITS.detail);
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBe(before);
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
    // None waiting: said as none; a failed read: unread, never none.
    const none = await runTowerApp(standInServer({ badgePhotoQueue: { data: { items: [] } } }), { roles: ['vetting'] });
    expect(none.state.badgeIdMisses).toEqual([]);
    await none.stop();
    const failed = await runTowerApp(standInServer({ badgePhotoQueue: { error: NOTHING_WAITS } }), { roles: ['vetting'] });
    expect(failed.state.badgeIdMisses).toBeNull();
    await failed.stop();
  });

  // 2026-12-06 — the owner: "fix as recommended", the third.
  it('a badge given a new code: with why and who; said; the lists read again — a refusal back to the row, nothing read', async () => {
    const MISSED = { did: 'did:glos:otieno', displayName: 'Otieno Odhiambo', misses: { count: 3, since: SENT, toldAt: SENT, places: [{ at: SENT, name: 'Mawe Shop' }] } };
    const OFF_SHIFT: SbgError = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'This driver is not on shift, so no badge code is running: their next shift starts with a new code of its own', retryable: false };
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [], idMisses: [MISSED] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.badgeNewCode('did:glos:otieno', 'Three numbers at two shops were not theirs'))).toBeNull();
    expect(server.called('badgeNewCode')).toEqual([['did:glos:otieno', { reason: 'Three numbers at two shops were not theirs', by: STAFF.name }]]);
    expect(app.state.done).toBe(t('tower.badgePhotos.idMisses.newCodeDone'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    // Refused: back to the row; nothing said as done, nothing read again.
    server.answers.badgeNewCode = { error: OFF_SHIFT };
    server.clear();
    await app.act(async () => undefined);
    const before = app.state.done;
    expect(await app.act((a) => a.badgeNewCode('did:glos:otieno', 'Again'))).toEqual(OFF_SHIFT);
    expect(app.state.queueError).toBe(OFF_SHIFT.detail);
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBe(before);
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
  });

  // 2026-12-06 — the owner: "fix all as recommended", the first: a driver stopped by one of us, and let drive again.
  it('a driver stopped, and let drive again: read in the badge photos’ own answer; each with why and who; said; the lists read again — a refusal back to the row', async () => {
    const STOPPED = { did: 'did:glos:baraka', displayName: 'Baraka Mwangi', stopped: { reason: 'Numbers not theirs', at: SENT, by: 'Juma Mwangi' }, reach: 'driver' };
    const ALREADY: SbgError = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'SeeBuyGet staff have stopped this driver already', retryable: false };
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [], idMisses: [], stopped: [STOPPED] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    expect(app.state.badgeStopped).toEqual([STOPPED]);
    server.clear();
    expect(await app.act((a) => a.stopDriver('did:glos:otieno', 'Three numbers at two shops were not theirs'))).toBeNull();
    expect(server.called('stopDriver')).toEqual([['did:glos:otieno', { reason: 'Three numbers at two shops were not theirs', by: STAFF.name }]]);
    expect(server.called('letDriverDriveAgain')).toHaveLength(0);
    expect(app.state.done).toBe(t('tower.badgePhotos.stop.done'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    server.clear();
    // With the stop it lifts, as the row showed it (the second review of W5).
    expect(await app.act((a) => a.letDriverDriveAgain('did:glos:baraka', 'Their office showed the new card', SENT))).toBeNull();
    expect(server.called('letDriverDriveAgain')).toEqual([['did:glos:baraka', { reason: 'Their office showed the new card', by: STAFF.name, stoppedAt: SENT }]]);
    expect(server.called('stopDriver')).toHaveLength(0);
    expect(app.state.done).toBe(t('tower.badgePhotos.stop.againDone'));
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    // Refused: back to the row; nothing said as done, nothing read again.
    server.answers.stopDriver = { error: ALREADY };
    server.clear();
    await app.act(async () => undefined);
    const before = app.state.done;
    expect(await app.act((a) => a.stopDriver('did:glos:baraka', 'Again'))).toEqual(ALREADY);
    expect(app.state.queueError).toBe(ALREADY.detail);
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBe(before);
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
    // None stopped: said as none; a failed read: unread, never none.
    const none = await runTowerApp(standInServer({ badgePhotoQueue: { data: { items: [] } } }), { roles: ['vetting'] });
    expect(none.state.badgeStopped).toEqual([]);
    await none.stop();
    const failed = await runTowerApp(standInServer({ badgePhotoQueue: { error: ALREADY } }), { roles: ['vetting'] });
    expect(failed.state.badgeStopped).toBeNull();
    await failed.stop();
  });

  // 2026-12-06 — the owner: "fix as recommended", the fifth: a shop or hub where five or more drivers' numbers were not theirs.
  it('a shop or hub where ID numbers were not the drivers’: read in the badge photos’ own answer; looked into with what was found and who; said; the lists read again', async () => {
    // 2026-12-06 — with of how many drivers checked there, carried as the server says it (the owner: "fix all as recommended", the third).
    const COUNTER = { did: 'did:glos:shop-mawe', name: 'Mawe Shop', kind: 'shop', country: 'KE', drivers: 5, since: SENT, toldAt: SENT, share: { missed: 5, checked: 7 } };
    const NOTHING_WAITS: SbgError = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'Nothing waits about the ID numbers typed at this shop or hub: somebody has looked into it already', retryable: false };
    const server = standInServer({ badgePhotoQueue: { data: { items: [], disputed: [], idMisses: [], idMissCounters: [COUNTER] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    expect(app.state.badgeIdMissCounters).toEqual([COUNTER]);
    // Its own list: never among the drivers'.
    expect(app.state.badgeIdMisses).toEqual([]);
    server.clear();
    expect(await app.act((a) => a.badgeIdMissCounterSeen('did:glos:shop-mawe', 'A new clerk typed the plate; shown how to read the card'))).toBeNull();
    expect(server.called('badgeIdMissCounterSeen')).toEqual([['did:glos:shop-mawe', { reason: 'A new clerk typed the plate; shown how to read the card', by: STAFF.name }]]);
    // Nothing done to any driver's row.
    expect(server.called('badgeIdMissesSeen')).toHaveLength(0);
    expect(app.state.done).toBe(t('tower.badgePhotos.idMissCounters.seenDone'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    // Refused: back to the row; nothing said as done, nothing read again.
    server.answers.badgeIdMissCounterSeen = { error: NOTHING_WAITS };
    server.clear();
    await app.act(async () => undefined);
    const before = app.state.done;
    expect(await app.act((a) => a.badgeIdMissCounterSeen('did:glos:shop-mawe', 'Again'))).toEqual(NOTHING_WAITS);
    expect(app.state.queueError).toBe(NOTHING_WAITS.detail);
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBe(before);
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
    // None waiting: said as none; a failed read: unread, never none.
    const none = await runTowerApp(standInServer({ badgePhotoQueue: { data: { items: [] } } }), { roles: ['vetting'] });
    expect(none.state.badgeIdMissCounters).toEqual([]);
    await none.stop();
    const failed = await runTowerApp(standInServer({ badgePhotoQueue: { error: NOTHING_WAITS } }), { roles: ['vetting'] });
    expect(failed.state.badgeIdMissCounters).toBeNull();
    await failed.stop();
  });

  // 2026-12-10 (w6-hub round 4) — from an address-change row, the place asked to drop its own pin: by this person's sign-in, by kind.
  it('a place whose address changed, asked for its own pin: sent by kind with who asked; said; the lists read again — a refusal back to the panel', async () => {
    const ROW = { kind: 'hub', id: 'mdp_ruiru', name: 'Ruiru hub', country: 'KE', to: 'Thika Road 4, Ruiru', at: SENT, locatedBy: 'pin' };
    const PINNED: SbgError = { code: 'INVALID_STATE', status: 409, title: 'INVALID_STATE', detail: 'This place dropped its own pin after its address changed: there is nothing to ask', retryable: false };
    const server = standInServer({ addressChanges: { data: { items: [ROW] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    expect(app.state.addressChanges).toEqual([ROW]);
    server.clear();
    await app.act((a) => a.askPin('hub', 'mdp_ruiru'));
    expect(server.called('askHubPin')).toEqual([['mdp_ruiru', STAFF.name]]);
    expect(server.called('askShopPin')).toHaveLength(0);
    expect(app.state.done).toBe(t('tower.addressChanges.pinAskedDone'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('addressChanges')).toHaveLength(1);
    server.clear();
    await app.act((a) => a.askPin('shop', 'did:glos:njeri'));
    expect(server.called('askShopPin')).toEqual([['did:glos:njeri', STAFF.name]]);
    // Refused: said on the panel; nothing said as done, nothing read again.
    server.answers.askShopPin = { error: PINNED };
    server.clear();
    await app.act(async () => undefined);
    const before = app.state.done;
    await app.act((a) => a.askPin('shop', 'did:glos:njeri'));
    expect(app.state.queueError).toBe(PINNED.detail);
    expect([app.state.busyId, app.state.done, server.called('addressChanges')]).toEqual([null, before, []]);
    await app.stop();
  });

  // 2026-12-06 — the owner: "fix all as recommended", the second: the number behind "Call the shop" or "Call the hub".
  it('the number behind “Call the shop”: asked for that shop alone, handed back to the row, and kept nowhere in the console', async () => {
    const COUNTER = { did: 'did:glos:shop-mawe', name: 'Mawe Shop', kind: 'shop', country: 'KE', drivers: 5, since: SENT, toldAt: SENT };
    const NOTHING_WAITS: SbgError = { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'Nothing waits about the ID numbers typed at this shop or hub: somebody has looked into it already', retryable: false };
    const reach = { who: 'shop', held: true, phone: '+254712345678' };
    const server = standInServer({ badgePhotoQueue: { data: { items: [], idMissCounters: [COUNTER] } }, counterReach: { data: reach } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    // Opening the list asks no number.
    expect(server.called('counterReach')).toHaveLength(0);
    server.clear();
    expect(await app.act((a) => a.counterReach('did:glos:shop-mawe'))).toEqual(reach);
    expect(server.called('counterReach')).toEqual([['did:glos:shop-mawe']]);
    // Never a driver's number asked for it.
    expect(server.called('badgePhotoReach')).toHaveLength(0);
    // A look, not an act: nothing busy, nothing said, no list read again — and the number in no part of the console's state.
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    expect(JSON.stringify(app.state)).not.toContain('712345678');
    // Refused: the refusal, to the row alone.
    server.answers.counterReach = { error: NOTHING_WAITS };
    expect(await app.act((a) => a.counterReach('did:glos:shop-mawe'))).toEqual(NOTHING_WAITS);
    expect(app.state.queueError).toBeNull();
    await app.stop();
  });

  // 2026-12-06 — the owner: "fix all as recommended", the fourth: "History" on a shop's or hub's row.
  it('a shop’s or hub’s history: asked for that shop alone, its steps handed to the row as the server wrote them, and kept nowhere in the console', async () => {
    const COUNTER = { did: 'did:glos:shop-mawe', name: 'Mawe Shop', kind: 'shop', country: 'KE', drivers: 5, since: SENT, toldAt: SENT };
    const steps = [
      { act: 'seen', at: SENT, drivers: 5, by: 'Amina', reason: 'A new clerk read the wrong line' },
      { act: 'called', at: SENT, drivers: 5, by: 'Amina', reach: 'shop' },
      { act: 'told', at: SENT, drivers: 5, checked: 6 },
    ];
    const NOT_STAFF: SbgError = { code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: 'Only SeeBuyGet staff', retryable: false };
    const server = standInServer({ badgePhotoQueue: { data: { items: [], idMissCounters: [COUNTER] } }, counterHistory: { data: { did: 'did:glos:shop-mawe', items: steps } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    // Opening the list asks no history.
    expect(server.called('counterHistory')).toHaveLength(0);
    server.clear();
    expect(await app.act((a) => a.counterHistory('did:glos:shop-mawe'))).toEqual(steps);
    expect(server.called('counterHistory')).toEqual([['did:glos:shop-mawe']]);
    // The shop's, never a driver's history asked for it.
    expect(server.called('badgePhotoHistory')).toHaveLength(0);
    // A look, not an act: nothing busy, nothing said, no list read again, and no step in the console's state.
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    expect(JSON.stringify(app.state)).not.toContain('A new clerk read the wrong line');
    // None yet: an empty history, which the row says.
    server.answers.counterHistory = { data: { did: 'did:glos:shop-mawe', items: [] } };
    expect(await app.act((a) => a.counterHistory('did:glos:shop-mawe'))).toEqual([]);
    // Refused: the refusal, to the row alone.
    server.answers.counterHistory = { error: NOT_STAFF };
    expect(await app.act((a) => a.counterHistory('did:glos:shop-mawe'))).toEqual(NOT_STAFF);
    expect(app.state.queueError).toBeNull();
    await app.stop();
  });

  // 2026-12-07 — the owner: "Still many weaknesses, fix them as well", W1: a shop or hub found by part of its name.
  it('shops and hubs found by part of their name: asked with the words and the page, handed back with how many in all — a look, not an act', async () => {
    const FOUND = { did: 'did:glos:shop-mawe', name: 'Mawe Shop', kind: 'shop', country: 'KE', steps: 3, lastAt: SENT, waiting: false };
    const REFUSED: SbgError = { code: 'FIELD_REQUIRED', status: 400, title: 'FIELD_REQUIRED', detail: 'Type part of the shop’s or hub’s name', retryable: false };
    const server = standInServer({ findCounters: { data: { items: [FOUND], total: 21 } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    // Opening the console asks nothing of it.
    expect(server.called('findCounters')).toHaveLength(0);
    server.clear();
    expect(await app.act((a) => a.findCounters('mawe', 0))).toEqual({ items: [FOUND], total: 21 });
    expect(server.called('findCounters')).toEqual([[{ q: 'mawe', limit: LISTING_PAGE, offset: 0 }]]);
    server.clear();
    await app.act((a) => a.findCounters('mawe', LISTING_PAGE));
    expect(server.called('findCounters')).toEqual([[{ q: 'mawe', limit: LISTING_PAGE, offset: LISTING_PAGE }]]);
    // An answer that does not say how many in all: as many as came.
    server.answers.findCounters = { data: { items: [FOUND] } };
    expect(await app.act((a) => a.findCounters('mawe', 0))).toEqual({ items: [FOUND], total: 1 });
    // Refused: the refusal, to the finder alone.
    server.answers.findCounters = { error: REFUSED };
    expect(await app.act((a) => a.findCounters('mawe', 0))).toEqual(REFUSED);
    // A look, not an act: nothing busy, nothing said, no list read again, and nothing found kept in the console's state.
    expect(app.state.busyId).toBeNull();
    expect(app.state.done).toBeNull();
    expect(app.state.queueError).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    expect(JSON.stringify(app.state)).not.toContain('Mawe Shop');
    await app.stop();
  });

  it('a driver found by the badge number as typed: their row, none, or the refusal — nothing else asked', async () => {
    const found = { did: 'did:glos:neema', displayName: 'Neema Wanjiru', badgeId: 'DRV-1A2B3C4D', portrait: { photoRef: 'med_now', addedAt: SENT } };
    const server = standInServer({ findBadgePhoto: { data: { items: [found] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.findBadgePhoto('1a2b3c4d'))).toEqual({ items: [found] });
    expect(server.called('findBadgePhoto')).toEqual([['1a2b3c4d']]);
    server.answers.findBadgePhoto = { data: { items: [] } };
    expect(await app.act((a) => a.findBadgePhoto('DRV-00000000'))).toEqual({ items: [] });
    const empty: SbgError = { code: 'FIELD_REQUIRED', status: 400, title: 'FIELD_REQUIRED', detail: 'Type the badge number', retryable: false };
    server.answers.findBadgePhoto = { error: empty };
    expect(await app.act((a) => a.findBadgePhoto(' '))).toEqual(empty);
    // A look, not an act: no row is busy, and no list is read again.
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
  });

  it('a renewed card: read, then read again by somebody else — the number as read, "from another country" only once said, who read it', async () => {
    const server = standInServer({ badgePhotoQueue: { data: { items: [waiting()] } } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.readRenewedId('did:glos:amos', 'read', 'NX4B7K2P9'))).toBeNull();
    expect(server.called('readRenewedId')).toEqual([['did:glos:amos', { idNumber: 'NX4B7K2P9', by: STAFF.name }]]);
    expect(server.called('confirmRenewedId')).toEqual([]);
    expect(app.state.done).toBe(t('tower.badgePhotos.renewedReadDone'));
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    server.clear();
    expect(await app.act((a) => a.readRenewedId('did:glos:amos', 'confirm', BSN, true))).toBeNull();
    expect(server.called('confirmRenewedId')).toEqual([['did:glos:amos', { idNumber: BSN, foreignDocument: true, by: STAFF.name }]]);
    expect(server.called('readRenewedId')).toEqual([]);
    expect(app.state.done).toBe(t('tower.badgePhotos.renewedRecorded'));
    expect(server.called('badgePhotoQueue')).toHaveLength(1);
    await app.stop();
  });

  it('a renewed card the server refuses: back to the row, with what it carries; nothing said as done, nothing read again', async () => {
    const differs: SbgError = { code: 'INVALID_INPUT', status: 400, title: 'INVALID_INPUT', detail: 'That is not the number the first member of staff read.', retryable: false, params: { field: 'idNumber', differs: true } };
    const server = standInServer({ badgePhotoQueue: { data: { items: [waiting()] } }, confirmRenewedId: { error: differs } });
    const app = await runTowerApp(server, { roles: ['vetting'] });
    server.clear();
    expect(await app.act((a) => a.readRenewedId('did:glos:amos', 'confirm', 'NX4B7K2P8'))).toEqual(differs);
    expect(app.state.queueError).toBe(differs.detail);
    expect(app.state.done).not.toBe(t('tower.badgePhotos.renewedRecorded'));
    expect(app.state.busyId).toBeNull();
    expect(server.called('badgePhotoQueue')).toHaveLength(0);
    await app.stop();
  });
});

/*
 * 2026-12-05 — STAFF NOTICES (the owner: "We need notification of staff when they do not have their console open"): the
 * console says which screen a member of staff has in front of them, so what is urgent there is not sent to everybody half an
 * hour on; its bell moves when a notice arrives; and on a desk others share, whoever signs in has their own notices come to it
 * and signing out takes them off — closing the console does not.
 */
const SEEN = 'POST /v1/sbg/operators/me/notices/seen';
const VAPID = 'BGdKs8o8SwKFtZWmRYPEy5j8tccJ2bbBzExTX0xJW2qzb6ft9Rot26iGI9p4u5_5e0jXTskaRLJrNW7p3oIP37U';

async function until(pred: () => boolean): Promise<void> {
  for (let i = 0; i < 60 && !pred(); i += 1) await settle();
  expect(pred()).toBe(true);
}

/** A computer where notices are allowed, the console's worker is up, and it was turned on for notices before. */
function aDesk() {
  const sub = {
    endpoint: 'https://push.example/desk',
    toJSON: () => ({ endpoint: 'https://push.example/desk', keys: { p256dh: 'p256', auth: 'authsecret' } }),
    unsubscribe: vi.fn(() => Promise.resolve(true)),
  };
  const reg = { scope: 'http://localhost/', active: {}, pushManager: { getSubscription: () => Promise.resolve(sub), subscribe: () => Promise.resolve(sub) } };
  const Notif = { permission: 'granted' as NotificationPermission, requestPermission: () => Promise.resolve('granted' as NotificationPermission) };
  vi.stubGlobal('Notification', Notif);
  (window as unknown as Record<string, unknown>).PushManager = function PushManager() {};
  (window as unknown as Record<string, unknown>).Notification = Notif;
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: () => Promise.resolve(reg) } });
  return sub;
}

/** The live view, written to as the server would. */
function aStream() {
  let ctl!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (ctl = c) });
  const enc = new TextEncoder();
  return { body, say: (s: string) => ctl.enqueue(enc.encode(s)) };
}

describe('the console, its notices', () => {
  let shown: DocumentVisibilityState = 'visible';
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    shown = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => shown });
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
    localStorage.clear();
    delete (navigator as unknown as Record<string, unknown>).serviceWorker;
    delete (window as unknown as Record<string, unknown>).PushManager;
    delete (window as unknown as Record<string, unknown>).Notification;
    delete (document as unknown as Record<string, unknown>).visibilityState;
  });

  it('a screen a notice opens, in front of a member of staff, is said as seen: on opening it, and on coming back to the console', async () => {
    const server = standInServer();
    const app = await runTowerApp(server, { roles: ['support', 'vetting'] });
    expect(app.state.screen).toBe('network');
    expect(server.called(SEEN)).toEqual([[{ screen: 'network' }]]);
    server.clear();
    await app.act((a) => a.go('cases'));
    expect(server.called(SEEN)).toEqual([[{ screen: 'cases' }]]);
    // A screen no notice opens says nothing.
    server.clear();
    await app.act((a) => a.go('rates'));
    expect(server.called(SEEN)).toEqual([]);
    // Behind another window nobody is looking: said when they come back to it.
    shown = 'hidden';
    await app.act((a) => a.go('approvals'));
    expect(server.called(SEEN)).toEqual([]);
    shown = 'visible';
    await app.act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(server.called(SEEN)).toEqual([[{ screen: 'approvals' }]]);
    // Their notices: one and the same for as long as they are signed in, so the bell does not read itself over and over.
    const notices = app.actions.notices();
    expect(notices).not.toBeNull();
    expect(app.actions.notices()).toBe(notices);
    await app.stop();
  });

  it('a company, and the setup key, have no notices: no bell, and nothing said as seen', async () => {
    saveCreds({ mode: 'company', email: 'admin@kilima.test' });
    const company = standInServer({ 'GET /v1/sbg/entities/admins/me': { data: { name: 'Kilima Imports', entityId: 'ent_kilima' } } });
    const app = await openTowerApp(company);
    expect(app.actions.notices()).toBeNull();
    await app.act((a) => a.go('cases'));
    expect(company.called(SEEN)).toEqual([]);
    await app.stop();
    clearCreds();
    saveCreds({ mode: 'operator', name: 'Setup' });
    const setup = standInServer({ staff: { data: { items: [], setupOnly: true } } });
    const key = await openTowerApp(setup);
    expect(key.actions.notices()).toBeNull();
    await key.act((a) => a.go('network'));
    expect(setup.called(SEEN)).toEqual([]);
    await key.stop();
  });

  it('the bell hears its own through the live view: a notice arriving, or one read on another computer', async () => {
    const live = aStream();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => (String(url).endsWith('/v1/sbg/live') ? { status: 200, ok: true, body: live.body } : new Promise(() => undefined))),
    );
    const bell = await runHook(() => useLiveTick(['bell']));
    const app = await runTowerApp(standInServer(), { roles: ['support'] });
    live.say('event: live\ndata: {"topics":[]}\n\n');
    live.say('event: changed\ndata: {"topics":["bell"]}\n\n');
    await until(() => bell.current === 1);
    await app.stop();
    await bell.stop();
  });

  it('on a desk others share: whoever signs in has their notices come to it; signing out takes it off on the server, and turns nothing off here', async () => {
    const sub = aDesk();
    const server = standInServer({ 'GET /v1/sbg/notifications/vapid-public-key': { data: { key: VAPID } } });
    const app = await runTowerApp(server, { roles: ['support'] });
    await until(() => server.called('POST /v1/sbg/operators/me/notices/subscribe').length === 1);
    // With this computer's clock, so their quiet hours and their morning go by the clock they work by.
    expect(server.called('POST /v1/sbg/operators/me/notices/subscribe')[0]?.[0]).toMatchObject({ endpoint: sub.endpoint, keys: { p256dh: 'p256', auth: 'authsecret' }, zone: expect.any(String) });
    server.clear();
    await app.act((a) => a.signOut());
    await until(() => server.called('DELETE /v1/sbg/operators/me/notices/subscribe').length === 1);
    expect(server.called('DELETE /v1/sbg/operators/me/notices/subscribe')).toEqual([[{ endpoint: sub.endpoint }]]);
    // The browser keeps its subscription, and nothing here says notices were turned off: the next person's come to it.
    expect(sub.unsubscribe).not.toHaveBeenCalled();
    expect(turnedOffHere()).toBe(false);
    expect(app.state.phase).toBe('signin');
    await app.stop();
  });
});

/*
 * 2026-12-08 — WHY A SIGN-IN TO THE CONSOLE DID NOT GO THROUGH, IN THE READER'S WORDS (the review of the refusals in the
 * reader's words): with no signal it said the browser's "Failed to fetch", and for a wrong setup key the guard's English
 * "Invalid client credentials". A wrong password, a sign-in locked: the server's own sentence, in the reader's language now that
 * the sign-in asks in it (appclient.ts publicRequest); the authenticator's code not right, which the server writes in English
 * only: the app's line.
 */
describe('the console’s sign-in, refused', () => {
  const refusal = (code: string, status: number, detail: string): SbgError => ({ code, status, title: 'Unauthorized', detail, retryable: false });

  it('says the server’s sentence for the person, the line for no signal, and its own line where a guard turned it away', () => {
    expect(signInSaid(refusal('AUTH_FAILED', 401, 'That email and password do not match an account.'), false)).toBe('That email and password do not match an account.');
    expect(signInSaid(refusal('PASSWORD_LOCKED', 429, 'Signing in is locked for 14 more minutes.'), false)).toBe('Signing in is locked for 14 more minutes.');
    const lost = signInSaid(refusal('NETWORK', 0, 'Failed to fetch'), true);
    expect(lost).not.toContain('Failed to fetch');
    expect(lost).toBe(errorSentence(refusal('NETWORK', 0, '')));
    expect(signInSaid(refusal('UNAUTHORIZED', 401, 'Invalid client credentials'), true)).toBe(t('tower.signIn.rejected'));
    expect(signInSaid(refusal('UNAUTHORIZED', 401, 'Invalid client credentials'), false)).toBe(t('error.wrong_sign_in'));
    const code = { ...refusal('AUTH_FAILED', 401, 'That code is not right — type the one your authenticator app shows now'), params: { field: 'code' } };
    expect(signInSaid(code, false)).toBe(t('error.wrong_code'));
    expect(signInSaid(null, true)).toBe(t('tower.signIn.rejected'));
    expect(signInSaid(undefined, false)).toBe(t('error.generic'));
    // Every way in says it so: the setup key, its first read, a company's sign-in and staff's — and none says a detail itself.
    const src = readFileSync('src/apps/tower/useTowerApp.ts', 'utf8');
    expect(src.match(/signInError: (asksCode \? null : )?signInSaid\(/g)).toHaveLength(4);
    expect(src).not.toMatch(/signInError: [^,\n]*\.detail/);
  });
});

describe('the bus drivers on the routes, run (2026-12-13)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });
  const ROUTE = { corridorId: 'cor_1', name: 'Nairobi – Nakuru', status: 'active' };
  const BUS = { driverDid: 'did:glos:bus-1', badgeId: 'BADGE-1', name: 'Juma', corridorId: 'cor_1', vehicleType: 'bus', capacityKg: 800, cardCode: '482913', cardQr: 'BADGE-1-482913:abc' };

  it('a driver added sends only their name and route, the form emptied and the list read again', async () => {
    let listed: unknown[] = [];
    const server = standInServer({
      corridors: { data: [ROUTE] },
      busDrivers: () => ({ data: listed }),
      addBusDriver: () => {
        listed = [BUS];
        return { data: BUS };
      },
    });
    const app = await runTowerApp(server);
    await app.act((a) => a.go('corridors'));
    await settle();
    expect(app.state.busDrivers).toEqual([]);
    await app.act((a) => a.setBusDriverForm({ name: '  Juma ', corridorId: 'cor_1' }));
    await app.act((a) => a.addBusDriver());
    expect(server.called('addBusDriver')[0]).toEqual([{ name: 'Juma', corridorId: 'cor_1' }]);
    expect(app.state.busDriverForm).toEqual({ name: '', corridorId: '' });
    expect(app.state.done).toBe(t('tower.busDrivers.added'));
    expect(app.state.busDrivers).toEqual([BUS]);
    await app.stop();
  });

  it('a new card asks why first; given, it sends why and says the old card stops', async () => {
    const server = standInServer({ corridors: { data: [ROUTE] }, busDrivers: { data: [BUS] }, busDriverNewCard: { data: { ...BUS, cardCode: '111222' } } });
    const app = await runTowerApp(server);
    await app.act((a) => a.go('corridors'));
    await settle();
    expect(await app.act((a) => a.newBusCard('BADGE-1', '   '))).toBe(false);
    expect(server.called('busDriverNewCard')).toHaveLength(0);
    expect(await app.act((a) => a.newBusCard('BADGE-1', ' lost on the bus '))).toBe(true);
    expect(server.called('busDriverNewCard')[0]).toEqual(['BADGE-1', 'lost on the bus']);
    expect(app.state.done).toBe(t('tower.busDrivers.newCardDone'));
    await app.stop();
  });

  it('staff who may see the routes but not who drives them: the routes shown, no refusal over them, the panel shut', async () => {
    const forbidden: SbgError = { code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: '', retryable: false };
    const server = standInServer({ corridors: { data: [ROUTE] }, busDrivers: { error: forbidden } });
    const app = await runTowerApp(server, { roles: ['support'] });
    await app.act((a) => a.go('corridors'));
    await settle();
    expect(app.state.corridors).toEqual([ROUTE]);
    expect(app.state.queueError).toBeNull();
    expect(app.state.busDriversShut).toBe(true);
    expect(app.state.busDriversError).toBeNull();
    await app.stop();
  });
});

/*
 * 2026-12-17 (s4) — A PAYOUT STEP REFUSED BECAUSE IT MOVED MEANWHILE: a shop called its take-out back before it was sent, and the
 * member of staff pressed "Approve and send" on the row as it was read. The refusal goes back to the screen and the money list is
 * read again, so the row says "Cancelled" instead of offering the step again. A lost signal reads nothing again.
 */
describe('the console, a payout that moved meanwhile', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });

  it('refused because the shop cancelled it: said, and the payouts read again; no signal: said, nothing read', async () => {
    const cancelled: SbgError = { code: 'CONFLICT', status: 409, title: 'CONFLICT', detail: 'It was cancelled before it was sent, so there is nothing to send.', retryable: false };
    const server = standInServer({ movePayout: { error: cancelled } });
    const app = await runTowerApp(server, { roles: ['money'] });
    await app.act((a) => a.chooseEntity('sbg-ke'));
    await settle();
    server.clear();
    await app.act((a) => a.movePayout('pay_1', 'submit'));
    expect(server.called('movePayout')).toHaveLength(1);
    expect(app.state.queueError).toBe(cancelled.detail);
    expect(app.state.busyId).toBeNull();
    expect(server.called('payouts')).toEqual([['sbg-ke']]);
    server.answers.movePayout = { error: { code: 'NETWORK', status: 0, title: 'NETWORK', detail: '', retryable: true } };
    server.clear();
    await app.act((a) => a.movePayout('pay_1', 'submit'));
    expect(server.called('payouts')).toHaveLength(0);
    await app.stop();
  });

  it('2026-12-17 (w5): the Money screen open, it stays still for any change, and reads its money again when told `payouts`', async () => {
    const live = aStream();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => (String(url).endsWith('/v1/sbg/live') ? { status: 200, ok: true, body: live.body } : new Promise(() => undefined))),
    );
    const server = standInServer();
    const app = await runTowerApp(server, { roles: ['money', 'support'] });
    await app.act((a) => a.chooseEntity('sbg-ke'));
    await app.act((a) => a.go('money'));
    await settle();
    server.clear();
    live.say('event: live\ndata: {"topics":[]}\n\n');
    // Anything anywhere: the queues are read again, the money is not.
    live.say('event: changed\ndata: {"topics":["changed"]}\n\n');
    await until(() => server.called('disputedConstraints').length === 1);
    await settle();
    expect(server.called('payouts')).toHaveLength(0);
    await app.stop();

    // Its own money: read again.
    const again = aStream();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => (String(url).endsWith('/v1/sbg/live') ? { status: 200, ok: true, body: again.body } : new Promise(() => undefined))),
    );
    const server2 = standInServer();
    const app2 = await runTowerApp(server2, { roles: ['money'] });
    await app2.act((a) => a.chooseEntity('sbg-ke'));
    await app2.act((a) => a.go('money'));
    await settle();
    server2.clear();
    again.say('event: live\ndata: {"topics":[]}\n\n');
    again.say('event: changed\ndata: {"topics":["changed","payouts"]}\n\n');
    await until(() => server2.called('payouts').length === 1);
    expect(server2.called('payouts')).toEqual([['sbg-ke']]);
    await app2.stop();
  }, 15_000);
});
