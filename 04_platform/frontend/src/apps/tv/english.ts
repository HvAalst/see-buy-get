import '../../shared/i18n/base';
import { addEnglish, wordsOf } from '../../shared/i18n';
import { enScreens } from '../../shared/i18n/catalogs/en.screens';
import { enTv } from '../../shared/i18n/catalogs/en.tv';

/**
 * The television page's English, added before anything of it is evaluated: main.tsx imports this first. Its own words, and those a
 * connected screen shares with the Hub and the Business app ("Connect a screen", "Full screen").
 */
addEnglish({ ...enTv, ...enScreens });

// The same catalogues in the other languages, fetched only when one is chosen (shared/i18n/index.ts).
wordsOf('tv', 'screens');
