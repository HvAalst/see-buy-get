import { Logger } from '@nestjs/common';
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { SyncPostgres, type SqlStatement } from './sync-postgres';
import { SealError, isSealedText, openText, sealText, sealing } from './record-seal';

/**
 * PersistentMap<K, V> — a Map that survives a process restart.
 *
 * Every record the network must not lose — sign-ins, wallets and prepaid money, parcels, loads, fleets, the books — is
 * kept in one of these, with the surface of a Map (get/set/delete/has/values/keys/entries/size/forEach + iteration),
 * so call sites do not change whatever keeps them. A `new Map()` is still right for what may be lost on a restart:
 * counters of wrong tries, offers that expire in minutes, indexes rebuilt from a PersistentMap.
 *
 * TWO ENGINES, chosen by the environment (`storeEngine`):
 *
 *  - POSTGRES, where DATABASE_URL is set — what a server runs. One table, `glos_store`: a row per record, keyed by
 *    the map's name and the record's key, its value kept as the exact JSON text it was written as (type `json`, not
 *    `jsonb`: jsonb reorders an object's keys, and a document hashed when it was signed must read back byte for byte).
 *    A write is kept before `set()` returns (see SyncPostgres). Only what changed is written: `set` writes its one row,
 *    and the backstop below compares each record with the text last written. Rows come back in the order they were
 *    first written (`seq`), because a Map keeps insertion order and the ledger relies on it. If Postgres cannot be
 *    reached when the server starts, the server does not start: starting on an empty store would be worse.
 *
 *  - FILES, everywhere else — a laptop, the demo. Pure JSON, atomic write-through: every mutation writes the whole map
 *    to `<file>.tmp` and renames it onto `<file>`, so a crash mid-write leaves the previous good file.
 *
 * MOVING FROM FILES TO POSTGRES needs nobody to do anything: a map whose rows are empty in Postgres, and whose file
 * exists, is copied in once when it starts, and the file renamed `<name>.json.moved-to-postgres` — kept, not deleted,
 * and never copied twice.
 *
 * Reads are always served from memory; the engine is touched only when a map starts and when it changes.
 */

/** Where the snapshot files live. Kept out of git (see .gitignore `data/`). */
export const DATA_DIR = process.env.GLOS_DATA_DIR || join(process.cwd(), 'data');

/**
 * On by default; off when GLOS_PERSIST=off, and ALWAYS off under Jest (JEST_WORKER_ID is set in every
 * worker). The Jest guard is not optional: a snapshot store that wrote files during tests would leak
 * state between runs — a parcel set in one test would reload in the next — so persistence is disabled
 * for the whole test process automatically, with no per-suite setup.
 *
 * Evaluated per construction (not a frozen module const) so a test can toggle the env before building
 * an instance. The disk round-trip tests do exactly this.
 */
export function persistenceEnabled(): boolean {
  return (process.env.GLOS_PERSIST ?? 'on').toLowerCase() !== 'off' && process.env.JEST_WORKER_ID === undefined;
}

/** Which engine keeps the maps: Postgres where DATABASE_URL is set, the JSON files otherwise. */
export function storeEngine(): 'postgres' | 'files' {
  return process.env.DATABASE_URL ? 'postgres' : 'files';
}

export interface PersistentMapOptions {
  /** Absolute path override for the snapshot file. Defaults to `<DATA_DIR>/<name>.json`. */
  file?: string;
  /** 2026-12-31 — each record is kept locked as a whole (record-seal.ts): what names a person with their account or their papers. */
  sealed?: boolean;
  /** Disable persistence entirely for this instance regardless of the global flag (used by unit tests). */
  ephemeral?: boolean;
  /** A Postgres connection string for this instance instead of DATABASE_URL (used by the store's own tests). */
  database?: string;
  /** Where this map's archived records rest, instead of Postgres (used by the tests). */
  shelf?: ArchiveShelf;
  /** A stand-in for the Postgres connection, which says what it was asked to do (used by the store's own tests). */
  client?: StoreClient;
}

/** What the store asks of its Postgres connection: SyncPostgres, or a stand-in in the store's own tests. */
export interface StoreClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): T[];
  /** Several statements, kept together or not at all. */
  transaction(statements: SqlStatement[]): void;
}

/**
 * Backstop flush interval. set()/delete() persist immediately, but an in-place mutation of a stored
 * value (`map.get(id).status = 'X'`) reaches the cache without calling any method — many domain
 * services mutate that way. This periodic, change-detected flush catches those within a couple of
 * seconds without every call site having to re-set. Money paths still re-set explicitly for instant
 * durability; this is the safety net for everything else.
 */
const FLUSH_MS = Number(process.env.GLOS_FLUSH_MS ?? 2000);

/**
 * 2026-11-29 — THE BACKSTOP NEVER HOLDS THE SERVER (05_engineering/scaling_plan.md, limit C). Comparing every record of a
 * map with its text as last written costs the size of the whole map: measured, half a second for 200,000 parcels, every
 * two seconds, with nothing else answered meanwhile. On Postgres the backstop now works through the map in slices, inside
 * this budget per turn, taking up where it left off — a small map is still gone through whole each turn, as before. What
 * does not change: set() and delete() are kept before they return; touch(), stop() and a server told to stop go through
 * everything at once. What does: a record changed in place and never set() is kept within one round of the map, which for
 * a very big map is longer than two seconds — so the money paths' rule stands: set() what must not be lost.
 */
const BACKSTOP_BUDGET_MS = Number(process.env.GLOS_BACKSTOP_BUDGET_MS ?? 40);
const BACKSTOP_SLICE = 500;

/** The keys of a map, gone through a slice at a time within a budget, round after round. */
export class SliceRound<K> {
  private keys: K[] = [];
  private at = 0;

  /**
   * One turn: `look` at slices until the budget is spent or the round is done. A new round starts from `fresh()` when the
   * last is done, and `roundDone` is told once per finished round. At least one slice is always looked at.
   */
  turn(fresh: () => K[], look: (slice: K[]) => void, roundDone: () => void, budgetMs = BACKSTOP_BUDGET_MS, now: () => number = Date.now, slice = BACKSTOP_SLICE): void {
    if (this.at >= this.keys.length) {
      this.keys = fresh();
      this.at = 0;
    }
    const started = now();
    do {
      const part = this.keys.slice(this.at, this.at + slice);
      this.at += part.length;
      if (part.length) look(part);
    } while (this.at < this.keys.length && now() - started < budgetMs);
    if (this.at >= this.keys.length) roundDone();
  }

  /** Where the round stands — for a test, and for anyone asking how far behind the backstop is. */
  get left(): number {
    return Math.max(0, this.keys.length - this.at);
  }
}

/** Every map that persists, so that a stop can write all of them: see flushPersistentMaps. */
const LIVE = new Set<{ touch(): void }>();

/**
 * Write every map's pending change NOW — what the server does when it is told to stop.
 *
 * A value changed in place reaches disk only on the backstop above, so a process that simply died took up to
 * FLUSH_MS of such changes with it. On a laptop that is a restart nobody notices; on a server it is every deploy
 * and every reboot, each one stopping the process on purpose. `main.ts` calls this on SIGTERM, after the last
 * request has been answered.
 */
export function flushPersistentMaps(): void {
  for (const map of LIVE) map.touch();
}

/* ------------------------------------------------------------------------------------------ Postgres -- */

/** The one table. Created when the first map starts, if it is not there. */
const SCHEMA: SqlStatement[] = [
  {
    sql: `CREATE TABLE IF NOT EXISTS glos_store (
      collection text NOT NULL,
      key text NOT NULL,
      value json NOT NULL,
      seq bigserial NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (collection, key)
    )`,
  },
  { sql: 'CREATE INDEX IF NOT EXISTS glos_store_in_order ON glos_store (collection, seq)' },
];

/** One connection per database a process uses — in practice one, DATABASE_URL's. */
const DATABASES = new Map<string, SyncPostgres>();

function databaseAt(url: string): SyncPostgres {
  let db = DATABASES.get(url);
  if (!db) {
    db = new SyncPostgres(url);
    try {
      db.transaction(SCHEMA);
    } catch (err) {
      throw new Error(`DATABASE_URL is set and Postgres could not be reached or prepared (${(err as Error).message}). The server does not start on an empty store.`);
    }
    try {
      db.transaction(ARCHIVE_SCHEMA);
      ARCHIVE_READY.add(db);
    } catch (err) {
      new Logger('PersistentMap').error(`The archive's columns could not be prepared (${(err as Error).message}): nothing is archived until they can`);
    }
    DATABASES.set(url, db);
  }
  return db;
}

/* -------------------------------------------------------------------------------------------- archive -- */

/**
 * 2026-11-29 — FINISHED RECORDS OUT OF MEMORY (the owner: "60 days is fine"; scaling_plan.md, step 3).
 *
 * A map that says when a record is DONE (`archiveWhen`) has its records archived once they have been done for the age
 * set: the record stays in Postgres, marked, and leaves the server's memory — it is no longer loaded when the server
 * starts, nor gone through by the backstop. NOTHING IS EVER DELETED BY THIS.
 *
 *  - BY ITS KEY a record is found as before: `get()` reads it back from the archive and holds it for a while.
 *  - A READ OF THE WHOLE MAP (values, keys, entries, size, an index's `of`) gives what is NOT archived. What reads
 *    history asks for it: `index.older(value, limit, before)` a page at a time, `index.all(value)` for everything.
 *  - ANY CHANGE BRINGS IT BACK: a record read from the archive and then changed — by set(), or in place — is a live
 *    record again, in the map and its indexes, until it has been done for the age once more. So the archive only ever
 *    holds what nobody is changing, and a caller never has to know where a record was.
 *  - Only the keys of archived records are kept in memory.
 *
 * Where the records rest is a shelf: Postgres on a server, a shelf in memory for the tests. On files (a laptop, the demo)
 * there is no shelf and nothing is archived.
 */
