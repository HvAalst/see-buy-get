import { inCountry } from '../../foundation/mail/mail.desks';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { MailService } from '../../foundation/mail/mail.service';
import { NotificationService } from './notification.service';
import { randomBytes } from 'crypto';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { EntityService } from '../../foundation/entity/entity.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { isRefusal, payoutWayOf } from '../../foundation/payouts/payout-ways';
import { PresenceService } from '../../foundation/presence/presence.service';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { FleetManagerService } from './fleet-manager.service';
import type { FleetManager } from './fleet.types';
import { refused } from './notice-words/refuse';
import { countryName, money, noticeOf, said } from './notice-words/say';
import { NETWORK_JURISDICTION } from './pudo.config';
import { ClosedFleetHeld, FinalSettlement, FinalSettlementShown } from './closed-fleet-settlement.types';

/** What the fleet is told when its final settlement is paid: never who of staff, and the number masked. */
export interface FleetFinalSettlementTold {
  fleetDid: string;
  company: string;
  amount: number;
  currency: string;
  /** The payout destination, masked, as the payout keeps it. */
  to?: string;
  payoutId: string;
  settlementId: string;
}

/**
 * 2026-12-09 — A CLOSED FLEET'S FINAL SETTLEMENT, BY HAND (closed-fleet-settlement.types.ts; the coordinator's gaps 1 and 2).
 *
 * THE RULES, each refused before anything is written:
 *  - only a fleet whose account CLOSED, owed something by its sister, in a country that pays out;
 *  - proposed by a member of staff signed in as themselves, with why; one open at a time for a fleet;
 *  - approved by a DIFFERENT member of staff — by account, never by a name that happens to differ (sameSigner);
 *  - a second approval does nothing: the payout already raised is the answer;
 *  - paid by PayoutService.payFinal: the payee gate (asked as a final settlement), nothing on its way, a destination of the fleet's own
 *    on record, the cash, its country's rail. No destination on record: refused, and the money stays held — the safe default.
 * Recorded once in the fleet's staff history (who proposed, who approved, why) and once in the books (the payout's own entry, on the
 * rail's answer). The fleet is told by FleetFinalSettlement (the notification dispatcher): bell and email, never a staff name.
 */
@Injectable()
export class ClosedFleetSettlementService {
  private readonly settlements = new PersistentMap<string, FinalSettlement>('closed-fleet-settlements');

  constructor(
    private readonly managers: FleetManagerService,
    private readonly entities: EntityService,
    private readonly payouts: PayoutService,
    private readonly presence: PresenceService,
    private readonly events: EventBus,
    // Optional so a spec can build this by hand; the boot spec is what catches either missing from the module.
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly mail?: MailService,
  ) {}

  private readonly logger = new Logger(ClosedFleetSettlementService.name);

  /**
   * Every closed fleet its sister still owes, newest closed first — kept to `countries` (the reader's, or the one their picker names;
   * null: every country) and to `country` when asked. Searched and paged by the list interceptor, after this.
   */
  held(reader: Signer | undefined, countries: readonly string[] | null, country?: string): { items: ClosedFleetHeld[] } {
    const one = country?.trim().toUpperCase();
    const items: ClosedFleetHeld[] = [];
    for (const m of this.managers.list()) {
      if (m.status !== 'SUSPENDED') continue;
      const where = this.countryOf(m);
      if (countries && !countries.includes(where)) continue;
      if (one && where !== one) continue;
      const owing = this.owingOf(m);
      if (!owing || owing.amount <= 0) continue;
      const latest = this.latestFor(m.did);
      items.push({
        fleetDid: m.did,
        company: m.companyName,
        country: where,
        amount: owing.amount,
        currency: owing.currency,
        ...(m.closedAt ? { closedSince: m.closedAt } : {}),
        ...(latest ? { settlement: this.shown(latest, reader) } : {}),
      });
    }
    return { items: items.sort((a, b) => (b.closedSince ?? '').localeCompare(a.closedSince ?? '') || a.company.localeCompare(b.company)) };
  }

  /** A member of staff who keeps the money proposes paying a closed fleet what it is owed, with why. Refused before it is written. */
  propose(fleetDid: string, reason: string | undefined, by: Signer, now: number = Date.now()): FinalSettlementShown {
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.finalSettlement.sayWhy'), { field: 'reason' });
    const m = this.requireClosed(fleetDid);
    const owing = this.owingOf(m);
    if (!owing || owing.amount <= 0) throw refused('INVALID_STATE', said('refuse.finalSettlement.nothingOwed', { company: m.companyName }));
    this.assertPaysOut(m);
    if (this.openFor(fleetDid)) throw refused('CONFLICT', said('refuse.finalSettlement.waiting', { company: m.companyName }));
    // Asked now as well as on approval: a fleet with nowhere to be paid is told to staff at once, not after a second person looked.
    this.assertDestination(m, owing.entityId, now);
    const settlement: FinalSettlement = {
      settlementId: `fset_${randomBytes(8).toString('hex')}`,
      fleetDid,
      entityId: owing.entityId,
      amount: owing.amount,
      currency: owing.currency,
      reason: why,
      status: 'proposed',
      proposedBy: { name: by.name, ...(by.key ? { key: by.key } : {}) },
      proposedAt: new Date(now).toISOString(),
    };
    this.settlements.set(settlement.settlementId, settlement);
    return this.shown(settlement, by);
  }

