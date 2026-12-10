import { useEffect, useState } from 'preact/hooks';
import { Suspense, lazy } from 'preact/compat';
import { setLocale, useLocale, useT } from '../../../shared/i18n';
import { appsOnThisDevice, type DeviceApp } from '../logic';
import { addressInLanguage } from '../homeNav';
import { LANGUAGE_NAME, isPageLocale, pathIn, type PageLocale } from '../sitePaths';

/*
 * 2026-12-10 — THE PUBLIC TOP BAR'S TWO CHOICES (the owner: "The 'Welcome back' and the list with registered apps take a
 * pretty bit of space. Is it possible to merge them in a text btn 'apps >' and I would prefer a language selector").
 *
 * "Apps ›" stands where "Sign in →" stands, on a device that has signed in to an app before: one tap opens a sheet of them,
 * one more opens one. The language's short code (EN, SW…) opens a sheet of the languages, each in its own name. Both are
 * small buttons in the first download; the sheets they open, and the sheet itself, are fetched on the first tap
 * (BarSheets.tsx) — never in the finished page, nor in the first download.
 */
const AppsSheet = lazy(() => import('./BarSheets').then((m) => ({ default: m.AppsSheet })));
const LanguageSheet = lazy(() => import('./BarSheets').then((m) => ({ default: m.LanguageSheet })));

/**
 * "Apps ›" on a device with apps, "Sign in →" on one without. The apps are read after the first paint, never during it: the
 * build draws the bar with no device, and the browser's first drawing must match it before it adds what only it knows.
 */
export function AppsOrSignIn() {
  const t = useT();
  const [mine, setMine] = useState<DeviceApp[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => setMine(appsOnThisDevice()), []);
  if (!mine.length) {
    return (
      <a class="pub__signin" href="/?go=signin">
        {t('front.nav.signIn')} →
      </a>
    );
  }
  return (
    <>
      <button type="button" class="pub__apps" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        {t('front.nav.apps')} ›
      </button>
      {open ? (
        <Suspense fallback={null}>
          <AppsSheet apps={mine} onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
}

/** Where a language's version of this page is: the address the foot's language row links to, or the screen kept in place. */
export type LanguageWay = { page: string } | 'inPlace';

/** The address a language opens: a page of the public site in that language, or the screen on show with its choices. */
export function languageHref(l: PageLocale, way: LanguageWay, at: Pick<Location, 'pathname' | 'search' | 'hash'> | undefined = globalThis.location): string {
  if (way !== 'inPlace') return pathIn(l, way.page);
  if (!at) return pathIn(l, '/');
  return `${addressInLanguage(at.pathname, l) ?? at.pathname}${at.search}${at.hash}`;
}

/**
 * The language's short code, which opens the languages. On the public site's pages a language is a page of its own, so the
 * choice opens it (as the foot's row does); on a screen of the front door's app (the finder, the market, a participant's
 * page) the screen stays where it is, with what it was asked, and its address follows the language (app.tsx).
 */
export function LanguageButton({ way, class: cls = 'pub__lang' }: { way: LanguageWay; class?: string }) {
  const t = useT();
  const locale = useLocale();
  const here: PageLocale = isPageLocale(locale) ? locale : 'en';
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" class={cls} aria-haspopup="dialog" aria-expanded={open} aria-label={t('front.nav.language', { name: LANGUAGE_NAME[here] })} onClick={() => setOpen(true)}>
        {here.toUpperCase()}
      </button>
      {open ? (
        <Suspense fallback={null}>
          <LanguageSheet
            here={here}
            hrefOf={(l) => languageHref(l, way)}
            onChoose={(l, e) => {
              setLocale(l);
              if (way !== 'inPlace' || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
              // The screen stays: its words change, and its address follows (app.tsx).
              e.preventDefault();
              setOpen(false);
            }}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
