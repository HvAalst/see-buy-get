import { COUNTRY_CATALOGUE } from '../../foundation/countries/catalogue';
import { gsinHumanReadable } from '../../foundation/gs1/gs1';
import { qrSvgGroup } from '../../foundation/label/qr';
import { helpUrl } from '../../foundation/mail/mail.templates';
import { ConsignmentNote, NoteConfirmation, NoteParty } from './consignment-note.types';
import { COPY_CHECK_CAPTION, copyCheckLink, copyCheckQr, fingerprintInFours } from './copy-check';
import { noteFingerprint } from './note-archive.types';
import type { NoticeKey } from './notice-words/catalog';
import { NOTICE_LANGS, said, sayIn, type NoticeLang, type NoticeWords } from './notice-words/say';
import { retentionFor, retentionWords } from './retention';

/**
 * THE CONSIGNMENT NOTE ON ONE A4 PAGE (the owner, 2026-12-23: "An actual cmr fits on one page").
 *
 * Laid out as the printed CMR form is, so a customs officer finds each box where they look for it: the sender, the consignee and
 * the two places down the left (1 to 5); the title, the carriers and the carrier's reservations down the right (16 to 18); the
 * goods across the page, a column to each of 6 to 12; the instructions, the payment and the agreements under them; and the three
 * signatures side by side at the foot (22, 23, 24).
 *
 * ONE PAGE, AND NOTHING LOST. A box is as tall as what is in it, and what is left of the page is shared out. A note with much to
 * say is set a size smaller; where a load has more to say than a page holds even so (twenty seals, a long list of papers), the
 * last lines of the longest boxes go to a second page, under their own box number, and the box says so. A line is never cut
 * short: it is on the first page whole, or on the second whole.
 *
 * On a phone the same boxes stand one under the other, in the order of the form.
 *
 * THE LABELS IN OTHER LANGUAGES (the owner, 2026-12-23: "Add the languages but keep them optionally to be selected by the user").
 * The page carries its title and the name of every box in each language the apps speak, all but English put away: a tick before
 * the page shows one beside the English, and it prints so. No script and no asking the server: it works in the apps' slide-up,
 * from a shared link, in a note saved as a file, and in the copy a driver's phone keeps for where there is no signal. The
 * languages of the country it leaves and the country it goes to stand first. What is IN the boxes stays as it was written.
 */
export function consignmentNotePage(n: ConsignmentNote): string {
  const sha = noteFingerprint(n);
  const label = labelsOf(n);
  const boxes = boxesOf(n, label);
  const goods = goodsCells(n.goods);
  const { size, besideSize, more } = keepToOnePage(boxes, goods, label);
  const went = (key: BoxKey) => more.some((m) => m.key === key);
  const box = (key: BoxKey, cls = '') => {
    const b = boxes[key];
    const pointer = went(key) ? `<div class="more">${b.lines.length ? 'More of this box' : 'This box'} is on page 2</div>` : '';
    return `<div class="box${cls}">${head(b.no, b.label)}<div class="box__b">${printed(b.lines)}${pointer}</div>${b.foot ?? ''}</div>`;
  };
  /** A box the form has no place for (seals, positions): there only when there is something in it. */
  const across = (key: BoxKey) => (boxes[key].lines.length || went(key) ? box(key) : '');
  const qr = n.trackingUrl ? `<div class="qr"><svg viewBox="0 0 120 120" aria-label="Tracking code">${qrSvgGroup(n.trackingUrl, 0, 0, 120)}</svg><span>Follow this load</span></div>` : '';
  const ref = `Load ${e(n.code)}${n.trackingKey ? ` · Tracking ${e(n.trackingKey)}` : ''}${n.gsin ? ` · Shipment GSIN ${e(gsinHumanReadable(n.gsin))}` : ''}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(n.number)} — ${e(n.title)}</title>
<style>
  .sheet { --type: ${size}pt; } .in:checked ~ .sheet { --type: ${besideSize}pt; }${STYLE}</style></head><body>
<p class="pick">Box names also in:</p>${languagesFor(n).map((l) => `<input class="in pick" type="checkbox" id="in-${l}"><label class="pick" for="in-${l}" lang="${l}">${LANGUAGE_ITSELF[l]}</label>`).join('')}
<div class="sheet">
<div class="form">
  <div class="pair">
    <div class="stack">${box('sender')}${box('consignee')}${box('delivery')}${box('takingOver')}${box('documents')}</div>
    <div class="stack">
      <div class="box title">
        <div><h1>${e(n.title)}</h1><p class="also">${beside(label(n.kind === 'national' ? 'cmr.title.national' : 'cmr.title.international'), '')}</p><p class="law">${e(lawStatement(n))}</p></div>
        <div class="title__n"><b class="num">${e(n.number)}</b>${qr}</div>
        <p class="ref">${ref} · <span class="status">${e(n.status.replace('_', ' '))}</span>${more.length ? ' · Continued on page 2' : ''}</p>
        <p class="ref paper">Original for: ☐ the sender &nbsp; ☐ the goods &nbsp; ☐ the carrier</p>
      </div>
      ${box('carrier')}${box('successive')}${box('reservations')}
    </div>
  </div>
  <div class="goods">${COLUMNS.map((c, i) => `<div class="cell">${head(c.no, label(c.key))}<div>${goods[i].map((l) => l.html).join('<br>')}</div></div>`).join('')}</div>
  ${across('marks')}${across('seals')}${across('gpsWatch')}
  <div class="pair">
    <div class="stack">${box('instructions')}${box('payment')}${box('established')}</div>
    <div class="stack">${box('agreements')}${box('paidBy')}${box('cod')}</div>
  </div>
  <div class="signs">${box('signSender', ' sign')}${box('signCarrier', ' sign')}${box('signConsignee', ' sign')}</div>
</div>
<footer><span>Issued by the SeeBuyGet network from its records of this load. Every box is filled from a recorded act; a box that says it is not recorded is not recorded.<br>${e(electronicLine(n))}<br>How this electronic note is made out, kept intact, read, confirmed at delivery, added to and replaced by paper: ${e(helpUrl('electronic-note'))}<br>Box numbers as on the classic CMR form; the IRU’s 2007 model numbers them differently.<br>${e(retentionWords(retentionFor({ finishedAt: n.delivery.at, hasClaim: Boolean(n.claim) })))}</span><span class="check"><span class="check__code">${copyCheckQr(sha, 100)}${e(COPY_CHECK_CAPTION)}</span><span>${e(n.number)}<br><span class="fp4">${e(fingerprintInFours(sha))}</span><br><span class="fp">Check this copy: ${e(copyCheckLink(sha))}</span></span></span></footer>
</div>${more.length ? secondPage(n, sha, boxes, more) : ''}</body></html>`;
}

