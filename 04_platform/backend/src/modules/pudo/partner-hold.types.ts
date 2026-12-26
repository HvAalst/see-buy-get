import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** 2026-12-26 — a partner put on hold by our staff (partner-hold.service.ts): what is sent, and what staff read. */
export class PartnerHoldDto {
  @IsString() @MinLength(10) @MaxLength(400) reason!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PartnerHoldLiftDto {
  @IsOptional() @IsString() @MaxLength(400) note?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/** Whether a partner is on hold, as our staff read it. */
export class PartnerHoldView {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() held: boolean;
  @ApiPropertyOptional() since?: string;
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() reason?: string;
}