  /**
   * A DIFFERENT member of staff approves it: paid through the payout rail of its country, recorded in the fleet's staff history, the
   * fleet told. A second approval does nothing — the settlement as it stands is the answer.
   */
  approve(fleetDid: string, settlementId: string, by: Signer, now: number = Date.now()): FinalSettlementShown {
    const s = this.require(fleetDid, settlementId);
    if (s.status === 'approved') return this.shown(s, by);
    if (s.status === 'declined') throw refused('INVALID_STATE', said('refuse.finalSettlement.declined'));
    if (sameSigner(s.proposedBy, by)) throw refused('CONFLICT', said('refuse.finalSettlement.secondApproves'));
    const m = this.requireClosed(fleetDid);
    this.assertPaysOut(m);
    this.assertDestination(m, s.entityId, now);
    // Every other check is the payout's own, before it writes anything (PayoutService.payFinal).
    const payout = this.payouts.payFinal({ entityId: s.entityId, payeeDid: fleetDid, amount: s.amount, settlementId: s.settlementId, proposedBy: s.proposedBy, approvedBy: by }, now);
    s.status = 'approved';
    s.approvedBy = { name: by.name, ...(by.key ? { key: by.key } : {}) };
    s.approvedAt = new Date(now).toISOString();
    s.payoutId = payout.payoutId;
    this.settlements.set(s.settlementId, s);
    this.managers.noteSettlementStep(fleetDid, { act: 'finalSettlement', by: by.name, proposedBy: s.proposedBy.name, reason: s.reason, amount: s.amount, currency: s.currency, payoutId: payout.payoutId }, now);
    const told: FleetFinalSettlementTold = {
      fleetDid,
      company: m.companyName,
      amount: s.amount,
      currency: s.currency,
      ...(payout.destination?.masked ? { to: payout.destination.masked } : {}),
      payoutId: payout.payoutId,
      settlementId: s.settlementId,
    };
    void this.events.publish(GlosEvent.Pudo.FleetFinalSettlement, told, { source: 'pudo' }).catch(() => undefined);
    void this.tellFleet(told, m.contactEmail, m.jurisdiction, now);
    return this.shown(s, by);
  }

  /**
   * The fleet is told — in its bell, and at its contact email where one is still kept — what is paid and where to: the remittance
   * advice of a last payment. Never a staff name: "SeeBuyGet" pays. Neither failing undoes the payment.
   */
  private async tellFleet(told: FleetFinalSettlementTold, email: string | undefined, country: string | undefined, now: number): Promise<void> {
    const amount = money(`${told.amount.toFixed(2)} ${told.currency}`, told.amount, told.currency);
    try {
      await this.notifications?.notify(told.fleetDid, {
        kind: 'money_in',
        ...noticeOf(
          said('dispatch2.finalSettlement.title', { company: told.company }),
          told.to ? said('dispatch2.finalSettlement.body', { amount, to: told.to }) : said('dispatch2.finalSettlement.bodyNoTo', { amount }),
        ),
        link: '/',
        tag: `final-settlement:${told.settlementId}`,
        data: { settlementId: told.settlementId, payoutId: told.payoutId },
      });
    } catch (err) {
      this.logger.warn(`final settlement notice failed for ${told.fleetDid}: ${(err as Error).message}`);
    }
    if (!email) return;
    await this.mail
      ?.send('fleet-final-settlement', { address: email, name: told.company, ...inCountry(country) }, { company: told.company, amount: told.amount, currency: told.currency, ...(told.to ? { to: told.to } : {}), when: new Date(now).toISOString(), reference: told.payoutId })
      .catch(() => false);
  }