/** The second page, where there is one: the lines that did not fit, each under its own box, on a page that says which note it is of. */
function secondPage(n: ConsignmentNote, sha: string, boxes: Boxes, more: More[]): string {
  return `
<div class="sheet second">
<p><b class="num">${e(n.number)}</b> · Page 2 · what did not fit on page 1, box by box</p>
<div class="form">${more.map((m) => `<div class="box">${head(boxes[m.key].no, boxes[m.key].label)}<div class="box__b">${printed(m.lines)}</div></div>`).join('')}</div>
<p class="law">Part of the note with the fingerprint <span class="fp4">${e(fingerprintInFours(sha))}</span></p>
</div>`;
}

/* ------------------------------------------------------------------ its labels, in each language -- */

type OtherLang = Exclude<NoticeLang, 'en'>;
/** A label: its English, and every other language's word for it. */
type Label = Record<NoticeLang, string>;

/** A language by its own name for itself, as its reader looks for it. */
const LANGUAGE_ITSELF: Record<OtherLang, string> = { sw: 'Kiswahili', nl: 'Nederlands', am: 'አማርኛ', bg: 'Български', fr: 'Français', ar: 'العربية' };
const OTHERS = NOTICE_LANGS.filter((l): l is OtherLang => l !== 'en');

/** The two countries of the carriage, by their code: a note names its countries in words. */
const countriesOf = (n: ConsignmentNote) => [n.takingOver.country, n.delivery.country].map((name) => COUNTRY_CATALOGUE.find((c) => c.name === name)).filter((c) => c !== undefined);

/** The languages a note may be read in beside English: those of the country it leaves and the one it goes to first. */
function languagesFor(n: ConsignmentNote): OtherLang[] {
  const spoken = countriesOf(n).flatMap((c) => c.languages);
  return [...new Set([...spoken.filter((l): l is OtherLang => (OTHERS as string[]).includes(l)), ...OTHERS])];
}

/**
 * A country's own words for these labels, where its staff put a phrase in better words on the Languages screen. Handed in by
 * the service that keeps them (ReaderLanguageService), as the refusals' are: this page is drawn where nothing is injected.
 */
let countryWords: (lang: NoticeLang, country: string) => NoticeWords | undefined = () => undefined;
export function useNoteWords(words: typeof countryWords): void {
  countryWords = words;
}

function labelsOf(n: ConsignmentNote): (key: NoticeKey) => Label {
  const own = Object.fromEntries(OTHERS.map((l) => [l, countriesOf(n).map((c) => (c.languages.includes(l) ? countryWords(l, c.code) : undefined)).find(Boolean)]));
  return (key) => Object.fromEntries(NOTICE_LANGS.map((l) => [l, sayIn(l, said(key), own[l]) ?? ''])) as Label;
}

