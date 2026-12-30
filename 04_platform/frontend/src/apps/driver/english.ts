import '../../shared/i18n/base';
import { addEnglish, helpWordsAlso, speaksAlso, wordsOf, helpWordsOf } from '../../shared/i18n';
import { pl } from '../../shared/i18n/catalogs/pl';
import { ru } from '../../shared/i18n/catalogs/ru';
import { enLearn } from '../../shared/i18n/catalogs/en.learn';
import { enDriver } from '../../shared/i18n/catalogs/en.driver';
import { enAbbr } from '../../shared/i18n/catalogs/en.abbr';
import { enSiteHours } from '../../shared/i18n/catalogs/en.site-hours';
import { enComputer } from '../../shared/i18n/catalogs/en.computer';
import { enNumbers } from '../../shared/i18n/catalogs/en.numbers';

/**
 * The Driver app's English, added before anything of it is evaluated: main.tsx imports this first. Its own words only,
 * not the other apps', so its first download stays light on a slow connection (the user, 2026-10-23). The help's words
 * come when its Help opens, the articles about working in this app with them (en.help-app.ts), not on the public site.
 */
// 2026-12-25 — a week of hours in a line (en.site-hours.ts): the receiving hours of the door a load goes to.
addEnglish({ ...enDriver, ...enAbbr, ...enLearn, ...enSiteHours, ...enComputer, ...enNumbers });
helpWordsAlso(() => import('../../shared/i18n/catalogs/en.help-app').then((m) => m.enHelpApp));

// 2026-11-03 — the same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
wordsOf('driver', 'vehicles', 'energy', 'equipment', 'trailers', 'abbr', 'learn', 'site-hours', 'computer', 'numbers');
helpWordsOf('help-app');
// 2026-12-30 — and in two languages no other app is in: Polish and Russian, for whoever drives (shared/i18n/locales.ts, DRIVER_LOCALES).
speaksAlso({ pl, ru });
