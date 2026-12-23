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
import { invoiceDetailsFirst, selfBillingOn } from './country-checklist';
import { DriverService } from './driver.service';
import { companyParty, type FeeInvoiceParty } from './fee-invoice.service';
import { FleetManagerService } from './fleet-manager.service';
import { DETAILS_MISSING, type DetailsAsked, type DetailsMissing, DetailsMissingRow, detailsMissing, type DetailsNotice, monthBefore, reminderMoment } from './invoice-details';
import { counterScope, invoiceNumber } from './invoice-number';
import { heldFor, senderOf } from './invoice-sender';
import { MdpService } from './mdp.service';
import { listOf, money, month as monthShown, noticeOf, said } from './notice-words/say';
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
  @ApiProperty({ enum: DETAILS_MISSING, isArray: true, description: 'What its invoices still lack: an address, or a word on its VAT number (saved without one, it is said).' }) missing: DetailsMissing[];
  @ApiProperty({ description: 'Whether they come first: no shift starts, and no papers go to staff, before what is missing is in.' }) needed: boolean;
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
  /** It told us how it stands with VAT: its details saved once, or a tax number on a partner's record (invoice-details.ts). */
  vatSaid: boolean;
}

/** Where a notice about its invoices opens in each party's own app: the screen they are on, and (`invoices=`) what on it. */
const OPENS: Record<SelfBilledPayee, string> = { hub: '/?go=settings', courier: '/?go=earnings', fleet: '/?go=earnings', shop: '/?go=earnings', partner: '/?go=money' };

const whatMissing = (missing: DetailsMissing[]) => listOf(missing.map((m) => said(m === 'address' ? 'selfBilled.ask.address' : 'selfBilled.ask.vatNumber')));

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
 *
 * 2026-12-23 — and, in the last days of a month, whoever we owe for it and whose details are not complete is reminded once, before
 * the invoice is made (invoice-details.ts); staff are told how many, and read who on the console's Money screen.
 */
