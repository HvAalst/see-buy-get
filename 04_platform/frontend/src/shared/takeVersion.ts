/*
 * 2026-12-24 — A NEW VERSION TAKEN WITHOUT LOADING THE PAGE AGAIN (the owner, of the board on their television: "fix the nightly
 * update weakness"). A browser leaves full screen whenever its page is loaded again, and only a press of the remote brings it back:
 * a board that took a new version at night stood under the browser's address bar in the morning, until somebody noticed.
 *
 * So a board that fills the screen takes the version IN PLACE. The app's page is read for the new version's script and styles; they
 * are fetched while the old board still shows; and the new version's first line stops the old one and puts itself in its place
 * (startApp). The page is never left, so the screen stays whole. The site's own rule that no page of ours is shown inside another
 * (Caddyfile, frame-ancestors) stays as it is: nothing is framed.
 *
 * A board that does NOT fill the screen loads its page again, as before: that is the cleaner way, and there is nothing to lose.
 * And a page takes only so many versions in place: each one stays in the browser's memory until the page is closed, and a
 * television's browser has little. After that it is loaded again, once.
 */

/** How many versions one page takes in place before it is loaded again instead. */
export const IN_PLACE_MOST = 12;

interface PageLife {
  /** Stops the version on this page now: said by that version when it mounted. */
  __sbgStopApp?: () => void;
  /** The script of every version this page has run, the first one's aside (that one is in the page itself). */
  __sbgRan?: string[];
}
const life = (): PageLife => window as unknown as PageLife;

/**
 * AN APP'S FIRST LINE OF LIFE (its main.tsx): the version before it on this page, if there is one, is stopped, and this one says how
 * to stop itself. On a page opened the usual way there is no version before, and this only mounts.
 */
export function startApp(mount: () => () => void): void {
  const w = life();
  const before = w.__sbgStopApp;
  // Forgotten first: if this version fails to mount, nothing is left that claims to be on the screen (takeVersionInPlace reads it).
  w.__sbgStopApp = undefined;
  try {
    before?.();
  } catch {
    /* the version before would not stop: this one is drawn over it all the same */
  }
  w.__sbgStopApp = mount();
}

/** The script a page starts from and its style sheets, read from the page's own text: null where it names no script. */
export function pagePartsOf(html: string): { script: string; styles: string[] } | null {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const script = page.querySelector('script[type="module"][src]')?.getAttribute('src');
  if (!script) return null;
  const styles = Array.from(page.querySelectorAll('link[rel="stylesheet"][href]'), (l) => l.getAttribute('href') ?? '').filter(Boolean);
  return { script, styles };
}

/** One address as the browser would fetch it, so two ways of writing it are one. */
const whole = (address: string, doc: Document): string => {
  try {
    return new URL(address, doc.baseURI || 'https://seebuyget.com/').href;
  } catch {
    return address;
  }
};

/** Every script this page has run: the one it was opened with, and each taken in place since. */
function scriptsRun(doc: Document): string[] {
  const first = doc.querySelector('script[type="module"][src]')?.getAttribute('src');
  return [...(first ? [first] : []), ...(life().__sbgRan ?? [])].map((s) => whole(s, doc));
}

/** A style sheet put in the page, and waited for: drawn with half its styles, a board would jump on the wall. */
function addSheet(doc: Document, href: string): Promise<HTMLLinkElement> {
  return new Promise((done, failed) => {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.addEventListener('load', () => done(link));
    link.addEventListener('error', () => {
      link.remove();
      failed(new Error(`the styles did not come: ${href}`));
    });
    doc.head.appendChild(link);
  });
}

export interface TakeHow {
  /** Load the page again: where the board does not fill the screen, and where a version taken in place would not start. */
  reload: () => void | Promise<void>;
  fetchFn?: typeof fetch;
  doc?: Document;
  /** Fetch a script whole and run it: the browser's own `import()`. */
  load?: (script: string) => Promise<unknown>;
  /** Styles put in the page and waited for: the browser's own. */
  sheet?: (doc: Document, href: string) => Promise<HTMLLinkElement>;
}

/**
 * The version waiting, put in this page's place without loading the page again. `same`: the page read names a script this page has
 * already run — it is on the newest, or something answered with a page it had kept — and nothing is changed: a page never goes back
 * to a version it has left. Throws where the page or its files do not come (no signal): the board stays, and it is tried again.
 */
export async function takeVersionInPlace(pageUrl: string, how: TakeHow): Promise<'taken' | 'same'> {
  const doc = how.doc ?? document;
  const fetchFn = how.fetchFn ?? ((u, i) => fetch(u, i));
  const load = how.load ?? ((script: string) => import(/* @vite-ignore */ script));
  const sheet = how.sheet ?? addSheet;
  // With a word of its own on the address, so nothing that keeps pages answers with the one it kept.
  const r = await fetchFn(`${pageUrl}${pageUrl.includes('?') ? '&' : '?'}fresh=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`the page answered ${r.status}`);
  const parts = pagePartsOf(await r.text());
  if (!parts) throw new Error('the page names no script');
  const script = whole(parts.script, doc);
  if (scriptsRun(doc).includes(script)) return 'same';

  const old = Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
  const has = new Set(old.map((l) => whole(l.getAttribute('href') ?? '', doc)));
  const wanted = parts.styles.map((s) => whole(s, doc));
  // The new styles beside the old, and the new script fetched whole, while the old board still shows: nothing on the screen changes
  // until the new version draws.
  const added: HTMLLinkElement[] = [];
  try {
    for (const href of wanted) if (!has.has(href)) added.push(await sheet(doc, href));
    await load(script);
  } catch (failed) {
    // Its first line stops the old version. Stopped and not started, the screen is empty: the page is loaded again, the one way back.
    if (!life().__sbgStopApp) {
      await how.reload();
      return 'taken';
    }
    added.forEach((l) => l.remove());
    throw failed;
  }
  old.filter((l) => !wanted.includes(whole(l.getAttribute('href') ?? '', doc))).forEach((l) => l.remove());
  const w = life();
  w.__sbgRan = [...(w.__sbgRan ?? []), script];
  return 'taken';
}

/** Does the board fill the screen now, and has this page room for one more version in place? */
export function takesInPlace(doc: Document = document): boolean {
  return Boolean(doc.fullscreenElement) && (life().__sbgRan?.length ?? 0) < IN_PLACE_MOST;
}

/**
 * TAKE THE WAITING VERSION: in place where the board fills the screen, so it goes on filling it; by loading the page again
 * everywhere else. Throws where it could not be taken (no signal): the caller keeps the board and tries again later.
 */
export async function takeVersion(pageUrl: string, how: TakeHow): Promise<void> {
  if (takesInPlace(how.doc ?? document)) {
    await takeVersionInPlace(pageUrl, how);
    return;
  }
  await how.reload();
}
