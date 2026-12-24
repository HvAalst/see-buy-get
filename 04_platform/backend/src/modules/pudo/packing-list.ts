import { COUNTRY_CATALOGUE } from '../../foundation/countries/catalogue';
import { qrSvgGroup } from '../../foundation/label/qr';
import { escapeHtml } from '../../foundation/mail/mail.blocks';
import type { NoteParty } from './consignment-note.types';
import type { NoticeKey } from './notice-words/catalog';
import { NOTICE_LANGS, said, sayIn, type NoticeLang } from './notice-words/say';
import { KIND_ENGLISH, kindKey, loadingMetresOf, sizeInWords, type Marking, type PackageLine } from './packing';

/**
 * 2026-12-24 — THE PACKING LIST: what each package of a load is, holds, weighs and measures, on one sheet.
 *
 * The paper a business puts in the pouch on the first package, and the one a receiving dock ticks off: the note says how many packages
 * there are (box 7), this says which. Its lines are the ones the sender gave when booking, so nobody types them twice, and the numbers
 * beside them are the numbers on our labels ("Package 4 of 7"). NO PRICE STANDS ON IT, of the goods or of the carriage: it is read by the
 * receiver, the driver and whoever opens the pouch.
 *
 * In English, and beside it in the languages of the country it leaves and the one it goes to, as a note's boxes are.
 */
export interface PackingListInput {
  code: string;
  description: string;
  trackingUrl?: string;
  /** The sender's own order or reference number. */
  reference?: string;
  sender: NoteParty;
  consignee: NoteParty;
  from: string;
  to: string;
  lines: readonly PackageLine[];
  grossKg: number;
  volumeM3?: number;
  marking?: Marking;
  /** Where it leaves and where it goes to: their languages stand beside the English. */
  countries: readonly string[];
}

/** At most so many languages beside the English: a heading of four is no heading. */
const BESIDE = 2;

