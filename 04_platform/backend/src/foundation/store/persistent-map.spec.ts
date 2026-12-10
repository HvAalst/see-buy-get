import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { MemoryShelf, PersistentMap, SliceRound, afterKept, allOrNothing, apart, archiveAgeMs, armedForTests, failNextCommitForTests, flushPersistentMaps, ifNotKept, inBlock, together, watchTogetherForTests, type StoreClient } from './persistent-map';
import type { SqlStatement } from './sync-postgres';

/**
 * These tests must exercise REAL disk (the whole point of the class), but the global Jest guard
 * disables persistence for every PersistentMap by default. We opt back in per-instance by passing an
 * explicit `file`, which forces the durable path regardless of JEST_WORKER_ID... except the guard is
 * process-wide. So instead we drive load()/flush() through an explicit temp file and assert the file
 * round-trips. To force persistence on under Jest, we set GLOS_PERSIST via the ephemeral:false path is
 * not enough — so we test the disk round-trip by constructing two maps over the same file.
 */
describe('PersistentMap', () => {
  let dir: string;
  const origWorker = process.env.JEST_WORKER_ID;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'glos-pm-'));
    // Persistence is disabled under Jest by design; lift the guard for these disk tests only.
    delete process.env.JEST_WORKER_ID;
  });
  afterEach(() => {
    if (origWorker !== undefined) process.env.JEST_WORKER_ID = origWorker;
    rmSync(dir, { recursive: true, force: true });
  });

  it('behaves like a Map in memory', () => {
    const m = new PersistentMap<string, number>('t', { file: join(dir, 't.json') });
    m.set('a', 1).set('b', 2);
    expect(m.get('a')).toBe(1);
    expect(m.has('b')).toBe(true);
    expect(m.size).toBe(2);
    expect([...m.keys()]).toEqual(['a', 'b']);
    expect([...m.values()]).toEqual([1, 2]);
    m.delete('a');
    expect(m.has('a')).toBe(false);
    expect(m.size).toBe(1);
  });

  it('writes several values at once, and a second instance reads them all back', () => {
    const file = join(dir, 'many.json');
    const first = new PersistentMap<string, number>('many', { file });
    first.set('a', 1);
    first.setMany([['b', 2], ['c', 3], ['a', 9]]);
    expect([...first.entries()]).toEqual([['a', 9], ['b', 2], ['c', 3]]);
    const second = new PersistentMap<string, number>('many', { file });
    expect([...second.entries()]).toEqual([['a', 9], ['b', 2], ['c', 3]]);
  });

  it('survives a "restart" — a second instance over the same file reloads the data', () => {
    const file = join(dir, 'accounts.json');
    const first = new PersistentMap<string, { balance: number }>('accounts', { file });
    first.set('agent-1', { balance: 20 });
    first.set('agent-2', { balance: 5 });
    expect(existsSync(file)).toBe(true);

    // New process would construct a fresh instance; it loads from disk.
    const second = new PersistentMap<string, { balance: number }>('accounts', { file });
    expect(second.size).toBe(2);
    expect(second.get('agent-1')).toEqual({ balance: 20 });
    expect(second.get('agent-2')).toEqual({ balance: 5 });
  });

  it('2026-12-09 — on files too, an act whose write is not kept is put back, and its file written again as it was', () => {
    const file = join(dir, 'acts.json');
    const m = new PersistentMap<string, { n: number }>('acts', { file });
    m.set('a', { n: 1 });
    const was = readFileSync(file, 'utf8');
    failNextCommitForTests();
    expect(() =>
      together(() => {
        const a = m.get('a')!;
        a.n = 2;
        m.set('a', a);
        m.set('b', { n: 3 });
      }),
    ).toThrow(/could not be kept/);
    expect([...m.entries()]).toEqual([['a', { n: 1 }]]);
    expect(readFileSync(file, 'utf8')).toBe(was);
    expect([...new PersistentMap<string, { n: number }>('acts', { file }).entries()]).toEqual([['a', { n: 1 }]]);
    m.stop();
  });

  it('persists in-place mutations when the caller re-sets the value', () => {
    const file = join(dir, 'w.json');
    const first = new PersistentMap<string, { balances: Record<string, number> }>('w', { file });
    const w = { balances: { USD: 0 } };
    first.set('did', w);
    w.balances.USD += 20; // in-place, like wallet.credit()
    first.set('did', w); // the save() discipline
    expect(new PersistentMap('w', { file }).get('did')).toEqual({ balances: { USD: 20 } });
  });

  it('preserves insertion order (the ledger relies on it)', () => {
    const file = join(dir, 'led.json');
    const m = new PersistentMap<string, number>('led', { file });
    ['x', 'y', 'z'].forEach((k, i) => m.set(k, i));
    expect([...new PersistentMap<string, number>('led', { file }).values()]).toEqual([0, 1, 2]);
  });

  it('starts empty (not crash) on a corrupt snapshot', () => {
    const file = join(dir, 'bad.json');
    writeFileSync(file, '{ this is not json', 'utf8');
    const m = new PersistentMap<string, number>('bad', { file });
    expect(m.size).toBe(0);
    m.set('a', 1); // and remains usable, overwriting the corrupt file
    expect(new PersistentMap<string, number>('bad', { file }).get('a')).toBe(1);
  });

  it('touches nothing on disk when ephemeral', () => {
    const file = join(dir, 'eph.json');
    const m = new PersistentMap<string, number>('eph', { file, ephemeral: true });
    m.set('a', 1);
    expect(existsSync(file)).toBe(false);
  });

  it('writes a value changed in place when the server is told to stop, without waiting for the backstop', () => {
    const file = join(dir, 'stop.json');
    const m = new PersistentMap<string, { status: string }>('stop', { file });
    m.set('p1', { status: 'At_PUDO' });
    (m.get('p1') as { status: string }).status = 'Collected'; // in place, no set(): only the backstop would write it

    // What a process that simply died would have left behind.
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual([['p1', { status: 'At_PUDO' }]]);
    flushPersistentMaps();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual([['p1', { status: 'Collected' }]]);
    m.stop();
  });

  it('leaves a map alone once it has been stopped', () => {
    const file = join(dir, 'stopped.json');
    const m = new PersistentMap<string, { n: number }>('stopped', { file });
    m.set('a', { n: 1 });
    m.stop();
    (m.get('a') as { n: number }).n = 2;
    flushPersistentMaps();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual([['a', { n: 1 }]]);
  });

  it('is what the server does on SIGTERM, which is how a deploy stops it', () => {
    const main = readFileSync(join(__dirname, '..', '..', 'main.ts'), 'utf8');
    expect(main).toContain("process.once('SIGTERM'");
    expect(main).toContain('flushPersistentMaps();');
  });
});

