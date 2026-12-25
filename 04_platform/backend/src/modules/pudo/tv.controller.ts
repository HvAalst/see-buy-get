import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '../../foundation/auth/public.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { BusinessScreenService } from './business-screen.service';
import { BusinessBoardView, ScreenKeyDto } from './business-screen.types';
import { ShopScreenService } from './shop-screen.service';
import { ShopBoardView } from './shop-screen.types';
import { keyFingerprint, TvService } from './tv.service';
import { TvAskedView, TvCollectDto, TvCollectedView } from './tv.types';
import { WallScreenService } from './wall-screen.service';

const QUARTER_HOUR = 15 * 60;

/**
 * 2026-12-24 — THE THREE DOORS OF A SCREEN AT seebuyget.com/tv, where nobody signs in (tv.types.ts). It asks for a code to show; it
 * asks after it until a hub, a business or a shop connected it; and, a business's or a shop's, it reads its board with its key. A hub's opens the wall
 * board through its own doors (wall-screen.controller.ts). Each is counted per address — of a whole building of screens behind one
 * connection, so the counts are a building's: a screen asks after its code every three seconds, and reads its board twice a minute.
 */
@Controller('sbg/tv')
export class TvController {
  constructor(
    private readonly tv: TvService,
    private readonly walls: WallScreenService,
    private readonly businesses: BusinessScreenService,
    private readonly shops: ShopScreenService,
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
    const shop = this.shops.connectedAs(mark);
    if (shop) return { state: 'connected', kind: 'shop', key: `${shop.screenId}.${dto.secret}`, place: shop.place, screenName: shop.screenName };
    return { state: this.tv.waits(mark) ? 'waiting' : 'gone' };
  }

  /**
   * The board of a business's screen, for its key. 2026-12-25 — read every ten seconds, no longer twice a minute: what comes through
   * on it (screen-notices.ts) is of use the moment it happens, and a notice somebody chose to show should be up when they look up.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(1800, QUARTER_HOUR)
  @HttpCode(200)
  @Post('board')
  board(@Body() dto: ScreenKeyDto): BusinessBoardView {
    return this.businesses.board(dto.key);
  }

  /**
   * 2026-12-24 — the board of a shop's screen, for its key. Read every few seconds: the place of the parcel in the counter's hands is
   * on it, and that is of use only while they still hold it.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(3600, QUARTER_HOUR)
  @HttpCode(200)
  @Post('shop-board')
  shopBoard(@Body() dto: ScreenKeyDto): ShopBoardView {
    return this.shops.board(dto.key);
  }
}
