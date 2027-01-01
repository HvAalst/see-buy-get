import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { PersistentMap, together, type StoreClient } from './persistent-map';
import { SealError, areSealedBytes, isSealedText, openBytes, openText, sealBytes, sealText, sealing } from './record-seal';
import type { SqlStatement } from './sync-postgres';

type Seller = { name: string; payWay?: { payTo: string } };
const HANA: Seller = { name: 'Hana Fashion', payWay: { payTo: 'NL91ABNA0417164300 Hana Tesfaye' } };

/** What Postgres would hold: `<collection>/<key>` → the text in its column. */
class StandIn implements StoreClient {
  readonly rows = new Map<string, string>();
  writes = 0;
  query<T>(sql: string, params: unknown[] = []): T[] {
    if (!sql.startsWith('SELECT key, value')) return [];
    const prefix = `${String(params[0])}/`;
    return [...this.rows].filter(([k]) => k.startsWith(prefix)).map(([k, value]) => ({ key: k.slice(prefix.length), value }) as T);
  }
  transaction(statements: SqlStatement[]): void {
    for (const s of statements) {
      const [collection, key, text] = s.params as [string, string | string[], string];
      for (const k of Array.isArray(key) ? key : [key]) {
        if (s.sql.startsWith('INSERT')) {
          this.writes += 1;
          this.rows.set(`${collection}/${k}`, text);
        } else if (s.sql.startsWith('DELETE')) this.rows.delete(`${collection}/${k}`);
      }
    }
  }
}

