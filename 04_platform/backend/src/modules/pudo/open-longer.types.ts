import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

/*
 * 2026-12-24 — OPEN LONGER TODAY, as it goes over the wire (open-longer.ts has the rule). In a file of its own, named as the API's
 * contract reads them (`.types.ts`): a request shape kept beside the rule was written into the contract with no fields.
 */

export class LongerChoice {
  /** Minutes after the usual closing time. */
  minutes: number;
  /** The closing time it gives, HH:MM on the place's clock. */
  until: string;
}

/** What a place may say about today's closing time, and what it said. */
export class LongerView {
  /** The day it is about, on the place's clock. */
  day: string;
  /** When it closes that day by its week's hours (HH:MM). */
  usual: string;
  /** Said: the later time it closes at that day. Absent: it closes at the usual time. */
  @ApiPropertyOptional() until?: string;
  /** The later times still on offer; none once the last has passed. */
  @ApiProperty({ type: [LongerChoice] }) choices: LongerChoice[];
}

/** One tap: how much longer today (30, 60 or 120 minutes after the usual closing time), or 0 for the usual time again. */
export class OpenLongerDto {
  @IsIn([0, 30, 60, 120]) minutes!: number;
}
