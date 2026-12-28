// The A3 shop poster: the logo, a parcel's way from its label to its hand-over, and two QR codes (the Send app, the Shop
// app). One page per language, printed to PDF (vector, fonts embedded) and a PNG preview, and every QR code read back
// with the decoder the apps use before a file is written.
//   node 05_engineering/posters/shop-a3/build.mjs            → every language
//   node 05_engineering/posters/shop-a3/build.mjs am         → one
// Words are the apps' own where the apps have them (home.welcome.title, home.landing.step1–3, send.done.lede,
// home.landing.send, home.join.interest.kind.shop, home.landing.back.shop); the rest is written here.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..', '..');
const FE = path.join(ROOT, '04_platform', 'frontend');
const req = createRequire(path.join(FE, 'package.json'));
const esbuild = req('esbuild');
const { chromium } = req('playwright');

// The apps' own QR encoder (src/shared/qr.ts imports nothing), bundled for Node.
const qrJs = esbuild.buildSync({ entryPoints: [path.join(FE, 'src/shared/qr.ts')], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
const qrMod = { exports: {} };
new Function('module', 'exports', qrJs)(qrMod, qrMod.exports);
const { qrMatrix } = qrMod.exports;

// 2026-12-28 — the word "via=poster" tells a visit from the poster apart (04_platform/frontend/src/shared/visits.ts); the app takes it out of the address as it
// opens. The address printed beside the code stays short, and the codes on the posters printed before this go on working.
const SEND = 'https://seebuyget.com/send/?via=poster';
const SHOP = 'https://seebuyget.com/agent/?via=poster';

/** A QR code as one SVG path, 4 modules of quiet zone, level Q (a printed, handled thing). */
function qrSvg(text) {
  const m = qrMatrix(text, { ecc: 'Q' });
  const n = m.length + 8;
  let d = '';
  m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="${text}"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000963"/></svg>`;
}

const N = '#000963', O = '#FB6200', S = '#FFB98C', G = '#AFAFB0', W = '#FFFFFF';
// Five pictures on the brand's stage (160 × 120), no words in them.
const PICS = [
  // 1. A phone with the price.
  `<rect x="50" y="6" width="60" height="108" rx="11" fill="${N}"/><rect x="55" y="16" width="50" height="84" rx="4" fill="${W}"/>
   <rect x="66" y="26" width="28" height="22" rx="2" fill="${S}"/><rect x="77" y="26" width="6" height="22" fill="${O}"/>
   <rect x="62" y="58" width="36" height="13" rx="6.5" fill="${O}"/><rect x="62" y="78" width="36" height="5" rx="2.5" fill="${G}"/><rect x="62" y="88" width="24" height="5" rx="2.5" fill="${G}"/>
   <circle cx="80" cy="107" r="3" fill="${W}"/>`,
  // 2. The parcel on a shop's counter, under its awning.
  `${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${20 + i * 20}" y="14" width="20" height="18" fill="${i % 2 ? S : O}"/><circle cx="${30 + i * 20}" cy="32" r="10" fill="${i % 2 ? S : O}"/>`).join('')}
   <rect x="26" y="40" width="5" height="34" fill="${N}"/><rect x="129" y="40" width="5" height="34" fill="${N}"/>
   <rect x="62" y="46" width="36" height="28" rx="2" fill="${S}"/><rect x="77" y="46" width="6" height="28" fill="${O}"/>
   <rect x="20" y="74" width="120" height="38" rx="3" fill="${N}"/><rect x="20" y="74" width="120" height="6" fill="${G}"/>`,
  // 3. The bus on the road, the parcel on its roof rack.
  `<rect x="54" y="20" width="34" height="14" rx="2" fill="${S}"/><rect x="68" y="20" width="6" height="14" fill="${O}"/>
   <rect x="40" y="33" width="80" height="3" rx="1.5" fill="${G}"/>
   <rect x="16" y="36" width="128" height="56" rx="10" fill="${N}"/>
   ${[0, 1, 2, 3].map((i) => `<rect x="${24 + i * 24}" y="44" width="18" height="20" rx="3" fill="${W}"/>`).join('')}<rect x="122" y="44" width="16" height="36" rx="3" fill="${W}"/>
   <rect x="16" y="70" width="104" height="6" fill="${O}"/>
   <circle cx="42" cy="94" r="11" fill="${N}"/><circle cx="42" cy="94" r="5" fill="${G}"/><circle cx="118" cy="94" r="11" fill="${N}"/><circle cx="118" cy="94" r="5" fill="${G}"/>
   <rect x="6" y="108" width="148" height="4" rx="2" fill="${G}"/>`,
  // 4. The receiver's phone rings: it has arrived.
  `<rect x="50" y="6" width="60" height="108" rx="11" fill="${N}"/><rect x="55" y="16" width="50" height="84" rx="4" fill="${W}"/>
   <path d="M80 30c-11 0-17 8-17 19v12l-6 8h46l-6-8V49c0-11-6-19-17-19z" fill="${O}"/><circle cx="80" cy="75" r="5" fill="${O}"/>
   <circle cx="97" cy="31" r="9" fill="${N}"/><path d="M92.5 31l3 3 6-6" fill="none" stroke="${W}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
   <rect x="64" y="86" width="32" height="5" rx="2.5" fill="${G}"/><circle cx="80" cy="107" r="3" fill="${W}"/>`,
  // 5. The code, and the parcel handed over.
  `<rect x="22" y="10" width="116" height="38" rx="9" fill="${N}"/>
   ${[0, 1, 2, 3].map((i) => `<rect x="${36 + i * 23}" y="20" width="18" height="18" rx="4" fill="${W}"/>`).join('')}
   <rect x="48" y="60" width="64" height="48" rx="3" fill="${S}"/><rect x="77" y="60" width="6" height="48" fill="${O}"/>
   <circle cx="118" cy="64" r="13" fill="${O}"/><path d="M111.5 64l4.5 4.5 8.5-8.5" fill="none" stroke="${W}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,
];

