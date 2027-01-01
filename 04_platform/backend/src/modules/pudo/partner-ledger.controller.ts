import { Body, Controller, Delete, Get, Optional, Param, Post, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { actingTenant, auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { EntityService } from '../../foundation/entity/entity.service';
import { HubPaymentView, PartnerFeeDto, PaymentAccountRead, PaymentAccountView, PayoutKeyDto, TryPaymentDto } from '../../foundation/payment-hub/hub.types';
import { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import { staffOf } from './staff-of';
import { CarrierSettleService } from './carrier-settle.service';
import { DriverService } from './driver.service';
import { MdpService } from './mdp.service';
import { MyPartnerOwed, PartnerLedgerService } from './partner-ledger.service';
import { PartnerPayoutService, PartnerPayoutsView } from './partner-payout.service';
import { PartnerChecksService, PartnerChecksView, PartnerFlagLookedDto, PartnerFlagRow, PartnerReviewRow } from './partner-checks.service';
import { PartnerOwedForPartner, PartnerMemberService } from './partner-member.service';
import { PartnerAccountService } from './partner-account.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { testMoneyCounts } from './test-money';
import { PartnerStatementPaidDto, PartnerStatementService, PartnerStatementView, PartnerStatementsView } from './partner-statement.service';
import { PayoutNumberService } from './payout-number.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-11-20 — WHAT A PARTNER OWES, READ (the payments plan, 3a; the owner: "console for staff"; the hands see it, "named"). Our
 * staff read a partner's whole record, by the partner company; a shop, a hub, a courier and a fleet's office each read what the
 * partners owe them. Nothing here moves money.
 */
@Controller('sbg')
export class PartnerLedgerController {
  constructor(
    private readonly ledger: PartnerLedgerService,
    private readonly entities: EntityService,
    private readonly drivers: DriverService,
    private readonly mdps: MdpService,
    private readonly checks: PartnerChecksService,
    private readonly hub: PaymentHubService,
    private readonly payouts: PartnerPayoutService,
    // 2026-11-24 — what a company of ours owes the partner, week by week (route plan part 4).
    private readonly statements: PartnerStatementService,
    private readonly weeks: CarrierSettleService,
    private readonly numbers: PayoutNumberService,
    // 2026-12-31 — its confirmed account, beside the one a key opens; its people, told of a key; and where test money counts.
    @Optional() private readonly accounts?: PartnerAccountService,
    @Optional() private readonly members?: PartnerMemberService,
    @Optional() private readonly presence?: PresenceService,
  ) {}

  /** 2026-11-24 — what companies of ours owe a partner, week by week, Sunday to Saturday (route plan part 4), for our staff. */
  @Roles('operator')
  @Get('entities/:entityId/partner-statements')
  statementsOf(@Param('entityId') entityId: string): PartnerStatementsView {
    this.requirePartner(entityId);
    return this.statements.statementsOf(entityId);
  }

  /** …paid by bank transfer: said by staff with the transfer's reference, and booked paid by the company that owed it. */
  @Roles('operator')
  @Post('entities/:entityId/partner-statements/:statementId/paid')
  statementPaid(@Param('entityId') entityId: string, @Param('statementId') statementId: string, @Body() dto: PartnerStatementPaidDto, @Actor() actor: IntrospectionResult): PartnerStatementView {
    this.requirePartner(entityId);
    return this.statements.markPaid(entityId, statementId, { by: auditActor(actor, dto.by), reference: dto.reference });
  }

  /** A partner's record, for our staff: every line it owes, and what it owes each hand in all. */
  @Roles('operator')
  @ApiQuery({ name: 'payeeId', required: false, description: 'Only what it owes this one hand.' })
  @Get('entities/:entityId/partner-owed')
  ofPartner(@Param('entityId') entityId: string, @Query('payeeId') payeeId?: string): PartnerOwedForPartner {
    this.requirePartner(entityId);
    const view = this.ledger.ledgerOf(entityId, { ...(payeeId ? { payeeId } : {}), paidLineIds: this.payouts.paidLineIds() });
    // 2026-12-26 — by name, as the partner reads it: staff cannot call an id.
    return { ...view, names: this.weeks.namesOf([...view.byPayee, ...view.lines]) };
  }

  /** 3b — the checks on a partner's figures, for our staff: what is still to look at, what was looked at, the last AI review. */
  @Roles('operator')
  @Get('entities/:entityId/partner-checks')
  checksOf(@Param('entityId') entityId: string): PartnerChecksView {
    this.requirePartner(entityId);
    return this.checks.checksOf(entityId);
  }

  /** Looked at, by name, with what was found. */
  @Roles('operator')
  @Post('entities/:entityId/partner-checks/:flagId/looked')
  looked(@Param('entityId') entityId: string, @Param('flagId') flagId: string, @Body() dto: PartnerFlagLookedDto, @Actor() actor: IntrospectionResult): PartnerFlagRow {
    this.requirePartner(entityId);
    return this.checks.markLooked(entityId, flagId, auditActor(actor), dto.note);
  }

  /** The AI review now, rather than at the day's turn: once an hour at most, as each one is paid for. */
  @Roles('operator')
  @Post('entities/:entityId/partner-checks/review')
  reviewNow(@Param('entityId') entityId: string): Promise<PartnerReviewRow> {
    this.requirePartner(entityId);
    return this.checks.review(entityId, Date.now(), { asked: true });
  }

  /**
   * 4a — THE PARTNER'S PAYMENT ACCOUNT, for our staff (the payments plan, step 4): which provider its money goes through —
   * the stand-in, test money, until its own provider is added and switched live — what the account holds, and its payments.
   */
  @Roles('operator')
  @Get('entities/:entityId/payment-account')
  async paymentAccount(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): Promise<PaymentAccountRead> {
    this.requirePartner(entityId);
    return { account: await this.accountFor(entityId, actor), totals: this.hub.totalsOf(entityId), payments: this.hub.paymentsOf(entityId) };
  }

  /** A try of the account: a payment prompt to a phone, on test money, by name — the whole loop seen working before any parcel. */
  @Roles('operator')
  @Post('entities/:entityId/payment-account/try')
  tryPayment(@Param('entityId') entityId: string, @Body() dto: TryPaymentDto, @Actor() actor: IntrospectionResult): Promise<HubPaymentView> {
    this.requirePartner(entityId);
    return this.hub.tryPayment(entityId, dto, auditActor(actor));
  }

  /**
   * 4b — OUR FEE ON THE PARTNER'S PAYMENTS (P4-c): a percentage of every payment into its account, set by our staff who keep the
   * money, by name. Counted on each payment as it is paid, and owed by the partner — a loan until a company of ours can
   * invoice it (L62).
   */
  @Roles('operator')
  @Post('entities/:entityId/payment-account/fee')
  async setFee(@Param('entityId') entityId: string, @Body() dto: PartnerFeeDto, @Actor() actor: IntrospectionResult): Promise<PaymentAccountView> {
    this.requirePartner(entityId);
    this.hub.setFee(entityId, dto.pct, auditActor(actor));
    return this.accountFor(entityId, actor);
  }

  /**
   * Route plan part 4 — THE PARTNER'S KEY AT ITS PAYOUT PROVIDER (Revolut Business in the European Union), entered by our staff by
   * name: asked of the provider first, then kept sealed and never shown again. A test key pays test money at once; a live key
   * waits for a second person.
   */
  @Roles('operator')
  @Post('entities/:entityId/payment-account/key')
  async setPayoutKey(@Param('entityId') entityId: string, @Body() dto: PayoutKeyDto, @Actor() actor: IntrospectionResult): Promise<PaymentAccountView> {
    this.requirePartner(entityId);
    const kept = await this.hub.setKey(entityId, dto, staffOf(actor));
    const put = kept.next ?? kept;
    this.members?.tellKey(entityId, { what: 'given', ends: put.keyEnds ?? '', test: put.keyTest, at: put.keyAt ?? new Date().toISOString() });
    return this.accountFor(entityId, actor);
  }

  /** 2026-12-31 — the key taken away, at once and by one of us alone: for a key somebody may have seen. `?next=1`: only the one that waits. */
  @Roles('operator')
  @Delete('entities/:entityId/payment-account/key')
  async takeKeyAway(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult, @Query('next') next?: string): Promise<PaymentAccountView> {
    this.requirePartner(entityId);
    const was = this.hub.keyViewFor(entityId);
    this.hub.removeKey(entityId, auditActor(actor), next === '1');
    this.members?.tellKey(entityId, { what: 'taken', ends: (next === '1' ? was.nextEnds : was.ends) ?? '', at: new Date().toISOString() });
    return this.accountFor(entityId, actor);
  }

  /** The live key switched on, by a second member of staff — never the one who entered it: the hands' payouts are real money from now. */
  @Roles('operator')
  @Post('entities/:entityId/payment-account/live')
  async switchLive(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): Promise<PaymentAccountView> {
    this.requirePartner(entityId);
    const live = this.hub.switchLive(entityId, staffOf(actor));
    this.members?.tellKey(entityId, { what: 'live', ends: live.keyEnds ?? '', at: live.liveAt ?? new Date().toISOString() });
    return this.accountFor(entityId, actor);
  }

  /** The account as whoever reads it sees it: whether the key is theirs, whether it opens the confirmed account, and whether test money counts. */
  private async accountFor(entityId: string, actor: IntrospectionResult): Promise<PaymentAccountView> {
    const view = await this.hub.accountView(entityId, Date.now(), { reader: actor?.actorName ? actor.revocationKey : undefined, confirmed: this.accounts?.currentOf(entityId)?.number });
    return { ...view, testCounts: testMoneyCounts(this.presence, this.entities.get(entityId).jurisdiction) };
  }

  /** 4c — a partner's payouts to its hands, for our staff: what waits and why, what was paid. */
  @Roles('operator')
  @Get('entities/:entityId/partner-payouts')
  payoutsOf(@Param('entityId') entityId: string): PartnerPayoutsView {
    this.requirePartner(entityId);
    return this.payouts.viewOf(entityId);
  }

  /** Pay the partner's hands now, rather than at the day's hour — by name: to try it, or after the account was topped up. */
  @Roles('operator')
  @Post('entities/:entityId/partner-payouts/run')
  payNow(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): Promise<PartnerPayoutsView> {
    this.requirePartner(entityId);
    return this.payouts.payNow(entityId, auditActor(actor));
  }

  private requirePartner(entityId: string): void {
    const entity = this.entities.get(entityId);
    if (entity.kind !== 'partner') throw refused('NOT_FOUND', said('refuse.partnerLedgerDoor.isNotAPartnerCompany', { name: entity.name }));
  }

  /** A hand's own: what any partner owes it — a courier its own, a fleet's office its fleet's, a hub and a shop theirs. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Get('partner-owed/mine')
  mine(@Actor() actor: IntrospectionResult): MyPartnerOwed {
    const mine = this.ledger.owedTo(handIdsOf(actor, this.mdps, this.drivers), this.payouts.paidLineIds());
    // A carrier's own steps are on its own card, with the same line there (CarrierController.mine).
    const isOwed = mine.lines.some((l) => !l.carrier && !l.paid && l.amount > 0);
    return { ...mine, ...(isOwed && this.numbers.needsNumber(actor) ? { needsNumber: true } : {}) };
  }
}

/** Whose work it is that this sign-in is paid for: a shop's, a hub's, a courier's own, or a fleet's. */
export function handIdsOf(actor: IntrospectionResult | undefined, mdps: MdpService, drivers: DriverService): string[] {
  if (actor?.role === 'agent' && actor.did) return [actor.did];
  if (actor?.role === 'mdp' && actor.did) {
    const hub = mdps.byDid(actor.did);
    return hub ? [hub.mdpId] : [];
  }
  if (actor?.role === 'driver' && actor.did) {
    // A fleet driver's road is its fleet's to be paid for: its office reads it.
    return drivers.get(actor.did).managerDid ? [] : [actor.did];
  }
  if (actor?.role === 'fleet_manager') {
    const fleet = actingTenant(actor);
    return fleet ? [fleet] : [];
  }
  throw refused('FORBIDDEN', said('refuse.partnerLedgerDoor.onlyAShopAHub'));
}
