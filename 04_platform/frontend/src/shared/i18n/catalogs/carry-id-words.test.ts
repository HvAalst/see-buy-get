import { describe, expect, it } from 'vitest';
import { enDriver } from './en.driver';
import { enFleet } from './en.fleet';
import { enHelpApp } from './en.help-app';
import { words as amDriver } from '../words/am/driver';
import { words as amFleet } from '../words/am/fleet';
import { words as amHelpApp } from '../words/am/help-app';
import { words as arDriver } from '../words/ar/driver';
import { words as arFleet } from '../words/ar/fleet';
import { words as arHelpApp } from '../words/ar/help-app';
import { words as bgDriver } from '../words/bg/driver';
import { words as bgFleet } from '../words/bg/fleet';
import { words as bgHelpApp } from '../words/bg/help-app';
import { words as frDriver } from '../words/fr/driver';
import { words as frFleet } from '../words/fr/fleet';
import { words as frHelpApp } from '../words/fr/help-app';
import { words as nlDriver } from '../words/nl/driver';
import { words as nlFleet } from '../words/nl/fleet';
import { words as nlHelpApp } from '../words/nl/help-app';
import { words as swDriver } from '../words/sw/driver';
import { words as swFleet } from '../words/sw/fleet';
import { words as swHelpApp } from '../words/sw/help-app';

/*
 * 2026-12-06 — WITH NO BADGE PHOTO, COUNTERS ASK FOR THE ID (the owner: "fix as recommended", the first). A counter that
 * shows no badge photo asks for the ID card or passport the driver signed up with, and may check its number. So every line
 * of the Driver app, the Fleet app and their help that says counters see the name and plate only also says to carry it, or
 * that counters ask for it, in every language. The server's notices are held to the same in sticker-told.spec.
 *
 * What this does not hold: the console's lines, which tell staff what counters see; the driver hears it from the notices.
 */
const ONLY_NAME_AND_PLATE = /name and (the )?plate( of \{name\})? only|only the name and (the )?plate/i;
/** The ID card or passport, or the Fleet app's short line under a driver: "and ask for their ID". */
const NAMES_THE_ID: Record<'en' | 'nl' | 'sw' | 'am' | 'bg' | 'fr' | 'ar', RegExp> = {
  en: /ID card or passport|ask for their ID/,
  nl: /paspoort|vragen om hun identiteitsbewijs/,
  sw: /pasipoti|zinaomba kitambulisho/,
  am: /ፓስፖርት|መታወቂያቸውንም ይጠይቃሉ/,
  bg: /паспорт|искат документ за самоличност/,
  fr: /passeport|demandent sa pièce d’identité/,
  ar: /جواز السفر|يطلب هويته/,
};
const CATALOGS: [string, Record<string, string>, Record<'nl' | 'sw' | 'am' | 'bg' | 'fr' | 'ar', Record<string, string>>][] = [
  ['Driver app', enDriver, { nl: nlDriver, sw: swDriver, am: amDriver, bg: bgDriver, fr: frDriver, ar: arDriver }],
  ['Fleet app', enFleet, { nl: nlFleet, sw: swFleet, am: amFleet, bg: bgFleet, fr: frFleet, ar: arFleet }],
  ['help', enHelpApp, { nl: nlHelpApp, sw: swHelpApp, am: amHelpApp, bg: bgHelpApp, fr: frHelpApp, ar: arHelpApp }],
];
const lines = CATALOGS.flatMap(([where, en, langs]) =>
  Object.entries(en)
    .filter(([, text]) => ONLY_NAME_AND_PLATE.test(text))
    .map(([key, text]) => ({ where, key, text, langs })),
);

describe('a line saying counters see the name and plate only asks for the ID', () => {
  it('found them: the driver’s, the fleet office’s and the help’s', () => {
    expect(lines.map((l) => l.key)).toEqual(
      expect.arrayContaining([
        'driver.badgePhoto.notMeAsk',
        'driver.badgePhoto.disputed',
        'driver.badgePhoto.takenOffOffice',
        'driver.badgePhoto.takenOffOwn',
        'fleet.badgePhoto.rowNone',
        'fleet.badgePhoto.homeBody',
        'fleet.badgePhoto.disputed',
        'fleet.badgePhoto.takenOffNext',
        'help.badge-photo.step6',
        'help.fleet-badge-photo.step5',
      ]),
    );
    // A line that says a counter sees the name and plate beside the photo is not one of them.
    expect(lines.map((l) => l.key)).not.toContain('fleet.badgePhoto.lede');
  });

  it('each says to carry the ID card or passport, or that counters ask for it, in every language', () => {
    for (const { where, key, text, langs } of lines) {
      expect(text, `${where}: ${key} says counters see the name and plate only, and not that they ask for the ID`).toMatch(NAMES_THE_ID.en);
      for (const lang of ['nl', 'sw', 'am', 'bg', 'fr', 'ar'] as const) expect(langs[lang][key], `${where}: ${key} in ${lang}`).toMatch(NAMES_THE_ID[lang]);
    }
  });
});