describe('records kept locked (2026-12-31)', () => {
  const env = { worker: process.env.JEST_WORKER_ID, seal: process.env.GLOS_SEAL_RECORDS, key: process.env.GLOS_VAULT_KEY };
  const dir = mkdtempSync(join(tmpdir(), 'sbg-seal-'));
  let maps: Array<{ stop(): void }> = [];
  const open = (options: ConstructorParameters<typeof PersistentMap>[1], sealed = true) => {
    const map = new PersistentMap<string, Seller>('seal-test', { sealed, file: join(dir, 'none.json'), ...options });
    maps.push(map);
    return map;
  };
  /** The server ends here: every map writes what is left and stops. */
  const end = (): void => {
    for (const m of maps) m.stop();
    maps = [];
  };

  beforeEach(() => {
    delete process.env.JEST_WORKER_ID; // persistence is off under Jest by design; this is about what is written
    process.env.GLOS_SEAL_RECORDS = 'on';
  });
  afterEach(() => {
    end();
    process.env.JEST_WORKER_ID = env.worker;
    for (const [name, was] of [['GLOS_SEAL_RECORDS', env.seal], ['GLOS_VAULT_KEY', env.key]] as const) {
      if (was === undefined) delete process.env[name];
      else process.env[name] = was;
    }
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('a record reads back as it was, and never the same twice where it is kept', () => {
    const text = JSON.stringify(HANA);
    const one = sealText('pudo-sellers', 'v1', text);
    expect(isSealedText(one)).toBe(true);
    expect(JSON.parse(one)).toEqual({ sealed: expect.stringMatching(/^1:[A-Za-z0-9+/]+=*$/) });
    expect(one).not.toMatch(/Hana|ABNA|0417/);
    expect(sealText('pudo-sellers', 'v1', text)).not.toBe(one);
    expect(openText('pudo-sellers', 'v1', one)).toBe(text);
    expect(openText('pudo-sellers', 'v1', text)).toBe(text); // one that was never locked is read as it stands
  });

  it('does not open in another place, changed, or with another key', () => {
    const one = sealText('pudo-sellers', 'v1', '{"a":1}');
    expect(() => openText('pudo-sellers', 'v2', one)).toThrow(SealError);
    expect(() => openText('pudo-drivers', 'v1', one)).toThrow(SealError);
    // 2027-01-01 — the character that stands there decides what it becomes: looking at the one beside it changed nothing once in 64 runs.
    const changed = one.replace(/^(\{"sealed":"1:.{20})(.)/, (_, a: string, was: string) => `${a}${was === 'A' ? 'B' : 'A'}`);
    expect(changed).not.toBe(one);
    expect(() => openText('pudo-sellers', 'v1', changed)).toThrow(SealError);
    process.env.GLOS_VAULT_KEY = 'another key altogether, thirty-two characters and more';
    expect(() => openText('pudo-sellers', 'v1', one)).toThrow(/GLOS_VAULT_KEY/);
  });

  it('in Postgres nothing of it is readable, a change is written once, and the next start reads it all', () => {
    const db = new StandIn();
    const sellers = open({ client: db });
    sellers.set('v1', HANA);
    const row = db.rows.get('seal-test/v1')!;
    expect(isSealedText(row)).toBe(true);
    expect(row).not.toMatch(/Hana|ABNA/);
    sellers.touch();
    sellers.touch();
    expect(db.writes).toBe(1); // locked afresh at each write, but only written where the record itself changed
    sellers.get('v1')!.payWay!.payTo = 'NL02ABNA0123456789 Hana Tesfaye';
    sellers.touch();
    expect(db.writes).toBe(2);
    end();
    expect(open({ client: db }).get('v1')).toEqual({ ...HANA, payWay: { payTo: 'NL02ABNA0123456789 Hana Tesfaye' } });
  });

  it('several maps in one write: the row of a locked one is locked, and a block that throws nothing keeps it so', () => {
    const db = new StandIn();
    const sellers = open({ client: db });
    const notes = new PersistentMap<string, { n: number }>('seal-notes', { client: db, file: join(dir, 'none.json') });
    maps.push(notes);
    together(() => {
      sellers.set('v1', HANA);
      notes.set('n1', { n: 1 });
    });
    expect(isSealedText(db.rows.get('seal-test/v1')!)).toBe(true);
    expect(db.rows.get('seal-notes/n1')).toBe('{"n":1}');
  });

  it('what stood readable from before is locked at the first turn after the start, once', () => {
    const db = new StandIn();
    db.rows.set('seal-test/v1', JSON.stringify(HANA));
    db.rows.set('seal-test/v2', JSON.stringify({ name: 'Abel Shoes' }));
    const sellers = open({ client: db });
    expect(sellers.get('v1')).toEqual(HANA);
    sellers.touch();
    expect([...db.rows.values()].every(isSealedText)).toBe(true);
    expect(db.writes).toBe(2);
    sellers.touch();
    expect(db.writes).toBe(2);
    end();
    expect([...open({ client: db }).values()]).toEqual([HANA, { name: 'Abel Shoes' }]);
  });

  it('with the wrong key the server does not start on them, and does not write an empty file over a full one', () => {
    const db = new StandIn();
    open({ client: db }).set('v1', HANA);
    const file = join(dir, 'wrong-key.json');
    open({ file }).set('v1', HANA);
    end();
    const kept = readFileSync(file, 'utf8');
    process.env.GLOS_VAULT_KEY = 'another key altogether, thirty-two characters and more';
    expect(() => open({ client: db })).toThrow(SealError);
    expect(() => open({ file })).toThrow(SealError);
    expect(readFileSync(file, 'utf8')).toBe(kept);
  });

  it('on files too: a readable file is locked at the next turn, and read back in the same order', () => {
    const file = join(dir, 'sellers.json');
    writeFileSync(file, JSON.stringify([['v1', HANA], ['v2', { name: 'Abel Shoes' }]]), 'utf8');
    const sellers = open({ file });
    sellers.touch();
    const text = readFileSync(file, 'utf8');
    expect(text).not.toMatch(/Hana|Abel|ABNA/);
    end();
    expect([...open({ file }).keys()]).toEqual(['v1', 'v2']);
    expect(existsSync(`${file}.tmp`)).toBe(false);
  });

  it('THE RELEASE BEFORE: switched off, it reads what is locked and what is not, and writes as it did', () => {
    const db = new StandIn();
    open({ client: db }).set('v1', HANA);
    end();
    process.env.GLOS_SEAL_RECORDS = 'off';
    const sellers = open({ client: db });
    expect(sellers.get('v1')).toEqual(HANA);
    sellers.set('v2', { name: 'Abel Shoes' });
    expect(db.rows.get('seal-test/v2')).toBe('{"name":"Abel Shoes"}');
    expect(isSealedText(db.rows.get('seal-test/v1')!)).toBe(true); // left as it is until it changes
  });

  it('a map that is not kept locked is written as ever, and a locked one is never archived', () => {
    const db = new StandIn();
    const plain = open({ client: db }, false);
    plain.set('v1', HANA);
    expect(db.rows.get('seal-test/v1')).toBe(JSON.stringify(HANA));
    expect(() => open({ client: new StandIn() }).archiveWhen(() => 0)).toThrow(/not archived/);
  });

  it('a photo: locked on the disk, opened by its own name alone, and one from before is read as it stands', () => {
    const photo = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    const kept = sealBytes('med_1', photo);
    expect(areSealedBytes(kept)).toBe(true);
    expect(kept.includes(photo)).toBe(false);
    expect(openBytes('med_1', kept).equals(photo)).toBe(true);
    expect(openBytes('med_1', photo).equals(photo)).toBe(true);
    expect(() => openBytes('med_2', kept)).toThrow(SealError);
  });

  it('is on unless the server says off', () => {
    expect(sealing({})).toBe(true);
    expect(sealing({ GLOS_SEAL_RECORDS: '' })).toBe(true); // a line left empty in the settings
    expect(sealing({ GLOS_SEAL_RECORDS: 'on' })).toBe(true);
    expect(sealing({ GLOS_SEAL_RECORDS: ' ON ' })).toBe(true);
    expect(sealing({ GLOS_SEAL_RECORDS: 'off' })).toBe(false);
  });
});
