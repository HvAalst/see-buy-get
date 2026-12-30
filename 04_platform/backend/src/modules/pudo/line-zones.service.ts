import { Injectable, Optional } from '@nestjs/common';
import { addressFormatFor } from '../../foundation/countries/address-format';
import { AgentService } from './agent.service';
import { haversineKm } from './geo';
import { countryNear, nearestPlace } from './geo-gazetteer';
import { AddressSearchService } from './geocoder';
import type { CorridorView, LineEndView, LinePlaceView, LineReachView, LineZoneAtView, LineZonesView, LineZoneView, NearLineZoneView } from './line-zones.types';
import { MdpService } from './mdp.service';
import type { Corridor, GeoPoint } from './pudo.types';
import { ZoneMapService } from './zone-map.service';

/** A pin this near a shop or a hub of ours is in that one's zone: a town and its edge. Further off, it is a place of its own. */
export const IN_ZONE_KM = 10;
/** Other zones are offered up to here: the next town, never the other end of the country. */
export const OTHER_ZONES_KM = 60;
/** How many of them. */
export const OTHER_ZONES = 3;
/** A town we know this near names a place nobody of ours is in. */
const TOWN_WITHIN_KM = 15;

/** A shop or a hub, with every zone it works for. */
export interface PlaceInZones {
  kind: 'shop' | 'hub';
  name: string;
  zones: string[];
  location?: GeoPoint;
  country?: string;
}

interface Tally {
  zone: string;
  country?: string;
  shops: number;
  hubs: number;
  /** The places that stand in it. A hub stands in one zone and serves several: it places a zone only where no shop does. */
  at: GeoPoint[];
  hubsAt: GeoPoint[];
}

/** Every zone of these places, by its exact name. Pure, for the test. */
export function tallyZones(places: readonly PlaceInZones[]): Map<string, Tally> {
  const zones = new Map<string, Tally>();
  for (const p of places) {
    for (const zone of new Set(p.zones)) {
      if (!zone?.trim()) continue;
      const t = zones.get(zone) ?? { zone, shops: 0, hubs: 0, at: [], hubsAt: [] };
      if (p.kind === 'shop') t.shops += 1;
      else t.hubs += 1;
      if (p.location) (p.kind === 'shop' ? t.at : t.hubsAt).push(p.location);
      t.country ??= p.country;
      zones.set(zone, t);
    }
  }
  return zones;
}

function middle(points: readonly GeoPoint[]): GeoPoint | undefined {
  if (!points.length) return undefined;
  const sum = points.reduce((s, p) => ({ lat: s.lat + p.lat, lng: s.lng + p.lng }), { lat: 0, lng: 0 });
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}

/** The town a zone is in, where its own name does not say so already. */
function townOf(zone: string, point: GeoPoint, country: string | undefined): string | undefined {
  const town = nearestPlace(point, TOWN_WITHIN_KM, country)?.name;
  return town && !zone.toLowerCase().includes(town.toLowerCase()) ? town : undefined;
}

function viewOf(t: Tally): LineZoneView | undefined {
  const centre = middle(t.at.length ? t.at : t.hubsAt);
  if (!centre) return undefined;
  const near = townOf(t.zone, centre, t.country);
  return { zone: t.zone, ...(t.country ? { country: t.country } : {}), ...(near ? { near } : {}), centre, shops: t.shops, hubs: t.hubs };
}

/**
 * The zone a shop there would be in, from the parts of its address: the first part of the postcode where the country writes its
 * addresses with one (the Netherlands), else the town. The sign-up of a shop makes the same word (frontend home/logic.ts
 * zoneFromAddress), so a line drawn before the first shop opens meets it.
 */
export function zoneOfAddress(parts: { country?: string; postcode?: string; town?: string } | undefined): string | undefined {
  if (!parts) return undefined;
  const byPostcode = parts.country ? addressFormatFor(parts.country).fields.some((f) => f.key === 'postcode' && f.required) : false;
  const first = byPostcode ? /^[A-Z0-9]+/.exec((parts.postcode ?? '').trim().toUpperCase())?.[0] : undefined;
  return first?.slice(0, 4) || parts.town?.trim() || undefined;
}

@Injectable()
export class LineZonesService {
  constructor(
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    @Optional() private readonly addresses?: AddressSearchService,
    @Optional() private readonly maps?: ZoneMapService,
  ) {}

  /**
   * The shops and hubs whose papers were approved. One that is shut for now — its float ran low, its owner is away — still counts: its
   * zone is that zone, and parcels may be on their way to it. One that still waits for its papers takes nothing in and does not.
   */
  private places(): PlaceInZones[] {
    return [
      ...this.agents
        .list()
        .filter((a) => a.status !== 'DRAFT' && a.status !== 'KYC_PENDING')
        .map((a) => ({ kind: 'shop' as const, name: a.shopName, zones: [a.zone], location: a.location, country: this.agents.countryOf(a) })),
      ...this.mdps.approvedList().map((m) => ({ kind: 'hub' as const, name: m.name, zones: m.zones, location: m.location, country: this.mdps.countryOf(m) })),
    ];
  }

