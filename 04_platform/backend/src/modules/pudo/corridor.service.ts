import { Injectable } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { randomBytes, randomInt } from 'crypto';
import { freshStickerCode, SECRET_LENGTH } from './sticker-proof';
import { BUS_MAX_KG } from './pudo.config';
import { Corridor, Driver, GeoPoint } from './pudo.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { corridorShown } from './load-shown';

/**
 * CorridorService (P-004, ↔ M3 DME light). No dynamic matchmaking: buses run static named corridors
 * between zone pairs; trucks are dispatched manually. Vehicle selection is a single heuristic —
 * total weight < 500 kg ⇒ Bus, else Truck — because the network optimises for resilience, not
 * optimisation. The same data graduates onto M3 dynamic matching in Phase 2.
 *
 * TWO KINDS OF CORRIDOR, ONE LOOKUP. The network draws its own; a fleet may PROPOSE a line it runs with its
 * own vehicles, which the network then publishes. Routing reads both the same way, because a shop taking a
 * parcel in does not care whose bus it is — and that is exactly why only the network may publish one: a
 * published line changes what every shop in its origin zone may accept.
 */
@Injectable()
export class CorridorService {
  // Durable: corridors are drawn from the operator console now, not only by seed scripts, and a route that
  // vanished on restart would silently stop every cross-zone take-in it was serving.
  private readonly corridors = new PersistentMap<string, Corridor>('pudo-corridors');
  // 2026-12-13 — durable, as the corridors are: the list of who may be handed other people's goods vanished on every restart.
  private readonly drivers = new PersistentMap<string, Driver>('pudo-corridor-drivers'); // keyed by badgeId

  /** Bus-vs-truck heuristic (M3 light). */
  chooseVehicle(totalWeightKg: number): 'bus' | 'truck' {
    return totalWeightKg < BUS_MAX_KG ? 'bus' : 'truck';
  }

  addCorridor(input: { name: string; originZone: string; destZone: string; originPin?: GeoPoint; destPin?: GeoPoint; vehicleType?: 'bus' | 'truck'; schedule?: string }): Corridor {
    const corridor: Corridor = {
      corridorId: `cor_${randomBytes(6).toString('hex')}`,
      name: input.name,
      originZone: input.originZone,
      destZone: input.destZone,
      ...pinned(input),
      vehicleType: input.vehicleType ?? 'bus',
      schedule: input.schedule ?? 'daily 08:00',
      status: 'active',
    };
    this.corridors.set(corridor.corridorId, corridor);
    return corridor;
  }

  /**
   * F1 — a fleet proposes a line it will run itself.
   *
   * PROPOSED, never active: nothing routes on it until the network publishes it. The refusals are the
   * ones a proposal can be certain about — both ends, two different zones, and a pair nobody already runs
   * or is waiting to run, because `forZones` takes the first match and a second line is one nobody reaches.
   */
  proposeLine(input: {
    managerDid: string;
    company: string;
    name?: string;
    originZone: string;
    destZone: string;
    originPin?: GeoPoint;
    destPin?: GeoPoint;
    vehicleType?: 'bus' | 'truck';
    schedule?: string;
    note?: string;
  }): Corridor {
    const origin = input.originZone?.trim();
    const dest = input.destZone?.trim();
    if (!origin || !dest) throw refused('FIELD_REQUIRED', said('refuse.corridor.aLineRunsFromOne'));
    if (origin === dest) throw refused('INVALID_INPUT', said('refuse.corridor.bothEndsAreTheSame'));
    this.refuseOccupied(origin, dest);
    const now = new Date().toISOString();
    const line: Corridor = {
      corridorId: `cor_${randomBytes(6).toString('hex')}`,
      name: input.name?.trim() || `${origin} → ${dest}`,
      originZone: origin,
      destZone: dest,
      ...pinned(input),
      vehicleType: input.vehicleType ?? 'bus',
      schedule: input.schedule?.trim() || 'daily 08:00',
      status: 'proposed',
      owner: { kind: 'fleet', managerDid: input.managerDid, company: input.company },
      proposedBy: input.managerDid,
      proposedAt: now,
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    };
    this.corridors.set(line.corridorId, line);
    return line;
  }

  /**
   * F2 — the network makes a proposed line real. Only from `proposed`: publishing a closed line would be
   * reopening it under a different name, and that is its own decision with its own button.
   */
  publish(corridorId: string, by?: string): Corridor {
    const corridor = this.requireCorridor(corridorId);
    if (corridor.status !== 'proposed') {
      throw refused('INVALID_STATE', said(corridor.status === 'active' ? 'refuse.corridor.isAlreadyPublished' : 'refuse.corridor.isClosedReopenItInstead', { name: corridor.name }));
    }
    // Asked again: the network may have drawn its own corridor on this pair since the fleet proposed.
    this.refuseOccupied(corridor.originZone, corridor.destZone, corridor.corridorId);
    corridor.status = 'active';
    corridor.publishedBy = by;
    corridor.publishedAt = new Date().toISOString();
    this.corridors.set(corridorId, corridor);
    return corridor;
  }

