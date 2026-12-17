import type { components } from '../../lib/sbg';
import { readerLocale, type Translate } from '../../shared/i18n';
import { HUB_WEEK, type HubDay } from '../../shared/hubReach';
import { weekDayName } from '../../shared/shopWeek';

/*
 * 2026-12-08 — OUT ON TIME (hub plan part 5; the owner, D9: "a"). A hub's cut-off times by next stop and weekday, on its own
 * clock — required at a sort centre — and the load-out list a clerk finishes once a vehicle is loaded: what is said of them, and
 * the list as it is printed. The server keeps and acts on both; this is how the Hub app says them.
 */

export type HubCutOffsView = components['schemas']['HubCutOffsView'];
export type HubCutOffStop = components['schemas']['HubCutOffStop'];
export type HubLoadOutView = components['schemas']['HubLoadOutView'];
export type CutOffDays = components['schemas']['CutOffDaysDto'];
export type HubClockChoice = components['schemas']['HubClockChoice'];

/**
 * 2026-12-10 — A CLOCK THE HUB'S OWNER MAY CHOOSE, as a device lists time zones: its place, from the zone's own name
 * ("Africa/Lubumbashi" → "Lubumbashi", "America/Argentina/San_Juan" → "San Juan")…
 */
export function clockPlace(zone: string): string {
  return (zone.split('/').pop() || zone).replace(/_/g, ' ');
}

/** …and its name in the reader's language, as the browser says it ("Central Africa Time"); its zone where it knows none. */
export function clockName(zone: string, locale: string | undefined, at: number = Date.now()): string {
  try {
    const part = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'long' }).formatToParts(new Date(at)).find((p) => p.type === 'timeZoneName');
    return part?.value || zone;
  } catch {
    return zone;
  }
}

/** A stop's week as its sheet edits it: a time for each day, or empty for none. Sunday first. */
export type CutOffForm = Record<HubDay, string>;

/** What a cut-off time looks like: 00:00 to 23:59. */
export const CUT_OFF_CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The days a stop's cut-offs are on, as its sheet starts: each day's time, or empty. */
export function cutOffForm(days: CutOffDays | undefined): CutOffForm {
  return Object.fromEntries(HUB_WEEK.map((d) => [d, days?.[d] ?? ''])) as CutOffForm;
}

/** The week as it is sent: only the days with a time. */
export function cutOffBody(form: CutOffForm): CutOffDays {
  const out: CutOffDays = {};
  for (const d of HUB_WEEK) if (form[d].trim()) out[d] = form[d].trim();
  return out;
}

/** Whether every day's time is one (or empty): the sheet saves nothing else. */
export function cutOffFormOk(form: CutOffForm): boolean {
  return HUB_WEEK.every((d) => !form[d].trim() || CUT_OFF_CLOCK.test(form[d].trim()));
}

/** "Mon 16:00 · Fri 12:00" — or that the stop has none. Sunday first, as a week runs. */
export function cutOffDaysLine(stop: HubCutOffStop, t: Translate): string {
  const set = HUB_WEEK.filter((d) => stop.days[d]);
  return set.length ? set.map((d) => `${weekDayName(d, readerLocale(), 'short')} ${stop.days[d]}`).join(' · ') : t('mdp.cutOffs.noneForStop');
}

/** The next cut-off for a stop, on the hub's clock: "Next: Tue 16:00". Nothing where none is set. */
export function nextCutOffLine(stop: HubCutOffStop, t: Translate): string | null {
  return stop.next ? t('mdp.cutOffs.next', { day: weekDayName(stop.next.weekday, readerLocale(), 'short'), clock: stop.next.clock }) : null;
}

/** A stop as the floor reads it: its name, and its bay where one is named. */
export function stopName(stop: HubCutOffStop): string {
  return stop.bay ? `${stop.label} (${stop.bay})` : stop.label;
}

/** The stops whose cut-off is within the half hour and have bags filling: close their bags now. */
export function stopsClosingSoon(view: HubCutOffsView | null): HubCutOffStop[] {
  return (view?.stops ?? []).filter((s) => s.next?.soon && s.bags > 0);
}

const ESCAPED: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPED[c]);

/** The vehicle on a load-out list: its plate, and its trailer's where it pulls one. */
export function loadOutVehicle(o: HubLoadOutView, t: Translate): string {
  if (!o.plate) return t('mdp.loadOut.noPlate');
  return o.trailerPlate ? t('mdp.loadOut.plateTrailer', { plate: o.plate, trailer: o.trailerPlate }) : o.plate;
}

