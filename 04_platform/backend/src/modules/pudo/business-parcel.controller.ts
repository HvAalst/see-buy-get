import { Body, Controller, Delete, Get, Header, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { sayWhyFor } from '../../foundation/http/problem.filter';
import type { AskedIn } from './reader-language.service';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { BusinessService } from './business.service';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessParcelService, memberActor } from './business-parcel.service';
import { StoreInvoiceList } from './store-invoice';
import { StoreInvoiceService } from './store-invoice.service';
import { BagStickerView, MoveDropOffDto, VendorLedgerQueryDto, VendorOrdersQueryDto } from './pudo.dto';
import type { MoveView, MovedView } from './drop-off-move.service';
import {
  BusinessCallOffDto,
  BusinessCallOffView,
  BusinessCollectFromDto,
  BusinessCollectRoomDto,
  BusinessFillBagDto,
  BusinessAnotherWayDto,
  BusinessOpenBagDto,
  BusinessSealBagDto,
  DockView,
  DoorRaiseDto,
  ParcelPriceQueryDto,
  ParcelPriceView,
  BusinessParcelAccountView,
  BusinessEmailCodeDto,
  BusinessParcelDetail,
  BusinessParcelDto,
  BusinessParcelLabel,
  BusinessParcelList,
  BusinessParcelSent,
  BusinessTopUpDto,
  ParcelBook,
} from './business-parcel.types';

