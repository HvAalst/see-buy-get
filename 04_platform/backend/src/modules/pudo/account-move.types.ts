import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/*
 * TWO MEMBERS OF STAFF MOVE AN ACCOUNT — for the person nothing else can help.
 *
 * The account is the phone number. Somebody who still knows their PIN moves it themselves; somebody whose number is
 * gone and whose PIN is forgotten gets back in through their recovery email. What is left is the person with NO
 * number, NO PIN and NO inbox they can read — and for them the user decided (2026-10-01): "2 seebuyget staff can
 * move an account."
 *
 * It is the most dangerous thing staff can do to a person, because it is also exactly what somebody who wants
 * another person's account would ask for. So it is built as a request with a history, never as a button:
 *
 *  - THE PERSON ASKS, signed out, and proves the NEW number is theirs with a code. They are handed a reference. The
 *    answer is the same whether or not the old number has an account: asking tells a stranger nothing.
 *  - THE ACCOUNT'S HOLDER IS TOLD at once, everywhere they read — and can stop it by being who they are: signed in,
 *    from Settings; or simply by signing in with their PIN, which is the one thing the asker said they could not do.
 *  - ONE MEMBER OF STAFF CHECKS who is asking, step by step (2027-01-02, the owner: steps with a check in them wherever it applies). Until
 *    then the check was one box of text, where "ok" was enough. Now: the OLD number is called first; their card is held against the account; and
 *    they are asked what only the account's holder knows. What we hold stands beside each of these (the owner, the same day: "so it just takes a
 *    second for staff to confirm"), in a file that is opened in the name of whoever looks. What was found is kept as it is found, by whom and when. A SECOND, different one approves, and only after a check of their own: they call the NEW number and
 *    ask something themselves.
 *  - THE MOVE IS THE ORDINARY ONE: it can be undone for 24 hours with the old number and PIN, or the inbox.
 *  - WHOEVER HOLDS THE REFERENCE can read what became of it — which is how somebody with no working phone number,
 *    PIN or inbox is told the outcome at all.
 */

/**
 * `asked` — waiting for a member of staff to check who is asking · `checked` — one has, and a second must approve ·
 * `moved` — done · `refused` — by staff, with a reason written for the person · `stopped` — from the account itself:
 * its holder said no, or its PIN was used after this was asked · `lapsed` — nobody decided it in time.
 */
export const MOVE_STATES = ['asked', 'checked', 'moved', 'refused', 'stopped', 'lapsed'] as const;
export type MoveState = (typeof MOVE_STATES)[number];

/** How long a request waits before it lapses. Long enough for somebody to bring an ID to an office. */
export const MOVE_LAPSES_AFTER_DAYS = 14;
/** How many times a day one account may be asked about. Each asking is a notice to its holder. */
export const MOVE_ASKS_PER_DAY = 3;

/** Whether the national ID the asker typed is the one the account registered with. The number itself is never kept. */
export const MOVE_ID_ANSWERS = ['matches', 'differs', 'none_on_record'] as const;
export type MoveIdAnswer = (typeof MOVE_ID_ANSWERS)[number];

/* 2027-01-02 — what the check is made of. */

/** What came of calling the old number. `another`: it is somebody else's now. `theirsYes`: they still have it. `theirsNo`: its holder asked for nothing. */
export const MOVE_CALLS = ['noAnswer', 'notInUse', 'another', 'theirsYes', 'theirsNo'] as const;
export type MoveCallSaid = (typeof MOVE_CALLS)[number];
/** How their card was seen: at an office, on a video call with their face beside it, or not at all. */
export const MOVE_CARDS = ['office', 'video', 'none'] as const;
export type MoveCardSeen = (typeof MOVE_CARDS)[number];
/** What only the holder of the account knows. Which of them can be asked differs per account. */
export const MOVE_QUESTIONS = ['email', 'payout', 'parcel', 'licence', 'licenceUntil'] as const;
export type MoveQuestion = (typeof MOVE_QUESTIONS)[number];
/** What is not as it should be: another name or number on the card, an ID number typed wrong as they asked, too few right answers. */
export const MOVE_DIFFERS = ['name', 'number', 'typed', 'few'] as const;
export type MoveDiffers = (typeof MOVE_DIFFERS)[number];
/** So many last signs of a card, a licence or an account are shown to whoever checks, and never the whole of it. */
export const MOVE_SIGNS = 4;
/** So many of their latest parcels are shown to hold an answer against; how many older ones there are is said. */
export const MOVE_PARCELS_SHOWN = 10;
/** A parcel younger than this is not asked about: anybody can send somebody a parcel, and knows its number. */
export const MOVE_PARCEL_OLDER_DAYS = 7;
/** So many wrong answers on one request, and it can only be refused. */
export const MOVE_WRONG_MOST = 3;
/** Without a card that is the same, so many different things have to be answered right. */
export const MOVE_RIGHT_WITHOUT_CARD = 2;
/** The least words for why it goes on though something is not as it should be, and for why it is refused. */
export const MOVE_WHY_LEAST = 15;
/** A request that is over is kept this many months, for whoever asks about it later. */
export const MOVE_KEEP_MONTHS = 13;

