// Screenshots of the public pages at common phone widths and one desktop window — the owner, 2026-12-10: "add Playwright".
// For looking, not for testing: nothing here passes or fails. Each page is shot twice: what the screen shows first, and
// the whole page scrolled (where links far down on a phone can be seen). A contact sheet (index.html) shows them side by side.
//
//   node scripts/phone-shots.mjs                          the live site (https://seebuyget.com)
//   node scripts/phone-shots.mjs --base http://localhost:5173
//   node scripts/phone-shots.mjs --only finder            one page by its name (front, front-sw, finder, market)
//   node scripts/phone-shots.mjs --out C:/some/folder     elsewhere than ./shots (git ignores ./shots)
//
// One browser, one page at a time: the machine is kept cool (no parallel tabs). Motion is reduced so a screen is never
// caught halfway through a slide. No position is given to any page (no pretend phone position, ever): a page that asks
// for one is refused, as a phone whose owner said no.
// Needs Playwright's headless Chromium once per machine: npx playwright install --only-shell chromium
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const base = opt('base', 'https://seebuyget.com').replace(/\/+$/, '');
const out = resolve(opt('out', 'shots'));
const only = opt('only', '');

const PAGES = [
  { name: 'front', path: '/' },
  { name: 'front-sw', path: '/sw/' },
  { name: 'finder', path: '/?go=agents&country=KE' },
  { name: 'market', path: '/?go=market' },
];
// Common phone widths (small Android, recent iPhone, large phones) and one desktop window.
const SIZES = [
  { name: '360', width: 360, height: 780, phone: true },
  { name: '390', width: 390, height: 844, phone: true },
  { name: '430', width: 430, height: 932, phone: true },
  { name: 'desktop', width: 1280, height: 800, phone: false },
];

const pages = PAGES.filter((p) => !only || p.name === only);
if (!pages.length) {
  console.error(`no page named "${only}"; the names are: ${PAGES.map((p) => p.name).join(', ')}`);
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const shots = [];
try {
  for (const size of SIZES) {
    for (const p of pages) {
      // A fresh browser profile per page, as a first visit: the site remembers a reader's language, so one shared profile
      // would show every page after /sw/ in Kiswahili.
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        deviceScaleFactor: size.phone ? 2 : 1,
        isMobile: size.phone,
        hasTouch: size.phone,
        reducedMotion: 'reduce',
        locale: 'en-GB',
      });
      const page = await context.newPage();
      const url = base + p.path;
      let note = '';
      try {
        // The live view keeps a connection open, so "no network for a while" may never come: load, then a short settle.
        await page.goto(url, { waitUntil: 'load', timeout: 45_000 });
        await page.waitForTimeout(2_500);
      } catch (e) {
        note = `did not finish loading: ${e instanceof Error ? e.message.split('\n')[0] : e}`;
      }
      const first = `${p.name}-${size.name}.png`;
      const whole = `${p.name}-${size.name}-whole.png`;
      await page.screenshot({ path: join(out, first) });
      // Sections drawn only near the screen (content-visibility: auto, to keep the page fast) come out blank in a
      // whole-page shot: draw everything for that one shot. The first-screen shot above is the page as a visitor sees it.
      await page.addStyleTag({ content: '*{content-visibility:visible!important}' }).catch(() => {});
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(out, whole), fullPage: true });
      shots.push({ page: p.name, url, size: size.name, first, whole, note });
      console.log(`${p.name} at ${size.name}${note ? ` — ${note}` : ''}`);
      await context.close();
    }
  }
} finally {
  await browser.close();
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rows = pages
  .map((p) => {
    const cells = shots
      .filter((s) => s.page === p.name)
      .map(
        (s) =>
          `<figure><figcaption>${esc(s.size === 'desktop' ? 'desktop window' : `${s.size} px wide`)}${s.note ? ` — ${esc(s.note)}` : ''}</figcaption>` +
          `<a href="${esc(s.first)}"><img src="${esc(s.first)}" alt="${esc(`${p.name}, first screen, ${s.size}`)}"></a>` +
          `<a href="${esc(s.whole)}">the whole page</a></figure>`,
      )
      .join('');
    return `<section><h2>${esc(p.name)} <small>${esc(base + p.path)}</small></h2><div class="row">${cells}</div></section>`;
  })
  .join('\n');
writeFileSync(
  join(out, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>Phone screenshots</title>
<style>body{font:15px/1.4 system-ui,sans-serif;margin:16px}h2 small{font-weight:400}.row{display:flex;gap:16px;align-items:flex-start;overflow-x:auto}
figure{margin:0}img{display:block;width:240px;border:1px solid;margin:4px 0}</style>
<h1>Phone screenshots</h1><p>${esc(base)} · ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC</p>
${rows}
`,
);
console.log(`\n${shots.length} screens in ${out} — open index.html there to see them side by side.`);