export interface ArchiveShelf {
  /** The keys archived — read once, when the map starts. */
  keys(): string[];
  /** Archive these: each with its text as it stands, when it was done, and what its map's indexes file it under. */
  put(rows: Array<{ key: string; text: string; done: number; tags: string[] }>): void;
  /** These records' texts. */
  read(keys: string[]): Array<{ key: string; text: string }>;
  /** Archived records under a tag, the newest first, from before a place (`at`, as a row gave it). */
  tagged(tag: string, limit: number, before?: string): Array<{ key: string; text: string; at: string }>;
  /** Every archived record, the newest first, from before a place. */
  every(limit: number, before?: string): Array<{ key: string; text: string; at: string }>;
  /** No longer archived: live records again. */
  back(keys: string[]): void;
  /** Gone altogether (the map's delete). */
  remove(keys: string[]): void;
}

/** How long a record must have been done before it is archived. `GLOS_ARCHIVE_DAYS=off` (or 0) archives nothing. */
export function archiveAgeMs(): number {
  const raw = (process.env.GLOS_ARCHIVE_DAYS ?? '60').trim().toLowerCase();
  const days = Number(raw);
  return Number.isFinite(days) && days > 0 ? days * 86_400_000 : 0;
}

/** Whether a period that starts at this time reaches back to records that may be archived by now: what a report asks before it reads the archive. */
export function reachesIntoArchive(fromMs: number, now: number = Date.now()): boolean {
  const age = archiveAgeMs();
  return !age || archivingEagerly() || fromMs < now - age;
}

/** How often a map is gone through for records to archive, and how long one read back from the archive is held. */
const ARCHIVE_EVERY_MS = Number(process.env.GLOS_ARCHIVE_EVERY_MS ?? 10 * 60_000);
const WOKEN_KEPT_MS = 10 * 60_000;
/** Most records archived in one write; a page when everything under a value is asked for. */
const ARCHIVE_BATCH = 200;
const ARCHIVE_PAGE = 500;

/** The archive in Postgres: the same rows, marked. */
class PostgresShelf implements ArchiveShelf {
  constructor(
    private readonly db: StoreClient,
    private readonly collection: string,
  ) {}

  keys(): string[] {
    return this.db.query<{ key: string }>('SELECT key FROM glos_store WHERE collection = $1 AND archived_at IS NOT NULL', [this.collection]).map((r) => r.key);
  }

  put(rows: Array<{ key: string; text: string; done: number; tags: string[] }>): void {
    this.db.transaction(
      rows.map((r) => ({
        sql: 'INSERT INTO glos_store (collection, key, value, archived_at, archived_done, tags) VALUES ($1, $2, $3::json, now(), $4, $5::text[]) ON CONFLICT (collection, key) DO UPDATE SET value = EXCLUDED.value, archived_at = now(), archived_done = EXCLUDED.archived_done, tags = EXCLUDED.tags, updated_at = now()',
        params: [this.collection, r.key, r.text, Math.round(r.done), r.tags],
      })),
    );
  }

  read(keys: string[]): Array<{ key: string; text: string }> {
    if (!keys.length) return [];
    return this.db.query<{ key: string; text: string }>('SELECT key, value::text AS text FROM glos_store WHERE collection = $1 AND key = ANY($2::text[]) AND archived_at IS NOT NULL', [this.collection, keys]);
  }

  tagged(tag: string, limit: number, before?: string): Array<{ key: string; text: string; at: string }> {
    return this.db.query<{ key: string; text: string; at: string }>(
      'SELECT key, value::text AS text, seq::text AS at FROM glos_store WHERE collection = $1 AND archived_at IS NOT NULL AND tags @> ARRAY[$2]::text[] AND ($3::bigint IS NULL OR seq < $3::bigint) ORDER BY seq DESC LIMIT $4',
      [this.collection, tag, before ?? null, limit],
    );
  }

  every(limit: number, before?: string): Array<{ key: string; text: string; at: string }> {
    return this.db.query<{ key: string; text: string; at: string }>(
      'SELECT key, value::text AS text, seq::text AS at FROM glos_store WHERE collection = $1 AND archived_at IS NOT NULL AND ($2::bigint IS NULL OR seq < $2::bigint) ORDER BY seq DESC LIMIT $3',
      [this.collection, before ?? null, limit],
    );
  }

  back(keys: string[]): void {
    if (keys.length) this.db.transaction([{ sql: UNARCHIVE, params: [this.collection, keys] }]);
  }

  remove(keys: string[]): void {
    if (keys.length) this.db.transaction([{ sql: REMOVE_MANY, params: [this.collection, keys] }]);
  }
}

/** Archived records made live again, and records gone: the statements a shelf runs, and a together block writes in its own. */
const UNARCHIVE = 'UPDATE glos_store SET archived_at = NULL, archived_done = NULL, tags = NULL, updated_at = now() WHERE collection = $1 AND key = ANY($2::text[])';
const REMOVE_MANY = 'DELETE FROM glos_store WHERE collection = $1 AND key = ANY($2::text[])';

/** A shelf in memory — what the tests archive onto. */
export class MemoryShelf implements ArchiveShelf {
  readonly rows = new Map<string, { text: string; done: number; tags: string[]; at: number }>();
  private next = 0;
  /** Set to make every call fail, as a database that cannot be reached does. */
  down = false;

  private up(): void {
    if (this.down) throw new Error('the shelf cannot be reached');
  }
  keys(): string[] {
    this.up();
    return [...this.rows.keys()];
  }
  put(rows: Array<{ key: string; text: string; done: number; tags: string[] }>): void {
    this.up();
    for (const r of rows) this.rows.set(r.key, { text: r.text, done: r.done, tags: r.tags, at: this.rows.get(r.key)?.at ?? ++this.next });
  }
  read(keys: string[]): Array<{ key: string; text: string }> {
    this.up();
    return keys.filter((k) => this.rows.has(k)).map((key) => ({ key, text: this.rows.get(key)!.text }));
  }
  tagged(tag: string, limit: number, before?: string): Array<{ key: string; text: string; at: string }> {
    this.up();
    return [...this.rows.entries()]
      .filter(([, r]) => r.tags.includes(tag) && (before === undefined || r.at < Number(before)))
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, limit)
      .map(([key, r]) => ({ key, text: r.text, at: String(r.at) }));
  }
  every(limit: number, before?: string): Array<{ key: string; text: string; at: string }> {
    this.up();
    return [...this.rows.entries()]
      .filter(([, r]) => before === undefined || r.at < Number(before))
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, limit)
      .map(([key, r]) => ({ key, text: r.text, at: String(r.at) }));
  }
  back(keys: string[]): void {
    this.up();
    for (const k of keys) this.rows.delete(k);
  }
  remove(keys: string[]): void {
    this.up();
    for (const k of keys) this.rows.delete(k);
  }
}

/**
 * FOR THE TESTS ONLY — `GLOS_ARCHIVE_EAGER=on` under Jest: every map that says when a record is done archives a record
 * the moment it is done, before each read of the whole map. The whole suite can then be run as against a server whose
 * finished records are ALL archived: whatever needed one and reads only what is in memory fails its own test.
 * (Run so by hand, or by the pipeline; a test that is ABOUT what is in memory says so and is skipped in that run.)
 */
export function archivingEagerly(): boolean {
  return process.env.JEST_WORKER_ID !== undefined && (process.env.GLOS_ARCHIVE_EAGER ?? '').toLowerCase() === 'on';
}

/** For the tests: the shelf a map of this name archives onto (a map under Jest has no Postgres, so no shelf of its own). */
let SHELF_FOR_TESTS: ((name: string) => ArchiveShelf | undefined) | undefined;
export function archiveShelvesForTests(make?: (name: string) => ArchiveShelf | undefined): void {
  SHELF_FOR_TESTS = make;
}

/** The store's own Postgres connection — the one its writes go through, on which one-writer.ts claims the store. */
export function storeDatabase(): SyncPostgres {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set: the store is on files');
  return databaseAt(url);
}

/**
 * 2026-11-29 — THE ARCHIVE'S COLUMNS (scaling_plan.md, step 3). Prepared apart from the table itself: if they cannot be
 * made, the server still starts, with nothing ever archived — an archive that fails must never be why the books are shut.
 */
const ARCHIVE_SCHEMA: SqlStatement[] = [
  { sql: 'ALTER TABLE glos_store ADD COLUMN IF NOT EXISTS archived_at timestamptz' },
  { sql: 'ALTER TABLE glos_store ADD COLUMN IF NOT EXISTS archived_done bigint' },
  { sql: 'ALTER TABLE glos_store ADD COLUMN IF NOT EXISTS tags text[]' },
  { sql: 'CREATE INDEX IF NOT EXISTS glos_store_live ON glos_store (collection, seq) WHERE archived_at IS NULL' },
  { sql: 'CREATE INDEX IF NOT EXISTS glos_store_archived ON glos_store (collection, seq) WHERE archived_at IS NOT NULL' },
  { sql: 'CREATE INDEX IF NOT EXISTS glos_store_tags ON glos_store USING gin (tags) WHERE archived_at IS NOT NULL' },
];
/** 2026-12-29 — the table as statements, a line each: what the nightly copy writes before its rows, and after them (foundation/backup). */
const oneLine = (s: SqlStatement): string => s.sql.replace(/\s+/g, ' ').trim();
export const STORE_TABLE_SQL: readonly string[] = [...SCHEMA, ...ARCHIVE_SCHEMA].map(oneLine).filter((s) => !s.startsWith('CREATE INDEX'));
export const STORE_INDEX_SQL: readonly string[] = [...SCHEMA, ...ARCHIVE_SCHEMA].map(oneLine).filter((s) => s.startsWith('CREATE INDEX'));