/**
 * A BUSINESS'S PARCELS (the user, 2026-10-29): its parcel account and the parcels paid from it. A business sign-in only —
 * staff send nothing in a business's name, and a viewer reads (BusinessMemberGuard).
 *
 * Declared static routes first, so `account` or `book` is never read as a parcel id.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class BusinessParcelController {
  constructor(
    private readonly businesses: BusinessService,
    private readonly parcels: BusinessParcelService,
    private readonly storeInvoices: StoreInvoiceService,
  ) {}

  /** The parcel account: its balance, a payment waiting to be confirmed — or whether one can be opened here. */
  @Roles('business')
  @Get('business/me/parcels/account')
  account(@Actor() actor: IntrospectionResult): BusinessParcelAccountView {
    const who = memberActor(this.businesses.requireMember(actor));
    const account = this.parcels.account(who);
    return account.open && this.storeInvoices.addressNeeded(this.parcels.requireAccount(who).vendorId) ? { ...account, addressNeeded: true } : account;
  }

  /** Open it. Asked again, it answers the one there is. */
  @Roles('business')
  @Post('business/me/parcels/account')
  open(@Actor() actor: IntrospectionResult): BusinessParcelAccountView {
    return this.parcels.open(memberActor(this.businesses.requireMember(actor)));
  }

  /** Ask to pay money in, by M-Pesa or bank. A payment rail confirms it; nothing is credited before. */
  @Roles('business')
  @Post('business/me/parcels/top-up')
  topUp(@Body() dto: BusinessTopUpDto, @Actor() actor: IntrospectionResult): Promise<BusinessParcelAccountView> {
    const who = memberActor(this.businesses.requireMember(actor));
    // 2026-12-23 — its address first: the invoice for what it pays carries it.
    this.storeInvoices.assertAddress(this.parcels.requireAccount(who).vendorId);
    return this.parcels.topUp(who, dto.amount, dto.phone);
  }

  /** The account's book: top-ups, parcels paid, money back. */
  @Roles('business')
  @Get('business/me/parcels/book')
  book(@Query() query: VendorLedgerQueryDto, @Actor() actor: IntrospectionResult): ParcelBook {
    return this.parcels.book(memberActor(this.businesses.requireMember(actor)), query);
  }

  /** 2026-12-22 — the parcel account's monthly invoices (store-invoice.ts), newest month first. Before ':parcelId', which would take the word. */
  @Roles('business')
  @Get('business/me/parcels/invoices')
  invoices(@Actor() actor: IntrospectionResult): StoreInvoiceList {
    return this.storeInvoices.listFor(this.parcels.requireAccount(memberActor(this.businesses.requireMember(actor))).vendorId);
  }

  /** One monthly invoice as its printable page. */
  @Roles('business')
  @Get('business/me/parcels/invoices/:invoiceId/invoice.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  invoicePage(@Param('invoiceId') invoiceId: string, @Actor() actor: IntrospectionResult): string {
    return this.storeInvoices.html(invoiceId, this.parcels.requireAccount(memberActor(this.businesses.requireMember(actor))).vendorId);
  }

  /** A month's statement of the parcel account as a page: the balance it began with, every movement, the balance it ended with. */
  @Roles('business')
  @Get('business/me/parcels/statement.html')
  @ApiQuery({ name: 'month', required: false, description: 'YYYY-MM, up to this month; this month where absent.' })
  @Header('Content-Type', 'text/html; charset=utf-8')
  statement(@Query('month') month: string | undefined, @Actor() actor: IntrospectionResult): string {
    return this.storeInvoices.statement(this.parcels.requireAccount(memberActor(this.businesses.requireMember(actor))).vendorId, month);
  }

  /** What a parcel would cost: from a shop or from its own place (`origin=own`), to a shop. */
  @Roles('business')
  @Get('business/me/parcels/price')
  price(@Query() q: ParcelPriceQueryDto, @Actor() actor: IntrospectionResult): ParcelPriceView {
    return this.parcels.price(memberActor(this.businesses.requireMember(actor)), { origin: q.origin, ...(q.dest ? { dest: q.dest } : {}), ...(q.toPlace ? { toPlace: q.toPlace } : {}), l: q.l, w: q.w, h: q.h, kg: q.kg, fragile: q.fragile === 'true' });
  }

  /** One of its own places as where drivers collect its parcels (2026-10-29). */
  @Roles('business')
  @Post('business/me/parcels/collect-from')
  collectFrom(@Body() dto: BusinessCollectFromDto, @Actor() actor: IntrospectionResult): BusinessParcelAccountView {
    return this.parcels.collectFrom(memberActor(this.businesses.requireMember(actor)), dto.siteId, dto.bays, dto.closedRoom);
  }

  /** 2026-11-06 — its room for bags there, said again; the place stays. */
  @Roles('business')
  @Post('business/me/parcels/collect-room')
  collectRoom(@Body() dto: BusinessCollectRoomDto, @Actor() actor: IntrospectionResult): BusinessParcelAccountView {
    return this.parcels.collectRoom(memberActor(this.businesses.requireMember(actor)), dto.bays, dto.closedRoom);
  }

  /** 2026-11-15 — email the collection code to its receivers, or stop (plan R3). */
  @Roles('business')
  @Post('business/me/parcels/email-code')
  emailCode(@Body() dto: BusinessEmailCodeDto, @Actor() actor: IntrospectionResult): BusinessParcelAccountView {
    return this.parcels.emailCode(memberActor(this.businesses.requireMember(actor)), dto.on);
  }

  /** Stop collecting there. */
  @Roles('business')
  @Delete('business/me/parcels/collect-from')
  stopCollecting(@Actor() actor: IntrospectionResult): BusinessParcelAccountView {
    return this.parcels.stopCollecting(memberActor(this.businesses.requireMember(actor)));
  }

  /** The day's bagging at its own place. */
  @Roles('business')
  @Get('business/me/parcels/dock')
  dock(@Actor() actor: IntrospectionResult): DockView {
    return this.parcels.dockView(memberActor(this.businesses.requireMember(actor)));
  }

  /**
   * 2026-12-04 — a bag at its own place, its code for the screen: it changes every 30 seconds, and the driver loading the bag
   * scans it there (the owner: "I love the idea of point 1 and 2"). Never kept on a device.
   */
  @Roles('business')
  @Get('business/me/parcels/dock/bags/:code/sticker')
  @Header('Cache-Control', 'no-store')
  dockBagSticker(@Param('code') code: string, @Actor() actor: IntrospectionResult): BagStickerView {
    return this.parcels.dockBagSticker(memberActor(this.businesses.requireMember(actor)), code);
  }

  @Roles('business')
  @Post('business/me/parcels/dock/bags')
  openBag(@Body() dto: BusinessOpenBagDto, @Actor() actor: IntrospectionResult): DockView {
    return this.parcels.openBag(memberActor(this.businesses.requireMember(actor)), dto.destZone);
  }

  @Roles('business')
  @Post('business/me/parcels/dock/bags/:code/parcels')
  fillBag(@Param('code') code: string, @Body() dto: BusinessFillBagDto, @Actor() actor: IntrospectionResult): DockView {
    return this.parcels.fillBag(memberActor(this.businesses.requireMember(actor)), code, dto.parcelId);
  }

  /** 2026-11-06 — its waiting parcels sent through another hub than their plans', the reason said. */
  @Roles('business')
  @Post('business/me/parcels/dock/another-way')
  sendAnotherWay(@Body() dto: BusinessAnotherWayDto, @Actor() actor: IntrospectionResult): DockView {
    return this.parcels.sendAnotherWay(memberActor(this.businesses.requireMember(actor)), dto);
  }

  /** Close a bag for the road: drivers near are told it is ready. */
  @Roles('business')
  @Post('business/me/parcels/dock/bags/:code/seal')
  sealBag(@Param('code') code: string, @Body() dto: BusinessSealBagDto, @Actor() actor: IntrospectionResult): DockView {
    return this.parcels.sealBag(memberActor(this.businesses.requireMember(actor)), code, dto);
  }

  /** The parcels it sent, newest first, searched and paged. */
  @Roles('business')
  @Get('business/me/parcels')
  list(@Query() query: VendorOrdersQueryDto, @Actor() actor: IntrospectionResult): BusinessParcelList {
    return this.parcels.list(memberActor(this.businesses.requireMember(actor)), query);
  }

  /** Send one, from a shop to a shop. Paid from the balance; its label is given once paid. */
  @Roles('business')
  @Post('business/me/parcels')
  send(@Body() dto: BusinessParcelDto, @Actor() actor: IntrospectionResult): BusinessParcelSent {
    return this.parcels.send(memberActor(this.businesses.requireMember(actor)), dto);
  }

  @Roles('business')
  @Get('business/me/parcels/:parcelId')
  detail(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): BusinessParcelDetail {
    return this.parcels.detail(memberActor(this.businesses.requireMember(actor)), parcelId, sayWhyFor(req));
  }

  /** Its label, to print, once paid. */
  @Roles('business')
  @Get('business/me/parcels/:parcelId/label')
  label(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): BusinessParcelLabel {
    return this.parcels.label(memberActor(this.businesses.requireMember(actor)), parcelId);
  }

  /** Its last leg to its own place: post it now, after a top-up. */
  @Roles('business')
  @Post('business/me/parcels/:parcelId/door/post')
  postDoor(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): BusinessParcelDetail {
    return this.parcels.postDoor(memberActor(this.businesses.requireMember(actor)), parcelId);
  }

  /** Its last leg: raise the most it pays a driver, while nobody has taken it. */
  @Roles('business')
  @Post('business/me/parcels/:parcelId/door/raise')
  raiseDoor(@Param('parcelId') parcelId: string, @Body() dto: DoorRaiseDto, @Actor() actor: IntrospectionResult): BusinessParcelDetail {
    return this.parcels.raiseDoor(memberActor(this.businesses.requireMember(actor)), parcelId, dto.maxSpend);
  }

  /** Pay for one the balance did not cover when it was sent. */
  @Roles('business')
  @Post('business/me/parcels/:parcelId/pay')
  pay(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): BusinessParcelSent {
    return this.parcels.settle(memberActor(this.businesses.requireMember(actor)), parcelId);
  }

  /** 2026-11-06 — what handing it in at another shop would do: the new price beside the old — or why not. */
  @Roles('business')
  @Get('business/me/parcels/:parcelId/move')
  @ApiQuery({ name: 'to', required: true, description: 'The id of the shop it would be handed in at instead' })
  movePreview(@Param('parcelId') parcelId: string, @Query('to') to: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): MoveView {
    return this.parcels.movePreview(memberActor(this.businesses.requireMember(actor)), parcelId, (to ?? '').trim(), sayWhyFor(req));
  }

  /** Hand it in at another shop instead, at the price it was shown. */
  @Roles('business')
  @Post('business/me/parcels/:parcelId/move')
  move(@Param('parcelId') parcelId: string, @Body() dto: MoveDropOffDto, @Actor() actor: IntrospectionResult): MovedView {
    return this.parcels.move(memberActor(this.businesses.requireMember(actor)), parcelId, dto.to.trim(), dto.expectedTotal);
  }

  /** What calling it off would do now. */
  @Roles('business')
  @Get('business/me/parcels/:parcelId/call-off')
  @ApiQuery({ name: 'backTo', required: false, description: 'Collected from its own place and at a hub: door, to bring it back there' })
  callOffPreview(@Param('parcelId') parcelId: string, @Query('backTo') backTo: string | undefined, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): BusinessCallOffView {
    return this.parcels.callOffPreview(memberActor(this.businesses.requireMember(actor)), parcelId, backTo === 'door' ? 'door' : undefined, sayWhyFor(req));
  }

  /** Call it off: withdrawn with its money back, or brought back from a hub at a price. */
  @Roles('business')
  @Post('business/me/parcels/:parcelId/call-off')
  callOff(@Param('parcelId') parcelId: string, @Body() dto: BusinessCallOffDto, @Actor() actor: IntrospectionResult): BusinessCallOffView {
    return this.parcels.callOff(memberActor(this.businesses.requireMember(actor)), parcelId, dto.reason, { ...(dto.backTo ? { backTo: dto.backTo } : {}), ...(dto.maxSpend != null ? { maxSpend: dto.maxSpend } : {}) });
  }
}
