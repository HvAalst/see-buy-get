import { Body, Controller, Get, Header, Param, Post, Query, StreamableFile, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles, Scopes } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { ApiKeyGuard, CallerKey } from './api-key.guard';
import { ApiKeyService, type Caller } from './api-key.service';
import { BuyerReturnService } from './buyer-return.service';
import {
  AcceptReturnDto,
  AnswerReturnDto,
  AskReturnDto,
  BUYER_RETURN_STATES,
  BuyerReturnTerms,
  BuyerReturnView,
  CounterReturnDone,
  CounterReturnView,
  DeclineBuyerReturnDto,
  StaffReturnRow,
  StoreReturnRow,
  TakeInReturnDto,
} from './buyer-return.types';
import { MediaService } from './media.service';
import { PersonService } from './person.service';
import { VendorService } from './vendor.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-15 — A RETURN A BUYER ASKS FOR (buyer-return.service.ts), at each of its doors: the buyer's in the Send app, the store's
 * in the Store app, the counter's in the Shop app, support's in the console. Each says who it is for; a store's are the store's own
 * sign-in only, never staff standing in; the counter's its people too.
 */
@Controller('sbg')
export class BuyerReturnController {
  constructor(
    private readonly returns: BuyerReturnService,
    private readonly persons: PersonService,
    private readonly vendors: VendorService,
    private readonly media: MediaService,
  ) {}

  /* --- the buyer --- */

  /** Whether this collected parcel may be sent back to its store now, on what terms, and the return asked of it, if one was. */
  @Roles('consumer')
  @Get('identity/parcels/:id/return')
  terms(@Param('id') id: string, @Actor() actor: IntrospectionResult): BuyerReturnTerms {
    const person = this.persons.requireByDid(actor.did!);
    return this.returns.mine(String(id).trim().toUpperCase(), person);
  }

  /** The buyer asks to send it back: why, photos if they like, and the shop they will hand it in at. Their own parcel only. */
  @Roles('consumer')
  @Post('identity/parcels/:id/return')
  ask(@Param('id') id: string, @Body() dto: AskReturnDto, @Actor() actor: IntrospectionResult): BuyerReturnView {
    const person = this.persons.requireByDid(actor.did!);
    return this.returns.ask(String(id).trim().toUpperCase(), person, dto);
  }

  /* --- the store --- */

  /** The returns asked of this store, those waiting for its answer first. The store itself, signed in as itself. */
  @Scopes('vendor:manage:self')
  @Get('vendors/:id/return-requests')
  storeList(@Param('id') id: string, @Actor() actor: IntrospectionResult): { items: StoreReturnRow[] } {
    this.storeReads(id, actor);
    return { items: this.returns.forStore(id) };
  }

  /** Yes: the way back priced and held for the buyer's code. A store that pays is refused while its balance is short of it. */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/return-requests/:returnId/accept')
  accept(@Param('id') id: string, @Param('returnId') returnId: string, @Body() dto: AcceptReturnDto, @Actor() actor: IntrospectionResult): StoreReturnRow {
    const by = this.storeSelf(id, actor);
    return this.returns.accept(returnId, id, by, dto);
  }

  /** No, and why: the buyer reads it. The goods stay the buyer's. */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/return-requests/:returnId/decline')
  decline(@Param('id') id: string, @Param('returnId') returnId: string, @Body() dto: DeclineBuyerReturnDto, @Actor() actor: IntrospectionResult): StoreReturnRow {
    const by = this.storeSelf(id, actor);
    return this.returns.decline(returnId, id, by, dto.reason);
  }

