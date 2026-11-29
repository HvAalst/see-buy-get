import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { PersistentMap, SliceRound, flushPersistentMaps } from './persistent-map';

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
    expect(src).toContain('this.timer = setInterval(() => this.flush(true), FLUSH_MS);');
    expect(src).toMatch(/touch\(\): void \{\s*this\.flush\(\);/);
    expect(src).toMatch(/LIVE\.delete\(this\);\s*this\.flush\(\);/);
  });
});
