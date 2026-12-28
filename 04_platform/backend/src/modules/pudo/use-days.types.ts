import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { VisitDto } from './visit-days.types';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, Matches, Max, Min, ValidateNested } from 'class-validator';

/**
 * 2026-12-27 — WHERE PEOPLE STOP IN OUR APPS (the owner: "I also want to know where the user faces friction, where they usually drop out against
 * which devices and geographic locations"). Slice 3 of analytics.html: what the server refused. COUNTS AND NOTHING ELSE: per day, country, app and
 * act, how often it was asked for, how often refused and why; beside it the same two numbers per kind of device, per language, per version of the
 * app and per town. No name, number, account, address or internet address, nothing that ties two of them to one person, and no row of a single
 * visit, not even for a day: a request adds one to a number and is forgotten.
 */

/** The apps counted. The console is not one of them: what a member of staff gets wrong is theirs. */
export const USE_APPS = ['driver', 'agent', 'mdp', 'fleet', 'vendor', 'business', 'genesis', 'home', 'partner'] as const;
export type UseApp = (typeof USE_APPS)[number];

/** A kind of device, read off what every browser says of itself: never a make, a model or a number of it. */
export const USE_DEVICES = ['android', 'iphone', 'tablet', 'computer', 'other'] as const;
export type UseDevice = (typeof USE_DEVICES)[number];

/** The ways a count is cut, one at a time: never two together, which would make small groups of people. */
export const USE_CUTS = ['device', 'lang', 'version', 'town'] as const;
export type UseCut = (typeof USE_CUTS)[number];

/** How long a day's counts are kept, and the spans the console reads. */
export const USE_KEPT_DAYS = 90;
export const USE_SPANS = [7, 30, 90] as const;
/** Fewer than this is said as "fewer than ten", never as a number (figures.ts MIN_CELL). And a town is named from this many accounts of a kind. */
export const USE_LEAST = 10;

/** One part of a row: a kind of device, a language, a version or a town. */
export class UsePart {
  name!: string;
  /** A version's first day on this server, to put them in order and to say which is which. */
  @ApiPropertyOptional() from?: string;
  /** How often it was asked for. Absent under ten, and for reads, of which only the refusals are counted. */
  @ApiPropertyOptional() asked?: number;
  /** How often it was refused. Absent under ten. */
  @ApiPropertyOptional() refused?: number;
}

/** Why it was refused: the machine code every refusal carries (error-codes.ts). */
export class UseReason {
  code!: string;
  /** Absent under ten. */
  @ApiPropertyOptional() times?: number;
}

/** One act of one app in one country, over the days read: only those refused at least once. */
export class UseActRow {
  country!: string;
  @ApiProperty({ enum: USE_APPS }) app!: UseApp;
  /** The method and the route as written, with no record's number in it: `POST sbg/parcels/:id/pickup`. */
  act!: string;
  /** Absent under ten, and for reads. */
  @ApiPropertyOptional() asked?: number;
  @ApiPropertyOptional() refused?: number;
  /** Something looked up, not done: only its refusals are counted, so no share can be said. */
  @ApiPropertyOptional() read?: boolean;
  @ApiProperty({ type: [UseReason] }) reasons!: UseReason[];
  @ApiProperty({ type: [UsePart] }) device!: UsePart[];
  @ApiProperty({ type: [UsePart] }) lang!: UsePart[];
  @ApiProperty({ type: [UsePart] }) version!: UsePart[];
  @ApiProperty({ type: [UsePart] }) town!: UsePart[];
}

export class UseActsView {
  /** The first day counted, and how many days. */
  since!: string;
  days!: number;
  /** The number under which only "fewer than" is said. */
  least!: number;
  /** The countries of the reader where counting is switched on: with none, nothing is counted anywhere. */
  @ApiProperty({ type: [String] }) countingIn!: string[];
  @ApiProperty({ type: [UseActRow] }) items!: UseActRow[];
}

