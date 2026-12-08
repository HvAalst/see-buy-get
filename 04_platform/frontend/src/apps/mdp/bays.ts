import type { Translate } from '../../shared/i18n';

/*
 * 2026-12-08 — BAY NAMES (hub plan part 1: "each next stop gets a short place name the hub chooses ("Bay 4"), printed on a
 * card and said in the sort answer. Numbers and words only, never a colour").
 */

/** One next stop of the hub, and the bay its bags stand in (backend HubBayView). */
export interface HubBayView {
  nextStopId: string;
  label: string;
  kind: 'mdp' | 'pudo';
  bay?: string;
  bags: number;
}

/** Its next stops — those it has bags for now, and those with a bay named (backend HubBaysView). */
export interface HubBaysView {
  mdpId: string;
  stops: HubBayView[];
}

/** The most letters a bay's name has (the server's BAY_NAME_MOST). */
export const BAY_NAME_MOST = 16;

const ESCAPED: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPED[c]);

/**
 * THE CARDS HUNG AT THE BAYS: one a page, for each named bay — its name as large as the paper takes, the stop its bags go to
 * under it, and the hub's name. Words and numbers in black on white: never a colour, which a colour-blind worker, a faded
 * print or a grey printer would lose. Nothing to print while no bay is named.
 */
export function bayCardsPage(stops: HubBayView[], hubName: string, t: Translate, lang: string): string | null {
  const named = stops.filter((s) => s.bay);
  if (!named.length) return null;
  const cards = named
    .map((s) => `<section class="card"><p class="bay">${esc(s.bay!)}</p><p class="to">${esc(t('mdp.bays.cardTo', { stop: s.label }))}</p><p class="hub">${esc(hubName)}</p></section>`)
    .join('');
  const style =
    '@page { size: A4 landscape; margin: 12mm; } html, body { margin: 0; background: #fff; color: #000; font-family: system-ui, sans-serif; }' +
    ' .card { break-after: page; page-break-after: always; height: 180mm; box-sizing: border-box; border: 2mm solid #000; padding: 10mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }' +
    ' .card:last-child { break-after: auto; page-break-after: auto; } .bay { margin: 0; font-size: 120pt; line-height: 1; font-weight: 800; overflow-wrap: anywhere; }' +
    ' .to { margin: 10mm 0 0; font-size: 34pt; font-weight: 700; } .hub { margin: 6mm 0 0; font-size: 16pt; }';
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(t('mdp.bays.cardsTitle', { hub: hubName }))}</title><style>${style}</style></head><body>${cards}</body></html>`;
}

/** The line under a stop on the bays card: its bags here now, and its bay or that none is named. */
export function bayLine(stop: HubBayView, t: Translate): string {
  const bags = t('mdp.bays.bags', { count: stop.bags });
  return stop.bay ? t('mdp.bays.lineNamed', { bags, bay: stop.bay }) : t('mdp.bays.lineNone', { bags });
}
