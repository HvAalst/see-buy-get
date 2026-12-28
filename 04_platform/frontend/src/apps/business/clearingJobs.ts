import type { components } from '../../lib/sbg';
import type { ClearancePlaceKind } from '../../shared/clearancePlaces';

/*
 * 2026-12-28 — CLEARING WORK, PUT OUT FOR AGENTS TO TAKE (the owner: "now we post loads but we neglect clearance as an opportunity to
 * take"). A trader puts the clearing of one of its own files out (an import, an export, one side of a road load at a border); clearing
 * agents who work there say their fee; the trader chooses one, and from there it is the appointment that was always there. The shapes
 * and the small sums of both sides' screens (screens/ClearingJobParts.tsx, screens/ClearingWork.tsx).
 */
export type ClearingJobFileView = components['schemas']['ClearingJobFileView'];
export type ClearingJobMine = components['schemas']['ClearingJobMine'];
export type ClearingJobOffer = ClearingJobMine['offers'][number];
export type NewClearingJob = components['schemas']['NewClearingJobDto'];
export type ClearingWorkRow = components['schemas']['ClearingWorkRow'];
export type ClearingWorkOffer = components['schemas']['ClearingJobOfferDto'];

/** The form as it is filled in: the place picked on the map, or in words where it is not on it. */
export interface JobForm {
  at: { placeId: string; kind: ClearancePlaceKind; name: string } | null;
  place: string;
  goods: string;
  kinds: string[];
  wantedBy: string;
  words: string;
}

/** What the way it travels says about the goods already: a box by sea, freight by air. Taken off again where it is not so. */
const KIND_BY_MODE: Partial<Record<string, string>> = { sea: 'sea_container', air: 'air_freight' };

/** The form as it opens: what the file says already, or what was asked the last time. */
export function jobForm(view: ClearingJobFileView): JobForm {
  const last = view.job;
  const at = last?.at ?? (last ? undefined : view.at);
  const special = view.mode ? KIND_BY_MODE[view.mode] : undefined;
  return {
    at: at ? { placeId: at.placeId, kind: at.kind, name: at.name } : null,
    place: at ? '' : (last?.place ?? view.place ?? ''),
    goods: last?.goods ?? view.goods,
    kinds: last ? [...last.kinds] : special ? [special] : [],
    wantedBy: '',
    words: last?.words ?? '',
  };
}

/** What is sent. Undefined while the place or the goods are not said. */
export function jobBody(form: JobForm, fileKind: NewClearingJob['fileKind'], fileId: string): NewClearingJob | undefined {
  const goods = form.goods.trim();
  const place = form.place.trim();
  if (!goods || (!form.at && !place)) return undefined;
  const words = form.words.trim();
  return {
    fileKind,
    fileId,
    ...(form.at ? { placeId: form.at.placeId } : { place }),
    kinds: form.kinds as NewClearingJob['kinds'],
    goods,
    ...(form.wantedBy ? { wantedBy: form.wantedBy } : {}),
    ...(words ? { words } : {}),
  };
}

/** An agent's fee as sent: an amount above zero in a currency chosen. Undefined until then. */
export function offerBody(form: { amount: string; currency: string; words: string }): ClearingWorkOffer | undefined {
  const amount = Math.round(Number(form.amount.replace(',', '.')) * 100) / 100;
  if (!form.amount.trim() || !(amount > 0) || !form.currency) return undefined;
  const words = form.words.trim();
  return { amount, currency: form.currency, ...(words ? { words } : {}) };
}

/** The work an agent reads first: where it works, in the order it came in; what is in other countries is kept apart. */
export function workNearAndFar(rows: readonly ClearingWorkRow[]): { near: ClearingWorkRow[]; far: ClearingWorkRow[] } {
  // One it offered on stays among its own, wherever it is.
  const near = rows.filter((r) => r.fits !== 'elsewhere' || r.mine);
  return { near, far: rows.filter((r) => !near.includes(r)) };
}