export class AskMoveDto {
  /** The number the account is on — the one they can no longer use. */
  @IsString() @MaxLength(24) oldPhone!: string;
  /** The number it should move to. Already confirmed by a code (auth/phone/request + verify). */
  @IsString() @MaxLength(24) newPhone!: string;
  /** The national ID number they registered with, where they did: a driver's, a shopkeeper's. */
  @IsOptional() @IsString() @MaxLength(40) nationalId?: string;
  /** 2026-12-05 — `nationalId` is the number of a card or passport from another country, not a BSN (id-numbers.ts). */
  @IsOptional() @IsBoolean() foreignDocument?: boolean;
  /** What happened, in their own words. For the member of staff who reads it. */
  @IsOptional() @IsString() @MaxLength(280) note?: string;
}

export class MoveStatusDto {
  @IsString() @MinLength(6) @MaxLength(20) reference!: string;
}

/** One of the two numbers of a request, for staff to call: opened when they press for it, and noted. */
export class MoveReach {
  held: boolean;
  @ApiPropertyOptional() phone?: string;
}

export class MoveCalledDto {
  @ApiProperty({ enum: MOVE_CALLS }) @IsIn(MOVE_CALLS) said!: MoveCallSaid;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class MoveCardDto {
  @ApiProperty({ enum: MOVE_CARDS }) @IsIn(MOVE_CARDS) seen!: MoveCardSeen;
  /** Whether the name on the card is the name on the account. */
  @IsOptional() @IsBoolean() sameName?: boolean;
  /** Whether the number on the card ends as the one on record. */
  @IsOptional() @IsBoolean() sameNumber?: boolean;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class MoveAnswerDto {
  @ApiProperty({ enum: MOVE_QUESTIONS }) @IsIn(MOVE_QUESTIONS) question!: MoveQuestion;
  /** Whether what they answered is what we hold. What they answered is not sent, and so not kept. The last one said of a question is what stands. */
  @IsBoolean() right!: boolean;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class CheckMoveDto {
  /** Why it goes on, where something is not as it should be. Kept on the request: the second member of staff reads it. */
  @IsOptional() @IsString() @MaxLength(500) what?: string;
  /** Sandbox only: the name of the member of staff, where the shared key is in use. */
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class ApproveMoveDto {
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class RefuseMoveDto {
  /** Written for the person who asked: they read it with their reference. */
  @IsString() @MaxLength(500) reason!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/** How to reach the company that answers for a country — its own entry, as it wrote it. */
export class MoveSupport {
  company: string;
  @ApiPropertyOptional() contactName?: string;
  @ApiPropertyOptional() phone?: string;
  @ApiPropertyOptional() phoneAlt?: string;
  @ApiPropertyOptional() email?: string;
  @ApiPropertyOptional() hours?: string;
}

/** What somebody who asked is handed: the reference to read to staff, and who to speak to. */
export class MoveAsked {
  reference: string;
  lapsesAt: string;
  @ApiPropertyOptional({ type: MoveSupport }) support?: MoveSupport;
}

/** What became of a request, as whoever holds its reference is told. Nothing here says whose account it was. */
export class MoveStatus {
  @ApiProperty({ enum: MOVE_STATES }) state: MoveState;
  askedAt: string;
  /** While it waits: when it lapses if nobody decides it. */
  @ApiPropertyOptional() lapsesAt?: string;
  @ApiPropertyOptional() decidedAt?: string;
  /** Refused: why, in staff's words for the person. */
  @ApiPropertyOptional() reason?: string;
  @ApiPropertyOptional({ type: MoveSupport }) support?: MoveSupport;
}

/** What a signed-in person is shown about a request against their own account. */
export class MoveAgainstMe {
  askedAt: string;
  /** The last digits of the number it would move to. */
  toEnds: string;
}

export class MoveRoleLine {
  /** `driver` or `shop`. */
  role: string;
  name: string;
  /** A driver's fleet, where they drive for one. */
  @ApiPropertyOptional() with?: string;
}

/** What the system knows of the account a request names — what staff have to check the asker against. */
export class MoveAccount {
  since: string;
  hasPin: boolean;
  @ApiProperty({ type: [MoveRoleLine] }) roles: MoveRoleLine[];
  /** A driver or shop record on it was registered with a national ID. */
  nationalIdOnRecord: boolean;
  /** The PIN was used — or chosen again by a code to the number — AFTER this was asked. The asker said they could do neither. */
  @ApiPropertyOptional() pinUsedSince?: string;
  /** The number was changed less than a day ago, and that can still be undone. */
  @ApiPropertyOptional() numberChangedAt?: string;
}

export class MoveCalled {
  @ApiProperty({ enum: MOVE_CALLS }) said: MoveCallSaid;
  by: string;
  at: string;
}

export class MoveCard {
  @ApiProperty({ enum: MOVE_CARDS }) seen: MoveCardSeen;
  @ApiPropertyOptional() sameName?: boolean;
  @ApiPropertyOptional() sameNumber?: boolean;
  by: string;
  at: string;
}

/** Something they were asked, and whether they knew it. Never what they answered. */
export class MoveAnswer {
  @ApiProperty({ enum: MOVE_QUESTIONS }) question: MoveQuestion;
  right: boolean;
  by: string;
  at: string;
}

export class MoveFileLicence {
  /** The last signs of its number. */
  @ApiPropertyOptional() ends?: string;
  /** The last day it is valid, where we hold one. */
  @ApiPropertyOptional() until?: string;
}

export class MoveFileParcel {
  parcelId: string;
  acceptedAt: string;
}

/** The photo on a driver's badge: opened through the driver's own door, like every picture staff look at. */
export class MoveFilePhoto {
  did: string;
  mediaId: string;
}

/**
 * THEIR FILE: what we hold of the account, to hold what they show and say against. Ends and not whole numbers, but for the email address: part of
 * one is no check. Read while the request is open, by one of the staff who check people, and noted in their name.
 */
export class MoveFile {
  @ApiPropertyOptional() email?: string;
  /** The last signs of the number of each identity document on it. */
  @ApiProperty({ type: [String] }) idEnds: string[];
  @ApiProperty({ type: [MoveFileLicence] }) licences: MoveFileLicence[];
  /** The last four digits of each number or account they are paid on, other than the number they sign in with. */
  @ApiProperty({ type: [String] }) payoutEnds: string[];
  /** Their latest parcels that are old enough to ask about, the newest first; and how many older ones there are. */
  @ApiProperty({ type: [MoveFileParcel] }) parcels: MoveFileParcel[];
  parcelsMore: number;
  @ApiProperty({ type: [MoveFilePhoto] }) photos: MoveFilePhoto[];
}

/** The check as it stands: what can be asked, what was found, and what may be done on it. */
export class MoveChecks {
  /** The names the account is on, as they were given to us. */
  @ApiProperty({ type: [String] }) names: string[];
  /** The number of an identity document is on record: whether the one on the card ends the same is asked. */
  numberHeld: boolean;
  /** The old number can be called. */
  oldHeld: boolean;
  @ApiProperty({ enum: MOVE_QUESTIONS, isArray: true }) questions: MoveQuestion[];
  @ApiPropertyOptional({ type: MoveCalled }) called?: MoveCalled;
  @ApiPropertyOptional({ type: MoveCard }) card?: MoveCard;
  @ApiProperty({ type: [MoveAnswer] }) answers: MoveAnswer[];
  /** How many more wrong answers there may be. None left: it can only be refused. */
  wrongLeft: number;
  /** How many more right answers it needs to be as it should be. */
  rightLeft: number;
  @ApiProperty({ enum: MOVE_DIFFERS, isArray: true }) differs: MoveDiffers[];
  /** It may go to a second member of staff: with why, where `differs` names something. */
  mayPass: boolean;
  /** For the second member of staff: they opened the new number, and made a check of their own, since the first one passed it on. */
  newCalled: boolean;
  ownCheck: boolean;
  /** Who else of us can be the second. */
  @ApiProperty({ type: [String] }) seconds: string[];
}

/** A request, as staff are shown it. Never a whole phone number: the last digits tell two requests apart. */
export class MoveRow {
  moveId: string;
  reference: string;
  @ApiProperty({ enum: MOVE_STATES }) state: MoveState;
  askedAt: string;
  lapsesAt: string;
  oldEnds: string;
  newEnds: string;
  /** The old number names an account. False: there is nothing to move, and the request can only be refused. */
  namesAccount: boolean;
  @ApiPropertyOptional({ enum: MOVE_ID_ANSWERS }) nationalId?: MoveIdAnswer;
  @ApiPropertyOptional() note?: string;
  @ApiPropertyOptional() checkedBy?: string;
  @ApiPropertyOptional() checkedAt?: string;
  @ApiPropertyOptional() checkedWhat?: string;
  @ApiPropertyOptional() decidedBy?: string;
  @ApiPropertyOptional() decidedAt?: string;
  @ApiPropertyOptional() reason?: string;
  /** What was not as it should be when it went to the second member of staff. */
  @ApiPropertyOptional({ enum: MOVE_DIFFERS, isArray: true }) differs?: MoveDiffers[];
  /** Stopped from the account itself: its `holder` said no, signed in; its `pin` was used after this was asked; or its holder said so when we `call`ed. */
  @ApiPropertyOptional({ enum: ['holder', 'pin', 'call'] }) stoppedBy?: 'holder' | 'pin' | 'call';
  /** The member of staff reading this is the one who checked it, so cannot be the one to approve it. */
  @ApiPropertyOptional() checkedByYou?: boolean;
  @ApiPropertyOptional({ type: MoveAccount }) account?: MoveAccount;
  @ApiPropertyOptional({ type: MoveChecks }) checks?: MoveChecks;
}

export class MoveList {
  @ApiProperty({ type: [MoveRow] }) items: MoveRow[];
  /** How many wait on a member of staff. */
  waiting: number;
}

export class MoveStopped {
  stopped: number;
}