/** The databases whose archive columns are there. */
const ARCHIVE_READY = new WeakSet<StoreClient>();

const UPSERT = 'INSERT INTO glos_store (collection, key, value) VALUES ($1, $2, $3::json) ON CONFLICT (collection, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()';
const REMOVE = 'DELETE FROM glos_store WHERE collection = $1 AND key = $2';

/* ---------------------------------------------------------------------------------------------- index -- */

/**
 * 2026-11-29 — A LOOKUP KEPT BESIDE A MAP (the owner: "access data in a way that remains rapidly and flexible scalable";
 * 05_engineering/scaling_plan.md, step 1). `map.indexBy('agent', (p) => [p.originAgentDid, p.destAgentDid])`, then
 * `index.of(shopDid)`: that shop's records without reading the others.
 *
 * - Kept in step on every set, setMany and delete, and where the backstop finds a record changed in place.
 * - A record is looked at again when it is read from the index: one that no longer belongs is left out and re-filed.
 * - The answer comes in the map's own order — the order a full read gives — so nothing a caller sorts or shows changes.
 * - CHECKED BY EVERY TEST: under Jest (and with GLOS_INDEX_AUDIT=on) each lookup is also done the slow way and compared;
 *   a difference throws, naming the index. So a record changed in place and never set() — which the index cannot see until
 *   the backstop — fails a test instead of giving a short list in production.
 */
export class StoreIndex<K extends string, V> {
  private readonly byValue = new Map<string, Set<K>>();
  private readonly filedUnder = new Map<K, string[]>();

  constructor(
    readonly name: string,
    private readonly valuesOf: (record: V) => string | undefined | ReadonlyArray<string | undefined>,
    private readonly host: {
      get(key: K): V | undefined;
      values(): Iterable<V>;
      orderOf(key: K): number;
      label: string;
      /** Called before each read of the index (the tests' eager archiving). */
      before(): void;
      archivedUnder(tag: string, limit: number, before?: string): { records: V[]; next?: string };
      archivedFold<T>(tag: string | undefined, what: string, fold: (records: V[]) => T): T;
    },
  ) {}

  /** What the archive files a record under for this index. */
  tagsOf(record: V): string[] {
    return this.under(record).map((value) => this.tagOf(value));
  }

  private tagOf(value: string): string {
    return `${this.name}:${value}`;
  }

  /**
   * ARCHIVED records filed under this value, the newest first, a page at a time: `before` is the `next` of the page
   * before. Nothing where the map archives nothing. (`of` gives the records that are not archived.)
   */
  older(value: string | undefined, limit: number, before?: string): { records: V[]; next?: string } {
    if (!value) return { records: [] };
    this.host.before();
    return this.host.archivedUnder(this.tagOf(value), limit, before);
  }

  /**
   * A summary of the ARCHIVED records under this value — a count, a total — worked out once and kept until the archive
   * under this value changes. For what is asked often (a cap at every take-in): the archive is read once, not every time.
   * The records handed to `fold` are copies: read them, never change them. With nothing archived, `fold([])`.
   */
  archivedFold<T>(what: string, value: string | undefined, fold: (records: V[]) => T): T {
    if (!value) return fold([]);
    this.host.before();
    return this.host.archivedFold(this.tagOf(value), `${this.name}/${what}`, fold);
  }

  /** Everything filed under this value, archived or not, the oldest first — for what reads history as a whole. */
  all(value: string | undefined): V[] {
    if (!value) return [];
    return [...this.archived(value), ...this.of(value)];
  }

  /**
   * Only the ARCHIVED records filed under this value, the oldest first. For a reader that finds what is not archived its
   * own way — where what a record is filed under can change without the record being written (who a driver drives for).
   */
  archived(value: string | undefined): V[] {
    if (!value) return [];
    const archived: V[] = [];
    let before: string | undefined;
    do {
      const page = this.older(value, ARCHIVE_PAGE, before);
      archived.push(...page.records);
      before = page.next;
    } while (before !== undefined);
    return archived.reverse();
  }

  private under(record: V): string[] {
    const v = this.valuesOf(record);
    const list = Array.isArray(v) ? v : [v];
    return [...new Set(list.filter((x): x is string => typeof x === 'string' && x.length > 0))];
  }

  /** File a record under what it says now (called by the map on every write). */
  note(key: K, record: V): void {
    const now = this.under(record);
    const before = this.filedUnder.get(key);
    if (before && before.length === now.length && before.every((b, i) => b === now[i])) return;
    if (before) this.forget(key);
    for (const value of now) {
      let keys = this.byValue.get(value);
      if (!keys) this.byValue.set(value, (keys = new Set<K>()));
      keys.add(key);
    }
    this.filedUnder.set(key, now);
  }

  forget(key: K): void {
    for (const value of this.filedUnder.get(key) ?? []) {
      const keys = this.byValue.get(value);
      keys?.delete(key);
      if (keys && keys.size === 0) this.byValue.delete(value);
    }
    this.filedUnder.delete(key);
  }

  reset(): void {
    this.byValue.clear();
    this.filedUnder.clear();
  }

  /** Every record filed under this value, in the map's own order. */
  of(value: string | undefined): V[] {
    if (!value) return [];
    this.host.before();
    const found: Array<[number, V]> = [];
    for (const key of [...(this.byValue.get(value) ?? [])]) {
      const record = this.host.get(key);
      if (record === undefined) {
        this.forget(key);
        continue;
      }
      if (!this.under(record).includes(value)) {
        this.note(key, record); // changed in place since it was filed: re-filed, and not part of this answer
        continue;
      }
      found.push([this.host.orderOf(key), record]);
    }
    found.sort((a, b) => a[0] - b[0]);
    const out = found.map(([, record]) => record);
    if (auditingIndexes()) {
      const slow: V[] = [];
      for (const record of this.host.values()) if (this.under(record).includes(value)) slow.push(record);
      if (slow.length !== out.length || slow.some((record, i) => record !== out[i])) {
        throw new Error(
          `Index "${this.name}" of "${this.host.label}" gave ${out.length} record(s) for "${value}" where a full read gives ${slow.length}: a record was changed in place and never set() — set() it after changing it`,
        );
      }
    }
    return out;
  }

  /** The first record filed under this value, or nothing. */
  one(value: string | undefined): V | undefined {
    return this.of(value)[0];
  }

  /**
   * 2026-12-09 — EVERY RECORD FILED UNDER ANY OF THESE VALUES, once each, in the map's own order (hub plan part 9): a bag by its
   * number or its GRAI, a hub's acts on the days a day on its clock can fall on. What a full read keeping those records gives.
   */
  ofAny(values: ReadonlyArray<string | undefined>): V[] {
    const wanted = new Set(values.filter((v): v is string => typeof v === 'string' && v.length > 0));
    if (!wanted.size) return [];
    this.host.before();
    const seen = new Set<K>();
    const found: Array<[number, V]> = [];
    for (const value of wanted) {
      for (const key of [...(this.byValue.get(value) ?? [])]) {
        if (seen.has(key)) continue;
        const record = this.host.get(key);
        if (record === undefined) {
          this.forget(key);
          continue;
        }
        const now = this.under(record);
        if (!now.includes(value)) {
          this.note(key, record); // changed in place since it was filed: re-filed, and kept only where it is still wanted
          if (!now.some((v) => wanted.has(v))) continue;
        }
        seen.add(key);
        found.push([this.host.orderOf(key), record]);
      }
    }
    found.sort((a, b) => a[0] - b[0]);
    const out = found.map(([, record]) => record);
    if (auditingIndexes()) {
      const slow: V[] = [];
      for (const record of this.host.values()) if (this.under(record).some((v) => wanted.has(v))) slow.push(record);
      if (slow.length !== out.length || slow.some((record, i) => record !== out[i])) {
        throw new Error(
          `Index "${this.name}" of "${this.host.label}" gave ${out.length} record(s) for "${[...wanted].join('", "')}" where a full read gives ${slow.length}: a record was changed in place and never set() — set() it after changing it`,
        );
      }
    }
    return out;
  }

  /** How many counts were answered since the last recount (count): every COUNT_RECHECK-th recounts the value asked. */
  private countsSinceRecount = 0;

