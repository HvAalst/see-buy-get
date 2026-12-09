import { Injectable, Optional } from '@nestjs/common';
import { refused } from './notice-words/refuse';
import { said, type Said } from './notice-words/say';
import { CallOffService } from './call-off.service';
import { HubCheckInService } from './hub-check-in.service';
import { overDwell, waitedLongForDriver, waitingForDriverSince } from './hub-attention';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';
import type { HubAttentionRow, HubAttentionView, Parcel } from './pudo.types';
import { ToteService } from './tote.service';

/** The most rows the list carries at once; the count says how many there are. */
export const ATTENTION_MOST = 300;

/**
 * 2026-12-08 — WHAT NEEDS ATTENTION AT A HUB (hub plan part 6: "One list at the hub: parcels over the hub's dwell limit, short and
 * extra from check-in, bags waiting for room, tamper holds, relabels due and set-asides. Each row carries the act that clears it.
 * The same rows still raise flags for SeeBuyGet staff, as now."). For a standard hub and a sort centre; a small hub sees nothing
 * new (the plan's table: its exceptions stay on Home as they are).
 *
 * Nothing here is a new rule: each row is read by the test that already decides it — the tamper hold on the unit, the moves the
 * server asked of the floor (part 2), the parcel called off here under its old label, the check-in's short and extra (part 4), the
 * dwell limit and the closed bag's wait as the staff flags read them (hub-attention.ts), the bag held for room or hours (part 5).
 * A parcel or bag is on the list once, under the first of these that holds it, in that order: the row that says what to do now.
 * Tamper holds are released by our operations staff, as now (D12): the hub's row says to keep it apart, and nothing releases it.
 * 2026-12-09 — and two more (the owner's answer H5): a box called off here kept aside for its return load's driver, and a parcel set
 * aside for the route's carrier going abroad — each read by what already decides it (CallOffService.handoversAt, the parcel's
 * border leg as refuseIfForCarrier reads it).
 */
@Injectable()
export class HubAttentionService {
  constructor(
    private readonly mdps: MdpService,
    private readonly parcels: ParcelService,
    private readonly totes: ToteService,
    @Optional() private readonly checkIns?: HubCheckInService,
    // 2026-12-09 — the boxes kept aside for a load's driver (the owner's answer H5).
    @Optional() private readonly callOffs?: CallOffService,
  ) {}

