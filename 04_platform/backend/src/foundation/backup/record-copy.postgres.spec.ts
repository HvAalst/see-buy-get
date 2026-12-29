import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { PassThrough } from 'stream';
import { Client } from 'pg';
import { PersistentMap } from '../store/persistent-map';
import { TEST_DATABASE, withEmptyDatabase, withRecords } from './copy-database';
import { MemoryShelf } from './copy-shelf';
import { filesIn, indexOf, makeCopy, testCopy } from './night-copy';
import { tallyOf } from './records-dump';
import { restore } from './restore';

/**
 * THE NIGHTLY COPY AGAINST A REAL POSTGRES: read while it is written to, put back into an empty database, and — the point of
 * it all — put back as the live store, which then reads and goes on as before. Run where a database is given, as
 * store/persistent-map.postgres.spec.ts says; in a database of its own beside that one, because this drops the store's table.
 */
const GIVEN = process.env.GLOS_TEST_DATABASE_URL;
const maybe = GIVEN ? describe : describe.skip;
const LOCK = 'a-lock-of-the-tests-long-enough-to-be-one-0123';
const NOW = Date.parse('2026-12-29T01:30:00.000Z');
const OWN = 'glos_copy_spec';

maybe('the nightly copy on Postgres', () => {
  const origWorker = process.env.JEST_WORKER_ID;
  const url = GIVEN ? Object.assign(new URL(GIVEN), { pathname: `/${OWN}` }).toString() : '';
  let dir: string;
  const one = async (at: string, ...sql: string[]) => {
    const c = new Client({ connectionString: at });
    await c.connect();
    const out = [];
    for (const s of sql) out.push((await c.query(s)).rows);
    await c.end();
    return out;
  };
  const open = <V>(name: string) => new PersistentMap<string, V>(name, { database: url, file: join(dir, `${name}.json`) });

  beforeAll(async () => {
    await one(GIVEN!, `DROP DATABASE IF EXISTS ${OWN} WITH (FORCE)`, `CREATE DATABASE ${OWN} TEMPLATE template0`);
    dir = mkdtempSync(join(tmpdir(), 'glos-copy-pg-'));
    delete process.env.JEST_WORKER_ID;
  });
  afterAll(async () => {
    process.env.JEST_WORKER_ID = origWorker;
    rmSync(dir, { recursive: true, force: true });
    await one(GIVEN!, `DROP DATABASE IF EXISTS ${OWN} WITH (FORCE)`);
  });

  it('is made, tested, and put back as the store it was', async () => {
    const parcels = open<{ to: string; note?: string }>('parcels');
    parcels.set('p1', { to: 'Zuidplein 1', note: "it's\n two lines, a \\ and \u2028 a line of another kind" });
    parcels.set('p2', { to: 'नैरोबी' });
    for (let i = 0; i < 450; i += 1) parcels.set(`many-${i}`, { to: `street ${i}` });
    const books = open<number>('books');
    ['z', 'a', 'm'].forEach((k, i) => books.set(k, i));
    await one(url, `UPDATE glos_store SET archived_at = now(), archived_done = 1790000000000, tags = ARRAY['shop:a "b"', 'x\\y'] WHERE key = 'p2'`);
    const files = mkdtempSync(join(tmpdir(), 'glos-copy-files-'));
    writeFileSync(join(files, 'face'), 'a face');
    const before = await one(url, 'SELECT collection, key, value::text AS value, seq, updated_at, archived_at, archived_done, tags FROM glos_store ORDER BY seq');

    const shelf = new MemoryShelf();
    const made = await withRecords(url, (db) => makeCopy({ db, shelf, files: filesIn(files), lock: LOCK, now: NOW }));
    expect(made).toMatchObject({ records: 455, files: 1 });
    expect((await indexOf(shelf, LOCK, made.night)).collections).toEqual(await withRecords(url, tallyOf));

    // The test of it: into a database of its own, gone again afterwards, and nothing of the live one touched.
    expect(await withEmptyDatabase(url, (into) => testCopy({ shelf, lock: LOCK, night: made.night, into }))).toEqual({ records: 455, files: 1 });
    expect((await one(url, `SELECT 1 FROM pg_database WHERE datname = '${TEST_DATABASE}'`))[0]).toEqual([]);

    // Written after the copy: not in it, and gone when it is put back.
    parcels.set('p1', { to: 'changed since' });
    parcels.set('later', { to: 'after the copy' });
    parcels.stop();
    books.stop();
    let sql = '';
    const out = new PassThrough();
    out.on('data', (b: Buffer) => (sql += b.toString('utf8')));
    expect(await restore(['sql', 'newest'], shelf, LOCK, out, () => undefined)).toBe(0);
    await new Promise((r) => setImmediate(r));
    // As one text, the way psql is fed the file.
    await one(url, sql);
    expect(await one(url, 'SELECT collection, key, value::text AS value, seq, updated_at, archived_at, archived_done, tags FROM glos_store ORDER BY seq')).toEqual(before);

    // And the store goes on: the order a Map keeps, a new record after the last, the columns and indexes where it wants them.
    const again = open<number>('books');
    expect([...again.keys()]).toEqual(['z', 'a', 'm']);
    again.set('new', 9);
    expect([...again.keys()]).toEqual(['z', 'a', 'm', 'new']);
    again.stop();
    expect(open<{ to: string }>('parcels').get('p1')).toMatchObject({ to: 'Zuidplein 1' });
    expect((await one(url, "SELECT count(*)::int AS n FROM pg_indexes WHERE tablename = 'glos_store'"))[0]).toEqual([{ n: 5 }]);
    rmSync(files, { recursive: true, force: true });
  });

  it('puts nothing back that was cut off half-way, and leaves the live store as it is', async () => {
    const shelf = new MemoryShelf();
    const { night } = await withRecords(url, (db) => makeCopy({ db, shelf, files: filesIn(join(dir, 'none')), lock: LOCK, now: NOW }));
    const index = await indexOf(shelf, LOCK, night);
    expect(index.records).toBeGreaterThan(400);
    let sql = '';
    const out = new PassThrough();
    out.on('data', (b: Buffer) => (sql += b.toString('utf8')));
    await restore(['sql', night], shelf, LOCK, out, () => undefined);
    await new Promise((r) => setImmediate(r));
    await one(url, sql.slice(0, sql.lastIndexOf('INSERT')));
    expect((await withRecords(url, tallyOf)).parcels[0]).toBe(index.collections.parcels[0]);
  });

  it('makes no empty database where the disk has no room for one, and says so', async () => {
    await expect(withEmptyDatabase(url, async () => 1, async () => 1024 ** 3)).rejects.toMatchObject({ why: 'room' });
    await expect(withRecords('postgres://nobody:x@127.0.0.1:1/none', async () => 1)).rejects.toMatchObject({ why: 'database' });
    // One left behind by a server that was stopped in the middle is no hindrance.
    await one(url, `CREATE DATABASE ${TEST_DATABASE} TEMPLATE template0`);
    expect(await withEmptyDatabase(url, async (db) => (await db.query('SELECT current_database() AS d')).rows[0].d, async () => null)).toBe(TEST_DATABASE);
  });
});
