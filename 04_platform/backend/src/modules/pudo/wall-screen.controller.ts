import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { ForTheWall, isWallScreen } from '../../foundation/auth/for-the-wall';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { hubMay, type HubHand } from './hub-people';
import { ShopStaffService } from './shop-staff.service';
import { WallScreenService } from './wall-screen.service';
import { PairWallScreenDto, SetWallReloadHourDto, WallBoardView, WallPairCodeView, WallPairDto, WallPairedView, WallScreensView, WallScreenView, WallSessionDto, WallSessionView } from './wall-screen.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-09 — A HUB'S WALL SCREENS (weakness A2; wall-screen.service.ts). Paired, listed and taken off by the hub's owner or a
 * supervisor on the Hub app — never a clerk, never SeeBuyGet staff (who pass every role check and are refused here by name). A
 * screen pairs with its one-time code and opens a session with its key, both without a sign-in and both counted; the wall board
 * is read by a paired screen and nobody else.
 */
@Controller('sbg')
export class WallScreenController {
  constructor(
    private readonly walls: WallScreenService,
    private readonly people: ShopStaffService,
  ) {}

  /** The hub's wall screens: those paired now, then those taken off, with who paired and who took off each. */
  @Roles('mdp')
  @Get('hub/wall-screens')
  @AtTheCounter()
  list(@Actor() actor: IntrospectionResult): WallScreensView {
    return this.walls.list(this.wallHubOf(actor).hubDid);
  }

  /** A one-time code to pair a wall screen under a name, good for ten minutes, once. */
  @Roles('mdp')
  @Post('hub/wall-screens')
  @AtTheCounter()
  pair(@Body() dto: PairWallScreenDto, @Actor() actor: IntrospectionResult): WallPairCodeView {
    const { hubDid, hand } = this.wallHubOf(actor);
    return this.walls.pair(hubDid, dto.name, byName(hand, actor));
  }

  /** A wall screen taken off: its key, its sign-in and its live view end now. Kept in the list, with who took it off. */
  @Roles('mdp')
  @Post('hub/wall-screens/:screenId/remove')
  @AtTheCounter()
  remove(@Param('screenId') screenId: string, @Actor() actor: IntrospectionResult): WallScreenView {
    const { hubDid, hand } = this.wallHubOf(actor);
    return this.walls.remove(hubDid, screenId, byName(hand, actor));
  }

  /**
   * 2026-12-10 — THE HOUR THE HUB'S WALL SCREENS TAKE A NEW VERSION (the coordinator: the quiet hour found by itself stays the
   * default; a 24-hour hub's owner may fix one). Its owner's alone: no counter mark, so its people are refused at the guard,
   * and a supervisor is refused here. Left out: back to the quiet hour.
   */
  @Roles('mdp')
  @Put('hub/wall-screens/reload-hour')
  setReloadHour(@Body() dto: SetWallReloadHourDto, @Actor() actor: IntrospectionResult): WallScreensView {
    const { hubDid, hand } = this.wallHubOf(actor);
    if (!hubMay(hand, 'setWallHour')) throw refused('FORBIDDEN', said('refuse.wallScreen.hourOwner'));
    return this.walls.setReloadHour(hubDid, dto.hour ?? null);
  }

  /** The wall screen types or opens its pairing code, once: it is given its own key, this once. */
  @Public()
  @UseGuards(RateLimitGuard)
  // 2026-12-09 — 30 a quarter hour, as the session door: a sort centre pairs up to 20 screens from one address. A code is
  // good once, for 10 minutes, 8 characters of 31: guessing stays out of reach.
  @RateLimit(30, 15 * 60)
  @Post('wall-screens/pair')
  claim(@Body() dto: WallPairDto): WallPairedView {
    return this.walls.claim(dto.code);
  }

  /** The wall screen's key, for a session that opens the wall board and the hub's live view and nothing else. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 15 * 60)
  @Post('wall-screens/session')
  session(@Body() dto: WallSessionDto): WallSessionView {
    return this.walls.session(dto.key);
  }

  /** What a paired wall screen shows: the floor at a glance, or that the hub is closed. A paired screen's alone. */
  @Roles('mdp')
  @Get('wall-screens/board')
  @ForTheWall()
  board(@Actor() actor: IntrospectionResult): WallBoardView {
    if (!isWallScreen(actor)) throw refused('FORBIDDEN', said('refuse.wallScreen.onlyTheWall'));
    return this.walls.board(actor);
  }

  /** The hub whose wall screens these are, and who is asking: its owner, or a supervisor — never a clerk, never staff. */
  private wallHubOf(actor: IntrospectionResult | undefined): { hubDid: string; hand: HubHand } {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.wallScreen.staff'));
    if (actor?.role !== 'mdp' || !actor.did || isWallScreen(actor)) throw refused('FORBIDDEN', said('refuse.wallScreen.ownerOrSupervisor'));
    const hand = this.people.hubHandOf(actor);
    if (!hand || !hubMay(hand, 'pairWall')) throw refused('FORBIDDEN', said('refuse.wallScreen.ownerOrSupervisor'));
    return { hubDid: actor.did, hand };
  }
}

/** Who did it, as the hub reads it: "the owner", or the supervisor's own name. */
function byName(hand: HubHand, actor: IntrospectionResult): string {
  return hand === 'owner' ? 'the owner' : actor.actorName?.trim() || 'a supervisor';
}