/** A label's other languages, each put away until its tick is on. `before`: what stands between it and the word before it. */
const beside = (label: Label, before = ' / ') => OTHERS.map((l) => `<span class="l l-${l}">${before}<bdi lang="${l}">${e(label[l])}</bdi></span>`).join(before ? '' : ' ');

/** A box's heading: its number on the form, where it has one, and what it is, in English and in the languages ticked. */
const head = (no: string, label: Label) => `<div class="box__h">${no ? `<span class="no">${no}</span>` : ''}${e(label.en)}${beside(label)}</div>`;

/* ------------------------------------------------------------------ what stands in each box -- */

/** One line of a box: as it is printed, and its plain text, by which the room it takes is reckoned. */
interface Line {
  html: string;
  text: string;
}
type BoxKey =
  | 'sender'
  | 'consignee'
  | 'delivery'
  | 'takingOver'
  | 'documents'
  | 'carrier'
  | 'successive'
  | 'reservations'
  | 'marks'
  | 'seals'
  | 'gpsWatch'
  | 'instructions'
  | 'payment'
  | 'established'
  | 'agreements'
  | 'paidBy'
  | 'cod'
  | 'signSender'
  | 'signCarrier'
  | 'signConsignee';
interface Box {
  no: string;
  label: Label;
  lines: Line[];
  /** How many of its first lines never leave the first page: who it is, and that they signed. */
  stay: number;
  foot?: string;
}
type Boxes = Record<BoxKey, Box>;

const e = escapeHtml;
const plain = (text: string): Line => ({ text, html: e(text) });
const bold = (text: string): Line => ({ text, html: `<b>${e(text)}</b>` });
const small = (text: string): Line => ({ text, html: `<span class="how">${e(text)}</span>` });
const empty = (text: string): Line => ({ text, html: `<span class="empty">${e(text)}</span>` });
const orNone = (xs: string[]): Line[] => (xs.length ? xs.map(plain) : [empty('None')]);
const printed = (lines: Line[]) => lines.map((l) => `<div>${l.html}</div>`).join('');