/*
 * SLICE 4 — HOW FAR PEOPLE GET. A refusal says where the server said no; most people who stop were never refused: they closed the app at the price.
 * So the apps count too: how often a step came on screen, how often somebody went on from it, how long that took in five broad bands, and what
 * went wrong while they were on it. The app adds these up by itself and sends the sums; the server never learns which belonged together.
 */

/**
 * THE PATHS COUNTED, AND THEIR STEPS IN ORDER. Nothing outside this list is taken at the door. The apps' own copy is shared/steps.ts, held to this
 * one by its test: a new step is written in both, by the one who writes the screen, and seen in the release like every other change.
 */
export const USE_PATHS = {
  /* Getting in: the number, PIN or password asked; a code to a device not known yet; a first account's number, code, PIN and email address. */
  'sign-in': ['ask', 'device', 'new', 'code', 'pin', 'mail'],
  /* Send app. */
  'send-parcel': ['parcel', 'from', 'to', 'price', 'book'],
  'person-load': ['what', 'places', 'people', 'send'],
  /* Shop app. */
  'take-in': ['size', 'where', 'photo', 'terms', 'pay'],
  'booked-in': ['check', 'pay'],
  'counter-load': ['price', 'load', 'people', 'day', 'check'],
  'hand-out': ['look', 'check'],
  'to-driver': ['pass', 'choose'],
  /* Driver app. */
  'shift': ['vehicle', 'where', 'check', 'start'],
  'load-pickup': ['check', 'photo', 'seals', 'ready'],
  'load-deliver': ['check', 'receiver', 'photo', 'seals', 'ready'],
  /* Hub app. */
  'hub-bag': ['look', 'receipt'],
  'hub-load': ['pass', 'bag', 'finish'],
  /* Store app. */
  'store-order': ['source', 'parcel', 'to', 'from', 'price'],
  /* Business app. */
  'set-up-business': ['business', 'activities', 'you'],
  'business-load': ['carrier', 'route', 'goods', 'when', 'value', 'day', 'check'],
  /* Fleet app. */
  'add-driver': ['name', 'number', 'licence', 'ready'],
  'add-vehicle': ['owner', 'kind', 'ready'],
} as const satisfies Record<string, readonly string[]>;
export type UsePath = keyof typeof USE_PATHS;

/** The bands a step's time falls in, in seconds: under 10, under 30, under a minute, under three minutes, and longer. */
export const USE_TOOK = [10, 30, 60, 180] as const;
const TOOK_BANDS = USE_TOOK.length + 1;

/** What one app adds up between two sends, of one step (`take-in/size`) or of a whole path (`take-in`). */
export class UseStepDto {
  @Matches(/^[a-z][a-z-]{1,30}(\/[a-z][a-z-]{1,30})?$/) step!: string;
  /** How often it came on screen; of a whole path: how often it was begun. */
  @IsInt() @Min(0) @Max(50) n!: number;
  /** How often they went on from it; of a whole path: how often it was finished. */
  @IsInt() @Min(0) @Max(50) ok!: number;
  /** Of those that went on, how many in each band of time (USE_TOOK). */
  @ApiPropertyOptional({ type: [Number] }) @IsOptional() @IsArray() @ArrayMaxSize(TOOK_BANDS) @IsInt({ each: true }) @Min(0, { each: true }) @Max(50, { each: true }) took?: number[];
  /** What went wrong while they were on it, each once per time they were there: our own codes, never a message. */
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(40) @Matches(/^[A-Z][A-Z0-9_]{1,39}$/, { each: true }) codes?: string[];
}

/*
 * SLICE 5 — THE HEALTH OF THE APPS. An error in an app reaches no server either: the screen stops and somebody stops with it. So the app says that
 * it happened, what kind it was and where in our own code — never the message, which can hold what somebody typed. And it says how long people
 * waited: until an app they opened was there, and until the server answered. Everything as sums, as the steps are.
 */

