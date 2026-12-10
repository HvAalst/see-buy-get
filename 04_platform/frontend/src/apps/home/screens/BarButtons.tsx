import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { setLocale, useLocale, useT } from '../../../shared/i18n';
import { tapIsAway } from '../../../shared/account/menuAway';
import { appsOnThisDevice, type DeviceApp } from '../logic';
import { addressInLanguage } from '../homeNav';
import { ALL_PAGE_LOCALES, LANGUAGE_NAME, isPageLocale, pathIn, type PageLocale } from '../sitePaths';

/*
 * 2026-12-10 — THE PUBLIC TOP BAR'S TWO CHOICES (the owner: "The 'Welcome back' and the list with registered apps take a
 * pretty bit of space. Is it possible to merge them in a text btn 'apps >' and I would prefer a language selector").
 *
 * "Apps ›" stands where "Sign in →" stands, on a device that has signed in to an app before: one tap opens a sheet of them,
 * one more opens one. The language's short code (EN, SW…) opens a sheet of the languages, each in its own name. Both are
 * small buttons in the first download; the sheets they open, and the sheet itself, are never in the finished page nor in
 * the first download (BarSheets.tsx).
 *
 * Round 13 (the coordinator, from the round-12 weaknesses):
 *  - THE SHEETS ARE FETCHED WHILE THE BROWSER IS IDLE after the first paint, so a first tap on a phone that has lost its
 *    signal since still opens them. Where they never came, the tap still works: the language button shows the plain
 *    links of the languages, each opening the right address; "Apps ›" goes to the sign-in address.
 *  - "Sign in →" and "Apps ›" are ONE BOX, as wide as the wider of the two in the language read: the bar does not move
 *    when one turns into the other after the first paint.
 *  - The code's name starts with what it shows (WCAG 2.5.3, label in name): "EN, Language: English".
 */
type Sheets = typeof import('./BarSheets');
const fetchSheets = (): Promise<Sheets> => import('./BarSheets');

let sheets: Sheets | null = null;
let pending: Promise<Sheets> | null = null;
let loader: () => Promise<Sheets> = fetchSheets;
let asked = false;

/** The bar's sheets: fetched once and kept. A fetch that failed (no signal) is tried again at the next ask. */
export function loadBarSheets(): Promise<Sheets> {
  if (sheets) return Promise.resolve(sheets);
  pending ??= loader().then(
    (m) => (sheets = m),
    (e: unknown) => {
      pending = null;
      throw e;
    },
  );
  return pending;
}

/** Fetched while the browser has nothing else to do, once per page: never before the first paint, never in its way. */
export function fetchBarSheetsWhenIdle(): void {
  if (asked || typeof window === 'undefined') return;
  asked = true;
  const go = () => void loadBarSheets().catch(() => undefined);
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 });
  else setTimeout(go, 2000);
}

/** For the tests: start again with nothing fetched, and a fetch of their own (one that fails, as with no signal). */
export function resetBarSheets(load: () => Promise<Sheets> = fetchSheets): void {
  sheets = null;
  pending = null;
  loader = load;
  asked = false;
}

/** Where "Apps ›" goes when its sheet never came. Kept apart so a test can follow it without leaving the page. */
export const leave = { to: (href: string) => globalThis.location.assign(href) };

/** Two words in one box: the one shown, and the other one unseen beside it, so the box is as wide as the wider. */
function OneBox({ shown, other }: { shown: string; other: string }) {
  return (
    <span class="pub__twin">
      <span>{shown}</span>
      <span class="pub__ghost" aria-hidden="true">
        {other}
      </span>
    </span>
  );
}

/**
 * "Apps ›" on a device with apps, "Sign in →" on one without. The apps are read after the first paint, never during it: the
 * build draws the bar with no device, and the browser's first drawing must match it before it adds what only it knows.
 */
