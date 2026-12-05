import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiHeader, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { staffIdOf } from '../../foundation/entity/operator-account.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { SubscribeDto, UnsubscribeDto } from './notification.dto';
import { ListQueryDto } from './pudo.dto';
import { LANG_HEADER, WORDS_COUNTRY_HEADER, langOf, wordsCountryOf, type AskedIn } from './reader-language.service';
import { StaffNoticeService } from './staff-notice.service';
import { NOTICE_SCREENS, StaffNoticeSettingsView } from './staff-notice.types';

/** A computer turning notices on: the browser's subscription, and the time zone it keeps. */
export class StaffSubscribeDto extends SubscribeDto {
  @ApiPropertyOptional({ description: 'The time zone of this computer (IANA, as the browser gives it): quiet hours and the morning are on this clock' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  zone?: string;
}

/** A member of staff's own say over their notices. Each field left out keeps what it was; quiet hours both, or neither (empty). */
export class StaffNoticeSettingsDto {
  @ApiPropertyOptional({ description: 'Off duty: told nothing unless something urgent finds nobody on duty' }) @IsOptional() @IsBoolean() offDuty?: boolean;
  @ApiPropertyOptional({ description: 'Quiet hours from, HH:MM on their own clock; empty for none' }) @IsOptional() @IsString() @MaxLength(5) quietFrom?: string;
  @ApiPropertyOptional({ description: 'Quiet hours to, HH:MM on their own clock; empty for none' }) @IsOptional() @IsString() @MaxLength(5) quietTo?: string;
  @ApiPropertyOptional({ description: 'Their time zone (IANA)' }) @IsOptional() @IsString() @MaxLength(64) zone?: string;
}

/** A console screen the member of staff has open. */
export class StaffNoticeSeenDto {
  @ApiProperty({ enum: NOTICE_SCREENS }) @IsIn(NOTICE_SCREENS as unknown as string[]) screen!: string;
}

/** The language the console speaks: notices are said in it, where they are written in it; anything else is English. */
const LANG_DOC = { name: LANG_HEADER, required: false, description: 'The language the console speaks (en, sw, nl, am, bg)' };
const WORDS_COUNTRY_DOC = { name: WORDS_COUNTRY_HEADER, required: false, description: 'The country whose review of the language the console reads its words in' };

/**
 * 2026-12-05 — A MEMBER OF STAFF'S OWN NOTICES (staff-notice.service.ts): their bell, the computers notices are pushed to,
 * and their say — off duty, quiet hours, their clock. Every route is the person's own, by their sign-in: the setup key
 * is nobody in particular and has no notices. What waits is worked out by the server from the console's own lists; no
 * route here tells anybody anything about anybody else.
 */
@Controller('sbg/operators/me/notices')
export class StaffNoticesController {
  constructor(private readonly notices: StaffNoticeService) {}

  /** Their bell, newest first, in the console's language; and how many are unread. */
  @Roles('operator')
  @Get()
  @ApiHeader(LANG_DOC)
  @ApiHeader(WORDS_COUNTRY_DOC)
  inbox(@Actor() actor: IntrospectionResult, @Req() req?: AskedIn, @Query() q: ListQueryDto = {}) {
    return this.notices.inbox(staffOf(actor), { limit: q.limit, offset: q.offset, q: q.q }, langOf(req), wordsCountryOf(req));
  }

  /** One of their notices read. */
  @Roles('operator')
  @Post(':id/read')
  read(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.notices.read(staffOf(actor), id);
    return { ok: true };
  }

  /** All of their notices read. */
  @Roles('operator')
  @Post('read-all')
  readAll(@Actor() actor: IntrospectionResult) {
    this.notices.readAll(staffOf(actor));
    return { ok: true };
  }

  /** Notices on, on this computer: pushed in the console's language, on this computer's clock. */
  @Roles('operator')
  @Post('subscribe')
  @ApiHeader(LANG_DOC)
  @ApiHeader(WORDS_COUNTRY_DOC)
  subscribe(@Body() dto: StaffSubscribeDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    return this.notices.subscribe(staffOf(actor), { endpoint: dto.endpoint, keys: dto.keys }, langOf(req), wordsCountryOf(req), dto.zone);
  }

  /** Notices off, on this computer. */
  @Roles('operator')
  @Delete('subscribe')
  unsubscribe(@Body() dto: UnsubscribeDto, @Actor() actor: IntrospectionResult) {
    this.notices.unsubscribe(staffOf(actor), dto.endpoint);
    return { unsubscribed: true };
  }

  /** A test to every computer they turned notices on on: "it works". */
  @Roles('operator')
  @Post('test')
  async test(@Actor() actor: IntrospectionResult) {
    return { sent: await this.notices.test(staffOf(actor)) };
  }

  /** Their say over their notices, and how many computers they are pushed to. */
  @Roles('operator')
  @Get('settings')
  settings(@Actor() actor: IntrospectionResult): StaffNoticeSettingsView {
    return this.notices.view(staffOf(actor));
  }

  @Roles('operator')
  @Put('settings')
  setSettings(@Body() dto: StaffNoticeSettingsDto, @Actor() actor: IntrospectionResult): StaffNoticeSettingsView {
    return this.notices.setSettings(staffOf(actor), dto);
  }

  /** A console screen they have open: what is urgent there and theirs is opened — nobody is told of it again for waiting. */
  @Roles('operator')
  @Post('seen')
  seen(@Body() dto: StaffNoticeSeenDto, @Actor() actor: IntrospectionResult) {
    return { opened: this.notices.seen(staffOf(actor), dto.screen) };
  }
}

/** The member of staff behind this token. The setup key is nobody in particular, so it has no notices. */
function staffOf(actor: IntrospectionResult | undefined): string {
  const operatorId = staffIdOf(actor?.revocationKey);
  if (!operatorId) throw refused('FORBIDDEN', said('refuse.controller.signInWithYourOwnStaff'));
  return operatorId;
}