/** The bands a wait falls in, in milliseconds: under one second, under 2.5, under 4, under 10, and longer or never. 2.5 is what is commonly called good. */
export const USE_WAIT = [1000, 2500, 4000, 10_000] as const;
const WAIT_BANDS = USE_WAIT.length + 1;
/** Of those bands, how many are good. */
export const USE_WAIT_GOOD = 2;
export const USE_WAITS = ['open', 'answer'] as const;
export type UseWait = (typeof USE_WAITS)[number];

/** One error in an app: its kind (`TypeError`) and the place in our own code (`SendScreen:1:20345`). */
export class UseFaultDto {
  @Matches(/^[A-Z][A-Za-z]{2,30}$/) name!: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[\w-]{1,40}:\d{1,7}:\d{1,7}$/) at?: string;
  @IsInt() @Min(1) @Max(50) n!: number;
}

/** How long people waited: for the app to open, or for the server to answer. */
export class UseWaitDto {
  @ApiProperty({ enum: USE_WAITS }) @IsIn([...USE_WAITS]) what!: UseWait;
  @ApiProperty({ type: [Number] }) @IsArray() @ArrayMaxSize(WAIT_BANDS) @IsInt({ each: true }) @Min(0, { each: true }) @Max(500, { each: true }) took!: number[];
}

export class UseReportDto {
  @ApiPropertyOptional({ type: [UseStepDto] }) @IsOptional() @IsArray() @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => UseStepDto) steps?: UseStepDto[];
  @ApiPropertyOptional({ type: [UseFaultDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => UseFaultDto) faults?: UseFaultDto[];
  @ApiPropertyOptional({ type: [UseWaitDto] }) @IsOptional() @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => UseWaitDto) waits?: UseWaitDto[];
  /** 2026-12-28 — how far visits to the site came (visit-days.types.ts): sent by the site and the Send, Shop and Business apps only. */
  @ApiPropertyOptional({ type: [VisitDto] }) @IsOptional() @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => VisitDto) visits?: VisitDto[];
}

export class UseReportTaken {
  /** Whether anything of this is counted in the caller's country: the use of the apps, or the visits to the site. When not, the app stops sending until it is opened again. */
  counting!: boolean;
}

/** One step of a path: how many reached it, how many did not go on, how long it took those who did. In `UsePart`, "asked" is reached and "refused" is left. */
export class UseStepRow {
  step!: string;
  /** Absent under ten. */
  @ApiPropertyOptional() reached?: number;
  @ApiPropertyOptional() left?: number;
  /** The band of time the middle one of them took: 0 is under 10 seconds, 4 over three minutes. Absent under ten. */
  @ApiPropertyOptional() took?: number;
  @ApiProperty({ type: [UseReason] }) problems!: UseReason[];
  @ApiProperty({ type: [UsePart] }) device!: UsePart[];
  @ApiProperty({ type: [UsePart] }) lang!: UsePart[];
  @ApiProperty({ type: [UsePart] }) version!: UsePart[];
  @ApiProperty({ type: [UsePart] }) town!: UsePart[];
}

/** One path of one app in one country, over the days read. */
export class UsePathRow {
  country!: string;
  @ApiProperty({ enum: USE_APPS }) app!: UseApp;
  path!: string;
  /** Absent under ten. */
  @ApiPropertyOptional() begun?: number;
  @ApiPropertyOptional() finished?: number;
  @ApiPropertyOptional() took?: number;
  @ApiProperty({ type: [UsePart] }) device!: UsePart[];
  @ApiProperty({ type: [UsePart] }) lang!: UsePart[];
  @ApiProperty({ type: [UsePart] }) version!: UsePart[];
  @ApiProperty({ type: [UsePart] }) town!: UsePart[];
  /** In the order they come on screen. */
  @ApiProperty({ type: [UseStepRow] }) steps!: UseStepRow[];
}

export class UsePathsView {
  since!: string;
  days!: number;
  least!: number;
  @ApiProperty({ type: [String] }) countingIn!: string[];
  @ApiProperty({ type: [UsePathRow] }) items!: UsePathRow[];
}
