import { statfs } from 'fs/promises';
import { Client } from 'pg';
import { DATA_DIR } from '../store/persistent-map';
import { CopyError } from './backup.types';
import type { Asked } from './records-dump';

/**
 * The database a copy is made from, and the empty one it is put back into as a test. A connection of its own each time, beside
 * the store's: reading everything takes a while, and the store's own connection answers the people using the network.
 */
export const TEST_DATABASE = 'glos_copy_test';
/** Left free on the disk whatever a test takes: the live database is on the same one. */
const ROOM_LEFT = 1024 ** 3;

async function connect(url: string): Promise<Client> {
  const client = new Client({ connectionString: url, application_name: 'seebuyget nightly copy' });
  // A connection that drops while nothing is asked of it would otherwise end the process.
  client.on('error', () => undefined);
  try {
    await client.connect();
  } catch (err) {
    throw new CopyError('database', `the database did not answer (${(err as Error).message})`);
  }
  return client;
}

/** The records' own database, for as long as `work` takes. */
export async function withRecords<T>(url: string, work: (db: Asked) => Promise<T>): Promise<T> {
  const db = await connect(url);
  try {
    return await work(db);
  } finally {
    await db.end().catch(() => undefined);
  }
}

/** The same address, another database. */
function at(url: string, database: string): string {
  const other = new URL(url);
  other.pathname = `/${database}`;
  return other.toString();
}

/**
 * An empty database beside the records' own, made for this and taken away after — also one a server left behind that was
 * stopped in the middle of a test. A database of its own and not a table of its own: the file that is put back begins by
 * dropping the table it writes, and that must never be the live one.
 */
export async function withEmptyDatabase<T>(url: string, work: (db: Asked) => Promise<T>, freeBytes: () => Promise<number | null> = freeOnDisk): Promise<T> {
  const live = await connect(url);
  const drop = () => live.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
  try {
    let size: number;
    try {
      await drop();
      size = Number((await live.query("SELECT pg_total_relation_size('glos_store')::text AS size")).rows[0].size);
    } catch (err) {
      throw new CopyError('database', `the database could not be asked (${(err as Error).message})`);
    }
    const free = await freeBytes();
    if (free !== null && free - size * 2 < ROOM_LEFT) throw new CopyError('room', `${Math.round(free / 1e6)} MB free on the disk, and the records take ${Math.round(size / 1e6)} MB`);
    try {
      await live.query(`CREATE DATABASE ${TEST_DATABASE} TEMPLATE template0`);
    } catch (err) {
      throw new CopyError('database', `no empty database could be made (${(err as Error).message})`);
    }
    const empty = await connect(at(url, TEST_DATABASE));
    try {
      return await work(empty);
    } finally {
      await empty.end().catch(() => undefined);
    }
  } finally {
    await drop().catch(() => undefined);
    await live.end().catch(() => undefined);
  }
}

/** What is free on the disk the files are on, which in our stack is the database's too. */
async function freeOnDisk(): Promise<number | null> {
  try {
    const disk = await statfs(DATA_DIR);
    return disk.bavail * disk.bsize;
  } catch {
    return null;
  }
}
