import { Note } from '../ui';
import { formatDate, useT, type MessageKey } from '../i18n';

/** Staff's out-of-service order on one vehicle, as its fleet and its driver read it: why and since when — never who. */
export interface OutOfServiceOrder {
  reason: string;
  at: string;
}

/**
 * 2026-12-09 — ONE VEHICLE OUT OF SERVICE BY SEEBUYGET STAFF'S ORDER (w2-fleet 1), said the same wherever the fleet's office or the
 * driver reads the vehicle: the Fleet app's vehicles and their upkeep sheet, the Driver app's vehicle list and shift. "Out of service —
 * SeeBuyGet staff", since when, staff's words, and what still happens: what is aboard is delivered; nothing new is taken on in it until
 * staff put it back in service. Said in words and with its icon, never by its look alone. Who of staff made the order is never sent.
 *
 * `onShift`: read by the driver out in it now — what they still do, in their words.
 */
export function OutOfServiceNote({ order, onShift = false }: { order: OutOfServiceOrder; onShift?: boolean }) {
  const t = useT();
  return <Note tone="danger" icon="block" title={t('vehicle.outOfService.title')} detail={outOfServiceDetail(order, onShift, t)} />;
}

/** The order's words: since when, staff's reason in quotes, and what still happens. */
export function outOfServiceDetail(order: OutOfServiceOrder, onShift: boolean, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  const when = formatDate(order.at, { dateStyle: 'medium', timeStyle: 'short' });
  return t(onShift ? 'vehicle.outOfService.onShift' : 'vehicle.outOfService.detail', { when, reason: order.reason });
}

/** One line for a fleet's list of its vehicles: "Out of service — SeeBuyGet staff, since {when}: “{reason}”". */
export function outOfServiceLine(order: OutOfServiceOrder, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  return t('vehicle.outOfService.line', { when: formatDate(order.at, { dateStyle: 'medium', timeStyle: 'short' }), reason: order.reason });
}

/** One line for a list of vehicles whose off-road line already says why: "Out of service — SeeBuyGet staff, since {when}". */
export function outOfServiceSince(order: OutOfServiceOrder, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  return t('vehicle.outOfService.since', { when: formatDate(order.at, { dateStyle: 'medium', timeStyle: 'short' }) });
}
