import { Injectable, Optional } from '@nestjs/common';
import { StaffCountryRegistry } from '../../foundation/auth/staff-country.registry';
import type { RecordKind } from '../../foundation/auth/staff-country-sources';
import { EVERY_COUNTRY, reaches } from '../../foundation/auth/staff-countries';
import { AgentService } from './agent.service';
import { ParcelService, dueShown } from './parcel.service';
import { CorridorService } from './corridor.service';
import { agentLedgerCurrencyOf, WalletGateService } from './wallet-gate.service';
import { DispatchService } from './dispatch.service';
import { ToteService } from './tote.service';
import { FINDING_WORDS } from './tamper.types';
import { isCollectable, type Parcel, type PudoLedgerEntry } from './pudo.types';
import { scanSaid, scanShown } from './load-shown';
import type { SayWhy } from './notice-words/refuse';

/**
 * A parcel's way as staff read it (2026-11-06, movement unification): its plan's stops — passed, where it is, next, later —
 * the time promised and, where the plan was made again, the time now expected; and each step it took off its plan.
 */
export interface ParcelWay {
  stops: Array<{ label: string; kind: 'shop' | 'hub' | 'dock'; state: 'passed' | 'here' | 'next' | 'later' }>;
  promisedAt: string;
  expectedAt?: string;
  heading?: { to: string; reason: string; note?: string };
  offPlan: Array<{ at: string; kind: 'decision' | 'arrival' | 'system'; where: string; planned?: string; took: string; reason: string; note?: string; by?: string }>;
}
import { HELD_BY_WORDS } from './load-detention.types';
import { wayKindOf, wayStateOf } from './parcel-way';
import { VendorService } from './vendor.service';
import { MdpService } from './mdp.service';
import { FleetService } from './fleet.service';
import { DriverService } from './driver.service';
import { ShopChoiceService } from './shop-choice.service';
import { unconfirmedPast } from './hub-down.types';
import { AGENT_ONLINE_H, CARGO_AFTER_SHIFT_MIN, CONNECTIVITY_LOSS_H, GHOST_BUS_H, NOT_SEEN_H, STAGNANT_INVENTORY_H , NEVER_DROPPED_H, UNCOLLECTED_H} from './pudo.config';
import { hoursAtHub, overDwell, waitedLongForDriver, waitingForDriverSince } from './hub-attention';
import { LeftAboardService } from './left-aboard.service';
import { SALE_STAFF_MIN } from './sale.types';
import type { LeftAboardWhy } from './pudo.types';

/** 2026-12-17 — why bags were kept aboard (E13), as a Cargo_After_Shift case says it (the console's panel says it in the reader's words). */
const KEPT_WHY: Record<LeftAboardWhy, string> = {
  several_days: 'a run over several days',
  breakdown: 'a breakdown',
  closed: 'the hub or shop was closed',
  other: 'another reason',
  staff: 'ended by staff',
  system: 'ended for the driver',
};

export interface PudoFlag {
  type: 'Load_Not_Arrived' | 'Load_Not_Taken' | 'Sale_Unanswered' | 'Stagnant_Inventory' | 'Ghost_Bus' | 'Stuck_At_MDP' | 'Uncollected' | 'Never_Dropped_Off' | 'Connectivity_Loss' | 'Blocked_Corridor' | 'Buyer_Dispute' | 'Short_Shipped' | 'Temp_Breach' | 'Not_Seen' | 'Pilot_Off_Target' | 'Tamper_Hold' | 'Held_By_Authority' | 'Bags_Waiting' | 'Cargo_After_Shift' | 'Shop_Found_Shut' | 'Hub_Down_Unconfirmed' | 'Not_Ordered';
  subject: string;
  detail: string;
  ageHours?: number;
}

const hoursSince = (iso?: string): number => (iso ? (Date.now() - new Date(iso).getTime()) / 3_600_000 : 0);

/** A moment as the flags say it: the day and the time, in UTC. */
const utc = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;

/**
 * The reading that broke the band, said with its own time — and, where it was read with no signal (round 24), that we
 * heard of it later: a breach learned of late is not a load too warm right now.
 */
function breachWords(r: { celsius: number; at: string; receivedAt?: string } | undefined): string {
  if (!r) return '';
  return `: ${r.celsius} °C at ${utc(r.at)}${r.receivedAt ? ` — read with no signal; reached us ${utc(r.receivedAt)}` : ''}`;
}

/**
 * MonitorService (P-006, ↔ M7/M4/SSE light). The exception-management half of the Control Tower done
 * with time windows instead of AI: Stagnant Inventory (> 48 h At_PUDO), Ghost Bus (> 6 h On_Bus),
 * Connectivity Loss (agent no-ping > 2 h), Blocked Corridor. Also serves the operator dashboard KPIs,
 * the finance health roll-up, and the User/Support parcel timeline.
 */
