/**
 * robots.txt AND sitemap.xml FOR THE PUBLIC SITE — written into dist/ after the build, from what the build made.
 *
 * The sitemap lists every page the build prerendered (the front page and each town page: any index.html in dist/
 * outside the installable apps), so it can never name a page that does not exist — the old hand-written one in
 * src/ named a dozen pages from a site that is gone. robots.txt welcomes search and AI crawlers to the public pages
 * and keeps them out of the apps behind sign-in. It never mentions the operator console: that lives on its own
 * address, and naming it here would advertise it.
 *
 * `SBG_PUBLIC_URL` is the site's own address; a sitemap needs absolute URLs, so without it only robots.txt is
 * written (with no Sitemap line) and the build says so.
 *
 *   node scripts/seo-files.mjs        (build-all runs it after a full build)
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { datesFor, pageHash, publishedDates } from './page-dates.mjs';
import { townLine } from './llms-lines.mjs';
import { languageOf, sitemapXml } from './sitemap.mjs';
import { PAGE_LOCALES } from './site-languages.mjs';

/** A language's name in English (`sw` → Swahili), from the runtime's own list of names, never typed here. */
const languageName = (code) => new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
/** `a`, `a and b`, `a, b and c`. */
const languagesSaid = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(ROOT, 'dist');
const SITE = (process.env.SBG_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
/** The apps, behind a sign-in, and the page a television opens (tv): nothing for a crawler. */
const APPS = ['driver', 'agent', 'send', 'fleet', 'mdp', 'vendor', 'business', 'partner', 'tv'];
/** Kept from crawlers: the apps behind a sign-in. The Send app is public — prices, booking, tracking — so it is read. */
const PRIVATE = APPS.filter((a) => a !== 'send');

if (!existsSync(DIST)) {
  console.error('seo-files: no dist/ — build first');
  process.exit(1);
}

/** Every prerendered page: dist/index.html and dist/<path>/index.html, outside the apps and the asset folders. */
function pages(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(DIST, full).split(sep).join('/');
    if (statSync(full).isDirectory()) {
      if (dir === DIST && (APPS.includes(name) || ['assets', 'icons', 'img', 'embed'].includes(name))) continue;
      pages(full, out);
    } else if (name === 'index.html') {
      out.push('/' + rel.replace(/index\.html$/, ''));
    }
  }
  return out;
}

// 2026-11-18 — and the Send app's page: public (prices, booking, tracking), with a head of its own (send-head.mjs), but
// skipped with the other apps' folders above.
// 2026-12-28 — never the page an invitation to a contract opens on: it is for whoever was sent one, and says so itself (noindex). Nor a legal adviser's, nor an order link's (12-30).
const found = [...pages(DIST).filter((p) => !/^\/([a-z]{2}\/)?(invitation|legal-advice|order)\/$/.test(p)), ...(existsSync(join(DIST, 'send', 'index.html')) ? ['/send/'] : [])].sort((a, b) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b)));
const today = new Date().toISOString().slice(0, 10);

const robots = [
  '# SeeBuyGet — the public site. Search and AI crawlers are welcome on the public pages.',
  'User-agent: *',
  'Allow: /',
  ...PRIVATE.map((a) => `Disallow: /${a}/`),
  '',
  '# Named so the welcome is explicit: these read the public pages to answer questions about sending parcels.',
  ...['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended'].flatMap((bot) => [`User-agent: ${bot}`, 'Allow: /', ...PRIVATE.map((a) => `Disallow: /${a}/`), '']),
  ...(SITE ? [`Sitemap: ${SITE}/sitemap.xml`] : []),
  '',
].join('\n');
writeFileSync(join(DIST, 'robots.txt'), robots);

/*
 * llms.txt — a short plain summary for AI assistants (a young convention: cheap, and read by some). Facts only, and
 * the public pages only; the towns are the ones the build actually rendered.
 */
