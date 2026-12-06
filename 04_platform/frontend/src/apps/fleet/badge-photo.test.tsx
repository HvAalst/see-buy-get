import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { formatDate, t } from '../../shared/i18n';
import './english';
import { BadgePhotoSheet, badgePhotoLine } from './screens/BadgePhotoSheet';
import type { DriverRow } from './types';
import type { FleetActions, FleetState } from './useFleetApp';

/*
 * 2026-12-05 — A DRIVER'S BADGE PHOTO, ANY TIME (the owner: "Improve as recommended"): under each driver in Drivers, a way
 * to see the face every counter sees and to send a new one with a photo of the driver's ID; a line under the driver while one
 * waits or was sent back.
 */
const SENT = '2026-12-05T08:00:00.000Z';
const amos = (more: Partial<DriverRow> = {}) => ({ did: 'did:glos:amos', displayName: 'Amos Kiprotich', ...more }) as DriverRow;
const actions = { badgePhotoShown: async () => null, sendBadgePhoto: async () => null, uploadPhoto: async () => null } as unknown as FleetActions;
const sheet = (driver: DriverRow | null) => renderToString(<BadgePhotoSheet driver={driver} state={{ busy: null } as unknown as FleetState} actions={actions} onClose={() => undefined} />);

describe('the line under a driver', () => {
  it('a new photo waiting, with the day it was sent; one sent back, marked; nothing otherwise', () => {
    expect(badgePhotoLine(amos(), t)).toBeNull();
    expect(badgePhotoLine(amos({ portrait: { photoRef: 'med_1', addedAt: SENT } }), t)).toBeNull();
    expect(badgePhotoLine(amos({ portraitSent: { sentAt: SENT, sentBy: 'office' } }), t)).toEqual({ text: t('fleet.badgePhoto.rowWaiting', { date: formatDate(SENT) }), warn: false });
    expect(badgePhotoLine(amos({ portraitRefusal: { reason: 'Blurred', at: SENT } }), t)).toEqual({ text: t('fleet.badgePhoto.rowRefused'), warn: true });
  });

  it('2026-12-05 — the driver said the photo is not them, or SeeBuyGet took it off: marked; a new one waiting says so first', () => {
    const disputed = { photoRef: 'med_1', addedAt: SENT, saidAt: SENT };
    expect(badgePhotoLine(amos({ portraitDisputed: disputed }), t)).toEqual({ text: t('fleet.badgePhoto.rowDisputed'), warn: true });
    // Said not to be them before a refusal of the last one sent: the counters' photo is the urgent part.
    expect(badgePhotoLine(amos({ portraitDisputed: disputed, portraitRefusal: { reason: 'Blurred', at: SENT } }), t)).toEqual({ text: t('fleet.badgePhoto.rowDisputed'), warn: true });
    expect(badgePhotoLine(amos({ portraitDisputed: disputed, portraitSent: { sentAt: SENT, sentBy: 'office' } }), t)).toEqual({ text: t('fleet.badgePhoto.rowWaiting', { date: formatDate(SENT) }), warn: false });
    const off = { reason: 'Not the driver', at: SENT };
    expect(badgePhotoLine(amos({ portraitTakenOff: off }), t)).toEqual({ text: t('fleet.badgePhoto.rowTakenOff'), warn: true });
    // A new photo accepted since: nothing to say of the one taken off.
    expect(badgePhotoLine(amos({ portraitTakenOff: off, portrait: { photoRef: 'med_2', addedAt: SENT } }), t)).toBeNull();
  });
});

describe('the sheet', () => {
  it('nothing for no driver', () => {
    expect(sheet(null)).toBe('');
  });

  it('what counters see, then the face and the ID to send — not before both are there', () => {
    const html = sheet(amos());
    expect(html).toContain(t('fleet.badgePhoto.title', { name: 'Amos Kiprotich' }));
    expect(html).toContain(t('fleet.badgePhoto.lede'));
    expect(html).toContain(t('common.badgePhoto.reading'));
    expect(html).toContain('id="badge-face"');
    expect(html).toContain('id="badge-id"');
    expect(html).toMatch(new RegExp(`<button[^>]*disabled[^>]*>[\\s\\S]*?${t('fleet.badgePhoto.send')}`));
  });

  it('2026-12-05 — a fleet in the Netherlands is told to cover the citizen service number on the photo of the ID; nowhere else', () => {
    const cover = t('common.idNumber.coverBsn').slice(0, t('common.idNumber.coverBsn').indexOf('(BSN)'));
    const inCountry = (country: string) => renderToString(<BadgePhotoSheet driver={amos()} state={{ busy: null, dashboard: { country } } as unknown as FleetState} actions={actions} onClose={() => undefined} />);
    expect(inCountry('NL')).toContain(cover);
    expect(inCountry('KE')).not.toContain(cover);
  });

  it('one waiting says when it was sent; one sent back says why, in the words of whoever compared it', () => {
    const waiting = sheet(amos({ portraitSent: { sentAt: SENT, sentBy: 'office' } }));
    expect(waiting).toContain(t('fleet.badgePhoto.waiting', { date: formatDate(SENT) }));
    expect(waiting).toContain(t('fleet.badgePhoto.sendAgain'));
    const back = sheet(amos({ portraitRefusal: { reason: 'Not the face on the ID', at: SENT } }));
    expect(back).toContain(t('fleet.badgePhoto.refusedTitle'));
    expect(back).toContain('Not the face on the ID');
  });

  it('2026-12-05 — a photo the driver said is not them says when; one SeeBuyGet took off says why, and that a new one is sent here', () => {
    const disputed = sheet(amos({ portraitDisputed: { photoRef: 'med_1', addedAt: SENT, saidAt: SENT } }));
    expect(disputed).toContain(t('fleet.badgePhoto.disputedTitle'));
    expect(disputed).toContain(t('fleet.badgePhoto.disputed', { date: formatDate(SENT) }));
    expect(disputed).not.toContain(t('fleet.badgePhoto.takenOffTitle'));
    const off = sheet(amos({ portraitTakenOff: { reason: 'The face is somebody else’s', at: SENT } }));
    expect(off).toContain(t('fleet.badgePhoto.takenOffTitle'));
    expect(off).toContain('The face is somebody else’s');
    expect(off).toContain(t('fleet.badgePhoto.takenOffNext'));
    // A new photo accepted since, or one the driver has since said is not them: the old reason is not said again.
    expect(sheet(amos({ portraitTakenOff: { reason: 'The face is somebody else’s', at: SENT }, portrait: { photoRef: 'med_2', addedAt: SENT } }))).not.toContain('The face is somebody else’s');
    expect(sheet(amos({ portraitTakenOff: { reason: 'The face is somebody else’s', at: SENT }, portraitDisputed: { photoRef: 'med_1', addedAt: SENT, saidAt: SENT } }))).not.toContain('The face is somebody else’s');
  });

  it('Drivers gives each driver the way to it, and the line under them (read from the screen’s source)', () => {
    const src = readFileSync(join(__dirname, 'screens', 'DriversScreen.tsx'), 'utf8');
    expect(src).toContain('badgePhotoLine(d, t)');
    expect(src).toContain("t('fleet.badgePhoto.btn')");
    expect(src).toMatch(/<BadgePhotoSheet driver=\{state\.drivers\.find\(\(x\) => x\.did === badgeDid\) \?\? null\}/);
  });
});