@Injectable()
export class MonitorService {
  constructor(
    private readonly agents: AgentService,
    private readonly parcels: ParcelService,
    private readonly corridors: CorridorService,
    private readonly gate: WalletGateService,
    private readonly dispatch: DispatchService,
    private readonly totes: ToteService,
    // 2026-11-06 — a store's own place, named in a flag about its bags. Optional for the tests that build this without it.
    @Optional() private readonly vendors?: VendorService,
    // 2026-11-06 — a hub, named in a flag about the bags on its floor waiting for a driver. Optional likewise.
    @Optional() private readonly mdps?: MdpService,
    // 2026-11-06 — drivers whose day has ended with cargo aboard. Optional likewise.
    @Optional() private readonly fleet?: FleetService,
    @Optional() private readonly drivers?: DriverService,
    // 2026-11-06 — shops a driver found shut. Optional likewise.
    @Optional() private readonly shopChoices?: ShopChoiceService,
    // 2026-12-17 — bags kept aboard when a shift ended, with why (E13): a line from the next morning, not half an hour after.
    @Optional() private readonly leftAboard?: LeftAboardService,
    // 2026-12-23 — which countries a record touches, for figures worked out over the reader's own (staff-country.registry.ts).
    @Optional() private readonly countries?: StaffCountryRegistry,
  ) {}

  /**
   * 2026-12-23 — THE RECORDS A READER'S FIGURES ARE WORKED OUT OVER (the owner: "always specific per country"): with no scope, all of
   * them; else those that touch one of its countries, by the same rule their lists are kept to. A record whose country cannot be told is
   * nobody's but somebody's who works everywhere.
   */
  private touches(scope: readonly string[] | null, kind: RecordKind, id: string | undefined, held?: unknown): boolean {
    if (!scope) return true;
    const touched = this.countries?.countriesOf(kind, id, held);
    return Boolean(touched && (touched.includes(EVERY_COUNTRY) || reaches(scope, touched)));
  }

  /** The parcels of a reader's countries, for a figure another service adds up (JourneyPlanService.lanes). */
  parcelsWithin(scope: readonly string[] | null): (p: Parcel) => boolean {
    return (p) => this.touches(scope, 'parcel', p.parcelId, p);
  }

