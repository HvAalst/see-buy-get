import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, Matches } from 'class-validator';

/**
 * 2026-12-25 — WHERE PEOPLE STOP WHEN THEY SIGN UP (the owner sent a page on how many people give up a sign-up that asks for
 * papers, and asked "How good are we at it?"). Nobody could say: a sign-up left half-way leaves nothing behind. Now each step
 * of the front page's sign-up is COUNTED — how many reached it, how many went on from it — per day, per country and per kind
 * of account. A count and nothing else: no name, no number, no address, no phone or browser, and nothing that ties two steps
 * to one person. See join-steps.service.ts.
 */

/** The kinds of account the front page signs up, by the names it calls them: a shop, a driver, a hub, a store, a fleet. */
export const JOIN_ROLES = ['pudo', 'driver', 'mdp', 'vendor', 'fleet'] as const;
export type JoinRole = (typeof JOIN_ROLES)[number];

/** Every step a sign-up can have. Which of them a kind of account passes, and in what order, is the front page's (logic.ts stepsFor). */
export const JOIN_STEPS = ['phone', 'code', 'pin', 'about', 'where', 'papers', 'login', 'done'] as const;
export type JoinStepName = (typeof JOIN_STEPS)[number];

/** How long a day's counts are kept, and how far back the console reads. */
export const JOIN_STEPS_KEPT_DAYS = 90;
export const JOIN_STEPS_READ_DAYS = 30;

export class JoinStepDto {
  @ApiProperty({ enum: JOIN_ROLES }) @IsIn(JOIN_ROLES as unknown as string[]) role!: string;
  /** The step now on screen. */
  @ApiProperty({ enum: JOIN_STEPS }) @IsIn(JOIN_STEPS as unknown as string[]) step!: string;
  /** The country being signed up in, once the sign-up knows it. */
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{2}$/) country?: string;
  /** The step they went on FROM: counted as passed. */
  @ApiPropertyOptional({ enum: JOIN_STEPS }) @IsOptional() @IsIn(JOIN_STEPS as unknown as string[]) after?: string;
  /** The country that step was counted under when it was reached, so reached and passed are one country's. */
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{2}$/) afterCountry?: string;
}

export class JoinStepCounted {
  ok!: true;
}

/** One step of one kind of account in one country, over the days read. */
export class JoinStepRow {
  /** Absent for the steps before the sign-up knew a country. */
  @ApiPropertyOptional() country?: string;
  @ApiProperty({ enum: JOIN_ROLES }) role!: JoinRole;
  @ApiProperty({ enum: JOIN_STEPS }) step!: JoinStepName;
  /** How many times the step came on screen. */
  reached!: number;
  /** How many of those went on to a later step. */
  passed!: number;
  /** Reached and not gone on from: where a sign-up stopped. Never below zero. The last step, `done`, stops nobody. */
  stopped!: number;
}

export class JoinStepsView {
  /** The first day counted, and how many days. */
  since!: string;
  days!: number;
  @ApiProperty({ type: [JoinStepRow] }) items!: JoinStepRow[];
}
