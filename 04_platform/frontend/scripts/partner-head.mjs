/**
 * 2026-12-26 — SEEBUYGET.COM/PARTNER AS A LINK SHOWS IT, AND AS A READER WITHOUT SCRIPTS SEES IT (the owner: "it should run on
 * SeeBuyGet.com/partner because that would allow us to put marketing and informative content specific for partners on the landing page").
 * Written into the Partner app's index.html at build time (vite.config.ts), as the Send page's is (send-head.mjs):
 *
 *   - a title and a description for somebody who is no partner yet, and the card a shared link shows, with the share card that exists;
 *   - what the page says in a few lines, for a reader that runs no script, with the way to the public page (/for/partners/).
 *
 * It stays out of search results (noindex): the same text stands at /for/partners/, in every language and as HTML, and that is the page
 * a search engine or an AI assistant reads and links to.
 */
import { SHARE_CARD } from './send-head.mjs';

export const PARTNER_TITLE = 'SeeBuyGet Partner — sell parcel trips in your own country';
export const PARTNER_DESCRIPTION = 'For a local company that sells parcel trips in its own name and at its own prices. Parcel shops, hubs and drivers on the SeeBuyGet network do the work; the partner pays them once a week. Read how it works, apply, or sign in.';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TITLE = '<title>SeeBuyGet Partner</title>';
const DESCRIPTION = /<meta name="description" content="[^"]*" \/>/;

export function partnerHead(html, site = '') {
  const SITE = String(site || '').trim().replace(/\/+$/, '');
  if (!html.includes(TITLE) || !DESCRIPTION.test(html) || !html.includes('<div id="app">')) throw new Error('partner-head: the Partner page changed — update scripts/partner-head.mjs');
  const card = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="SeeBuyGet" />`,
    `<meta property="og:title" content="${esc(PARTNER_TITLE)}" />`,
    `<meta property="og:description" content="${esc(PARTNER_DESCRIPTION)}" />`,
    ...(SITE
      ? [
          `<meta property="og:url" content="${SITE}/partner/" />`,
          `<meta property="og:image" content="${SITE}${SHARE_CARD.path}" />`,
          `<meta property="og:image:type" content="${SHARE_CARD.type}" />`,
          `<meta property="og:image:width" content="${SHARE_CARD.width}" />`,
          `<meta property="og:image:height" content="${SHARE_CARD.height}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
        ]
      : [`<meta name="twitter:card" content="summary" />`]),
  ]
    .map((l) => `    ${l}`)
    .join('\n');
  const words = `<noscript><h1>Become a SeeBuyGet partner</h1><p>${esc(PARTNER_DESCRIPTION)}</p><p><a href="/for/partners/">How it works, what it takes, and what companies ask first</a></p></noscript>`;
  return html
    .replace(TITLE, () => `<title>${esc(PARTNER_TITLE)}</title>`)
    .replace(DESCRIPTION, () => `<meta name="description" content="${esc(PARTNER_DESCRIPTION)}" />`)
    .replace('  </head>', () => `${card}\n  </head>`)
    .replace('<div id="app">', () => `${words}\n    <div id="app">`);
}
