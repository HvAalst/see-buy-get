import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { MEDIA_DIR } from '../media/blob-store';
import { isSandbox } from '../runtime/sandbox';
import { PersistentMap } from '../store/persistent-map';
import { COPY_DAYS, copySettings, type CopySettings } from './backup-settings';
import { CopyError, type CopyConnection, type CopyFailure, type CopyRecord, type CopyToTell } from './backup.types';
import { withEmptyDatabase, withRecords } from './copy-database';
import { SpaceShelf, type CopyShelf } from './copy-shelf';
import { filesIn, makeCopy, testCopy, tidy, type LocalFiles } from './night-copy';
import type { Asked } from './records-dump';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** When a night's copy is due (UTC): half past two or three at night in the Netherlands, half past four in Kenya, before the day's work. */
export const NIGHT_AT_MIN = 90;
/** How often it is looked at whether one is due, and how long after a try that failed the next is made. */
const LOOK_EVERY_MS = 5 * 60_000;
const AGAIN_AFTER_MS = HOUR;
/** This long after it was due, a night without a copy is told to our administrators: by then it was tried several times. */
export const LATE_AFTER_MS = 4 * HOUR;
/** A copy is put back as a test this often. */
export const TEST_EVERY_MS = 7 * DAY;
/** A server that has just started answers people first. */
const FIRST_LOOK_MS = 2 * 60_000;

/** The moment the last night's copy was due. */
export function nightDue(now: number): number {
  const today = Math.floor(now / DAY) * DAY + NIGHT_AT_MIN * 60_000;
  return now >= today ? today : today - DAY;
}

/** What the copying itself is done with: the space and the database on a server, stand-ins in the tests. */
export interface CopyHands {
  shelf(settings: CopySettings): CopyShelf;
  files: LocalFiles;
  records<T>(work: (db: Asked) => Promise<T>): Promise<T>;
  empty<T>(work: (db: Asked) => Promise<T>): Promise<T>;
}

/**
 * 2026-12-29 — THE NIGHTLY COPY, KEPT GOING (backup.types.ts says why).
 *
 * Every five minutes: is last night's copy there? If not, it is made; one that failed is tried again an hour later. After a
 * whole copy the nights past their days are tidied away, and once a week the copy just made is put back into an empty
 * database and counted. A server that has just been told where to copy to makes its first at once, and tests it at once.
 *
 * What came of it is kept in the store and shown on Connections; a night with no copy, a copy that does not open, and a live
 * server that has no second place are told to our administrators (staff-notice.sources.ts).
 *
 * It runs in the server itself, not beside it: it needs no second program to be installed, watched and paid for, it reads the
 * records without holding anything up, and whoever would have to be told is told by the same notices as everything else. A
 * server that is down makes no copy, and also changes nothing that would be missing from the last.
 */
