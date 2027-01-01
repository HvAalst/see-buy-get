import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { formatDate, t } from '../../shared/i18n';
import { enHelpApp } from '../../shared/i18n/catalogs/en.help-app';
import './english';
import { BadgePhotoSheet, NoBadgePhotoCard, badgePhotoLine, stoppedLine, withoutBadgePhoto } from './screens/BadgePhotoSheet';
import { DriverPill } from './screens/DriverNow';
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
  it('a new photo waiting, with the day it was sent; one sent back, marked; none at all, said; nothing once counters show one', () => {
    // 2026-12-06 — no badge photo: said under the driver, not marked: the photo stays optional.
    expect(badgePhotoLine(amos(), t)).toEqual({ text: t('fleet.badgePhoto.rowNone'), warn: false });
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

describe('2026-12-06 — drivers with no badge photo, counted on the home screen', () => {
  const none = amos({ did: 'did:glos:none' });
  const shown = amos({ did: 'did:glos:shown', portrait: { photoRef: 'med_1', addedAt: SENT } });
  const waiting = amos({ did: 'did:glos:waiting', portraitSent: { sentAt: SENT, sentBy: 'office' } });
  const disputed = amos({ did: 'did:glos:disputed', portraitDisputed: { photoRef: 'med_1', addedAt: SENT, saidAt: SENT } });
  const off = amos({ did: 'did:glos:off', portraitTakenOff: { reason: 'Not the driver', at: SENT } });
  const back = amos({ did: 'did:glos:back', portraitRefusal: { reason: 'Blurred', at: SENT } });
  const card = (drivers: DriverRow[]) => renderToString(<NoBadgePhotoCard drivers={drivers} onOpen={() => undefined} />);

  it('counts those the office can send one for: none at all, taken off, sent back; never one shown, waiting, or said not to be them', () => {
    expect(withoutBadgePhoto([none, shown, waiting, disputed, off, back]).map((d) => d.did)).toEqual(['did:glos:none', 'did:glos:off', 'did:glos:back']);
    expect(withoutBadgePhoto([])).toEqual([]);
  });

  it('the card: how many and the way to Drivers; nothing when every driver has one', () => {
    expect(card([shown, waiting, disputed])).toBe('');
    expect(card([])).toBe('');
    const two = card([none, shown, off]);
    expect(two).toContain(t('fleet.badgePhoto.homeTitle'));
    expect(two).toContain(t('fleet.badgePhoto.homeBody', { n: 2 }));
    expect(two).toContain(t('fleet.nav.drivers'));
    expect(card([none])).toContain(t('fleet.badgePhoto.homeBody', { n: 1 }));
    expect(t('fleet.badgePhoto.homeBody', { n: 1 })).not.toBe(t('fleet.badgePhoto.homeBody', { n: 2 }).replace('2', '1'));
  });

  it('the home screen shows it, with the office’s drivers, opening Drivers (read from the screen’s source)', () => {
    const src = readFileSync(join(__dirname, 'screens', 'DashboardScreen.tsx'), 'utf8');
    expect(src).toContain("<NoBadgePhotoCard drivers={state.drivers} onOpen={() => actions.go('drivers')} />");
  });

  it('the help says so in every language, naming the home screen’s count as it shows', async () => {
    expect(enHelpApp['help.fleet-badge-photo.note1']).toContain(`“${t('fleet.badgePhoto.homeTitle')}”`);
    for (const lang of ['nl', 'sw', 'am', 'bg', 'fr', 'ar']) {
      const help = ((await import(`../../shared/i18n/words/${lang}/help-app.ts`)) as { words: Record<string, string> }).words;
      const fleet = ((await import(`../../shared/i18n/words/${lang}/fleet.ts`)) as { words: Record<string, string> }).words;
      expect(help['help.fleet-badge-photo.note1'], lang).toContain(`“${fleet['fleet.badgePhoto.homeTitle']}”`);
    }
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

/*
 * 2026-12-06 — A DRIVER STOPPED BY SEEBUYGET STAFF (the owner: "fix all as recommended", the first): under the driver, when,
 * the words of staff and how to answer; their chip says it in words, never by its look alone.
 */
describe('a driver stopped by SeeBuyGet staff', () => {
  const STOP = { reason: 'Three numbers at two shops were not theirs', at: SENT };

  it('the line under them: when, the words of staff, how to answer; nothing when not stopped', () => {
    expect(stoppedLine(amos({ stoppedByStaff: STOP }), t)).toBe(t('fleet.drivers.stoppedRow', { date: formatDate(SENT), reason: STOP.reason }));
    expect(stoppedLine(amos({ stoppedByStaff: { ...STOP, bringsFirst: true } }), t)).toBe(t('fleet.drivers.stoppedBring', { date: formatDate(SENT), reason: STOP.reason }));
    expect(stoppedLine(amos({ stoppedByStaff: STOP }), t)).toContain(STOP.reason);
    expect(stoppedLine(amos(), t)).toBeNull();
  });

  it('Drivers shows the line, and the chip says “Stopped by SeeBuyGet” before anything else', () => {
    const src = readFileSync(join(__dirname, 'screens', 'DriversScreen.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(src).toContain('const stopped = stoppedLine(d, t);');
    expect(src).toContain('<DriverPill d={d} doing={doing} clock={clock} />');
    // Before a paper that lapsed, and before what they are doing now.
    const pill = renderToString(<DriverPill d={amos({ stoppedByStaff: STOP, offRoad: ['licence'] })} doing={{ state: 'working' }} clock={Date.now()} />);
    expect(pill).toContain('pill--danger');
    expect(pill).toContain(t('fleet.drivers.stoppedPill'));
    expect(pill).not.toContain(t('fleet.papers.offRoad'));
    expect(pill).not.toContain(t('fleet.now.working'));
  });

  it('the help says so in every language, naming the chip as it shows', async () => {
    expect(enHelpApp['help.fleet-badge-photo.note3']).toContain(`“${t('fleet.drivers.stoppedPill')}”`);
    for (const lang of ['nl', 'sw', 'am', 'bg', 'fr', 'ar']) {
      const help = ((await import(`../../shared/i18n/words/${lang}/help-app.ts`)) as { words: Record<string, string> }).words;
      const fleet = ((await import(`../../shared/i18n/words/${lang}/fleet.ts`)) as { words: Record<string, string> }).words;
      expect(help['help.fleet-badge-photo.note3'], lang).toContain(`“${fleet['fleet.drivers.stoppedPill']}”`);
    }
  });
});