function boxesOf(n: ConsignmentNote, label: (key: NoticeKey) => Label): Boxes {
  const c = n.confirmations;
  const cancelledLine = n.cancelled ? `Cancelled by the ${n.cancelled.by} ${noteTime(n.cancelled.at)} — ${n.cancelled.reason}` : '';
  // Box 24 before delivery: every failed attempt, then the honest gap. After: the confirmation, then the claim.
  const notReceived = n.cancelled ? cancelledLine : n.refused ? n.refused.line : n.attempts.length ? `Not yet delivered — ${n.attempts.length} attempt(s), see box 18` : 'Not yet delivered';
  const received = c.consignee ? [...confirmed(c.consignee), ...(n.refused ? [bold(n.refused.line)] : [])] : [empty(notReceived)];
  const claim = n.claim ? [bold(n.claim.line), n.claim.decision ? plain(n.claim.decision) : empty('Not yet decided')] : [];
  // The driver and the vehicle belong to whoever carried it: under box 17 when that is a successive carrier.
  const carried = n.successive?.length ? ['Contracted with the sender; carried by the carrier in box 17'] : carriedBy(n.carrier);
  /** Lines that may go to the second page: all but the first of them, so a box of the form is never found empty. */
  const list = (no: string, key: NoticeKey, lines: Line[], stay = 1): Box => ({ no, label: label(key), lines, stay });
  const fixed = (no: string, key: NoticeKey, lines: Line[]): Box => ({ no, label: label(key), lines, stay: lines.length });
  /** Who signed, when and how — and what they found, in box 24: a reservation is never left to the second page. */
  const signed = (no: string, key: NoticeKey, lines: Line[], found = 0): Box => ({ no, label: label(key), lines, stay: 3 + found, foot: HAND });
  return {
    sender: fixed('1', 'cmr.box.sender', [...party(n.sender), ...(n.agent ? [small(`Booked by ${n.agent.name} as agent for the sender`)] : [])]),
    consignee: fixed('2', 'cmr.box.consignee', party(n.consignee)),
    delivery: fixed('3', 'cmr.box.delivery', [
      bold(n.delivery.place),
      ...onOneLine(n.delivery.country, n.delivery.gln && `GLN ${n.delivery.gln}`, n.delivery.at && `Delivered ${noteTime(n.delivery.at)}`),
      ...(n.delivery.position ? [small(n.delivery.position)] : []),
    ]),
    takingOver: fixed('4', 'cmr.box.takingOver', [
      bold(n.takingOver.place),
      ...onOneLine(n.takingOver.country, n.takingOver.at && noteTime(n.takingOver.at)),
      ...(n.takingOver.at ? [] : [empty('Not yet taken over')]),
      ...(n.takingOver.position ? [small(n.takingOver.position)] : []),
    ]),
    documents: list('5', 'cmr.box.documents', orNone(n.documents)),
    carrier: fixed('16', 'cmr.box.carrier', [...party(n.carrier), ...(n.carrier?.cover ? [plain(n.carrier.cover)] : []), ...carried.map(plain)]),
    successive: list(
      '17',
      'cmr.box.successive',
      n.successive?.length
        ? n.successive.flatMap((s) => [
            ...party(s),
            ...[...carriedBy(s), s.takenOverAt ? `Took the goods over ${noteTime(s.takenOverAt)}` : 'Has not yet taken the goods over', s.via ? `Passed on by ${s.via}` : '', s.cover ?? ''].filter(Boolean).map(plain),
          ])
        : [empty('None')],
      5,
    ),
    reservations: list('18', 'cmr.box.reservations', orNone(n.reservations)),
    marks: list('6', 'cmr.box.marks', marksBelow(n.goods).map(plain), 0),
    seals: list('', 'cmr.box.seals', (n.seals ?? []).map(plain), 0),
    gpsWatch: list('', 'cmr.box.gpsWatch', (n.gpsWatch ?? []).map(plain), 0),
    instructions: list('13', 'cmr.box.instructions', orNone(n.instructions)),
    payment: fixed('14', 'cmr.box.payment', [plain(n.carriage.paidBy === 'sender' ? 'Carriage paid' : n.carriage.paidBy === 'between-parties' ? 'Carriage settled between the parties' : 'Not yet agreed')]),
    established: fixed('21', 'cmr.box.established', onOneLine(n.established.place, noteTime(n.established.at))),
    agreements: list('19', 'cmr.box.agreements', [
      ...(n.agreements ?? []).map(plain),
      ...(n.kind === 'national' ? [plain('Carried under the network’s terms; this note stands as the consignment note where no national form applies.')] : n.agreements?.length ? [] : [empty('None')]),
    ]),
    paidBy: fixed('20', 'cmr.box.paidBy', [...(n.carriage.amount != null ? [bold(`${n.carriage.amount} ${n.carriage.currency ?? ''}`)] : []), plain(n.carriage.note)]),
    cod: fixed('15', 'cmr.box.cod', [empty('None — the network never collects cash on delivery')]),
    signSender: signed('22', 'cmr.box.signSender', confirmed(c.sender)),
    signCarrier: signed('23', 'cmr.box.signCarrier', c.carrier ? confirmed(c.carrier) : [empty(n.cancelled ? 'Never taken over — the load was cancelled' : 'Not yet taken over')]),
    signConsignee: signed('24', 'cmr.box.signConsignee', [...received, ...claim], c.consignee?.reservations ? 1 : 0),
  };
}

/** A party as its box says it: the name, the address, then the country, its GLN and its network identity on one line. */
function party(p: NoteParty | undefined): Line[] {
  if (!p) return [empty('—')];
  const known = [p.country, p.gln && `GLN ${p.gln}`].filter((x): x is string => Boolean(x));
  const last: Line[] = known.length || p.did ? [{ text: [...known, p.did ?? ''].join(' · '), html: [...known.map(e), ...(p.did ? [`<span class="did">${e(p.did)}</span>`] : [])].join(' · ') }] : [];
  return [bold(p.name), p.address ? plain(p.address) : empty('Address not recorded'), ...last];
}

function carriedBy(c: { driverName?: string; plate?: string; vehicleClass?: string } | undefined): string[] {
  const who = [c?.driverName ? `Driver: ${c.driverName}` : '', c?.plate ? `Vehicle: ${c.plate}${c.vehicleClass ? ` (${c.vehicleClass})` : ''}` : ''].filter(Boolean);
  return who.length ? [who.join(' · ')] : [];
}

function confirmed(c: NoteConfirmation): Line[] {
  return [bold(c.by), plain(noteTime(c.at)), small(c.how), ...(c.reservations ? [bold(c.reservations)] : []), ...(c.remarks ? [plain(c.remarks)] : [])];
}

function onOneLine(...xs: Array<string | undefined>): Line[] {
  const known = xs.filter((x): x is string => Boolean(x));
  return known.length ? [plain(known.join(' · '))] : [];
}

/** The goods' own columns, by their numbers on the form. */
const COLUMNS = [
  { no: '6', key: 'cmr.box.marks', share: 0.2 },
  { no: '7', key: 'cmr.box.packages', share: 0.12 },
  { no: '8', key: 'cmr.box.packing', share: 0.12 },
  { no: '9', key: 'cmr.box.nature', share: 0.24 },
  { no: '10', key: 'cmr.box.statistical', share: 0.12 },
  { no: '11', key: 'cmr.box.gross', share: 0.11 },
  { no: '12', key: 'cmr.box.volume', share: 0.09 },
] as const;