  /** Every zone we have somebody in, and who, for the map a line's ends are picked on. */
  all(): LineZonesView {
    const places = this.places();
    const zones = [...tallyZones(places).values()].flatMap((t) => viewOf(t) ?? []).sort((a, b) => a.zone.localeCompare(b.zone));
    const marks: LinePlaceView[] = places.flatMap((p) => (p.location && p.zones[0]?.trim() ? [{ kind: p.kind, name: p.name, zone: p.zones[0], location: p.location }] : []));
    return { zones, places: marks };
  }

  /** The zone a pin falls in: that of the nearest shop or hub within reach, else the name the place has on the map. */
  async at(point: GeoPoint): Promise<LineZoneAtView> {
    const places = this.places();
    const tally = tallyZones(places);
    const nearest = new Map<string, number>();
    for (const p of places) {
      if (!p.location || !p.zones[0]?.trim()) continue;
      const km = haversineKm(point, p.location);
      if (km < (nearest.get(p.zones[0]) ?? Infinity)) nearest.set(p.zones[0], km);
    }
    const ranked = [...nearest].sort((a, b) => a[1] - b[1]);
    const mine = ranked[0] && ranked[0][1] <= IN_ZONE_KM ? ranked[0] : undefined;
    const others: NearLineZoneView[] = ranked
      .filter(([zone, km]) => zone !== mine?.[0] && km <= OTHER_ZONES_KM)
      .slice(0, OTHER_ZONES)
      .flatMap(([zone, km]) => {
        const v = viewOf(tally.get(zone)!);
        return v ? [{ ...v, km: rounded(km) }] : [];
      });
    if (mine) {
      const v = viewOf(tally.get(mine[0])!)!;
      return { zone: v.zone, ...(v.country ? { country: v.country } : {}), ...(v.near ? { near: v.near } : {}), shops: v.shops, hubs: v.hubs, km: rounded(mine[1]), others };
    }
    const named = await this.nameOf(point);
    // A name found for the place that is a zone of ours already, further off: the same word is the same zone, so it is said as that one.
    const known = named.zone ? tally.get(named.zone) : undefined;
    const near = named.zone ? townOf(named.zone, point, named.country) : undefined;
    return { ...named, ...(near ? { near } : {}), shops: known?.shops ?? 0, hubs: known?.hubs ?? 0, others };
  }

  /** What a place is called where nobody of ours is: by its address, by the towns we know, by the country's own zones. */
  private async nameOf(point: GeoPoint): Promise<{ zone?: string; country?: string }> {
    const parts = await this.addresses?.partsAt(point);
    const kept = this.maps?.zoneAnywhere(point);
    const country = parts?.country ?? kept?.country ?? countryNear(point);
    const zone = zoneOfAddress(parts) ?? nearestPlace(point, TOWN_WITHIN_KM, country)?.name ?? kept?.zone.name;
    return { ...(zone ? { zone } : {}), ...(country ? { country } : {}) };
  }

  /** How many shops and hubs of ours a zone of exactly this name has. */
  held(zone: string): { shops: number; hubs: number } {
    const t = tallyZones(this.places()).get(zone);
    return { shops: t?.shops ?? 0, hubs: t?.hubs ?? 0 };
  }

  /**
   * The lines with what each end reaches: for staff every line, for a fleet its own. An end can be put elsewhere while nothing goes on
   * the line: as long as it waits to be published, or where no shop and no hub is in the zone it names. A published line is staff's to change.
   */
  withReach(lines: readonly Corridor[], reader: { staff: boolean; managerDid?: string }): CorridorView[] {
    if (!reader.staff && !lines.some((c) => c.owner && c.owner.managerDid === reader.managerDid)) return [...lines];
    const tally = tallyZones(this.places());
    return lines.map((c) => {
      const own = Boolean(c.owner && c.owner.managerDid === reader.managerDid);
      if (!reader.staff && !own) return c;
      const end = (zone: string, pin?: GeoPoint): LineEndView => {
        const t = tally.get(zone);
        const v = t ? viewOf(t) : undefined;
        const point = pin ?? v?.centre;
        const near = point ? townOf(zone, point, t?.country) : undefined;
        const empty = !t?.shops && !t?.hubs;
        return { shops: t?.shops ?? 0, hubs: t?.hubs ?? 0, ...(point ? { point } : {}), ...(near ? { near } : {}), mayChange: c.status === 'proposed' || (reader.staff && empty) };
      };
      const origin = end(c.originZone, c.originPin);
      const dest = end(c.destZone, c.destPin);
      const reach: LineReachView = { origin, dest, ...(origin.point && dest.point ? { km: Math.round(haversineKm(origin.point, dest.point)) } : {}) };
      return { ...c, reach };
    });
  }
}

const rounded = (km: number): number => Math.round(km * 10) / 10;