  /** The hub's list, each group the oldest first; a move's why said by `say` in the reader's language. */
  of(mdpId: string, say: (s: Said | string) => string, now: number = Date.now()): HubAttentionView {
    this.mdps.require(mdpId);
    const level = this.mdps.levelOf(mdpId).level;
    if (level === 'thin') return { mdpId, level, on: false, count: 0, items: [] };

    const taken = new Set<string>();
    const rows: HubAttentionRow[] = [];
    /** One group of rows: each kept where nothing before it holds the same parcel or bag, the oldest first. */
    const add = (group: Array<{ keys: string[]; row: HubAttentionRow }>) => {
      for (const { keys, row } of group.sort((a, b) => a.row.since.localeCompare(b.row.since))) {
        if (keys.some((k) => taken.has(k))) continue;
        keys.forEach((k) => taken.add(k));
        rows.push(row);
      }
    };
    const here = this.parcels.atHub(mdpId, 'At_MDP');
    const bags = this.totes.atLocation(mdpId);
    const bagOf = new Map(bags.map((t) => [t.toteId, t.code]));

    // Held under the tamper protocol: kept apart where it stands; operations release it (D12).
    add([
      ...here.filter((p) => p.held).map((p) => ({ keys: [`p:${p.parcelId}`], row: { kind: 'held' as const, act: 'apart' as const, parcelId: p.parcelId, since: p.held!.since, held: p.held } })),
      ...bags.filter((t) => t.held).map((t) => ({ keys: [`b:${t.code}`], row: { kind: 'held' as const, act: 'apart' as const, bag: t.code, since: t.held!.since, held: t.held } })),
    ]);
    // The moves the server asked of the floor (part 2): made, then said done.
    add(
      this.mdps.movesOf(mdpId).map(({ mdpId: _hub, why, ...m }) => ({
        keys: m.parcelId ? [`p:${m.parcelId}`] : m.bag ? [`b:${m.bag}`] : [`m:${m.moveId}`],
        row: { kind: 'move' as const, act: 'done' as const, ...(m.parcelId ? { parcelId: m.parcelId } : {}), ...(m.bag ? { bag: m.bag } : {}), since: m.at, move: { ...m, ...(why !== undefined ? { why: say(why) } : {}) } },
      })),
    );
    // Called off here, wearing its old label: its new label printed and put over, then sorted (the Sort screen's list).
    add(here.filter((p) => p.returnOf && !p.toteId).map((p) => ({ keys: [`p:${p.parcelId}`], row: { kind: 'relabel' as const, act: 'print' as const, parcelId: p.parcelId, oldId: p.returnOf!.parcelId, since: p.returnOf!.at || cameAt(p) } })));
    // 2026-12-09 — called off here and going back to its store's door as a load (the owner's answer H5): handed to that load's
    // driver, their pass scanned, once a driver has taken the load — until then a driver acts first, and nothing is the hub's to do.
    add(
      (this.callOffs?.handoversAt(mdpId) ?? []).map((h) => ({
        keys: [`p:${h.parcelId}`],
        row: { kind: 'handover' as const, act: h.load.status === 'claimed' ? ('hand' as const) : ('wait' as const), parcelId: h.parcelId, load: h.load.code, since: h.calledOffAt },
      })),
    );
    // 2026-12-09 — set aside from the sort, going abroad from here with the route's carrier (H5): handed to it under its reference.
    // Before "late": such a parcel is never sorted here, so "Sort it" would be the wrong act for it.
    add(
      here
        .filter((p) => p.border && !p.border.handed && p.border.departure.mdpId === mdpId && !p.toteId)
        .map((p) => ({ keys: [`p:${p.parcelId}`], row: { kind: 'abroad' as const, act: 'carrier' as const, parcelId: p.parcelId, carrier: p.border!.carrier.name, to: p.border!.to, since: cameAt(p) } })),
    );
    // Short and extra from check-in (part 4): found once sorted here; else seen to by the hub's people.
    add(
      (this.checkIns?.loose(mdpId, (id) => this.goneFrom(id, mdpId), now) ?? []).map((l) => ({
        keys: [`p:${l.parcelId}`],
        row: { kind: l.kind, act: 'seen' as const, parcelId: l.parcelId, bag: l.checkIn.code, checkInId: l.checkIn.checkInId, ...(l.checkIn.closedBy?.place ? { fromPlace: l.checkIn.closedBy.place } : {}), since: l.checkIn.closedAt! },
      })),
    );
    // Over the hub's dwell limit (the Stuck_At_MDP rule): sorted, or — in a bag already — its bag loaded.
    add(
      here
        .filter((p) => overDwell(p, now))
        .map((p) => {
          const bag = p.toteId ? bagOf.get(p.toteId) : undefined;
          return { keys: [`p:${p.parcelId}`], row: { kind: 'late' as const, act: p.toteId ? ('load' as const) : ('sort' as const), parcelId: p.parcelId, ...(bag ? { bag } : {}), since: cameAt(p) } };
        }),
    );
    // A closed bag no driver has come for (the Bags_Waiting rule): loaded when one does.
    add(
      bags.flatMap((t) => {
        const since = waitingForDriverSince(t);
        if (!since || !waitedLongForDriver((now - Date.parse(since)) / 3_600_000)) return [];
        return [{ keys: [`b:${t.code}`], row: { kind: 'driver' as const, act: 'load' as const, bag: t.code, ...(t.destinationLabel ? { to: t.destinationLabel } : {}), since } }];
      }),
    );
    // Held for room — or the hours — at the hub it goes to: it goes on by itself.
    add(
      bags
        .filter((t) => t.waitsForRoom && t.status === 'available')
        .map((t) => ({ keys: [`b:${t.code}`], row: { kind: 'room' as const, act: 'wait' as const, bag: t.code, to: t.waitsForRoom!.hubName, ...(t.waitsForRoom!.opensAt ? { opensAt: t.waitsForRoom!.opensAt } : {}), since: t.waitsForRoom!.since } })),
    );
    return { mdpId, level, on: true, count: rows.length, items: rows.slice(0, ATTENTION_MOST), ...(rows.length > ATTENTION_MOST ? { cut: true } : {}) };
  }

  /** One of the hub's people says a short or extra parcel is seen to: off the list. The list as it is then. */
  seeTo(mdpId: string, checkInId: string, parcelId: string, by: string, say: (s: Said | string) => string, now: number = Date.now()): HubAttentionView {
    this.mdps.require(mdpId);
    if (!this.checkIns) throw refused('NOT_FOUND', said('refuse.mdp.attentionNotFound', { parcelId }), { parcelId });
    this.checkIns.seeTo(mdpId, checkInId, parcelId, by, now);
    return this.of(mdpId, say, now);
  }

  /** A short parcel the records have away from this hub since (sent on, declared lost): not the hub's to look for now. */
  private goneFrom(parcelId: string, mdpId: string): boolean {
    let p: Parcel;
    try {
      p = this.parcels.get(parcelId);
    } catch {
      return false; // a parcel the store does not know stays short
    }
    return !(p.status === 'At_MDP' && p.atMdpId === mdpId);
  }
}

/** When a parcel came onto this hub's floor: its last arrival scan here, or its last scan. */
function cameAt(p: Pick<Parcel, 'scans'>): string {
  const scans = p.scans ?? [];
  return [...scans].reverse().find((s) => s.status === 'At_MDP')?.at ?? scans[scans.length - 1]?.at ?? new Date(0).toISOString();
}
