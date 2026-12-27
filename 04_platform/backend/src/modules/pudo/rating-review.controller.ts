import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import type { Signer } from '../../foundation/entity/same-person';
import { said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { RatingReviewService } from './rating-review.service';
import { MyRatingView, PauseLoadsDto, RatingReviewRow, RatingWordsDto, ReviewReasonDto } from './rating-review.types';
import { staffOf } from './staff-of';

/**
 * A LOW RATING IS LOOKED AT BY A PERSON (rating-review.types.ts). Two kinds of caller:
 *  - THE DRIVER, signed in: reads their rating, what it is made of and where a review stands; says something once before it is decided, and
 *    objects once to a pause. Their own only: whose it is comes from the sign-in, never from the call.
 *  - STAFF who check people (the area `vetting`): read every review, decide with a reason, and look again when a driver objects — that by
 *    somebody else than whoever paused.
 */
@Controller('sbg')
export class RatingReviewController {
  constructor(private readonly reviews: RatingReviewService) {}

  @Roles('driver')
  @Get('rating-review/me')
  @ApiOkResponse({ type: MyRatingView })
  mine(@Actor() actor: IntrospectionResult): MyRatingView {
    return this.reviews.mine(this.driver(actor));
  }

  @Roles('driver')
  @Post('rating-review/me/answer')
  @HttpCode(200)
  @ApiOkResponse({ type: MyRatingView })
  answer(@Body() dto: RatingWordsDto, @Actor() actor: IntrospectionResult): MyRatingView {
    return this.reviews.answer(this.driver(actor), dto.reviewId, dto.words);
  }

  @Roles('driver')
  @Post('rating-review/me/object')
  @HttpCode(200)
  @ApiOkResponse({ type: MyRatingView })
  object(@Body() dto: RatingWordsDto, @Actor() actor: IntrospectionResult): MyRatingView {
    return this.reviews.object(this.driver(actor), dto.reviewId, dto.words);
  }

  @Roles('operator')
  @Get('rating-reviews')
  list(@Actor() actor: IntrospectionResult): { items: RatingReviewRow[] } {
    return { items: this.reviews.list(readerOf(actor)) };
  }

  /** The loads stay open to this driver. */
  @Roles('operator')
  @Post('rating-reviews/:did/keep')
  @HttpCode(200)
  @ApiOkResponse({ type: RatingReviewRow })
  keep(@Param('did') did: string, @Body() dto: ReviewReasonDto, @Actor() actor: IntrospectionResult): RatingReviewRow {
    return this.reviews.keep(did, dto.reviewId, dto.reason, staffOf(actor, dto.by));
  }

  /** No new loads for one, two or four weeks. */
  @Roles('operator')
  @Post('rating-reviews/:did/pause')
  @HttpCode(200)
  @ApiOkResponse({ type: RatingReviewRow })
  pause(@Param('did') did: string, @Body() dto: PauseLoadsDto, @Actor() actor: IntrospectionResult): RatingReviewRow {
    return this.reviews.pause(did, dto.reviewId, dto.reason, dto.days, staffOf(actor, dto.by));
  }

  /** The driver objected: a different member of staff keeps the pause. */
  @Roles('operator')
  @Post('rating-reviews/:did/uphold')
  @HttpCode(200)
  @ApiOkResponse({ type: RatingReviewRow })
  uphold(@Param('did') did: string, @Body() dto: ReviewReasonDto, @Actor() actor: IntrospectionResult): RatingReviewRow {
    return this.reviews.uphold(did, dto.reviewId, dto.reason, staffOf(actor, dto.by));
  }

  /** The pause ends now. */
  @Roles('operator')
  @Post('rating-reviews/:did/lift')
  @HttpCode(200)
  @ApiOkResponse({ type: RatingReviewRow })
  lift(@Param('did') did: string, @Body() dto: ReviewReasonDto, @Actor() actor: IntrospectionResult): RatingReviewRow {
    return this.reviews.lift(did, dto.reviewId, dto.reason, staffOf(actor, dto.by));
  }

  private driver(actor: IntrospectionResult): string {
    if (actor?.role !== 'driver' || !actor.did) throw refused('FORBIDDEN', said('refuse.ratingReview.yoursOnly'));
    return actor.did;
  }
}

/** Who is reading, where the sign-in says so: the shared key says nobody. */
function readerOf(actor: IntrospectionResult | undefined): Signer | undefined {
  return actor?.actorName && actor.revocationKey ? { name: actor.actorName, key: actor.revocationKey } : undefined;
}
