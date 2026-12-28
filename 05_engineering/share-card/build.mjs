// The picture a link to SeeBuyGet shows in a chat (1200 × 630): a parcel over a shop's counter, and a truck. English only, as before.
//   node 05_engineering/share-card/build.mjs   → 04_platform/frontend/src/apps/home/public/img/share-card-network.png
// The Send and Partner pages keep the older picture, about parcels alone (share-card.png). Under 300 KB, or WhatsApp shows none.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '04_platform', 'frontend');
const { chromium } = createRequire(path.join(FE, 'package.json'))('playwright');
const pub = path.join(FE, 'src/apps/home/public');
const font = (p) => `data:font/woff2;base64,${fs.readFileSync(path.join(FE, 'node_modules', p)).toString('base64')}`;
const tile = `data:image/svg+xml;base64,${fs.readFileSync(path.join(pub, 'img/brand-tile.svg')).toString('base64')}`;
const shop = fs.readFileSync(path.join(pub, 'img/landing/hero.svg'), 'utf8');
const truck = `<svg viewBox="0 0 320 130" fill="none" stroke="#000963" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
<path d="M12 116H308" stroke="#AFAFB0"/><rect x="36" y="22" width="164" height="76" rx="3" fill="#FFB98C"/><path d="M36 82H200"/>
<path d="M200 44h40l28 28v26h-68z" fill="#fff"/><path d="M212 54h23l18 18h-41z" fill="#AFAFB0" stroke="#AFAFB0"/>
<rect x="60" y="42" width="36" height="26" fill="#FB6200"/><path d="M78 42V68" stroke="#fff"/>
${[72, 108, 236].map((x) => `<circle cx="${x}" cy="102" r="14" fill="#fff"/><circle cx="${x}" cy="102" r="4" fill="#000963"/>`).join('')}</svg>`;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:B;src:url(${font('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2')});font-weight:200 800}
@font-face{font-family:I;src:url(${font('@fontsource/inter/files/inter-latin-500-normal.woff2')})}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#000963;color:#fff;overflow:hidden;font-family:B;font-weight:700}
.l{position:absolute;left:64px;top:123px;width:700px}.logo{display:flex;gap:18px;align-items:center;font-size:58px;line-height:68px}.logo img{width:68px;height:68px}
h1{font-size:60px;line-height:1.1;margin-top:44px}h1 b{color:#FB6200;display:block;margin-top:8px;font-weight:700}p{font:500 31px I;margin-top:38px}
.r{position:absolute;left:800px;top:64px;width:400px;height:502px;background:#fff;border-radius:40px 0 0 40px;border-bottom:40px solid #FB6200;padding:22px 26px;display:grid;align-content:center;gap:14px}
svg{display:block;width:100%;height:auto}</style>
<div class="l"><div class="logo"><img src="${tile}">seebuyget</div><h1>Send a parcel<br>or a full load<b>See the price<br>before it moves.</b></h1><p>Shop to shop &nbsp;<span style="color:#FB6200">·</span>&nbsp; Freight by road</p></div><div class="r">${shop}${truck}</div>`;
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(pub, 'img/share-card-network.png') });
} finally {
  await browser.close();
}
