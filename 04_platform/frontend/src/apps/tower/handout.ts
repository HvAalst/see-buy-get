import { triggerDownload } from '../../shared/download';
import { LOCALE_ENDONYMS, type Locale } from '../../shared/i18n/locales';
import { PALETTE } from '../../shared/palette';
import type { CheckView } from './training';

/**
 * 2026-12-14 (training, slice 2, part 2) — A LESSON'S HAND-OUT, TO PRINT: one sheet per lesson and language, for a shop's
 * wall or a new person's first day, kept in Files › Training as a PDF ("Save as PDF" when printing; no PDF library).
 *
 * Made for where it is read:
 *  - IN THE LESSON'S OWN WORDS ALONE: its title, what it is about, the lesson page by page (what to know, what to do, what
 *    to remember), and each situation with the choice to make, what happens then and the rule. No word of the console's, so a hand-out in Amharic is Amharic from top to bottom, whatever language
 *    the console is read in. The choice to make is marked by a tick AND stands apart, never by colour alone.
 *  - NEVER THE TEST: its questions and their answers stay on the server and in To check.
 *  - One document that needs nothing else (no font, picture or script fetched), sizes in millimetres, nothing cut by a page
 *    edge; a browser that blocks a new window gets it as a file.
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** The sheet, whole. */
export function handoutHtml(view: Pick<CheckView, 'module' | 'lang' | 'summary' | 'pages' | 'scenes'>): string {
  const m = view.module;
  const lang = LOCALE_ENDONYMS[view.lang as Locale] ?? view.lang;
  // 2026-12-14 — the lesson itself first, page by page; the app's names of buttons stay in their quotes and are set in bold.
  const pages = view.pages
    .map(
      (p) =>
        `<section class="page"><h2>${esc(p.title)}</h2><p>${esc(p.body)}</p>${
          p.steps?.length ? `<ol>${p.steps.map((st) => `<li>${esc(st).replace(/“([^”]+)”/g, '“<b>$1</b>”').replace(/„([^“]+)“/g, '„<b>$1</b>“')}</li>`).join('')}</ol>` : ''
        }<p class="rule">${esc(p.remember)}</p></section>`,
    )
    .join('');
  const scenes = view.scenes
    .map((s, i) => {
      const best = s.options.find((o) => o.right);
      return `<section class="scene"><h2><span class="n">${i + 1}</span> ${esc(s.ask)}</h2>${
        best ? `<p class="best"><span class="tick" aria-hidden="true">&#10003;</span> <b>${esc(best.say)}</b>${best.then ? `<br><span class="then">${esc(best.then)}</span>` : ''}</p>` : ''
      }<p class="rule">${esc(s.why)}</p></section>`;
    })
    .join('');
  return `<!doctype html><html lang="${esc(view.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(m.title)}</title><style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font: 11.5pt/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Ethiopic', sans-serif; color: ${PALETTE.tx}; margin: 0; padding: 4mm; max-width: 182mm; }
    header { border-bottom: 0.6mm solid ${PALETTE.navy}; padding-bottom: 3mm; margin-bottom: 5mm; }
    .brand { font-weight: 800; letter-spacing: 0.02em; color: ${PALETTE.navy}; font-size: 10pt; }
    h1 { font-size: 18pt; margin: 1mm 0 2mm; }
    .lede { margin: 0; color: ${PALETTE.tx2}; }
    .scene { border: 0.3mm solid ${PALETTE.bd}; border-radius: 2mm; padding: 3mm 4mm; margin: 0 0 4mm; break-inside: avoid; page-break-inside: avoid; }
    h2 { font-size: 12pt; margin: 0 0 2mm; font-weight: 600; }
    .n { display: inline-block; min-width: 6mm; font-weight: 800; color: ${PALETTE.navy}; }
    .best { margin: 0 0 2mm; padding-left: 6mm; text-indent: -6mm; }
    .tick { display: inline-block; width: 5mm; text-indent: 0; font-weight: 800; color: ${PALETTE.ok}; }
    .then { color: ${PALETTE.tx2}; font-style: italic; }
    .page { margin: 0 0 4mm; break-inside: avoid; page-break-inside: avoid; }
    .page p { margin: 0 0 2mm; }
    .page ol { margin: 0 0 2mm; padding-left: 6mm; }
    .rule { margin: 0; padding: 2mm 3mm; border-left: 1.2mm solid ${PALETTE.navy}; }
    footer { margin-top: 6mm; font-size: 9pt; color: ${PALETTE.tx3}; }
  </style></head><body>
    <header><div class="brand">SeeBuyGet</div><h1>${esc(m.title)}</h1><p class="lede">${esc(view.summary)}</p></header>
    ${pages}
    ${scenes}
    <footer>${esc(m.title)} · v${m.version} · ${esc(lang)}</footer>
  </body></html>`;
}

/** The file's name: the lesson, its version and its language, so versions and languages sit apart in Files › Training. */
export function handoutName(view: Pick<CheckView, 'module' | 'lang'>): string {
  return `${view.module.id.replace(/[^a-z0-9.-]/gi, '-')}-v${view.module.version}-${view.lang}.html`;
}

/**
 * Open the sheet and ask the browser to print it; "Save as PDF" makes the file for Files › Training. False where no window
 * could be opened (a blocked pop-up): the sheet is then saved as a file instead, which prints the same.
 */
export function printHandout(view: Pick<CheckView, 'module' | 'lang' | 'summary' | 'pages' | 'scenes'>): boolean {
  const html = handoutHtml(view);
  const win = globalThis.open?.('', '_blank', 'width=820,height=1000');
  if (!win) {
    triggerDownload(handoutName(view), html, 'text/html;charset=utf-8');
    return false;
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  // Printed after the document settles: calling straight away prints a blank page in some browsers.
  win.setTimeout(() => win.print(), 250);
  return true;
}
