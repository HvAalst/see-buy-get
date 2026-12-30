import '../../shared/i18n/base';
import { addEnglish, helpWordsAlso, wordsOf, helpWordsOf } from '../../shared/i18n';
import { enBusiness } from '../../shared/i18n/catalogs/en.business';
import { enAbbr } from '../../shared/i18n/catalogs/en.abbr';
import { enGoods } from '../../shared/i18n/catalogs/en.goods';
import { enSiteHours } from '../../shared/i18n/catalogs/en.site-hours';
import { enSpecialisms } from '../../shared/i18n/catalogs/en.specialisms';
import { enTowerBusiness } from '../../shared/i18n/catalogs/en.tower-business';
import { enRefusal } from '../../shared/i18n/catalogs/en.refusal';
import { enAnotherWay } from '../../shared/i18n/catalogs/en.another-way';
import { enDirectoryCard } from '../../shared/i18n/catalogs/en.directory-card';
import { enNowWith } from '../../shared/i18n/catalogs/en.now-with';
import { enScreens } from '../../shared/i18n/catalogs/en.screens';
import { enComputer } from '../../shared/i18n/catalogs/en.computer';
import { enLearn } from '../../shared/i18n/catalogs/en.learn';

/**
 * The Business app's English, added before anything of it is evaluated: main.tsx imports this first. Its own words;
 * those it says as other apps do (goods, a site's days and hours, what a clearing agent handles); and the words of the
 * console's screens it hosts (an import, depots, a contact card, a company's papers), which it went without from
 * 2026-10-22 until scripts/check-words.mjs found them missing. Not the other apps' own, so its first download stays
 * light on a slow connection (the user, 2026-10-23). The help's words come when its Help opens, the articles about
 * working in this app with them (en.help-app.ts), not on the public site. 2026-12-25: the lessons' words (en.learn.ts), as the
 * Hub and Fleet apps carry them, since Overview opens the lessons.
 */
addEnglish({ ...enBusiness, ...enGoods, ...enSiteHours, ...enSpecialisms, ...enTowerBusiness, ...enAbbr, ...enRefusal, ...enDirectoryCard, ...enAnotherWay, ...enNowWith, ...enScreens, ...enLearn, ...enComputer });
helpWordsAlso(() => import('../../shared/i18n/catalogs/en.help-app').then((m) => m.enHelpApp));

// 2026-11-03 — the same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
wordsOf('business', 'abbr', 'goods', 'site-hours', 'specialisms', 'tower-business', 'tower-shared', 'refusal', 'directory-card', 'another-way', 'now-with', 'screens', 'learn', 'computer');
helpWordsOf('help-app');