  /**
   * 2026-12-09 — HOW MANY RECORDS ARE FILED UNDER THIS VALUE, counted as each is written — never by reading them (hub plan part
   * 9: "free space counted when it changes, not by scanning every bag"). The count is the index's own: made from the store
   * when the map starts, kept in step on every set, setMany and delete. Checked against itself:
   * - under Jest (and with GLOS_INDEX_AUDIT=on) every count is also made the slow way, and a difference throws, naming the index;
   * - elsewhere every COUNT_RECHECK-th count recounts the value's records — one gone forgotten, one changed in place re-filed —
   *   and a count that was wrong is said in the log and answered right, never kept.
   */
  count(value: string | undefined): number {
    if (!value) return 0;
    this.host.before();
    let n = this.byValue.get(value)?.size ?? 0;
    if (auditingIndexes()) {
      let slow = 0;
      for (const record of this.host.values()) if (this.under(record).includes(value)) slow += 1;
      if (slow !== n) {
        throw new Error(`Index "${this.name}" of "${this.host.label}" counted ${n} record(s) for "${value}" where a full read counts ${slow}: a record was changed in place and never set() — set() it after changing it`);
      }
      return n;
    }
    this.countsSinceRecount += 1;
    if (this.countsSinceRecount >= COUNT_RECHECK) {
      this.countsSinceRecount = 0;
      const before = n;
      n = this.recount(value);
      if (n !== before) STORE_INDEX_LOG.warn(`Index "${this.name}" of "${this.host.label}" had counted ${before} for "${value}"; recounted ${n}`);
    }
    return n;
  }

  /** The records under a value counted again from the records themselves: one gone forgotten, one changed in place re-filed. */
  private recount(value: string): number {
    for (const key of [...(this.byValue.get(value) ?? [])]) {
      const record = this.host.get(key);
      if (record === undefined) this.forget(key);
      else if (!this.under(record).includes(value)) this.note(key, record);
    }
    return this.byValue.get(value)?.size ?? 0;
  }
}

/** 2026-12-09 — how often an index's count is checked against its records outside the tests (StoreIndex.count). */
export const COUNT_RECHECK = 64;
const STORE_INDEX_LOG = new Logger('StoreIndex');

/** Every indexed lookup is checked against a full read under Jest, and where GLOS_INDEX_AUDIT=on. */
export function auditingIndexes(): boolean {
  return process.env.JEST_WORKER_ID !== undefined || (process.env.GLOS_INDEX_AUDIT ?? '').toLowerCase() === 'on';
}

/* ------------------------------------------------------------------------------------------- together -- */

/**
 * 2026-12-09 — SEVERAL MAPS, ONE WRITE (the weaknesses of 12-09, B2; the owner: "go ahead"). A bag and the parcel put into it
 * are two records in two maps; each was kept in a Postgres transaction of its own, one straight after the other, so a server
 * that died between the two left the bag listing a parcel that named no bag. `together(fn)`: every record set, written with
 * others or deleted by ANY map inside `fn` is kept in ONE transaction, committed once, when the outermost block ends.
 *
 * - IN MEMORY (the tests, nothing persisting) and ON FILES (a laptop) each map writes as it goes, as before: files are one per
 *   map, and nothing makes two of them one write. 2026-12-09 — they take part all the same (below), so that what is put back
 *   after a failed write is put back the same way everywhere.
 * - INSIDE `fn` every read sees what `fn` wrote: memory changes at once, as always; only the writing to Postgres waits.
 * - A BLOCK INSIDE A BLOCK joins it: nothing is committed until the outermost ends.
 * - `fn` THAT THROWS: what it wrote before is kept (committed), and the throw goes on — what a refused act wrote stays in
 *   memory under the tests too, so the two never differ.
 * - A COMMIT THAT FAILS: nothing of the block is in Postgres (it is one transaction), and memory is put back as it was before
 *   the block wrote it — each record as the block first read it, else as last kept in Postgres; one the block made is gone
 *   again; one it deleted is back in its place — and the act fails. Why put back, and not keep memory and write it later:
 *   with ONE writer (store-postgres.md, one-writer.ts) Postgres holds exactly what this process kept, so after a failed commit
 *   memory put back IS what Postgres holds, and nothing is answered as done that is not kept. Writing memory only after the
 *   commit cannot work here: services change a record in place before they set() it, and read it back on the next line.
 * - THE BACKSTOP never writes a row of a block on its own: it runs on a timer, never inside the block's synchronous step; a
 *   touch() or a stop inside a block writes into the block; and once kept, each record's text is what the backstop compares
 *   with, so it finds nothing to write again. Inside a block, rows are written in the map's own order (a row deleted and
 *   written again in the block goes in as new, at the end, as the map has it).
 * - What a block does NOT hold: a record changed in place and never set() inside it (the backstop's, as ever), and a write
 *   the block cannot put back because it never knew the record before it (said in the log). A block is for a few records:
 *   each record it reads is copied once, so that it can be put back.
 * - `fn` must not wait for anything (no await): a block is one synchronous step, as a Map's set() is.
 *
 * 2026-12-09 — THE BOOKS, THE CHAINED LEDGER AND WHAT IS TOLD, IN THE SAME WRITE (the hub plan's recommendation: one business act
 * is one atomic write; a failed commit leaves no half-booked money). An act that moves goods and posts money puts both in one
 * block; the books' entries and the payout rows are maps like any other, so they are kept, or put back, with the goods. What is
 * not a map joins too:
 * - `afterKept(fn)`: what may only follow a kept act — an event told, a tax invoice numbered from a posting, a notice — runs once
 *   the outermost block is kept (at once, outside a block). Never for a block that was not kept.
 * - `ifNotKept(undo)`: what lives beside the maps and changed in the block — the chained ledger's height and its last id — is
 *   stepped back with them, the last first, when the block is not kept.
 * - MEMORY AND FILES JOIN AS POSTGRES DOES (every map but an ephemeral one): each record put back the same way, from what the
 *   block first read of it, else as it was last set (on Postgres: as last kept). Their own write cannot fail, so they are put
 *   back only with a Postgres write that failed, or where the tests rehearse one (`failNextCommitForTests`).
 * - `allOrNothing(fn)`: a block as a database transaction is — where `fn` throws part-way (a posting refused after the bag
 *   moved), nothing of it is kept either, and the throw goes on. Inside another block, one that stopped after it wrote dooms that
 *   block (the outermost keeps nothing); one refused before it wrote anything dooms nothing. What the acts that move goods and
 *   post money use, and every posting of the wallet gate; a plain `together` keeps what `fn` wrote before it threw. 2026-12-10 —
 *   every act in the services is an `allOrNothing` now (a bag filled, a door asked, a parcel found cut, a sort and the rest);
 *   `together` stays for the store's own use and its tests. What must stay whatever the act around it does: `apart`.
 *
 * 2026-12-10 — TWO THINGS LEFT AS THEY ARE, KNOWN (the coordinator, 12-10: "leave, note them in the store's comments"):
 * - WHAT A LISTENER WRITES IS ITS OWN WRITE, after the act's (gap 4). An event is delivered once the act is kept (afterKept), and
 *   a subscriber that writes a record of it — the M4 timeline, a store's callback in its outbox, a fiscal invoice — writes it in
 *   a write of its own. A server that dies between the two keeps the act and loses that record. The usual cure is an outbox
 *   kept IN the act's write (the event itself, as a row of the same transaction) and delivered from there; the fiscal invoices
 *   are caught up at boot (catchUp) already. Not built: with one writer the window is the few milliseconds between two writes.
 * - A RECORD BROUGHT BACK FROM THE ARCHIVE in a block that is then not kept, in memory or on files (gap 6): on Postgres its row
 *   is put back archived; in memory it stays live (undoBlock says so in the log), as there is no archive row to put it back to.
 *   Rare (an act on a record more than 60 days old whose write then fails), and only where nothing is kept between restarts.
 */
export function together<T>(fn: () => T, how?: { whole?: boolean }): T {
  if (OPEN) {
    if (!how?.whole) return fn(); // a block inside a block joins it
    const outer = OPEN;
    const writesBefore = outer.writes;
    try {
      return fn();
    } catch (error) {
      // Refused before it wrote anything: nothing to put back, and the act around it may go on. Stopped part-way: nothing of the
      // act around it is kept either (a block has no part of itself to put back alone).
      if (outer.writes !== writesBefore) outer.doomed ??= error instanceof Error ? error : new Error(String(error));
      throw error;
    }
  }
  return outermost(fn, how);
}

/** The outermost block: opened, `fn` run, kept or put back, and what follows a kept act run (see `together`). */
function outermost<T>(fn: () => T, how?: { whole?: boolean }, seeBlock?: (block: Block) => void): T {
  const block: Block = { members: [], parts: new Map(), written: [], after: [], back: [], writes: 0, maps: new Set() };
  seeBlock?.(block);
  OPEN = block;
  let result: T | undefined;
  let thrown: { error: unknown } | undefined;
  try {
    result = fn();
    if (result && typeof (result as { then?: unknown }).then === 'function') {
      thrown = { error: new Error('together(fn): fn waited for something (it returned a promise); a block is one synchronous step') };
    }
  } catch (error) {
    thrown = { error };
    if (how?.whole) block.doomed ??= error instanceof Error ? error : new Error(String(error));
  } finally {
    OPEN = null;
  }
  try {
    keepBlock(block, thrown !== undefined);
  } finally {
    WATCH?.(block.written);
  }
  // Kept (keepBlock throws, or the act's own throw goes on, only where it was not): what follows a kept act, in order.
  if (block.kept) for (const then of block.after) runQuietly(then, 'after an act was kept');
  if (thrown) throw thrown.error;
  return result as T;
}

/** 2026-12-09 — one act, all of it kept or none of it: see `together`. */
export function allOrNothing<T>(fn: () => T): T {
  return together(fn, { whole: true });
}

