// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BegunStore } from '../../shared/begunForms';
import './english';
import { oneDriver, runFleetApp, standInServer, type Answer } from './hookHarness';

/*
 * 2026-12-26 — IN THE FLEET APP, a driver, a vehicle or a run half filled in is back when the phone closed the app (shared/keptForm.ts), and is
 * there on the office's computer too (shared/begunForms.ts). An ID number, a licence's number and the word on a criminal record are
 * never kept: they are asked again.
 */
/** The office's sign-in no longer known to the server, as the session's own client tells it. */
const ENDED = { code: 'BAD_REQUEST', status: 400, title: 'Signed out', detail: 'Your session has ended.', retryable: false, params: { source: 'mint' } } as never;
const pause = (ms = 350) => new Promise((done) => setTimeout(done, ms));
const kept = () => Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:'));
let app: Awaited<ReturnType<typeof runFleetApp>> | null = null;

/** What our server keeps for this person; `signal` off is a yard with no signal. */
function begunThere() {
  const on = new Map<string, { form: unknown; savedAt: string }>();
  const there: { on: typeof on; signal: boolean; store: BegunStore } = {
    on,
    signal: true,
    store: {
      wait: 0,
      saved: async (kind: string) => (there.signal ? (on.get(kind) ?? null) : null),
      read: async (kind: string) => on.get(kind)?.form ?? null,
      keep: () => undefined,
      put: (kind: string, form: unknown, got?: () => void) => {
        if (!there.signal) return;
        on.set(kind, { form: JSON.parse(JSON.stringify(form)), savedAt: new Date().toISOString() });
        got?.();
      },
      drop: (kind: string) => void on.delete(kind),
    } as BegunStore,
  };
  return there;
}
const open = async (answers: Record<string, Answer> = oneDriver(), begun?: BegunStore) => {
  const server = standInServer(answers);
  if (begun) Object.assign(server.make() as object, { begun });
  app = await runFleetApp(server);
  return app;
};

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
    await open();
    await app!.act((a) => a.go('drivers'));
    await app!.act((a) => a.setDForm({ displayName: 'Amos', fullName: 'Amos Kiprotich', nationalId: '30111222', licenceNumber: 'DL-778899', criminalRecordClear: true, classes: ['truck'] }));
    // Off to another screen with the last letter just typed: that letter is kept too.
    await app!.act((a) => a.go('vehicles'));
    await app!.act((a) => a.setVForm({ plate: 'KDA 100A', vehicleClass: 'van', equipment: ['pallet_truck'] as never }));
    await pause();
    const said = kept().map((k) => localStorage.getItem(k)).join('');
    for (const never of ['30111222', 'DL-778899']) expect(said, never).not.toContain(never);
    await app!.stop();

    await open();
    await app!.act((a) => a.go('drivers'));
    expect(app!.state.dForm).toMatchObject({ displayName: 'Amos', fullName: 'Amos Kiprotich', nationalId: '', licenceNumber: '', criminalRecordClear: false, classes: ['truck'] });
    expect(app!.formsBack).toEqual({ driver: true, vehicle: false, run: false });
    await app!.act((a) => a.go('vehicles'));
    expect(app!.state.vForm).toMatchObject({ plate: 'KDA 100A', vehicleClass: 'van', equipment: ['pallet_truck'] });
    expect(app!.formsBack.vehicle).toBe(true);
  });

  it('are still there when the sign-in ran out, once the office is signed in again', async () => {
    await open();
    await app!.act((a) => a.go('drivers'));
    await app!.act((a) => a.setDForm({ displayName: 'Amos' }));
    await pause();
    await app!.stop();
    await open(oneDriver({ drivers: { error: ENDED } }));
    expect([app!.state.phase, app!.state.dForm.displayName, kept().length]).toEqual(['signin', '', 1]);
    await app!.stop();
    await open();
    await app!.act((a) => a.go('drivers'));
    expect(app!.state.dForm.displayName).toBe('Amos');
  });

  it('a driver onboarded is gone from the phone; the office signed out, all of it', async () => {
    await open({ ...oneDriver(), onboardDriver: { data: { did: 'did:new', displayName: 'Amos' } } });
    await app!.act((a) => a.go('runs'));
    await app!.act((a) => a.setRForm({ km: '40' }));
    await pause();
    await app!.act((a) => a.go('drivers'));
    await app!.act((a) => a.setDForm({ displayName: 'Amos', fullName: 'Amos Kiprotich' }));
    await pause();
    expect(kept()).toHaveLength(2);
    await app!.act((a) => a.setDForm({ nationalId: '30111222', mobile: '0712000000' }));
    await app!.act((a) => a.submitDriver());
    await pause();
    expect(app!.state.dForm.displayName).toBe('');
    expect(kept()).toHaveLength(1);
    await app!.act((a) => a.signOut());
    await pause();
    expect(kept()).toEqual([]);
  });
});

describe('begun on the phone, finished at the office', () => {
  it('goes to our server and leaves the phone; a computer that was open all day has it as the screen opens', async () => {
    const there = begunThere();
    await open(oneDriver(), there.store);
    await app!.act((a) => a.go('drivers'));
    await app!.act((a) => a.setDForm({ displayName: 'Amos', nationalId: '30111222' }));
    await pause(1100);
    expect(kept()).toEqual([]);
    expect(there.on.get('driver')!.form).toMatchObject({ displayName: 'Amos' });
    expect(JSON.stringify(there.on.get('driver'))).not.toContain('30111222');
    await app!.stop();

    // The computer, open on another screen; more is typed on the phone meanwhile.
    localStorage.clear();
    await open(oneDriver(), there.store);
    there.on.set('driver', { form: { ...(there.on.get('driver')!.form as object), displayName: 'Amos K' }, savedAt: new Date().toISOString() });
    await app!.act((a) => a.go('drivers'));
    expect(app!.state.dForm.displayName).toBe('Amos K');
    expect(app!.formsBack.driver).toBe(true);
  });

  it('with no signal it stays on the phone, and is sent when the app opens with signal again', async () => {
    const there = begunThere();
    there.signal = false;
    await open(oneDriver(), there.store);
    await app!.act((a) => a.go('vehicles'));
    await app!.act((a) => a.setVForm({ plate: 'KDA 100A' }));
    await pause(1100);
    expect([kept().length, there.on.size]).toEqual([1, 0]);
    await app!.stop();

    there.signal = true;
    await open(oneDriver(), there.store);
    await app!.act((a) => a.go('vehicles'));
    expect(app!.state.vForm.plate).toBe('KDA 100A');
    expect([kept().length, there.on.size]).toEqual([0, 1]);
  });
});