// 3 again, where no bus carries parcels (the Netherlands): a delivery van, the parcel on its side.
const VAN = `<rect x="10" y="30" width="96" height="60" rx="6" fill="${N}"/>
   <rect x="102" y="46" width="46" height="44" rx="8" fill="${N}"/><path d="M110 52h22l10 16h-32z" fill="${W}"/>
   <rect x="42" y="40" width="30" height="24" rx="2" fill="${S}"/><rect x="54" y="40" width="6" height="24" fill="${O}"/>
   <rect x="10" y="72" width="138" height="6" fill="${O}"/>
   <circle cx="40" cy="94" r="11" fill="${N}"/><circle cx="40" cy="94" r="5" fill="${G}"/><circle cx="124" cy="94" r="11" fill="${N}"/><circle cx="124" cy="94" r="5" fill="${G}"/>
   <rect x="6" y="108" width="148" height="4" rx="2" fill="${G}"/>`;

const LANGS = {
  en: {
    lang: 'en', font: "'Inter'", display: "'Bricolage Grotesque'",
    title: 'Parcels, without an address',
    lede: 'Send it to a shop. Collect it from a shop. Pay at the counter.',
    steps: [
      ['See the price', 'In the Send app: the price first, then the receiver’s phone number.'],
      ['Drop it at a shop', 'Show your code and pay. The shop prints the label and sticks it on.'],
      ['On its way', 'By bus or driver, to the receiver’s shop.'],
      ['The receiver is told', 'In the SeeBuyGet app, on their own number, when it arrives.'],
      ['Collect with a code', 'The shop checks the code and hands the parcel over.'],
    ],
    send: 'Send a parcel', sendSub: 'The Send app',
    shop: 'I have a shop', shopSub: 'The Shop app',
    scan: 'Scan with your phone’s camera',
  },
  am: {
    lang: 'am', font: "'Noto Sans Ethiopic', 'Inter'", display: "'Noto Sans Ethiopic', 'Bricolage Grotesque'",
    title: 'ጥቅሎች፣ ያለ አድራሻ',
    lede: 'ወደ ሱቅ ይላኩት። ከሱቅ ይውሰዱት። በካውንተሩ ይክፈሉ።',
    steps: [
      ['ዋጋውን ይመልከቱ', 'በSend መተግበሪያ፦ መጀመሪያ ዋጋው፣ ከዚያ የተቀባዩ ስልክ ቁጥር።'],
      ['በሱቅ ያስረክቡት', 'ኮድዎን ያሳዩና ይክፈሉ። ሱቁም መለያውን አትሞ ይለጥፈዋል።'],
      ['በመንገድ ላይ', 'በአውቶቡስ ወይም በአሽከርካሪ፣ ወደ ተቀባዩ ሱቅ።'],
      ['ተቀባዩ ይነገረዋል', 'ሲደርስ፣ በራሱ ስልክ ቁጥር በSeeBuyGet መተግበሪያ።'],
      ['በኮድ ይውሰዱ', 'ሱቁ ኮዱን አረጋግጦ ጥቅሉን ያስረክባል።'],
    ],
    send: 'ጥቅል ይላኩ', sendSub: 'Send መተግበሪያ',
    shop: 'ሱቅ አለኝ', shopSub: 'Shop መተግበሪያ',
    scan: 'በስልክዎ ካሜራ ይቃኙ',
  },
  // 2026-12-22 — the Netherlands, where the first tests run: no bus (a driver carries it), and iDEAL beside the counter,
  // as the Send app offers it there (PayOnlineCard). "je", as the app says it.
  nl: {
    lang: 'nl', font: "'Inter'", display: "'Bricolage Grotesque'", pics: { 2: VAN },
    title: 'Pakketten, zonder adres',
    lede: 'Breng het naar een winkel. Haal het op bij een winkel. Betaal aan de balie of met iDEAL.',
    steps: [
      ['Zie de prijs', 'In de Send-app: eerst de prijs, dan het telefoonnummer van de ontvanger.'],
      ['Lever het in bij een winkel', 'Laat je code zien. De winkel print het label en plakt het erop.'],
      ['Onderweg', 'Met een chauffeur, naar de winkel van de ontvanger.'],
      ['De ontvanger krijgt bericht', 'In de SeeBuyGet-app, op het eigen nummer, zodra het er is.'],
      ['Haal het op met een code', 'De winkel controleert de code en geeft het pakket mee.'],
    ],
    send: 'Verstuur een pakket', sendSub: 'De Send-app',
    shop: 'Ik heb een winkel', shopSub: 'De Shop-app',
    scan: 'Scan met de camera van je telefoon',
  },
  sw: {
    lang: 'sw', font: "'Inter'", display: "'Bricolage Grotesque'",
    title: 'Vifurushi, bila anwani',
    lede: 'Kitume kupitia duka. Kichukue dukani. Lipa kaunta.',
    steps: [
      ['Ona bei', 'Kwenye programu ya Send: bei kwanza, kisha namba ya simu ya mpokeaji.'],
      ['Kiache dukani', 'Onyesha msimbo wako na ulipe. Duka linachapisha lebo na kuibandika.'],
      ['Kiko njiani', 'Kwa basi au dereva, hadi duka la mpokeaji.'],
      ['Mpokeaji anaarifiwa', 'Kwenye programu ya SeeBuyGet, kwa namba yake mwenyewe, kinapofika.'],
      ['Chukua kwa msimbo', 'Duka linakagua msimbo na kukabidhi kifurushi.'],
    ],
    send: 'Tuma kifurushi', sendSub: 'Programu ya Send',
    shop: 'Nina duka', shopSub: 'Programu ya Shop',
    scan: 'Changanua kwa kamera ya simu yako',
  },
  // Bricolage Grotesque has no Cyrillic letters, so Bulgarian headings are Inter throughout (no mixed letters).
  bg: {
    lang: 'bg', font: "'Inter'", display: "'Inter'",
    title: 'Пратки, без адрес',
    lede: 'Изпратете я през магазин. Получете я от магазин. Платете на гишето.',
    steps: [
      ['Вижте цената', 'В приложението Send: първо цената, после телефонният номер на получателя.'],
      ['Предайте я в магазин', 'Покажете кода си и платете. Магазинът отпечатва етикета и го залепя.'],
      ['На път', 'С автобус или шофьор, до магазина на получателя.'],
      ['Получателят е уведомен', 'В приложението SeeBuyGet, на собствения си номер, щом пратката пристигне.'],
      ['Получете с код', 'Магазинът проверява кода и предава пратката.'],
    ],
    send: 'Изпратете пратка', sendSub: 'Приложение Send',
    shop: 'Имам магазин', shopSub: 'Приложение Shop',
    scan: 'Сканирайте с камерата на телефона си',
  },
  // 2026-12-27 — French and Arabic: the apps' own words for a shop (point relais, محل), its counter and its label. "By bus or driver", as
  // in every country but the Netherlands. A hard space stands before a French colon.
  fr: {
    lang: 'fr', font: "'Inter'", display: "'Bricolage Grotesque'",
    title: 'Des colis, sans adresse',
    lede: 'Envoyez et retirez dans un point relais. Payez au comptoir.',
    steps: [
      ['Voyez le prix', 'Dans l’application Send\u00a0: d’abord le prix, puis le numéro de téléphone du destinataire.'],
      ['Déposez-le dans un point relais', 'Montrez votre code et payez. Le point relais imprime l’étiquette et la colle.'],
      ['En route', 'En bus ou avec un chauffeur, jusqu’au point relais du destinataire.'],
      ['Le destinataire est prévenu', 'Dans l’application SeeBuyGet, sur son propre numéro, dès que le colis arrive.'],
      ['Retirez-le avec un code', 'Le point relais vérifie le code et remet le colis.'],
    ],
    send: 'Envoyer un colis', sendSub: 'Application Send',
    shop: 'J’ai un point relais', shopSub: 'Application Shop',
    scan: 'Scannez avec l’appareil photo de votre téléphone',
  },
  // Read from right to left: the number stands at the right, the picture beside it. The digits are 0–9, as on a label and a code.
  ar: {
    lang: 'ar', dir: 'rtl', font: "'Noto Sans Arabic', 'Inter'", display: "'Noto Sans Arabic', 'Bricolage Grotesque'",
    title: 'طرود بلا عنوان',
    lede: 'أرسله عبر محل. استلمه من محل. ادفع عند الكاونتر.',
    steps: [
      ['اطّلع على السعر', 'في تطبيق Send: السعر أولًا، ثم رقم هاتف المستلم.'],
      ['سلّمه في محل', 'أظهر رمزك وادفع. يطبع المحل بطاقة الشحن ويلصقها.'],
      ['في الطريق', 'بالحافلة أو مع سائق، إلى محل المستلم.'],
      ['يُبلَّغ المستلم', 'في تطبيق SeeBuyGet، على رقمه هو، عند وصول الطرد.'],
      ['استلمه برمز', 'يتحقق المحل من الرمز ويسلّم الطرد.'],
    ],
    send: 'أرسل طردًا', sendSub: 'تطبيق Send',
    shop: 'لدي محل', shopSub: 'تطبيق Shop',
    scan: 'امسح الرمز بكاميرا هاتفك',
  },
};
/** Letters taller than Latin ones: the sizes the Amharic poster was set in hold for Arabic too. */
const TALL = ['am', 'ar'];

