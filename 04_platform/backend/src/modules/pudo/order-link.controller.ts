import { Body, Controller, Get, Header, Headers, HttpCode, Optional, Param, Post, Query, StreamableFile, UseGuards } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiQuery } from '@nestjs/swagger';
import { Public } from '../../foundation/auth/public.decorator';
import { HandleService } from '../../foundation/handle/handle.service';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { PresenceService } from '../../foundation/presence/presence.service';
import { SmsService } from '../../foundation/sms/sms.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { OtpService } from './otp.service';
import { PersonService } from './person.service';
import { sendPhoneCode, type PhoneCodeSent } from './phone-code';
import { BuyerOrderView, ForSaleView, OrderCodeDto, OrderCodeSent, OrderLinkDto, OrderLinkView, OrderPaidDto, OrderPlaceDto, OrderPlaced, OrderPriceDto, OrderPriceView, OrderSessionDto, OrderShopsDto, OrderShopView, OrderUnwantedDto, SaleReportDto, SaleReported } from './sale.types';
import { SaleService } from './sale.service';

/**
 * 2026-12-30 — THE DOORS OF WHOEVER BUYS IN A CHAT (sale.service.ts). No account with us and no app: the seller's link, and a code to their
 * own number the moment they order. Whatever is a buyer's own — their number, their sign-in on this link — travels in the body of a request,
 * for an address is written down by every server it passes. The link's code is the seller's, put on a status for everybody to read: it stands
 * in the address of the picture and of the preview a chat asks for, and opens nobody's order.
 */
@Public()
@UseGuards(RateLimitGuard)
@Controller('sbg/order-links')
export class OrderLinkController {
  constructor(
    private readonly sales: SaleService,
    private readonly otp: OtpService,
    private readonly presence: PresenceService,
    private readonly persons: PersonService,
    @Optional() private readonly sms?: SmsService,
    @Optional() private readonly handles?: HandleService,
  ) {}

  /** The picture of a link: for the preview in a chat, and in a small size for the seller's page. One link has one picture, so it is kept a day. */
  @RateLimit(3000, 15 * 60)
  @Header('Cache-Control', 'public, max-age=86400')
  @Header('X-Content-Type-Options', 'nosniff')
  @Get(':code/photo')
  photo(@Param('code') code: string, @Query('size') size?: string): StreamableFile {
    const { bytes, contentType } = this.sales.photoOf(code, size === 'small');
    return new StreamableFile(bytes, { type: contentType });
  }

  /** What a chat shows of a link: a small page read by the chat's own server, sent here by ours (frontend/Caddyfile). Nobody else asks it. */
  @ApiExcludeEndpoint()
  @RateLimit(3000, 15 * 60)
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, max-age=300')
  @Get(':code/card')
  card(@Param('code') code: string): string {
    return this.sales.cardOf(code);
  }

  /** …and of a seller's page, /@name. */
  @ApiExcludeEndpoint()
  @RateLimit(3000, 15 * 60)
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, max-age=300')
  @Get('page/:handle/card')
  pageCard(@Param('handle') handle: string): string {
    const held = this.handles?.resolve(handle);
    const card = held?.kind === 'seller' ? this.sales.pageCardOf(held.id, held.handle) : undefined;
    if (!card) throw refused('NOT_FOUND', said('refuse.controller.noSuchProfile'));
    return card;
  }

  /**
   * 2026-12-31 — what is for sale now in a country, for our own page for sellers (/store): near a place where the visitor gave one, which is rounded
   * by the page and again here, serves this answer and is kept nowhere. In another order each time, so nobody keeps the answer.
   */
  @RateLimit(300, 15 * 60)
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'country', description: 'Two letters' })
  @ApiQuery({ name: 'lat', required: false, description: 'With lng: what is sold near this point (one decimal is enough)' })
  @ApiQuery({ name: 'lng', required: false })
  @Get('for-sale')
  forSale(@Query('country') country?: string, @Query('lat') lat?: string, @Query('lng') lng?: string): ForSaleView {
    const place = { lat: Number(lat), lng: Number(lng) };
    const said = Boolean(lat && lng) && Math.abs(place.lat) <= 90 && Math.abs(place.lng) <= 180;
    return this.sales.forSale(String(country ?? '').slice(0, 2), said ? place : undefined);
  }

  /** 2026-12-31 — whoever sees a thing tells us what is wrong with it: one of our staff looks at the photo and the name. */
  @RateLimit(10, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('report')
  report(@Body() dto: SaleReportDto, @Headers('x-sbg-lang') lang?: string): SaleReported {
    this.sales.report(dto, lang);
    return { got: true };
  }

  /** What is sold, and the order this phone holds. The page asks it again while the buyer stands at the counter. */
  @RateLimit(600, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('look')
  look(@Body() dto: OrderLinkDto): OrderLinkView {
    return this.sales.look(dto.code, dto.session, dto.photo === true);
  }

  @RateLimit(120, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('price')
  price(@Body() dto: OrderPriceDto): OrderPriceView {
    return this.sales.price(dto.code, dto.shopDid);
  }

  /** The shops of the seller's country, to choose from: where the country is open to testers only, the public map has none of them. */
  @RateLimit(300, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('shops')
  shops(@Body() dto: OrderShopsDto): OrderShopView[] {
    return this.sales.shopsFor(dto.code);
  }

  /** The digits to their number: the one text an order costs. Counted by address, which many phones of one mobile network share; a number has limits of its own (OtpService). */
  @RateLimit(60, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('code')
  code(@Body() dto: OrderCodeDto): Promise<PhoneCodeSent & OrderCodeSent> {
    this.sales.mayAsk(dto.code, dto.phone);
    return sendPhoneCode({ otp: this.otp, presence: this.presence, persons: this.persons, sms: this.sms }, { phone: dto.phone, via: dto.via });
  }

  @RateLimit(40, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('place')
  place(@Body() dto: OrderPlaceDto): OrderPlaced {
    return this.sales.place(dto.code, dto);
  }

  @RateLimit(600, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('mine')
  mine(@Body() dto: OrderSessionDto): BuyerOrderView {
    return this.sales.mine(dto.code, dto.session);
  }

  @RateLimit(60, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('paid')
  paid(@Body() dto: OrderPaidDto): BuyerOrderView {
    return this.sales.saidPaid(dto.code, dto.session, dto.reference);
  }

  @RateLimit(60, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('unwanted')
  unwanted(@Body() dto: OrderUnwantedDto): BuyerOrderView {
    return this.sales.unwanted(dto.code, dto.session, dto.why);
  }

  /** 2027-01-02 — too many wrong digits at the counter closed their code: they take a new one here (SaleService.newCode). */
  @RateLimit(60, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('new-code')
  newCode(@Body() dto: OrderSessionDto): BuyerOrderView {
    return this.sales.newCode(dto.code, dto.session);
  }
}
