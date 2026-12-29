import { STORE_INDEX_SQL, STORE_TABLE_SQL } from '../store/persistent-map';
import { CopyError } from './backup.types';

/** What the dump asks of a database: one statement, its rows. `pg`'s own client is one. */
export interface Asked {
  query(sql: string): Promise<{ rows: any[] }>;
}

/** Rows and bytes of each collection: counted while the copy is made, and counted again where it is put back. */
export type Tally = Record<string, [rows: number, bytes: number]>;

const FETCH_ROWS = 200;
/** A statement holds as many rows as were fetched together, or fewer where they are big. */
const STATEMENT_BYTES = 1_000_000;

/**
 * THE RECORDS AS A PLAIN SQL FILE — one statement on a line, which `psql` reads as it is.
 *
 * Written here and not by pg_dump, because the image this runs in has no Postgres in it and the network keeps everything in
 * one table (store/persistent-map.ts). Every value goes in as the exact text it was written as: a document hashed when it was
 * signed must read back byte for byte. The whole file is one transaction: a file cut off half-way puts back nothing.
 *
 * The rows are read in one snapshot of the database (repeatable read), a few hundred at a time, while the server goes on
 * writing: nothing waits for it, and what is written meanwhile is in tomorrow's.
 */
export async function* recordsAsSql(db: Asked, tally: Tally, madeAt: string): AsyncGenerator<string> {
  try {
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    await db.query("SET LOCAL TIME ZONE 'UTC'");
    await db.query(
      `DECLARE copy_rows NO SCROLL CURSOR FOR
         SELECT collection, key, value::text AS value, seq::text AS seq, updated_at::text AS updated_at,
                archived_at::text AS archived_at, archived_done::text AS archived_done, tags::text AS tags
           FROM glos_store ORDER BY seq`,
    );
  } catch (err) {
    throw new CopyError('database', `the records could not be read (${(err as Error).message})`);
  }
  yield `-- SeeBuyGet: every record as it stood at ${madeAt}. Put back with scripts/deploy.sh --restore (DEPLOY.md, "Backups").\n`;
  yield 'BEGIN;\n';
  yield 'SET LOCAL standard_conforming_strings = on;\n';
  yield 'DROP TABLE IF EXISTS glos_store;\n';
  for (const sql of STORE_TABLE_SQL) yield `${sql};\n`;
  let highest = 0n;
  for (;;) {
    let rows: Array<Record<string, string | null>>;
    try {
      rows = (await db.query(`FETCH ${FETCH_ROWS} FROM copy_rows`)).rows;
    } catch (err) {
      throw new CopyError('database', `the records could not be read (${(err as Error).message})`);
    }
    if (!rows.length) break;
    let values: string[] = [];
    let held = 0;
    for (const r of rows) {
      const count = (tally[r.collection!] ??= [0, 0]);
      count[0] += 1;
      count[1] += Buffer.byteLength(r.value!, 'utf8');
      if (BigInt(r.seq!) > highest) highest = BigInt(r.seq!);
      const row = `(${[text(r.collection), text(r.key), `${text(r.value)}::json`, r.seq, `${text(r.updated_at)}::timestamptz`, r.archived_at === null ? 'NULL' : `${text(r.archived_at)}::timestamptz`, r.archived_done ?? 'NULL', r.tags === null ? 'NULL' : `${text(r.tags)}::text[]`].join(', ')})`;
      values.push(row);
      held += row.length;
      if (held >= STATEMENT_BYTES) {
        yield insert(values);
        values = [];
        held = 0;
      }
    }
    if (values.length) yield insert(values);
  }
  for (const sql of STORE_INDEX_SQL) yield `${sql};\n`;
  // The next record written takes a number after the last: the order of a Map, and of the books, is this number.
  if (highest > 0n) yield `SELECT setval(pg_get_serial_sequence('glos_store', 'seq'), ${highest});\n`;
  yield 'COMMIT;\n';
  await db.query('COMMIT').catch(() => undefined);
}

const insert = (values: string[]): string => `INSERT INTO glos_store (collection, key, value, seq, updated_at, archived_at, archived_done, tags) VALUES ${values.join(', ')};\n`;

/** A text as SQL writes it, never with a line's end inside: one statement stays on one line. */
export function text(value: string | null): string {
  if (value === null) return 'NULL';
  const quoted = value.replace(/'/g, "''");
  if (!/[\n\r]/.test(quoted)) return `'${quoted}'`;
  return `E'${quoted.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}

/**
 * The statements of such a file, one at a time. Split at the line's end and at nothing else: a reader of lines made for text
 * also stops at U+2028, which a message somebody wrote may well hold.
 */
export async function* statementsOf(chunks: AsyncIterable<Buffer>): AsyncGenerator<string> {
  let parts: Buffer[] = [];
  for await (const chunk of chunks) {
    let from = 0;
    for (let at = chunk.indexOf(0x0a); at >= 0; at = chunk.indexOf(0x0a, from)) {
      parts.push(chunk.subarray(from, at));
      const line = Buffer.concat(parts).toString('utf8');
      parts = [];
      from = at + 1;
      if (line && !line.startsWith('--')) yield line;
    }
    if (from < chunk.length) parts.push(chunk.subarray(from));
  }
  const last = Buffer.concat(parts).toString('utf8');
  if (last) yield last;
}

/** Rows and bytes of each collection, as the database counts them. */
export const TALLY_SQL = 'SELECT collection, count(*)::int AS rows, coalesce(sum(octet_length(value::text)), 0)::bigint::text AS bytes FROM glos_store GROUP BY collection';

export async function tallyOf(db: Asked): Promise<Tally> {
  const out: Tally = {};
  for (const r of (await db.query(TALLY_SQL)).rows) out[r.collection] = [r.rows, Number(r.bytes)];
  return out;
}

/** The first collection in which the two differ, or null where they are the same. */
export function tallyDiffers(sent: Tally, back: Tally): string | null {
  for (const name of new Set([...Object.keys(sent), ...Object.keys(back)])) {
    const [a, b] = [sent[name], back[name]];
    if (!a || !b || a[0] !== b[0] || a[1] !== b[1]) return `${name}: ${a?.[0] ?? 0} sent, ${b?.[0] ?? 0} back`;
  }
  return null;
}
