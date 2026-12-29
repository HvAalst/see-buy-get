import { mkdir, rename, stat, utimes, writeFile } from 'fs/promises';
import { join } from 'path';
import { pipeline } from 'stream/promises';
import { MEDIA_DIR } from '../media/blob-store';
import { copySettings } from './backup-settings';
import { unseal } from './copy-seal';
import { SpaceShelf, type CopyShelf } from './copy-shelf';
import { indexOf, nightsIn, sqlOf } from './night-copy';

/**
 * PUTTING A COPY BACK, by hand: what `scripts/deploy.sh --restore` runs, on this server or on a new one.
 *
 *   node dist/foundation/backup/restore.js list            the nights there are, the newest first
 *   node dist/foundation/backup/restore.js sql <night>     that night's records, as SQL for psql
 *   node dist/foundation/backup/restore.js files <night>   that night's photos and papers, into the folder they belong in
 *
 * It reads the same settings the nightly copy writes with. What it says goes to the error stream: the SQL has the other to
 * itself. Nothing in the storage is changed.
 */
export async function restore(args: string[], shelf: CopyShelf, lock: string, out: NodeJS.WritableStream, say: (line: string) => void, dir: string = MEDIA_DIR): Promise<number> {
  const [what, asked] = args;
  const { whole } = await nightsIn(shelf);
  if (what === 'list') {
    if (!whole.length) say('There is no whole copy in the storage that belongs to this lock.');
    for (const night of whole) out.write(`${night}\n`);
    return whole.length ? 0 : 1;
  }
  if ((what !== 'sql' && what !== 'files') || !asked) {
    say('Say what: list, sql <night>, or files <night>.');
    return 2;
  }
  const night = asked === 'newest' ? whole[0] : asked;
  if (!night || !whole.includes(night)) {
    say(`There is no whole copy called ${asked}.`);
    return 1;
  }
  const index = await indexOf(shelf, lock, night);
  if (what === 'sql') {
    say(`${index.records} records, as they stood at ${index.madeAt}`);
    await pipeline(sqlOf(shelf, lock, night, index.pieces), out, { end: false });
    return 0;
  }
  await mkdir(dir, { recursive: true });
  let put = 0;
  for (const [name, size, mtime, object] of index.files) {
    // A name of ours has no folder in it. One that has is no name of ours, and is written nowhere.
    if (!/^[A-Za-z0-9._-]+$/.test(name) || /^\.+$/.test(name)) throw new Error(`not a file's name: ${name}`);
    const file = join(dir, name);
    const there = await stat(file).catch(() => null);
    if (there?.size === size) continue;
    await writeFile(`${file}.tmp`, unseal(lock, object, await shelf.get(object)));
    // The time it was first written goes back with it: the next night then knows it, and does not send it again.
    await utimes(`${file}.tmp`, new Date(mtime), new Date(mtime));
    await rename(`${file}.tmp`, file);
    put += 1;
  }
  say(`${index.files.length} files in that night: ${put} put back, ${index.files.length - put} were still there`);
  return 0;
}

if (require.main === module) {
  const read = copySettings();
  const say = (line: string) => void process.stderr.write(`${line}\n`);
  if (!('settings' in read)) {
    say(`Not set in .env: ${read.missing.join(', ')}.`);
    process.exitCode = 1;
  } else {
    restore(process.argv.slice(2), new SpaceShelf(read.settings), read.settings.lock, process.stdout, say).then(
      (code) => (process.exitCode = code),
      (err) => {
        say(`Not put back: ${(err as Error).message}`);
        process.exitCode = 1;
      },
    );
  }
}
