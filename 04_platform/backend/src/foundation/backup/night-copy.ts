import { createHmac } from 'crypto';
import { opendir, readFile, stat } from 'fs/promises';
import { join } from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { createGunzip, createGzip, gunzipSync, gzipSync } from 'zlib';
import { CopyError, type CopyIndex } from './backup.types';
import { SEAL_ADDS, seal, unseal } from './copy-seal';
import type { CopyShelf } from './copy-shelf';
import { recordsAsSql, statementsOf, tallyDiffers, tallyOf, type Asked, type Tally } from './records-dump';

/**
 * ONE NIGHT'S COPY: made, tidied, and put back.
 *
 * In the space, in this server's own folder:
 *
 *   nights/20261229T013000Z/records-0001 …   the records as SQL, packed, cut into pieces and each piece locked
 *   nights/20261229T013000Z/index            what is in this night, written LAST: a night without one was cut off
 *   files/<40 figures>                       each photo and paper, once, however many nights it stands in
 *
 * A file of ours is never changed once written, so a night sends only what is new; its index says which files were there. A
 * file nobody has any more stays as long as a night that names it, and goes with the last of them: what somebody had deleted
 * is out of the copies too, `days` later.
 */
export const PIECE_BYTES = 16 * 1024 * 1024;
const AT_ONCE = 4;
/** Whatever the settings say, this many whole nights are kept: a server that stood still for a month must not tidy away its last copy. */
export const KEEP_NIGHTS = 7;
/** A night that was cut off is left alone this long: it may be the one being made. */
const CUT_OFF_MS = 2 * 86_400_000;
/** How many files a test opens; of the others it reads that they are there, whole. */
export const FILES_OPENED = 20;

const pieceName = (night: string, n: number): string => `nights/${night}/records-${String(n).padStart(4, '0')}`;
const indexName = (night: string): string => `nights/${night}/index`;

/** A night's name: the moment it was made, as it sorts. */
export const nightName = (now: number): string => new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
export const NIGHT = /^\d{8}T\d{6}Z$/;
export const nightAt = (night: string): number => Date.parse(`${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6, 8)}T${night.slice(9, 11)}:${night.slice(11, 13)}:${night.slice(13, 15)}Z`);

/** The files of the network: where they are, one by one. */
export interface LocalFiles {
  each(): AsyncIterable<{ name: string; size: number; mtime: number }>;
  read(name: string): Promise<Buffer>;
}

/** The folder uploaded photos and papers are kept in (media/blob-store.ts): a file each, and none being written. */
export function filesIn(dir: string): LocalFiles {
  return {
    async *each() {
      let entries;
      try {
        entries = await opendir(dir);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw new CopyError('files', `the folder of the files could not be read (${(err as NodeJS.ErrnoException).code})`);
      }
      for await (const entry of entries) {
        if (!entry.isFile() || entry.name.endsWith('.tmp')) continue;
        const s = await stat(join(dir, entry.name)).catch(() => null);
        // Deleted since the folder was opened: not ours to keep.
        if (s) yield { name: entry.name, size: s.size, mtime: Math.floor(s.mtimeMs) };
      }
    },
    read: (name) => readFile(join(dir, name)),
  };
}

export interface MadeCopy {
  night: string;
  records: number;
  files: number;
  newFiles: number;
  bytes: number;
}

/** Make a copy now: the records in pieces, the files that are not there yet, and the index last. */
export async function makeCopy(with_: { db: Asked; shelf: CopyShelf; files: LocalFiles; lock: string; now: number; pieceBytes?: number }): Promise<MadeCopy> {
  const { db, shelf, files, lock, now } = with_;
  const night = nightName(now);
  const madeAt = new Date(now).toISOString();
  const pieceBytes = with_.pieceBytes ?? PIECE_BYTES;
  const tally: Tally = {};
  let bytes = 0;
  let pieces = 0;
  const send = async (name: string, body: Buffer): Promise<void> => {
    const locked = seal(lock, name, body);
    await shelf.put(name, locked);
    bytes += locked.length;
  };

  // The records: packed as they are read, a piece sent as soon as it is full, so that no more than one stands in memory.
  await pipeline(Readable.from(recordsAsSql(db, tally, madeAt)), createGzip(), async (packed: AsyncIterable<Buffer>) => {
    let held: Buffer[] = [];
    let size = 0;
    for await (const chunk of packed) {
      held.push(chunk);
      size += chunk.length;
      if (size < pieceBytes) continue;
      await send(pieceName(night, (pieces += 1)), Buffer.concat(held));
      held = [];
      size = 0;
    }
    if (size) await send(pieceName(night, (pieces += 1)), Buffer.concat(held));
  });

  // The files: what is in the space is asked of the space itself, so one that went missing there is sent again.
  const there = new Map((await shelf.list('files/')).map((f) => [f.name, f.size]));
  const index: CopyIndex = { v: 1, madeAt, pieces, records: Object.values(tally).reduce((n, [rows]) => n + rows, 0), collections: tally, files: [] };
  let newFiles = 0;
  const walk = files.each()[Symbol.asyncIterator]();
  // One that fails ends them all: a try that failed must not go on sending beside the next.
  let failed = false;
  const one = async (): Promise<void> => {
    for (let next = await walk.next(); !next.done && !failed; next = await walk.next()) {
      const f = next.value;
      const object = objectOf(lock, f.name, f.size, f.mtime);
      if (there.get(object) !== f.size + SEAL_ADDS) {
        let body: Buffer;
        try {
          body = await files.read(f.name);
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue;
          throw new CopyError('files', `a file could not be read (${(err as NodeJS.ErrnoException).code})`);
        }
        await send(object, body);
        newFiles += 1;
      }
      index.files.push([f.name, f.size, f.mtime, object]);
    }
  };
  const hands = Array.from({ length: AT_ONCE }, () =>
    one().catch((err) => {
      failed = true;
      throw err;
    }),
  );
  const ended = await Promise.allSettled(hands);
  for (const e of ended) if (e.status === 'rejected') throw e.reason;

  await send(indexName(night), gzipSync(Buffer.from(JSON.stringify(index), 'utf8')));
  return { night, records: index.records, files: index.files.length, newFiles, bytes };
}