/**
 * 2026-12-10 — AN ACT KEPT APART: what must stay whatever the act around it does — a bag held for a seal read wrong a third time,
 * then the reading refused (the coordinator, 12-10: "the hold as its own act, kept, then the refusal"). Its own all-or-nothing
 * block, kept (or put back) before `apart` returns, even where another block is open; what follows it (afterKept) follows it,
 * not the act around it. Only where the act around it has written nothing yet — refuse before you write — or a record of that act
 * could reach Postgres in this one's write; asked after a write, it is a mistake in the code, and says so. The act around it
 * forgets what it read of a record this one wrote, so that, not kept itself, it puts that record back as it was kept here.
 */
export function apart<T>(fn: () => T): T {
  const around = OPEN;
  if (!around) return allOrNothing(fn);
  if (around.writes) throw new Error('apart(fn): the act around it has written already — keep apart what must stay before the act writes anything');
  const own: { block?: Block } = {};
  OPEN = null;
  try {
    return outermost(fn, { whole: true }, (block) => (own.block = block));
  } finally {
    OPEN = around;
    for (const [map, part] of own.block?.parts ?? []) {
      const theirs = around.parts.get(map);
      if (theirs) for (const key of [...part.before.keys(), ...part.touched]) theirs.seen.delete(key);
    }
  }
}

/** 2026-12-09 — run once the open block is kept; at once outside a block. Never where the block is not kept (see `together`). */
export function afterKept(then: () => void): void {
  if (OPEN) OPEN.after.push(then);
  else then();
}

/** 2026-12-09 — put back, the last first, where the open block is not kept: what changed beside the maps (see `together`). */
export function ifNotKept(undo: () => void): void {
  if (!OPEN) return;
  OPEN.back.push(undo);
  OPEN.writes++;
}

/** Whether a block is open: an act's writes are being gathered into one. */
export function inBlock(): boolean {
  return OPEN !== null;
}

/**
 * For the tests: the next outermost block's commit fails, as a Postgres write that cannot be made does — memory and Postgres
 * alike put back, nothing of it kept. `false` disarms it; `armedForTests()` says whether it is still waiting for a block.
 * With `touching`, it waits for the next block that writes that map (an act's goods): a payment made in a block of its own,
 * before the goods' write, is then kept while the goods are not — which is what the tests look for.
 */
export function failNextCommitForTests(why: string | false = 'the write could not be made (rehearsed)', touching?: string): void {
  FAIL_NEXT = why === false ? undefined : why;
  FAIL_TOUCHING = why === false ? undefined : touching;
}
export function armedForTests(): boolean {
  return FAIL_NEXT !== undefined;
}

/** For the store's own tests and the services' tests: told, at the end of each outermost block, `<map>:<key>` of every record it wrote, in order. */
export function watchTogetherForTests(watch?: (written: string[]) => void): void {
  WATCH = watch;
}

function runQuietly(step: () => void, what: string): void {
  try {
    step();
  } catch (err) {
    TOGETHER_LOG.error(`A step ${what} failed: ${(err as Error).message}`);
  }
}

/** A record as text, as Postgres keeps it; nothing for one that cannot be written as text (it cannot be put back). */
function textOf(record: unknown): string | undefined {
  try {
    return JSON.stringify(record);
  } catch {
    return undefined;
  }
}

/** One map's part of a block: what the block wrote, and what each record was before it. */
interface BlockPart {
  /** Each record as the block first read it, before the block wrote it: what it is put back to. */
  seen: Map<string, string>;
  /** Each record the block set or deleted, as it was before the block wrote it. */
  before: Map<string, { live: boolean; text?: string; order?: number; archived?: boolean }>;
  /** Every key written in the block, and every key a touch() inside it went through. */
  touched: Set<string>;
  /** Keys deleted in the block (one written again after is written as new). */
  removed: Set<string>;
  /** Archived records the block made live again, and archived records it deleted. */
  unarchived: Set<string>;
  archivedGone: Set<string>;
}

interface BlockPlan {
  statements: SqlStatement[];
  gone: string[];
  writes: Array<readonly [string, string]>;
}

interface Block {
  /** Each map taking part; `db` nothing for a map in memory or on files, whose own write is made as it goes. */
  members: Array<{ db?: StoreClient; plan: () => BlockPlan; kept: (plan: BlockPlan) => void; undo: () => void }>;
  parts: Map<object, BlockPart>;
  written: string[];
  /** What runs once the block is kept (afterKept), and what is put back where it is not (ifNotKept). */
  after: Array<() => void>;
  back: Array<() => void>;
  kept?: boolean;
  /** An all-or-nothing act inside it threw: nothing of the block is kept (allOrNothing). */
  doomed?: Error;
  /** How many writes were made in it: a refusal before any write is no act stopped part-way, and dooms nothing. */
  writes: number;
  /** The names of the maps it wrote (a rehearsed failure may wait for one). */
  maps: Set<string>;
}

/** Memory and files plan nothing: their records were written as the block went. */
const NOTHING_PLANNED: BlockPlan = { statements: [], gone: [], writes: [] };

let OPEN: Block | null = null;
let WATCH: ((written: string[]) => void) | undefined;
let FAIL_NEXT: string | undefined;
let FAIL_TOUCHING: string | undefined;
const TOGETHER_LOG = new Logger('together');

/** The block's records into Postgres in one transaction per database (one, in practice); where that fails, memory put back. */
function keepBlock(block: Block, fnThrew: boolean): void {
  const plans = block.members.map((member) => ({ member, plan: member.plan() }));
  const kept = new Set<StoreClient | undefined>();
  let failure: Error | undefined;
  // A rehearsed failure waits for a block that has something to keep (and, where it names a map, writes that map).
  const rehearsed = block.doomed || !block.writes || (FAIL_TOUCHING !== undefined && !block.maps.has(FAIL_TOUCHING)) ? undefined : FAIL_NEXT;
  if (rehearsed !== undefined) FAIL_NEXT = FAIL_TOUCHING = undefined;
  if (block.doomed) failure = block.doomed;
  else if (rehearsed !== undefined) failure = new Error(rehearsed);
  else
    for (const db of new Set(plans.map((p) => p.member.db))) {
      if (!db) continue; // memory and files: written as the block went
      const statements = plans.filter((p) => p.member.db === db).flatMap((p) => p.plan.statements);
      try {
        if (statements.length) db.transaction(statements);
        kept.add(db);
      } catch (err) {
        failure = err as Error;
        break;
      }
    }
  if (!failure) kept.add(undefined);
  for (const { member, plan } of plans) {
    if (kept.has(member.db)) member.kept(plan);
    else member.undo();
  }
  block.kept = !failure;
  if (!failure) return;
  // What changed beside the maps, put back the last first: the chained ledger's height after the books' entries it anchored.
  for (const undo of [...block.back].reverse()) runQuietly(undo, 'putting back an act that was not kept');
  if (block.doomed) {
    if (block.writes) TOGETHER_LOG.warn(`An act stopped part-way (${block.doomed.message}): nothing of it was kept, and memory is as it was before the act`);
    if (!fnThrew) throw new Error(`This act stopped part-way (${block.doomed.message}); nothing of it was kept`);
    return;
  }
  TOGETHER_LOG.error(`Postgres did not keep the records of one act together (${failure.message}): none of them was kept, and memory is as it was before the act`);
  // Where the act had thrown already, its own throw goes on (together); else it fails here.
  if (!fnThrew) throw new Error(`The records of this act could not be kept (${failure.message}); nothing of it was kept`);
}

/** A record put back as it was: the same object where it is one (whoever holds it sees it as it was), else the copy. */
function restoreInto<V>(now: V | undefined, was: V): V {
  if (now && was && typeof now === 'object' && typeof was === 'object' && !Array.isArray(now) && !Array.isArray(was)) {
    for (const key of Object.keys(now as object)) delete (now as Record<string, unknown>)[key];
    Object.assign(now as object, was);
    return now;
  }
  return was;
}

/* ------------------------------------------------------------------------------------------------ map -- */

export class PersistentMap<K extends string, V> implements Map<K, V> {
  /** Several maps' records in ONE write: see `together`. */
  static readonly together = together;
  private readonly logger = new Logger(PersistentMap.name);
  private readonly cache = new Map<K, V>();
  private readonly file: string;
  private readonly persist: boolean;
  /** Postgres, when that is the engine. */
  private readonly db?: StoreClient;
  /** Postgres: each record's text as last written — what tells a changed record from an unchanged one. */
  private readonly written = new Map<K, string>();
  /** Files: the whole map's text as last written. */
  private lastSerialized = '';
  /** 2026-12-09 — whether this map's writes join a block (`together`): every map but an ephemeral one, wherever it keeps its records. */
  private readonly joins: boolean;
  /** 2026-12-09 — memory and files: each record's text as last set — what a block not kept puts it back to, as `written` is on Postgres. */
  private readonly setText = new Map<K, string>();
  private timer?: NodeJS.Timeout;
  /** 2026-11-29 — the lookups kept beside this map (indexBy), and each key's place in the map's order. */
  private readonly indexes: Array<StoreIndex<K, V>> = [];
  private readonly order = new Map<K, number>();
  private nextOrder = 0;
  /** 2026-11-29 — the backstop's round through this map (Postgres). */
  private readonly round = new SliceRound<K>();
  /** 2026-11-29 — the archive: where archived records rest, when a record is done, the keys archived, the records read back. */
  private shelf?: ArchiveShelf;
  private doneAt?: (record: V) => number | undefined | null;
  private readonly archived = new Set<K>();
  private readonly woken = new Map<K, { record: V; text: string; at: number }>();
  private readonly archiveRound = new SliceRound<K>();
  private archiveDue = 0;
  /** Summaries of the archived part, by tag ('' for the whole archive) and name: forgotten when that part changes. */
  private readonly folds = new Map<string, Map<string, unknown>>();
  private archiveRunning = false;
  /** 2026-12-31 — this map's records are kept locked; and those found readable when it started, to be locked on the next turn. */
  private readonly sealed: boolean;
  private readonly readable = new Set<K>();

