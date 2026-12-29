import '../../shared/i18n/base';
import { addEnglish, helpWordsAlso, wordsOf, helpWordsOf } from '../../shared/i18n';
import { enPartner } from '../../shared/i18n/catalogs/en.partner';
import { enAbbr } from '../../shared/i18n/catalogs/en.abbr';
import { enComputer } from '../../shared/i18n/catalogs/en.computer';
import { enForPartners } from '../../shared/i18n/catalogs/en.for-partners';
import { enLearn } from '../../shared/i18n/catalogs/en.learn';

/**
 * The Partner app's English, added before anything of it is evaluated: main.tsx imports this first. Its own words — the
 * hands' card it shares with every app is in the base words already — and the abbreviations. The help's words come when its
 * Help opens, with the articles about working in an app (en.help-app.ts). 2026-12-29: the words of a practice round's strip
 * (en.learn.ts), as the Hub, Fleet and Business apps carry them.
 */
addEnglish({ ...enPartner, ...enAbbr, ...enComputer, ...enForPartners, ...enLearn });
helpWordsAlso(() => import('../../shared/i18n/catalogs/en.help-app').then((m) => m.enHelpApp));

// The same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
wordsOf('partner', 'abbr', 'computer', 'for-partners', 'learn');
helpWordsOf('help-app');
