import { Body, Controller, Get, Header, Param, Post, Put } from '@nestjs/common';
import { auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { ToLookAlong } from '../../foundation/auth/looking-along';
import { PartnerContactService } from './partner-contact.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { CarrierFeeService } from './carrier-fee.service';
import { CarrierPermitService } from './carrier-permit.service';
import { CarrierSettleService } from './carrier-settle.service';
import { AnswerPaidDto, CarrierAccounts, CarrierFeeView, CarrierPayWayDto, CarrierPermitView, CarrierPricesDto, CarrierPricesView, CarrierRow, CarrierRows, FeePaidDto, MyCarrierAccounts, PermitAskDto, PermitDecisionDto, PermitEndDto, PermitTermsDto, SayAgainDto, SayPaidDto, SettlementRow } from './carrier.types';
import { DriverService } from './driver.service';
import { MdpService } from './mdp.service';
import { PartnerHoldService } from './partner-hold.service';
import { handIdsOf } from './partner-ledger.controller';
import { PayoutNumberService } from './payout-number.service';
import { PartnerMemberService } from './partner-member.service';
import { staffOf } from './staff-of';

/**
 * 2026-12-26 — THE DOORS OF A CARRIER THAT SELLS TRIPS WHERE WE ONLY MATCH (carrier.types.ts; the owner: "the partner app should handle
 * this while the permission runs via staff console"). Our staff give and take back the permission, and read how its weeks stand; its own
 * people ask for it, set the prices, pay everybody who handled a parcel and answer them; every shop, hub, courier and fleet reads what
 * it is owed and says whether it came.
 */
@Controller('sbg')
export class CarrierController {
  constructor(
    private readonly permits: CarrierPermitService,
    private readonly weeks: CarrierSettleService,
    private readonly fees: CarrierFeeService,
    private readonly members: PartnerMemberService,
    private readonly entities: EntityService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    private readonly holds: PartnerHoldService,
    private readonly contacts: PartnerContactService,
    private readonly numbers: PayoutNumberService,
  ) {}

  /* ------------------------------------------------------------------------ our staff -- */

  /** Every carrier that asked or was put forward: what waits for a member of staff, whether it sells, how late it is. */
  @Roles('operator')
  @Get('carriers')
  carriers(@Actor() actor: IntrospectionResult): CarrierRows {
    const me = staffKeyOf(actor);
    const items = this.permits.known().flatMap((p): CarrierRow[] => {
      const e = this.entities.find(p.entityId);
      if (!e) return [];
      const v = this.permits.viewFor(p.entityId, 'company');
      return [
        {
          entityId: p.entityId,
          name: e.name,
          country: p.country,
          state: v.state,
          sells: v.sells,
          pauses: v.pauses,
          ...(p.pending ? { waits: 'confirm' as const, ...(me && p.pending.byKey === me ? { mine: true } : {}) } : p.state === 'asked' ? { waits: 'look' as const } : {}),
          ...(e.hold ? { heldAt: e.hold.at } : {}),
          ...this.weeks.lateOf(p.entityId),
          currency: this.permits.currencyOf(e),
        },
      ];
    });
    // 2026-12-26 — and every other partner on hold: the one that stands in for us in its country asked for no permission.
    const listed = new Set(items.map((i) => i.entityId));
    for (const e of this.holds.heldNow()) {
      if (listed.has(e.entityId)) continue;
      items.push({ entityId: e.entityId, name: e.name, country: e.jurisdiction ?? '', state: 'none', sells: false, pauses: ['hold'], heldAt: (e.hold as { at: string }).at, overdue: 0, overdueHands: 0, notReceived: 0, currency: this.permits.currencyOf(e) });
    }
    return { items: items.sort((a, b) => Number(Boolean(b.waits)) - Number(Boolean(a.waits)) || b.overdueHands - a.overdueHands || a.name.localeCompare(b.name)) };
  }

  @Roles('operator')
  @Get('entities/:entityId/carrier-permit')
  permitOf(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): CarrierPermitView {
    return this.permits.viewFor(entityId, { staffKey: staffKeyOf(actor) });
  }

  /** Put forward by one member of staff, with the terms — or a change to the terms of one already given. A different one confirms. */
  @Roles('operator')
  @Post('entities/:entityId/carrier-permit')
  putForward(@Param('entityId') entityId: string, @Body() dto: PermitTermsDto, @Actor() actor: IntrospectionResult): CarrierPermitView {
    return this.permits.putForward(entityId, { feePct: dto.feePct, arrivals: dto.arrivals, ...(dto.feeEntityId ? { feeEntityId: dto.feeEntityId } : {}) }, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('entities/:entityId/carrier-permit/decision')
  decide(@Param('entityId') entityId: string, @Body() dto: PermitDecisionDto, @Actor() actor: IntrospectionResult): CarrierPermitView {
    // 2026-12-29 — whoever looks after a partner may put it forward, or say no; the yes is somebody else's.
    if (dto.give) this.contacts.refuseContact(entityId, staffKeyOf(actor));
    return this.permits.decide(entityId, dto.give, dto.note, staffOf(actor, dto.by));
  }

  /** Taken back at once, by one member of staff with why: no new parcel. Those on their way go on, and are paid. */
  @Roles('operator')
  @Post('entities/:entityId/carrier-permit/end')
  end(@Param('entityId') entityId: string, @Body() dto: PermitEndDto, @Actor() actor: IntrospectionResult): CarrierPermitView {
    return this.permits.end(entityId, dto.reason, staffOf(actor, dto.by));
  }

  /** How its weeks stand: who it owes, who is late, which payments never came. Never a hand's payout number: that is the carrier's to read. */
  @Roles('operator')
  @Get('entities/:entityId/carrier-accounts')
  accountsOf(@Param('entityId') entityId: string): CarrierAccounts {
    return this.weeks.accounts(entityId, Date.now(), false);
  }

  @Roles('operator')
  @Get('entities/:entityId/carrier-fees')
  feesOf(@Param('entityId') entityId: string): CarrierFeeView {
    return this.fees.viewFor(entityId);
  }

  @Roles('operator')
  @Post('entities/:entityId/carrier-fees/:invoiceId/paid')
  feePaid(@Param('entityId') entityId: string, @Param('invoiceId') invoiceId: string, @Body() dto: FeePaidDto, @Actor() actor: IntrospectionResult): CarrierFeeView {
    return this.fees.markPaid(entityId, invoiceId, dto.reference, auditActor(actor, dto.by));
  }

  @Roles('operator')
  @Get('entities/:entityId/carrier-fees/:invoiceId/page')
  @Header('Content-Type', 'text/html; charset=utf-8')
  feePageOf(@Param('entityId') entityId: string, @Param('invoiceId') invoiceId: string): string {
    return this.fees.html(entityId, invoiceId);
  }

  /* ------------------------------------------------------ the carrier, in the Partner app -- */

  @Roles('partner')
  @Get('partner/me/permit')
  @ToLookAlong()
  myPermit(@Actor() actor: IntrospectionResult): CarrierPermitView {
    return this.permits.viewFor(this.members.requireReader(actor).entity.entityId, 'company');
  }

  /** It asks to sell trips here, and says yes to what it takes on. */
  @Roles('partner')
  @Post('partner/me/permit/ask')
  askPermit(@Body() dto: PermitAskDto, @Actor() actor: IntrospectionResult): CarrierPermitView {
    const { entity, member } = this.members.requireMember(actor);
    return this.permits.ask(entity.entityId, dto.agreed, member.name);
  }

  @Roles('partner')
  @Get('partner/me/prices')
  @ToLookAlong()
  myPrices(@Actor() actor: IntrospectionResult): CarrierPricesView {
    return this.permits.pricesView(this.members.requireReader(actor).entity.entityId);
  }

  @Roles('partner')
  @Put('partner/me/prices')
  setPrices(@Body() dto: CarrierPricesDto, @Actor() actor: IntrospectionResult): CarrierPricesView {
    const { entity, member } = this.members.requireMember(actor);
    return this.permits.setPrices(entity.entityId, dto, member.name);
  }

  /** Where a sender pays it itself: its own number, its own payment code. A change is shown at the counters a day later. */
  @Roles('partner')
  @Put('partner/me/pay-way')
  setPayWay(@Body() dto: CarrierPayWayDto, @Actor() actor: IntrospectionResult): CarrierPricesView {
    const { entity, member } = this.members.requireMember(actor);
    return this.permits.setPayWay(entity.entityId, dto, member.name);
  }

  @Roles('partner')
  @Get('partner/me/accounts')
  @ToLookAlong()
  myAccounts(@Actor() actor: IntrospectionResult): CarrierAccounts {
    return this.weeks.accounts(this.members.requireReader(actor).entity.entityId);
  }

  /** Paid to this shop, hub, driver or fleet, outside SeeBuyGet: how, and the payment's reference. */
  @Roles('partner')
  @Post('partner/me/accounts/:payeeId/paid')
  payHand(@Param('payeeId') payeeId: string, @Body() dto: SayPaidDto, @Actor() actor: IntrospectionResult): SettlementRow {
    const { entity, member } = this.members.requireMember(actor);
    return this.weeks.sayPaid('carrier', entity.entityId, payeeId, dto, member.name);
  }

  @Roles('partner')
  @Post('partner/me/payments/:settlementId/again')
  payAgain(@Param('settlementId') settlementId: string, @Body() dto: SayAgainDto, @Actor() actor: IntrospectionResult): SettlementRow {
    const { entity, member } = this.members.requireMember(actor);
    return this.weeks.sayAgain('carrier', { carrierEntityId: entity.entityId }, settlementId, dto, member.name);
  }

  /** A shop said it handed over the cash it held: it came, or it did not. */
  @Roles('partner')
  @Post('partner/me/payments/:settlementId/answer')
  answerShop(@Param('settlementId') settlementId: string, @Body() dto: AnswerPaidDto, @Actor() actor: IntrospectionResult): SettlementRow {
    const { entity, member } = this.members.requireMember(actor);
    return this.weeks.answer('carrier', { carrierEntityId: entity.entityId }, settlementId, dto.received, dto.note, member.name);
  }

  @Roles('partner')
  @Get('partner/me/fee')
  @ToLookAlong()
  myFee(@Actor() actor: IntrospectionResult): CarrierFeeView {
    return this.fees.viewFor(this.members.requireReader(actor).entity.entityId);
  }

  @Roles('partner')
  @Get('partner/me/fee/:invoiceId/page')
  @ToLookAlong()
  @Header('Content-Type', 'text/html; charset=utf-8')
  myFeePage(@Param('invoiceId') invoiceId: string, @Actor() actor: IntrospectionResult): string {
    return this.fees.html(this.members.requireReader(actor).entity.entityId, invoiceId);
  }

  /* -------------------------------------------------- a shop, a hub, a courier, a fleet -- */

  /** What each carrier owes them, or they hold for it, week by week — and the payments between them. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Get('partner-owed/accounts')
  mine(@Actor() actor: IntrospectionResult): MyCarrierAccounts {
    const mine = this.weeks.mine(handIdsOf(actor, this.mdps, this.drivers));
    const isOwed = mine.items.some((a) => a.due.amount > 0.005 || a.running.amount > 0.005);
    return { ...mine, ...(isOwed && this.numbers.needsNumber(actor) ? { needsNumber: true } : {}) };
  }

  /** A shop handed over a carrier's cash, where it held more than it earned. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Post('partner-owed/accounts/:carrierEntityId/handed-over')
  handedOver(@Param('carrierEntityId') carrierEntityId: string, @Body() dto: SayPaidDto, @Actor() actor: IntrospectionResult): SettlementRow {
    return this.weeks.sayPaid('hand', carrierEntityId, handIdsOf(actor, this.mdps, this.drivers)[0] ?? '', dto, auditActor(actor));
  }

  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Post('partner-owed/payments/:settlementId/again')
  handedAgain(@Param('settlementId') settlementId: string, @Body() dto: SayAgainDto, @Actor() actor: IntrospectionResult): SettlementRow {
    return this.weeks.sayAgain('hand', { payeeIds: handIdsOf(actor, this.mdps, this.drivers) }, settlementId, dto, auditActor(actor));
  }

  /** The carrier says it paid them: it came, or it did not. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Post('partner-owed/payments/:settlementId/answer')
  answer(@Param('settlementId') settlementId: string, @Body() dto: AnswerPaidDto, @Actor() actor: IntrospectionResult): SettlementRow {
    return this.weeks.answer('hand', { payeeIds: handIdsOf(actor, this.mdps, this.drivers) }, settlementId, dto.received, dto.note, auditActor(actor));
  }
}

/** Who reads, for "you put this forward": never a refusal here — reading takes no named sign-in. */
function staffKeyOf(actor: IntrospectionResult): string | undefined {
  try {
    return staffOf(actor).key;
  } catch {
    return undefined;
  }
}