  /** @param name stable identifier → the snapshot filename, and the rows' collection. Changing it orphans the old ones. */
  constructor(
    private readonly name: string,
    options: PersistentMapOptions = {},
  ) {
    this.file = options.file || join(DATA_DIR, `${name}.json`);
    this.persist = persistenceEnabled() && !options.ephemeral;
    this.joins = !options.ephemeral;
    this.sealed = options.sealed === true;
    const given = options.shelf ?? SHELF_FOR_TESTS?.(name);
    if (given) this.useShelf(given);
    if (this.persist) {
      const url = options.database ?? (storeEngine() === 'postgres' ? process.env.DATABASE_URL : undefined);
      if (url || options.client) {
        this.db = options.client ?? databaseAt(url!);
        if (!this.shelf && ARCHIVE_READY.has(this.db)) this.useShelf(new PostgresShelf(this.db, name));
        this.loadRows();
      } else {
        this.load();
        // Loaded state is already on disk: not written again — but where some of it stood there readable and is to be locked.
        if (!this.readable.size) this.lastSerialized = this.serialize();
        this.readable.clear();
      }
      // Backstop for in-place mutations. unref() so this timer never holds the process open.
      this.timer = setInterval(() => {
        this.flush(true);
        this.archiveTurn();
      }, FLUSH_MS);
      this.timer.unref?.();
      LIVE.add(this);
    }
  }

  /**
   * 2026-11-29 — a lookup kept beside the map: the records that say a value (a shop's parcels, a driver's loads), found
   * without reading the others. See StoreIndex. Declare it once, where the map is made.
   */
  indexBy(name: string, valuesOf: (record: V) => string | undefined | ReadonlyArray<string | undefined>): StoreIndex<K, V> {
    const index = new StoreIndex<K, V>(name, valuesOf, {
      get: (key) => {
        if (OPEN && this.joins) this.sight(key);
        return this.cache.get(key);
      },
      values: () => this.cache.values(),
      orderOf: (key) => this.order.get(key) ?? 0,
      label: this.name,
      before: () => this.eagerly(),
      archivedUnder: (tag, limit, before) => this.archivedUnder(tag, limit, before),
      archivedFold: (tag, what, fold) => this.foldArchived(tag, what, fold),
    });
    for (const [key, record] of this.cache) index.note(key, record);
    this.indexes.push(index);
    return index;
  }

  /** Every write into memory goes through here: the map's order and its indexes stay in step. */
  private put(key: K, value: V): void {
    if (!this.cache.has(key)) this.order.set(key, this.nextOrder++);
    this.cache.set(key, value);
    for (const index of this.indexes) index.note(key, value);
    if (this.joins && !this.db) this.noteText(key, textOf(value));
  }

  /** Memory and files: the record's text as last set (see `setText`). */
  private noteText(key: K, text: string | undefined): void {
    if (text === undefined) this.setText.delete(key);
    else this.setText.set(key, text);
  }

  // --- Map surface ---

  get(key: K): V | undefined {
    const live = this.cache.get(key);
    if (live !== undefined && OPEN && this.joins) this.sight(key);
    if (live !== undefined || !this.archived.size) return live;
    return this.wake(key);
  }

  set(key: K, value: V): this {
    this.writing(key);
    if (this.archived.has(key) && !this.bringBack(key, value)) return this;
    this.put(key, value);
    if (this.db) this.writeRows([key], []);
    else this.flush();
    return this;
  }

  /**
   * Several values, written together: one file write, or one Postgres transaction. For a sweep that opens or changes
   * thousands of records at once, where a set() each would write the whole file thousands of times.
   */
  setMany(entries: Iterable<readonly [K, V]>): this {
    const keys: K[] = [];
    for (const [key, value] of entries) {
      this.writing(key);
      if (this.archived.has(key) && !this.bringBack(key, value)) continue;
      this.put(key, value);
      keys.push(key);
    }
    if (!keys.length) return this;
    if (this.db) this.writeRows(keys, []);
    else this.flush();
    return this;
  }

  delete(key: K): boolean {
    if (this.has(key)) this.writing(key);
    if (this.archived.has(key)) {
      const part = this.archiveInBlock();
      if (part) part.archivedGone.add(key); // removed with the block's other rows, in its transaction
      else {
        try {
          this.shelf?.remove([key]);
        } catch (err) {
          this.logger.error(`Failed to remove "${key}" of "${this.name}" from the archive: ${(err as Error).message}`);
          return false;
        }
      }
      this.archived.delete(key);
      this.woken.delete(key);
      this.folds.clear();
      return true;
    }
    const existed = this.cache.delete(key);
    if (existed) {
      this.order.delete(key);
      this.setText.delete(key);
      for (const index of this.indexes) index.forget(key);
      if (this.db) this.writeRows([], [key]);
      else this.flush();
    }
    return existed;
  }

  /** True for an archived record too: it is there, and get() finds it. */
  has(key: K): boolean {
    return this.cache.has(key) || this.archived.has(key);
  }

  clear(): void {
    const gone = [...this.cache.keys()];
    for (const key of gone) this.writing(key);
    for (const key of this.archived) this.writing(key);
    this.cache.clear();
    this.order.clear();
    this.setText.clear();
    for (const index of this.indexes) index.reset();
    const part = this.archived.size ? this.archiveInBlock() : undefined;
    if (part) {
      for (const key of this.archived) part.archivedGone.add(key);
      this.archived.clear();
      this.woken.clear();
      this.folds.clear();
    } else if (this.archived.size) {
      try {
        this.shelf?.remove([...this.archived]);
        this.archived.clear();
        this.woken.clear();
        this.folds.clear();
      } catch (err) {
        this.logger.error(`Failed to clear the archive of "${this.name}": ${(err as Error).message}`);
      }
    }
    if (this.db) this.writeRows([], gone);
    else this.flush();
  }

  /** The records in memory: those not archived. (An archived one is found by its key, or through an index.) */

  get size(): number {
    this.eagerly();
    return this.cache.size;
  }

  keys(): MapIterator<K> {
    this.eagerly();
    return this.cache.keys();
  }

  values(): MapIterator<V> {
    this.eagerly();
    return this.cache.values();
  }

  entries(): MapIterator<[K, V]> {
    this.eagerly();
    return this.cache.entries();
  }

  forEach(callback: (value: V, key: K, map: Map<K, V>) => void, thisArg?: unknown): void {
    this.eagerly();
    this.cache.forEach((v, k) => callback.call(thisArg, v, k, this));
  }

  [Symbol.iterator](): MapIterator<[K, V]> {
    this.eagerly();
    return this.cache[Symbol.iterator]();
  }

  get [Symbol.toStringTag](): string {
    return 'PersistentMap';
  }

  // --- the archive ---

  private useShelf(shelf: ArchiveShelf): void {
    this.shelf = shelf;
    try {
      for (const key of shelf.keys()) this.archived.add(key as K);
    } catch (err) {
      // Not knowing which records are archived, the map would call one that exists missing: better not to start.
      throw new Error(`The archive of "${this.name}" could not be read (${(err as Error).message})`);
    }
  }

  /**
   * 2026-11-29 — say when a record of this map is DONE (a time, in ms), or not done (nothing). One that has been done
   * for the age set (60 days; GLOS_ARCHIVE_DAYS) is archived. Declare it once, where the map is made, AFTER its indexes:
   * an archived record is found again under what the indexes filed it under on the day it was archived.
   */
  archiveWhen(doneAt: (record: V) => number | undefined | null): this {
    // An archived record's text is written and read by the shelf, which knows no lock.
    if (this.sealed) throw new Error(`"${this.name}" is kept locked, and a locked map is not archived`);
    this.doneAt = doneAt;
    if (archivingEagerly()) {
      if (!this.shelf) this.useShelf(new MemoryShelf());
      this.eager = true;
    }
    return this;
  }

  /** The tests' eager mode (archivingEagerly): what was read back is settled, and everything done is archived, now. */
  private eager = false;
  private eagerly(): void {
    if (!this.eager || this.eagerBusy) return;
    this.eagerBusy = true;
    try {
      this.settleWoken(0);
      this.archiveThese([...this.cache.keys()], Number.MAX_SAFE_INTEGER, 0);
    } finally {
      this.eagerBusy = false;
    }
  }
  private eagerBusy = false;

  /** How many records are archived. */
  get archivedSize(): number {
    return this.archived.size;
  }

  /** A record read back from the archive, held so that a change to it is seen. */
  private wake(key: K): V | undefined {
    const held = this.woken.get(key);
    if (held) return held.record;
    if (!this.shelf || !this.archived.has(key)) return undefined;
    // A shelf that cannot be reached throws: "not found" would be a lie about a record that exists.
    const [row] = this.shelf.read([key]);
    if (!row) {
      this.archived.delete(key);
      return undefined;
    }
    return this.hold(key, row.text);
  }

  private hold(key: K, text: string): V {
    const held = this.woken.get(key);
    if (held) return held.record;
    const record = JSON.parse(text) as V;
    this.woken.set(key, { record, text, at: Date.now() });
    return record;
  }