  /** Time-window auto-flags — 'what's on fire' (Ch 14). */
  flags(): PudoFlag[] {
    const flags: PudoFlag[] = [];

    for (const p of this.parcels.list({ status: 'At_PUDO' })) {
      const age = hoursSince(p.acceptedAt);
      if (age > STAGNANT_INVENTORY_H) flags.push({ type: 'Stagnant_Inventory', subject: p.parcelId, detail: `At_PUDO ${Math.round(age)}h`, ageHours: Math.round(age) });
      // S25: a parcel a bus knowingly left behind — surfaced the instant it happens, not after 48 h.
      if (p.shortShippedAt) flags.push({ type: 'Short_Shipped', subject: p.parcelId, detail: `left behind at handover · ${p.shortShipReason ?? 'not loaded'}`, ageHours: Math.round(hoursSince(p.shortShippedAt)) });
    }
    for (const p of this.parcels.list({ status: 'On_Bus' })) {
      const age = hoursSince(p.handedToBusAt);
      if (age > GHOST_BUS_H) flags.push({ type: 'Ghost_Bus', subject: p.parcelId, detail: `On_Bus ${Math.round(age)}h`, ageHours: Math.round(age) });
    }
    /**
     * NOT SEEN FOR A WEEK (the user, 2026-10-18): a parcel on its way — at a shop, on a bus, at a hub — with no scan for
     * `NOT_SEEN_H`. The case is the search; staff declare it lost from it, or note where it is. Read from the LAST SCAN,
     * whatever the status: the windows above are each one state's, and a parcel can pass between states and then stop.
     * A parcel on a collection shelf is not here: it is where the shop put it, waiting for its owner (Uncollected).
     */
    for (const status of ['At_PUDO', 'On_Bus', 'At_MDP'] as const) {
      for (const p of this.parcels.list({ status })) {
        const last = p.scans[p.scans.length - 1];
        const age = hoursSince(last?.at ?? p.acceptedAt);
        if (age <= NOT_SEEN_H) continue;
        // Where it was last seen, in words: a shop by its name, a hub by its own (its scans carry it); never a DID.
        const by = last?.by?.startsWith('did:') ? this.agents.find(last.by)?.shopName : last?.by;
        const step = !last || last.status === 'CREATED' ? 'taken in' : last.status;
        flags.push({ type: 'Not_Seen', subject: p.parcelId, detail: `no scan for ${Math.floor(age / 24)} days · last ${step}${by ? ` at ${by}` : ''}`, ageHours: Math.round(age) });
      }
    }
    /**
     * The state nothing watched.
     *
     * Every state a parcel passes THROUGH had a window — 48 h at a shop, 6 h on a bus, 12 h at a hub —
     * and the one state it can sit in for ever had none. A parcel nobody collects holds a shelf slot
     * indefinitely, and the shelf is what decides whether a shop can take anything new at all, so each
     * one quietly costs the network a slot in a shop that has six or nine.
     *
     * Aged from the ARRIVAL scan rather than from `acceptedAt`: a parcel that took a week to cross the
     * country has not been uncollected for a week, and dating it from the mint would flag the network's
     * own slowness as the receiver's.
     */
    // 'Unclaimed' is the fact now, so the flag reads it instead of recomputing it. Ready_For_Pickup is
    // still scanned beside it, because a parcel is only unclaimed once the sweep has reached it and an
    // operator must not be blind to one in the gap between two ticks.
    for (const p of [...this.parcels.list({ status: 'Ready_For_Pickup' }), ...this.parcels.list({ status: 'Unclaimed' })]) {
      const age = hoursSince(p.readyAt ?? p.scans[p.scans.length - 1]?.at);
      if (age > UNCOLLECTED_H) {
        flags.push({ type: 'Uncollected', subject: p.parcelId, detail: `waiting at ${p.destZone ?? 'the shop'} ${Math.round(age / 24)}d · shelf ${p.binSlot ?? '—'}`, ageHours: Math.round(age) });
      }
    }
    /**
     * Minted, billed, and never handed over.
     *
     * The vendor's money is taken at mint, so a shipment that never starts is a merchant paying for
     * nothing — and `Created` was the other state with no watch on it. The way out already existed
     * (`cancel` accepts Created and reverses the charge); what was missing was anybody noticing.
     */
    for (const p of this.parcels.list({ status: 'Created' })) {
      const age = hoursSince(p.acceptedAt);
      if (age > NEVER_DROPPED_H) {
        flags.push({ type: 'Never_Dropped_Off', subject: p.parcelId, detail: `minted ${Math.round(age)}h ago and never dropped off${p.vendorId ? ' · the store has been billed' : ''}`, ageHours: Math.round(age) });
      }
    }
    // 2026-12-08 — the one rule the hub's own "Needs attention" list reads too (hub-attention.ts; hub plan part 6).
    const now = Date.now();
    for (const p of this.parcels.list({ status: 'At_MDP' })) {
      const age = hoursAtHub(p, now); // since the drop/sort scan at the hub
      if (overDwell(p, now)) flags.push({ type: 'Stuck_At_MDP', subject: p.parcelId, detail: `At_MDP ${Math.round(age)}h`, ageHours: Math.round(age) });
    }
    for (const a of this.agents.list()) {
      const age = hoursSince(a.lastPingAt);
      if (age > CONNECTIVITY_LOSS_H && a.status !== 'DRAFT' && a.status !== 'KYC_PENDING') flags.push({ type: 'Connectivity_Loss', subject: a.shopName, detail: `No ping ${Math.round(age)}h`, ageHours: Math.round(age) });
    }
    for (const c of this.corridors.listCorridors()) {
      if (c.status === 'blocked') flags.push({ type: 'Blocked_Corridor', subject: c.name, detail: `${c.originZone} → ${c.destZone} blocked` });
    }
    // S23 (O3): every dispute — vendor order OR peer send — surfaces to the control tower here. The
    // vendor is additionally notified out-of-band via the S15 callback; a peer send lands only here + on
    // the sender's own parcel list, so this flag is the ops-side catch-all a buyer dispute routes to.
    for (const p of this.parcels.list({ status: 'Disputed' })) {
      flags.push({ type: 'Buyer_Dispute', subject: p.parcelId, detail: `${p.vendorId ? 'vendor order' : 'peer send'} · ${p.buyerDisputeReason ?? p.disputeReason ?? 'disputed'}` });
    }
    // 2026-12-14 — "I NEVER ORDERED THIS" (the owner: "fix weaknesses as recommended"): the receiver's answer was only a note on
    // the parcel, and nobody was told. It is a claim against whoever sent it, so a person looks, as at a buyer's dispute: a case
    // while the parcel waits on its shelf, which closes itself once it is collected, sent back or closed by staff.
    for (const p of [...this.parcels.list({ status: 'Ready_For_Pickup' }), ...this.parcels.list({ status: 'Unclaimed' })]) {
      if (p.receiverResponse?.choice !== 'not-mine') continue;
      const shop = p.destAgentDid ? this.agents.find(p.destAgentDid)?.shopName : undefined;
      flags.push({ type: 'Not_Ordered', subject: p.parcelId, detail: `receiver says they never ordered it · ${p.vendorId ? 'vendor order' : 'peer send'}${shop ? ` · at ${shop}` : ''}`, ageHours: Math.round(hoursSince(p.receiverResponse.at)) });
    }
    // 2026-12-30 — SOLD IN A CHAT, ITS BUYER SAYS THEY PAID AND ITS SELLER HAS NOT SAID THE MONEY IS THERE (sale.service.ts): somebody is
    // standing at a counter, or went home without their parcel. The case clears itself when the seller, or one of us, answers.
    for (const p of [...this.parcels.list({ status: 'Ready_For_Pickup' }), ...this.parcels.list({ status: 'Unclaimed' })]) {
      const s = p.sale;
      if (!s?.waitingSince || s.paidAt || now - Date.parse(s.waitingSince) < SALE_STAFF_MIN * 60_000) continue;
      const shop = p.destAgentDid ? this.agents.find(p.destAgentDid)?.shopName : undefined;
      flags.push({ type: 'Sale_Unanswered', subject: p.parcelId, detail: `buyer says ${s.currency} ${s.total} is paid · seller has not confirmed it${shop ? ` · at ${shop}` : ''}`, ageHours: Math.round(hoursSince(s.waitingSince)) });
    }
    // S33b: a cold-chain freight whose temperature left the safe band in transit — the chain is broken, the
    // cargo suspect. Surfaced while it is still moving so an operator can act (reroute, alert the shipper).
    for (const f of this.dispatch.listFreight({ status: 'in_transit' })) {
      if (f.tempBreached) flags.push({ type: 'Temp_Breach', subject: f.code, detail: `cold-chain freight to ${f.destLabel} broke its temperature band${breachWords(f.tempReadings?.find((r) => r.breach))}` });
    }
    // Round 35 — a unit held under the tamper protocol: operations is told before anybody takes custody of it, and the
    // case stays until operations releases it (TamperService.release closes it with the reason).
    for (const f of this.dispatch.listFreight()) {
      if (f.held) flags.push({ type: 'Tamper_Hold', subject: f.code, detail: `load to ${f.destLabel} · ${FINDING_WORDS[f.held.finding]} · ${f.held.where}`, ageHours: Math.round(hoursSince(f.held.since)) });
    }
    // A load held by the police, customs or another authority, as its driver said: operations calls the driver. The case
    // clears itself when the driver says it was let go.
    for (const f of this.dispatch.listFreight({ status: 'in_transit' })) {
      const h = this.dispatch.heldByAuthority(f);
      if (h) flags.push({ type: 'Held_By_Authority', subject: f.code, detail: `load to ${f.destLabel} · held by ${HELD_BY_WORDS[h.by]}${h.who ? ` (${h.who})` : ''}${h.note ? ` · “${h.note}”` : ''}`, ageHours: Math.round(hoursSince(h.since)) });
    }
    // 2026-12-23 — a load past the time it was to arrive, from when its driver was asked and its sender told (load-overdue.ts): somebody
    // calls the driver. The case clears itself when it is delivered, or when the driver gives another time.
    for (const f of this.dispatch.listFreight({ status: 'in_transit' })) {
      const o = this.dispatch.overdueForStaff?.(f);
      if (o) flags.push({ type: 'Load_Not_Arrived', subject: f.code, detail: `load to ${f.destLabel} · expected ${utc(o.expectedAt)}${f.overdue?.said ? ', as its driver said' : ''} · not delivered`, ageHours: o.hours });
    }
    // 2026-12-29 — a load no driver takes, from when whoever sent it was told (load-untaken.ts): somebody who knows the fleets there calls
    // one. The case clears itself when a driver takes it, or when its sender changes something or takes it back.
    for (const { load, hours, since } of this.dispatch.untakenForStaff?.() ?? []) {
      flags.push({ type: 'Load_Not_Taken', subject: load.code, detail: `load to ${load.destLabel} · ${load.scheduledPickupAt ? `to be picked up ${utc(load.scheduledPickupAt)}` : `offered since ${utc(since)}`} · no driver took it`, ageHours: hours });
    }
    for (const t of this.totes.list()) {
      if (t.held) flags.push({ type: 'Tamper_Hold', subject: t.code, detail: `bag of ${t.parcels.length} · ${FINDING_WORDS[t.held.finding]} · ${t.held.where}`, ageHours: Math.round(hoursSince(t.held.since)) });
    }
    flags.push(...this.bagsWaiting());
    flags.push(...this.cargoAfterShift());
    flags.push(...this.shopsFoundShut());
    flags.push(...this.hubsDownUnconfirmed());
    for (const p of this.parcels.list()) {
      if (p.held) flags.push({ type: 'Tamper_Hold', subject: p.parcelId, detail: `parcel${p.sscc ? ` ${p.sscc}` : ''} · ${FINDING_WORDS[p.held.finding]} · ${p.held.where}`, ageHours: Math.round(hoursSince(p.held.since)) });
    }
    return flags;
  }

