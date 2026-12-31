import { Body, Controller, Get, Header, Headers, HttpCode, Optional, Param, Post, Put, StreamableFile } from '@nestjs/common';
import { actingDid, auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { countryOfPhone } from '../../foundation/countries/catalogue';
import { AgreementService } from '../../foundation/documents/agreement.service';
import { MediaService } from './media.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { SaleService } from './sale.service';
import {
  CounterCodeDto,
  CounterUnwantedDto,
  SaleAtCounter,
  SaleBackDto,
  SaleDecisionDto,
  SaleDownDto,
  SaleForStaff,
  SellerForStaff,
  SaleLinkDto,
  SaleLinkView,
  SaleLookDto,
  SaleMoneyDto,
  SaleOrderView,
  SalePageDto,
  SaleThing,
  SellerAccountDecisionDto,
  SellerDecisionDto,
  SellerStopDto,
  SellerPayWayDto,
  SellerPhotoDto,
  SellerSales,
  SellerSignedUp,
  SellerSignupDto,
  SellerToCheck,
  SellerView,
} from './sale.types';
import { SellerService } from './seller.service';

/**
 * 2026-12-30 — THE DOORS OF SELLING IN A CHAT (sale.service.ts), for the seller, the counter that holds the parcel, and our staff. The
 * buyer's own are apart (order-link.controller.ts): nobody signs in there.
 */
@Controller('sbg')
export class SaleController {
  constructor(
    private readonly sellers: SellerService,
    private readonly sales: SaleService,
    private readonly media: MediaService,
    @Optional() private readonly agreements?: AgreementService,
  ) {}

  /* ------------------------------------------------------------------------------------------------------ the seller -- */

  /** Signed in as themselves first (a code to the phone, a PIN, a recovery email), as a driver signs up. */
  @Roles('consumer')
  @Post('vendors/signups')
  signUp(@Body() dto: SellerSignupDto, @Actor() actor: IntrospectionResult): SellerSignedUp {
    const personDid = actor?.personDid ?? actor?.did;
    if (!personDid) throw refused('FORBIDDEN', said('refuse.driverSignupDoor.signInFirst'));
    const country = dto.country?.trim().toUpperCase() || countryOfPhone(dto.phone);
    this.agreements?.assertFor(actor, dto.agreement, 'vendors/signups', country);
    const vendor = this.sellers.signUp(personDid, dto.phone, { name: dto.name, country: country ?? '' });
    return { vendorId: vendor.vendorId, did: vendor.did };
  }

  @Roles('genesis')
  @Get('seller/me')
  me(@Actor() actor: IntrospectionResult): SellerView {
    return this.sales.seller(actor?.did);
  }

  @Roles('genesis')
  @Post('seller/me/id-photo')
  @HttpCode(200)
  idPhoto(@Body() dto: SellerPhotoDto, @Actor() actor: IntrospectionResult): SellerView {
    this.sellers.sendIdPhoto(actor?.did ?? '', dto.photoRef, dto.name);
    return this.sales.seller(actor?.did);
  }

  @Roles('genesis')
  @Put('seller/me/pay-way')
  payWay(@Body() dto: SellerPayWayDto, @Actor() actor: IntrospectionResult): SellerView {
    this.sellers.setPayWay(actor?.did ?? '', dto);
    return this.sales.seller(actor?.did);
  }

  @Roles('genesis')
  @Get('seller/me/sales')
  mine(@Actor() actor: IntrospectionResult): SellerSales {
    return this.sales.sales(actor?.did);
  }

  @Roles('genesis')
  @Post('seller/me/links')
  link(@Body() dto: SaleLinkDto, @Headers('x-sbg-lang') lang: string | undefined, @Actor() actor: IntrospectionResult): SaleLinkView {
    return this.sales.makeLink(actor?.did, dto, lang);
  }

  /** On their own page, for everybody, or only for whoever is sent the link. */
  @Roles('genesis')
  @Post('seller/me/links/:linkId/page')
  @HttpCode(200)
  linkOnPage(@Param('linkId') linkId: string, @Body() dto: SalePageDto, @Actor() actor: IntrospectionResult): SaleLinkView {
    return this.sales.putOnPage(actor?.did, linkId, dto.onPage);
  }

  @Roles('genesis')
  @Post('seller/me/links/:linkId/close')
  @HttpCode(200)
  closeLink(@Param('linkId') linkId: string, @Actor() actor: IntrospectionResult): SaleLinkView {
    return this.sales.closeLink(actor?.did, linkId);
  }

  @Roles('genesis')
  @Post('seller/me/orders/:orderId/money')
  @HttpCode(200)
  money(@Param('orderId') orderId: string, @Body() dto: SaleMoneyDto, @Actor() actor: IntrospectionResult): SaleOrderView {
    return this.sales.money(actor?.did, orderId, dto.here);
  }

  @Roles('genesis')
  @Post('seller/me/orders/:orderId/cancel')
  @HttpCode(200)
  cancel(@Param('orderId') orderId: string, @Actor() actor: IntrospectionResult): SaleOrderView {
    return this.sales.cancelBySeller(actor?.did, orderId);
  }

  @Roles('genesis')
  @Post('seller/me/orders/:orderId/back')
  @HttpCode(200)
  back(@Param('orderId') orderId: string, @Body() dto: SaleBackDto, @Actor() actor: IntrospectionResult): SaleOrderView {
    return this.sales.takeBack(actor?.did, orderId, dto.way);
  }

  /* ----------------------------------------------------------------------------------------------------- the counter -- */

  @Roles('agent')
  @Get('sales/at/:parcelId')
  @AtTheCounter()
  atCounter(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): SaleAtCounter {
    return this.sales.atCounter(actingDid(actor), parcelId);
  }

  @Roles('agent')
  @Post('sales/at/:parcelId/code')
  @HttpCode(200)
  @AtTheCounter()
  prove(@Param('parcelId') parcelId: string, @Body() dto: CounterCodeDto, @Actor() actor: IntrospectionResult): SaleAtCounter {
    return this.sales.proveBuyer(actingDid(actor), parcelId, dto.otp);
  }

  @Roles('agent')
  @Post('sales/at/:parcelId/paid')
  @HttpCode(200)
  @AtTheCounter()
  saidPaid(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): SaleAtCounter {
    return this.sales.saidPaidAtCounter(actingDid(actor), parcelId);
  }

  @Roles('agent')
  @Post('sales/at/:parcelId/unwanted')
  @HttpCode(200)
  @AtTheCounter()
  unwanted(@Param('parcelId') parcelId: string, @Body() dto: CounterUnwantedDto, @Actor() actor: IntrospectionResult): SaleAtCounter {
    return this.sales.unwantedAtCounter(actingDid(actor), parcelId, dto.why);
  }

  /* -------------------------------------------------------------------------------------------------------- our staff -- */

  @Roles('operator')
  @Get('sellers/to-check')
  toCheck(): { items: SellerToCheck[] } {
    return { items: this.sellers.toCheck() };
  }

  /** The photo of their ID, while it waits for the decision, and no other picture. */
  @Roles('operator')
  @Get('sellers/:vendorId/id-photo')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  photo(@Param('vendorId') vendorId: string): StreamableFile {
    const ref = this.sellers.find(vendorId)?.idPhoto?.ref;
    if (!ref) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    const { bytes, contentType } = this.media.blob(ref);
    return new StreamableFile(bytes, { type: contentType });
  }

  @Roles('operator')
  @Post('sellers/:vendorId/id-photo-decision')
  @HttpCode(200)
  decideId(@Param('vendorId') vendorId: string, @Body() dto: SellerDecisionDto, @Actor() actor: IntrospectionResult): { items: SellerToCheck[] } {
    this.sellers.decideId(vendorId, dto.photoRef, dto.ok, auditActor(actor), dto.reason);
    return this.toCheck();
  }

  /** Paid on the account of a seller we stopped: they may go on with it, or they are stopped too, with why. */
  @Roles('operator')
  @Post('sellers/:vendorId/account-decision')
  @HttpCode(200)
  decideAccount(@Param('vendorId') vendorId: string, @Body() dto: SellerAccountDecisionDto, @Actor() actor: IntrospectionResult): { items: SellerToCheck[] } {
    this.sellers.decideAccount(vendorId, dto.ok, auditActor(actor), dto.reason);
    return this.toCheck();
  }

  /** 2026-12-31 — what a new seller wants on our own page, and whatever somebody told us of: one of us looks at the photo and the name. */
  @Roles('operator')
  @Get('sellers/things')
  things(): { items: SaleThing[] } {
    return { items: this.sales.thingsToLook() };
  }

  /** The photo of a thing, also of one that was taken down: nobody else sees that one. */
  @Roles('operator')
  @Get('sellers/:vendorId/things/:linkId/photo')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  thingPhoto(@Param('vendorId') vendorId: string, @Param('linkId') linkId: string): StreamableFile {
    const { bytes, contentType } = this.sales.thingPhoto(vendorId, linkId);
    return new StreamableFile(bytes, { type: contentType });
  }

  /** It may stand on our page, or not there, or it is taken down: with why, which the seller reads. */
  @Roles('operator')
  @Post('sellers/:vendorId/things/:linkId/look')
  @HttpCode(200)
  lookAt(@Param('vendorId') vendorId: string, @Param('linkId') linkId: string, @Body() dto: SaleLookDto, @Actor() actor: IntrospectionResult): { items: SaleThing[] } {
    this.sales.lookAt(vendorId, linkId, dto.say, auditActor(actor), dto.reason);
    return this.things();
  }

  /** The same act for whoever helps a seller or a buyer, from the seller's own page: one thing taken down, or put back. */
  @Roles('operator')
  @Post('sellers/:vendorId/things/:linkId/down')
  @HttpCode(200)
  takeDown(@Param('vendorId') vendorId: string, @Param('linkId') linkId: string, @Body() dto: SaleDownDto, @Actor() actor: IntrospectionResult): SellerForStaff {
    this.sales.lookAt(vendorId, linkId, dto.down ? 'down' : 'ok', auditActor(actor), dto.reason);
    return this.sales.sellerForStaff(vendorId);
  }

  /** One seller: how it goes with them, and whether one of us stopped them. */
  @Roles('operator')
  @Get('sellers/:vendorId')
  seller(@Param('vendorId') vendorId: string): SellerForStaff {
    return this.sales.sellerForStaff(vendorId);
  }

  /** No order link of theirs takes orders any more, with why — or they may go on. */
  @Roles('operator')
  @Post('sellers/:vendorId/stop')
  @HttpCode(200)
  stopSeller(@Param('vendorId') vendorId: string, @Body() dto: SellerStopDto, @Actor() actor: IntrospectionResult): SellerForStaff {
    this.sellers.stop(vendorId, dto.stop, auditActor(actor), dto.reason);
    return this.sales.sellerForStaff(vendorId);
  }

  @Roles('operator')
  @Get('sales/:parcelId')
  forStaff(@Param('parcelId') parcelId: string): SaleForStaff {
    return this.sales.forStaff(parcelId);
  }

  @Roles('operator')
  @Post('sales/:parcelId/decision')
  @HttpCode(200)
  decide(@Param('parcelId') parcelId: string, @Body() dto: SaleDecisionDto, @Actor() actor: IntrospectionResult): SaleForStaff {
    return this.sales.decide(parcelId, dto.paid, dto.reason, auditActor(actor));
  }

  /** The buyer of this parcel did not come for two, and may order again all the same: their number starts from nothing. */
  @Roles('operator')
  @Post('sales/:parcelId/buyer-orders-again')
  @HttpCode(200)
  buyerAgain(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): SaleForStaff {
    return this.sales.letBuyerOrder(parcelId, auditActor(actor));
  }
}
