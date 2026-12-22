import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { AgentService } from './agent.service';
import { FleetManagerService } from './fleet-manager.service';
import type { FleetManager } from './fleet.types';
import { NETWORK_JURISDICTION } from './pudo.config';

/**
 * WHO MAY BE PAID OUT — "owed, not paid" (user, 2026-09-13).
 *
 * A shop in a country we only MATCH can do work on a sale one of our sisters made (P4): the sister books the
 * cost and owes the shop. What it may not do is send that money across a border to a supplier in a country
 * whose withholding and exchange rules nobody has reviewed. So the debt stays on the books, visibly, and the
 * payout run names why it did not pay.
 *
 * Its own provider, registered once at boot, rather than a dependency added to AgentService or a parameter on
 * `runFor`: the first would break every spec that hand-lists AgentService's providers, and the second is a
 * thing every call site forgets.
 */
@Injectable()
export class PayeeStandingRegistrar implements OnModuleInit {
  constructor(
    private readonly payouts: PayoutService,
    private readonly agents: AgentService,
    private readonly presence: PresenceService,
    private readonly entities: EntityService,
    // Optional so the specs that build this by hand keep compiling: without it, no fleet is asked about.
    @Optional() private readonly fleets?: FleetManagerService,
  ) {}

  onModuleInit(): void {
    this.payouts.registerPayeeGate((payeeDid, ask) => this.reasonNotToPay(payeeDid, ask));
  }

  /**
   * Why this payee may not be paid out today, or null. Only a SHOP can stand where no sister does: hubs,
   * fleets and couriers are registered only where one exists, so they are never barred here — save a fleet whose account closed.
   */
  reasonNotToPay(payeeDid: string, ask?: { finalSettlement?: boolean }): string | null {
    /**
     * 2026-12-09 — A FLEET WHOSE ACCOUNT CLOSED (common practice: work done under a contract is paid under it, and a closed company's
     * money is settled once, by hand). What its drivers finished for it after it closed is earned by it and kept on its books — never
     * sent by the morning run to a number its owner no longer answers for. The run says so by its name.
     *
     * Its FINAL SETTLEMENT, agreed by two members of staff (ClosedFleetSettlementService), is let through — for a closed fleet only:
     * anybody else asked about as one is refused, since the morning run pays them. The other checks below still stand.
     */
    const fleet = this.fleetOf(payeeDid);
    if (ask?.finalSettlement && fleet?.status !== 'SUSPENDED') return 'a final settlement by hand is only for a fleet whose account closed: the morning run pays everybody else';
    if (fleet?.status === 'SUSPENDED' && !ask?.finalSettlement) return `${fleet.companyName} closed its account: what it is owed stays on the books for its final settlement`;
    // …and only where its country pays out at all (the country's payout setting): otherwise it stays on the books.
    const fleetCountry = fleet ? (fleet.jurisdiction ?? NETWORK_JURISDICTION) : undefined;
    if (ask?.finalSettlement && fleet && fleetCountry && !this.presence.can(fleetCountry, 'payouts')) return `${fleet.companyName} is owed this, but we cannot pay out in ${fleetCountry} yet — it stays on the books until we can`;
    const shop = this.agents.list().find((a) => a.did === payeeDid);
    if (shop) {
      const country = this.agents.countryOf(shop);
      if (this.presence.can(country, 'payouts')) return null;
      return `${shop.shopName} is owed this, but we cannot pay out in ${country} yet — it stays on the books until we can`;
    }
    /**
     * CL2b — A COMPANY, which a shop lookup could never find.
     *
     * A clearing agent is an entity, not a PUDO shop, and until this branch existed the gate answered null
     * for one — "pay them" — which is the wrong default for the one question this file exists to ask. The
     * fee is received from the importer and owed onward, so where money may not leave to the agent's own
     * country it stays on the books and the run says whose money it is and why it did not move.
     */
    /**
     * 2026-12-22 — A PARTNER'S WEEKLY STATEMENT IS PAID BY HAND (common practice: a supplier's statement is paid once, by one hand).
     * What a company of ours owes a partner is booked under the partner's entity id; staff pay it by bank transfer and say so with
     * its reference (PartnerStatementService.markPaid). The morning run would otherwise pay the same week a second time.
     */
    if (this.entities.find(payeeDid)?.kind === 'partner') return 'a partner’s weekly statement is paid by hand by staff, with the bank transfer’s reference (Partner statements)';
    const company = this.entities.byDid(payeeDid);
    if (company && !this.presence.can(company.jurisdiction, 'payouts')) {
      return `${company.name} is owed this, but we cannot pay out in ${company.jurisdiction ?? 'their country'} yet — it stays on the books until we can`;
    }
    return null;
  }

  private fleetOf(did: string): FleetManager | undefined {
    if (!this.fleets) return undefined;
    try {
      return this.fleets.get(did);
    } catch {
      return undefined; // not a fleet
    }
  }
}