  /**
   * 2026-11-06 — CLOSED BAGS WAITING LONG FOR A DRIVER (the owner: "go ahead"), at a shop or a store's own place: closed bags
   * no driver has come for in BAGS_WAITING_H. Each holds the corner the place said it has — or, past it, a place it works
   * in, so it cannot open another. One flag a place: how many, the oldest one's wait, and its corner. A bag held for room
   * at a full hub is not here: its holder was told, and it goes on by itself when there is room (MdpService.letWaitingGo).
   */
  /**
   * 2026-11-06 — THE CLOSED BAGS AT A PLACE, by the name its Bags_Waiting case carries: a shop's, a store's own place's, or a
   * hub's (the owner: "I follow point 1 to 6" — bags waiting at a hub get what a shop's get).
   * Each with where it goes, how long it has waited, whether a driver is coming for it, and whether it was offered further
   * away already. The oldest first.
   */
  bagsAt(place: string, now: number = Date.now()): Array<{ code: string; destination?: string; waitedHours: number; claimed: boolean; offeredWide: boolean }> {
    const ids = new Set<string>([
      ...this.agents.list().filter((a) => a.shopName === place).map((a) => a.did),
      ...(this.vendors?.list() ?? []).filter((v) => v.collection?.label === place).map((v) => v.did),
      ...(this.mdps?.list() ?? []).filter((m) => m.name === place).map((m) => m.mdpId),
    ]);
    return this.totes
      .list()
      .filter((t) => ids.has(t.locationId) && (t.status === 'available' || t.status === 'claimed') && !t.held)
      .map((t) => {
        const since = t.sealedAt ?? t.availableAt;
        return { code: t.code, ...(t.destinationLabel ? { destination: t.destinationLabel } : {}), waitedHours: since ? Math.floor((now - Date.parse(since)) / 3_600_000) : 0, claimed: t.status === 'claimed', offeredWide: Boolean(t.offeredWideAt) };
      })
      .sort((a, b) => b.waitedHours - a.waitedHours);
  }

