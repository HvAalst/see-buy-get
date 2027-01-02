import '../../shared/i18n/base';
import { addEnglish, helpWordsAlso, wordsOf, helpWordsOf } from '../../shared/i18n';
import { enSiteHours } from '../../shared/i18n/catalogs/en.site-hours';
import { enVendor } from '../../shared/i18n/catalogs/en.vendor';
import { enSeller } from '../../shared/i18n/catalogs/en.seller';
import { enAbbr } from '../../shared/i18n/catalogs/en.abbr';
import { enRefusal } from '../../shared/i18n/catalogs/en.refusal';
import { enAnotherWay } from '../../shared/i18n/catalogs/en.another-way';
import { enReturns } from '../../shared/i18n/catalogs/en.returns';
import { enComputer } from '../../shared/i18n/catalogs/en.computer';
import { enNumbers } from '../../shared/i18n/catalogs/en.numbers';
import { enReceipt } from '../../shared/i18n/catalogs/en.receipt';
import { enLearn } from '../../shared/i18n/catalogs/en.learn';

/**
 * The Store app's English, added before anything of it is evaluated: main.tsx imports this first. Its own words, and a
 * site's days and hours as every app says them (when a hub receives) — not the other apps' own, so its first download
 * stays light on a slow connection (the user, 2026-10-23). The help's words
 * come when its Help opens, the articles about working in this app with them (en.help-app.ts), not on the public site.
 */
addEnglish({ ...enVendor, ...enSeller, ...enSiteHours, ...enAbbr, ...enRefusal, ...enAnotherWay, ...enReturns, ...enComputer, ...enNumbers, ...enReceipt, ...enLearn });
helpWordsAlso(() => import('../../shared/i18n/catalogs/en.help-app').then((m) => m.enHelpApp));

// 2026-11-03 — the same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
wordsOf('site-hours', 'vendor', 'seller', 'abbr', 'refusal', 'another-way', 'returns', 'shop-week', 'computer', 'numbers', 'receipt', 'learn');
helpWordsOf('help-app');
