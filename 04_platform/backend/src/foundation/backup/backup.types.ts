import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 2026-12-29 — THE NIGHTLY COPY (the owner: "Build all three", on "the records are not saved every night").
 *
 * Every record and every file of the network stood on one disk, with a copy made only before a release, on that same disk.
 * Every night they are now copied to a second place — object storage in another data centre — locked before they leave this
 * server, and once a week the newest copy is fetched back and put into an empty database, because a copy nobody has put back
 * is a hope. A night that failed is told to our administrators; so is a server that has no second place at all.
 */

/**
 * Why a copy, or a test of one, failed: said to staff in their own language, and pointing at whose it is to put right.
 *
 * `refused` the storage does not take our key · `nospace` it has no such space · `unreachable` it did not answer ·
 * `database` our own database would not give the records · `files` a file could not be read · `room` too little room on
 * this server's disk to put a copy back as a test · `broken` what came back is not what was sent · `other`.
 */
export const COPY_FAILURES = ['refused', 'nospace', 'unreachable', 'database', 'files', 'room', 'broken', 'other'] as const;
export type CopyFailure = (typeof COPY_FAILURES)[number];

export class CopyError extends Error {
  constructor(
    readonly why: CopyFailure,
    message: string,
  ) {
    super(message);
    this.name = 'CopyError';
  }
}

/** `on` everything is set · `off` nothing is · `incomplete` some of it is · `nodatabase` the records are files on a laptop: nothing to copy. */
export const COPY_STATES = ['on', 'off', 'incomplete', 'nodatabase'] as const;
export type CopySetting = (typeof COPY_STATES)[number];

/** The newest whole copy. */
export class CopyMade {
  @ApiProperty() at: string;
  /** Records in it. */
  @ApiProperty() records: number;
  /** Files in it, and how many of those were new that night: a file already there is not sent again. */
  @ApiProperty() files: number;
  @ApiProperty() newFiles: number;
  /** What was sent that night. */
  @ApiProperty() bytes: number;
  @ApiProperty() ms: number;
}

/** The last try that failed, while no whole copy has been made since. */
export class CopyMissed {
  @ApiProperty() at: string;
  @ApiProperty({ enum: COPY_FAILURES }) why: CopyFailure;
}

/** The last time a copy was fetched and put back into an empty database. */
export class CopyTest {
  @ApiProperty() at: string;
  @ApiProperty() ok: boolean;
  @ApiPropertyOptional({ enum: COPY_FAILURES }) why?: CopyFailure;
  @ApiPropertyOptional() records?: number;
  @ApiPropertyOptional() files?: number;
}

export class CopyConnection {
  @ApiProperty({ enum: COPY_STATES }) state: CopySetting;
  /** The settings that are not there, by name; never a value. */
  @ApiProperty({ type: [String] }) missing: string[];
  /** The host of the second place. */
  @ApiPropertyOptional() host?: string;
  /** How many days a night is kept. */
  @ApiProperty() keepDays: number;
  /** A copy or a test is being made now. */
  @ApiProperty() busy: boolean;
  /** Last night has no copy, hours after it was due. */
  @ApiProperty() late: boolean;
  @ApiPropertyOptional({ type: CopyMade }) last?: CopyMade;
  @ApiPropertyOptional({ type: CopyMissed }) missed?: CopyMissed;
  @ApiPropertyOptional({ type: CopyTest }) test?: CopyTest;
  /** When the next one is due. */
  @ApiPropertyOptional() next?: string;
}

/** What is remembered between nights. */
export interface CopyRecord {
  last?: CopyMade & { night: string };
  missed?: CopyMissed;
  test?: CopyTest & { night: string };
}

/** What a night is, as its own index says: written last, so a night without one is a night that was cut off. */
export interface CopyIndex {
  v: 1;
  madeAt: string;
  /** How many pieces the records are in: `records-0001` and on. */
  pieces: number;
  records: number;
  /** Each collection's rows and bytes, to compare with what a test puts back. */
  collections: Record<string, [rows: number, bytes: number]>;
  /** Each file: its name, its size, when it was written, and the object that holds it. */
  files: Array<[name: string, size: number, mtime: number, object: string]>;
}

/** Something to tell our administrators about the copy. */
export interface CopyToTell {
  kind: 'unset' | 'missed' | 'broken';
  /** What tells one from the next: the week, the night, or the test. */
  since: string;
}