/*
 * 2026-11-29 — LOOKUPS BY INDEX (the owner: "access data in a way that remains rapidly and flexible scalable";
 * 05_engineering/scaling_plan.md, step 1): the records that say a value, found without reading the others — the same
 * records, in the same order, as a full read; and a record changed in place and never set() is said, not served short.
 */
describe('a lookup kept beside a map', () => {
  type Parcel = { id: string; from?: string; to?: string; status: string };
  const make = () => {
    const map = new PersistentMap<string, Parcel>('idx', { ephemeral: true });
    map.set('p1', { id: 'p1', from: 'shopA', to: 'shopB', status: 'new' });
    map.set('p2', { id: 'p2', from: 'shopB', to: 'shopA', status: 'new' });
    const ofShop = map.indexBy('shop', (p) => [p.from, p.to]);
    map.set('p3', { id: 'p3', from: 'shopC', to: 'shopA', status: 'new' });
    map.set('p4', { id: 'p4', from: 'shopC', status: 'new' });
    return { map, ofShop };
  };

  it('gives the records a full read gives, in the map’s own order — those there before it was made, and after', () => {
    const { ofShop } = make();
    expect(ofShop.of('shopA').map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    expect(ofShop.of('shopC').map((p) => p.id)).toEqual(['p3', 'p4']);
    expect(ofShop.of('nobody')).toEqual([]);
    expect(ofShop.of(undefined)).toEqual([]);
    expect(ofShop.one('shopB')?.id).toBe('p1');
  });

  it('follows a record that is set again, deleted, written with others, or cleared', () => {
    const { map, ofShop } = make();
    map.set('p1', { id: 'p1', from: 'shopD', to: 'shopB', status: 'moved' });
    expect(ofShop.of('shopA').map((p) => p.id)).toEqual(['p2', 'p3']);
    expect(ofShop.of('shopD').map((p) => p.id)).toEqual(['p1']);
    map.delete('p2');
    expect(ofShop.of('shopA').map((p) => p.id)).toEqual(['p3']);
    // Deleted and set again goes to the end of the map, and of the lookup.
    map.set('p2', { id: 'p2', from: 'shopA', status: 'back' });
    expect(ofShop.of('shopA').map((p) => p.id)).toEqual(['p3', 'p2']);
    map.setMany([['p5', { id: 'p5', to: 'shopA', status: 'new' }], ['p3', { id: 'p3', from: 'shopC', status: 'new' }]]);
    expect(ofShop.of('shopA').map((p) => p.id)).toEqual(['p2', 'p5']);
    map.clear();
    expect(ofShop.of('shopA')).toEqual([]);
  });

  it('says so when a record was changed in place and never set — under the tests, never a short answer', () => {
    const { map, ofShop } = make();
    map.get('p4')!.to = 'shopA';
    expect(() => ofShop.of('shopA')).toThrow(/Index "shop" of "idx" gave 3 record\(s\) for "shopA" where a full read gives 4.*set\(\) it after changing it/);
    map.set('p4', map.get('p4')!);
    expect(ofShop.of('shopA').map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
    // One that left in place is left out at once, and filed again.
    map.get('p1')!.from = 'shopZ';
    expect(ofShop.of('shopA').map((p) => p.id)).toEqual(['p2', 'p3', 'p4']);
    expect(ofShop.of('shopZ').map((p) => p.id)).toEqual(['p1']);
  });

  it('is what the parcels of a shop and the loads of a driver are read by', () => {
    const parcels = readFileSync(join(__dirname, '..', '..', 'modules', 'pudo', 'parcel.service.ts'), 'utf8');
    expect(parcels).toContain('filter.agentDid ? this.parcelsOfAgent.of(filter.agentDid)');
    expect(parcels).toContain('this.parcelByTracking.one(trackingKey)');
    const loads = readFileSync(join(__dirname, '..', '..', 'modules', 'pudo', 'dispatch.service.ts'), 'utf8');
    expect(loads).not.toContain('[...this.freights.values()].filter((f) => f.claimedBy === driverDid');
  });
});

/*
 * 2026-11-29 — THE BACKSTOP NEVER HOLDS THE SERVER (05_engineering/scaling_plan.md, limit C): a big map is gone through a
 * slice at a time within a budget, round after round — every key once a round, none skipped, and one slice at least a turn.
 */
describe('the backstop’s round through a map', () => {
  const keys = Array.from({ length: 2300 }, (_, i) => `k${i}`);

  it('goes through a small map whole in one turn, as it always did', () => {
    const round = new SliceRound<string>();
    const seen: string[] = [];
    let rounds = 0;
    round.turn(() => keys.slice(0, 300), (s) => seen.push(...s), () => rounds++, 40, () => 0);
    expect(seen).toEqual(keys.slice(0, 300));
    expect(rounds).toBe(1);
    expect(round.left).toBe(0);
  });

  it('stops when its budget is spent and takes up where it left off: every key once a round, in order', () => {
    const round = new SliceRound<string>();
    const seen: string[] = [];
    let rounds = 0;
    let clock = 0;
    // Each slice looked at costs 30 ms against a budget of 40: two slices a turn.
    const turn = () => round.turn(() => [...keys], (s) => (seen.push(...s), (clock += 30)), () => rounds++, 40, () => clock, 500);
    turn();
    expect(seen).toHaveLength(1000);
    expect(rounds).toBe(0);
    expect(round.left).toBe(1300);
    turn();
    turn();
    expect(seen).toEqual(keys);
    expect(rounds).toBe(1);
    // The next round starts from the map as it is then.
    turn();
    expect(seen).toHaveLength(2300 + 1000);
    expect(seen.slice(2300, 2302)).toEqual(['k0', 'k1']);
  });

  it('always looks at one slice, even with no budget at all — it cannot stand still', () => {
    const round = new SliceRound<string>();
    const seen: string[] = [];
    round.turn(() => [...keys], (s) => seen.push(...s), () => undefined, 0, () => 0, 500);
    expect(seen).toHaveLength(500);
  });

  it('is what the timer runs on Postgres, while touch, stop and a server told to stop go through everything', () => {
    const src = readFileSync(join(__dirname, 'persistent-map.ts'), 'utf8');
    expect(src).toMatch(/this\.timer = setInterval\(\(\) => \{\s*this\.flush\(true\);/);
    expect(src).toMatch(/touch\(\): void \{\s*if \(this\.woken\.size\) this\.settleWoken\(\);\s*this\.flush\(\);/);
    expect(src).toMatch(/LIVE\.delete\(this\);\s*if \(this\.woken\.size\) this\.settleWoken\(\);\s*this\.flush\(\);/);
  });
});

/**
 * 2026-11-29 — FINISHED RECORDS OUT OF MEMORY (the owner: "60 days is fine"; scaling_plan.md, step 3). Against a shelf
 * in memory: the same map, the same rules, with Postgres only where the rows rest (persistent-map.postgres.spec.ts).
 */
describe('finished records archived', () => {
  // These are about what is in memory and when: the suite-wide mode that archives at once (archivingEagerly) is off here.
  const origEager = process.env.GLOS_ARCHIVE_EAGER;
  beforeAll(() => delete process.env.GLOS_ARCHIVE_EAGER);
  afterAll(() => {
    if (origEager !== undefined) process.env.GLOS_ARCHIVE_EAGER = origEager;
  });
  type Parcel = { id: string; shop: string; status: string; doneAt?: number; note?: string };
  const DAY = 86_400_000;
  const NOW = Date.parse('2026-11-29T12:00:00Z');
  const AGE = 60 * DAY;
  const origDays = process.env.GLOS_ARCHIVE_DAYS;
  afterEach(() => {
    if (origDays === undefined) delete process.env.GLOS_ARCHIVE_DAYS;
    else process.env.GLOS_ARCHIVE_DAYS = origDays;
  });

  function made(shelf = new MemoryShelf()) {
    const map = new PersistentMap<string, Parcel>('parcels', { ephemeral: true, shelf });
    const ofShop = map.indexBy('shop', (p) => p.shop);
    map.archiveWhen((p) => (p.status === 'Delivered' ? p.doneAt : undefined));
    map.set('old', { id: 'old', shop: 'A', status: 'Delivered', doneAt: NOW - 61 * DAY });
    map.set('open', { id: 'open', shop: 'A', status: 'At_PUDO' });
    map.set('new', { id: 'new', shop: 'A', status: 'Delivered', doneAt: NOW - 59 * DAY });
    map.set('older', { id: 'older', shop: 'B', status: 'Delivered', doneAt: NOW - 400 * DAY });
    return { map, ofShop, shelf };
  }

  it('archives what has been done for the age, and nothing else: not the unfinished, not the newly done', () => {
    const { map, ofShop, shelf } = made();
    expect(map.archiveNow(NOW, AGE)).toBe(2);
    expect([...map.keys()]).toEqual(['open', 'new']);
    expect(map.size).toBe(2);
    expect(map.archivedSize).toBe(2);
    expect(ofShop.of('A').map((p) => p.id)).toEqual(['open', 'new']);
    expect([...shelf.rows.keys()].sort()).toEqual(['old', 'older']);
    // A second go finds nothing more.
    expect(map.archiveNow(NOW, AGE)).toBe(0);
  });

  it('is 60 days unless the server is told otherwise, and nothing at all when told off', () => {
    delete process.env.GLOS_ARCHIVE_DAYS;
    expect(archiveAgeMs()).toBe(60 * DAY);
    process.env.GLOS_ARCHIVE_DAYS = '90';
    expect(archiveAgeMs()).toBe(90 * DAY);
    process.env.GLOS_ARCHIVE_DAYS = 'off';
    expect(archiveAgeMs()).toBe(0);
    const { map } = made();
    expect(map.archiveNow(NOW)).toBe(0);
    expect(map.size).toBe(4);
  });

  it('still finds an archived record by its key, exactly as it was, and says it is there', () => {
    const { map } = made();
    const before = JSON.stringify(map.get('old'));
    map.archiveNow(NOW, AGE);
    expect(map.has('old')).toBe(true);
    expect(JSON.stringify(map.get('old'))).toBe(before);
    expect(map.get('nobody')).toBeUndefined();
    expect(map.has('nobody')).toBe(false);
  });

  it('a second start loads none of the archived, knows their keys, and reads one when asked', () => {
    const { map, shelf } = made();
    map.archiveNow(NOW, AGE);
    const again = new PersistentMap<string, Parcel>('parcels', { ephemeral: true, shelf });
    expect(again.size).toBe(0); // (a map under the tests keeps nothing live between starts; the archived are on the shelf)
    expect(again.archivedSize).toBe(2);
    expect(again.get('older')?.shop).toBe('B');
  });

  it('brings a record back as a live one when it is set again', () => {
    const { map, ofShop, shelf } = made();
    map.archiveNow(NOW, AGE);
    const old = map.get('old')!;
    map.set('old', { ...old, status: 'Disputed' });
    expect(map.archivedSize).toBe(1);
    expect(shelf.rows.has('old')).toBe(false);
    expect(ofShop.of('A').map((p) => p.id)).toEqual(['open', 'new', 'old']);
    // Disputed is not done: it stays.
    expect(map.archiveNow(NOW, AGE)).toBe(0);
  });

  it('brings a record back when it was changed in place — nobody has to know where it was', () => {
    const { map, ofShop } = made();
    map.archiveNow(NOW, AGE);
    map.get('old')!.status = 'Disputed'; // in place, no set()
    map.touch();
    expect(map.archivedSize).toBe(1);
    expect(ofShop.of('A').map((p) => p.id)).toEqual(['open', 'new', 'old']);
    expect(map.get('old')!.status).toBe('Disputed');
  });

  it('sees a change by a hand that was holding the record when it was archived', () => {
    const { map } = made();
    const held = map.get('old')!;
    map.archiveNow(NOW, AGE);
    held.note = 'changed after it was archived';
    map.touch();
    expect([...map.keys()]).toContain('old');
    expect(map.get('old')!.note).toBe('changed after it was archived');
  });

  it('archives it again once it has been done for the age again', () => {
    const { map } = made();
    map.archiveNow(NOW, AGE);
    map.set('old', { ...map.get('old')!, note: 'looked at' });
    expect([...map.keys()]).toContain('old');
    expect(map.archiveNow(NOW + 20 * 60_000, AGE)).toBe(1);
    expect([...map.keys()]).not.toContain('old');
    expect(map.get('old')!.note).toBe('looked at');
  });

  it('gives the archived under a value a page at a time, the newest first, and everything in the order it was made', () => {
    const shelf = new MemoryShelf();
    const map = new PersistentMap<string, Parcel>('parcels', { ephemeral: true, shelf });
    const ofShop = map.indexBy('shop', (p) => p.shop);
    map.archiveWhen((p) => p.doneAt);
    for (let i = 1; i <= 7; i++) map.set(`p${i}`, { id: `p${i}`, shop: i === 4 ? 'B' : 'A', status: 'Delivered', doneAt: i <= 5 ? NOW - 100 * DAY : undefined });
    expect(map.archiveNow(NOW, AGE)).toBe(5);
    const first = ofShop.older('A', 3);
    expect(first.records.map((p) => p.id)).toEqual(['p5', 'p3', 'p2']);
    const second = ofShop.older('A', 3, first.next);
    expect(second.records.map((p) => p.id)).toEqual(['p1']);
    expect(second.next).toBeUndefined();
    expect(ofShop.all('A').map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p5', 'p6', 'p7']);
    expect(ofShop.all('B').map((p) => p.id)).toEqual(['p4']);
    expect(ofShop.all('nobody')).toEqual([]);
    // A record read that way and changed is a live record again, like any other.
    ofShop.all('B')[0].note = 'erased';
    map.touch();
    expect(ofShop.of('B').map((p) => p.note)).toEqual(['erased']);
  });

  it('keeps a summary of the archived part, and works it out again only when that part changes', () => {
    const { map, ofShop } = made();
    let reads = 0;
    const count = (shop: string) => ofShop.archivedFold('count', shop, (records) => (reads++, records.length));
    expect(count('A')).toBe(0); // nothing archived yet: nothing kept, nothing read
    map.archiveNow(NOW, AGE);
    reads = 0;
    expect([count('A'), count('A'), count('B')]).toEqual([1, 1, 1]);
    expect(reads).toBe(2);
    // More archived under A: A is worked out again, B is not.
    map.archiveNow(NOW + 5 * DAY, AGE);
    expect([count('A'), count('B')]).toEqual([2, 1]);
    expect(reads).toBe(3);
    // One brought back: everything is worked out again.
    map.set('older', { ...map.get('older')!, note: 'x' });
    expect([count('A'), count('B')]).toEqual([2, 0]);
    // The whole archive, for a report.
    expect(map.archivedFold('ids', (records) => records.map((p) => p.id))).toEqual(['old', 'new']);
  });

  it('removes an archived record for good when it is deleted, and all of them when the map is cleared', () => {
    const { map, shelf } = made();
    map.archiveNow(NOW, AGE);
    expect(map.delete('old')).toBe(true);
    expect(map.has('old')).toBe(false);
    expect(shelf.rows.has('old')).toBe(false);
    map.clear();
    expect(map.archivedSize).toBe(0);
    expect(shelf.rows.size).toBe(0);
  });

  it('leaves everything live when the shelf cannot be reached, and tries again', () => {
    const { map, shelf } = made();
    shelf.down = true;
    expect(map.archiveNow(NOW, AGE)).toBe(0);
    expect(map.size).toBe(4);
    shelf.down = false;
    expect(map.archiveNow(NOW, AGE)).toBe(2);
  });

  it('never calls an archived record missing because the shelf cannot be reached: it says so', () => {
    const { map, shelf } = made();
    map.archiveNow(NOW, AGE);
    const fresh = new PersistentMap<string, Parcel>('parcels', { ephemeral: true, shelf });
    shelf.down = true;
    expect(() => fresh.get('old')).toThrow(/cannot be reached/);
    // And a map does not start without knowing which of its records are archived.
    expect(() => new PersistentMap<string, Parcel>('parcels', { ephemeral: true, shelf })).toThrow(/could not be read/);
  });

  it('keeps a write to an archived record while the shelf is away, and brings it back when the shelf answers', () => {
    const { map, shelf } = made();
    map.archiveNow(NOW, AGE);
    const old = map.get('old')!;
    shelf.down = true;
    map.set('old', { ...old, note: 'written while away' });
    expect(map.get('old')!.note).toBe('written while away');
    shelf.down = false;
    map.touch();
    expect([...map.keys()]).toContain('old');
    expect(map.get('old')!.note).toBe('written while away');
    expect(shelf.rows.has('old')).toBe(false);
  });

  it('archives nothing on a map that never said when a record is done, and nothing without a shelf', () => {
    const plain = new PersistentMap<string, Parcel>('plain', { ephemeral: true, shelf: new MemoryShelf() });
    plain.set('a', { id: 'a', shop: 'A', status: 'Delivered', doneAt: 0 });
    expect(plain.archiveNow(NOW, AGE)).toBe(0);
    const noShelf = new PersistentMap<string, Parcel>('none', { ephemeral: true });
    noShelf.archiveWhen((p) => p.doneAt);
    noShelf.set('a', { id: 'a', shop: 'A', status: 'Delivered', doneAt: 0 });
    expect(noShelf.archiveNow(NOW, AGE)).toBe(0);
    expect(noShelf.get('a')).toBeDefined();
  });
});

/**
 * 2026-12-09 — SEVERAL MAPS, ONE WRITE (weakness B2). Against a stand-in for the Postgres connection that says what it was asked
 * — BEGIN, each row, COMMIT or ROLLBACK — and keeps only what was committed: what Postgres would hold. (Against a real Postgres:
 * persistent-map.postgres.spec.ts, where one is given.)
 */
describe('several maps written together', () => {
  type Bag = { parcels: string[] };
  type Parcel = { bag?: string; note?: string };

  /** The stand-in: one transaction is one call; it fails when told to, and then keeps nothing of it. */
  class StandIn implements StoreClient {
    readonly log: string[] = [];
    /** What it holds: `<collection>/<key>` → text, in the order first written. */
    readonly rows = new Map<string, string>();
    failNext = false;
    query<T>(sql: string, params: unknown[] = []): T[] {
      if (!sql.startsWith('SELECT key, value')) return [];
      const prefix = `${String(params[0])}/`;
      return [...this.rows].filter(([k]) => k.startsWith(prefix)).map(([k, value]) => ({ key: k.slice(prefix.length), value }) as T);
    }
    transaction(statements: SqlStatement[]): void {
      this.log.push('BEGIN');
      const after = new Map(this.rows);
      for (const s of statements) {
        const [collection, key, text] = s.params as [string, string | string[], string];
        const keys = Array.isArray(key) ? key : [key];
        if (s.sql.startsWith('INSERT')) {
          this.log.push(`write ${collection}/${keys[0]}`);
          after.set(`${collection}/${keys[0]}`, text);
        } else if (s.sql.startsWith('DELETE')) {
          this.log.push(`remove ${collection}/${keys.join(',')}`);
          for (const k of keys) after.delete(`${collection}/${k}`);
        } else this.log.push(`other ${collection}/${keys.join(',')}`);
      }
      if (this.failNext) {
        this.failNext = false;
        this.log.push('ROLLBACK');
        throw new Error('the commit failed');
      }
      this.rows.clear();
      for (const [k, v] of after) this.rows.set(k, v);
      this.log.push('COMMIT');
    }
  }

  const origWorker = process.env.JEST_WORKER_ID;
  let db: StandIn;
  const open = <V>(name: string) => new PersistentMap<string, V>(name, { client: db });
  let maps: Array<{ stop(): void }> = [];
  const made = <V>(name: string) => {
    const m = open<V>(name);
    maps.push(m);
    return m;
  };
  const held = () => Object.fromEntries([...db.rows].map(([k, v]) => [k, JSON.parse(v)]));

  beforeEach(() => {
    // Persistence is off under Jest by design; these tests are about what is written.
    delete process.env.JEST_WORKER_ID;
    db = new StandIn();
    maps = [];
  });
  afterEach(() => {
    for (const m of maps) m.stop();
    if (origWorker !== undefined) process.env.JEST_WORKER_ID = origWorker;
    watchTogetherForTests(undefined);
  });

  it('writes the records of two maps in ONE transaction, committed once when the block ends; inside, every read sees the writes', () => {
    const bags = made<Bag>('bags');
    const parcels = made<Parcel>('parcels');
    const back = together(() => {
      bags.set('b1', { parcels: ['p1'] });
      parcels.set('p1', { bag: 'b1' });
      expect(db.log).toEqual([]); // nothing written while the block is open
      expect(parcels.get('p1')).toEqual({ bag: 'b1' });
      expect(bags.get('b1')!.parcels).toEqual(['p1']);
      return 'the answer';
    });
    expect(back).toBe('the answer');
    expect(db.log).toEqual(['BEGIN', 'write bags/b1', 'write parcels/p1', 'COMMIT']);
    expect(held()).toEqual({ 'bags/b1': { parcels: ['p1'] }, 'parcels/p1': { bag: 'b1' } });
    expect(PersistentMap.together).toBe(together);
  });

  it('a block inside a block joins it: nothing is committed until the outermost ends', () => {
    const bags = made<Bag>('bags');
    const parcels = made<Parcel>('parcels');
    together(() => {
      together(() => bags.set('b1', { parcels: ['p1'] }));
      expect(db.log).toEqual([]);
      together(() => parcels.set('p1', { bag: 'b1' }));
      expect(db.log).toEqual([]);
    });
    expect(db.log).toEqual(['BEGIN', 'write bags/b1', 'write parcels/p1', 'COMMIT']);
  });

  it('a failed commit keeps neither row, and memory is as it was before the block: changed, made and deleted records put back', () => {
    const bags = made<Bag>('bags');
    const parcels = made<Parcel>('parcels');
    const byParcel = bags.indexBy('parcel', (b) => b.parcels);
    bags.set('b1', { parcels: [] });
    parcels.set('p0', { note: 'first' });
    parcels.set('p1', {});
    parcels.set('p2', { note: 'last' });
    const before = held();
    const logged = db.log.length;
    const bag = bags.get('b1')!;
    db.failNext = true;
    expect(() =>
      together(() => {
        bag.parcels.push('p1');
        bags.set('b1', bag);
        const p = parcels.get('p1')!;
        p.bag = 'b1';
        parcels.set('p1', p);
        bags.set('b2', { parcels: ['p2'] });
        parcels.delete('p0');
        parcels.delete('p2');
        parcels.set('p2', { note: 'written again' });
      }),
    ).toThrow(/could not be kept.*nothing of it was kept/);
    // Postgres: one transaction, rolled back — neither row.
    expect(db.log.slice(logged)).toEqual(['BEGIN', 'write bags/b1', 'write bags/b2', 'remove parcels/p0,p2', 'write parcels/p1', 'write parcels/p2', 'ROLLBACK']);
    expect(held()).toEqual(before);
    // Memory: as Postgres holds it — the same objects, put back; the new one gone; the deleted ones back in their places.
    expect(bags.get('b1')).toBe(bag);
    expect(bag).toEqual({ parcels: [] });
    expect(bags.has('b2')).toBe(false);
    expect(parcels.get('p1')).toEqual({});
    expect([...parcels.entries()]).toEqual([['p0', { note: 'first' }], ['p1', {}], ['p2', { note: 'last' }]]);
    expect(byParcel.of('p1')).toEqual([]);
    expect(byParcel.of('p2')).toEqual([]);
    // Nothing left for the backstop: memory is what was kept.
    flushPersistentMaps();
    expect(db.log.slice(logged)).toHaveLength(7);
    // And the next block is written as any.
    together(() => bags.set('b1', { parcels: ['p1'] }));
    expect(held()['bags/b1']).toEqual({ parcels: ['p1'] });
  });

  it('puts a record back as the block first read it — a change made in place before the block stays, for the backstop', () => {
    const parcels = made<Parcel>('parcels');
    parcels.set('p1', { note: 'kept' });
    parcels.get('p1')!.note = 'changed before the block, not yet written'; // in place, no set()
    db.failNext = true;
    expect(() =>
      together(() => {
        const p = parcels.get('p1')!;
        p.bag = 'b1';
        parcels.set('p1', p);
      }),
    ).toThrow(/could not be kept/);
    expect(parcels.get('p1')).toEqual({ note: 'changed before the block, not yet written' });
    expect(held()['parcels/p1']).toEqual({ note: 'kept' });
    parcels.touch();
    expect(held()['parcels/p1']).toEqual({ note: 'changed before the block, not yet written' });
  });

  it('keeps what the block wrote before it threw, and the throw goes on — as in memory', () => {
    const bags = made<Bag>('bags');
    const parcels = made<Parcel>('parcels');
    expect(() =>
      together(() => {
        bags.set('b1', { parcels: ['p1'] });
        throw new Error('refused half way');
      }),
    ).toThrow('refused half way');
    expect(db.log).toEqual(['BEGIN', 'write bags/b1', 'COMMIT']);
    expect(bags.get('b1')).toEqual({ parcels: ['p1'] });
    // …and where the commit fails too, memory is put back and the act's own throw is what is said.
    db.failNext = true;
    expect(() =>
      together(() => {
        parcels.set('p1', { bag: 'b1' });
        throw new Error('refused again');
      }),
    ).toThrow('refused again');
    expect(parcels.has('p1')).toBe(false);
  });

  it('the backstop never writes a row of a block on its own: a touch inside it writes into it, and once kept nothing is written again', () => {
    const bags = made<Bag>('bags');
    const parcels = made<Parcel>('parcels');
    bags.set('b0', { parcels: [] });
    const logged = db.log.length;
    together(() => {
      bags.get('b0')!.parcels.push('p9'); // in place, then a touch, inside the block
      bags.touch();
      flushPersistentMaps();
      parcels.set('p9', { bag: 'b0' });
    });
    expect(db.log.slice(logged)).toEqual(['BEGIN', 'write bags/b0', 'write parcels/p9', 'COMMIT']);
    // The backstop's own turn, as its timer runs it.
    const turn = (m: unknown) => (m as { flush(inTurns: boolean): void }).flush(true);
    turn(bags);
    turn(parcels);
    flushPersistentMaps();
    expect(db.log.slice(logged)).toHaveLength(4);
  });

  it('writes rows in the map’s own order: one deleted and written again in the block goes in as new, at the end', () => {
    const m = made<number>('ordered');
    m.setMany([['a', 1], ['b', 2], ['c', 3]]);
    const logged = db.log.length;
    together(() => {
      m.set('d', 4);
      m.delete('a');
      m.set('a', 5);
      m.set('b', 6);
    });
    expect([...m.keys()]).toEqual(['b', 'c', 'd', 'a']);
    expect(db.log.slice(logged)).toEqual(['BEGIN', 'remove ordered/a', 'write ordered/b', 'write ordered/d', 'write ordered/a', 'COMMIT']);
    // A second start reads them back in that order.
    expect([...made<number>('ordered').entries()]).toEqual([['b', 6], ['c', 3], ['d', 4], ['a', 5]]);
  });

  it('in memory it is the block as it is: each write as it is made, every read sees it, and the tests are told what it wrote', () => {
    if (origWorker !== undefined) process.env.JEST_WORKER_ID = origWorker;
    const bags = new PersistentMap<string, Bag>('bags', { ephemeral: true });
    const parcels = new PersistentMap<string, Parcel>('parcels', { ephemeral: true });
    const blocks: string[][] = [];
    watchTogetherForTests((written) => blocks.push(written));
    expect(() =>
      together(() => {
        bags.set('b1', { parcels: ['p1'] });
        together(() => parcels.set('p1', { bag: 'b1' }));
        expect(parcels.get('p1')).toEqual({ bag: 'b1' });
        throw new Error('refused');
      }),
    ).toThrow('refused');
    expect(bags.get('b1')).toEqual({ parcels: ['p1'] });
    expect(blocks).toEqual([['bags:b1', 'parcels:p1']]);
    expect(db.log).toEqual([]);
  });

  it('refuses a block that waits for something: it is one synchronous step', () => {
    const bags = made<Bag>('bags');
    expect(() => together(() => Promise.resolve(bags.set('b1', { parcels: [] })))).toThrow(/synchronous step/);
  });

  /*
   * 2026-12-09 — ONE ACT, ONE WRITE (the hub plan's recommendation; settled by common practice: a failed write leaves no
   * half-booked money). The books and the payout rows are maps, so they are put back with the goods; what is not a map steps back
   * with them (ifNotKept), and what may only follow a kept act waits for it (afterKept). The same, on Postgres and in memory.
   */
  describe('one act, one write — the same on Postgres and in memory', () => {
    type Mode = 'Postgres' | 'memory';
    /** Maps on the stand-in Postgres, or the tests' own memory maps (persistence off, as under every other test). */
    const mapsIn = (mode: Mode) => {
      if (mode === 'memory' && origWorker !== undefined) process.env.JEST_WORKER_ID = origWorker;
      return <V>(name: string) => (mode === 'Postgres' ? made<V>(name) : new PersistentMap<string, V>(name));
    };
    afterEach(() => failNextCommitForTests(false));

    it.each<Mode>(['Postgres', 'memory'])('%s: a write that fails puts back every record of the act — changed, reached by a list, made, deleted', (mode) => {
      const map = mapsIn(mode);
      const bags = map<Bag>('bags');
      const parcels = map<Parcel>('parcels');
      const byParcel = bags.indexBy('parcel', (b) => b.parcels);
      bags.set('b1', { parcels: [] });
      parcels.set('p0', { note: 'first' });
      parcels.set('p1', {});
      parcels.set('p2', { note: 'last' });
      const kept = mode === 'Postgres' ? held() : undefined;
      const logged = db.log.length;
      const bag = bags.get('b1')!;
      const listed = [...parcels.values()][1]; // found by a list, never read by its key
      failNextCommitForTests();
      expect(() =>
        together(() => {
          bag.parcels.push('p1');
          bags.set('b1', bag);
          listed.bag = 'b1';
          parcels.set('p1', listed);
          bags.set('b2', { parcels: ['p2'] });
          parcels.delete('p0');
          parcels.delete('p2');
          parcels.set('p2', { note: 'written again' });
        }),
      ).toThrow(/could not be kept \(the write could not be made \(rehearsed\)\); nothing of it was kept/);
      expect(armedForTests()).toBe(false);
      // The same objects, put back; the new one gone; the deleted ones back in their places; the lookup as it was.
      expect(bags.get('b1')).toBe(bag);
      expect(bag).toEqual({ parcels: [] });
      expect(bags.has('b2')).toBe(false);
      expect(parcels.get('p1')).toBe(listed);
      expect(listed).toEqual({});
      expect([...parcels.entries()]).toEqual([['p0', { note: 'first' }], ['p1', {}], ['p2', { note: 'last' }]]);
      expect(byParcel.of('p1')).toEqual([]);
      if (mode === 'Postgres') {
        expect(db.log.slice(logged)).toEqual([]); // nothing of it reached Postgres
        expect(held()).toEqual(kept);
      }
      // And the next act is kept as any.
      together(() => bags.set('b1', { parcels: ['p1'] }));
      expect(bags.get('b1')).toEqual({ parcels: ['p1'] });
      if (mode === 'Postgres') expect(held()['bags/b1']).toEqual({ parcels: ['p1'] });
    });

    it.each<Mode>(['Postgres', 'memory'])('%s: what follows a kept act waits for it, in order; what lives beside the maps steps back, the last first', (mode) => {
      const map = mapsIn(mode);
      const bags = map<Bag>('bags');
      const said: string[] = [];
      together(() => {
        bags.set('b1', { parcels: [] });
        afterKept(() => said.push(`told ${inBlock() ? 'inside' : 'once kept'}`));
        afterKept(() => said.push('then this'));
        ifNotKept(() => said.push('never'));
        expect(said).toEqual([]);
      });
      expect(said).toEqual(['told once kept', 'then this']);
      said.length = 0;
      if (mode === 'Postgres') db.failNext = true;
      else failNextCommitForTests();
      expect(() =>
        together(() => {
          bags.set('b2', { parcels: [] });
          afterKept(() => said.push('told'));
          ifNotKept(() => said.push('first stepped back'));
          ifNotKept(() => said.push('second stepped back'));
        }),
      ).toThrow(/could not be kept/);
      expect(said).toEqual(['second stepped back', 'first stepped back']);
      expect(bags.has('b2')).toBe(false);
      // An act stopped part-way, all or nothing: its own throw goes on, and what was to follow it never runs.
      expect(() =>
        allOrNothing(() => {
          bags.set('b4', { parcels: [] });
          afterKept(() => said.push('told of an act stopped part-way'));
          throw new Error('stopped part-way');
        }),
      ).toThrow('stopped part-way');
      expect(said).not.toContain('told of an act stopped part-way');
      expect(bags.has('b4')).toBe(false);
      // Outside a block: at once, and nothing to step back.
      afterKept(() => said.push('at once'));
      ifNotKept(() => said.push('never'));
      expect(said.at(-1)).toBe('at once');
      // One that fails after the act was kept is said in the log; the act stays kept, and the others are told.
      together(() => {
        bags.set('b3', { parcels: [] });
        afterKept(() => {
          throw new Error('a listener fell over');
        });
        afterKept(() => said.push('still told'));
      });
      expect(bags.has('b3')).toBe(true);
      expect(said.at(-1)).toBe('still told');
    });

    it.each<Mode>(['Postgres', 'memory'])('%s: all or nothing — an act stopped part-way keeps nothing, where a plain block keeps what it wrote', (mode) => {
      const map = mapsIn(mode);
      const bags = map<Bag>('bags');
      const parcels = map<Parcel>('parcels');
      bags.set('b1', { parcels: [] });
      const logged = db.log.length;
      const said: string[] = [];
      expect(() =>
        allOrNothing(() => {
          const bag = bags.get('b1')!;
          bag.parcels.push('p1');
          bags.set('b1', bag);
          parcels.set('p1', { bag: 'b1' });
          afterKept(() => said.push('told'));
          ifNotKept(() => said.push('stepped back'));
          throw new Error('the posting was refused after the bag moved');
        }),
      ).toThrow('the posting was refused after the bag moved');
      expect(bags.get('b1')).toEqual({ parcels: [] });
      expect(parcels.has('p1')).toBe(false);
      expect(said).toEqual(['stepped back']);
      if (mode === 'Postgres') expect(db.log.slice(logged)).toEqual([]);
      // Inside another block: refused before it wrote anything, the act around it goes on and is kept.
      together(() => {
        parcels.set('p2', { note: 'kept' });
        expect(() =>
          allOrNothing(() => {
            throw new Error('refused first');
          }),
        ).toThrow('refused first');
      });
      expect(parcels.get('p2')).toEqual({ note: 'kept' });
      // …stopped after it wrote: nothing of the act around it is kept, and that act is said to have stopped part-way.
      expect(() =>
        together(() => {
          parcels.set('p3', { note: 'not kept' });
          try {
            allOrNothing(() => {
              parcels.set('p4', {});
              throw new Error('stopped');
            });
          } catch {
            // the act around it goes on, as if nothing had happened…
          }
        }),
      ).toThrow(/This act stopped part-way \(stopped\); nothing of it was kept/);
      expect(parcels.has('p3')).toBe(false);
      expect(parcels.has('p4')).toBe(false);
    });

    it.each<Mode>(['Postgres', 'memory'])('%s: kept apart — what must stay whatever the act around it does: kept before the act goes on, never put back by it', (mode) => {
      const map = mapsIn(mode);
      const bags = map<Bag>('bags');
      const counts = map<number>('counts');
      bags.set('b1', { parcels: [] });
      const said: string[] = [];
      // Inside an act then refused whole: what was kept apart stays, and what follows it is told at once.
      expect(() =>
        allOrNothing(() => {
          expect(bags.get('b1')).toEqual({ parcels: [] }); // read by the act around it first
          apart(() => {
            bags.set('b1', { parcels: ['held'] });
            counts.set('b1', 3);
            afterKept(() => said.push(`told ${inBlock() ? 'inside' : 'once kept'}`));
          });
          expect(said).toEqual(['told once kept']);
          throw new Error('refused: the bag is held');
        }),
      ).toThrow('refused: the bag is held');
      expect(bags.get('b1')).toEqual({ parcels: ['held'] });
      expect(counts.get('b1')).toBe(3);
      if (mode === 'Postgres') expect(held()).toMatchObject({ 'bags/b1': { parcels: ['held'] }, 'counts/b1': 3 });
      // The act around it read the record before, writes it after, and is not kept: put back as it was kept apart, never before.
      expect(() =>
        allOrNothing(() => {
          const before = bags.get('b1')!;
          apart(() => bags.set('b1', { parcels: ['held', 'again'] }));
          bags.set('b1', { parcels: [...before.parcels, 'the act around it'] });
          throw new Error('stopped part-way');
        }),
      ).toThrow('stopped part-way');
      expect(bags.get('b1')).toEqual({ parcels: ['held', 'again'] });
      if (mode === 'Postgres') expect(held()['bags/b1']).toEqual({ parcels: ['held', 'again'] });
      // Its own write failing: nothing of it kept, and the act around it is told so.
      expect(() =>
        allOrNothing(() => {
          failNextCommitForTests(undefined, 'counts');
          apart(() => counts.set('b1', 4));
        }),
      ).toThrow(/could not be kept/);
      expect(counts.get('b1')).toBe(3);
      // Asked after the act around it wrote: a mistake in the code, said, and nothing of either kept.
      expect(() =>
        allOrNothing(() => {
          counts.set('b2', 1);
          apart(() => counts.set('b3', 1));
        }),
      ).toThrow(/apart\(fn\): the act around it has written already/);
      expect(counts.has('b2')).toBe(false);
      expect(counts.has('b3')).toBe(false);
      // Outside a block: an all-or-nothing act of its own.
      expect(() =>
        apart(() => {
          counts.set('b4', 1);
          throw new Error('refused part-way');
        }),
      ).toThrow('refused part-way');
      expect(counts.has('b4')).toBe(false);
    });

    it('a rehearsed failure waits for a block that writes, and an ephemeral map never takes part', () => {
      if (origWorker !== undefined) process.env.JEST_WORKER_ID = origWorker;
      const bags = new PersistentMap<string, Bag>('bags');
      const seen = new PersistentMap<string, number>('seen', { ephemeral: true });
      bags.set('b1', { parcels: [] });
      failNextCommitForTests();
      together(() => bags.get('b1'));
      expect(armedForTests()).toBe(true); // a block that only read has nothing to fail
      expect(() =>
        together(() => {
          bags.set('b2', { parcels: [] });
          seen.set('b2', 1);
        }),
      ).toThrow(/could not be kept/);
      expect(bags.has('b2')).toBe(false);
      expect(seen.get('b2')).toBe(1); // kept nowhere, so nothing to put back
      // Aimed at a map: it waits for the block that writes that map, and one that writes another is kept.
      const pay = new PersistentMap<string, number>('pay');
      failNextCommitForTests(undefined, 'bags');
      together(() => pay.set('p1', 5));
      expect(armedForTests()).toBe(true);
      expect(pay.get('p1')).toBe(5);
      expect(() => together(() => bags.set('b3', { parcels: [] }))).toThrow(/could not be kept/);
      expect(armedForTests()).toBe(false);
      expect(bags.has('b3')).toBe(false);
      // Disarmed, it forgets the map too.
      failNextCommitForTests(undefined, 'bags');
      failNextCommitForTests(false);
      failNextCommitForTests();
      expect(() => together(() => pay.set('p2', 5))).toThrow(/could not be kept/);
      expect(pay.has('p2')).toBe(false);
    });
  });
});
