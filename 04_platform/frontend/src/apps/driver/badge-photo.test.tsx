import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'preact-render-to-string';
import { readerLocale, t } from '../../shared/i18n';
import '../driver/english';
import { BadgePhotoSheet, badgePhotoRowSub } from './screens/BadgePhotoSheet';
import type { DriverActions, DriverState } from './useDriverApp';

/*
 * 2026-12-05 — YOUR BADGE PHOTO, IN THE MENU (the owner: "Improve as recommended"): the face every counter sees before it
 * hands the driver anything; a courier sends a new one with a photo of their ID, a fleet's driver is told their office adds
 * it. The menu row says where it stands without opening it.
 */
type Driver = NonNullable<DriverState['driver']>;
const amos = (more: Partial<Driver> = {}) => ({ did: 'did:glos:amos', displayName: 'Amos Kiprotich', ...more }) as Driver;
const SENT = '2026-12-05T08:00:00.000Z';
const actions = { badgePhotoShown: async () => null, sendBadgePhoto: async () => null, uploadPhoto: async () => null } as unknown as DriverActions;
const sheet = (driver: Driver) => renderToString(<BadgePhotoSheet state={{ driver, busy: null } as unknown as DriverState} actions={actions} onClose={() => undefined} />);

describe('the menu row’s second line', () => {
  it('none yet, shown at counters, a new one being checked — and a courier’s last one not accepted', () => {
    expect(badgePhotoRowSub(amos(), t)).toBe(t('driver.badgePhoto.rowNone'));
    expect(badgePhotoRowSub(amos({ portrait: { photoRef: 'med_1', addedAt: SENT } }), t)).toBe(t('driver.badgePhoto.rowOn'));
    expect(badgePhotoRowSub(amos({ portrait: { photoRef: 'med_1', addedAt: SENT }, portraitSent: { sentAt: SENT, sentBy: 'driver' } }), t)).toBe(t('driver.badgePhoto.rowWaiting'));
    expect(badgePhotoRowSub(amos({ portraitRefusal: { reason: 'Blurred', at: SENT } }), t)).toBe(t('driver.badgePhoto.rowRefused'));
    // A fleet's driver is not asked to send another: their office does, and is told why.
    expect(badgePhotoRowSub(amos({ managerDid: 'did:glos:fleet', portraitRefusal: { reason: 'Blurred', at: SENT } }), t)).toBe(t('driver.badgePhoto.rowNone'));
    // A new one being checked says so before an old refusal.
    expect(badgePhotoRowSub(amos({ portraitRefusal: { reason: 'Blurred', at: SENT }, portraitSent: { sentAt: SENT, sentBy: 'driver' } }), t)).toBe(t('driver.badgePhoto.rowWaiting'));
  });

  it('2026-12-05 — one they said is not them is being looked at; one SeeBuyGet took off says so until a new one is shown', () => {
    const disputed = { photoRef: 'med_1', addedAt: SENT, saidAt: SENT };
    expect(badgePhotoRowSub(amos({ portraitDisputed: disputed }), t)).toBe(t('driver.badgePhoto.rowDisputed'));
    // Before a courier's refused one, and after a new one being checked.
    expect(badgePhotoRowSub(amos({ portraitDisputed: disputed, portraitRefusal: { reason: 'Blurred', at: SENT } }), t)).toBe(t('driver.badgePhoto.rowDisputed'));
    expect(badgePhotoRowSub(amos({ portraitDisputed: disputed, portraitSent: { sentAt: SENT, sentBy: 'driver' } }), t)).toBe(t('driver.badgePhoto.rowWaiting'));
    const off = { reason: 'Not the driver', at: SENT };
    expect(badgePhotoRowSub(amos({ portraitTakenOff: off }), t)).toBe(t('driver.badgePhoto.rowTakenOff'));
    expect(badgePhotoRowSub(amos({ portraitTakenOff: off, managerDid: 'did:glos:fleet' }), t)).toBe(t('driver.badgePhoto.rowTakenOff'));
    // A new photo shown since: shown, whatever was taken off before.
    expect(badgePhotoRowSub(amos({ portraitTakenOff: off, portrait: { photoRef: 'med_2', addedAt: SENT } }), t)).toBe(t('driver.badgePhoto.rowOn'));
  });
});