// 2026-12-17 — percent-encoded: a town page's address may be in its own script (`/towns/አዲስ-አበባ/`), and a link carries it encoded.
const abs = (p) => `${SITE}${encodeURI(p)}`;
/** The town's own spelling, from the page the build rendered (its heading), not from its address. */
const townName = (p) => {
  const html = readFileSync(join(DIST, p, 'index.html'), 'utf8');
  return (html.match(/<h1[^>]*>Parcel shops in ([^<]+)<\/h1>/)?.[1] ?? p.replace('/towns/', '').replace(/\/$/, '')).trim();
};
const towns = found.filter((p) => p.startsWith('/towns/'));
/** A town page's prices, from the data it was built with (only its own are in it), or null. */
const townPrices = (p) => {
  const m = /<script[^>]*id="prerender-data"[^>]*>([\s\S]*?)<\/script>/.exec(readFileSync(join(DIST, p, 'index.html'), 'utf8'));
  try {
    return m ? (JSON.parse(m[1]).prices ?? null) : null;
  } catch {
    return null;
  }
};
writeFileSync(
  join(DIST, 'llms.txt'),
  [
    '# SeeBuyGet',
    '',
    '> SeeBuyGet is a parcel network of neighbourhood shops, drivers and sort hubs. A parcel is sent to a shop and collected from a shop with a code, so nobody needs a street address. The price is shown before sending, with no account, and is paid at the counter.',
    '',
    '## How it works',
    '- See the price first: choose the shop to send from and the shop to collect at; no account is needed.',
    '- Drop the parcel at the sending shop and pay there. It is photographed at drop-off.',
    '- The receiver finds the parcel and its collection code in the Send app, on the phone number it was sent to (SeeBuyGet sends no text about a parcel), and collects it at the chosen shop with the code. Nobody without the code can collect it.',
    '- Shops and drivers are ID-checked. A consignment note can be checked for authenticity on the front page.',
    '',
    '## Pages',
    `- [Front page](${abs('/')}): how it works, the network's live figures, who it is for, questions and answers`,
    `- [Send or track a parcel](${abs('/send/')}): prices, booking and tracking by tracking code`,
    `- [SeeBuyGet at a glance](${abs('/about/')}): what it is, how a parcel travels, where it runs, how prices are set, how parcels are kept safe`,
    `- [For shops](${abs('/for/shops/')}), [for drivers](${abs('/for/drivers/')}), [for fleet offices](${abs('/for/fleets/')}), [for sort hubs](${abs('/for/hubs/')}), [for online stores](${abs('/for/stores/')}), [for businesses](${abs('/for/business/')}), [for partner companies](${abs('/for/partners/')}): how each works, what is needed, questions and answers`,
    `- [Terms of use](${abs('/terms/')}): the agreement every sign-up makes — who you agree with, your account, what SeeBuyGet does and does not do, and how the terms change`,
    `- [Your data at SeeBuyGet](${abs('/privacy/')}): what is kept, how it is protected, who sees it, which other companies handle it, how long it is kept and what you can do`,
    `- [Cookies](${abs('/cookies/')}): SeeBuyGet sets none; what its apps keep in your browser instead`,
    `- [Code of conduct for clearing agents](${abs('/conduct/')}): what a clearing agent listed on SeeBuyGet agrees to — acting for the trader, money only against an official receipt, declaring truly — and how a payment asked for without a receipt is reported`,
    `- [Help](${abs('/help/')}): how each app works, signing in, codes and PINs — one page per article — and how to write to us`,
    `- [Everything above as plain text](${abs('/llms-full.txt')}): these pages and every help article`,
    // 2026-11-18 — the same pages in Kiswahili, Dutch and Amharic, where the build made them.
    // 2026-12-10 — every language from the one list (site-languages.mjs), named in English: the typed line had left Bulgarian out.
    ...(found.some((p) => languageOf(p) !== 'en') ? [`- The same pages in ${languagesSaid(PAGE_LOCALES.map((l) => `[${languageName(l)}](${abs(`/${l}/`)})`))}; the terms, the data notice, the cookie statement and the code of conduct are in English only`] : []),
    // 2026-11-18 — each town with a small parcel's lowest prices from there, as its page shows them (llms-lines.mjs).
    ...(towns.length ? ['', '## Towns with parcel shops', ...towns.map((p) => townLine(townName(p), abs(p), townPrices(p)))] : []),
    '',
    '## Earning with the network',
    '- Where a SeeBuyGet company runs in the country, shops earn a fee on every parcel they take in or hand out; drivers and riders per load; sort hubs per parcel sorted; online stores ship to shops for click-and-collect.',
    '- Where SeeBuyGet has no company in the country yet, it only matches: shops, riders, sort hubs and fleets join, find loads and move goods on the same records, and agree and settle the price with whoever they carry for directly.',
    '',
  ].join('\n'),
);