/** Up to so many marks stand in their own column; more of them run across the page under the goods, a few to a line. */
const MARKS_IN_COLUMN = 4;
const MARKS_A_LINE = 4;

function marksBelow(g: ConsignmentNote['goods']): string[] {
  const marks = g.marks ?? [];
  if (marks.length <= MARKS_IN_COLUMN) return [];
  const lines: string[] = [];
  for (let i = 0; i < marks.length; i += MARKS_A_LINE) lines.push(marks.slice(i, i + MARKS_A_LINE).join(' · '));
  return lines;
}

/** 2026-12-24 — packages of up to so many kinds or weights stand line by line in boxes 7, 8, 11 and 12; more are on the packing list alone. */
const PACKAGE_LINES_ON_NOTE = 6;

function goodsCells(g: ConsignmentNote['goods']): Line[][] {
  const marks = g.marks ?? [];
  const italic = (text: string): Line => ({ text, html: `<i>${e(text)}</i>` });
  // Each on one short line, so the count, the kind, the weight and the space of a line stand beside each other; then what they are together.
  const lines = g.lines && g.lines.length > 1 && g.lines.length <= PACKAGE_LINES_ON_NOTE ? g.lines : undefined;
  const packing = !g.lines ? (g.packaging ? plain(g.packaging) : empty('—')) : g.lines.length === 1 ? plain(g.lines[0].kind) : plain('Mixed: see the packing list');
  return [
    !marks.length ? [empty('—')] : marks.length > MARKS_IN_COLUMN ? [plain(`${marks.length} marks, listed below`)] : marks.map(plain),
    lines ? [...lines.map((l) => plain(String(l.count))), bold(`${g.packages} together`)] : [g.packages != null ? plain(String(g.packages)) : g.packaging === 'loose' ? plain('In bulk') : empty('Not stated by the sender')],
    lines ? lines.map((l) => plain(l.kind)) : [packing],
    [bold(g.description), plain(g.natureWords ?? g.nature), ...(g.temperatureBand ? [plain(g.temperatureBand)] : []), ...(g.fragile ? [italic('Fragile')] : []), ...(g.dangerous ? [bold(dangerousWords(g))] : [])],
    [empty('—')],
    lines ? [...lines.map((l) => plain(`${l.kg} kg`)), bold(`${g.grossKg} kg`)] : [plain(`${g.grossKg} kg`)],
    lines && g.volumeM3 != null ? [...lines.map((l) => (l.m3 != null ? plain(`${l.m3} m³`) : empty('—'))), bold(`${g.volumeM3} m³`)] : [g.volumeM3 != null ? plain(`${g.volumeM3} m³`) : empty('—')],
  ];
}

/* ------------------------------------------------------------------ keeping it to one page -- */

/**
 * THE PAGE IN MILLIMETRES, as the style sheet prints it at a size of type: the height of a line, of a box's heading and edge, and
 * how many characters a line of each width holds. Reckoned on the narrow side, so that what is reckoned to fit does.
 */
type Size = 9 | 8 | 7.5 | 7;
/** The sizes of type to try: in English alone, and with two more languages in the labels, which take a line of nearly every box. */
const SIZES: readonly Size[] = [9, 8];
const SIZES_BESIDE: readonly Size[] = [9, 8, 7.5, 7];
const PAGE_MM = 281;
const FOOTER_MM = 30;
const SIGN_MM = 32;
const HAND_MM = 12;
const GOODS_MM = 22;
const lineMm = (size: Size) => size * 0.424;
const EDGE_MM = 1.7;
/** A heading's type: three quarters of the page's, and never smaller than can be read (the style sheet says the same). */
const headPt = (size: Size) => Math.max(size * 0.75, 5.5);
const titleMm = (size: Size, two: boolean) => 23 + size * 2 + (two ? 3 : 0);
const charsIn = (columnMm: number, size: number, aMm = 5.1) => Math.floor((columnMm - 3.2) * (aMm / size));
const HALF_MM = 97;
const THIRD_MM = 64.6;
const WHOLE_MM = 194;

interface More {
  key: BoxKey;
  lines: Line[];
}

/**
 * The larger type if the note fits in it, else a smaller; and where it fits in none, the last lines of the tallest boxes moved to
 * a second page, one at a time, until the first fits. Reckoned twice, in English alone and with two languages beside it: the
 * reader ticks those with the page before them, so what stays on the first page must fit there either way.
 */