/** One bag's line on the list: where it goes, and how it was closed — its seal's number where it has one. */
export function loadOutBagLine(b: HubLoadOutView['bags'][number], t: Translate): string {
  const to = b.to ? t('mdp.loadOut.bagTo', { to: b.to }) : '';
  const closed = b.sealNumber ? t('mdp.loadOut.bagSeal', { seal: b.sealNumber }) : b.closedWith === 'photo' ? t('mdp.loadOut.bagPhoto') : '';
  return [to, closed, t('mdp.loadOut.bagParcels', { count: b.parcels.length })].filter(Boolean).join(' · ');
}

/** The load-out list's look on paper: black on white, words and numbers only. */
const LOAD_OUT_STYLE =
  '@page { size: A4; margin: 14mm; } html, body { margin: 0; background: #fff; color: #000; font-family: system-ui, sans-serif; font-size: 11pt; }' +
  ' h1 { font-size: 18pt; margin: 0 0 6mm; } dl { display: grid; grid-template-columns: max-content 1fr; gap: 2mm 6mm; margin: 0 0 6mm; } dt { font-weight: 700; } dd { margin: 0; }' +
  ' table { width: 100%; border-collapse: collapse; } th, td { border: 0.4mm solid #000; padding: 2mm; text-align: left; vertical-align: top; } th { font-weight: 700; }' +
  ' .code { font-family: ui-monospace, monospace; font-weight: 700; white-space: nowrap; } .sign { margin-top: 14mm; display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; }' +
  ' .sign p { border-top: 0.4mm solid #000; padding-top: 2mm; margin: 0; }' +
  // 2026-12-09 — several lists printed at once (hub plan part 8): each on a page of its own.
  ' .list { break-after: page; page-break-after: always; } .list:last-child { break-after: auto; page-break-after: auto; }';

/** One list as it is printed: its title, its facts, its bags and the lines to sign. */
function loadOutBody(o: HubLoadOutView, t: Translate, when: string): string {
  const title = t('mdp.loadOut.pageTitle', { hub: o.hubName });
  const facts: Array<[string, string]> = [
    [t('mdp.loadOut.vehicle'), loadOutVehicle(o, t)],
    [t('mdp.loadOut.driver'), o.driverName ?? '—'],
    [t('mdp.loadOut.when'), when],
    [t('mdp.loadOut.by'), o.by],
    [t('mdp.loadOut.totals'), t('mdp.loadOut.totalsLine', { bags: o.bags.length, parcels: o.parcels })],
    ...(o.confirmedAt ? ([[t('mdp.loadOut.confirmedLabel'), t('mdp.loadOut.confirmedYes')]] as Array<[string, string]>) : []),
  ];
  const rows = o.bags
    .map((b) => `<tr><td class="code">${esc(b.code)}</td><td>${esc(b.to ?? '')}</td><td>${esc(b.sealNumber ?? (b.closedWith === 'photo' ? t('mdp.loadOut.bagPhoto') : ''))}</td><td>${esc(b.parcels.join(', '))}</td></tr>`)
    .join('');
  const head = `<tr><th>${esc(t('mdp.loadOut.colBag'))}</th><th>${esc(t('mdp.loadOut.colTo'))}</th><th>${esc(t('mdp.loadOut.colSeal'))}</th><th>${esc(t('mdp.loadOut.colParcels'))}</th></tr>`;
  const dl = facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  const sign = `<div class="sign"><p>${esc(t('mdp.loadOut.signDriver'))}</p><p>${esc(t('mdp.loadOut.signHub'))}</p></div>`;
  return `<h1>${esc(title)}</h1><dl>${dl}</dl><table><thead>${head}</thead><tbody>${rows}</tbody></table>${sign}`;
}

/**
 * THE LOAD-OUT LIST ON PAPER: the hub, the vehicle and its driver, when, who finished it, and each bag — its number, where it
 * goes, its seal and its parcels — with a line for the driver to sign. Black on white, words and numbers only: never a colour,
 * which a grey printer or a colour-blind reader would lose. `when` is the time as the reader's language says it.
 */
export function loadOutPage(o: HubLoadOutView, t: Translate, lang: string, when: string): string {
  const title = t('mdp.loadOut.pageTitle', { hub: o.hubName });
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${LOAD_OUT_STYLE}</style></head><body>${loadOutBody(o, t, when)}</body></html>`;
}

/**
 * 2026-12-09 — SEVERAL LOAD-OUT LISTS PRINTED AT ONCE (hub plan part 8, D10 "a"): each list as it prints alone, on a page of its
 * own, in one page for the computer's own print screen. `when` says each list's time in the reader's language. Nothing to print
 * where no list is chosen.
 */
export function loadOutsPage(lists: readonly HubLoadOutView[], t: Translate, lang: string, when: (iso: string) => string): string | null {
  if (!lists.length) return null;
  const title = t('mdp.print.listsPageTitle', { hub: lists[0].hubName });
  const body = lists.map((o) => `<section class="list">${loadOutBody(o, t, when(o.at))}</section>`).join('');
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${LOAD_OUT_STYLE}</style></head><body>${body}</body></html>`;
}
