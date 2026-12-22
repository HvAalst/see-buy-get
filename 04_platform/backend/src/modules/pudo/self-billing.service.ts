import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { randomBytes } from 'crypto';
import { BooksService } from '../../foundation/books/books.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { fiscalWayOf } from '../../foundation/fiscal/fiscal-ways';
import { MollieConnectService } from '../../foundation/mollie/mollie-connect.service';
import { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { selfBillingOn } from './country-checklist';
import { DriverService } from './driver.service';
import { companyParty, type FeeInvoiceParty } from './fee-invoice.service';
import { FleetManagerService } from './fleet-manager.service';
import { counterScope, invoiceNumber } from './invoice-number';
import { heldFor, senderOf } from './invoice-sender';
import { MdpService } from './mdp.service';
import { money, month as monthShown, noticeOf, said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { NotificationService } from './notification.service';
import {
  rowOfSelfBilled,
  selfBilledHtml,
  selfBilledLinesOf,
  selfBilledTotals,
  vatOf,
  type SelfBilledInvoice,
  type SelfBilledPayee,
  SelfBilledRow,
  type SelfBillingBooks,
} from './self-billing';

/** How often the server looks for a month to invoice. */
const LOOK_EVERY_MS = 60 * 60_000;

/** What a party says its own invoices carry: kept by the party itself, in its own app's Settings. */
export interface PayeeInvoiceDetails {
  name?: string;
  address?: string;
  vatNumber?: string;
  registrationNumber?: string;
  setAt: string;
}

export class SelfBillingDetailsView {
  @ApiProperty({ description: 'The name the invoices carry: the one given here, else the one on record.' }) name: string;
  @ApiPropertyOptional() address?: string;
  @ApiPropertyOptional() vatNumber?: string;
  @ApiPropertyOptional() registrationNumber?: string;
  @ApiProperty({ description: 'Whether the party may change them here: a partner keeps its company record instead.' }) editable: boolean;
}

export class SelfBillingView {
  @ApiProperty({ description: 'Whether the company of ours that pays this party makes its invoices (its country’s switch).' }) on: boolean;
  @ApiProperty({ type: SelfBillingDetailsView }) details: SelfBillingDetailsView;
  @ApiProperty({ type: [SelfBilledRow], description: 'Newest first.' }) invoices: SelfBilledRow[];
}

/** A party as the invoices name it, where to tell it, and in which country it is. */
interface Payee {
  kind: SelfBilledPayee;
  party: FeeInvoiceParty;
  country?: string;
  tellDid?: string;
}

const clean = (s: unknown, max: number): string | undefined => {
  if (typeof s !== 'string') return undefined;
  const t = s.replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : undefined;
};
const previousMonth = (now: number): string => {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
};

/**
 * SELF-BILLING (self-billing.ts says what is on the invoices). Once an hour: for every company of ours whose country has it on
 * (the country's tick list; on unless two of its staff turn it off), the month that has just ended, once per party it owes and
 * currency. Only that month: a country that turns it on is never invoiced backwards for months its parties invoiced themselves.
 * Numbered in a series of its own per company (NL-2026-SB00001; Bulgaria 3000000001). A real invoice waits for the company's
 * own VAT number and address, as every invoice of ours does (invoice-sender.ts). A Kenyan company's are not made here: a
 * buyer's invoice there goes through eTIMS.
 */
@Injectable()
export class SelfBillingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('SelfBilling');
  private readonly invoices = new PersistentMap<string, SelfBilledInvoice>('self-billed-invoices');
  /** The last number given, per company, scope and series: `${entityId}:${scope}:${test ? 'test' : 'real'}`. */
  private readonly counters = new PersistentMap<string, number>('self-billed-counters');
  /** What each party says its invoices carry, by `${kind}:${payeeId}`. */
  private readonly details = new PersistentMap<string, PayeeInvoiceDetails>('payee-invoice-details');
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private held = new Map<string, number>();

  constructor(
    private readonly books: BooksService,
    private readonly entities: EntityService,
    private readonly mdps: MdpService,
    private readonly agents: AgentService,
    private readonly drivers: DriverService,
    private readonly fleets: FleetManagerService,
    @Optional() private readonly hub?: PaymentHubService,
    @Optional() private readonly mollie?: MollieConnectService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  onApplicationBootstrap(): void {
    void this.issueDue().catch((err) => this.logger.warn(`self-billing: ${(err as Error).message}`));
    this.timer = setInterval(() => void this.issueDue().catch(() => undefined), LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async issueDue(now: number = Date.now()): Promise<SelfBilledInvoice[]> {
    if (this.running) return [];
    this.running = true;
    try {
      return await this.issue(now);
    } finally {
      this.running = false;
    }
  }

  private async issue(now: number): Promise<SelfBilledInvoice[]> {
    const month = previousMonth(now);
    const made: SelfBilledInvoice[] = [];
    const held = new Map<string, number>();
    const done = new Set([...this.invoices.values()].map((i) => `${i.entityId}|${i.payeeId}|${i.currency}|${i.month}`));
    for (const company of this.entities.sisters()) {
      const country = (company.jurisdiction ?? '').toUpperCase();
      if (!country || !selfBillingOn(country) || fiscalWayOf(country) === 'etims') continue;
      const groups = selfBilledLinesOf(this.books as unknown as SelfBillingBooks, company.entityId, month);
      if (!groups.size) continue;
      const rate = EntityService.resolveTax(company).ratePct;
      const test = !this.liveMoneyIn(company.entityId);
      const sender = senderOf(company);
      for (const g of groups.values()) {
        if (done.has(`${company.entityId}|${g.payeeId}|${g.currency}|${month}`)) continue;
        const payee = this.payeeOf(g.payeeId);
        if (!payee) continue;
        if (!test && heldFor(sender, rate > 0).length) {
          held.set(company.entityId, (held.get(company.entityId) ?? 0) + 1);
          continue;
        }
        const vat = vatOf({ supplierVat: payee.party.vatNumber, supplierCountry: payee.country, companyCountry: country, rate });
        const totals = selfBilledTotals(g.lines, vat, rate);
        if (!totals.gross) continue;
        const year = Number(month.slice(0, 4));
        const counterKey = `${company.entityId}:${counterScope(country, year)}:${test ? 'test' : 'real'}`;
        const next = (this.counters.get(counterKey) ?? 0) + 1;
        this.counters.set(counterKey, next);
        const inv: SelfBilledInvoice = {
          invoiceId: `sb_${randomBytes(9).toString('base64url')}`,
          number: invoiceNumber(country, year, 'self', next, test),
          test,
          entityId: company.entityId,
          country,
          payeeKind: payee.kind,
          payeeId: g.payeeId,
          month,
          issuedAt: new Date(now).toISOString(),
          currency: g.currency,
          vat,
          rate: vat === 'included' ? rate : 0,
          ...totals,
          lines: g.lines,
          supplier: payee.party,
          customer: sender.party,
        };
        this.invoices.set(inv.invoiceId, inv);
        made.push(inv);
        await this.tell(payee, inv);
      }
    }
    this.held = held;
    return made;
  }

  /** Real self-billed invoices of a company held back on the last look: its VAT number or address is not recorded yet. */
  waitingFor(entityId: string): number {
    return this.held.get(entityId) ?? 0;
  }

  /** A party's invoices, its details and whether its company makes them: for the party's own app. */
  viewFor(kind: SelfBilledPayee, payeeId: string, country: string | undefined): SelfBillingView {
    const payee = this.payeeOf(payeeId, kind);
    const invoices = [...this.invoices.values()]
      .filter((i) => i.payeeId === payeeId && i.payeeKind === kind)
      .sort((a, b) => b.month.localeCompare(a.month) || b.issuedAt.localeCompare(a.issuedAt))
      .map(rowOfSelfBilled);
    const p = payee?.party;
    return {
      on: selfBillingOn(country ?? payee?.country),
      details: { name: p?.name ?? '', ...(p?.address ? { address: p.address } : {}), ...(p?.vatNumber ? { vatNumber: p.vatNumber } : {}), ...(p?.registrationNumber ? { registrationNumber: p.registrationNumber } : {}), editable: kind !== 'partner' },
      invoices,
    };
  }

  /** One invoice as a page, for the party it is made out from only. */
  html(invoiceId: string, kind: SelfBilledPayee, payeeId: string): string {
    const inv = this.invoices.get(invoiceId);
    if (!inv || inv.payeeId !== payeeId || inv.payeeKind !== kind) throw refused('NOT_FOUND', said('refuse.selfBilling.noSuchInvoice', { invoiceId }));
    return selfBilledHtml(inv);
  }

  /** What the party says its invoices carry: each field given replaces the one on record; an empty one clears it. */
  setDetails(kind: SelfBilledPayee, payeeId: string, patch: { name?: unknown; address?: unknown; vatNumber?: unknown; registrationNumber?: unknown }, now: number = Date.now()): SelfBillingDetailsView {
    if (kind === 'partner') throw refused('FORBIDDEN', said('refuse.selfBilling.partnerKeepsRecord'));
    const key = `${kind}:${payeeId}`;
    const had = this.details.get(key);
    const pick = (field: keyof Omit<PayeeInvoiceDetails, 'setAt'>, max: number): string | undefined => (patch[field] === undefined ? had?.[field] : clean(patch[field], max));
    const vatNumber = pick('vatNumber', 20)?.toUpperCase().replace(/[\s.-]/g, '');
    if (vatNumber && !/^[A-Z0-9]{4,20}$/.test(vatNumber)) throw refused('VALIDATION_FAILED', said('refuse.selfBilling.vatNumber'), { field: 'vatNumber' });
    const next: PayeeInvoiceDetails = {
      ...(pick('name', 120) ? { name: pick('name', 120) } : {}),
      ...(pick('address', 200) ? { address: pick('address', 200) } : {}),
      ...(vatNumber ? { vatNumber } : {}),
      ...(pick('registrationNumber', 40) ? { registrationNumber: pick('registrationNumber', 40) } : {}),
      setAt: new Date(now).toISOString(),
    };
    this.details.set(key, next);
    return this.viewFor(kind, payeeId, undefined).details;
  }

  /**
   * Who a payee of the books is, from the id it is kept under: a hub by its id, a partner by its company id, a shop, a fleet
   * or a courier by its DID. The party as its record names it, then what it gave in its own Settings over that.
   */
  private payeeOf(payeeId: string, only?: SelfBilledPayee): Payee | undefined {
    const base = this.recordOf(payeeId, only);
    if (!base) return undefined;
    const given = base.kind === 'partner' ? undefined : this.details.get(`${base.kind}:${payeeId}`);
    if (!given) return base;
    return {
      ...base,
      party: {
        ...base.party,
        ...(given.name ? { name: given.name } : {}),
        ...(given.address ? { address: given.address } : {}),
        ...(given.vatNumber ? { vatNumber: given.vatNumber } : {}),
        ...(given.registrationNumber ? { registrationNumber: given.registrationNumber } : {}),
      },
    };
  }

  private recordOf(payeeId: string, only?: SelfBilledPayee): Payee | undefined {
    const wants = (k: SelfBilledPayee) => !only || only === k;
    const hub = wants('hub') ? this.mdps.find(payeeId) : undefined;
    if (hub) return { kind: 'hub', party: { name: hub.name, ...(hub.address ? { address: hub.address } : {}) }, country: hub.country, tellDid: hub.did };
    const entity = wants('partner') ? this.entities.find(payeeId) : undefined;
    if (entity?.kind === 'partner') return { kind: 'partner', party: companyParty(entity, entity.name), country: entity.jurisdiction, tellDid: entity.did };
    const shop = wants('shop') ? this.agents.find(payeeId) : undefined;
    if (shop) return { kind: 'shop', party: { name: shop.shopName, ...(shop.physicalAddress ? { address: shop.physicalAddress } : {}) }, country: shop.country, tellDid: shop.did };
    const fleet = wants('fleet') ? this.fleetOf(payeeId) : undefined;
    if (fleet) {
      const name = fleet.tradingName?.trim() || fleet.companyName;
      return {
        kind: 'fleet',
        party: {
          name,
          ...(fleet.companyName && fleet.companyName !== name ? { legalName: fleet.companyName } : {}),
          ...(fleet.depotAddress ? { address: fleet.depotAddress } : {}),
          ...(fleet.requirements?.businessRegistrationNo ? { registrationNumber: fleet.requirements.businessRegistrationNo } : {}),
        },
        country: fleet.jurisdiction,
        tellDid: fleet.did,
      };
    }
    const courier = wants('courier') ? this.drivers.find(payeeId) : undefined;
    if (courier) {
      // A courier who connected Mollie is named as Mollie knows its business; else by the name and place it carries under.
      const o = this.mollie?.connection(payeeId)?.organization;
      const a = o?.address;
      const mollieAddress = a ? [a.streetAndNumber, [a.postalCode, a.city].filter(Boolean).join(' '), a.country].filter(Boolean).join(', ') : '';
      const address = mollieAddress || courier.carrierPlace?.address;
      return {
        kind: 'courier',
        party: { name: o?.name || courier.displayName || payeeId, ...(address ? { address } : {}), ...(o?.registrationNumber ? { registrationNumber: o.registrationNumber } : {}), ...(o?.vatNumber ? { vatNumber: o.vatNumber } : {}) },
        country: courier.jurisdiction,
        tellDid: courier.did,
      };
    }
    return undefined;
  }

  private fleetOf(did: string): ReturnType<FleetManagerService['get']> | undefined {
    try {
      return this.fleets.get(did);
    } catch {
      return undefined;
    }
  }

  private liveMoneyIn(entityId: string): boolean {
    try {
      return this.hub?.account(entityId, 'in').live ?? false;
    } catch {
      return false;
    }
  }

  private async tell(payee: Payee, inv: SelfBilledInvoice): Promise<void> {
    if (!this.notifications || !payee.tellDid) return;
    try {
      await this.notifications.notify(payee.tellDid, {
        kind: 'self_billed_invoice',
        ...noticeOf(
          said('selfBilled.told.title', { kind: said(inv.test ? 'feeInvoice.kind.test' : 'feeInvoice.kind.invoice'), number: inv.number, month: monthShown(monthWords(inv.month), inv.month) }),
          said('selfBilled.told.body', { sum: money(`${inv.currency} ${inv.gross.toFixed(2)}`, inv.gross, inv.currency) }),
        ),
        tag: `self-billed:${inv.invoiceId}`,
        data: { invoiceId: inv.invoiceId },
      });
    } catch (err) {
      this.logger.warn(`self-billed invoice ${inv.number} could not be told: ${(err as Error).message}`);
    }
  }
}

function monthWords(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en', { month: 'long', timeZone: 'UTC' })} ${y}`;
}
