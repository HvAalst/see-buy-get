import { Body, Controller, Header, HttpCode, Optional, Post, UseGuards } from '@nestjs/common';
import { Public } from '../../foundation/auth/public.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { PresenceService } from '../../foundation/presence/presence.service';
import { SmsService } from '../../foundation/sms/sms.service';
import { OtpService } from './otp.service';
import { PersonService } from './person.service';
import { sendPhoneCode, type PhoneCodeSent } from './phone-code';
import { BuyerOrderView, OrderCodeDto, OrderCodeSent, OrderLinkDto, OrderLinkView, OrderPaidDto, OrderPlaceDto, OrderPlaced, OrderPriceDto, OrderPriceView, OrderSessionDto, OrderUnwantedDto } from './sale.types';
import { SaleService } from './sale.service';

/**
 * 2026-12-30 — THE DOORS OF WHOEVER BUYS IN A CHAT (sale.service.ts). No account with us and no app: the seller's link, and a code to their
 * own number the moment they order. Everything travels in the body of a request, the link's own code too: an address is written down by
 * every server it passes.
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
  ) {}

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
}