function keepToOnePage(boxes: Boxes, goods: Line[][], label: (key: NoticeKey) => Label): { size: Size; besideSize: Size; more: More[] } {
  const keys = Object.keys(boxes) as BoxKey[];
  const went = new Map<BoxKey, Line[]>();
  const columns = COLUMNS.map((c) => label(c.key));
  const there = (key: BoxKey) => boxes[key].lines.length > 0 || went.has(key);
  /** The page's height; `less` — a box taken a line shorter; `pointers` — with the line that says a box goes on. */
  const height = (size: Size, two: boolean, less?: BoxKey, pointers = true) =>
    heightOf((key) => (there(key) ? boxMm(boxes[key], widthOf(key), size, two) + (pointers && went.has(key) ? lineMm(size) : 0) - (key === less ? lineMm(size) : 0) : 0), goods, columns, size, two);
  const alone = () => SIZES.find((size) => height(size, false) <= PAGE_MM);
  const withTwo = () => SIZES_BESIDE.find((size) => height(size, true) <= PAGE_MM);
  while (!alone() || !withTwo()) {
    const over: [Size, boolean] = alone() ? [7, true] : [8, false];
    // Only a box the page is as tall as it is by: a line out of the shorter of two columns gives nothing back.
    const tall = height(...over, undefined, false);
    const mm = (key: BoxKey) => boxMm(boxes[key], widthOf(key), ...over);
    const may = keys.filter((key) => boxes[key].lines.length > boxes[key].stay).sort((a, b) => mm(b) - mm(a));
    const key = may.find((k) => height(...over, k, false) < tall) ?? may[0];
    if (!key) break; // nothing left that may move: the page is as tall as it is
    went.set(key, [boxes[key].lines.pop()!, ...(went.get(key) ?? [])]);
  }
  return { size: alone() ?? 8, besideSize: withTwo() ?? 7, more: keys.filter((key) => went.has(key)).map((key) => ({ key, lines: went.get(key)! })) };
}

const ACROSS: BoxKey[] = ['marks', 'seals', 'gpsWatch'];
const SIGNED: BoxKey[] = ['signSender', 'signCarrier', 'signConsignee'];
const widthOf = (key: BoxKey) => (ACROSS.includes(key) ? WHOLE_MM : SIGNED.includes(key) ? THIRD_MM : HALF_MM);
/** Amharic letters are about half as wide again as Latin, Cyrillic or Arabic ones. */
const widthIn = (text: string) => text.length + (text.match(/[\u1200-\u139f\u2d80-\u2ddf]/g)?.length ?? 0) * 0.6;
const linesIn = (lines: Line[], columnMm: number, size: Size) => lines.reduce((sum, l) => sum + Math.max(1, Math.ceil(widthIn(l.text) / charsIn(columnMm, size))), 0);
/** A heading's height; `two` — with the two languages that make it longest beside its English, whichever its reader ticks. */
const headMm = (label: Label, columnMm: number, size: Size, two: boolean) => {
  const [first, second] = OTHERS.map((l) => widthIn(label[l]) + 3).sort((a, b) => b - a);
  return Math.ceil((widthIn(label.en) + 3 + (two ? first + second : 0)) / charsIn(columnMm, headPt(size), two ? 5.6 : 5.1)) * headPt(size) * 0.46;
};
const boxMm = (box: Box, columnMm: number, size: Size, two: boolean) => EDGE_MM + headMm(box.label, columnMm, size, two) + lineMm(size) * linesIn(box.lines, columnMm, size);

/** The page's height, given each box's: its two columns, the goods, the two columns under them, the signatures and the foot. */
function heightOf(mm: (key: BoxKey) => number, goods: Line[][], columns: Label[], size: Size, two: boolean): number {
  const stack = (...keys: BoxKey[]) => keys.reduce((sum, key) => sum + mm(key), 0);
  const top = Math.max(stack('sender', 'consignee', 'delivery', 'takingOver', 'documents'), titleMm(size, two) + stack('carrier', 'successive', 'reservations'));
  const widths = COLUMNS.map((c) => WHOLE_MM * c.share);
  const heads = Math.max(...columns.map((c, i) => headMm(c, widths[i], size, two)));
  const row = Math.max(GOODS_MM, 2 * EDGE_MM + heads + lineMm(size) * Math.max(...goods.map((cell, i) => linesIn(cell, widths[i], size))));
  const under = Math.max(stack('instructions', 'payment', 'established'), stack('agreements', 'paidBy', 'cod'));
  const signs = Math.max(SIGN_MM, ...SIGNED.map((key) => mm(key) + HAND_MM));
  return top + row + stack(...ACROSS) + under + signs + FOOTER_MM;
}

/* ------------------------------------------------------------------ how it looks -- */

