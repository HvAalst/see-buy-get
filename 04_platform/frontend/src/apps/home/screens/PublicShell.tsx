import type { ComponentChildren } from 'preact';
import { Icon, ReadAloud } from '../../../shared/ui';
import type { IconName } from '../../../shared/ui/Icon';
import { useLocale, useT, type MessageKey } from '../../../shared/i18n';
import { currentPath } from '../prerendered';
import { hasLanguages, isPageLocale, pathIn, withSlash } from '../sitePaths';
import { AppsOrSignIn, LanguageButton, LanguageLinks } from './BarButtons';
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
            <a class="pub__wide" href="/send/" data-tap="send">
              {t('front.nav.send')}
            </a>
            {/* 2026-12-10 — on a wide screen only: a phone's bar makes room for the language (the tracking field and its tile stay). */}
            <a class="pub__wide" href="/#track" data-tap="track">
              {t('front.nav.track')}
            </a>
            <a class="pub__wide" href="/#earn" data-tap="earn">
              {t('front.nav.earn')}
            </a>
            {/* 2026-12-10 — freight is on the electronic note's help page now (HelpExtra.tsx). */}
            <a class="pub__wide" href="/help/electronic-note/#freight" data-tap="freight">
              {t('front.nav.freight')}
            </a>
            <a href="/help/" data-tap="help" aria-current={help ? 'page' : undefined}>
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
          write to us, which was in no menu at all. 2026-12-10 — on a phone, one row of four instead (FootRow, below). */}
      <footer class="pub__foot" data-tap="foot">
        <div class="pub__in pub__footin">
          <nav class="pub__footnav" aria-label={t('home.landing.footNav')}>
            {FOOT.map((g) => (
              <div key={g.key} class="pub__footcol">
                <h2 class="pub__footh">{t(g.title)}</h2>
                {g.links.map(([href, word]) => (
                  <a key={href} href={href}>
                    {t(word)}
                  </a>
                ))}
              </div>
            ))}
          </nav>
          <FootRow languages={<LanguageLinks here={here} hrefOf={(l) => pathIn(l, page)} />} />
          {/* 2026-11-18 — THE SAME PAGE IN EVERY LANGUAGE, each by its own name, at its own address: a reader finds theirs,
              and a search engine finds the pages (the owner: "Is SBG optimized for GEO?"). A page with no versions offers
              the front page in each. The same row is the top bar's plain languages where its sheet could not be fetched
              (BarButtons.tsx). */}
          <LanguageLinks here={here} hrefOf={(l) => pathIn(l, page)} />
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

/** The foot's groups: the columns on a wide screen, the row's first three on a phone. Every public page once. */
const FOOT: ReadonlyArray<{ key: string; icon: IconName; title: MessageKey; links: ReadonlyArray<readonly [string, MessageKey]> }> = [
  {
    key: 'use',
    icon: 'grid',
    title: 'front.foot.colUse',
    links: [
      ['/send/', 'home.landing.footSend'],
      ['/#earn', 'home.landing.footEarn'],
      ['/?go=market', 'home.landing.footMarket'],
      ['/?go=agents', 'home.landing.footAgents'],
      ['/directory/', 'front.foot.directory'],
      ['/?go=zones', 'front.foot.zones'],
      ['/?go=verify', 'home.landing.footVerify'],
      // 2026-12-10 (round 17) — freight left the front page for the electronic note's help page (HelpExtra.tsx).
      ['/help/electronic-note/#freight', 'front.foot.freight'],
      ['/?go=signin', 'home.landing.footSignIn'],
    ],
  },
  {
    key: 'help',
    icon: 'help',
    title: 'front.foot.colHelp',
    links: [
      ['/help/', 'home.landing.footHelp'],
      ['/help/contact/', 'front.foot.write'],
      ['/about/', 'pages.about'],
    ],
  },
  {
    key: 'data',
    icon: 'lock',
    title: 'front.foot.colData',
    links: [
      ['/terms/', 'front.foot.terms'],
      ['/privacy/', 'front.foot.data'],
      ['/cookies/', 'front.foot.cookies'],
    ],
  },
];

/**
 * 2026-12-10 — THE FOOT ON A PHONE: ONE ROW OF FOUR (the owner: "can't we rather group them in footer icons? it's a bit of
 * much scrolling now"). Use SeeBuyGet, Help, Terms and your data, Language: each an icon with its word under it, never
 * the icon alone. A tap opens that group's links under the row and another closes it; Enter or Space by keyboard. Each a
 * <details>, so it works as built, before any script and with none; the links are real addresses in the page, read by
 * a search engine whether open or not. Opening one closes the one open (name="pub-foot"; a browser that does not know
 * it keeps both open). The open one is marked by a thick rule under it and its chevron turned over (public.css). Only on
 * a phone: wider, the columns above, and this row is not drawn.
 *
 * Round 17 — where a browser keeps two open, the links of each carry their group's name as a small heading, so the two
 * lists are told apart (public.css shows it only then; a current browser never has two open, and looks unchanged). The
 * heading repeats the word a screen reader already hears from the group itself, so it is hidden from it.
 */
function FootRow({ languages }: { languages: ComponentChildren }) {
  const t = useT();
  const tab = (icon: IconName, word: string) => (
    <summary>
      <span class="pub__footicon">
        <Icon name={icon} size={24} />
        <Icon name="chevronDown" size={14} class="pub__footchev" />
      </span>
      <span>{word}</span>
    </summary>
  );
  return (
    <nav class="pub__footrow" aria-label={t('home.landing.footNav')}>
      {FOOT.map((g) => (
        <details key={g.key} class="pub__footgrp" name="pub-foot">
          {tab(g.icon, t(g.title))}
          <div class="pub__footlinks">
            <span class="pub__footgh" aria-hidden="true">
              {t(g.title)}
            </span>
            {g.links.map(([href, word]) => (
              <a key={href} href={href}>
                {t(word)}
              </a>
            ))}
          </div>
        </details>
      ))}
      <details class="pub__footgrp" name="pub-foot">
        {tab('globe', t('front.foot.language'))}
        {languages}
      </details>
    </nav>
  );
}
