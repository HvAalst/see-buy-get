// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './english';
import { oneDriver, runFleetApp, standInServer } from './hookHarness';

/*
 * 2026-12-26 — IN THE FLEET APP, a driver, a vehicle or a run half filled in is back when the phone closed the app (shared/keptForm.ts). An ID
 * number, a licence's number and the word on a criminal record are never kept: they are asked again.
 */
/** The office's sign-in no longer known to the server, as the session's own client tells it. */
const ENDED = { code: 'BAD_REQUEST', status: 400, title: 'Signed out', detail: 'Your session has ended.', retryable: false, params: { source: 'mint' } } as never;
const pause = () => new Promise((done) => setTimeout(done, 350));
const kept = () => Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:'));
let app: Awaited<ReturnType<typeof runFleetApp>> | null = null;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(async () => {
  await app?.stop();
  app = null;
  vi.unstubAllGlobals();
});

describe('the three long forms', () => {
  it('are back each on its own screen, without what is never kept', async () => {
    app = await runFleetApp(standInServer(oneDriver()));
    await app.act((a) => a.setDForm({ displayName: 'Amos', fullName: 'Amos Kiprotich', nationalId: '30111222', licenceNumber: 'DL-778899', criminalRecordClear: true, classes: ['truck'] }));
    await app.act((a) => a.setVForm({ plate: 'KDA 100A', vehicleClass: 'van', equipment: ['pallet_truck'] as never }));
    await pause();
    const said = kept().map((k) => localStorage.getItem(k)).join('');
    for (const never of ['30111222', 'DL-778899']) expect(said, never).not.toContain(never);
    await app.stop();

    app = await runFleetApp(standInServer(oneDriver()));
    expect(app.state.dForm).toMatchObject({ displayName: 'Amos', fullName: 'Amos Kiprotich', nationalId: '', licenceNumber: '', criminalRecordClear: false, classes: ['truck'] });
    expect(app.state.vForm).toMatchObject({ plate: 'KDA 100A', vehicleClass: 'van', equipment: ['pallet_truck'] });
    expect(app.formsBack).toEqual({ driver: true, vehicle: true, run: false });
  });

  it('are still there when the sign-in ran out, once the office is signed in again', async () => {
    app = await runFleetApp(standInServer(oneDriver()));
    await app.act((a) => a.setDForm({ displayName: 'Amos' }));
    await pause();
    await app.stop();
    app = await runFleetApp(standInServer(oneDriver({ drivers: { error: ENDED } })));
    expect([app.state.phase, app.state.dForm.displayName, kept().length]).toEqual(['signin', '', 1]);
    await app.stop();
    app = await runFleetApp(standInServer(oneDriver()));
    expect(app.state.dForm.displayName).toBe('Amos');
  });

  it('a driver onboarded is gone from the phone; the office signed out, all of it', async () => {
    app = await runFleetApp(standInServer({ ...oneDriver(), onboardDriver: { data: { did: 'did:new', displayName: 'Amos' } } }));
    await app.act((a) => a.setDForm({ displayName: 'Amos', fullName: 'Amos Kiprotich' }));
    await app.act((a) => a.setRForm({ km: '40' }));
    await pause();
    expect(kept()).toHaveLength(2);
    await app.act((a) => a.setDForm({ nationalId: '30111222', mobile: '0712000000' }));
    await app.act((a) => a.submitDriver());
    await pause();
    expect(app.state.dForm.displayName).toBe('');
    expect(kept()).toHaveLength(1);
    await app.act((a) => a.signOut());
    await pause();
    expect(kept()).toEqual([]);
  });
});