/** The object that holds a file: named from what the file is, and telling nobody which. */
const objectOf = (lock: string, name: string, size: number, mtime: number): string => `files/${createHmac('sha256', lock).update(`${name}\n${size}\n${mtime}`).digest('hex').slice(0, 40)}`;

/** The whole nights in the space, the newest first — and those that were cut off. */
export async function nightsIn(shelf: CopyShelf): Promise<{ whole: string[]; cutOff: string[]; names: Map<string, string[]> }> {
  const names = new Map<string, string[]>();
  for (const { name } of await shelf.list('nights/')) {
    const night = name.split('/')[1] ?? '';
    if (NIGHT.test(night)) names.set(night, [...(names.get(night) ?? []), name]);
  }
  const all = [...names.keys()].sort().reverse();
  const isWhole = (night: string) => names.get(night)!.includes(indexName(night));
  return { whole: all.filter(isWhole), cutOff: all.filter((n) => !isWhole(n)), names };
}

export async function indexOf(shelf: CopyShelf, lock: string, night: string): Promise<CopyIndex> {
  const name = indexName(night);
  return JSON.parse(gunzipSync(unseal(lock, name, await shelf.get(name))).toString('utf8')) as CopyIndex;
}

/** Take away the nights that are past their days, and the files that stood only in those. */
export async function tidy(shelf: CopyShelf, lock: string, days: number, now: number): Promise<{ nights: number; files: number }> {
  const { whole, cutOff, names } = await nightsIn(shelf);
  const past = (night: string, ms: number) => nightAt(night) < now - ms;
  const gone = [...whole.slice(KEEP_NIGHTS).filter((n) => past(n, days * 86_400_000)), ...cutOff.filter((n) => past(n, CUT_OFF_MS))];
  for (const night of gone) {
    // The index first: from then on what is left of it is a night cut off, never a whole one with pieces missing.
    const its = names.get(night)!;
    for (const name of [...its.filter((n) => n === indexName(night)), ...its.filter((n) => n !== indexName(night))]) await shelf.remove(name);
  }
  // A file goes when no night left names it. Read only where something may have to go: the newest night names nearly all of them.
  const kept = whole.filter((n) => !gone.includes(n));
  let loose = new Set((await shelf.list('files/')).map((f) => f.name));
  for (const night of kept) {
    if (!loose.size) break;
    for (const [, , , object] of (await indexOf(shelf, lock, night)).files) loose.delete(object);
  }
  // With no whole night there is nothing to say which files are wanted, and a night being made has sent some already.
  if (!kept.length || cutOff.some((n) => !gone.includes(n))) loose = new Set();
  for (const name of loose) await shelf.remove(name);
  return { nights: gone.length, files: loose.size };
}

/** The records of a night, unlocked piece by piece: each is known to be whole before any of it is used. */
export async function* recordsOf(shelf: CopyShelf, lock: string, night: string, pieces: number): AsyncGenerator<Buffer> {
  for (let n = 1; n <= pieces; n += 1) {
    const name = pieceName(night, n);
    yield unseal(lock, name, await shelf.get(name));
  }
}

/** A night's records as the SQL they were written as. */
export function sqlOf(shelf: CopyShelf, lock: string, night: string, pieces: number): AsyncIterable<Buffer> {
  const packed = Readable.from(recordsOf(shelf, lock, night, pieces));
  const open = createGunzip();
  packed.on('error', (err) => open.destroy(err));
  return packed.pipe(open);
}

/**
 * PUT THE NEWEST COPY BACK, as a test: every piece fetched and unlocked, every statement run in an empty database, and each
 * collection's records counted against what was sent. Of the files: all there and whole, and some of them opened.
 */
export async function testCopy(with_: { shelf: CopyShelf; lock: string; night: string; into: Asked; pick?: (n: number) => number }): Promise<{ records: number; files: number }> {
  const { shelf, lock, night, into } = with_;
  const index = await indexOf(shelf, lock, night);

  const there = new Map((await shelf.list('files/')).map((f) => [f.name, f.size]));
  for (const [, size, , object] of index.files) {
    if (there.get(object) !== size + SEAL_ADDS) throw new CopyError('broken', `a file of ${night} is not in the storage, or not whole`);
  }
  const pick = with_.pick ?? ((n: number) => Math.floor(Math.random() * n));
  const some = index.files.length <= FILES_OPENED ? index.files : Array.from({ length: FILES_OPENED }, () => index.files[pick(index.files.length)]);
  for (const [, size, , object] of some) {
    if (unseal(lock, object, await shelf.get(object)).length !== size) throw new CopyError('broken', `a file of ${night} opened at another size than it had`);
  }

  try {
    for await (const sql of statementsOf(sqlOf(shelf, lock, night, index.pieces))) await into.query(sql);
  } catch (err) {
    if (err instanceof CopyError) throw err;
    throw new CopyError('broken', `the records of ${night} could not be put back (${(err as Error).message.slice(0, 200)})`);
  }
  const differs = tallyDiffers(index.collections, await tallyOf(into));
  if (differs) throw new CopyError('broken', `what was put back is not what was sent (${differs})`);
  return { records: index.records, files: index.files.length };
}
