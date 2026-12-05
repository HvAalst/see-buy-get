// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import './english';
import { OFFICE, driverRow, later, oneDriver, runFleetApp, standInServer, type Reply } from './hookHarness';

/*
 * 2026-12-05 — THE FLEET APP, RUN (the owner: "Improve as recommended"): its own hook runs with a stand-in server
 * (hookHarness.ts), as the Shop, Driver and Hub apps' do. First what it reads when it opens, then a driver's new badge photo:
 * sent, the office told and Drivers read again, so the line under the driver says it is being checked; a refusal goes back
 * to the sheet that sent it, nothing said as sent and nothing read again; while SeeBuyGet has not answered, it says it is
 * sending; and the photo every counter shows now, read for one of the office's drivers.
 */
let app: Awaited<ReturnType<typeof runFleetApp>> | null = null;
afterEach(async () => {
  await app?.stop();
  app = null;
  localStorage.clear();
});

const AMOS = driverRow().did;

describe('the Fleet app, opened', () => {
  it('opens for the office kept on this computer and reads its console once', async () => {
    const server = standInServer(oneDriver());
    app = await runFleetApp(server);
    expect(app.state.phase).toBe('ready');
    expect(app.state.manager?.did).toBe(OFFICE);
    expect(server.called('drivers')).toHaveLength(1);
    expect(app.state.drivers.map((d) => d.did)).toEqual([AMOS]);
  });
});

describe('a driver’s new badge photo, run', () => {
  const sentAt = '2026-12-05T08:00:00.000Z';

  it('sends the face and the ID for that driver, says so, and reads Drivers again: the new one shown as being checked', async () => {
    let sent = false;
    const server = standInServer(
      oneDriver({
        drivers: () => ({ data: [driverRow(sent ? { portraitSent: { sentAt, sentBy: 'office' } } : {})] }),
        sendBadgePhoto: () => {
          sent = true;
          return { data: { did: AMOS } };
        },
      }),
    );
    app = await runFleetApp(server);
    server.clear();
    let refusal: unknown = 'not answered';
    await app.act(async (a) => void (refusal = await a.sendBadgePhoto(AMOS, 'med_face', 'med_id')));
    expect(refusal).toBeNull();
    expect(server.called('sendBadgePhoto')).toEqual([[AMOS, 'med_face', 'med_id']]);
    expect(app.state.toasts[app.state.toasts.length - 1]).toMatchObject({ title: t('fleet.badgePhoto.sentToast'), detail: t('fleet.badgePhoto.sentDetail') });
    expect(server.called('drivers')).toHaveLength(1);
    expect(app.state.drivers[0]).toMatchObject({ did: AMOS, portraitSent: { sentAt, sentBy: 'office' } });
    expect(app.state.busy).toBeNull();
  });

  it('a refusal goes back to the sheet: nothing said as sent, nothing read again', async () => {
    const refused: Reply = { error: { code: 'INVALID_INPUT', status: 400, title: 'Refused', detail: 'That driver is not in your fleet.', retryable: false } as unknown as Reply['error'] };
    const server = standInServer(oneDriver({ sendBadgePhoto: refused }));
    app = await runFleetApp(server);
    server.clear();
    const before = app.state.toasts.length;
    let refusal: unknown = null;
    await app.act(async (a) => void (refusal = await a.sendBadgePhoto(AMOS, 'med_face', 'med_id')));
    expect(refusal).toMatchObject({ code: 'INVALID_INPUT', detail: 'That driver is not in your fleet.' });
    expect(app.state.toasts.slice(before).map((x) => x.title)).not.toContain(t('fleet.badgePhoto.sentToast'));
    expect(server.called('drivers')).toEqual([]);
    expect(app.state.busy).toBeNull();
  });

  it('says it is sending while SeeBuyGet has not answered, and stops once it has', async () => {
    const held = later<Reply>();
    const server = standInServer(oneDriver({ sendBadgePhoto: () => held.promise }));
    app = await runFleetApp(server);
    let sending: Promise<unknown> = Promise.resolve();
    await app.act((a) => {
      sending = a.sendBadgePhoto(AMOS, 'med_face', 'med_id');
    });
    expect(app.state.busy).toBe(`badge-photo:${AMOS}`);
    held.resolve({ data: { did: AMOS } });
    await app.act(async () => {
      await sending;
    });
    expect(app.state.busy).toBeNull();
  });

  it('sends nothing without both photos', async () => {
    const server = standInServer(oneDriver());
    app = await runFleetApp(server);
    await app.act(async (a) => {
      await a.sendBadgePhoto(AMOS, 'med_face', '');
      await a.sendBadgePhoto(AMOS, '', 'med_id');
    });
    expect(server.called('sendBadgePhoto')).toEqual([]);
  });

  it('reads the photo counters see for one of its drivers, and says no answer as null', async () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgo=';
    const server = standInServer(oneDriver({ badgePhotoShown: { data: { photo: PNG, checkedAt: sentAt } } }));
    app = await runFleetApp(server);
    expect(await app.actions.badgePhotoShown(AMOS)).toEqual({ photo: PNG, checkedAt: sentAt });
    expect(server.called('badgePhotoShown')).toEqual([[AMOS]]);
    server.answers.badgePhotoShown = { error: { code: 'NETWORK', status: 0, title: 'No signal', detail: '', retryable: true } as unknown as Reply['error'] };
    expect(await app.actions.badgePhotoShown(AMOS)).toBeNull();
    // Nothing added yet: an empty answer, said as none rather than as no answer.
    server.answers.badgePhotoShown = { data: null };
    expect(await app.actions.badgePhotoShown(AMOS)).toEqual({});
  });
});

describe('a driver added by the office, run (2026-12-05: in the Netherlands never a BSN)', () => {
  const form = { displayName: 'Daan', fullName: 'Daan de Vries', nationalId: '111222333', mobile: '+31612345678', classes: ['bike'] };

  it('sends the number as typed, and "from another country" only once the office has said so', async () => {
    const server = standInServer(oneDriver({ onboardDriver: { data: { did: 'did:sbg:driver:daan', status: 'ACTIVE' } } }));
    app = await runFleetApp(server);
    await app.act((a) => a.setDForm(form));
    await app.act((a) => a.submitDriver());
    const [first] = server.called('onboardDriver')[0] as [Record<string, unknown>];
    expect(first).toMatchObject({ nationalId: '111222333' });
    expect(first).not.toHaveProperty('foreignDocument');
    server.clear();
    await app.act((a) => a.setDForm({ ...form, foreignDocument: true }));
    await app.act((a) => a.submitDriver());
    expect(server.called('onboardDriver')[0]?.[0]).toMatchObject({ nationalId: '111222333', foreignDocument: true });
    // Added, the form starts empty again: the next driver is not said to be from another country.
    expect(app.state.dForm.foreignDocument).toBe(false);
  });
});