const fontUrl = (p) => pathToFileURL(path.join(FE, 'node_modules', p)).href;
const logo = fs.readFileSync(path.join(ROOT, 'brand/svg/logo-horizontal.svg'), 'utf8').replace(/<\?xml[^>]*>/, '');

function page(w) {
  return `<!doctype html><html lang="${w.lang}"${w.dir ? ` dir="${w.dir}"` : ''}><head><meta charset="utf-8"><title>SeeBuyGet shop poster (${w.lang})</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@500;700;800&family=Noto+Sans+Ethiopic:wght@500;700;800&display=block">
<style>
@font-face { font-family: 'Bricolage Grotesque'; src: url('${fontUrl('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2')}') format('woff2'); font-weight: 200 800; }
@font-face { font-family: 'Inter'; src: url('${fontUrl('@fontsource/inter/files/inter-latin-500-normal.woff2')}') format('woff2'); font-weight: 500; }
@font-face { font-family: 'Inter'; src: url('${fontUrl('@fontsource/inter/files/inter-latin-700-normal.woff2')}') format('woff2'); font-weight: 700; }
@font-face { font-family: 'Inter'; src: url('${fontUrl('@fontsource/inter/files/inter-cyrillic-500-normal.woff2')}') format('woff2'); font-weight: 500; unicode-range: U+0400-04FF; }
@font-face { font-family: 'Inter'; src: url('${fontUrl('@fontsource/inter/files/inter-cyrillic-700-normal.woff2')}') format('woff2'); font-weight: 700; unicode-range: U+0400-04FF; }
@font-face { font-family: 'Inter'; src: url('${fontUrl('@fontsource/inter/files/inter-cyrillic-700-normal.woff2')}') format('woff2'); font-weight: 800; unicode-range: U+0400-04FF; }
@page { size: 297mm 420mm; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; }
body { font-family: ${w.font}; color: ${N}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { width: 297mm; height: 420mm; padding: 16mm 18mm 14mm; display: grid; grid-template-rows: auto auto 1fr auto; gap: 7mm; overflow: hidden; background: #fff; }
.logo svg { height: 26mm; width: auto; display: block; }
h1 { font-family: ${w.display}; font-weight: 800; font-size: ${TALL.includes(w.lang) ? 50 : 60}pt; line-height: ${w.lang === 'ar' ? 1.3 : 1.06}; letter-spacing: ${TALL.includes(w.lang) ? 0 : '-0.015em'}; margin: 0; }
.lede { font-size: ${TALL.includes(w.lang) ? 23 : 21}pt; font-weight: 500; margin: 3mm 0 0; color: ${N}; }
.steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-rows: repeat(5, 1fr); gap: 3.2mm; }
.step { display: grid; grid-template-columns: 15mm 44mm 1fr; align-items: center; gap: 6mm; border-radius: 6mm; padding-block: 2.5mm; padding-inline: 4mm 7mm; background: #fff3ea; }
.num { width: 15mm; height: 15mm; border-radius: 50%; background: ${O}; color: #fff; font: 800 24pt 'Bricolage Grotesque', sans-serif; display: grid; place-items: center; }
.pic { width: 44mm; height: 33mm; }
.st { font-family: ${w.display}; font-weight: 800; font-size: ${TALL.includes(w.lang) ? 25 : 28}pt; line-height: ${w.lang === 'ar' ? 1.35 : 1.1}; margin: 0; }
.sd { font-size: ${TALL.includes(w.lang) ? 19 : 16.5}pt; font-weight: 500; line-height: 1.35; margin: 1.6mm 0 0; }
.codes { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; }
.code { border: 0.8mm solid ${N}; border-radius: 6mm; padding: 6mm; display: grid; grid-template-columns: 52mm 1fr; gap: 6mm; align-items: center; }
.qr { width: 52mm; height: 52mm; display: block; }
.ct { font-family: ${w.display}; font-weight: 800; font-size: ${TALL.includes(w.lang) ? 23 : 26}pt; line-height: ${w.lang === 'ar' ? 1.35 : 1.1}; margin: 0; }
.cs { font-size: 15pt; font-weight: 700; margin: 2mm 0 0; }
.url { font-family: 'Inter', sans-serif; font-size: 12.5pt; font-weight: 500; margin: 4mm 0 0; overflow-wrap: anywhere; }
.scan { font-size: ${TALL.includes(w.lang) ? 14.5 : 13}pt; font-weight: 500; margin: 3mm 0 0; color: ${N}; }
</style></head><body><main class="sheet">
<div class="logo">${logo}</div>
<header><h1>${w.title}</h1><p class="lede">${w.lede}</p></header>
<ol class="steps">${w.steps.map(([t, d], i) => `<li class="step"><span class="num">${i + 1}</span><svg class="pic" viewBox="0 0 160 120" aria-hidden="true">${w.pics?.[i] ?? PICS[i]}</svg><div><p class="st">${t}</p><p class="sd">${d}</p></div></li>`).join('')}</ol>
<section class="codes">
  <div class="code">${qrSvg(SEND)}<div><p class="ct">${w.send}</p><p class="cs">${w.sendSub}</p><p class="url">seebuyget.com/send</p><p class="scan">${w.scan}</p></div></div>
  <div class="code">${qrSvg(SHOP)}<div><p class="ct">${w.shop}</p><p class="cs">${w.shopSub}</p><p class="url">seebuyget.com/agent</p><p class="scan">${w.scan}</p></div></div>
</section>
</main></body></html>`;
}