  /**
   * 2026-11-06 — A DRIVER WHOSE DAY HAS ENDED WITH BAGS OR PARCELS STILL IN THEIR HANDS (the owner: "I follow point 1 to 6"):
   * the shift ended CARGO_AFTER_SHIFT_MIN ago or more, no new one begun, and bags aboard, bags claimed and not collected, or
   * parcels handed to them loose. Somebody calls the driver. One flag per driver, named by their pass.
   */
  private cargoAfterShift(now: number = Date.now()): PudoFlag[] {
    if (!this.fleet) return [];
    const lastEnded = new Map<string, string>();
    for (const a of this.fleet.list({ status: 'ended' })) {
      if (!a.endedAt) continue;
      const was = lastEnded.get(a.driverDid);
      if (!was || Date.parse(a.endedAt) > Date.parse(was)) lastEnded.set(a.driverDid, a.endedAt);
    }
    if (!lastEnded.size) return [];
    const count = (m: Map<string, number>, did: string | undefined) => did && m.set(did, (m.get(did) ?? 0) + 1);
    const aboard = new Map<string, number>();
    const claimed = new Map<string, number>();
    const keptWhy = new Map<string, Set<LeftAboardWhy>>();
    for (const t of this.totes.list()) {
      if (t.status === 'in_transit') {
        const holder = t.carriedBy ?? t.claimedBy;
        // 2026-12-17 — KEPT ABOARD WITH A REASON (E13; the carriers' practice: a load left aboard overnight on a local run is chased the
        // next morning): a line from the morning hour after the shift ended, or a run over several days' planned arrival — not before.
        // Ended by staff, or for the driver, with no reason: as every day's end with cargo aboard, CARGO_AFTER_SHIFT_MIN after it.
        const kept = this.leftAboard?.current(t.toteId);
        if (kept && kept.why !== 'staff' && kept.why !== 'system' && now < Date.parse(kept.chaseFrom)) continue;
        count(aboard, holder);
        if (kept && holder) keptWhy.set(holder, (keptWhy.get(holder) ?? new Set<LeftAboardWhy>()).add(kept.why));
      } else if (t.status === 'claimed') count(claimed, t.claimedBy);
    }
    const loose = new Map<string, number>();
    for (const p of this.parcels.list({ status: 'On_Bus' })) {
      if (p.toteId) continue;
      const leg = [...(p.custody ?? [])].reverse().find((l) => !l.to);
      if (leg?.holderKind === 'driver') count(loose, leg.holderId);
    }
    const flags: PudoFlag[] = [];
    for (const [did, endedAt] of lastEnded) {
      const minutes = (now - Date.parse(endedAt)) / 60_000;
      if (minutes < CARGO_AFTER_SHIFT_MIN || this.fleet.activeForDriver(did)) continue;
      const bags = aboard.get(did) ?? 0;
      const reserved = claimed.get(did) ?? 0;
      const parcels = loose.get(did) ?? 0;
      if (!bags && !reserved && !parcels) continue;
      let name = did;
      let badge: string | undefined;
      try {
        const d = this.drivers?.get(did);
        name = d?.displayName ?? did;
        badge = d?.badgeId;
      } catch {
        // a driver the register no longer has: named by their id
      }
      const held = [bags ? `${bags} bag${bags === 1 ? '' : 's'} aboard` : '', reserved ? `${reserved} bag${reserved === 1 ? '' : 's'} claimed and not collected` : '', parcels ? `${parcels} parcel${parcels === 1 ? '' : 's'} handed to them` : ''].filter(Boolean).join(', ');
      const hours = Math.floor(minutes / 60);
      const why = keptWhy.get(did);
      flags.push({ type: 'Cargo_After_Shift', subject: badge ?? did, detail: `${name} ended their day ${hours ? `${hours}h` : `${Math.round(minutes)} min`} ago with ${held}${why?.size ? ` · kept aboard: ${[...why].map((w) => KEPT_WHY[w]).join(', ')}` : ''}`, ageHours: hours });
    }
    return flags;
  }