@Injectable()
export class SelfBillingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('SelfBilling');
  private readonly invoices = new PersistentMap<string, SelfBilledInvoice>('self-billed-invoices');
  /** The last number given, per company, scope and series: `${entityId}:${scope}:${test ? 'test' : 'real'}`. */
  private readonly counters = new PersistentMap<string, number>('self-billed-counters');
  /** What each party says its invoices carry, by `${kind}:${payeeId}`. */
  private readonly details = new PersistentMap<string, PayeeInvoiceDetails>('payee-invoice-details');
  /** Who was reminded that its details are not complete, by `${entityId}|${kind}:${payeeId}`: the last month it was. */
  private readonly asked = new PersistentMap<string, DetailsAsked>('payee-invoice-details-asked');
  /** The day a fleet's office was last told a driver stood waiting for its details. */
  private readonly officeTold = new Map<string, string>();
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
    const look = () => {
      void this.issueDue().catch((err) => this.logger.warn(`self-billing: ${(err as Error).message}`));
      void this.remindDue().catch((err) => this.logger.warn(`invoice details: ${(err as Error).message}`));
    };
    look();
    this.timer = setInterval(look, LOOK_EVERY_MS);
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
      details: { name: p?.name ?? '', ...(p?.address ? { address: p.address } : {}), ...(p?.vatNumber ? { vatNumber: p.vatNumber } : {}), ...(p?.registrationNumber ? { registrationNumber: p.registrationNumber } : {}), editable: kind !== 'partner', missing: payee ? detailsMissing(payee.party, payee.vatSaid) : [], needed: this.needed(kind, payeeId).length > 0 },
      invoices,
    };
  }

  /** Our companies that make these invoices: the country's switch on, and not where the tax authority takes each sale itself. */
  private billing(): Array<{ entityId: string; country: string }> {
    return this.entities
      .sisters()
      .map((c) => ({ entityId: c.entityId, country: (c.jurisdiction ?? '').toUpperCase() }))
      .filter((c) => c.country && selfBillingOn(c.country) && fiscalWayOf(c.country) !== 'etims');
  }

  /**
   * THE REMINDER (2026-12-23): in the last days of the month, by day in the company's country, each party it owes for work done this
   * month and whose details are not complete, once that month, and once only where two companies owe it. How many were reminded.
   */
  async remindDue(now: number = Date.now()): Promise<number> {
    const toAsk: Array<{ payee: Payee; payeeId: string; missing: DetailsMissing[]; month: string }> = [];
    for (const { entityId, country } of this.billing()) {
      const { month, remind } = reminderMoment(country, now);
      if (!remind) continue;
      for (const g of selfBilledLinesOf(this.books as unknown as SelfBillingBooks, entityId, month).values()) {
        const payee = this.payeeOf(g.payeeId);
        const missing = payee ? detailsMissing(payee.party, payee.vatSaid) : [];
        if (!payee || !missing.length) continue;
        const key = `${entityId}|${payee.kind}:${g.payeeId}`;
        const had = this.asked.get(key);
        if (had?.month === month) continue;
        const before = [...this.asked.values()].some((a) => a.kind === payee.kind && a.payeeId === g.payeeId && a.month === month);
        // Every one is written before the first is told: staff read the whole count, and a server that stops between the two leaves a
        // reminder out rather than sending it twice.
        this.asked.set(key, { entityId, kind: payee.kind, payeeId: g.payeeId, month, at: new Date(now).toISOString(), times: had?.month === monthBefore(month) ? had.times + 1 : 1 });
        if (!before) toAsk.push({ payee, payeeId: g.payeeId, missing, month });
      }
    }
    for (const a of toAsk) await this.askDetails(a.payee, a.payeeId, a.missing, a.month);
    return toAsk.length;
  }

  /**
   * For staff who keep the money: everybody our companies owe for work done this month or the month before, whose details are not
   * complete, by company. Read when somebody looks.
   */
  detailsMissing(now: number = Date.now()): DetailsMissingRow[] {
    const rows: DetailsMissingRow[] = [];
    for (const { entityId, country } of this.billing()) {
      const { month } = reminderMoment(country, now);
      const owed = new Set([month, monthBefore(month)].flatMap((m) => [...selfBilledLinesOf(this.books as unknown as SelfBillingBooks, entityId, m).values()].map((g) => g.payeeId)));
      for (const payeeId of owed) {
        const payee = this.payeeOf(payeeId);
        const missing = payee ? detailsMissing(payee.party, payee.vatSaid) : [];
        if (!payee || !missing.length) continue;
        const asked = this.asked.get(`${entityId}|${payee.kind}:${payeeId}`);
        rows.push({ entityId, country, kind: payee.kind, payeeId, name: payee.party.name, missing, ...(asked ? { askedAt: asked.at, times: asked.times } : {}) });
      }
    }
    return rows.sort((a, b) => a.country.localeCompare(b.country) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  }

  /**
   * What staff are told, one row a company, while the month's last days last: how many were reminded, then, with two days to go, how
   * many still lack something. Read every minute by the staff notices, so from the reminders kept, never from the books.
   */
  detailsNotices(now: number = Date.now()): DetailsNotice[] {
    const asked = [...this.asked.values()];
    if (!asked.length) return [];
    return this.billing().flatMap(({ entityId, country }) => {
      const { month, last } = reminderMoment(country, now);
      const theirs = asked.filter((a) => a.entityId === entityId && a.month === month);
      const count = last ? theirs.filter((a) => this.stillMissing(a)).length : theirs.length;
      return count ? [{ entityId, country, month, step: last ? ('last' as const) : ('asked' as const), count }] : [];
    });
  }

  private stillMissing(a: DetailsAsked): boolean {
    const payee = this.payeeOf(a.payeeId, a.kind);
    return Boolean(payee && detailsMissing(payee.party, payee.vatSaid).length);
  }

  /**
   * WHAT COMES FIRST (2026-12-23, the owner: "we can make it mandatory right? like not being able to continue/start"): what a party's
   * invoices still lack where its country asks it before paid work starts, and a company of ours there makes them. Nothing for a fleet's
   * driver, whose fleet is paid, nor for a partner, whose company record staff keep.
   */
  needed(kind: SelfBilledPayee, payeeId: string): DetailsMissing[] {
    if (kind === 'partner' || (kind === 'courier' && this.drivers.find(payeeId)?.managerDid)) return [];
    const payee = this.payeeOf(payeeId, kind);
    const country = payee?.country?.toUpperCase();
    if (!payee || !country || !invoiceDetailsFirst(country) || !this.billing().some((c) => c.country === country)) return [];
    return detailsMissing(payee.party, payee.vatSaid);
  }

  /** Before a shop or a hub sends its papers: refused while its details are missing, saying which; its app opens the form. */
  assertDetails(kind: SelfBilledPayee, payeeId: string): void {
    const missing = this.needed(kind, payeeId);
    if (missing.length) throw refused('INVOICE_DETAILS_NEEDED', said('refuse.selfBilling.detailsFirst', { what: whatMissing(missing) }), { field: missing[0] === 'address' ? 'address' : 'vatNumber' });
  }

  /**
   * Before a shift: a courier who works for themselves, or the fleet the driver drives for, since it is who we pay. A fleet's driver
   * cannot fill it in, so is told the office has to, and the office is told who stood waiting: once a day, opening the form.
   */
  assertMayStart(driverDid: string, now: number = Date.now()): void {
    const fleetDid = this.drivers.find(driverDid)?.managerDid;
    if (!fleetDid) return this.assertDetails('courier', driverDid);
    const missing = this.needed('fleet', fleetDid);
    if (!missing.length) return;
    void this.tellOffice(fleetDid, driverDid, missing, now);
    throw refused('CANNOT_COUPLE', said('refuse.selfBilling.officeFirst'));
  }

  private async tellOffice(fleetDid: string, driverDid: string, missing: DetailsMissing[], now: number): Promise<void> {
    const day = new Date(now).toISOString().slice(0, 10);
    if (!this.notifications || this.officeTold.get(fleetDid) === day) return;
    this.officeTold.set(fleetDid, day);
    try {
      await this.notifications.notify(
        fleetDid,
        { kind: 'invoice_details', ...noticeOf(said('selfBilled.office.title', { driver: this.drivers.find(driverDid)?.displayName ?? '' }), said('selfBilled.office.body', { what: whatMissing(missing) })), link: `${OPENS.fleet}&invoices=details`, tag: `invoice-details:${fleetDid}` },
        { replaces: true },
      );
    } catch (err) {
      this.logger.warn(`the fleet ${fleetDid} was not told its invoice details come first: ${(err as Error).message}`);
    }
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
      vatSaid: true,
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
    if (hub) return { kind: 'hub', party: { name: hub.name, ...(hub.address ? { address: hub.address } : {}) }, country: hub.country, tellDid: hub.did, vatSaid: false };
    const entity = wants('partner') ? this.entities.find(payeeId) : undefined;
    if (entity?.kind === 'partner') return { kind: 'partner', party: companyParty(entity, entity.name), country: entity.jurisdiction, tellDid: entity.did, vatSaid: Boolean(entity.record?.taxRegistrations?.some((t) => t.number?.trim())) };
    const shop = wants('shop') ? this.agents.find(payeeId) : undefined;
    if (shop) return { kind: 'shop', party: { name: shop.shopName, ...(shop.physicalAddress ? { address: shop.physicalAddress } : {}) }, country: shop.country, tellDid: shop.did, vatSaid: false };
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
        vatSaid: false,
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
        vatSaid: false,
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

  /** The reminder itself, opening its details in one tap: what is missing, and that saving without a VAT number is an answer. */
  private async askDetails(payee: Payee, payeeId: string, missing: DetailsMissing[], month: string): Promise<void> {
    if (!this.notifications || !payee.tellDid) return;
    const what = whatMissing(missing);
    const body = payee.kind === 'partner' ? said('selfBilled.ask.bodyPartner', { what }) : said(missing.includes('vat_number') ? 'selfBilled.ask.bodyVat' : 'selfBilled.ask.body', { what });
    try {
      await this.notifications.notify(
        payee.tellDid,
        { kind: 'invoice_details', ...noticeOf(said('selfBilled.ask.title', { month: monthShown(monthWords(month), month) }), body), link: `${OPENS[payee.kind]}&invoices=details`, tag: `invoice-details:${payeeId}`, data: { month } },
        { replaces: true },
      );
    } catch (err) {
      this.logger.warn(`the reminder of invoice details to ${payee.kind} ${payeeId} was not sent: ${(err as Error).message}`);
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
        // 2026-12-23 — it opens the invoice itself, in one tap.
        link: `${OPENS[payee.kind]}&invoices=${encodeURIComponent(inv.invoiceId)}`,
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