  /** Declined, with why — by anybody who keeps the money, the proposer too (to take it back). The money stays held. */
  decline(fleetDid: string, settlementId: string, reason: string | undefined, by: Signer, now: number = Date.now()): FinalSettlementShown {
    const s = this.require(fleetDid, settlementId);
    if (s.status === 'declined') return this.shown(s, by);
    if (s.status === 'approved') throw refused('INVALID_STATE', said('refuse.finalSettlement.alreadyPaid'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.finalSettlement.sayWhy'), { field: 'reason' });
    s.status = 'declined';
    s.declinedBy = { name: by.name, ...(by.key ? { key: by.key } : {}) };
    s.declinedAt = new Date(now).toISOString();
    s.declineReason = why;
    this.settlements.set(s.settlementId, s);
    this.managers.noteSettlementStep(fleetDid, { act: 'finalSettlementDeclined', by: by.name, proposedBy: s.proposedBy.name, reason: why, amount: s.amount, currency: s.currency }, now);
    return this.shown(s, by);
  }

  /** The settlements of a fleet, newest first. */
  of(fleetDid: string): FinalSettlement[] {
    return [...this.settlements.values()].filter((s) => s.fleetDid === fleetDid).sort((a, b) => b.proposedAt.localeCompare(a.proposedAt));
  }

  private latestFor(fleetDid: string): FinalSettlement | undefined {
    return this.of(fleetDid)[0];
  }

  /** One waiting for a second member of staff, or approved with its payment still on its way: a fleet has one at a time. */
  private openFor(fleetDid: string): FinalSettlement | undefined {
    return this.of(fleetDid).find((s) => {
      if (s.status === 'proposed') return true;
      if (s.status !== 'approved' || !s.payoutId) return false;
      const status = this.payoutStatusOf(s.payoutId);
      return status === 'requested' || status === 'submitted';
    });
  }

  private payoutStatusOf(payoutId: string): FinalSettlementShown['payoutStatus'] {
    try {
      return this.payouts.get(payoutId).status;
    } catch {
      return undefined;
    }
  }

  private countryOf(m: FleetManager): string {
    return (m.jurisdiction ?? NETWORK_JURISDICTION).toUpperCase();
  }

  /** What the sister that pays this fleet still owes it (FleetManagerService.entityIdOrNone): the morning run's figure. */
  private owingOf(m: FleetManager): { entityId: string; amount: number; currency: string } | undefined {
    const entityId = this.managers.entityIdOrNone(m);
    if (!entityId) return undefined;
    const currency = this.entities.get(entityId).currency ?? '';
    const owed = this.payouts.owedTo(entityId, m.did, currency);
    // M-Pesa pays whole shillings: the cents stay owed, as the morning run leaves them.
    const amount = payoutWayOf(this.entities.get(entityId).jurisdiction) === 'mpesa' ? Math.floor(owed) : owed;
    return { entityId, amount, currency };
  }

  private requireClosed(fleetDid: string): FleetManager {
    const m = this.managers.get(fleetDid);
    if (m.status !== 'SUSPENDED') throw refused('INVALID_STATE', said('refuse.finalSettlement.notClosed', { company: m.companyName }));
    return m;
  }

  private require(fleetDid: string, settlementId: string): FinalSettlement {
    const s = this.settlements.get(settlementId);
    if (!s || s.fleetDid !== fleetDid) throw refused('NOT_FOUND', said('refuse.finalSettlement.notFound'));
    return s;
  }

  /** The country's payout setting: where we do not pay out yet, it stays on the books. */
  private assertPaysOut(m: FleetManager): void {
    const where = this.countryOf(m);
    if (this.presence.can(where, 'payouts')) return;
    throw refused('INVALID_STATE', said('refuse.finalSettlement.noPayoutsIn', { company: m.companyName, country: countryName(catalogueEntry(where)?.name ?? where, where) }));
  }

  /** A payout destination of the fleet's own on record, in its country's way. None: refused, the money held. */
  private assertDestination(m: FleetManager, entityId: string, now: number): void {
    const way = payoutWayOf(this.entities.get(entityId).jurisdiction);
    const found = this.payouts.destinationFor(m.did, way, now);
    if (found && !isRefusal(found)) return;
    throw refused('INVALID_STATE', said('refuse.finalSettlement.noDestinationFor', { company: m.companyName }));
  }

  private shown(s: FinalSettlement, reader: Signer | undefined): FinalSettlementShown {
    const payoutStatus = s.payoutId ? this.payoutStatusOf(s.payoutId) : undefined;
    return {
      settlementId: s.settlementId,
      fleetDid: s.fleetDid,
      amount: s.amount,
      currency: s.currency,
      reason: s.reason,
      status: s.status,
      proposedBy: s.proposedBy.name,
      proposedAt: s.proposedAt,
      mine: Boolean(reader && sameSigner(s.proposedBy, reader)),
      ...(s.approvedBy ? { approvedBy: s.approvedBy.name, approvedAt: s.approvedAt } : {}),
      ...(s.declinedBy ? { declinedBy: s.declinedBy.name, declinedAt: s.declinedAt, declineReason: s.declineReason } : {}),
      ...(s.payoutId ? { payoutId: s.payoutId } : {}),
      ...(payoutStatus ? { payoutStatus } : {}),
    };
  }
}
