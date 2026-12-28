// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLocale, setLocale, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { JOURNEY_STOPS, STOP_ICON, STOP_MS, stopByKey, stopNearest } from './journeySteps';
import { AppsOrSignIn, LanguageButton, fetchBarSheetsWhenIdle, languageHref, leave, loadBarSheets, resetBarSheets } from './screens/BarButtons';
import { ParcelJourney } from './screens/ParcelJourney';
import { ALL_PAGE_LOCALES, PAGE_LOCALES } from './sitePaths';
import { keptOffer, mayOfferInstall, spendOffer } from '../../shared/installOffer';

/*
 * 2026-12-10 — THE OWNER'S TOP BAR AND MIDDLE, TAPPED THROUGH (the coordinator's round 12; the owner: "The 'Welcome back' and
 * the list with registered apps take a pretty bit of space. Is it possible to merge them in a text btn 'apps >' and I would
 * prefer a language selector … Instead of it I would have an interactive animation").
 *
 *  - "Apps ›" where this device has apps, "Sign in →" where it has none; one tap opens the app's own sheet of them, each a
 *    real address; a tap inside the sheet keeps it, a tap beside it closes it with nothing opened.
 *  - The language's short code opens the five languages, each in its own name, each the address of this page in it; on a
 *    screen of the front door's app, the screen stays and its words change.
 *  - One parcel's journey: seven stops, played once, then the visitor's to tap, drag or step with the keys — and still where
 *    the phone asks for less motion.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  localStorage.clear();
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setLocale('en');
  resetBarSheets();
});

const body = () => document.body;
const sheet = () => body().querySelector('[role="dialog"]');
/** A sheet fetched on the first tap: wait for it to arrive, as the page does. */
async function arrived(find: () => Element | null): Promise<Element> {
  for (let i = 0; i < 50; i++) {
    const el = find();
    if (el) return el;
    await act(async () => void (await new Promise((done) => setTimeout(done, 10))));
  }
  throw new Error('the sheet never came');
}
const draw = async (el: preact.JSX.Element) => {
  await act(async () => render(el, host));
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};