  private archivedUnder(tag: string, limit: number, before?: string): { records: V[]; next?: string } {
    if (!this.shelf || !this.archived.size || limit <= 0) return { records: [] };
    const rows = this.shelf.tagged(tag, limit, before);
    const records: V[] = [];
    for (const row of rows) if (this.archived.has(row.key as K)) records.push(this.hold(row.key as K, row.text));
    return { records, next: rows.length === limit ? rows[rows.length - 1].at : undefined };
  }

  /**
   * A summary of the WHOLE archive of this map, worked out once and kept until the archive changes. It reads every
   * archived record: for a report somebody asks for now and then, never for what a screen asks at every tap. The records
   * handed to `fold` are copies: read them, never change them.
   */
  archivedFold<T>(what: string, fold: (records: V[]) => T): T {
    this.eagerly();
    return this.foldArchived(undefined, what, fold);
  }

  /**
   * EVERY archived record of this map, the oldest first, as copies: read them, never change them. Nothing is kept: for
   * a report over a period that somebody asks for now and then.
   */
  archivedCopies(): V[] {
    this.eagerly();
    return this.copiesOf(undefined);
  }

  private copiesOf(tag: string | undefined): V[] {
    if (!this.shelf || !this.archived.size) return [];
    const records: V[] = [];
    let before: string | undefined;
    do {
      const rows = tag === undefined ? this.shelf.every(ARCHIVE_PAGE, before) : this.shelf.tagged(tag, ARCHIVE_PAGE, before);
      for (const row of rows) if (this.archived.has(row.key as K)) records.push(JSON.parse(row.text) as V);
      before = rows.length === ARCHIVE_PAGE ? rows[rows.length - 1].at : undefined;
    } while (before !== undefined);
    return records.reverse();
  }

  private foldArchived<T>(tag: string | undefined, what: string, fold: (records: V[]) => T): T {
    if (!this.shelf || !this.archived.size) return fold([]);
    const of = tag ?? '';
    const kept = this.folds.get(of);
    if (kept?.has(what)) return kept.get(what) as T;
    const answer = fold(this.copiesOf(tag));
    if (!kept) this.folds.set(of, new Map([[what, answer]]));
    else kept.set(what, answer);
    return answer;
  }

  /**
   * An archived record that is written to is a live record again (the caller then puts it in the map). Where the shelf
   * cannot be reached it stays archived, held as changed, and is tried again on the backstop.
   */
  private bringBack(key: K, record: V): boolean {
    const part = this.archiveInBlock();
    if (part) {
      part.unarchived.add(key); // made live with the block's other rows, in its transaction
    } else {
      try {
        this.shelf?.back([key]);
      } catch (err) {
        this.logger.error(`Failed to bring "${key}" of "${this.name}" back from the archive: ${(err as Error).message}`);
        this.woken.set(key, { record, text: '', at: Date.now() });
        return false;
      }
    }
    this.archived.delete(key);
    this.woken.delete(key);
    this.folds.clear();
    return true;
  }

  /** The records read back from the archive: one changed in place is brought back; one left alone long enough is let go. */
  private settleWoken(now = Date.now()): void {
    // Never inside a block: a record read back from the archive and changed in place is no write of the block's (the backstop's).
    if (OPEN && this.db) return;
    for (const [key, held] of [...this.woken]) {
      if (JSON.stringify(held.record) !== held.text) {
        if (this.bringBack(key, held.record)) {
          this.put(key, held.record);
          if (this.db) this.writeRows([key], []);
        }
      } else if (now - held.at >= WOKEN_KEPT_MS) this.woken.delete(key);
    }
  }

  /** Archive those of these records that have been done for the age. */
  private archiveThese(keys: K[], now: number, ageMs: number): number {
    if (!this.shelf || !this.doneAt) return 0;
    if (OPEN && this.db) return 0; // never inside a block: archiving writes a record's text, outside the block's transaction
    let count = 0;
    for (let i = 0; i < keys.length; i += ARCHIVE_BATCH) {
      const rows: Array<{ key: K; text: string; done: number; tags: string[]; record: V }> = [];
      for (const key of keys.slice(i, i + ARCHIVE_BATCH)) {
        const record = this.cache.get(key);
        if (record === undefined) continue;
        const done = this.doneAt(record);
        if (typeof done !== 'number' || !Number.isFinite(done) || done + ageMs > now) continue;
        rows.push({ key, text: JSON.stringify(record), done, tags: this.indexes.flatMap((index) => index.tagsOf(record)), record });
      }
      if (!rows.length) continue;
      try {
        this.shelf.put(rows.map(({ key, text, done, tags }) => ({ key, text, done, tags })));
      } catch (err) {
        this.logger.error(`Failed to archive ${rows.length} record(s) of "${this.name}": ${(err as Error).message}`);
        continue; // they stay live, and are tried again on the next round
      }
      for (const row of rows) {
        this.cache.delete(row.key);
        this.order.delete(row.key);
        for (const index of this.indexes) index.forget(row.key);
        this.written.delete(row.key);
        this.setText.delete(row.key);
        this.archived.add(row.key);
        for (const tag of row.tags) this.folds.delete(tag);
        this.folds.delete('');
        // Held a while longer: somebody may be holding this very record, about to change it.
        this.woken.set(row.key, { record: row.record, text: row.text, at: now });
      }
      count += rows.length;
    }
    return count;
  }

  /**
   * Go through the whole map NOW and archive what has been done for the age. The server does this in turns of its own
   * (archiveTurn); this is for a test, and for a hand that wants it done.
   */
  archiveNow(now = Date.now(), ageMs = archiveAgeMs()): number {
    this.settleWoken(now);
    if (!ageMs) return 0;
    return this.archiveThese([...this.cache.keys()], now, ageMs);
  }

  /** The backstop's turn for the archive: what was read back is settled; every so often the map is gone through, in slices. */
  private archiveTurn(now = Date.now()): void {
    if (!this.shelf) return;
    if (this.woken.size) this.settleWoken(now);
    const ageMs = archiveAgeMs();
    if (!this.doneAt || !ageMs) return;
    if (!this.archiveRunning) {
      if (now < this.archiveDue) return;
      this.archiveRunning = true;
    }
    this.archiveRound.turn(
      () => [...this.cache.keys()],
      (slice) => void this.archiveThese(slice, now, ageMs),
      () => {
        this.archiveRunning = false;
        this.archiveDue = now + ARCHIVE_EVERY_MS;
      },
    );
  }

  /**
   * Persist a value mutated IN PLACE. `map.get(x).field = y` bypasses set() and never reaches disk;
   * call this after such a mutation (or re-set the value). Callers that already re-set do not need it.
   */
  touch(): void {
    if (this.woken.size) this.settleWoken();
    this.flush();
  }

