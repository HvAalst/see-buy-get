import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { staffOf } from './staff-of';
import { MOST_KEPT_AT_ONCE, WordReviewService } from './word-review.service';

export class ReviewedWordsView {
  @ApiProperty() locale!: string;
  @ApiProperty() country!: string;
  /** Version 2, phrase by phrase: only the phrases the country said in its own words. */
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } }) words!: Record<string, string>;
}

export class WordReviewStepView {
  @ApiPropertyOptional() text?: string;
  @ApiPropertyOptional() kept?: boolean;
  @ApiProperty() by!: string;
  @ApiProperty() at!: string;
}

export class WordReviewView {
  @ApiProperty() country!: string;
  @ApiProperty() locale!: string;
  @ApiProperty() key!: string;
  @ApiPropertyOptional() text?: string;
  @ApiPropertyOptional() kept?: boolean;
  @ApiProperty() by!: string;
  @ApiProperty() at!: string;
  @ApiProperty({ type: [WordReviewStepView] }) history!: WordReviewStepView[];
}

export class WordReviewList {
  @ApiProperty({ type: [WordReviewView] }) items!: WordReviewView[];
}

/** 2026-11-27 — the notice phrases, as the review sheet shows them: each under its review key (notice. and its own key). */
export class NoticeBookView {
  @ApiProperty() locale!: string;
  /** Every notice phrase's English. */
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } }) english!: Record<string, string>;
  /** Version 1 in the language, as written into the server. */
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } }) words!: Record<string, string>;
}

/** 2026-11-29 — a page of the review sheet, read: every phrase on it kept as written. */
export class KeepWordsDto {
  /** The phrases' keys, as the sheet shows them (a notice's with notice. before it). */
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MOST_KEPT_AT_ONCE) @IsString({ each: true }) @MaxLength(160, { each: true }) keys!: string[];
}

export class ReviewWordDto {
  /** Version 2's words. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) text?: string;
  /** Version 1 stands as written. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() keep?: boolean;
}

/**
 * 2026-11-03 — THE LANGUAGES REVIEW SHEET'S DOORS (the owner: "languages are reviewed per country sbg company"). The apps
 * read a country's version 2 of a language — public, as the words of the apps are; the console's Languages screen reads and
 * writes it, for the countries its member of staff works in.
 */
@ApiTags('Languages')
@Controller('sbg/words')
export class WordReviewController {
  constructor(private readonly reviews: WordReviewService) {}

  @Public()
  @Get(':locale')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOkResponse({ type: ReviewedWordsView })
  words(@Param('locale') locale: string, @Query('country') country: string): ReviewedWordsView {
    const c = WordReviewService.checked(locale, country);
    return { ...c, words: this.reviews.wordsOf(c.locale, c.country) };
  }

  /**
   * 2026-11-27 — THE NOTICES, FOR THE REVIEW SHEET (the owner: "fix as recommended"). A notice is said by this server, so its
   * English and version 1 are read from here; a country's own words for them are written through the same door as the apps'
   * (PUT, key notice. and the phrase's key) and laid over version 1 for that country's readers.
   */
  @Roles('operator')
  @Get(':locale/notices')
  @ApiOkResponse({ type: NoticeBookView })
  notices(@Param('locale') locale: string): NoticeBookView {
    return WordReviewService.noticeBook(locale);
  }

  @Roles('operator')
  @Get(':locale/:country/reviews')
  @ApiOkResponse({ type: WordReviewList })
  list(@Param('locale') locale: string, @Param('country') country: string): WordReviewList {
    return { items: this.reviews.list(locale, country) };
  }

  /**
   * 2026-11-29 — A PAGE READ (the owner: "fix the remaining weaknesses as recommended"): every phrase named that the country has
   * not reviewed, kept as written in one go — the ones it said in its own words or kept already are left as they are. What was
   * kept now comes back.
   */
  @Roles('operator')
  @Post(':locale/:country/kept')
  @HttpCode(200)
  @ApiOkResponse({ type: WordReviewList })
  keepAll(@Param('locale') locale: string, @Param('country') country: string, @Body() dto: KeepWordsDto, @Actor() actor: IntrospectionResult): WordReviewList {
    return { items: this.reviews.keepAll(locale, country, dto.keys, staffOf(actor).name) };
  }

  @Roles('operator')
  @Put(':locale/:country/:key')
  @ApiOkResponse({ type: WordReviewView })
  review(@Param('locale') locale: string, @Param('country') country: string, @Param('key') key: string, @Body() dto: ReviewWordDto, @Actor() actor: IntrospectionResult): WordReviewView {
    return this.reviews.review(locale, country, key, dto, staffOf(actor).name);
  }
}
