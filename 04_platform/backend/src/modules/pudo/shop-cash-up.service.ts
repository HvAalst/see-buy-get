import { Injectable } from '@nestjs/common';
import { isShopStaff } from '../../foundation/auth/at-the-counter';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { AgentService } from './agent.service';
import { dayAndHour } from './hub-people';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ParcelService } from './parcel.service';
import { NETWORK_CURRENCY } from './pudo.config';
import { cashUpOf, type CashUpView } from './shop-cash-up';
import { ShopStaffService } from './shop-staff.service';
import { STAFF_KEY_PREFIX } from './shop-staff.types';
import { WalletGateService } from './wallet-gate.service';

/**
 * 2026-12-22 — THE SHOP'S CASH-UP, AS ITS READER MAY READ IT (shop-cash-up.ts): the shop's own sign-in every line of the day, a
 * person at its counter their own lines, on the shop's clock. SeeBuyGet's staff are refused by name: what is in a shop's till is
 * the shop's own, as its record of who did what is (ShopStaffController.counterLog).
 */
@Injectable()
export class ShopCashUpService {
  constructor(
    private readonly agents: AgentService,
    private readonly gate: WalletGateService,
    private readonly parcels: ParcelService,
    private readonly staff: ShopStaffService,
  ) {}

  /** The day's cash at the counter; `day` YYYY-MM-DD on the shop's clock, today where absent, never after today. */
  cashUp(actor: IntrospectionResult | undefined, day?: string, now: number = Date.now()): CashUpView {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.shopStaffDoor.aShopSPeopleAre'));
    if (actor?.role !== 'agent' || !actor.did) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.signInAsTheShop'));
    const shopDid = actor.did;
    const clock = this.agents.clockOf(this.agents.get(shopDid), now) ?? 'UTC';
    const today = dayAndHour(new Date(now).toISOString(), clock).day;
    const theDay = day?.trim() || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(theDay) || !Number.isFinite(Date.parse(`${theDay}T00:00:00Z`)) || theDay > today) {
      throw refused('VALIDATION_FAILED', said('refuse.shopStaff.countsDay'), { field: 'day' });
    }
    const reader = isShopStaff(actor) ? { memberId: actor.revocationKey!.slice(STAFF_KEY_PREFIX.length) } : { owner: true as const };
    return cashUpOf({
      shopDid,
      day: theDay,
      today,
      clock,
      currency: this.currencyOf(shopDid),
      ledger: this.gate.entries({ did: shopDid }),
      parcels: this.parcels.list({ agentDid: shopDid }),
      acts: this.staff.actsAround(shopDid, theDay),
      reader,
    });
  }

  /** The money the shop keeps its balance in (as its ledger says it: WalletGateService.agentCurrency). */
  private currencyOf(shopDid: string): string {
    try {
      return this.agents.amountsOf(shopDid).currency ?? NETWORK_CURRENCY;
    } catch {
      return NETWORK_CURRENCY;
    }
  }
}
