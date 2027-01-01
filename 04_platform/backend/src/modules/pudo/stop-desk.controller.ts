import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import { actingDid, actingTenant } from '../../foundation/auth/acting';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import type { Signer } from '../../foundation/entity/same-person';
import { MdpService } from './mdp.service';
import { MediaService } from './media.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { staffOf } from './staff-of';
import { StopDeskService } from './stop-desk.service';
import { MyStopView, StopAnswerDto, StopBringDto, StopFoundList, StopKeepDto, type StopKind, StopLiftDto, StopList, StopReach, StopRow, StopSubject, StopThemDto } from './stop-desk.types';

/**
 * THE STOP DESK (stop-desk.types.ts). Two kinds of caller:
 *  - WHOEVER IS STOPPED, signed in to their own app: reads why and until when we look again, and answers, once for each decision. Whose it is
 *    comes from the sign-in, never from the call.
 *  - STAFF who check people (the area `vetting`): find somebody, read what stands there, stop them, and decide on an answer.
 */
@Controller('sbg')
export class StopDeskController {
  constructor(
    private readonly desk: StopDeskService,
    private readonly mdps: MdpService,
    private readonly media: MediaService,
  ) {}

  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Get('stopped/mine')
  @ApiOkResponse({ type: MyStopView })
  mine(@Actor() actor: IntrospectionResult): MyStopView {
    const { kind, id } = this.caller(actor);
    return this.desk.mine(kind, id);
  }

  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Post('stopped/mine/answer')
  @HttpCode(200)
  @ApiOkResponse({ type: MyStopView })
  answer(@Body() dto: StopAnswerDto, @Actor() actor: IntrospectionResult): MyStopView {
    const { kind, id } = this.caller(actor);
    return this.desk.answer(kind, id, dto.stopId, dto.words, Date.now(), { refs: dto.photoRefs, by: dto.photoRefs?.length ? actingDid(actor) : undefined });
  }

  /** A picture they sent with an answer, shown back to them under their own words: also where a colleague of the office sent it. */
  @Roles('agent', 'mdp', 'driver', 'fleet_manager')
  @Get('stopped/mine/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  myPhoto(@Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined, @Actor() actor: IntrospectionResult): StreamableFile {
    const { kind, id } = this.caller(actor);
    return this.picture(this.desk.myPhotos(kind, id), mediaId, variant);
  }

  @Roles('operator')
  @Get('stopped')
  @ApiOkResponse({ type: StopList })
  list(@Actor() actor: IntrospectionResult): StopList {
    return { items: this.desk.list(readerOf(actor)) };
  }

  @Roles('operator')
  @Get('stopped/find')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: StopFoundList })
  find(@Query('q') q: string, @Actor() actor: IntrospectionResult): StopFoundList {
    return { items: this.desk.find(q, actor) };
  }

  @Roles('operator')
  @Get('stopped/:who')
  @ApiOkResponse({ type: StopSubject })
  subject(@Param('who') who: string): StopSubject {
    return this.desk.subject(who);
  }

  /**
   * A picture somebody sent with their answer, for staff who decide on it, in that one's country: only the pictures of their stops, while we
   * keep them, and every look is in "What staff opened" (the same rules as staff-pictures.controller.ts).
   */
  @Roles('operator')
  @Get('stopped/:who/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  photo(@Param('who') who: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    return this.picture(this.desk.photosOf(who), mediaId, variant);
  }

  /** The number behind the console's call button, asked when it is pressed: dialled, never printed, and no cache keeps it. */
  @Roles('operator')
  @Get('stopped/:who/reach')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: StopReach })
  reach(@Param('who') who: string, @Actor() actor: IntrospectionResult): StopReach {
    staffOf(actor); // a number revealed is recorded against a person, never the shared key
    return this.desk.reach(who, actor, actor?.did ?? actor?.sub ?? 'operator');
  }

  @Roles('operator')
  @Post('stopped/:who/stop')
  @HttpCode(200)
  @ApiOkResponse({ type: StopRow })
  stop(@Param('who') who: string, @Body() dto: StopThemDto, @Actor() actor: IntrospectionResult): StopRow {
    return this.desk.stop(who, dto, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('stopped/:who/keep')
  @HttpCode(200)
  @ApiOkResponse({ type: StopRow })
  keep(@Param('who') who: string, @Body() dto: StopKeepDto, @Actor() actor: IntrospectionResult): StopRow {
    return this.desk.keep(who, dto.stopId, dto.reason, dto.lookInDays, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('stopped/:who/lift')
  @HttpCode(200)
  @ApiOkResponse({ type: StopRow })
  lift(@Param('who') who: string, @Body() dto: StopLiftDto, @Actor() actor: IntrospectionResult): StopRow {
    return this.desk.lift(who, dto.stopId, dto.reason, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('stopped/:who/bring')
  @HttpCode(200)
  @ApiOkResponse({ type: StopRow })
  bring(@Param('who') who: string, @Body() dto: StopBringDto, @Actor() actor: IntrospectionResult): StopRow {
    return this.desk.letBring(who, dto.stopId, staffOf(actor, dto.by));
  }

  /** One of these pictures; anything else is answered as a picture that does not exist. */
  private picture(shown: string[], mediaId: string, variant: string | undefined): StreamableFile {
    if (!mediaId || !shown.includes(mediaId)) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    const { bytes, contentType } = this.media.blob(mediaId, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /** Whose stop it is, from the sign-in alone. */
  private caller(actor: IntrospectionResult): { kind: StopKind; id: string | undefined } {
    if (actor?.role === 'agent') return { kind: 'shop', id: actor.did };
    if (actor?.role === 'mdp') return { kind: 'hub', id: this.mdps.byDid(actor.did)?.mdpId };
    if (actor?.role === 'driver') return { kind: 'driver', id: actor.did };
    if (actor?.role === 'fleet_manager') return { kind: 'fleet', id: actingTenant(actor) };
    throw refused('FORBIDDEN', said('refuse.stopDesk.nobody'));
  }
}

/** Who reads the list, where a sign-in says it: whether a stop is the reader's own. A shared key is nobody. */
function readerOf(actor: IntrospectionResult): Signer | undefined {
  try {
    return staffOf(actor);
  } catch {
    return undefined;
  }
}
