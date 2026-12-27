import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { isShopStaff } from '../../foundation/auth/at-the-counter';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { AgentService } from './agent.service';
import { dayAndHour } from './hub-people';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ParcelService } from './parcel.service';
import type { PudoLedgerEntry } from './pudo.types';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { NETWORK_CURRENCY } from './pudo.config';
import { cashSheetCsv, cashSheetHtml, cashSheetOf, type CashSheet } from './shop-cash-sheet';
import { cashUpOf, type CashUpView } from './shop-cash-up';
import { ShopStaffService } from './shop-staff.service';
import { STAFF_KEY_PREFIX } from './shop-staff.types';
import { WalletGateService } from './wallet-gate.service';

/**
 * 2026-12-22 — THE SHOP'S CASH-UP, AS ITS READER MAY READ IT (shop-cash-up.ts): the shop's own sign-in every line of the day, a
 * person at its counter their own lines, on the shop's clock. SeeBuyGet's staff are refused by name: what is in a shop's till is
 * the shop's own, as its record of who did what is (ShopStaffController.counterLog).
 *
 * 2026-12-27 — and a month of it for its bookkeeper (shop-cash-sheet.ts), to the shop's own sign-in alone. A month that is over is kept
 * as it was: a parcel leaves the server's memory sixty days after it is done, and with it what its sender was asked.
 */
@Injectable()
export class ShopCashUpService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('ShopCashUp');
  /** Each month that is over, as it was: `shop:YYYY-MM`. */
  private readonly sheets = new PersistentMap<string, CashSheet>('shop-cash-sheets');
  private timer?: ReturnType<typeof setInterval>;
  /** The month the closing ran for last, as long as this server runs. */
  private closedFor?: string;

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

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.closeLastMonth();
      } catch (err) {
        this.logger.warn(`the month's counter sheets: ${(err as Error).message}`);
      }
    }, 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** The month's sheet, for the shop itself: as it was kept, or worked out now where the month still runs. */
  sheet(actor: IntrospectionResult | undefined, month?: string, now: number = Date.now()): CashSheet {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.shopStaffDoor.aShopSPeopleAre'));
    if (actor?.role !== 'agent' || !actor.did || isShopStaff(actor)) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.signInAsTheShop'));
    const thisMonth = this.monthNow(actor.did, now);
    const asked = month?.trim() || thisMonth;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(asked) || asked > thisMonth) throw refused('VALIDATION_FAILED', said('refuse.storeInvoice.month'), { field: 'month' });
    return this.sheets.get(`${actor.did}:${asked}`) ?? this.worked(actor.did, asked, now);
  }

  sheetPage(actor: IntrospectionResult | undefined, month?: string, now: number = Date.now()): string {
    return cashSheetHtml(this.sheet(actor, month, now), new Date(now).toISOString().slice(0, 10));
  }

  sheetFile(actor: IntrospectionResult | undefined, month?: string, now: number = Date.now()): string {
    return cashSheetCsv(this.sheet(actor, month, now));
  }

  /** The month that ended, kept for every shop with money at its counter in it: once, from the second day of the new one on. */
  closeLastMonth(now: number = Date.now()): number {
    const today = new Date(now).toISOString();
    const thisMonth = today.slice(0, 7);
    if (Number(today.slice(8, 10)) < 2 || this.closedFor === thisMonth) return 0;
    const last = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
    // The network's rows are read once, a day wider than the month for the shops' clocks: not once for every shop.
    const from = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)) - 1, 0)).toISOString();
    const rows = new Map<string, PudoLedgerEntry[]>();
    for (const e of this.gate.entries()) {
      if (!e.did || e.at < from) continue;
      const own = rows.get(e.did);
      if (own) own.push(e);
      else rows.set(e.did, [e]);
    }
    let kept = 0;
    for (const shop of this.agents.list()) {
      const key = `${shop.did}:${last}`;
      if (this.sheets.has(key)) continue;
      const sheet = this.worked(shop.did, last, now, rows.get(shop.did) ?? []);
      if (!sheet.days.length) continue;
      this.sheets.set(key, sheet);
      kept += 1;
    }
    this.closedFor = thisMonth;
    return kept;
  }

  private worked(shopDid: string, month: string, now: number, ledger: readonly PudoLedgerEntry[] = this.gate.entries({ did: shopDid })): CashSheet {
    const shop = this.agents.get(shopDid);
    return cashSheetOf({
      shopDid,
      shopName: shop.shopName,
      country: this.agents.countryOf(shop),
      month,
      clock: this.agents.clockOf(shop, now) ?? 'UTC',
      currency: this.currencyOf(shopDid),
      ledger,
      parcels: this.parcels.list({ agentDid: shopDid }),
    });
  }

  private monthNow(shopDid: string, now: number): string {
    return dayAndHour(new Date(now).toISOString(), this.agents.clockOf(this.agents.get(shopDid), now) ?? 'UTC').day.slice(0, 7);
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
