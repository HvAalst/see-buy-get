import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { randomBytes } from 'crypto';
import { PersistentMap, flushPersistentMaps, together } from './persistent-map';
import { SyncPostgres } from './sync-postgres';

/**
 * THE POSTGRES ENGINE, against a real Postgres. Run where one is given (CI starts one; on a laptop:
 *   docker run -d -p 127.0.0.1:55432:5432 -e POSTGRES_USER=glos -e POSTGRES_PASSWORD=glos-test -e POSTGRES_DB=glos postgres:16-alpine
 *   GLOS_TEST_DATABASE_URL=postgres://glos:glos-test@127.0.0.1:55432/glos npx jest persistent-map.postgres
 * ) and skipped where none is: the rest of the suite never needs a database.
 */
const URL = process.env.GLOS_TEST_DATABASE_URL;
const maybe = URL ? describe : describe.skip;

maybe('PersistentMap on Postgres', () => {
  const origWorker = process.env.JEST_WORKER_ID;
  let dir: string;
  let db: SyncPostgres;
  /** A collection name of this test's own, so runs and tests never see each other's rows. */
  const fresh = (what: string) => `test-${what}-${randomBytes(4).toString('hex')}`;
  const open = <V>(name: string, file?: string) => new PersistentMap<string, V>(name, { database: URL, file: file ?? join(dir, `${name}.json`) });
  const rowsOf = (name: string) => db.query<{ key: string; value: string }>('SELECT key, value::text AS value FROM glos_store WHERE collection = $1 ORDER BY seq', [name]);

  beforeAll(() => {
    db = new SyncPostgres(URL!);
  });
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'glos-pg-'));
    // Persistence is off under Jest by design; these tests are about persistence.
    delete process.env.JEST_WORKER_ID;
  });
  afterEach(() => {
    if (origWorker !== undefined) process.env.JEST_WORKER_ID = origWorker;
    rmSync(dir, { recursive: true, force: true });
  });
  afterAll(() => {
    db.query("DELETE FROM glos_store WHERE collection LIKE 'test-%'");
  });

  it('keeps a write before set() returns, and a second start reads it back', () => {
    const name = fresh('accounts');
    const first = open<{ balance: number }>(name);
    first.set('agent-1', { balance: 20 }).set('agent-2', { balance: 5 });
    // In Postgres already — no flush, no stop.
    expect(rowsOf(name).map((r) => [r.key, JSON.parse(r.value)])).toEqual([
      ['agent-1', { balance: 20 }],
      ['agent-2', { balance: 5 }],
    ]);
    const second = open<{ balance: number }>(name);
    expect([...second.entries()]).toEqual([...first.entries()]);
    first.stop();
    second.stop();
  });

  // 2026-12-31 — a record that names a person beside their account (record-seal.ts), on the real column and not a stand-in for it.
  it('a locked map: nothing of it is readable in the table, one that stood readable is locked by itself, and both read back exactly', async () => {
    const was = process.env.GLOS_SEAL_RECORDS;
    const name = fresh('locked');
    const hana = { name: 'Hana', payTo: 'NL91ABNA0417164300', z: 1, a: [0.1 + 0.2] };
    const sealed = () => new PersistentMap<string, typeof hana>(name, { database: URL, file: join(dir, `${name}.json`), sealed: true });
    try {
      process.env.GLOS_SEAL_RECORDS = 'off';
      const before = sealed();
      before.set('v1', hana);
      expect(rowsOf(name)[0].value).toContain('ABNA');
      before.stop();
      process.env.GLOS_SEAL_RECORDS = 'on';
      const first = sealed();
      first.set('v2', { ...hana, name: 'Abel' });
      for (let i = 0; i < 100 && /Hana|Abel|ABNA/.test(JSON.stringify(rowsOf(name))); i++) await new Promise((r) => setTimeout(r, 100));
      expect(JSON.stringify(rowsOf(name))).not.toMatch(/Hana|Abel|ABNA/);
      first.stop();
      process.env.GLOS_SEAL_RECORDS = 'off'; // the release before this one reads them as well
      const again = sealed();
      expect(JSON.stringify([...again.entries()])).toBe(JSON.stringify([['v1', hana], ['v2', { ...hana, name: 'Abel' }]]));
      again.stop();
    } finally {
      if (was === undefined) delete process.env.GLOS_SEAL_RECORDS;
      else process.env.GLOS_SEAL_RECORDS = was;
    }
  }, 20_000);

  it('reads back in the order a Map keeps: first written first, a re-set keeps its place, a deleted one comes back last', () => {
    const name = fresh('ledger');
    const m = open<number>(name);
    ['x', 'y', 'z'].forEach((k, i) => m.set(k, i));
    m.set('x', 10);
    m.delete('y');
    m.set('y', 11);
    expect([...open<number>(name).entries()]).toEqual([...m.entries()]);
    expect([...m.keys()]).toEqual(['x', 'z', 'y']);
    m.stop();
  });

  it('reads a record back as the exact text it was written — key order and all, because signed documents are hashed', () => {
    const name = fresh('notes');
    const value = { z: 1, a: { y: [3, 2, 1], b: 'x' }, n: 0.1 + 0.2 };
    const m = open<typeof value>(name);
    m.set('note-1', value);
    expect(rowsOf(name)[0].value).toBe(JSON.stringify(value));
    expect(JSON.stringify(open<typeof value>(name).get('note-1'))).toBe(JSON.stringify(value));
    m.stop();
  });

  it('writes a value changed in place on the backstop, and when the server is told to stop', () => {
    const name = fresh('parcels');
    const m = open<{ status: string }>(name);
    m.set('p1', { status: 'At_PUDO' });
    (m.get('p1') as { status: string }).status = 'On_Bus'; // in place, no set()
    expect(JSON.parse(rowsOf(name)[0].value)).toEqual({ status: 'At_PUDO' });
    flushPersistentMaps();
    expect(JSON.parse(rowsOf(name)[0].value)).toEqual({ status: 'On_Bus' });
    m.stop();
    // Stopped, it is left alone.
    (m.get('p1') as { status: string }).status = 'Delivered';
    flushPersistentMaps();
    expect(JSON.parse(rowsOf(name)[0].value)).toEqual({ status: 'On_Bus' });
  });

  // 2026-11-29 — the backstop goes through a big map in slices: a record changed in place is kept within one round.
  it('keeps a value changed in place within one round of the backstop, a slice at a turn', () => {
    const name = fresh('round');
    const m = open<{ n: number }>(name);
    m.setMany(Array.from({ length: 1200 }, (_, i) => [`k${i}`, { n: i }] as const));
    (m.get('k1100') as { n: number }).n = -1; // in place, no set()
    const turn = () => (m as unknown as { flush(inTurns: boolean): void }).flush(true);
    const kept = () => JSON.parse(rowsOf(name).find((r) => r.key === 'k1100')!.value).n;
    for (let i = 0; i < 4 && kept() !== -1; i++) turn();
    expect(kept()).toBe(-1);
    m.stop();
  });

  it('keeps several values written together before setMany() returns', () => {
    const name = fresh('batch');
    const m = open<{ n: number }>(name);
    m.set('a', { n: 1 });
    m.setMany([['b', { n: 2 }], ['a', { n: 9 }]]);
    expect(rowsOf(name).map((r) => [r.key, JSON.parse(r.value)])).toEqual([
      ['a', { n: 9 }],
      ['b', { n: 2 }],
    ]);
    m.stop();
  });

  it('writes only what changed', () => {
    const name = fresh('many');
    const m = open<{ n: number }>(name);
    m.set('a', { n: 1 }).set('b', { n: 2 });
    const before = db.query<{ key: string; seq: string; updated_at: string }>('SELECT key, seq::text, updated_at::text FROM glos_store WHERE collection = $1 ORDER BY seq', [name]);
    (m.get('b') as { n: number }).n = 3;
    m.touch();
    const after = db.query<{ key: string; seq: string; updated_at: string }>('SELECT key, seq::text, updated_at::text FROM glos_store WHERE collection = $1 ORDER BY seq', [name]);
    expect(after[0]).toEqual(before[0]); // a: not written again
    expect(after[1].updated_at).not.toBe(before[1].updated_at); // b: written
    m.stop();
  });

  it('keeps maps apart, removes what is deleted or cleared, and writes nothing for an ephemeral one', () => {
    const one = fresh('one');
    const two = fresh('two');
    const a = open<number>(one);
    const b = open<number>(two);
    a.set('k', 1);
    b.set('k', 2);
    expect(open<number>(one).get('k')).toBe(1);
    expect(open<number>(two).get('k')).toBe(2);
    a.delete('k');
    expect(rowsOf(one)).toEqual([]);
    b.set('l', 3);
    b.clear();
    expect(rowsOf(two)).toEqual([]);
    const eph = fresh('eph');
    new PersistentMap<string, number>(eph, { database: URL, ephemeral: true }).set('k', 1);
    expect(rowsOf(eph)).toEqual([]);
    a.stop();
    b.stop();
  });

  it('moves a map’s file in once, in order, and keeps the file under a name that says so', () => {
    const name = fresh('moved');
    const file = join(dir, `${name}.json`);
    writeFileSync(file, JSON.stringify([['w1', { balance: 7 }], ['w2', { balance: 9 }]]), 'utf8');
    const m = open<{ balance: number }>(name, file);
    expect([...m.entries()]).toEqual([['w1', { balance: 7 }], ['w2', { balance: 9 }]]);
    expect(rowsOf(name).map((r) => r.key)).toEqual(['w1', 'w2']);
    expect(existsSync(file)).toBe(false);
    expect(JSON.parse(readFileSync(`${file}.moved-to-postgres`, 'utf8'))).toHaveLength(2);
    // A file that turns up again later is not copied over what Postgres holds.
    writeFileSync(file, JSON.stringify([['w1', { balance: 0 }]]), 'utf8');
    expect(open<{ balance: number }>(name, file).get('w1')).toEqual({ balance: 7 });
    m.stop();
  });

  it('archives a finished record: kept in its row, not loaded on the next start, found by its key and under its index, and never deleted', () => {
    type P = { id: string; shop: string; doneAt?: number; note?: string };
    const name = fresh('archive');
    const NOW = Date.parse('2026-11-29T12:00:00Z');
    const AGE = 60 * 86_400_000;
    const make = () => {
      const m = open<P>(name);
      const ofShop = m.indexBy('shop', (p) => p.shop);
      m.archiveWhen((p) => p.doneAt);
      return { m, ofShop };
    };
    const { m, ofShop } = make();
    for (let i = 1; i <= 5; i++) m.set(`p${i}`, { id: `p${i}`, shop: i === 3 ? 'B' : 'A', doneAt: i <= 4 ? NOW - 100 * 86_400_000 : undefined });
    const text = rowsOf(name).find((r) => r.key === 'p1')!.value;
    expect(m.archiveNow(NOW, AGE)).toBe(4);
    expect([...m.keys()]).toEqual(['p5']);
    // Every row is still there, byte for byte; four are marked, with what they are filed under.
    expect(rowsOf(name)).toHaveLength(5);
    expect(rowsOf(name).find((r) => r.key === 'p1')!.value).toBe(text);
    const marked = db.query<{ key: string; tags: string[] }>('SELECT key, tags FROM glos_store WHERE collection = $1 AND archived_at IS NOT NULL ORDER BY seq', [name]);
    expect(marked.map((r) => [r.key, r.tags])).toEqual([['p1', ['shop:A']], ['p2', ['shop:A']], ['p3', ['shop:B']], ['p4', ['shop:A']]]);
    // The backstop and a stop leave the archived rows alone.
    flushPersistentMaps();
    m.stop();
    expect(rowsOf(name)).toHaveLength(5);

    // A second start loads only what is not archived, and still finds the rest.
    const again = make();
    expect([...again.m.keys()]).toEqual(['p5']);
    expect(again.m.archivedSize).toBe(4);
    expect(again.m.has('p2')).toBe(true);
    expect(JSON.stringify(again.m.get('p1'))).toBe(text);
    const page = again.ofShop.older('A', 2);
    expect(page.records.map((p) => p.id)).toEqual(['p4', 'p2']);
    expect(again.ofShop.older('A', 2, page.next).records.map((p) => p.id)).toEqual(['p1']);
    expect(again.ofShop.all('A').map((p) => p.id)).toEqual(['p1', 'p2', 'p4', 'p5']);
    expect(again.ofShop.archivedFold('count', 'B', (r) => r.length)).toBe(1);
    expect(again.m.archivedFold('ids', (r) => r.map((p) => p.id))).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(again.m.archivedCopies()).toHaveLength(4);

    // Changed in place, it is a live record again — in Postgres too — and comes back on the next start.
    again.m.get('p3')!.note = 'changed';
    again.m.touch();
    expect([...again.m.keys()]).toEqual(['p5', 'p3']);
    expect(db.query('SELECT key FROM glos_store WHERE collection = $1 AND archived_at IS NOT NULL', [name])).toHaveLength(3);
    expect(JSON.parse(rowsOf(name).find((r) => r.key === 'p3')!.value).note).toBe('changed');
    // Set again, the same.
    again.m.set('p2', { ...again.m.get('p2')!, note: 'set' });
    expect(again.m.archivedSize).toBe(2);
    // Deleted, an archived record is gone for good.
    expect(again.m.delete('p4')).toBe(true);
    expect(rowsOf(name).map((r) => r.key).sort()).toEqual(['p1', 'p2', 'p3', 'p5']);
    again.m.stop();
    const third = make();
    expect([...third.m.keys()].sort()).toEqual(['p2', 'p3', 'p5']);
    expect(third.m.get('p1')?.id).toBe('p1');
    third.m.stop();
  });

  // 2026-12-09 — several maps, one write (weakness B2).
  it('keeps the records of two maps written together in one transaction: both, in the map’s order', () => {
    const bagsName = fresh('bags');
    const parcelsName = fresh('parcels');
    const bags = open<{ parcels: string[] }>(bagsName);
    const parcels = open<{ bag?: string }>(parcelsName);
    together(() => {
      bags.set('b1', { parcels: ['p1'] });
      parcels.set('p1', { bag: 'b1' });
      expect(rowsOf(bagsName)).toEqual([]); // nothing in Postgres while the block is open
    });
    expect(rowsOf(bagsName).map((r) => [r.key, JSON.parse(r.value)])).toEqual([['b1', { parcels: ['p1'] }]]);
    expect(rowsOf(parcelsName).map((r) => [r.key, JSON.parse(r.value)])).toEqual([['p1', { bag: 'b1' }]]);
    bags.stop();
    parcels.stop();
  });

  it('keeps neither when the commit fails, and memory is as Postgres holds it', () => {
    const bagsName = fresh('bags');
    const parcelsName = fresh('parcels');
    const bags = open<{ parcels: string[] }>(bagsName);
    const parcels = open<{ bag?: string }>(parcelsName);
    bags.set('b1', { parcels: [] });
    // A key Postgres cannot keep (text holds no NUL): the whole transaction is refused at the commit.
    expect(() =>
      together(() => {
        bags.set('b1', { parcels: ['p1'] });
        parcels.set('p1', { bag: 'b1' });
        parcels.set('bad\u0000key', {});
      }),
    ).toThrow(/could not be kept/);
    expect(rowsOf(bagsName).map((r) => JSON.parse(r.value))).toEqual([{ parcels: [] }]);
    expect(rowsOf(parcelsName)).toEqual([]);
    expect(bags.get('b1')).toEqual({ parcels: [] });
    expect(parcels.has('p1')).toBe(false);
    // A second start reads the same.
    expect([...open<{ parcels: string[] }>(bagsName).entries()]).toEqual([['b1', { parcels: [] }]]);
    bags.stop();
    parcels.stop();
  });

  it('refuses to start when Postgres cannot be reached, rather than start empty', () => {
    expect(() => new PersistentMap('anything', { database: 'postgres://glos:wrong@127.0.0.1:1/glos' })).toThrow(/does not start on an empty store/);
  });
});