describe('the sheet', () => {
  it('a courier: what counters see, then their face and their ID to send — not before both are there', () => {
    const html = sheet(amos());
    expect(html).toContain(t('driver.badgePhoto.lede'));
    expect(html).toContain(t('common.badgePhoto.reading'));
    expect(html).toContain('id="badge-face"');
    expect(html).toContain('id="badge-id"');
    expect(html).toContain(t('driver.badgePhoto.idNote'));
    expect(html).toMatch(new RegExp(`<button[^>]*disabled[^>]*>[\\s\\S]*?${t('driver.badgePhoto.send')}`));
    expect(html).not.toContain(t('driver.badgePhoto.byOffice'));
  });

  it('2026-12-05 — a courier who works in the Netherlands is told to cover the citizen service number on the photo of the ID; nowhere else', () => {
    const cover = t('common.idNumber.coverBsn').slice(0, t('common.idNumber.coverBsn').indexOf('(BSN)'));
    expect(sheet(amos({ workCountry: 'NL' }))).toContain(cover);
    expect(sheet(amos({ workCountry: 'KE' }))).not.toContain(cover);
  });

  it('a fleet’s driver: their office adds it, so nothing to send here', () => {
    const html = sheet(amos({ managerDid: 'did:glos:fleet' }));
    expect(html).toContain(t('driver.badgePhoto.byOffice'));
    expect(html).not.toContain('id="badge-face"');
    expect(html).not.toContain(t('driver.badgePhoto.send'));
  });

  it('a new one waiting says who sent it and when; a courier’s last one sent back says why', () => {
    const day = new Date(SENT).toLocaleDateString(readerLocale());
    expect(sheet(amos({ portraitSent: { sentAt: SENT, sentBy: 'driver' } }))).toContain(t('driver.badgePhoto.waiting', { day }));
    const office = sheet(amos({ managerDid: 'did:glos:fleet', portraitSent: { sentAt: SENT, sentBy: 'office' } }));
    expect(office).toContain(t('driver.badgePhoto.officeWaiting', { day }));
    // Sent: the button offers to send these instead.
    expect(sheet(amos({ portraitSent: { sentAt: SENT, sentBy: 'driver' } }))).toContain(t('driver.badgePhoto.sendAgain'));
    const refused = sheet(amos({ portraitRefusal: { reason: 'The ID is not readable', at: SENT } }));
    expect(refused).toContain(t('driver.badgePhoto.refusedTitle'));
    expect(refused).toContain('The ID is not readable');
    // Their office's photo sent back is their office's to hear.
    expect(sheet(amos({ managerDid: 'did:glos:fleet', portraitRefusal: { reason: 'The ID is not readable', at: SENT } }))).not.toContain('The ID is not readable');
  });

  it('2026-12-05 — one they said is not them says when; one SeeBuyGet took off says why, and how a new one comes', () => {
    const day = new Date(SENT).toLocaleDateString(readerLocale());
    const disputed = sheet(amos({ portraitDisputed: { photoRef: 'med_1', addedAt: SENT, saidAt: SENT } }));
    expect(disputed).toContain(t('driver.badgePhoto.disputedTitle'));
    expect(disputed).toContain(t('driver.badgePhoto.disputed', { day }));
    const own = sheet(amos({ portraitTakenOff: { reason: 'Somebody else’s face', at: SENT } }));
    expect(own).toContain(t('driver.badgePhoto.takenOffTitle'));
    expect(own).toContain('Somebody else’s face');
    expect(own).toContain(t('driver.badgePhoto.takenOffOwn'));
    expect(own).not.toContain(t('driver.badgePhoto.takenOffOffice'));
    // A fleet's driver: their office sends the new one.
    const office = sheet(amos({ managerDid: 'did:glos:fleet', portraitTakenOff: { reason: 'Somebody else’s face', at: SENT } }));
    expect(office).toContain(t('driver.badgePhoto.takenOffOffice'));
    expect(office).not.toContain(t('driver.badgePhoto.takenOffOwn'));
    // Shown again since, or said not to be them since: the old reason is not said again.
    expect(sheet(amos({ portraitTakenOff: { reason: 'Somebody else’s face', at: SENT }, portrait: { photoRef: 'med_2', addedAt: SENT } }))).not.toContain('Somebody else’s face');
    expect(sheet(amos({ portraitTakenOff: { reason: 'Somebody else’s face', at: SENT }, portraitDisputed: { photoRef: 'med_1', addedAt: SENT, saidAt: SENT } }))).not.toContain('Somebody else’s face');
  });
});

describe('in the menu', () => {
  it('a row for every signed-in driver, saying where their photo stands, opening the sheet — drawn while it is open', () => {
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toMatch(/\.\.\.\(state\.driver \? \[\{ key: 'badge-photo', icon: 'camera' as const, label: t\('driver\.badgePhoto\.row'\), sub: badgePhotoRowSub\(state\.driver, t\), onClick: \(\) => setBadgePhotoOpen\(true\) \}\] : \[\]\)/);
    expect(app).toContain('{badgePhotoOpen ? <BadgePhotoSheet state={state} actions={actions} onClose={() => setBadgePhotoOpen(false)} /> : null}');
  });
});
