/**
 * 2026-11-18 — THE PUBLIC PAGES IN EACH LANGUAGE, AT THEIR OWN ADDRESS (the owner, asked about AI search: "Is SBG optimized
 * for GEO?"). The Kiswahili, Dutch and Amharic words were there, but drawn only in a browser that had chosen them, so search
 * engines and AI assistants read English alone. Now each page that has its words in every language is also built at
 * /sw/…, /nl/… and /am/… — English stays at the root — and says which addresses are the same page in another language.
 *
 * Not the terms of use, the data notice or the cookie statement: their text is written by staff in English, and a page in
 * another language around an English text would not be a translation.
 */
export const PAGE_LOCALES = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const;
export type PageLocale = 'en' | (typeof PAGE_LOCALES)[number];
export const ALL_PAGE_LOCALES: readonly PageLocale[] = ['en', ...PAGE_LOCALES];

/** Each language by its own name, so a reader finds theirs without reading another. */
export const LANGUAGE_NAME: Record<PageLocale, string> = { en: 'English', sw: 'Kiswahili', nl: 'Nederlands', am: 'አማርኛ', bg: 'Български', fr: 'Français', ar: 'العربية' };

/** Open Graph names a language with a country: where each is mostly read here. */
export const OG_LOCALE: Record<PageLocale, string> = { en: 'en_GB', sw: 'sw_KE', nl: 'nl_NL', am: 'am_ET', bg: 'bg_BG', fr: 'fr_FR', ar: 'ar_AR' };

export const isPageLocale = (l: string): l is PageLocale => (ALL_PAGE_LOCALES as readonly string[]).includes(l);

/**
 * 2026-12-10 — THE ONE LIST (the coordinator's round 10). Every list of the site's language paths is made from PAGE_LOCALES
 * above, never typed again: Bulgarian was in it and missing from the service worker's and the sitemap's own typed lists.
 * scripts/site-languages.mjs reads it for the build's scripts; site-languages.test.ts fails a language missing from any of them.
 */
const LANGUAGE_PATH = new RegExp(`^/(${PAGE_LOCALES.join('|')})(/.*)?$`);

/** `/sw/about/` → Kiswahili and `/about/`; `/about/` → English and itself. */
export function splitLocale(path: string): { locale: PageLocale; rest: string } {
  const m = LANGUAGE_PATH.exec(path || '/');
  return m ? { locale: m[1] as PageLocale, rest: m[2] || '/' } : { locale: 'en', rest: path || '/' };
}

/**
 * The paths whose pages the build makes as finished HTML of their own: each language's, and the pages kept in every one.
 * The front page's service worker leaves a visit to them to the network (vite.config.ts) — the front page's shell is not them.
 * 2026-12-30 — nor is it somebody's own page (/@name), or a link of theirs under it: their first moment is the frame alone (WAIT_PAGE).
 */
export const OWN_PAGE_DIRS: readonly string[] = [...PAGE_LOCALES, 'help', 'towns', 'directory', 'for', 'about', 'invitation', 'legal-advice', 'order', 'store', 'page', 'terms', 'privacy', 'cookies', 'conduct'];
export const OWN_PAGE = new RegExp(`^/(?:(?:${OWN_PAGE_DIRS.join('|')})(?:/|$)|@)`);

/**
 * For the BUILD only (vite.config.ts): the front page's service worker's test for a visit to one of those pages. The worker is
 * written from a function's text, so a function that referred to OWN_PAGE would find nothing there: this one carries the
 * pattern written into its own text. Never called in the app.
 */
export function ownPageVisit(): (at: { request: Request; url: URL }) => boolean {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function('{ request, url }', `return request.mode === 'navigate' && ${OWN_PAGE.toString()}.test(url.pathname);`) as (at: { request: Request; url: URL }) => boolean;
}

/** 2026-12-28 — the page a link asking for a contract opens on (InvitationScreen.tsx). Not in the sitemap: it is for whoever was sent it. */
export const INVITATION_PAGE = /^\/invitation\/?$/;
/** 2026-12-30 — the page a legal adviser opens our questions on (AdviceScreen.tsx). Not in the sitemap either. */
export const ADVICE_PAGE = /^\/legal-advice\/?$/;
/**
 * 2026-12-30 — the page a link from a seller in a chat opens on (OrderScreen.tsx). Not in the sitemap either. The link's code stands in the
 * address, under the seller's own page where they have one: /@hana-fashion/ABCDE-FGHJK, or /order/ABCDE-FGHJK (order.ts reads it).
 */
export const ORDER_PAGE = /^\/(?:order(?:\/[^/]*)?|@[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})\/?$/;
/** 2026-12-31 — our page about selling (SellingScreen.tsx): in the sitemap, as it is for everybody. */
export const SELLING_PAGE = /^\/store\/?$/;
/**
 * 2026-12-30 — THE FRAME OF THE SITE WITH NOTHING IN IT YET: built once per language, and what the web server answers at somebody's page (/@name)
 * until their page is read. Before it, whoever opened a seller's page met our front page first, for as long as a thin connection took.
 */
export const WAIT_PATH = '/page/';
export const WAIT_PAGE = /^\/page\/?$/;

const IN_EVERY_LANGUAGE = [/^\/$/, /^\/about\/?$/, INVITATION_PAGE, ADVICE_PAGE, ORDER_PAGE, SELLING_PAGE, /^\/for\/[a-z]+\/?$/, /^\/help\/?$/, /^\/help\/[a-z0-9-]+\/?$/, /^\/towns\/[^/]+\/?$/, /^\/directory\/?$/, /^\/directory\/[a-z]{2}\/?$/i];

/** Whether a page (its path without a language) is built in every language. */
export function hasLanguages(rest: string): boolean {
  return IN_EVERY_LANGUAGE.some((r) => r.test(rest));
}

/** A page's own address ends in a slash (`/about/`), however it was reached (`/about`): the one its canonical names. */
export const withSlash = (rest: string): string => (rest.endsWith('/') ? rest : `${rest}/`);

/** The page's address in a language: English at the root, the others under their code. */
export function pathIn(locale: PageLocale, rest: string): string {
  return locale === 'en' ? rest : `/${locale}${rest.startsWith('/') ? rest : `/${rest}`}`;
}

/**
 * A page built in a language links to the same language: every link to a page built in every language is given the
 * language's address. A link that names its own language (`hreflang`, the language row) is left as it is.
 */
export function localizeHrefs(html: string, locale: PageLocale): string {
  if (locale === 'en') return html;
  return html.replace(/<a\b[^>]*>/g, (tag) => {
    if (/\shreflang="/.test(tag)) return tag;
    return tag.replace(/\shref="(\/[^"#?]*)([?#][^"]*)?"/, (whole, path: string, tail = '') => (splitLocale(path).locale !== 'en' || !hasLanguages(path) ? whole : ` href="${pathIn(locale, path)}${tail}"`));
  });
}

/** An address the app writes into the bar (a search, a filter), kept in the language the bar is in. */
export function keepLanguage(url: string, here: string = globalThis.location?.pathname ?? '/'): string {
  const { locale } = splitLocale(here);
  const path = /^[^?#]*/.exec(url)?.[0] ?? url;
  return locale === 'en' || !hasLanguages(path) || splitLocale(path).locale !== 'en' ? url : `${pathIn(locale, path)}${url.slice(path.length)}`;
}
