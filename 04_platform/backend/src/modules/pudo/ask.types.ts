import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { SUPPORT_FROM } from './support.types';

/**
 * 2026-12-24 — A QUESTION TYPED IN THE HELP (the owner: "ai to answer questions based on the help, training and directory pages … It doesn't
 * make up things but it records the questions that it didn't have an answer for. Staff see them."). See ask.service.ts.
 */
export const ASK_OUTCOMES = ['answer', 'pages', 'none'] as const;
/** `answer`: written from our pages. `pages`: nothing written, these pages come closest. `none`: our pages do not answer it. */
export type AskOutcome = (typeof ASK_OUTCOMES)[number];

/**
 * Why a question is kept: nothing in the help comes near it; the AI read the pages and found no answer on them; what it wrote did not stand on
 * the pages and was not shown; or the reader said that what they were shown did not answer it.
 */
export const ASK_WHYS = ['no_page', 'not_in_pages', 'unsure', 'not_helped'] as const;
export type AskWhy = (typeof ASK_WHYS)[number];

/** What staff made of it: a page answers it now, or it is not about SeeBuyGet. */
export const ASK_SETTLED = ['covered', 'not_ours'] as const;
export type AskSettled = (typeof ASK_SETTLED)[number];

export class AskDto {
  @IsString() @MaxLength(400) question!: string;
  /** The app it is asked in; `home` is the public site. */
  @ApiProperty({ enum: SUPPORT_FROM }) @IsIn(SUPPORT_FROM as unknown as string[]) app!: string;
  /** The country the phone or the reader says, where known: its staff read what our pages do not answer, and it may have the AI switched off. */
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{2}$/) country?: string;
}

export class AskStaffDto {
  @IsString() @MaxLength(400) question!: string;
}

export class AskHelpedDto {
  @IsString() @MaxLength(40) askId!: string;
  @IsBoolean() helped!: boolean;
}

/** A page under an answer, or one that comes close. */
export class AskPageLink {
  id!: string;
  @ApiProperty({ enum: ['help', 'lesson', 'firms', 'countries'] }) kind!: 'help' | 'lesson' | 'firms' | 'countries';
  title!: string;
  /** The apps whose help shows it. */
  @ApiProperty({ type: [String] }) apps!: string[];
  /** On the public site too. */
  @ApiPropertyOptional() site?: boolean;
  /** Its address on the public site, where it is no help article. */
  @ApiPropertyOptional() href?: string;
  /** The lesson it is a page of. */
  @ApiPropertyOptional() lesson?: string;
}

export class AskView {
  /** What "did this answer your question?" is answered with; good for an hour. */
  askId!: string;
  @ApiProperty({ enum: ASK_OUTCOMES }) outcome!: AskOutcome;
  /** Written by AI from the pages below, in the language of the question. */
  @ApiPropertyOptional() answer?: string;
  @ApiProperty({ type: [AskPageLink] }) pages!: AskPageLink[];
  /** The question was kept for our staff, without a name or a number. */
  kept!: boolean;
}

export class AskHelpedView {
  kept!: boolean;
}

export class AskNearPage {
  id!: string;
  title!: string;
}

/** A question our pages did not answer, as staff read it. Never who asked. */
export class AskQuestionView {
  id!: string;
  /** As it was typed, without addresses and long numbers. */
  words!: string;
  /** In one line of English, where the AI wrote one. */
  @ApiPropertyOptional() gist?: string;
  @ApiProperty({ type: [String] }) apps!: string[];
  /** The language the app was set to. */
  lang!: string;
  @ApiPropertyOptional() country?: string;
  /** Asked by our own staff, in the console. */
  @ApiPropertyOptional() staff?: boolean;
  times!: number;
  firstAt!: string;
  lastAt!: string;
  @ApiProperty({ enum: ASK_WHYS }) why!: AskWhy;
  /** The pages that came closest. */
  @ApiProperty({ type: [AskNearPage] }) near!: AskNearPage[];
  /** What the AI had answered, where the reader said it did not help. */
  @ApiPropertyOptional() answered?: string;
  @ApiProperty({ enum: ['open', 'done'] }) state!: 'open' | 'done';
  @ApiPropertyOptional({ enum: ASK_SETTLED }) settled?: AskSettled;
  @ApiPropertyOptional() note?: string;
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() doneAt?: string;
}

export class AskAiView {
  /** `off`: not switched on on the server; `no_key`: switched on, and nobody to ask. */
  @ApiProperty({ enum: ['on', 'off', 'no_key'] }) state!: 'on' | 'off' | 'no_key';
  /** Questions put to it today, and how many a day at most. */
  today!: number;
  most!: number;
}

export class AskQuestionList {
  @ApiProperty({ enum: ['open', 'done'] }) status!: 'open' | 'done';
  @ApiProperty({ type: [AskQuestionView] }) items!: AskQuestionView[];
  ai!: AskAiView;
  /** Days after it was last asked that a question is deleted. */
  keptDays!: number;
}

export class AskSettleDto {
  @ApiProperty({ enum: ['open', 'done'] }) @IsIn(['open', 'done']) state!: 'open' | 'done';
  @ApiPropertyOptional({ enum: ASK_SETTLED }) @IsOptional() @IsIn(ASK_SETTLED as unknown as string[]) settled?: AskSettled;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
  /** Who is at the keyboard, where the sign-in cannot say (a sandbox's shared key). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}