export function AppsOrSignIn() {
  const t = useT();
  const [mine, setMine] = useState<DeviceApp[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setMine(appsOnThisDevice());
    fetchBarSheetsWhenIdle();
  }, []);
  const signIn = `${t('front.nav.signIn')} →`;
  const apps = `${t('front.nav.apps')} ›`;
  if (!mine.length) {
    return (
      <a class="pub__signin" href="/?go=signin">
        <OneBox shown={signIn} other={apps} />
      </a>
    );
  }
  const tapped = () => {
    if (sheets) return setOpen(true);
    // Not here yet: fetched now; where it cannot be (no signal), the sign-in page is the way to every app.
    loadBarSheets().then(
      () => setOpen(true),
      () => leave.to('/?go=signin'),
    );
  };
  const Sheet = open ? sheets?.AppsSheet : undefined;
  return (
    <>
      <button type="button" class="pub__apps" aria-haspopup="dialog" aria-expanded={Boolean(Sheet)} onClick={tapped}>
        <OneBox shown={apps} other={signIn} />
      </button>
      {Sheet ? <Sheet apps={mine} onClose={() => setOpen(false)} /> : null}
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

type Choose = (l: PageLocale, e: JSX.TargetedMouseEvent<HTMLAnchorElement>) => void;

/**
 * The languages as plain links, under the button: what a tap opens where the sheet could not be fetched. Nothing fetched,
 * nothing drawn over the page; a tap beside it, or Escape, puts it away.
 */
function PlainLanguages({ here, hrefOf, onChoose, onClose, top }: { here: PageLocale; hrefOf: (l: PageLocale) => string; onChoose: Choose; onClose: () => void; top: number }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(onClose);
  closing.current = onClose;
  useEffect(() => {
    const away = (e: Event) => {
      if (tapIsAway(box.current, e.target)) closing.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closing.current();
    };
    // After the tap that opened it, so that tap is not read as a tap away.
    const later = setTimeout(() => document.addEventListener('pointerdown', away), 0);
    document.addEventListener('keydown', key);
    box.current?.querySelector<HTMLAnchorElement>('a')?.focus();
    return () => {
      clearTimeout(later);
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, []);
  return (
    <div class="barplain" ref={box} role="group" aria-label={t('front.foot.language')} style={{ top: `${top}px` }}>
      {ALL_PAGE_LOCALES.map((l) => (
        <a key={l} href={hrefOf(l)} hreflang={l} lang={l} aria-current={l === here ? 'true' : undefined} onClick={(e) => onChoose(l, e)}>
          {LANGUAGE_NAME[l]}
        </a>
      ))}
    </div>
  );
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
  const code = here.toUpperCase();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<false | 'sheet' | 'plain'>(false);
  const [top, setTop] = useState(0);
  useEffect(() => fetchBarSheetsWhenIdle(), []);
  const close = () => setOpen(false);
  const tapped = () => {
    if (sheets) return setOpen('sheet');
    loadBarSheets().then(
      () => setOpen('sheet'),
      () => {
        // No signal and no sheet: the plain links, just under the button.
        setTop(Math.round(button.current?.getBoundingClientRect().bottom ?? 0) + 6);
        setOpen('plain');
      },
    );
  };
  const hrefOf = (l: PageLocale) => languageHref(l, way);
  const onChoose: Choose = (l, e) => {
    setLocale(l);
    if (way !== 'inPlace' || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    // The screen stays: its words change, and its address follows (app.tsx).
    e.preventDefault();
    setOpen(false);
  };
  const Sheet = open === 'sheet' ? sheets?.LanguageSheet : undefined;
  return (
    <>
      <button
        type="button"
        ref={button}
        class={cls}
        aria-haspopup="dialog"
        aria-expanded={open !== false}
        aria-label={t('front.nav.language', { code, name: LANGUAGE_NAME[here] })}
        onClick={tapped}
      >
        {code}
      </button>
      {Sheet ? <Sheet here={here} hrefOf={hrefOf} onChoose={onChoose} onClose={close} /> : null}
      {open === 'plain' ? <PlainLanguages here={here} hrefOf={hrefOf} onChoose={onChoose} onClose={close} top={top} /> : null}
    </>
  );
}
