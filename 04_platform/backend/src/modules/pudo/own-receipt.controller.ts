import { Body, Controller, Get, Header, HttpCode, Optional, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles, Scopes } from '../../foundation/auth/scopes.decorator';
import { AgentService } from './agent.service';
import { MediaService } from './media.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { OwnReceiptService } from './own-receipt.service';
import { NotFoundDone, NotFoundDto, OwnPictureDto, OwnReceipt, OwnReceiptDto, type OwnPayer } from './own-receipt.types';
import { staffOf } from './staff-of';
import { StoreInvoiceService } from './store-invoice.service';
import { VendorService } from './vendor.service';

/**
 * THE NUMBER ON THEIR OWN RECEIPT (own-receipt.types.ts). For the shop's owner and for the store, as the wallet is; and never for staff, who could
 * put a name to a payment here past the steps that are made for them (hand-credit.controller.ts). What staff have here is what they look for on
 * the statement: the picture that was sent with a number, and the word that it is not there.
 */
@Controller('sbg')
export class OwnReceiptController {
  constructor(
    private readonly own: OwnReceiptService,
    private readonly agents: AgentService,
    private readonly vendors: VendorService,
    private readonly media: MediaService,
    @Optional() private readonly invoices?: StoreInvoiceService,
  ) {}

  @Roles('agent')
  @Post('agents/:did/receipts')
  @HttpCode(200)
  @ApiOkResponse({ type: OwnReceipt })
  say(@Param('did') did: string, @Body() dto: OwnReceiptDto, @Actor() actor: IntrospectionResult): OwnReceipt {
    return this.own.say(this.shop(did, actor), dto.receipt);
  }

  /** One they typed wrong, taken off. */
  @Roles('agent')
  @Post('agents/:did/receipts/forget')
  @HttpCode(200)
  @ApiOkResponse({ type: [OwnReceipt] })
  forget(@Param('did') did: string, @Body() dto: OwnReceiptDto, @Actor() actor: IntrospectionResult): OwnReceipt[] {
    return this.own.forget(this.shop(did, actor), dto.receipt);
  }

  /** A picture of the message or the receipt, beside the number; or the one that stands there taken off. */
  @Roles('agent')
  @Post('agents/:did/receipts/picture')
  @HttpCode(200)
  @ApiOkResponse({ type: [OwnReceipt] })
  show(@Param('did') did: string, @Body() dto: OwnPictureDto, @Actor() actor: IntrospectionResult): OwnReceipt[] {
    return this.own.show(this.shop(did, actor), dto.receipt, dto.photoRef, actor.did!);
  }

  @Scopes('vendor:manage:self')
  @Post('vendors/:id/receipts')
  @HttpCode(200)
  @ApiOkResponse({ type: OwnReceipt })
  storeSays(@Param('id') id: string, @Body() dto: OwnReceiptDto, @Actor() actor: IntrospectionResult): OwnReceipt {
    const store = this.store(id, actor);
    // Its address first, as where it asks to pay: the invoice for what it pays carries it.
    this.invoices?.assertAddress(id);
    return this.own.say(store, dto.receipt);
  }

  @Scopes('vendor:manage:self')
  @Post('vendors/:id/receipts/forget')
  @HttpCode(200)
  @ApiOkResponse({ type: [OwnReceipt] })
  storeForgets(@Param('id') id: string, @Body() dto: OwnReceiptDto, @Actor() actor: IntrospectionResult): OwnReceipt[] {
    const store = this.store(id, actor);
    return this.own.forget(store, dto.receipt);
  }

  @Scopes('vendor:manage:self')
  @Post('vendors/:id/receipts/picture')
  @HttpCode(200)
  @ApiOkResponse({ type: [OwnReceipt] })
  storeShows(@Param('id') id: string, @Body() dto: OwnPictureDto, @Actor() actor: IntrospectionResult): OwnReceipt[] {
    const store = this.store(id, actor);
    return this.own.show(store, dto.receipt, dto.photoRef, actor.did!);
  }

  /**
   * The picture somebody sent with a number, for staff who work with money, in that one's country: only theirs, while we keep it, and every look is
   * in "What staff opened" (the same rules as staff-pictures.controller.ts).
   */
  @Roles('operator')
  @Get('typed-receipts/:who/pictures/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  picture(@Param('who') who: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    if (!this.own.picturesOf(who).includes(mediaId)) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    const { bytes, contentType } = this.media.blob(mediaId, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /** One of us looked on the statement, and it is not there. */
  @Roles('operator')
  @Post('typed-receipts/:who/not-found')
  @HttpCode(200)
  @ApiOkResponse({ type: NotFoundDone })
  notFound(@Param('who') who: string, @Body() dto: NotFoundDto, @Actor() actor: IntrospectionResult): NotFoundDone {
    this.own.notOnStatement(who, dto.receipt, dto.why, staffOf(actor, dto.by).name);
    return { told: true };
  }

  private shop(did: string, actor: IntrospectionResult): OwnPayer {
    this.agents.get(did);
    if (!actor?.did || actor.did !== did) throw refused('FORBIDDEN', said('refuse.controller.onlyTheShopCanDoThis'));
    return { kind: 'agent', id: did };
  }

  private store(id: string, actor: IntrospectionResult): OwnPayer {
    const store = this.vendors.get(id);
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.callOffDoor.aStoreMakesItsOwn'));
    if (!actor?.did || actor.did !== store.did) throw refused('FORBIDDEN', said('refuse.callOffDoor.thisStoreIsNotYours'));
    return { kind: 'vendor', id };
  }
}
