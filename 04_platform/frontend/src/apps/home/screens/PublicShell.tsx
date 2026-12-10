import type { ComponentChildren } from 'preact';
import { Icon, ReadAloud } from '../../../shared/ui';
import { setLocale, useLocale, useT } from '../../../shared/i18n';
import { currentPath } from '../prerendered';
import { ALL_PAGE_LOCALES, LANGUAGE_NAME, hasLanguages, isPageLocale, pathIn, withSlash } from '../sitePaths';
import { AppsOrSignIn, LanguageButton } from './BarButtons';
import '../public.css';

/**
 * THE PUBLIC SITE'S FRAME — the front page and the pages written to be quoted (the user, 2026-10-22: the public site
 * and the help in paper and orange, the working apps in blue). Its own top bar — the mark, Send · Track · Earn ·
 * Freight · Help, the language, Sign in (or Apps) — and its own foot, with the ways to every public page and to how
 * SeeBuyGet treats your data. On a phone the top bar keeps Help, the language and Sign in or Apps: what somebody stuck looks
 * for (2026-12-10 — Track left the phone's bar for the language; the tracking field is the front page's first thing).
 */
export function PublicShell({
  children,
  update,
  readAloud,
  help,
  theme,
  barAway,
  footEnd,
}: {
  children: ComponentChildren;
  update?: () => void;
  readAloud?: () => string;
  /** A help page: Help is where you are in the top bar, and the reader's light or dark reaches the frame too. */
  help?: boolean;
  theme?: 'light' | 'dark';
  /** 2026-12-10 — the top bar slid away while the page is read downwards (barAway.ts). */
  barAway?: boolean;
  /** 2026-12-10 — at the end of the foot: the way back to "Add to home screen", once the page is up (HomeInstall.tsx). */
  footEnd?: ComponentChildren;
}) {
  const t = useT();
  const locale = useLocale();
  const here = isPageLocale(locale) ? locale : 'en';
  const page = hasLanguages(currentPath()) ? withSlash(currentPath()) : '/';
  return (
    <div class={`pub${help ? ' pub--help' : ''}${barAway ? ' pub--baraway' : ''}`} data-theme={help ? theme ?? 'light' : undefined}>
      <header class="pub__top">
        <div class="pub__in pub__topin">
          {/* Named for a screen reader: on a phone the word beside the mark is hidden, and the mark alone says nothing. */}
          <a class="pub__logo" href="/" aria-label={t('common.frontDoor')}>
            <img src="/img/brand-tile.svg" width={34} height={34} alt="" />
            <span>SeeBuyGet</span>
          </a>
          <nav class="pub__nav" aria-label={t('front.nav.label')}>
            <a class="pub__wide" href="/send/">
              {t('front.nav.send')}
            </a>
            {/* 2026-12-10 — on a wide screen only: a phone's bar makes room for the language (the tracking field and its tile stay). */}
            <a class="pub__wide" href="/#track">
              {t('front.nav.track')}
            </a>
            <a class="pub__wide" href="/#earn">
              {t('front.nav.earn')}
            </a>
            <a class="pub__wide" href="/#freight">
              {t('front.nav.freight')}
            </a>
            <a href="/help/" aria-current={help ? 'page' : undefined}>
              {t('front.nav.help')}
            </a>
          </nav>
          {update ? (
            <button type="button" class="pub__update" onClick={update} aria-label={t('front.update')} title={t('front.update')}>
              <Icon name="refresh" size={20} />
            </button>
          ) : null}
          {/* 2026-12-10 — the language, by its short code; and "Apps ›" where this device has apps, else "Sign in →" (BarButtons.tsx). */}
          <LanguageButton way={{ page }} />
          <AppsOrSignIn />
        </div>
      </header>

      <main>{children}</main>

      {/* THE FOOT IS THE SITE'S MAP, in three columns with a heading each — every public page once, and the one way to
          write to us, which was in no menu at all. */}
      <footer class="pub__foot">
        <div class="pub__in pub__footin">
          <nav class="pub__footnav" aria-label={t('home.landing.footNav')}>
            <div class="pub__footcol">
              <h2 class="pub__footh">{t('front.foot.colUse')}</h2>
              <a href="/send/">{t('home.landing.footSend')}</a>
              <a href="/#earn">{t('home.landing.footEarn')}</a>
              <a href="/?go=market">{t('home.landing.footMarket')}</a>
              <a href="/?go=agents">{t('home.landing.footAgents')}</a>
              <a href="/directory/">{t('front.foot.directory')}</a>
              <a href="/?go=zones">{t('front.foot.zones')}</a>
              <a href="/?go=verify">{t('home.landing.footVerify')}</a>
              <a href="/?go=signin">{t('home.landing.footSignIn')}</a>
            </div>
            <div class="pub__footcol">
              <h2 class="pub__footh">{t('front.foot.colHelp')}</h2>
              <a href="/help/">{t('home.landing.footHelp')}</a>
              <a href="/help/contact/">{t('front.foot.write')}</a>
              <a href="/about/">{t('pages.about')}</a>
            </div>
            <div class="pub__footcol">
              <h2 class="pub__footh">{t('front.foot.colData')}</h2>
              <a href="/terms/">{t('front.foot.terms')}</a>
              <a href="/privacy/">{t('front.foot.data')}</a>
              <a href="/cookies/">{t('front.foot.cookies')}</a>
            </div>
          </nav>
          {/* 2026-11-18 — THE SAME PAGE IN EVERY LANGUAGE, each by its own name, at its own address: a reader finds theirs,
              and a search engine finds the pages (the owner: "Is SBG optimized for GEO?"). A page with no versions offers
              the front page in each. */}
          <nav class="pub__langs" aria-label={t('front.foot.language')}>
            <span class="pub__footh">{t('front.foot.language')}</span>
            {ALL_PAGE_LOCALES.map((l) => (
              // The choice is kept as it is clicked: English, chosen on a page in Kiswahili, opens in English.
              <a key={l} href={pathIn(l, page)} hreflang={l} lang={l} aria-current={l === here ? 'true' : undefined} onClick={() => setLocale(l)}>
                {LANGUAGE_NAME[l]}
              </a>
            ))}
          </nav>
          <div class="pub__footend">
            <span>{t('front.foot.line')}</span>
            <span>{t('front.foot.copyright', { year: new Date().getFullYear() })}</span>
            {readAloud ? <ReadAloud text={readAloud} label={t('home.readAloud')} /> : null}
            {footEnd}
          </div>
        </div>
      </footer>
    </div>
  );
}

/** A sentence with its one marked phrase drawn in orange: *like this*. The sentence stays whole for its translator. */
export function Marked({ text }: { text: string }) {
  const parts = text.split(/\*([^*]+)\*/);
  return <>{parts.map((p, i) => (i % 2 === 1 ? <em key={i}>{p}</em> : p))}</>;
}