  /**
   * 2026-12-30 — AN END PUT IN ANOTHER ZONE. A line whose zone was typed and is nobody's ("nakuru" beside "Nakuru Town") was published and
   * never used, and could only be closed. Its end is put right while nothing can be on it: as long as the line waits to be published,
   * or where no shop and no hub is in the zone it names. Anywhere else it would move parcels that are already on their way: closed and
   * drawn anew. Refused before anything is written.
   */
  changeEnds(
    corridorId: string,
    input: { originZone?: string; destZone?: string; originPin?: GeoPoint; destPin?: GeoPoint },
    how: { by?: string; held: (zone: string) => { shops: number; hubs: number } },
  ): Corridor {
    const line = this.requireCorridor(corridorId);
    const origin = input.originZone?.trim() || line.originZone;
    const dest = input.destZone?.trim() || line.destZone;
    const moved = { origin: origin !== line.originZone, dest: dest !== line.destZone };
    if (line.status !== 'proposed') {
      for (const zone of [...(moved.origin ? [line.originZone] : []), ...(moved.dest ? [line.destZone] : [])]) {
        const { shops, hubs } = how.held(zone);
        if (shops || hubs) throw refused('INVALID_STATE', said('refuse.corridor.endInUse', { zone }));
      }
    }
    if (origin === dest) throw refused('INVALID_INPUT', said('refuse.corridor.bothEndsAreTheSame'));
    if ((moved.origin || moved.dest) && line.status !== 'blocked') this.refuseOccupied(origin, dest, corridorId);
    const { originPin, destPin, endsChangedBy: _was, ...rest } = line;
    // A pin belongs to the zone it was put in: an end moved without one has none, never the old place's.
    const pins = { originPin: input.originPin ?? (moved.origin ? undefined : originPin), destPin: input.destPin ?? (moved.dest ? undefined : destPin) };
    const next: Corridor = {
      ...rest,
      // A name nobody gave says the two zones, so it says the new ones.
      name: line.name === `${line.originZone} → ${line.destZone}` ? `${origin} → ${dest}` : line.name,
      originZone: origin,
      destZone: dest,
      ...pinned(pins),
      endsChangedAt: new Date().toISOString(),
      ...(how.by ? { endsChangedBy: how.by } : {}),
    };
    this.corridors.set(corridorId, next);
    return next;
  }

  setStatus(corridorId: string, status: 'active' | 'blocked'): Corridor {
    const corridor = this.requireCorridor(corridorId);
    // Opening a proposal through the close/reopen switch would publish it without anybody deciding to.
    if (corridor.status === 'proposed') throw refused('INVALID_STATE', said('refuse.corridor.hasNotBeenPublishedYet', { name: corridor.name }));
    corridor.status = status;
    this.corridors.set(corridorId, corridor);
    return corridor;
  }

  /** Find the active corridor serving a zone pair. */
  forZones(originZone: string, destZone: string): Corridor | undefined {
    return [...this.corridors.values()].find((c) => c.status === 'active' && c.originZone === originZone && c.destZone === destZone);
  }

  listCorridors(): Corridor[] {
    return [...this.corridors.values()];
  }

  /**
   * The list as one viewer may read it. A PROPOSED line is a fleet's plan, not yet network geography: its
   * own fleet and the operator see it, and nobody else — another fleet reading a competitor's intended
   * routes off an open list is a leak, not a feature.
   *
   * 2026-12-08 — and who of staff published a line is staff's alone: everybody else reads that it is published, and when, on a
   * copy without the name (load-shown.ts).
   */
  visibleTo(managerDid: string | undefined, operator: boolean): Corridor[] {
    return this.listCorridors()
      .filter((c) => operator || c.status !== 'proposed' || (managerDid !== undefined && c.owner?.managerDid === managerDid))
      .map((c) => corridorShown(c, operator ? 'staff' : 'party'));
  }

  requireCorridor(corridorId: string): Corridor {
    const corridor = this.corridors.get(corridorId);
    if (!corridor) throw refused('NOT_FOUND', said('refuse.corridor.corridorNotFound', { corridorId }));
    return corridor;
  }

  /**
   * A corridor a driver of this fleet may be put on: published, and either the network's or the fleet's own.
   * An independent driver (no fleet) may use the network's corridors only.
   */
  requireUsableBy(corridorId: string, managerDid: string | undefined): Corridor {
    const corridor = this.requireCorridor(corridorId);
    if (corridor.status === 'proposed') throw refused('INVALID_STATE', said('refuse.corridor.hasNotBeenPublishedBy', { name: corridor.name }));
    if (corridor.owner && corridor.owner.managerDid !== managerDid) {
      throw refused('FORBIDDEN', said('refuse.corridor.isSLineOnlyIts', { name: corridor.name, company: corridor.owner.company }));
    }
    return corridor;
  }