@Injectable()
export class RecordCopyService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RecordCopyService.name);
  private readonly kept = new PersistentMap<string, CopyRecord>('record-copies');
  private timers: Array<ReturnType<typeof setInterval>> = [];
  private busy = false;
  private hands: CopyHands = {
    shelf: (settings) => new SpaceShelf(settings),
    files: filesIn(MEDIA_DIR),
    records: (work) => withRecords(process.env.DATABASE_URL!, work),
    empty: (work) => withEmptyDatabase(process.env.DATABASE_URL!, work),
  };

  onApplicationBootstrap(): void {
    // Never in the tests, and never where the records are files on a laptop.
    if (process.env.JEST_WORKER_ID !== undefined || !process.env.DATABASE_URL) return;
    const look = () => void this.look();
    this.timers = [setTimeout(look, FIRST_LOOK_MS), setInterval(look, LOOK_EVERY_MS)];
    for (const t of this.timers) t.unref?.();
  }

  onModuleDestroy(): void {
    for (const t of this.timers) clearInterval(t);
  }

  /** The tests' own space, files and databases. */
  useHands(hands: Partial<CopyHands>): void {
    this.hands = { ...this.hands, ...hands };
  }

  private record(): CopyRecord {
    return this.kept.get('state') ?? {};
  }

  private on(): CopySettings | null {
    if (!process.env.DATABASE_URL) return null;
    const read = copySettings();
    return 'settings' in read ? read.settings : null;
  }

  /** Make the night's copy if it is due. */
  async look(now: number = Date.now()): Promise<void> {
    if (!this.on() || this.busy) return;
    const { last, missed } = this.record();
    if (last && Date.parse(last.at) >= nightDue(now)) return;
    if (missed && now - Date.parse(missed.at) < AGAIN_AFTER_MS) return;
    await this.run(now);
  }

  /** Staff ask for one now, and see at once that it is being made. A test goes with it: it was asked for to be sure. */
  begin(now: number = Date.now()): CopyConnection {
    if (this.on() && !this.busy) void this.run(now, true);
    return this.connection(now);
  }

  /** One copy, and what follows it. What fails is kept and said, never thrown: nothing else of the server depends on it. */
  async run(now: number = Date.now(), test = false): Promise<void> {
    const settings = this.on();
    if (!settings || this.busy) return;
    this.busy = true;
    const began = Date.now();
    try {
      const shelf = this.hands.shelf(settings);
      let night: string;
      try {
        const made = await this.hands.records((db) => makeCopy({ db, shelf, files: this.hands.files, lock: settings.lock, now }));
        night = made.night;
        const { missed: _over, ...rest } = this.record();
        this.kept.set('state', { ...rest, last: { ...made, at: new Date(now).toISOString(), ms: Date.now() - began } });
        this.logger.log(`The night's copy is made: ${made.records} records, ${made.files} files (${made.newFiles} new), ${Math.round(made.bytes / 1e6)} MB`);
      } catch (err) {
        const why = whyOf(err);
        this.kept.set('state', { ...this.record(), missed: { at: new Date(now).toISOString(), why } });
        this.logger.error(`The night's copy was not made (${why}): ${(err as Error).message}`);
        return;
      }
      try {
        const gone = await tidy(shelf, settings.lock, settings.days, now);
        if (gone.nights || gone.files) this.logger.log(`Tidied away: ${gone.nights} nights, ${gone.files} files`);
      } catch (err) {
        // The copy is there. What should have gone goes tomorrow.
        this.logger.warn(`Old copies were not tidied away: ${(err as Error).message}`);
      }
      const before = this.record().test;
      if (test || !before?.ok || now - Date.parse(before.at) >= TEST_EVERY_MS - HOUR) await this.test(shelf, settings, night, now);
    } finally {
      this.busy = false;
    }
  }

  private async test(shelf: CopyShelf, settings: CopySettings, night: string, now: number): Promise<void> {
    const at = new Date(now).toISOString();
    try {
      const back = await this.hands.empty((into) => testCopy({ shelf, lock: settings.lock, night, into }));
      this.kept.set('state', { ...this.record(), test: { at, night, ok: true, records: back.records, files: back.files } });
      this.logger.log(`The copy of ${night} was put back as a test: ${back.records} records, all there`);
    } catch (err) {
      const why = whyOf(err);
      this.kept.set('state', { ...this.record(), test: { at, night, ok: false, why } });
      this.logger.error(`The copy of ${night} could not be put back as a test (${why}): ${(err as Error).message}`);
    }
  }

  private late(now: number): boolean {
    const { last } = this.record();
    const due = nightDue(now);
    return now - due >= LATE_AFTER_MS && (!last || Date.parse(last.at) < due);
  }

  /** For Connections: whether it is set up, the last copy, the last test, and what failed. No setting's value. */
  connection(now: number = Date.now()): CopyConnection {
    const read = copySettings();
    const { last, missed, test } = this.record();
    const settings = 'settings' in read ? read.settings : null;
    const state = !process.env.DATABASE_URL ? 'nodatabase' : settings ? 'on' : (read as { begun: boolean }).begun ? 'incomplete' : 'off';
    return {
      state,
      missing: 'missing' in read ? read.missing : [],
      ...(settings ? { host: new URL(settings.url).host } : {}),
      keepDays: settings?.days ?? COPY_DAYS,
      busy: this.busy,
      late: state === 'on' && this.late(now),
      ...(last ? { last: { at: last.at, records: last.records, files: last.files, newFiles: last.newFiles, bytes: last.bytes, ms: last.ms } } : {}),
      ...(missed ? { missed: { at: missed.at, why: missed.why } } : {}),
      ...(test ? { test: { at: test.at, ok: test.ok, ...(test.why ? { why: test.why } : {}), ...(test.records !== undefined ? { records: test.records } : {}), ...(test.files !== undefined ? { files: test.files } : {}) } } : {}),
      ...(state === 'on' ? { next: new Date(nightDue(now) + DAY).toISOString() } : {}),
    };
  }

  /**
   * What our administrators are told, one notice each: a night with no copy (each such night), a copy that could not be put
   * back (each such test), and once a week — Sunday to Saturday — that a live server has no second place at all.
   */
  toTell(now: number = Date.now()): CopyToTell[] {
    const { state } = this.connection(now);
    if (state === 'nodatabase') return [];
    if (state !== 'on') {
      if (isSandbox()) return [];
      const day = new Date(now);
      return [{ kind: 'unset', since: new Date(now - day.getUTCDay() * DAY).toISOString().slice(0, 10) }];
    }
    const out: CopyToTell[] = [];
    if (this.late(now)) out.push({ kind: 'missed', since: new Date(nightDue(now)).toISOString().slice(0, 10) });
    const { test } = this.record();
    if (test && !test.ok) out.push({ kind: 'broken', since: test.at.slice(0, 10) });
    return out;
  }
}

const whyOf = (err: unknown): CopyFailure => (err instanceof CopyError ? err.why : 'other');
