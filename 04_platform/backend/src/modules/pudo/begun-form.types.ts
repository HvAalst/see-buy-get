import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

/*
 * 2026-12-26 — A FORM BEGUN AND NOT SENT YET (the owner: "Fix the weaknesses, also for the business app"): a phone short of memory
 * closes an app while it is in the background, and what was typed was gone. The other apps keep it on the phone; the Business app
 * keeps nothing of a business on a device, so it is kept here — and what is begun on the phone goes on at the office's computer.
 * 2026-12-26 — and a fleet's office the same ("build the same for fleet"): a driver, a vehicle or a run begun on the phone.
 */

/** What was typed, as the app's own form has it. Never read by the server: it goes back to the one who typed it, and nowhere else. */
export class BegunFormDto {
  @IsObject() @ApiProperty({ type: 'object', additionalProperties: true }) form!: Record<string, unknown>;
}

export class BegunFormView {
  @ApiProperty({ type: 'object', additionalProperties: true }) form: Record<string, unknown>;
  /** When it was last changed. */
  savedAt: string;
}

/** One form begun, or nothing: `begun` is absent where there is none. */
export class BegunFormAnswer {
  begun?: BegunFormView;
}

export class BegunFormSaved {
  kept: boolean;
}