  addDriver(input: { driverDid?: string; name: string; corridorId: string; vehicleType?: 'bus' | 'truck'; capacityKg?: number; badgeId?: string }): Driver {
    this.requireCorridor(input.corridorId);
    // 2026-12-13 — a badge already on the list is refused, never written over: the card in that driver's hand would stop.
    const given = input.badgeId?.trim().toUpperCase();
    if (given && this.drivers.get(given)) throw refused('CONFLICT', said('refuse.corridor.busBadgeTaken', { badge: given }), { field: 'badgeId' });
    const driver: Driver = {
      driverDid: input.driverDid?.trim() || `did:glos:bus-${randomBytes(6).toString('hex')}`,
      // 2026-12-04 — in capitals, as every counter sends a badge (the second review of 12-04: one added in small letters was
      // never found again).
      badgeId: given || `BADGE-${randomBytes(4).toString('hex').toUpperCase()}`,
      name: input.name,
      corridorId: input.corridorId,
      vehicleType: input.vehicleType ?? 'bus',
      capacityKg: input.capacityKg ?? 800,
      ...freshCard(),
      cardIssuedAt: new Date().toISOString(),
    };
    driver.cardQr = cardQrOf(driver);
    this.drivers.set(driver.badgeId, driver);
    return driver;
  }

  /**
   * 2026-12-13 — A NEW CARD FOR A BUS DRIVER: lost, or its code seen by somebody else. The old code and QR code stop at once; staff
   * print the new card. Why is kept with who did it. Refused, before anything changes, without why or for a badge not on the list.
   */
  newCard(badgeId: string, why: string | undefined, by?: string): Driver {
    const reason = why?.trim();
    if (!reason) throw refused('REASON_REQUIRED', said('refuse.corridor.busCardWhy'));
    const driver = this.driverByBadge(badgeId);
    if (!driver) throw refused('NOT_FOUND', said('refuse.parcel.unknownDriverBadgeNotARegistered'), { field: 'badgeId' });
    const at = new Date().toISOString();
    const next: Driver = { ...driver, ...freshCard(), cardIssuedAt: at, cardHistory: [...(driver.cardHistory ?? []), { at, ...(by ? { by } : {}), why: reason.slice(0, 200) }].slice(-20) };
    next.cardQr = cardQrOf(next);
    this.drivers.set(next.badgeId, next);
    return next;
  }

  /** Validate a scanned driver badge against the whitelist (handover step 2.1). */
  driverByBadge(badgeId: string): Driver | undefined {
    return this.drivers.get(badgeId?.trim().toUpperCase() ?? '');
  }

  listDrivers(): Driver[] {
    return [...this.drivers.values()];
  }

  /** Nothing else may stand on a pair that is already run, or waiting to be. A closed one is not in the way. */
  private refuseOccupied(originZone: string, destZone: string, except?: string): void {
    const clash = this.listCorridors().find(
      (c) => c.corridorId !== except && c.status !== 'blocked' && c.originZone === originZone && c.destZone === destZone,
    );
    if (clash) {
      throw refused(
        'DUPLICATE',
        said(clash.status === 'proposed' ? 'refuse.corridor.alreadyWaitsToRunFromTo' : 'refuse.corridor.alreadyRunsFromTo', { name: clash.name, originZone, destZone }),
      );
    }
  }
}

/** The pins given, and only a point: nothing else that came with one is kept. */
function pinned(input: { originPin?: GeoPoint; destPin?: GeoPoint }): Pick<Corridor, 'originPin' | 'destPin'> {
  const at = (p: GeoPoint) => ({ lat: p.lat, lng: p.lng });
  return { ...(input.originPin ? { originPin: at(input.originPin) } : {}), ...(input.destPin ? { destPin: at(input.destPin) } : {}) };
}

/** 2026-12-13 — a bus driver's card: a six-digit code to type after the badge, and a secret its QR code carries after that. */
function freshCard(): { cardCode: string; cardSecret: string } {
  return { cardCode: String(randomInt(0, 1_000_000)).padStart(6, '0'), cardSecret: freshStickerCode(SECRET_LENGTH) };
}

/** What the card's QR code holds: the badge and its code, as a counter types them, and the secret after them (as a fleet pass's). */
export function cardQrOf(driver: Pick<Driver, 'badgeId' | 'cardCode' | 'cardSecret'>): string | undefined {
  return driver.cardCode && driver.cardSecret ? `${driver.badgeId}-${driver.cardCode}:${driver.cardSecret}` : undefined;
}