  /** Stop the backstop timer and write any pending change. For tests and graceful shutdown. */
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    LIVE.delete(this);
    if (this.woken.size) this.settleWoken();
    this.flush();
  }

  // --- together (see `together`) ---

  /** This map's part of the open block, made when it first takes part. Postgres writes it in the block's transaction; memory and files as it goes. */
  private partIn(block: Block): BlockPart {
    let part = block.parts.get(this);
    if (!part) {
      const made: BlockPart = { seen: new Map(), before: new Map(), touched: new Set(), removed: new Set(), unarchived: new Set(), archivedGone: new Set() };
      block.parts.set(this, made);
      if (this.db) block.members.push({ db: this.db, plan: () => this.planBlock(made), kept: (plan) => this.keptBlock(plan), undo: () => this.undoBlock(made) });
      else block.members.push({ plan: () => NOTHING_PLANNED, kept: () => undefined, undo: () => this.undoBlock(made) });
      part = made;
    }
    return part;
  }

  /** A record read inside a block before the block wrote it: copied, so that it can be put back as it was. */
  private sight(key: K): void {
    const part = this.partIn(OPEN!);
    if (part.seen.has(key) || part.before.has(key)) return;
    const record = this.cache.get(key);
    const text = record === undefined ? undefined : textOf(record);
    if (text !== undefined) part.seen.set(key, text);
  }

  /** Every set, write with others and delete comes here first: what the record was before the block wrote it, kept once. */
  private writing(key: K): void {
    if (!OPEN) return;
    OPEN.writes++;
    if (WATCH) OPEN.written.push(`${this.name}:${key}`);
    if (!this.joins) return;
    OPEN.maps.add(this.name);
    const part = this.partIn(OPEN);
    if (part.before.has(key)) return;
    if (this.archived.has(key)) part.before.set(key, { live: false, archived: true });
    else if (this.cache.has(key)) part.before.set(key, { live: true, text: part.seen.get(key) ?? (this.db ? this.written : this.setText).get(key), order: this.order.get(key) });
    else part.before.set(key, { live: false });
  }

  /** The open block's part, where the archive's own writes go into the block (Postgres keeps the archive). */
  private archiveInBlock(): BlockPart | undefined {
    return OPEN && this.db && this.shelf instanceof PostgresShelf ? this.partIn(OPEN) : undefined;
  }

  /** What this map writes when the block is kept: rows gone first, then each changed record in the map's order. */
  private planBlock(part: BlockPart): BlockPlan {
    const live = (k: string) => this.cache.has(k as K);
    // Gone: deleted in the block and kept before; brought back from the archive and then deleted; deleted from the archive.
    const gone = [...new Set([...[...part.removed].filter((k) => this.written.has(k as K)), ...[...part.unarchived].filter((k) => !live(k)), ...part.archivedGone])];
    const goneNow = new Set(gone);
    const writes: Array<readonly [string, string]> = [];
    const order = (k: string) => this.order.get(k as K) ?? 0;
    for (const k of [...part.touched].filter(live).sort((a, b) => order(a) - order(b))) {
      const text = JSON.stringify(this.cache.get(k as K));
      if (goneNow.has(k) || this.written.get(k as K) !== text) writes.push([k, text]);
    }
    const back = [...part.unarchived].filter(live);
    const statements: SqlStatement[] = [
      ...(gone.length ? [{ sql: REMOVE_MANY, params: [this.name, gone] }] : []),
      ...(back.length ? [{ sql: UNARCHIVE, params: [this.name, back] }] : []),
      ...writes.map(([k, text]) => ({ sql: UPSERT, params: [this.name, k, this.kept(k, text)] })),
    ];
    return { statements, gone, writes };
  }

  /** Kept: each record's text as written is what the backstop compares with from now on. */
  private keptBlock(plan: BlockPlan): void {
    for (const k of plan.gone) this.written.delete(k as K);
    for (const [k, text] of plan.writes) {
      this.written.set(k as K, text);
      this.readable.delete(k as K);
    }
    if (this.indexes.length) for (const [k] of plan.writes) for (const index of this.indexes) index.note(k as K, this.cache.get(k as K) as V);
  }

  /** Not kept: every record the block wrote, put back as it was before the block wrote it (see `together`). */
  private undoBlock(part: BlockPart): void {
    let reorder = false;
    const out = (k: K) => {
      if (!this.cache.delete(k)) return;
      this.order.delete(k);
      this.setText.delete(k);
      for (const index of this.indexes) index.forget(k);
    };
    for (const [key, before] of part.before) {
      const k = key as K;
      if (before.archived && !this.db) {
        // Memory and files take a record off their archive as it is written, not with the block: it stays live.
        this.logger.error(`"${key}" of "${this.name}" was brought back from its archive in a block that was not kept: left live`);
      } else if (before.archived) {
        // Still archived in Postgres: archived again here, read back from there when asked.
        out(k);
        this.archived.add(k);
        this.woken.delete(k);
        this.folds.clear();
      } else if (!before.live) {
        out(k); // made by the block
      } else if (before.text === undefined) {
        this.logger.error(`"${key}" of "${this.name}" was written in a block that was not kept, and was never read or kept before it: left as it is in memory, for the backstop`);
      } else {
        const record = restoreInto(this.cache.get(k), JSON.parse(before.text) as V);
        if (!this.cache.has(k) || this.order.get(k) !== before.order) reorder = true;
        this.cache.set(k, record);
        this.order.set(k, before.order ?? this.nextOrder++);
        if (!this.db) this.setText.set(k, before.text);
        for (const index of this.indexes) index.note(k, record);
      }
    }
    if (reorder) {
      // A record deleted in the block (or deleted and written again) goes back to its place in the map's order.
      const entries = [...this.cache].sort((a, b) => (this.order.get(a[0]) ?? 0) - (this.order.get(b[0]) ?? 0));
      this.cache.clear();
      for (const [k, v] of entries) this.cache.set(k, v);
    }
    if (!this.db) this.flush(); // a file: written again as it was
  }

  /** `inTurns`: the backstop's own call — on Postgres a slice of the map within its budget; everything otherwise. */
  private flush(inTurns = false): void {
    if (!this.persist) return;
    if (this.db) return inTurns ? this.flushRowsInTurns() : this.flushRows();
    const serialized = this.serialize();
    if (serialized === this.lastSerialized) return; // nothing changed since the last write (backstop no-op)
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, this.sealed && sealing() ? this.serializeLocked() : serialized, 'utf8');
      renameSync(tmp, this.file); // atomic on a single filesystem — never a half-written file
      this.lastSerialized = serialized;
    } catch (err) {
      // Never let a persistence failure break the request path; the in-memory cache stays correct.
      this.logger.error(`Failed to persist "${this.name}" to ${this.file}: ${(err as Error).message}`);
    }
  }

  // --- files ---

  private load(): void {
    try {
      if (!existsSync(this.file)) return;
      const raw = readFileSync(this.file, 'utf8');
      if (!raw.trim()) return;
      const entries = JSON.parse(raw) as Array<[K, V]>;
      for (const [k, v] of entries) {
        const stored = v && typeof v === 'object' && 'sealed' in v ? JSON.stringify(v) : '';
        if (isSealedText(stored)) this.put(k, JSON.parse(openText(this.name, k, stored)) as V);
        else {
          this.put(k, v);
          if (this.sealed && sealing()) this.readable.add(k);
        }
      }
      this.logger.log(`Loaded ${this.cache.size} record(s) for "${this.name}" from ${this.file}`);
    } catch (err) {
      // Locked with another key is not a broken file: started empty, the next write would put an empty one over it.
      if (err instanceof SealError) throw err;
      // A corrupt snapshot must not crash boot. Log loudly and start empty — the operator decides.
      this.logger.error(`Could not read ${this.file} for "${this.name}"; starting empty. ${(err as Error).message}`);
    }
  }

  private serialize(): string {
    return JSON.stringify([...this.cache.entries()]);
  }

  /** The same, each record locked: what stands in the file of a map that is kept so. */
  private serializeLocked(): string {
    return `[${[...this.cache].filter(([, v]) => v !== undefined).map(([k, v]) => `[${JSON.stringify(k)},${sealText(this.name, k, JSON.stringify(v))}]`).join(',')}]`;
  }

  /** A record's text as this map keeps it: locked, or as it is. */
  private kept(key: string, text: string): string {
    return this.sealed && sealing() ? sealText(this.name, key, text) : text;
  }

  // --- Postgres ---

  private loadRows(): void {
    const rows = this.db!.query<{ key: K; value: string }>(`SELECT key, value::text AS value FROM glos_store WHERE collection = $1${this.shelf instanceof PostgresShelf ? ' AND archived_at IS NULL' : ''} ORDER BY seq`, [this.name]);
    for (const r of rows) {
      const text = openText(this.name, r.key, r.value);
      this.put(r.key, JSON.parse(text) as V);
      this.written.set(r.key, text);
      if (this.sealed && sealing() && text === r.value) this.readable.add(r.key);
    }
    if (this.readable.size) this.logger.log(`${this.readable.size} record(s) of "${this.name}" stand readable in Postgres: locked on the next turn`);
    if (rows.length || this.archived.size) this.logger.log(`Loaded ${rows.length} record(s) for "${this.name}" from Postgres${this.archived.size ? `; ${this.archived.size} archived` : ''}`);
    else this.moveFileIn();
  }

  /** The once-only move: a map with nothing in Postgres and a file on disk takes the file's records, in order. */
  private moveFileIn(): void {
    if (!existsSync(this.file)) return;
    this.load();
    if (this.cache.size === 0) return;
    this.writeRows([...this.cache.keys()], [], true);
    if (this.written.size !== this.cache.size) return; // not all were kept: the file stays where it is, and is tried again next start
    const moved = `${this.file}.moved-to-postgres`;
    renameSync(this.file, moved);
    this.logger.log(`Moved ${this.cache.size} record(s) of "${this.name}" from ${this.file} into Postgres; the file is kept as ${moved}`);
  }

  /** Write these records and remove those, together. Unwritten ones stay unwritten, and the backstop tries again. */
  private writeRows(changed: K[], removed: K[], all = false): void {
    if (!this.db) return;
    if (OPEN && !all) {
      // Inside a block: written with the block's other rows, in one transaction, when the outermost block ends.
      const part = this.partIn(OPEN);
      for (const k of changed) part.touched.add(k);
      for (const k of removed) {
        part.touched.add(k);
        part.removed.add(k);
      }
      return;
    }
    const texts = changed.filter((k) => this.cache.has(k)).map((k) => [k, JSON.stringify(this.cache.get(k))] as const);
    const writes = all ? texts : texts.filter(([k, text]) => this.written.get(k) !== text || this.readable.has(k));
    const gone = removed.filter((k) => this.written.has(k));
    if (!writes.length && !gone.length) return;
    try {
      this.db.transaction([...gone.map((k) => ({ sql: REMOVE, params: [this.name, k] })), ...writes.map(([k, text]) => ({ sql: UPSERT, params: [this.name, k, this.kept(k, text)] }))]);
      for (const k of gone) this.written.delete(k);
      for (const [k, text] of writes) {
        this.written.set(k, text);
        this.readable.delete(k);
      }
      // A record the backstop found changed in place is filed again under what it says now.
      if (this.indexes.length) for (const [k] of writes) for (const index of this.indexes) index.note(k, this.cache.get(k) as V);
    } catch (err) {
      // As with the files: the request stands, the record is kept in memory, and it is written when Postgres answers.
      this.logger.error(`Failed to persist "${this.name}" to Postgres: ${(err as Error).message}`);
    }
  }

  /** The backstop's turn on Postgres: the next slices of the map, and — once a round — every record gone. */
  private flushRowsInTurns(): void {
    this.round.turn(
      () => [...this.cache.keys()],
      (slice) => this.writeRows(slice, []),
      () => this.writeRows([], [...this.written.keys()].filter((k) => !this.cache.has(k))),
    );
  }

  /** Everything at once on Postgres: every record whose text has changed since it was written, and every one gone. */
  private flushRows(): void {
    this.writeRows([...this.cache.keys()], [...this.written.keys()].filter((k) => !this.cache.has(k)));
  }
}
