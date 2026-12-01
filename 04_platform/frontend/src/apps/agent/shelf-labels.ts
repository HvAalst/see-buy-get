import type { Translate } from '../../shared/i18n';
import { triggerDownload } from '../../shared/download';
import { SHELF_COLORS, colourName, columnLetter } from '../../shared/shelfSlot';

/**
 * LABELS FOR THE SHELF ITSELF (2026-12-01 — the owner: "fix as recommended … keep robustness and UX for a global
 * community in mind").
 *
 * The app names a place "Green-3 · D3"; that only finds a parcel once the shelf on the wall carries the same letters,
 * colours and numbers. Until now the shop was told to write them by hand. This makes one sheet to cut up: a label for
 * each column (its letter, its colour as a band AND in words) and one for each row.
 *
 * Made for where it is used:
 *  - THE COLOUR IS ALSO WRITTEN, in the reader's language: most printers a shop can reach are black and white, and a grey
 *    band says nothing. The letter is what cannot be lost.
 *  - A SHOP WITH NO PRINTER saves the sheet as one file (plain HTML, a few kilobytes, nothing fetched from anywhere) and
 *    sends it to whoever prints for the street. It opens in any browser, with no signal.
 *  - Sizes are in millimetres, so a label is the same on any paper; nothing is cut by a page edge (`break-inside`).
 */

/** Each column's colour as ink: strong enough to tell apart on paper and across a room. */
export const SHELF_INK: Record<string, string> = {
  Red: '#d93a3f',
  Orange: '#ee8130',
  Amber: '#f0bd1f',
  Green: '#2f9e5b',
  Teal: '#1d9a94',
  Blue: '#2f6fdc',
  Indigo: '#4b46c8',
  Violet: '#8a45cf',
  Pink: '#d9488f',
  Brown: '#8a5a33',
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** The sheet, whole: one document that needs nothing else. */
export function shelfLabelsHtml(rows: number, cols: number, t: Translate, lang = 'en'): string {
  const columns = Array.from({ length: Math.min(cols, SHELF_COLORS.length) }, (_, c) => {
    const colour = SHELF_COLORS[c];
    return `<div class="col"><div class="band" style="background:${SHELF_INK[colour]}"></div><div class="letter">${columnLetter(c)}</div><div class="name">${esc(colourName(colour, t))}</div></div>`;
  }).join('');
  const rowLabels = Array.from({ length: rows }, (_, r) => `<div class="row"><div class="word">${esc(t('agent.shelf.labelsRow'))}</div><div class="num">${r + 1}</div></div>`).join('');
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(t('agent.shelf.labelsTitle'))}</title><style>
    @page { margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font: 12pt/1.4 system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Ethiopic', sans-serif; color: #14181f; margin: 0; padding: 4mm; }
    h1 { font-size: 16pt; margin: 0 0 2mm; }
    h2 { font-size: 12pt; margin: 6mm 0 2mm; }
    p { margin: 0 0 2mm; max-width: 170mm; }
    .set { display: flex; flex-wrap: wrap; gap: 3mm; }
    .col, .row { border: 0.3mm dashed #7c8594; border-radius: 2mm; text-align: center; break-inside: avoid; page-break-inside: avoid; overflow: hidden; background: #fff; }
    .col { width: 58mm; height: 42mm; }
    .band { height: 11mm; border-bottom: 0.3mm solid #14181f; }
    .letter { font-size: 44pt; font-weight: 800; line-height: 19mm; }
    .name { font-size: 15pt; font-weight: 700; line-height: 9mm; }
    .row { width: 30mm; height: 30mm; }
    .word { font-size: 9pt; line-height: 7mm; color: #4a5261; }
    .num { font-size: 40pt; font-weight: 800; line-height: 18mm; }
  </style></head><body>
    <h1>${esc(t('agent.shelf.labelsTitle'))}</h1>
    <p>${esc(t('agent.shelf.labelsHow'))}</p>
    <h2>${esc(t('agent.shelf.cols'))}</h2>
    <div class="set">${columns}</div>
    <h2>${esc(t('agent.shelf.rows'))}</h2>
    <div class="set">${rowLabels}</div>
  </body></html>`;
}

/**
 * Open the sheet and ask the device to print it. False where no window could be opened — the ordinary case on a phone
 * that blocks pop-ups — so the caller can say so and offer the file instead.
 */
export function printShelfLabels(html: string): boolean {
  const win = globalThis.open?.('', '_blank', 'width=800,height=1000');
  if (!win) return false;
  win.document.write(html);
  win.document.close();
  win.focus();
  // Printed after the document settles: calling straight away prints a blank page in some browsers.
  win.setTimeout(() => win.print(), 250);
  return true;
}

/** The sheet as a file, for a shop that prints somewhere else. */
export function saveShelfLabels(html: string): void {
  triggerDownload('shelf-labels.html', html, 'text/html;charset=utf-8');
}