/*
 * llms-full.txt — the pages written to be quoted (/about/, /for/<who>/) and every help article, as plain text, from the
 * pages the build rendered: what an AI assistant reads in one go instead of crawling seventy pages. Only the article
 * itself is taken from a help page — not its side list, its search or its footer.
 */
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");
function plain(html) {
  return decode(
    html
      .replace(/<(script|style|nav|aside|svg|form|button)[^>]*>[\s\S]*?<\/\1>/g, '')
      // The apps an article is for, as a line; a button the reader presses, back in its quotation marks; a route, with its ›.
      .replace(/<p class="hc__applies"[^>]*>([\s\S]*?)<\/p>/g, (_m, inner) => `<p>${inner.replace(/<\/span><span>/g, ' · ')}</p>`)
      .replace(/<kbd[^>]*>([\s\S]*?)<\/kbd>/g, '“$1”')
      // Two links side by side are two things, not one run-together word.
      .replace(/<\/a>\s*<a\b/g, '</a> · <a')
      // A note's kind (Note, Careful) before its words.
      .replace(/<b>([\s\S]*?)<\/b>/g, '$1: ')
      .replace(/<i aria-hidden="true">›<\/i>/g, ' › ')
      .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/g, '\n# $1\n')
      .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/g, '\n## $1\n')
      .replace(/<h[34][^>]*>([\s\S]*?)<\/h[34]>/g, '\n### $1\n')
      .replace(/<summary[^>]*>([\s\S]*?)<\/summary>/g, '\n**$1**\n')
      .replace(/<li[^>]*>/g, '\n- ')
      .replace(/<\/(p|li|ol|ul|div|details|section|header|dl)>/g, '\n')
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l, i, all) => l || (all[i - 1] ?? '') !== '')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
const fullParts = [];
const ARTICLE = /<article class="land pg">([\s\S]*?)<\/article>/;
// An <article>, not a <main>: the help sits in the site's own frame now, whose <main> holds it (2026-10-23).
// Attributes in any order: the build's renderer writes the id before the class.
const HELP_ARTICLE = /<article\b[^>]*\bclass="hc__article"[^>]*>([\s\S]*?)<\/article>/;
const wanted = [
  ['/about/', ARTICLE],
  ...['shops', 'drivers', 'fleets', 'hubs', 'stores', 'business', 'partners'].map((w) => [`/for/${w}/`, ARTICLE]),
  ['/terms/', ARTICLE],
  ['/privacy/', ARTICLE],
  ['/cookies/', ARTICLE],
  ['/conduct/', ARTICLE],
  ...found.filter((p) => /^\/help\/[a-z0-9-]+\/$/.test(p) && p !== '/help/contact/').map((p) => [p, HELP_ARTICLE]),
];
for (const [p, pick] of wanted) {
  const file = join(DIST, p, 'index.html');
  if (!existsSync(file)) continue;
  const m = readFileSync(file, 'utf8').match(pick);
  const text = m ? plain(m[1]) : '';
  if (text) fullParts.push(`<!-- ${abs(p)} -->\n${text}`);
}
if (fullParts.length) {
  writeFileSync(
    join(DIST, 'llms-full.txt'),
    ['# SeeBuyGet — the whole of it, as plain text', '', '> SeeBuyGet at a glance, the page for each kind of reader, and every help article. Each part begins with its address.', '', fullParts.join('\n\n---\n\n'), ''].join('\n'),
  );
  console.log(`seo-files: llms-full.txt with ${fullParts.length} page(s)`);
}

if (SITE) {
  // 2026-11-18 — each page's date is the day its content last changed (page-dates.mjs), kept in page-dates.json for the next build.
  const hashes = Object.fromEntries(found.map((p) => [p, pageHash(readFileSync(join(DIST, p, 'index.html'), 'utf8'))]));
  const dates = datesFor(hashes, await publishedDates(SITE), today);
  writeFileSync(join(DIST, 'page-dates.json'), `${JSON.stringify({ pages: dates }, null, 1)}\n`);
  // 2026-11-18 — and each page's other languages (sitemap.mjs).
  writeFileSync(join(DIST, 'sitemap.xml'), sitemapXml(found, dates, SITE));
  console.log(`seo-files: robots.txt, and sitemap.xml with ${found.length} page(s)`);
} else {
  console.log(`seo-files: robots.txt written; no sitemap.xml — set SBG_PUBLIC_URL to the site's address (found ${found.length} page(s))`);
}