  /** One of the buyer's photos of a return asked of this store: only those, never kept by the browser. */
  @Scopes('vendor:manage:self')
  @Get('vendors/:id/return-requests/:returnId/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  storePhoto(@Param('id') id: string, @Param('returnId') returnId: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined, @Actor() actor: IntrospectionResult): StreamableFile {
    this.storeReads(id, actor);
    const { bytes, contentType } = this.media.blob(this.returns.storePhoto(returnId, id, mediaId), variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /* --- the counter --- */

  /** What a return code is before the counter takes it in: whose, where it goes, the cash to take where the buyer pays. */
  @Roles('agent')
  @Get('agents/:did/buyer-returns/:code')
  @AtTheCounter()
  counterLook(@Param('did') did: string, @Param('code') code: string, @Actor() actor: IntrospectionResult): CounterReturnView {
    this.atOwnCounter(did, actor);
    return this.returns.atCounter(code, did);
  }

  /** The counter takes it in: the return made from the held price, billed to whoever pays, the label to stick on. */
  @Roles('agent')
  @Post('agents/:did/buyer-returns/:code/take-in')
  @AtTheCounter()
  counterTakeIn(@Param('did') did: string, @Param('code') code: string, @Body() dto: TakeInReturnDto, @Actor() actor: IntrospectionResult): CounterReturnDone {
    this.atOwnCounter(did, actor);
    return this.returns.takeIn(code, did, dto.photoRef, Date.now(), dto.paymentId);
  }

  /* --- staff --- */

  /**
   * Returns asked, and where each stands: support reads them, each in its parcel's country. Nothing is decided here. 2026-12-16 — paged
   * and searched as every list is (`q`, `limit`, `offset`: ListPageInterceptor, after the reader's countries are taken out), and
   * `state` for those in one state only — how the console counts those still waiting for their store, in the reader's countries.
   */
  @Roles('operator')
  @Get('buyer-returns')
  @ApiQuery({ name: 'state', required: false, enum: BUYER_RETURN_STATES })
  staffList(@Query('state') state?: string): { items: StaffReturnRow[] } {
    if (state !== undefined && !(BUYER_RETURN_STATES as readonly string[]).includes(state)) throw refused('INVALID_INPUT', said('refuse.buyerReturn.noSuchState'), { field: 'state' });
    const rows = this.returns.forStaff();
    return { items: state ? rows.filter((r) => r.state === state) : rows };
  }

  /* --- inside --- */

  /** The store, signed in as itself, reading its own: staff read a store under Stores, never through its own doors. */
  private storeReads(id: string, actor: IntrospectionResult): void {
    const vendor = this.vendors.get(id);
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aStoreSOwnRecordsAre'));
    if (!actor?.did || actor.did !== vendor.did) throw refused('FORBIDDEN', said('refuse.controller.thisStoreIsNotYoursTo'));
  }

  /** The store, signed in as itself, deciding: who of it answered, by the name its sign-in carries. */
  private storeSelf(id: string, actor: IntrospectionResult): string {
    const vendor = this.vendors.get(id);
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aStoreMakesItsOwnChanges'));
    if (!actor?.did || actor.did !== vendor.did) throw refused('FORBIDDEN', said('refuse.controller.thisStoreIsNotYoursTo2'));
    return actor.actorName?.trim() || vendor.name;
  }

  private atOwnCounter(did: string, actor: IntrospectionResult): void {
    if (actor?.role !== 'agent' || actor.did !== did) throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
  }
}

/**
 * 2026-12-15 — THE SAME, FOR A STORE'S OWN SYSTEM (the store API): the returns asked of it, and its answer, by its secret key on its
 * server. A test key reads none and answers none: no buyer asked a test store anything. Every change is told on the store's
 * callback too (`return.requested`, `return.accepted`, `return.declined`, `return.handed_in`).
 */
@Controller('sbg/shipping')
@UseGuards(ApiKeyGuard, RateLimitGuard)
export class BuyerReturnApiController {
  constructor(private readonly returns: BuyerReturnService) {}

  /** The returns asked of this store, those waiting for its answer first. */
  @Public()
  @RateLimit(60, 60)
  @Get('returns')
  list(@CallerKey() caller: Caller): { items: StoreReturnRow[] } {
    const vendorId = this.secret(caller);
    return { items: caller.mode === 'test' ? [] : this.returns.forStore(vendorId) };
  }

  /** The store's answer: `accept`, with `backTo` where the parcel was not handed in at a shop; or not, with `reason`. */
  @Public()
  @RateLimit(60, 60)
  @Post('returns/:returnId/answer')
  answer(@Param('returnId') returnId: string, @Body() dto: AnswerReturnDto, @CallerKey() caller: Caller): StoreReturnRow {
    const vendorId = this.secret(caller);
    if (caller.mode === 'test') throw refused('NOT_FOUND', said('refuse.buyerReturn.notFound'));
    const by = `key ${caller.keyId ?? ''}`.trim();
    return dto.accept ? this.returns.accept(returnId, vendorId, by, { backTo: dto.backTo }) : this.returns.decline(returnId, vendorId, by, dto.reason ?? '');
  }

  private secret(caller: Caller): string {
    if (!ApiKeyService.canMint(caller) || !caller.vendorId) throw refused('FORBIDDEN', said('refuse.buyerReturn.apiSecretKey'));
    return caller.vendorId;
  }
}
