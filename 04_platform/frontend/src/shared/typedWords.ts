import { getLocale } from './i18n';
import { isRTL } from './i18n/locales';

/**
 * 2027-01-01 — WORDS SOMEBODY TYPED, QUOTED IN A SENTENCE OF OURS. What staff or a driver writes is often in another language than the one the
 * reader has the app in: English words in an Arabic sentence had their full stop and the closing mark at the wrong end. In a language that is
 * read from right to left they are kept in a direction of their own, which the words themselves decide. Anywhere else nothing is added.
 */
export const typedWords = (words: string): string => (isRTL(getLocale()) ? `\u2068${words}\u2069` : words);
