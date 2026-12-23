/**
 * 2026-12-24 — THE VAN BEFORE THE APP: what an app's page shows until its script runs (the owner: "wire in the gif when the
 * apps are loading in place of the large app icon"). Written into the page at build time (vite.config.ts), with the same
 * elements as shared/ui/BootScreen.tsx, which the app then takes over.
 *
 * WHY IN THE PAGE. A phone keeps its own screen with the large icon until the page has something to show. The page was empty
 * until the whole app had been read, so the icon stood there all that time. Now there is something from the first moment.
 *
 * No words: the reader's language is not known yet. The picture asks for its turn after the app's own code (fetchpriority
 * low): a first visit on thin data is not slowed for it, and an installed app has it on the phone.
 *
 * THE SEND PAGE opens in a browser with a summary people and search engines read before the app starts (send-head.mjs). That
 * stays; there the van stands only in the installed app, where the summary steps aside (screens.css).
 */
const PICTURE = [
  '<picture class="boot__van">',
  '<source media="(prefers-reduced-motion: reduce)" srcset="../../shared/ui/van/van-still.webp" type="image/webp" />',
  '<source srcset="../../shared/ui/van/van-moving.avif" type="image/avif" />',
  '<img src="../../shared/ui/van/van-still.webp" alt="" width="520" height="256" fetchpriority="low" />',
  '</picture>',
].join('');

/** The apps people open from a home screen. Not the console (staff, nothing kept), nor the public pages. */
export const VAN_APPS = ['agent', 'driver', 'fleet', 'genesis', 'mdp', 'vendor', 'business'];

export function bootShell(html, app) {
  if (!VAN_APPS.includes(app)) return html;
  const empty = '<div id="app"></div>';
  if (!html.includes(empty)) throw new Error(`boot-shell: the page of ${app} no longer has ${empty}: update scripts/boot-shell.mjs`);
  const look = app === 'genesis' ? 'boot boot--installed' : 'boot';
  return html.replace(empty, () => `<div id="app"><div class="${look}" role="status">${PICTURE}<p></p></div></div>`);
}
