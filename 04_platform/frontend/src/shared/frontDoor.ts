/**
 * Where the front door is: the site's root once deployed (every app lives under it, at /send/, /driver/ …); in
 * development each app has a server of its own, and the front door's is 5180 (vite.config.ts), which proxies the others.
 * With no page around it (a test, the build) it is the root.
 *
 * 2027-01-01 — THE CONSOLE IS DEPLOYED ON AN ADDRESS OF ITS OWN, and there the root is the console: “Open the Partner app”, a practice round, a page
 * of the help or of the terms, each opened the console once more. From any other address than the site's it is the site's whole address, which
 * the build is given (Dockerfile, VITE_SBG_SITE).
 */
type Here = Pick<Location, 'protocol' | 'hostname'> & Partial<Pick<Location, 'host'>>;
export function frontDoorUrl(loc: Here | undefined = globalThis.location, dev: boolean = import.meta.env.DEV, site: string | undefined = import.meta.env.VITE_SBG_SITE): string {
  if (!loc) return '/';
  if (dev) return `${loc.protocol}//${loc.hostname}:5180/`;
  const front = site?.trim().replace(/\/+$/, '');
  return front && front.replace(/^https?:\/\//, '') !== (loc.host ?? loc.hostname) ? `${front}/` : '/';
}

/** One page of the site, as a link from an app of ours: `/terms/`, where the front door is. */
export const sitePage = (path: string): string => `${frontDoorUrl()}${path.replace(/^\/+/, '')}`;

/** The site's address without its last stroke, for a link that is sent to somebody: whole, whichever address this page is on. */
export function siteOrigin(): string {
  const front = frontDoorUrl();
  return front === '/' ? (globalThis.location?.origin ?? '') : front.replace(/\/$/, '');
}

/** Is this app running installed — its own window, from the phone's home screen — rather than in a browser tab? */
export function isInstalledApp(): boolean {
  try {
    const nav = globalThis.navigator as (Navigator & { standalone?: boolean }) | undefined;
    return Boolean(globalThis.matchMedia?.('(display-mode: standalone)').matches || nav?.standalone);
  } catch {
    return false;
  }
}

/**
 * HOW A LINK TO THE FRONT DOOR OPENS (the user, 2026-10-22: "can't return to homepage when I am in the browser except
 * through the chrome back arrow"). In a browser tab it is an ordinary link: the front page, in the same tab, and Back
 * returns. In an installed app it opens in the browser, a tab of its own, so the app stays the one app it is.
 */
export function frontDoorLink(): { href: string; target?: string; rel?: string } {
  return isInstalledApp() ? { href: frontDoorUrl(), target: '_blank', rel: 'noopener' } : { href: frontDoorUrl() };
}

/** Go there: this tab, or — from an installed app, which has no address bar — a tab of its own, as the front door opens. */
export function goToApp(href: string): void {
  if (isInstalledApp()) globalThis.open?.(href, '_blank', 'noopener');
  else globalThis.location?.assign(href);
}
