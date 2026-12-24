import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '../../foundation/auth/public.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { BusinessScreenService } from './business-screen.service';
import { BusinessBoardView, ScreenKeyDto } from './business-screen.types';
import { keyFingerprint, TvService } from './tv.service';
import { TvAskedView, TvCollectDto, TvCollectedView } from './tv.types';
import { WallScreenService } from './wall-screen.service';

const QUARTER_HOUR = 15 * 60;

/**
 * 2026-12-24 — THE THREE DOORS OF A SCREEN AT seebuyget.com/tv, where nobody signs in (tv.types.ts). It asks for a code to show; it
 * asks after it until a hub or a business connected it; and, a business's, it reads its board with its key. A hub's opens the wall
 * board through its own doors (wall-screen.controller.ts). Each is counted per address — of a whole building of screens behind one
 * connection, so the counts are a building's: a screen asks after its code every three seconds, and reads its board twice a minute.
 */
@Controller('sbg/tv')
export class TvController {
  constructor(
    private readonly tv: TvService,
    private readonly walls: WallScreenService,
    private readonly businesses: BusinessScreenService,
  ) {}

  /** A code to show on the screen for ten minutes, and the screen's own secret. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, QUARTER_HOUR)
  @Post('ask')
  ask(): TvAskedView {
    return this.tv.ask();
  }

  /** Has somebody connected this screen? Asked as often as wanted: the answer is the same until it is taken off. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(1200, QUARTER_HOUR)
  @HttpCode(200)
  @Post('collect')
  collect(@Body() dto: TvCollectDto): TvCollectedView {
    const mark = keyFingerprint(dto.secret);
    const hub = this.walls.connectedAs(mark);
    if (hub) return { state: 'connected', kind: 'hub', key: `${hub.screenId}.${dto.secret}`, place: hub.place, screenName: hub.screenName };
    const business = this.businesses.connectedAs(mark);
    if (business) return { state: 'connected', kind: 'business', key: `${business.screenId}.${dto.secret}`, place: business.place, screenName: business.screenName };
    return { state: this.tv.waits(mark) ? 'waiting' : 'gone' };
  }

  /** The board of a business's screen, for its key. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(900, QUARTER_HOUR)
  @HttpCode(200)
  @Post('board')
  board(@Body() dto: ScreenKeyDto): BusinessBoardView {
    return this.businesses.board(dto.key);
  }
}
