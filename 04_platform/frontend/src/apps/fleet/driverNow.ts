import { formatDate, readerLocale, type MessageKey, type Translate } from '../../shared/i18n';
import { onBreakUntil } from './logic';
import type { AssignmentRow, CargoRow, DriverNow, DriverRow } from './types';

/*
 * 2026-12-30 — WHAT A DRIVER IS DOING NOW, SAID THE SAME ON EVERY SCREEN (the owner: "make sure loads/onduty/ resting/ etc are displayed
 * properly in the fleet app since some of this data comes from the driver app"). The server says it once for each driver (its driver-now.ts);
 * here it is read against the clock, since a break and a rest end by themselves and nobody sends anything when they do.
 */

/** It at `clock`: a break that ended is work again, a rest that ended is off duty. Null where nothing is known of this driver. */
export function doingNow(d: Pick<DriverRow, 'now'> | undefined, shift: AssignmentRow | undefined, clock: number = Date.now(), limit?: number): DriverNow | null {
  const pause = onBreakUntil(shift, clock);
  const said: DriverNow | null = d?.now ?? (shift ? { state: pause ? 'break' : 'working', ...(pause ? { until: pause } : {}), vehicleId: shift.vehicleId, startedAt: shift.startedAt, dayFrom: shift.startedAt } : null);
  if (!said) return null;
  const { until, ...rest } = said;
  const ended = until !== undefined && Date.parse(until) <= clock;
  const state = !ended ? said.state : onShift(said.state) ? 'working' : 'off';
  const worked = onShift(state) && said.dayFrom ? (clock - Date.parse(said.dayFrom)) / 3_600_000 : 0;
  return { ...rest, state, ...(until && !ended ? { until } : {}), over: onShift(state) && (Boolean(said.over) || worked > (said.limit ?? limit ?? 13)) };
}

export const onShift = (state: DriverNow['state']): boolean => state === 'working' || state === 'break' || state === 'nothing_new';

/** "14:45", and with its day where that is not today: a rest can end the day after tomorrow. */
export function untilWords(iso: string, clock: number = Date.now()): string {
  const sameDay = new Date(iso).toDateString() === new Date(clock).toDateString();
  const time = formatDate(iso, { timeStyle: 'short' });
  return sameDay ? time : `${formatDate(iso, { weekday: 'short' })} ${time}`;
}

/** Longer than this without new work was asked for as "the rest of this shift": said so, not as an hour in the night. */
const REST_OF_SHIFT_MS = 6 * 3_600_000;

/** In words: "On shift", "On a break until 14:45", "Resting until Thu 06:00", "Off duty". */
export function doingWords(n: DriverNow, t: Translate, clock: number = Date.now()): string {
  const time = n.until ? untilWords(n.until, clock) : '';
  switch (n.state) {
    case 'break':
      return t('fleet.drivers.onBreak', { time });
    case 'nothing_new':
      return n.until && Date.parse(n.until) - clock <= REST_OF_SHIFT_MS ? t('fleet.now.nothingNew', { time }) : t('fleet.now.nothingNewShift');
    case 'resting':
      return t('fleet.now.resting', { time });
    case 'off':
      return t('fleet.now.off');
    default:
      return t('fleet.now.working');
  }
}

/** What they carry, in a line: "2 aboard · 1 to collect · room for 6,376 kg". Null where the server did not say it. */
export function carriesWords(n: DriverNow | null, t: Translate): string | null {
  const c = n?.carrying;
  if (!c) return null;
  const kg = (x: number) => x.toLocaleString(readerLocale(), { maximumFractionDigits: 1 });
  return [
    ...(c.aboard ? [t('fleet.now.aboard', { n: c.aboard })] : []),
    ...(c.toCollect ? [t('fleet.now.toCollect', { n: c.toCollect })] : []),
    ...(!c.aboard && !c.toCollect ? [t('fleet.now.empty')] : []),
    c.room.overKg ? t('common.aboard.over', { kg: kg(c.room.overKg) }) : c.room.freeKg ? t('fleet.now.room', { kg: kg(c.room.freeKg) }) : t('common.aboard.full'),
  ].join(' · ');
}

/** A driver's standing with us, where it is not simply "active". */
export const STANDING: Record<Exclude<DriverRow['status'], 'ACTIVE'>, MessageKey> = {
  DRAFT: 'fleet.drivers.standing.draft',
  KYC_PENDING: 'fleet.drivers.beingChecked',
  SUSPENDED: 'fleet.drivers.standing.suspended',
};

/** A thing on the move, as a list of them says it: what it is, and whether it is aboard or still to collect, and where it goes. */
export function cargoWords(c: Pick<CargoRow, 'ref' | 'kind' | 'parcels' | 'status' | 'destLabel' | 'nextStop'>, t: Translate): { what: string; where: string } {
  const what = c.kind === 'parcels' ? t('common.aboard.parcels', { count: c.parcels ?? 0 }) : c.ref;
  if (c.nextStop) return { what, where: t(c.nextStop.what === 'pickup' ? 'fleet.map.loadPickup' : 'fleet.map.loadDrop', { place: c.nextStop.label }) };
  if (c.status === 'claimed') return { what, where: t('common.aboard.toCollect') };
  if (!c.destLabel) return { what, where: t('fleet.dash.cargoAboard') };
  return { what, where: c.kind === 'booking' ? t('fleet.dash.cargoOnRun', { run: c.destLabel }) : t('fleet.map.loadDrop', { place: c.destLabel }) };
}

/** Two bags can carry one name, and parcels carry none: a key that is each one's own. */
export const cargoKey = (c: Pick<CargoRow, 'ref' | 'kind' | 'driverDid'>, i: number): string => `${c.kind}:${c.driverDid ?? ''}:${c.ref}:${i}`;