describe('"Apps ›" in the public top bar', () => {
  it('a device with no apps keeps "Sign in →"', async () => {
    await draw(<AppsOrSignIn />);
    expect(host.querySelector('a.pub__signin')?.getAttribute('href')).toBe('/?go=signin');
    expect(host.querySelector('.pub__apps')).toBeNull();
  });

  it('a device with apps: one tap opens them, each a real address; a tap inside keeps the sheet, a tap beside closes it', async () => {
    localStorage.setItem('glos-driver-did', 'd1');
    localStorage.setItem('glos-send-did', 's1');
    await draw(<AppsOrSignIn />);
    const button = host.querySelector('button.pub__apps');
    expect(button?.textContent).toBe(`${t('front.nav.apps')} ›`);
    expect(host.querySelector('a.pub__signin')).toBeNull();
    expect(button!.getAttribute('aria-expanded')).toBe('false');
    await tap(button);
    const open = await arrived(sheet);
    expect(open.getAttribute('aria-label')).toBe(t('front.apps.title'));
    // In the public pages' type (round 13): drawn into the body, outside the frame, inside its own dress.
    expect(open.closest('.pubsheet')?.parentElement).toBe(document.body);
    const rows = [...open.querySelectorAll('a.barsheet__row')].map((a) => [a.getAttribute('href'), a.querySelector('.opthelp__label')?.textContent]);
    expect(rows).toEqual([
      ['/driver/', t('home.landing.back.driver')],
      ['/send/', t('home.landing.back.send')],
      ['/?go=signin', `${t('front.nav.signIn')} →`],
    ]);
    // Each with its picture: an icon on every app's row.
    expect(open.querySelectorAll('a.barsheet__row svg').length).toBeGreaterThanOrEqual(4);
    expect(host.querySelector('.pub__apps')!.getAttribute('aria-expanded')).toBe('true');
    // A tap on the sheet's own heading is not a tap away.
    await tap(open.querySelector('.sheet__title'));
    expect(sheet()).not.toBeNull();
    // A tap beside it closes it, and nothing under it is opened.
    const opened = vi.fn();
    host.addEventListener('click', opened);
    await tap(body().querySelector('.sheet__backdrop'));
    expect(sheet()).toBeNull();
    expect(opened).not.toHaveBeenCalled();
    expect(host.querySelector('.pub__apps')!.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('the language button', () => {
  it('names itself to a screen reader, and opens the site’s languages, each in its own name, at this page’s address in it', async () => {
    await draw(<LanguageButton way={{ page: '/about/' }} />);
    const button = host.querySelector('button.pub__lang')!;
    expect([button.textContent, button.getAttribute('aria-label')]).toEqual(['EN', 'EN, Language: English']);
    await tap(button);
    const open = await arrived(sheet);
    expect(open.getAttribute('aria-label')).toBe(t('front.foot.language'));
    expect(open.closest('.pubsheet')?.parentElement).toBe(document.body);
    // The rows in the site's ink, the public pages' own token, not the app's text colour (round 14).
    const css = readFileSync('src/apps/home/public.css', 'utf8');
    expect(css).toMatch(/\.pubsheet \.sheet \{\s*--p-ink: var\(--navy\);/);
    expect(css).toMatch(/\.pubsheet \.optpick__row,\s*\.pubsheet \.opthelp__label \{\s*color: var\(--p-ink\);\s*\}/);
    const rows = [...open.querySelectorAll('a.barsheet__row')].map((a) => [a.querySelector('.opthelp__label')?.textContent, a.getAttribute('href'), a.getAttribute('hreflang'), a.getAttribute('lang'), a.getAttribute('aria-current')]);
    expect(rows).toEqual([
      ['English', '/about/', 'en', 'en', 'true'],
      ['Kiswahili', '/sw/about/', 'sw', 'sw', null],
      ['Nederlands', '/nl/about/', 'nl', 'nl', null],
      ['አማርኛ', '/am/about/', 'am', 'am', null],
      ['Български', '/bg/about/', 'bg', 'bg', null],
      ['Français', '/fr/about/', 'fr', 'fr', null],
      ['العربية', '/ar/about/', 'ar', 'ar', null],
    ]);
    // The one read now is marked by more than colour: a tick.
    expect(open.querySelector('a[aria-current="true"] .optpick__tick')).not.toBeNull();
    await tap(body().querySelector('.sheet__backdrop'));
    expect(sheet()).toBeNull();
  });

  it('on a screen of the app, the screen stays: the language changes in place and the sheet closes', async () => {
    history.replaceState(null, '', '/?go=agents&country=KE');
    await draw(<LanguageButton way="inPlace" class="topbar__lang" />);
    await tap(host.querySelector('button.topbar__lang'));
    const open = await arrived(sheet);
    const sw = [...open.querySelectorAll('a.barsheet__row')].find((a) => a.getAttribute('hreflang') === 'sw')!;
    expect(sw.getAttribute('href')).toBe('/sw/?go=agents&country=KE');
    const clicked = new MouseEvent('click', { bubbles: true, cancelable: true });
    await act(async () => void sw.dispatchEvent(clicked));
    expect([clicked.defaultPrevented, getLocale(), sheet()]).toEqual([true, 'sw', null]);
    expect(host.querySelector('button.topbar__lang')!.textContent).toBe('SW');
    history.replaceState(null, '', '/');
  });

  it('where each language leads: a page to its own address in it; a screen, a participant’s page and their choices kept', () => {
    // Every language of the site's pages (never a typed sample: site-languages.test refuses one that leaves a language out).
    expect(languageHref('en', { page: '/help/sign-up/' })).toBe('/help/sign-up/');
    expect(PAGE_LOCALES.length).toBeGreaterThan(0);
    expect(PAGE_LOCALES.map((l) => languageHref(l, { page: '/help/sign-up/' }))).toEqual(PAGE_LOCALES.map((l) => `/${l}/help/sign-up/`));
    expect(languageHref('am', 'inPlace', { pathname: '/', search: '?go=market&where=Nakuru', hash: '' })).toBe('/am/?go=market&where=Nakuru');
    expect(languageHref('nl', 'inPlace', { pathname: '/sw/@amani-clearing', search: '', hash: '' })).toBe('/nl/@amani-clearing');
    expect(languageHref('en', 'inPlace', { pathname: '/sw/', search: '?go=agents', hash: '#x' })).toBe('/?go=agents#x');
  });

  it('stands in the public bar and in the app’s top bar, where "Track" left the phone’s bar', () => {
    const shell = readFileSync('src/apps/home/screens/PublicShell.tsx', 'utf8');
    expect(shell).toContain('<LanguageButton way={{ page }} />');
    expect(shell).toContain('<AppsOrSignIn />');
    expect(shell).toMatch(/<a class="pub__wide" href="\/#track" data-tap="track">/);
    expect(readFileSync('src/apps/home/app.tsx', 'utf8')).toContain('<LanguageButton way="inPlace" class="topbar__lang" />');
    // The sheets are fetched after the first paint, never in the first download (check-start, the plant A3).
    const buttons = readFileSync('src/apps/home/screens/BarButtons.tsx', 'utf8');
    expect(buttons).toMatch(/=> import\('\.\/BarSheets'\)/);
    expect(buttons).not.toMatch(/^import [^;]*'\.\/BarSheets'/m);
  });

  // Round 13 — WCAG 2.5.3, label in name: a voice saying "tap EN" finds it.
  it('its name starts with the code it shows, in every language', async () => {
    for (const l of ALL_PAGE_LOCALES) {
      setLocale(l);
      await draw(<LanguageButton way={{ page: '/' }} />);
      const button = host.querySelector('button.pub__lang')!;
      expect(button.textContent, l).toBe(l.toUpperCase());
      expect(button.getAttribute('aria-label')!.startsWith(`${button.textContent}`), l).toBe(true);
      expect(button.getAttribute('aria-label')!.length, l).toBeGreaterThan(4);
    }
  });
});

describe('the bar’s sheets on a phone that has lost its signal (round 13)', () => {
  const offline = () => resetBarSheets(() => Promise.reject(new Error('no signal')));

  it('are fetched while the browser is idle after the first paint, once', async () => {
    const idle = vi.fn();
    vi.stubGlobal('requestIdleCallback', idle);
    const load = vi.fn(() => import('./screens/BarSheets'));
    resetBarSheets(load);
    await draw(<LanguageButton way={{ page: '/' }} />);
    expect(idle).toHaveBeenCalledTimes(1);
    expect(idle.mock.calls[0][1]).toEqual({ timeout: 4000 });
    expect(load).not.toHaveBeenCalled();
    idle.mock.calls[0][0]();
    expect(load).toHaveBeenCalledTimes(1);
    // Asked again (the other button, a second page drawn): nothing more is fetched.
    fetchBarSheetsWhenIdle();
    await loadBarSheets();
    expect([idle.mock.calls.length, load.mock.calls.length]).toEqual([1, 1]);
  });

  it('where the browser has no idle time to give, a little later all the same', async () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.useFakeTimers();
    const load = vi.fn(() => import('./screens/BarSheets'));
    resetBarSheets(load);
    fetchBarSheetsWhenIdle();
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('the language button shows the plain links instead, each opening this page in its language; a tap beside puts them away', async () => {
    offline();
    await draw(<LanguageButton way={{ page: '/about/' }} />);
    await tap(host.querySelector('button.pub__lang'));
    const plain = await arrived(() => host.querySelector('.barplain'));
    expect(sheet()).toBeNull();
    // In the public pages' reading face and ink even on the app's screens, set as its ink is (round 15).
    const css = readFileSync('src/apps/home/public.css', 'utf8');
    const own = css.slice(css.indexOf('.barplain {'), css.indexOf('}', css.indexOf('.barplain {')));
    for (const part of ['--p-ink: var(--navy);', "--p-body: 'Source Sans 3',", 'font-family: var(--p-body);']) expect(own, part).toContain(part);
    // The foot's own row, with its heading "Language", as the sheet has its title (round 14).
    const row = plain.querySelector('nav.pub__langs')!;
    expect([row.getAttribute('aria-label'), row.querySelector('.pub__footh')?.textContent]).toEqual([t('front.foot.language'), t('front.foot.language')]);
    expect([...plain.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')])).toEqual([
      ['English', '/about/', 'true'],
      ['Kiswahili', '/sw/about/', null],
      ['Nederlands', '/nl/about/', null],
      ['አማርኛ', '/am/about/', null],
      ['Български', '/bg/about/', null],
      ['Français', '/fr/about/', null],
      ['العربية', '/ar/about/', null],
    ]);
    expect(host.querySelector('button.pub__lang')!.getAttribute('aria-expanded')).toBe('true');
    await act(async () => void (await new Promise((done) => setTimeout(done, 5))));
    await act(async () => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
    expect(host.querySelector('.barplain')).toBeNull();
  });

  // Round 15 — by keyboard alone.
  it('by keyboard: opens on its first language; Tab goes through them and on out, putting it away; Escape and a tap beside put it away and give the focus back to the code', async () => {
    offline();
    const after = document.createElement('a');
    after.href = '/after/';
    after.textContent = 'after';
    document.body.appendChild(after);
    await draw(<LanguageButton way={{ page: '/' }} />);
    const code = host.querySelector<HTMLButtonElement>('button.pub__lang')!;
    const focused = () => document.activeElement;
    /** Tab, as a browser does it: the key first (and nothing holds it), then the next place in the page's order. */
    const tabKey = async () => {
      const key = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      await act(async () => void (focused() ?? document.body).dispatchEvent(key));
      expect(key.defaultPrevented, 'nothing holds the Tab key').toBe(false);
      const order = [...document.querySelectorAll<HTMLElement>('a[href], button')];
      const next = order[order.indexOf(focused() as HTMLElement) + 1];
      await act(async () => {
        next.focus();
        next.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      });
      return next;
    };
    const open = async () => {
      code.focus();
      await tap(code);
      return arrived(() => host.querySelector('.barplain'));
    };

    let card = await open();
    const links = [...card.querySelectorAll('a')];
    expect(links.map((a) => a.textContent)).toEqual(['English', 'Kiswahili', 'Nederlands', 'አማርኛ', 'Български', 'Français', 'العربية']);
    expect(links.every((a) => !a.hasAttribute('tabindex'))).toBe(true);
    expect(focused()).toBe(links[0]);
    for (let i = 1; i < links.length; i++) {
      expect(await tabKey()).toBe(links[i]);
      expect(host.querySelector('.barplain')).not.toBeNull();
    }
    // On out of the card: it goes, and the focus stays where it went.
    expect(await tabKey()).toBe(after);
    expect(host.querySelector('.barplain')).toBeNull();
    expect(focused()).toBe(after);

    card = await open();
    expect(focused()).toBe(card.querySelector('a'));
    await act(async () => void focused()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(host.querySelector('.barplain')).toBeNull();
    expect(focused()).toBe(code);

    card = await open();
    await act(async () => void (await new Promise((done) => setTimeout(done, 5))));
    await act(async () => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
    expect(host.querySelector('.barplain')).toBeNull();
    expect(focused()).toBe(code);
    after.remove();
  });

  it('on a screen of the app, a plain link changes the language in place, as the sheet does', async () => {
    offline();
    history.replaceState(null, '', '/?go=market&where=Nakuru');
    await draw(<LanguageButton way="inPlace" class="topbar__lang" />);
    await tap(host.querySelector('button.topbar__lang'));
    const plain = await arrived(() => host.querySelector('.barplain'));
    const nl = [...plain.querySelectorAll('a')].find((a) => a.getAttribute('hreflang') === 'nl')!;
    expect(nl.getAttribute('href')).toBe('/nl/?go=market&where=Nakuru');
    const clicked = new MouseEvent('click', { bubbles: true, cancelable: true });
    await act(async () => void nl.dispatchEvent(clicked));
    expect([clicked.defaultPrevented, getLocale(), host.querySelector('.barplain')]).toEqual([true, 'nl', null]);
    history.replaceState(null, '', '/');
  });

  it('"Apps ›" goes to the sign-in page, the way to every app', async () => {
    offline();
    const to = vi.spyOn(leave, 'to').mockImplementation(() => undefined);
    localStorage.setItem('glos-driver-did', 'd1');
    await draw(<AppsOrSignIn />);
    await tap(host.querySelector('button.pub__apps'));
    await act(async () => void (await new Promise((done) => setTimeout(done, 5))));
    expect(to).toHaveBeenCalledWith('/?go=signin');
    expect(sheet()).toBeNull();
    to.mockRestore();
  });

  it('a fetch that failed is tried again on the next tap, and the sheet opens once the signal is back', async () => {
    let up = false;
    resetBarSheets(() => (up ? import('./screens/BarSheets') : Promise.reject(new Error('no signal'))));
    await draw(<LanguageButton way={{ page: '/' }} />);
    await tap(host.querySelector('button.pub__lang'));
    await arrived(() => host.querySelector('.barplain'));
    await act(async () => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(host.querySelector('.barplain')).toBeNull();
    up = true;
    await tap(host.querySelector('button.pub__lang'));
    expect((await arrived(sheet)).getAttribute('aria-label')).toBe(t('front.foot.language'));
  });
});

// Round 13 — what fetched the sheet's code on the front page with no tap: "Add to home screen" was fetched once the page
// was up on every device, and its code asked whether it could install through AllAppsLink, which carries the apps' launcher
// and its sheet. Now it asks from where the answer lives, and the call is fetched only where it can be installed.
describe('the front page fetches nothing for "Add to home screen" where it cannot be installed (rounds 13 and 15)', () => {
  const as = (userAgent: string, maxTouchPoints = 0, standalone?: boolean) => ({ userAgent, maxTouchPoints, standalone }) as unknown as Navigator;
  const DESK = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

  it('a computer with no offer from its browser is never offered it, so fetches none of its code; a phone not installed is', () => {
    spendOffer();
    expect(mayOfferInstall(as(DESK), false)).toBe(false);
    expect(mayOfferInstall(as('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15'), false)).toBe(false);
    expect(mayOfferInstall(as('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36'), false)).toBe(true);
    expect(mayOfferInstall(as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1'), false)).toBe(true);
    // An iPad says it is a Mac, with a touch screen.
    expect(mayOfferInstall(as('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5), false)).toBe(true);
    // Already on the home screen: not again.
    expect(mayOfferInstall(as('Mozilla/5.0 (Linux; Android 14) Mobile', 0), true)).toBe(false);
    expect(mayOfferInstall(as('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', 5, true), false)).toBe(false);
  });

  it('keeps the browser’s offer the moment it comes, its own little bar kept away; a computer with an offer is offered it', () => {
    spendOffer();
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(offer);
    expect([offer.defaultPrevented, keptOffer()]).toEqual([true, offer]);
    expect(mayOfferInstall(as(DESK), false)).toBe(true);
    spendOffer();
    expect(mayOfferInstall(as(DESK), false)).toBe(false);
  });

  it('asks before fetching the call, from the small keeper alone; the install check comes with the call', () => {
    const app = readFileSync('src/apps/home/app.tsx', 'utf8');
    expect(app).toContain("import { useMayOfferInstall } from '../../shared/installOffer';");
    expect(app).not.toMatch(/from '\.\.\/\.\.\/shared\/install'/);
    expect(app).toContain('const canInstall = useMayOfferInstall();');
    expect(app).toMatch(/const footEnd = opened && canInstall \? \(\s*<Suspense fallback=\{null\}>\s*<InstallAgain \/>/);
    expect(app).toMatch(/\{opened && canInstall \? \(\s*<Suspense fallback=\{null\}>\s*<HomeInstall \/>/);
    const install = readFileSync('src/shared/install.ts', 'utf8');
    expect(install).toContain("import { isInstalledApp } from './frontDoor';");
    expect(install).not.toMatch(/from '\.\/ui\//);
    // The keeper is small and fetches nothing: it imports only hooks.
    const keeper = readFileSync('src/shared/installOffer.ts', 'utf8');
    expect([...keeper.matchAll(/^import .* from '([^']+)';/gm)].map((m) => m[1])).toEqual(['preact/hooks']);
    // And the built page proves it: check-start fails a first download that carries install.ts.
    expect(readFileSync('scripts/check-start.mjs', 'utf8')).toContain("includes('sbg.installed:')");
  });
});

describe('"Sign in →" and "Apps ›" in one box (rounds 13 and 14)', () => {
  it('each box holds only the word it shows as text; the other is an attribute, drawn unseen and silent, so both are as wide as the wider', async () => {
    await draw(<AppsOrSignIn />);
    const signIn = host.querySelector('a.pub__signin')!;
    expect([signIn.textContent, signIn.getAttribute('data-other'), signIn.classList.contains('pub__twin')]).toEqual([`${t('front.nav.signIn')} →`, `${t('front.nav.apps')} ›`, true]);
    // No second word in the page's text, hidden or not (round 14).
    expect(host.querySelector('[aria-hidden]')).toBeNull();
    expect(host.innerHTML).not.toContain('pub__ghost');
    localStorage.setItem('glos-agent-did', 'x');
    await act(async () => render(null, host));
    await draw(<AppsOrSignIn />);
    const apps = host.querySelector('button.pub__apps')!;
    expect([apps.textContent, apps.getAttribute('data-other'), apps.classList.contains('pub__twin')]).toEqual([`${t('front.nav.apps')} ›`, `${t('front.nav.signIn')} →`, true]);
    // The same box: the same padding and a frame of the same width, unseen on "Apps ›"; the other word drawn in the same
    // place, unseen, with nothing for a screen reader (the content after the slash).
    const css = readFileSync('src/apps/home/public.css', 'utf8');
    const rule = (sel: string) => css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)));
    for (const part of ['padding: 0.45rem 0.9rem;', 'min-height: 44px;', 'font-size: 0.95rem;', 'border-radius: 4px;']) {
      expect(rule('.pub__signin'), part).toContain(part);
      expect(rule('.pub__apps'), part).toContain(part);
    }
    expect(rule('.pub__signin')).toContain('border: 2px solid');
    expect(rule('.pub__apps')).toContain('border: 2px solid transparent;');
    expect(rule('.pub__twin')).toContain('display: inline-grid;');
    expect(css).toMatch(/\.pub__twin > span,\s*\.pub__twin::after \{\s*grid-area: 1 \/ 1;/);
    const own = css.lastIndexOf('.pub__twin::after {');
    const after = css.slice(own, css.indexOf('}', own));
    for (const part of ['content: attr(data-other);', "content: attr(data-other) / '';", 'visibility: hidden;']) expect(after, part).toContain(part);
  });
});

describe('one parcel’s journey', () => {
  const still = (reduce: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} }));
  const current = () => host.querySelector('.jr__stop[aria-current="step"] .jr__name')?.textContent;

  it('is the parcel’s own seven stops, each with a word and an icon of its own — the road from the hub to the shop one of them', () => {
    expect(JOURNEY_STOPS).toEqual(['booked', 'atShop', 'onBus', 'atHub', 'toShop', 'onShelf', 'collected']);
    expect(new Set(Object.values(STOP_ICON)).size).toBe(7);
    expect([stopByKey(0, 'ArrowDown'), stopByKey(6, 'ArrowRight'), stopByKey(3, 'ArrowUp'), stopByKey(0, 'ArrowLeft'), stopByKey(2, 'Home'), stopByKey(2, 'End'), stopByKey(2, 'a')]).toEqual([1, 6, 2, 0, 0, 6, null]);
    expect([stopNearest(0, [10, 60, 110]), stopNearest(80, [10, 60, 110]), stopNearest(500, [10, 60, 110])]).toEqual([0, 1, 2]);
  });

  it('with less motion asked for: nothing plays; a tap goes to a stop, and it says what the tracking shows and who works there', async () => {
    still(true);
    const seen = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { seen(cb); } observe() {} disconnect() {} });
    await draw(<ParcelJourney />);
    expect(seen).not.toHaveBeenCalled();
    expect(host.querySelector('.jr--still')).not.toBeNull();
    expect([...host.querySelectorAll('.jr__stop .jr__name')].map((n) => n.textContent)).toEqual(['Booked', 'At the shop', 'On the bus', 'At the hub', 'On the way to the shop', 'On the shelf', 'Collected']);
    expect(current()).toBe('Booked');
    await tap(withText(host, '.jr__stop', 'At the hub'));
    expect(current()).toBe('At the hub');
    const detail = host.querySelector('.jr__detail')!;
    expect(detail.querySelector('.jr__example')!.textContent).toBe(t('front.journey.example'));
    expect(detail.querySelector('.jr__when')!.textContent).toBe(t('front.ladder.atHubWhen'));
    expect(detail.querySelector('.jr__body')!.textContent).toBe(t('front.ladder.atHubBody'));
    expect(detail.querySelector('.jr__who')!.textContent).toBe(t('front.journey.who.atHub'));
    // Never colour alone: the stops passed carry a tick, and the route behind is marked done.
    expect(host.querySelectorAll('.jr__item--done').length).toBe(3);
    expect(host.querySelectorAll('.jr__item--ahead').length).toBe(3);
    // A longer journey passes more than one hub: said at the hub.
    expect(t('front.journey.who.atHub')).toMatch(/more than one hub/);
    // Told to a screen reader once the visitor moved it.
    expect(host.querySelector('[aria-live="polite"]')!.textContent).toBe(`${t('front.ladder.atHub')}. ${t('front.ladder.atHubBody')} ${t('front.journey.who.atHub')}`);
    expect(host.querySelector('.jr__again')).toBeNull();
  });

  it('says how to move it: "Tap a stop" alone where nothing moves, never "slide"', async () => {
    still(true);
    await draw(<ParcelJourney />);
    expect(host.querySelector('.jr__how')!.textContent).toBe(t('front.journey.tapStill'));
    await act(async () => render(null, host));
    still(false);
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    await draw(<ParcelJourney />);
    expect(host.querySelector('.jr__how')!.textContent).toBe(t('front.journey.tap'));
    // In every language, the still words are not the moving ones.
    for (const l of ALL_PAGE_LOCALES) {
      setLocale(l);
      expect(t('front.journey.tapStill'), l).not.toBe(t('front.journey.tap'));
      expect(t('front.journey.tap').startsWith(t('front.journey.tapStill').replace(/[.。።]$/u, '')), l).toBe(true);
    }
  });

  // Round 14 — never trap a finger's scroll: a finger drags from the circles only; a mouse or a pen from the whole row.
  describe('dragging along the route, by what points', () => {
    const setUp = async () => {
      still(true);
      await draw(<ParcelJourney />);
      const rows = [...host.querySelectorAll<HTMLButtonElement>('.jr__stop')];
      rows.forEach((b, i) => (b.getBoundingClientRect = () => ({ top: i * 50, height: 48, bottom: i * 50 + 48, left: 0, right: 300, width: 300, x: 0, y: i * 50, toJSON() {} }) as DOMRect));
      return { rows, route: host.querySelector('.jr__route')! };
    };
    const by = (pointerType: string) => (type: string, target: Element, y: number) =>
      act(async () => {
        const e = new MouseEvent(type, { bubbles: true, clientY: y });
        Object.defineProperty(e, 'pointerType', { value: pointerType });
        target.dispatchEvent(e);
      });

    it('a finger on a name scrolls the page, never drags; a finger on a circle drags; a tap on a name still chooses', async () => {
      const { rows, route } = await setUp();
      const at = by('touch');
      await at('pointerdown', rows[1].querySelector('.jr__name')!, 74);
      await at('pointermove', route, 224);
      expect(current()).toBe('Booked');
      await at('pointercancel', route, 224);
      await at('pointerdown', rows[0].querySelector('.jr__dot')!, 24);
      await at('pointermove', route, 174);
      expect(current()).toBe('At the hub');
      await at('pointerup', route, 174);
      await tap(rows[1].querySelector('.jr__name'));
      expect(current()).toBe('At the shop');
    });

    for (const kind of ['mouse', 'pen']) {
      it(`a ${kind} drags from anywhere on a stop’s row, its name as its circle; never from the open card`, async () => {
        const { rows, route } = await setUp();
        const at = by(kind);
        await at('pointerdown', rows[1].querySelector('.jr__name')!, 74);
        await at('pointermove', route, 224);
        expect(current()).toBe('On the way to the shop');
        await at('pointerup', route, 224);
        await at('pointerdown', rows[4].querySelector('.jr__dot')!, 224);
        await at('pointermove', route, 24);
        expect(current()).toBe('Booked');
        await at('pointerup', route, 24);
        await at('pointerdown', host.querySelector('.jr__detail')!, 60);
        await at('pointermove', route, 274);
        expect(current()).toBe('Booked');
      });
    }

    it('lets the phone scroll from a stop’s row, and takes a finger only on the circle (journey.css)', () => {
      const css = readFileSync('src/apps/home/journey.css', 'utf8');
      const rule = (sel: string) => css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)));
      expect(rule('.jr__stop')).toContain('touch-action: pan-y;');
      expect(rule('.jr__dot')).toContain('touch-action: none;');
    });
  });

  it('the keys move along it: each stop a button, the arrows to the next and back, Home and End to the ends', async () => {
    still(true);
    await draw(<ParcelJourney />);
    const key = async (k: string) => act(async () => void (document.activeElement ?? host.querySelector('.jr__stop'))!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })));
    (host.querySelector('.jr__stop') as HTMLButtonElement).focus();
    await key('ArrowDown');
    expect(current()).toBe('At the shop');
    expect((document.activeElement as HTMLElement).getAttribute('aria-current')).toBe('step');
    await key('End');
    expect(current()).toBe('Collected');
    // The last stop has no time: the code is the receiver's, not the clock's.
    expect(host.querySelector('.jr__when')).toBeNull();
    await key('ArrowUp');
    expect(current()).toBe('On the shelf');
    await key('Home');
    expect(current()).toBe('Booked');
  });

  it('plays once when it comes into view, stop by stop to the last, and can be played again', async () => {
    still(false);
    vi.useFakeTimers();
    let shown: IntersectionObserverCallback = () => undefined;
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { shown = cb; } observe() {} disconnect() {} });
    await act(async () => render(<ParcelJourney />, host));
    expect(current()).toBe('Booked');
    await act(async () => shown([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    await act(async () => void vi.advanceTimersByTime(STOP_MS));
    expect(current()).toBe('At the shop');
    await act(async () => void vi.advanceTimersByTime(STOP_MS * 5));
    expect(current()).toBe('Collected');
    // While it plays itself it does not talk; it said nothing.
    expect(host.querySelector('[aria-live="polite"]')!.textContent).toBe('');
    const again = withText(host, 'button.jr__again', t('front.journey.again'));
    expect(again).toBeTruthy();
    await act(async () => void (again as HTMLButtonElement).click());
    expect(current()).toBe('Booked');
    // A tap takes over: the playing stops where the visitor chose.
    await act(async () => void (withText(host, '.jr__stop', 'On the shelf') as HTMLButtonElement).click());
    await act(async () => void vi.advanceTimersByTime(STOP_MS * 6));
    expect(current()).toBe('On the shelf');
  });

  it('is fetched near the screen, never in the finished page: a list of the stops stands there until it comes', () => {
    const welcome = readFileSync('src/apps/home/screens/WelcomeScreen.tsx', 'utf8');
    expect(welcome).toMatch(/const ParcelJourney = lazy\(\(\) => import\('\.\/ParcelJourney'\)/);
    expect(welcome).not.toMatch(/^import [^;]*'\.\/ParcelJourney'/m);
    expect(welcome).toMatch(/new IntersectionObserver\([\s\S]*?rootMargin: '400px 0px'/);
    expect(welcome).toMatch(/<Suspense fallback=\{<JourneyList \/>\}>/);
    // Its look comes with it (journey.css), and check-start shows its code is not in the first download.
    expect(readFileSync('src/apps/home/screens/ParcelJourney.tsx', 'utf8')).toContain("import '../journey.css';");
    expect(readFileSync('scripts/check-start.mjs', 'utf8')).toMatch(/ParcelJourney/);
  });
});