const which = process.argv.slice(2).filter((a) => LANGS[a]);
const zxing = path.join(FE, 'node_modules/@zxing/library/umd/index.min.js');
const browser = await chromium.launch();
try {
  for (const id of which.length ? which : Object.keys(LANGS)) {
    const w = LANGS[id];
    const html = path.join(os.tmpdir(), `sbg-shop-poster-${id}.html`);
    fs.writeFileSync(html, page(w));
    const p = await browser.newPage({ viewport: { width: 1123, height: 1587 }, deviceScaleFactor: 2 });
    await p.goto(pathToFileURL(html).href);
    await p.evaluate(() => document.fonts.ready);
    // Nothing spills out of the sheet: every block ends inside it, at both sides (Arabic runs off at the left).
    const spill = await p.evaluate(() => { const s = document.querySelector('.sheet').getBoundingClientRect(); return [...document.querySelectorAll('.sheet *')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > s.bottom + 0.5 || r.right > s.right + 0.5 || r.left < s.left - 0.5; }).map((e) => e.className || e.tagName).slice(0, 5); });
    if (spill.length) throw new Error(`${id}: runs off the sheet: ${spill.join(', ')}`);
    // Each QR code read back, as drawn, with the decoder the apps use.
    await p.addScriptTag({ path: zxing });
    const read = await p.evaluate(async () => {
      const out = [];
      for (const svg of document.querySelectorAll('svg.qr')) {
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
        await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 600;
        const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 600, 600);
        const data = g.getImageData(0, 0, 600, 600).data;
        const lum = new Uint8ClampedArray(600 * 600);
        for (let i = 0; i < lum.length; i++) lum[i] = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000;
        const src = new ZXing.RGBLuminanceSource(lum, 600, 600);
        out.push(new ZXing.QRCodeReader().decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(src))).getText());
      }
      return out;
    });
    if (read[0] !== SEND || read[1] !== SHOP) throw new Error(`${id}: a QR code reads ${JSON.stringify(read)}`);
    await p.pdf({ path: path.join(HERE, `seebuyget-shop-poster-a3-${id}.pdf`), width: '297mm', height: '420mm', printBackground: true, preferCSSPageSize: true });
    await p.locator('.sheet').screenshot({ path: path.join(HERE, `seebuyget-shop-poster-a3-${id}.png`) });
    await p.close();
    console.log(`${id}: ok — QR codes read ${read.join(' and ')}`);
  }
} finally {
  await browser.close();
}