  /** 2026-11-11 — a hub down past the time it said it would open, never confirming it: it stays closed; somebody rings it. */
  private hubsDownUnconfirmed(now: number = Date.now()): PudoFlag[] {
    return (this.mdps?.list() ?? [])
      .filter((h) => unconfirmedPast(h.down, now))
      .map((h) => ({
        type: 'Hub_Down_Unconfirmed' as const,
        subject: h.name,
        detail: `Said it would open at ${h.down!.until!.slice(0, 16).replace('T', ' ')} UTC and never confirmed: nothing is sent to it until it does — ring the hub`,
        ageHours: Math.floor(hoursSince(h.down!.until!)),
      }));
  }

  /** 2026-11-06 — a shop a driver found shut in the last day, though it had not said it was closed: one flag per shop. */
  private shopsFoundShut(now: number = Date.now()): PudoFlag[] {
    const byShop = new Map<string, { name: string; at: string; parcels: number; to?: string }>();
    for (const r of this.shopChoices?.shutReports(now) ?? []) {
      const was = byShop.get(r.did);
      if (!was || r.at > was.at) byShop.set(r.did, { name: r.name, at: r.at, parcels: r.parcels, ...(r.to ? { to: r.to } : {}) });
    }
    return [...byShop.values()].map((s) => ({
      type: 'Shop_Found_Shut' as const,
      subject: s.name,
      detail: `A driver found it shut at ${s.at.slice(11, 16)} UTC with ${s.parcels} parcel${s.parcels === 1 ? '' : 's'} for it${s.to ? `; they went to ${s.to}` : ', its buyers choosing another shop'}`,
      ageHours: Math.floor(hoursSince(s.at)),
    }));
  }

  private bagsWaiting(): PudoFlag[] {
    const at = new Map<string, number[]>();
    // 2026-12-08 — the one rule the hub's own "Needs attention" list reads too (hub-attention.ts; hub plan part 6).
    for (const t of this.totes.list()) {
      const since = waitingForDriverSince(t);
      if (!since) continue;
      at.set(t.locationId, [...(at.get(t.locationId) ?? []), hoursSince(since)]);
    }
    const flags: PudoFlag[] = [];
    for (const [placeId, waits] of at) {
      const shop = this.agents.find(placeId);
      const dock = shop ? undefined : this.vendors?.byDid(placeId)?.collection;
      // 2026-11-06 — and a hub's: bags on its floor no driver has come for (a bag held for room there is not counted).
      const hub = shop || dock ? undefined : this.mdps?.find(placeId);
      if (!shop && !dock && !hub) continue;
      const oldest = Math.max(...waits);
      if (!waitedLongForDriver(oldest)) continue;
      const n = waits.length;
      let room = '';
      if (hub) {
        const space = this.mdps!.spaceOf(hub);
        room = space.bagPlaces !== undefined ? ` · ${space.free ?? 0} of its ${space.bagPlaces} bag places free` : '';
      } else {
        const corner = shop ? this.agents.closedBagRoomOf(shop) : (dock!.closedRoom ?? 0);
        room = corner > 0 ? ` · its corner holds ${corner}${n >= corner ? ', full' : ''}` : '';
      }
      flags.push({ type: 'Bags_Waiting', subject: shop ? shop.shopName : dock ? dock.label : hub!.name, detail: `${n} closed bag${n === 1 ? '' : 's'} waiting for a driver · the oldest ${Math.round(oldest)}h${room}`, ageHours: Math.round(oldest) });
    }
    return flags;
  }

  /**
   * REP3 — a hub's DERIVED operational scorecard (MDPs aren't star-rated; they earn a reputation by moving
   * parcels through fast). `handling` is its current inbound queue, `stuck` the parcels that have dwelt past
   * the hub SLA (MDP_DWELL_H — the very signal the Stuck_At_MDP flag uses, so no new tracking), and
   * `onTimeRate` the share still within SLA. An empty queue reads a clean 1.0.
   */
  mdpScorecard(mdpId: string): { handling: number; stuck: number; onTimeRate: number } {
    const atMdp = this.parcels.list({ status: 'At_MDP' }).filter((p) => p.atMdpId === mdpId);
    const now = Date.now();
    const stuck = atMdp.filter((p) => overDwell(p, now)).length;
    const handling = atMdp.length;
    return { handling, stuck, onTimeRate: handling ? Math.round((1 - stuck / handling) * 100) / 100 : 1 };
  }