export function packingListPage(p: PackingListInput): string {
  const e = escapeHtml;
  const kg = (n: number) => `${n.toLocaleString('en', { maximumFractionDigits: 2 })} kg`;
  const spoken = p.countries.flatMap((c) => COUNTRY_CATALOGUE.find((x) => x.code === c)?.languages ?? []);
  const others = [...new Set(spoken)].filter((l): l is Exclude<NoticeLang, 'en'> => l !== 'en' && (NOTICE_LANGS as readonly string[]).includes(l)).slice(0, BESIDE);
  /** A word in English, and under it in the other languages. */
  const word = (key: NoticeKey) => `${e(sayIn('en', said(key)) ?? '')}${others.map((l) => `<span class="also" lang="${l}">${e(sayIn(l, said(key)) ?? '')}</span>`).join('')}`;
  const loadingMetres = loadingMetresOf(p.lines);
  const some = (f: (l: PackageLine) => unknown) => p.lines.some((l) => Boolean(f(l)));
  const [contents, sizes, marks] = [some((l) => l.contents), some((l) => sizeInWords(l)), some((l) => l.marks)];
  const packages = p.lines.reduce((sum, l) => sum + l.count, 0);

  let next = 1;
  const rows = p.lines.map((l) => {
    const first = next;
    next += l.count;
    return `<tr><td class="n">${first === next - 1 ? first : `${first}–${next - 1}`}</td><td class="n">${l.count}</td><td>${e(KIND_ENGLISH[l.kind])}${others.map((o) => `<span class="also" lang="${o}">${e(sayIn(o, said(kindKey(l.kind))) ?? '')}</span>`).join('')}</td>${contents ? `<td>${e(l.contents ?? p.description)}</td>` : ''}${marks ? `<td>${e(l.marks ?? '')}</td>` : ''}${sizes ? `<td>${e(sizeInWords(l))}</td>` : ''}<td class="n">${kg(l.weightKg)}</td><td class="n">${kg(l.count * l.weightKg)}</td></tr>`;
  });
  const blank = 1 + (contents ? 1 : 0) + (marks ? 1 : 0) + (sizes ? 1 : 0) + 1;
  const party = (key: NoticeKey, who: NoteParty, place: string) => `<div class="party"><h2>${word(key)}</h2><b>${e(who.name)}</b>${who.address ? `<br>${e(who.address)}` : ''}${who.country ? `<br>${e(who.country)}` : ''}${place && place !== who.address ? `<br><small>${e(place)}</small>` : ''}</div>`;
  const told = p.marking === 'labels' ? 'Each package carries our label with the number in the first column.' : p.marking === 'name' ? `Each package carries the receiver’s name: ${p.consignee.name}.` : p.marking === 'own' ? 'Each package carries the sender’s own label.' : '';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Packing list — ${e(p.code)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #e9ecef; color: #111; font: 10pt/1.4 system-ui, 'Segoe UI', Roboto, Arial, sans-serif; }
  .sheet { max-width: 182mm; margin: 6mm auto; padding: 10mm; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.2); }
  header { display: flex; gap: 6mm; align-items: flex-start; justify-content: space-between; border-bottom: 2px solid #111; padding-bottom: 4mm; }
  h1 { margin: 0; font-size: 17pt; line-height: 1.2; }
  h2 { margin: 0 0 1mm; font-size: 8.5pt; font-weight: 600; color: #444; }
  .also { display: block; font-size: 8pt; font-weight: 400; color: #555; }
  header svg { width: 22mm; height: 22mm; flex: none; }
  .parties { display: flex; flex-wrap: wrap; gap: 4mm 8mm; margin: 5mm 0; }
  .party { flex: 1 1 60mm; overflow-wrap: anywhere; }
  .wide { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 2mm 1.5mm; border-bottom: 1px solid #bbb; text-align: left; vertical-align: top; }
  th { font-size: 8.5pt; border-bottom: 1.5px solid #111; }
  td.n, th.n { text-align: right; white-space: nowrap; }
  tfoot td { font-weight: 700; border-bottom: 0; border-top: 1.5px solid #111; }
  tr { break-inside: avoid; }
  footer { margin-top: 5mm; font-size: 8.5pt; color: #444; }
  @media print { body { background: #fff; } .sheet { max-width: none; margin: 0; padding: 0; box-shadow: none; } }
</style></head><body><div class="sheet">
<header><div><h1>${word('packing.title')}</h1><p>${e(sayIn('en', said('packing.load')) ?? '')} <b>${e(p.code)}</b>${p.reference ? ` · ${e(p.reference)}` : ''}<br>${e(p.description)}</p></div>${p.trackingUrl ? `<svg viewBox="0 0 120 120" aria-label="Tracking code">${qrSvgGroup(p.trackingUrl, 0, 0, 120)}</svg>` : ''}</header>
<div class="parties">${party('cmr.box.sender', p.sender, p.from)}${party('cmr.box.consignee', p.consignee, p.to)}</div>
<div class="wide"><table>
<thead><tr><th class="n">No.</th><th class="n">${word('cmr.box.packages')}</th><th>${word('cmr.box.packing')}</th>${contents ? `<th>${word('packing.contents')}</th>` : ''}${marks ? `<th>${word('cmr.box.marks')}</th>` : ''}${sizes ? `<th>${word('packing.size')}</th>` : ''}<th class="n">${word('packing.one')}</th><th class="n">${word('cmr.box.gross')}</th></tr></thead>
<tbody>${rows.join('\n')}</tbody>
<tfoot><tr><td></td><td class="n">${packages}</td><td colspan="${blank}">${word('packing.total')}</td><td class="n">${kg(p.grossKg)}</td></tr></tfoot>
</table></div>
<footer>${[p.volumeM3 != null ? `${word('cmr.box.volume')} ${p.volumeM3} m³` : '', loadingMetres ? `${word('packing.loadingMetres')} ${loadingMetres} m` : ''].filter(Boolean).map((x) => `<div>${x}</div>`).join('')}${told ? `<div>${e(told)}</div>` : ''}<div>Made by the SeeBuyGet network from what the sender gave when booking this load. It travels with consignment note CMR-${e(p.code)}.</div></footer>
</div></body></html>`;
}
