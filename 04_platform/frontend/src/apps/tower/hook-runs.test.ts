// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import type { SbgError } from '../../lib/sbg';
import { clearCreds, saveCreds } from './api';
import type { FleetForm } from './fleets';
import { openTowerApp, runTowerApp, standInServer, STAFF } from './hookHarness';
import type { BadgePhotoRow } from './queues';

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

  it('a company’s administrator: asked whose the session is, and opened on their own containers', async () => {
    saveCreds({ mode: 'company', email: 'admin@kilima.test' });
    const server = standInServer({ 'GET /v1/sbg/entities/admins/me': { data: { name: 'Kilima Imports', entityId: 'ent_kilima' } } });
    const app = await openTowerApp(server);
    expect(app.state.phase).toBe('ready');
    expect(app.state.who).toMatchObject({ mode: 'company', name: 'Kilima Imports', entityId: 'ent_kilima' });
    expect(app.state.companyId).toBe('ent_kilima');
    expect(app.state.screen).toBe('imports');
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
});
