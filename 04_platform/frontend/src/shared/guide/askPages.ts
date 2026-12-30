import type { MessageKey, Translate } from '../i18n';
import { ARTICLE_EXTRAS, ARTICLE_SPECS, articleOf, type GuideApp, type GuideArticle } from './articles';
import { consoleArticles } from './staff-articles';

/**
 * 2026-12-24 — THE SERVER'S COPY OF THE HELP, which a question typed in it is answered from (backend ask-pages.ts). Written by
 * `npm run ask-pages` into backend/assets/ask/, one file a language and one for our staff's own help, and by nothing else: ask-pages.test.ts
 * fails when a word of the help changed and the copy did not. No app imports this: it is for that script and that test.
 */
export interface AskPageOut {
  id: string;
  title: string;
  apps: string[];
  site?: true;
  lines: string[];
}

/** An example on a drawing (the consignment note's boxes) is not something to answer from. */
const isExample = (part: string) => /^cmr/.test(part);

const pageOf = (a: GuideArticle, more: string[], site: boolean): AskPageOut => ({
  id: a.id,
  title: a.title,
  apps: a.apps.filter((x) => x !== 'console'),
  ...(site ? { site: true as const } : {}),
  lines: [a.summary, ...(a.steps ?? []), ...(a.notes ?? []), ...more],
});

/** Every article outside our staff's own, in one language; or one app's alone, for a language only that app speaks (locales.ts, DRIVER_LOCALES). */
export function askPages(t: Translate, app?: GuideApp): AskPageOut[] {
  return ARTICLE_SPECS.filter((s) => (app ? s.apps.includes(app) : s.apps.some((x) => x !== 'console'))).map((s) =>
    pageOf(articleOf(s, t), (ARTICLE_EXTRAS[s.id] ?? []).filter((part) => !isExample(part)).map((part) => t(`help.${s.id}.${part}` as MessageKey)), Boolean(s.site)),
  );
}

/** What the console shows: the staff's own articles, and those partners read too with the staff's lines in place. English. */
export function askStaffPages(t: Translate): AskPageOut[] {
  return consoleArticles(t).map((a) => ({ ...pageOf(a, [], false), apps: ['console'] }));
}

/** The words the server makes its live pages of: the countries that are open, and the firms in the directory. */
export const ASK_SAY = ['countries', 'countriesAbout', 'open', 'testing', 'coming', 'nowhere', 'elsewhere', 'firms', 'firmsAbout', 'places', 'clears'] as const;
const KINDS = ['forwarder', 'clearing_agent', 'depot', 'haulier'] as const;

/** Those words in one language, as they are written: their {places} are filled in by the server. */
export function askSay(raw: (key: string) => string, specialisms: readonly string[]): Record<string, string> {
  return {
    ...Object.fromEntries(ASK_SAY.map((k) => [k, raw(`help.ui.ask.data.${k}`)])),
    ...Object.fromEntries(KINDS.map((k) => [`kind.${k}`, raw(`directory.kind.${k}`)])),
    ...Object.fromEntries(specialisms.map((k) => [`does.${k}`, raw(`home.agents.spec.${k}`)])),
  };
}

/** A file as it is kept: a page a line, so a changed article is one changed line. */
export function askFile(pages: readonly AskPageOut[], say?: Record<string, string>): string {
  return `{${say ? `"say":${JSON.stringify(say)},\n` : ''}"pages":[\n${pages.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`;
}