  /**
   * Operator dashboard — answers 'is the network moving / are agents online / is money flowing / what's on fire' in 5s.
   * 2026-12-23 — over the countries of whoever reads it (`scope`; null, all of them), its money a line per country.
   */
  dashboard(scope: readonly string[] | null = null) {
    const mine = this.parcelsWithin(scope);
    const shop = (did: string) => this.touches(scope, 'agent', did);
    const allAgents = this.agents.list().filter((a) => shop(a.did));
    const online = allAgents.filter((a) => hoursSince(a.lastPingAt) <= AGENT_ONLINE_H).length;
    const active = allAgents.filter((a) => a.status === 'ACTIVE').length;
    const inTransit = this.parcels.list({ status: 'On_Bus' }).filter(mine).length;
    const statusMix: Record<string, number> = {};
    for (const p of this.parcels.list().filter(mine)) statusMix[p.status] = (statusMix[p.status] ?? 0) + 1;
    // The archived ones counted too (2026-11-29): the mix is of every parcel there has been.
    // Kept by the countries each touches ("KE", "KE NL"), so one summary answers every reader and a parcel between two is counted once.
    const old = this.parcels.archivedSummary('status-mix-by-countries', (parcels) => {
      const by: Record<string, Record<string, number>> = {};
      for (const p of parcels) {
        const mix = (by[(this.countries?.countriesOf('parcel', p.parcelId, p) ?? []).sort().join(' ')] ??= {});
        mix[p.status] = (mix[p.status] ?? 0) + 1;
      }
      return by;
    });
    for (const [touched, mix] of Object.entries(old)) {
      if (scope && !reaches(scope, touched.split(' '))) continue;
      for (const [status, n] of Object.entries(mix)) statusMix[status] = (statusMix[status] ?? 0) + n;
    }
    const flags = this.flags().filter((f) => this.touches(scope, 'flag-subject', f.subject));
    return {
      parcelsInTransit: inTransit,
      agentsOnline: online,
      agentsTotal: allAgents.length,
      agentRetention: allAgents.length ? Math.round((active / allAgents.length) * 100) / 100 : 0,
      // A line per country, in its own money: one country's float is not the network's (2026-10-25), and no network money is said (12-23).
      floats: this.gate.floats(shop),
      criticalAlerts: flags.length,
      statusMix,
      flags,
      at: new Date().toISOString(),
    };
  }

  /**
   * Finance health — float, today's fees, and the latest lines of the register, over the reader's countries (`scope`; null, all of them).
   * 2026-12-23 — today's fees are a line per country in its own money: they were added up across moneys and called the network's.
   */
  finance(scope: readonly string[] | null = null) {
    const today = new Date().toISOString().slice(0, 10);
    const fees = new Map<string, { country?: string; currency: string; amount: number }>();
    const recentLedger: Array<PudoLedgerEntry & { country?: string }> = [];
    let feeCount = 0;
    for (const e of this.gate.entries()) {
      const feeToday = e.type === 'FEE' && e.at.startsWith(today);
      if (!feeToday && recentLedger.length >= 20) continue;
      const country = this.gate.countryOfLine(e);
      if (scope && !(country && reaches(scope, [country]))) continue;
      if (recentLedger.length < 20) recentLedger.push({ ...e, ...(country ? { country } : {}) });
      if (!feeToday) continue;
      feeCount += 1;
      const currency = agentLedgerCurrencyOf(e);
      const line = fees.get(`${country ?? ''} ${currency}`) ?? { ...(country ? { country } : {}), currency, amount: 0 };
      line.amount = Math.round((line.amount + e.amount) * 100) / 100;
      fees.set(`${country ?? ''} ${currency}`, line);
    }
    return {
      floats: this.gate.floats((did) => this.touches(scope, 'agent', did)),
      todayFees: [...fees.values()].sort((a, b) => (a.country ?? '').localeCompare(b.country ?? '') || a.currency.localeCompare(b.currency)),
      feeCount,
      recentLedger,
      at: new Date().toISOString(),
    };
  }

  /** PUDO coverage heatmap (Ch 14 Map): every registered node + its operational state, plus density
   *  cells — the spatial picture that feeds journey-leg planning. */
  heatmap(scope: readonly string[] | null = null) {
    const points = this.agents.list().filter((a) => a.location && this.touches(scope, 'agent', a.did)).map((a) => {
      const offline = hoursSince(a.lastPingAt) > CONNECTIVITY_LOSS_H;
      const state = a.status !== 'ACTIVE' ? 'inactive' : a.openState === 'closed' ? 'closed' : offline ? 'inactive' : 'open';
      return { lat: a.location.lat, lng: a.location.lng, shopName: a.shopName, zone: a.zone, state, status: a.status };
    });
    const cellMap = new Map<string, number>();
    for (const p of points) { const key = `${p.lat.toFixed(1)},${p.lng.toFixed(1)}`; cellMap.set(key, (cellMap.get(key) ?? 0) + 1); }
    const counts = {
      registered: points.length,
      open: points.filter((p) => p.state === 'open').length,
      closed: points.filter((p) => p.state === 'closed').length,
      inactive: points.filter((p) => p.state === 'inactive').length,
    };
    return { points, cells: [...cellMap.entries()].map(([cell, count]) => ({ cell, count })), counts, at: new Date().toISOString() };
  }

