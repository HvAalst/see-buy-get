/*
 * 2026-12-24 — THE CODE A TELEVISION SHOWS at seebuyget.com/tv (the owner, of a television with a browser: "It would be better … to
 * open the sbg app and connect the screen in a smart way"). Eight letters and digits, drawn as a square code that carries the page's
 * own address with the code, and written under it in two fours, so it can be typed too. Read here from whatever the phone meets: the
 * address the square code carries, or what somebody typed off the screen. The server has the last word on whether it is a live one.
 */

/** Where the television's page is, under the site's own address. */
export const TV_BASE = '/tv/';
/** …opened by a hub's screen that was just taken off: it says so, beside a new code. */
export const TV_OFF = '/tv/?off=1';
/** Where a hub's connected screen shows its board: the Hub app, asked for its wall (apps/mdp/wallScreen.ts). */
export const HUB_WALL = '/mdp/?wall';

/** The letters and digits a code is made of (the server's tv.service.ts): none that look alike — no 0 or O, no 1, I or L. */
const SHAPE = /^[A-HJKMNP-Z2-9]{8}$/;

/** The code in what was scanned or typed — the address it rides in, small letters, a dash or a space in the middle — or null. */
export function tvCodeOf(raw: string | null | undefined): string | null {
  const text = String(raw ?? '').trim();
  const inAddress = /[?&](?:c|screen)=([^&#\s]+)/i.exec(text)?.[1];
  const said = (inAddress ?? text).toUpperCase().replace(/[\s\-‐-–]/g, '');
  return SHAPE.test(said) ? said : null;
}

/** As it is written under the square code and beside it on the phone: two fours. */
export const tvCodeSaid = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`;

/** What the square code carries: the television's own page with its code, so a phone's own camera opens it too. */
export const tvLink = (origin: string, code: string): string => `${origin}${TV_BASE}?c=${code}`;

/** The app opened at the code a television shows (shared/launch.ts `screen`). */
export const appWithCode = (app: '/mdp/' | '/business/' | '/agent/', code: string): string => `${app}?screen=${code}`;

/** The address to type on the television, as short as it is: "seebuyget.com/tv". */
export function tvAddress(): string {
  const host = typeof location === 'undefined' ? '' : location.host;
  return `${(host || 'seebuyget.com').replace(/^www\./, '')}/tv`;
}
