import '../../shared/i18n/base';
import { addEnglish, helpWordsAlso, wordsOf, helpWordsOf } from '../../shared/i18n';
import { enSend } from '../../shared/i18n/catalogs/en.send';
import { enAbbr } from '../../shared/i18n/catalogs/en.abbr';
import { enNowWith } from '../../shared/i18n/catalogs/en.now-with';
import { enReturns } from '../../shared/i18n/catalogs/en.returns';
import { enComputer } from '../../shared/i18n/catalogs/en.computer';

/**
 * The Send app's English, added before anything of it is evaluated: main.tsx imports this first. Its own words only,
 * not the other apps', so its first download stays light on a slow connection (the user, 2026-10-23). The help's words
 * come when its Help opens, the articles about working in this app with them (en.help-app.ts), not on the public site.
 */
addEnglish({ ...enSend, ...enAbbr, ...enNowWith, ...enReturns, ...enComputer });
helpWordsAlso(() => import('../../shared/i18n/catalogs/en.help-app').then((m) => m.enHelpApp));

// 2026-11-03 — the same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
// 2026-12-17 — and a shop's week (shared/ui/ShopWeek.tsx adds its English as it loads).
wordsOf('send', 'abbr', 'now-with', 'returns', 'shop-week', 'computer');
helpWordsOf('help-app');
