import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/*
 * 2026-12-26 — A COMPUTER CONNECTED FROM THE PHONE (the owner: "I also recommend a qr link to connect a computer with the mobile. So
 * from the mobile app it is easy to open like WhatsApp connect a device"). The computer opens an app's own address and SHOWS a code
 * beside its sign-in; the same person's or account's own phone, signed in, scans it, says yes with its PIN or password, and the computer
 * is signed in. Nothing is typed on the computer. The pattern of a television (tv.types.ts), for a sign-in instead of a board.
 */

/** The apps a computer can be connected to, by their own address: seebuyget.com/business/ and so on. The Driver app is a phone's. */
export const COMPUTER_APPS = ['business', 'fleet', 'genesis', 'partner', 'agent', 'mdp', 'vendor'] as const;
export type ComputerApp = (typeof COMPUTER_APPS)[number];

/** Which app the computer has open. */
export class ComputerAskDto {
  @IsIn(COMPUTER_APPS) @ApiProperty({ enum: COMPUTER_APPS }) app!: ComputerApp;
}

/** What the computer is given to show, and the secret it keeps to itself: the secret proves which computer it is. */
export class ComputerAskedView {
  /** Eight letters and digits, shown as a square code and in two fours. */
  code: string;
  /** The computer's own, never shown. */
  secret: string;
  /** How long the code works, in seconds from now. */
  seconds: number;
}

/** The computer's secret, from its own keeping. */
export class ComputerCollectDto {
  @IsString() @MinLength(20) @MaxLength(200) secret!: string;
}

/** `waiting` nobody has said yes yet · `connected` signed in, told once · `gone` the code ran out: ask for another. */
export const COMPUTER_STATES = ['waiting', 'connected', 'gone'] as const;
export type ComputerState = (typeof COMPUTER_STATES)[number];

export class ComputerCollectedView {
  @ApiProperty({ enum: COMPUTER_STATES }) state: ComputerState;
  /** Connected: what the app's own sign-in door answers with, so the app opens as it always does. */
  @ApiPropertyOptional({ type: 'object', additionalProperties: true }) signIn?: Record<string, unknown>;
  /** Connected as the person's own computer: the key the PIN or the password is asked with there from now on. */
  @ApiPropertyOptional() device?: string;
  /** …and what it is kept under: the end of the phone number or the email address, as the phone keeps its own. */
  @ApiPropertyOptional() who?: string;
  /** The business or the partner the phone had open: the computer opens the same one. */
  @ApiPropertyOptional() openAt?: string;
}

/** The code, scanned or typed on the phone, and the keys the phone holds: which one is the signed-in person's. */
export class ComputerLookDto {
  @IsString() @MinLength(6) @MaxLength(20) code!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(100, { each: true }) devices?: string[];
}

/** The computer that shows this code, as the phone says it before anybody says yes. */
export class ComputerLookView {
  @ApiProperty({ enum: COMPUTER_APPS }) app: ComputerApp;
  /** Its browser and its system ("Chrome, Windows"), as the browser says them; empty where it does not. */
  name: string;
  /** Whether this sign-in can connect it. False: it shows another app, which has to be open on the phone. */
  fits: boolean;
  /** Which of the keys sent is this person's or account's own; -1: none, and nothing can be connected from this phone. */
  which: number;
}

/** Yes: connect it. The PIN — or the password, or a fingerprint's ticket in its place — is asked again: an open phone is not proof of who holds it. */
export class ComputerConnectDto extends ComputerLookDto {
  @IsOptional() @IsString() @MaxLength(200) secret?: string;
  @IsOptional() @IsString() @MaxLength(200) unlock?: string;
  /** "This is my own computer": it is remembered, and the PIN or the password works on it from now on. */
  @IsOptional() @IsBoolean() keep?: boolean;
  /** What the phone keeps its own key under, for the computer to keep its key the same way. */
  @IsOptional() @IsString() @MaxLength(200) who?: string;
}

export class ComputerConnectView {
  connected: boolean;
  name: string;
  @ApiProperty({ enum: COMPUTER_APPS }) app: ComputerApp;
}

/** Which computer, by the id the list of phones and computers gives it. */
export class ComputerDisconnectDto {
  @IsString() @MinLength(4) @MaxLength(60) id!: string;
}

export class ComputerDisconnectView {
  disconnected: boolean;
}

/** A computer in the list of phones and browsers a sign-in works on (person-devices.ts). */
export interface LinkedComputer {
  /** Its own: what it is disconnected by, and what every session on it answers to. */
  id: string;
  /** "Chrome, Windows". */
  name: string;
  /** The person's own computer: remembered. False: connected for this one time, and forgotten within the day. */
  kept: boolean;
}

/**
 * THE COMPUTER, IN WORDS THAT ARE THE SAME IN EVERY LANGUAGE: its browser and its system, read from what the browser says of itself.
 * A hint for a person who connects the computer in front of them, never proof: it says what it likes.
 */
export function computerNameOf(userAgent: string | undefined): string {
  const ua = String(userAgent ?? '').slice(0, 400);
  const browser = /\bEdgA?\//.test(ua) ? 'Edge' : /\bOPR\//.test(ua) ? 'Opera' : /SamsungBrowser\//.test(ua) ? 'Samsung Internet' : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox' : /Chrome\/|CriOS\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) && /Version\//.test(ua) ? 'Safari' : '';
  const system = /Windows NT/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return [browser, system].filter(Boolean).join(', ');
}