  /** User/Support — the parcel audit timeline ('where is my package', 'it was damaged'). */
  parcelTimeline(parcelId: string, opts: { staff?: boolean; say?: SayWhy } = {}) {
    const p = this.parcels.get(parcelId);
    const holding = p.unclaimedAt && isCollectable(p.status) ? this.parcels.holdingOwed(p) : undefined;
    // `releaseLockedAt` (never the secret itself) so the support desk can SEE why a customer at the
    // counter cannot collect, and reissue — the whole point of a lockout that a human can recover from.
    // WHOSE PROMISE travels with it. A support desk answering the phone about a parcel has to know
    // whether it is ours to answer for or a carrier's, because that decides what they may offer the
    // person on the line — and a projection that drops the field turns this screen into a confident liar.
    return {
      parcelId: p.parcelId,
      status: p.status,
      size: p.size,
      origin: p.originZone,
      destination: p.destZone,
      takeInPromise: p.takeInPromise,
      // 2026-12-26 — and which carrier: it sold the trip in its own name, so it answers for the parcel and the person is sent to it.
      ...((p.carrier ?? p.carrierBooked) ? { soldBy: (p.carrier ?? p.carrierBooked)!.name } : {}),
      dropoffPhotoRef: p.dropoffPhotoRef,
      deliveredPhotoRef: p.deliveredPhotoRef,
      releaseLockedAt: p.otpLockedAt,
      // 2026-11-05 — taken in and collected at the one shop: its counter photographs the hand-over before releasing it.
      ...(p.destAgentDid && p.originAgentDid === p.destAgentDid ? { sameShop: true } : {}),
      // 2026-12-30 — sold in a chat: the counter asks how its buyer pays its seller (`sales/at/:id`) before it hands it over.
      ...(p.sale && !p.sale.backAt ? { sale: { orderId: p.sale.orderId, paid: Boolean(p.sale.paidAt) } } : {}),
      // 2026-12-31 — …and for staff that it was, also once its seller took it back: whoever helps its buyer reads the order beside it.
      ...(opts.staff && p.sale ? { soldInChat: true } : {}),
      // A parcel held at a border: did the shop that took it in see its papers in the pouch, and when.
      ...(p.customs ? { crossesBorder: true, papersSeen: p.papersSeen } : {}),
      // What the counter takes in cash as it is handed over (2026-10-27): the way back of a person's goods turned round at a
      // hub, and the holding fee once its free window ran out — so the shop asks for it before it hands the parcel over.
      ...(dueShown(p) ? { payAtCollection: dueShown(p) } : {}),
      ...(p.unclaimedAt && holding && holding.amount > 0 ? { holdingOwed: holding.amount, holdingCurrency: holding.currency } : {}),
      // Turned round at a hub: the parcel taking it back to its sender, or the one this one takes back.
      ...(p.returnParcelId ? { returnParcelId: p.returnParcelId } : {}),
      ...(p.returnOf ? { returnOf: p.returnOf.parcelId } : {}),
      // 2026-11-06 — ITS WAY, for staff (movement unification): the stops its plan names and which it has reached, and every
      // step it took off its plan — where, what the plan said, where it went, why and by whom. Kept for operations to read.
      ...(opts.staff ? this.wayOf(p) : {}),
      // 2026-12-08 — a shop reads its parcel's steps, never who took each: another place's id, or the name of the SeeBuyGet staff
      // who called it off, gave it a new code or released it from a hold (load-shown.ts). Staff read them whole.
      // 2026-12-09 — each step's note said in the reader's language (weakness C).
      scans: opts.staff ? p.scans.map((s) => scanSaid(s, opts.say)) : p.scans.map((s) => scanShown(s, opts.say)),
    };
  }

  private wayOf(p: Parcel): { way?: ParcelWay } {
    const plan = p.plan;
    if (!plan || plan.at === undefined || !plan.hops.length) return {};
    const at = plan.at;
    const byName = (by: string): string | undefined => (by === 'system' ? undefined : (this.agents.find(by)?.shopName ?? by));
    return {
      way: {
        // One rule with the way its sender and receiver read (parcel-way.ts); staff read it standing: the stop last reached is where it is.
        stops: plan.hops.map((h, i) => ({ label: h.label, kind: wayKindOf(h.type), state: wayStateOf(i, at, false) })),
        promisedAt: plan.pickupReadyAt,
        ...(plan.expectedAt ? { expectedAt: plan.expectedAt } : {}),
        ...(plan.heading ? { heading: { to: plan.heading.label, reason: plan.heading.reason, ...(plan.heading.note ? { note: plan.heading.note } : {}) } } : {}),
        offPlan: (plan.offPlan ?? []).map((s) => {
          const by = byName(s.by);
          return { at: s.at, kind: s.kind, where: s.whereLabel, ...(s.plannedLabel ? { planned: s.plannedLabel } : {}), took: s.tookLabel, reason: s.reason, ...(s.note ? { note: s.note } : {}), ...(by ? { by } : {}) };
        }),
      },
    };
  }
}
