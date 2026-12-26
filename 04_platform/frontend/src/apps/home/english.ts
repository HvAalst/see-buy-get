import { addEnglish, helpWordsAlso, wordsOf, helpWordsOf, restOfEnglish } from '../../shared/i18n';
import { enStart } from './startWords';

/**
 * THE FRONT DOOR'S OWN ENGLISH, AND NOTHING ELSE (the user, 2026-10-23: "the loading time of the homepage should be short
 * for a low quality phone with poor connection"). Not the other apps' words, and not the help's: those are the biggest
 * part of every app's code, and the homepage shows none of them. A help page loads the help's words before it is drawn
 * (main.tsx), a help sheet when it opens (useHelpWords). main.tsx imports this first.
 */
// What a courier's own vehicle runs on (2026-11-03): eighteen short words, not the vehicles' whole catalogue.
// 2026-12-21 — the first download carries only the words the first screen shows (startWords.ts, made by
// `npm run start-words` from what was built); the common catalogue and the front door's own come straight after
// (main.tsx starts the fetch), and every screen fetched later waits for them (lazyScreens.ts).
addEnglish(enStart);
restOfEnglish(() =>
  Promise.all([
    import('../../shared/i18n/catalogs/en').then((m) => m.en),
    import('../../shared/i18n/catalogs/en.home').then((m) => m.enHome),
    import('../../shared/i18n/catalogs/en.front').then((m) => m.enFront),
    import('../../shared/i18n/catalogs/en.pages').then((m) => m.enPages),
    import('../../shared/i18n/catalogs/en.for-partners').then((m) => m.enForPartners),
    import('../../shared/i18n/catalogs/en.privacy').then((m) => m.enPrivacy),
    import('../../shared/i18n/catalogs/en.energy').then((m) => m.enEnergy),
  ]),
);
// The trade’s short forms said in full in a help sheet’s articles (shared/abbr.ts): fetched with the help’s words when a
// help sheet opens, never in the first download.
helpWordsAlso(() => import('../../shared/i18n/catalogs/en.abbr').then((m) => m.enAbbr));

// 2026-11-03 — the same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
// 2026-12-17 — and a shop's week (shared/ui/ShopWeek.tsx adds its English as it loads, never in the first download).
wordsOf('home', 'specialisms', 'front', 'pages', 'for-partners', 'privacy', 'energy', 'shop-week');
helpWordsOf('abbr');