const STYLE = `
  @page { size: A4; margin: 8mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px; font: 12px/1.3 Arial, Helvetica, "Liberation Sans", sans-serif; color: #111; background: #fff; }
  p { margin: 0 0 6px; }
  .sheet { max-width: 210mm; margin: 0 auto; }
  .form { border: 1px solid #111; border-width: 1px 0 0 1px; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; }
  .signs { display: grid; grid-template-columns: 1fr 1fr 1fr; }
  .stack { display: flex; flex-direction: column; min-width: 0; }
  /* The last box of a column takes what its neighbour is taller by, as the ruled form does. */
  .stack > .box:last-child { flex: 1; }
  .box, .goods { border: 1px solid #111; border-width: 0 1px 1px 0; }
  .box { padding: 3px 6px 4px; min-width: 0; break-inside: avoid; overflow-wrap: anywhere; }
  .box__h { font-size: .75em; line-height: 1.3; color: #444; }
  /* The other languages of a label, away until ticked. */
  .l { display: none; }
  ${OTHERS.map((l) => `#in-${l}:checked ~ .sheet .l-${l}`).join(', ')} { display: inline; }
  .also { font-weight: 700; }
  .also .l { margin-right: 1em; }
  .pick { font-size: 14px; }
  p.pick { margin: 0 0 4px; }
  /* The box is drawn with the language's name, so the two never part at the end of a line; the real one is there, unseen. */
  input.pick { position: absolute; opacity: 0; margin: 0; }
  label.pick { display: inline-block; padding: 9px 18px 9px 0; margin-bottom: 4px; white-space: nowrap; cursor: pointer; }
  label.pick::before { content: '\\00a0'; display: inline-block; width: 18px; height: 18px; margin-right: 7px; border: 1.5px solid #111; border-radius: 3px; vertical-align: -4px; text-align: center; font: 700 15px/18px Arial, sans-serif; }
  input.pick:checked + label.pick { font-weight: 700; }
  input.pick:checked + label.pick::before { content: '✓'; }
  input.pick:focus-visible + label.pick { outline: 2px solid #111; outline-offset: 2px; }
  .no { font-weight: 700; color: #111; margin-right: 5px; }
  .empty { color: #666; }
  .did, .how { color: #555; font-size: .8em; }
  .more { font-weight: 700; }
  .title { display: grid; grid-template-columns: 1fr auto; column-gap: 10px; }
  .title p { margin: 3px 0 0; }
  h1 { font-size: 1.4em; line-height: 1.15; margin: 0; }
  .law { font-size: .8em; line-height: 1.25; color: #333; }
  .title__n { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
  .num { font: 700 1.25em/1.2 ui-monospace, Menlo, Consolas, monospace; white-space: nowrap; }
  .qr { display: flex; flex-direction: column; align-items: center; font-size: .7em; font-weight: 700; }
  .qr svg { width: 19mm; height: 19mm; }
  .ref { grid-column: 1 / -1; font-size: .8em; }
  .status { font-weight: 700; text-transform: uppercase; }
  /* The goods: a column to each box, its heading over it; the headings one row, what is under them the next. */
  .goods { display: grid; grid-auto-flow: column; grid-template-rows: auto 1fr; grid-template-columns: ${COLUMNS.map((c) => `${c.share * 100}fr`).join(' ')}; }
  .cell { display: contents; }
  .cell > div { padding: 3px 6px; border-left: 1px solid #999; min-width: 0; overflow-wrap: anywhere; }
  .cell:first-child > div { border-left: 0; }
  footer { margin-top: 6px; font-size: .72em; line-height: 1.3; color: #444; display: flex; justify-content: space-between; gap: 12px; }
  /* The fingerprint of this exact copy. Four parties holding four printed sheets can compare one line
     and know whether they are holding the same document — which is the thing paper did by being paper.
     The code carries the whole check link, so nobody types 64 characters. */
  .check { display: flex; gap: 8px; align-items: flex-start; flex: 0 0 82mm; }
  .check__code { display: flex; flex-direction: column; align-items: center; flex: none; width: 21mm; font-weight: 700; color: #111; text-align: center; line-height: 1.2; }
  .check__code svg { width: 20mm; height: 20mm; }
  .fp4, .fp { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .fp4 { color: #222; }
  .fp { font-size: .9em; color: #666; word-break: break-all; }
  .second { margin-top: 24px; }
  .second .law { margin-top: 6px; }
  /* On paper only: which original this sheet is, and a line for a signature by hand. */
  .paper { display: none; }
  @media screen and (max-width: 640px) {
    body { padding: 10px; font-size: 13px; }
    .form { display: flex; flex-direction: column; }
    .pair, .stack, .signs { display: contents; }
    .title { order: -1; }
    .goods, .cell { display: block; }
    .cell > div { border-left: 0; padding: 0 6px; }
    .cell > .box__h { padding-top: 3px; }
    footer { flex-direction: column; }
    .check { flex-basis: auto; }
  }
  @media print {
    body { padding: 0; line-height: 1.2; }
    p.pick, input.pick, label.pick { display: none; }
    .sheet { font-size: var(--type, 8pt); max-width: none; min-height: 280mm; display: flex; flex-direction: column; }
    .sheet:not(.second) .form { flex: 1; display: flex; flex-direction: column; }
    /* An Apple browser keeps margins of its own: filled to the A4 of ours, the page would run on to an empty second one. */
    @supports (font: -apple-system-body) { .sheet { min-height: 0; } }
    /* What the page has over: most of it to the goods, the rest to the boxes, each a little. */
    .pair, .signs { flex: 1 0 auto; }
    .stack > .box { flex: 1 0 auto; }
    .stack > .title { flex-grow: 0; }
    .goods { flex: 2 0 auto; min-height: 22mm; }
    .second { margin-top: 0; min-height: 0; break-before: page; }
    .second .box { break-inside: auto; }
    .box { padding: .6mm 1.6mm .8mm; }
    .cell > div { padding: .6mm 1.6mm; }
    .box__h { font-size: max(.75em, 5.5pt); }
    .sign { min-height: 32mm; display: flex; flex-direction: column; }
    footer { margin-top: 1.2mm; font-size: 5.8pt; }
    .paper { display: block; }
    .hand { margin-top: auto; padding-top: 9mm; font-size: 6pt; color: #555; }
    .hand span { display: block; border-top: 1px dotted #555; }
  }
`;

/** A line for a signature by hand, shown on paper only: a printed note signed as the paper originals are. */
const HAND = '<div class="hand paper"><span>Signed on paper:</span></div>';

/* ------------------------------------------------------------------ its words -- */

/**
 * DANGEROUS GOODS AS THE NOTE SAYS THEM (box 9): "UN1263 Paint, class 3, packing group III" — or, where the sender
 * declared none, that it did not: a box that says "dangerous" and nothing more is not the recognised description.
 */
export function dangerousWords(g: Pick<ConsignmentNote['goods'], 'dangerousGoods'>): string {
  const d = g.dangerousGoods;
  if (!d) return 'Dangerous goods — UN number, proper shipping name, class and packing group not given by the sender';
  return `Dangerous goods: ${d.unNumber} ${d.properShippingName}, class ${d.hazardClass}${d.packingGroup ? `, packing group ${d.packingGroup}` : ''}`;
}

/**
 * THE STATEMENT OF THE LAW (CMR Art. 6(1)(k); Northern Corridor Protocol No. 6, Art. 21): the convention the carriage is
 * under, in its own words — or, between two countries no convention joins, that none does. Which national law then
 * governs is not for the note to say.
 */
export function lawStatement(n: Pick<ConsignmentNote, 'kind' | 'takingOver' | 'delivery'>): string {
  if (n.kind === 'cmr') return 'This carriage is subject, notwithstanding any clause to the contrary, to the Convention on the Contract for the International Carriage of Goods by Road (CMR).';
  if (n.kind === 'northern_corridor') return 'This carriage is subject, notwithstanding any clause to the contrary, to the provisions of Protocol No. 6 (road transport) of the Northern Corridor Transit and Transport Agreement.';
  if (n.kind === 'contract') {
    const from = n.takingOver.country ?? 'the country of taking over';
    const to = n.delivery.country ?? 'the country of delivery';
    return `No international convention on the carriage of goods by road applies between ${from} and ${to}: neither is a party to the CMR, and they are not both members of the Northern Corridor agreement. This carriage is under its contract and the national law that governs it.`;
  }
  return 'Same layout and numbering as the CMR note, used for every consignment on the network — including where no national form exists.';
}

/**
 * WHAT AN ELECTRONIC NOTE IS WORTH HERE (e-CMR Protocol, Arts. 2 and 5): equal to the CMR note between two of its parties;
 * elsewhere, the record the parties agreed — from which a printed note is signed where paper is asked for.
 */
export function electronicLine(n: Pick<ConsignmentNote, 'kind' | 'electronic' | 'takingOver' | 'delivery'>): string {
  if (n.kind === 'cmr' && n.electronic) return 'Made out electronically under the Additional Protocol to the CMR concerning the electronic consignment note (e-CMR, 2008), in force between these two countries.';
  if (n.kind === 'cmr') return `Made out electronically. The e-CMR Protocol is not in force between ${n.takingOver.country ?? 'these countries'} and ${n.delivery.country ?? 'the country of delivery'}: where a paper note is asked for, this one is printed and signed by hand by the sender and the carrier.`;
  return 'Made out electronically, confirmed by each party from its own sign-in. Where a paper note is asked for, this one is printed and signed by hand by the sender and the carrier.';
}

/** A moment as the note writes it: "14 Sep 2026, 09:00 UTC". */
export function noteTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

export function escapeHtml(value: string): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
