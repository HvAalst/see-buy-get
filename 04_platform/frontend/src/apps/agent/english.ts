import '../../shared/i18n/base';
import { addEnglish, helpWordsAlso, wordsOf, helpWordsOf } from '../../shared/i18n';
import { enAgent } from '../../shared/i18n/catalogs/en.agent';
import { enAbbr } from '../../shared/i18n/catalogs/en.abbr';
import { enRefusal } from '../../shared/i18n/catalogs/en.refusal';
import { enSiteTools } from '../../shared/i18n/catalogs/en.site-tools';
import { enNowWith } from '../../shared/i18n/catalogs/en.now-with';
import { enLearn } from '../../shared/i18n/catalogs/en.learn';
import { enReturns } from '../../shared/i18n/catalogs/en.returns';
import { enScreens } from '../../shared/i18n/catalogs/en.screens';
import { enComputer } from '../../shared/i18n/catalogs/en.computer';
import { enNumbers } from '../../shared/i18n/catalogs/en.numbers';
import { enReceipt } from '../../shared/i18n/catalogs/en.receipt';

/**
 * The Shop app's English, added before anything of it is evaluated: main.tsx imports this first. Its own words only,
 * not the other apps', so its first download stays light on a slow connection (the user, 2026-10-23). The help's words
 * come when its Help opens, the articles about working in this app with them (en.help-app.ts), not on the public site.
 * 2026-12-24 — and a connected screen's, which the Hub and the Business app say too (a television at the counter).
 */
addEnglish({ ...enAgent, ...enAbbr, ...enRefusal, ...enSiteTools, ...enNowWith, ...enLearn, ...enReturns, ...enScreens, ...enComputer, ...enNumbers, ...enReceipt });
helpWordsAlso(() => import('../../shared/i18n/catalogs/en.help-app').then((m) => m.enHelpApp));

// 2026-11-03 — the same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
wordsOf('agent', 'goods', 'counter', 'abbr', 'refusal', 'site-tools', 'now-with', 'learn', 'returns', 'screens', 'computer', 'numbers', 'receipt');
helpWordsOf('help-app');
