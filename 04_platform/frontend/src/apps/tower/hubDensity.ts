import type { components } from '../../lib/sbg';
import type { MessageKey, Translate } from '../../shared/i18n';
import { CHART, PALETTE } from '../../shared/palette';

/** 2026-11-12 — where hubs are needed (the plan "Hubs on the Road", step 3): the words and colours of the console's map. */
export type HubDensity = components['schemas']['HubDensityView'];
export type HubSuggestion = components['schemas']['HubSuggestion'];
export type HubRow = components['schemas']['HubRow'];
type DensityZone = components['schemas']['DensityZone'];

/**
 * Coverage in three colours that stay apart for colour-blind eyes too (2026-12-03: its green and red were one colour to
 * them, laid over the map); demand in one hue, darker with more parcels. The key says each in words beside its colour.
 */
export const COVERAGE_FILL = CHART.coverage;
export const DEMAND_STEPS = CHART.demand;
/** A zone the map knows no numbers for. */
export const NO_FILL = PALETTE.signal;

export function densityFill(zone: DensityZone | undefined, layer: 'coverage' | 'demand', maxParcels: number): string {
  if (!zone) return NO_FILL;
  if (layer === 'coverage') return COVERAGE_FILL[zone.coverage];
  const share = (zone.sent30 + zone.received30) / Math.max(1, maxParcels);
  return DEMAND_STEPS[Math.min(DEMAND_STEPS.length - 1, Math.floor(share * DEMAND_STEPS.length))];
}

/** A suggestion's reason with its numbers, in a sentence. */
export function suggestionLine(s: Pick<HubSuggestion, 'kind' | 'numbers' | 'zoneNames' | 'hubNames'>, t: Translate): string {
  const n = s.numbers;
  switch (s.kind) {
    case 'hub_needed':
      return t('tower.density.line.hub_needed' as MessageKey, { zones: s.zoneNames.slice(0, 3).join(', ') + (s.zoneNames.length > 3 ? '…' : ''), shops: n.shops ?? 0, parcels: n.parcels ?? 0, km: n.km ?? '—', reach: n.reach ?? '—', hub: s.hubNames[0] ?? '—' });
    case 'extra_hub':
      return n.ratio != null ? t('tower.density.line.extra_hub_ratio' as MessageKey, { hub: s.hubNames[0], full: n.fullDays ?? 0, days: n.days ?? 14, ratio: n.ratio, zone: s.zoneNames[0] ?? '—' }) : t('tower.density.line.extra_hub' as MessageKey, { hub: s.hubNames[0], full: n.fullDays ?? 0, days: n.days ?? 14, zone: s.zoneNames[0] ?? '—' });
    case 'too_close':
      return t('tower.density.line.too_close' as MessageKey, { a: s.hubNames[0], b: s.hubNames[1], km: n.apart ?? 0, min: n.min ?? 0 });
    case 'bottleneck':
      return t('tower.density.line.bottleneck' as MessageKey, { hub: s.hubNames[0], ratio: n.ratio ?? 0 });
    default:
      return t('tower.density.line.road_gap' as MessageKey, { a: s.hubNames[0], b: s.hubNames[1], km: n.apart ?? 0 });
  }
}

/** A hub-list row's reason: the suggestion it stands for, with its numbers (the owner's D7: "its reason and numbers beside it"). */
export function rowReason(row: HubRow, t: Translate): string {
  return row.suggestionKind ? suggestionLine({ kind: row.suggestionKind, numbers: row.numbers ?? {}, zoneNames: row.zoneNames, hubNames: row.hubNames }, t) : '';
}

/**
 * The owner's D2 — the invitation to join from a row: the hub sign-up, with the place filled in and the row's own code, which
 * makes the row joined when the hub signs up with it.
 */
export function invitationLink(row: { name?: string; location?: { lat: number; lng: number } }, code: string, origin: string): string {
  const q = new URLSearchParams({ join: 'mdp' });
  if (row.location) q.set('near', `${row.location.lat.toFixed(4)},${row.location.lng.toFixed(4)}`);
  if (row.name) q.set('place', row.name);
  q.set('row', code);
  return `${origin.replace(/\/+$/, '')}/?${q.toString()}`;
}
