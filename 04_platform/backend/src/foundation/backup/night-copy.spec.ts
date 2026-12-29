import { randomBytes } from 'crypto';
import { createServer, type IncomingMessage, type Server } from 'http';
import type { AddressInfo } from 'net';
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { PassThrough } from 'stream';
import { signatureParts } from '../outbound/sigv4';
import { copySettings, spaceAddress } from './backup-settings';
import { CopyError } from './backup.types';
import { SEAL_ADDS, seal, unseal } from './copy-seal';
import { MemoryShelf, SpaceShelf } from './copy-shelf';
import { filesIn, indexOf, KEEP_NIGHTS, makeCopy, nightAt, nightName, nightsIn, sqlOf, testCopy, tidy } from './night-copy';
import { statementsOf, tallyDiffers, text, type Asked } from './records-dump';
import { restore } from './restore';

const LOCK = 'a-lock-of-the-tests-long-enough-to-be-one-0123';
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-29T01:30:00.000Z');

interface Row { collection: string; key: string; value: string }
/** A database of rows: what a cursor hands out, a few at a time, and what it was asked. */
function rowsDb(rows: Row[], perFetch = 2) {
  const asked: string[] = [];
  let at = 0;
  const db: Asked = {
    async query(sql) {
      asked.push(sql);
      if (!sql.startsWith('FETCH')) return { rows: [] };
      const some = rows.slice(at, (at += perFetch));
      return { rows: some.map((r, i) => ({ ...r, seq: String(at - perFetch + i + 1), updated_at: '2026-12-28 10:00:00+00', archived_at: null, archived_done: null, tags: null })) };
    },
  };
  return { db, asked };
}
/** An empty database that runs nothing, and counts what it was told to say it holds. */
const into = (tally: Array<{ collection: string; rows: number; bytes: string }>) => {
  const ran: string[] = [];
  return { ran, db: { query: async (sql: string) => (ran.push(sql), { rows: sql.startsWith('SELECT collection') ? tally : [] }) } as Asked };
};
const ROWS: Row[] = [
  { collection: 'parcels', key: 'p1', value: '{"a":"it\'s \u2028 here"}' },
  { collection: 'parcels', key: 'p2', value: '{"a":"\\\\n"}' },
  { collection: 'wallets', key: 'w\n1', value: '{"b":2}' },
];
const TALLY = [
  { collection: 'parcels', rows: 2, bytes: String(Buffer.byteLength(ROWS[0].value) + Buffer.byteLength(ROWS[1].value)) },
  { collection: 'wallets', rows: 1, bytes: '7' },
];

describe('the lock', () => {
  it('opens what it locked, never twice the same, and nothing of it can be read', () => {
    const plain = Buffer.from('the name of a person');
    const one = seal(LOCK, 'files/a', plain);
    expect(one.length).toBe(plain.length + SEAL_ADDS);
    expect(one.equals(seal(LOCK, 'files/a', plain))).toBe(false);
    expect(one.includes(plain)).toBe(false);
    expect(unseal(LOCK, 'files/a', one).equals(plain)).toBe(true);
  });

  it('does not open with another lock, under another name, changed by one byte, or cut short', () => {
    const one = seal(LOCK, 'files/a', Buffer.from('x'.repeat(100)));
    const changed = Buffer.from(one);
    changed[60] ^= 1;
    for (const [lock, name, bytes] of [[`${LOCK}!`, 'files/a', one], [LOCK, 'files/b', one], [LOCK, 'files/a', changed], [LOCK, 'files/a', one.subarray(0, 90)], [LOCK, 'files/a', Buffer.from('nothing')]] as const) {
      expect(() => unseal(lock, name, bytes)).toThrow(CopyError);
    }
  });
});

describe('the settings', () => {
  const whole = { BACKUP_URL: 'https://copies.fra1.digitaloceanspaces.com/', BACKUP_KEY_ID: 'DO00', BACKUP_KEY_SECRET: 's', BACKUP_LOCK: LOCK };
  it('reads the space, its region and the days; a folder of the lock’s own', () => {
    const read = copySettings({ ...whole, BACKUP_DAYS: '14' });
    expect(read).toMatchObject({ settings: { url: 'https://copies.fra1.digitaloceanspaces.com', region: 'fra1', days: 14, folder: expect.stringMatching(/^[0-9a-f]{12}$/) } });
    expect(copySettings(whole)).toMatchObject({ settings: { days: 30 } });
    const other = copySettings({ ...whole, BACKUP_LOCK: `${LOCK}x` });
    expect('settings' in other && 'settings' in read && other.settings.folder !== read.settings.folder).toBe(true);
  });

  it('takes the address as it is copied: no https, the cache’s address, a space behind a host', () => {
    expect(spaceAddress('copies.ams3.digitaloceanspaces.com')).toBe('https://copies.ams3.digitaloceanspaces.com');
    expect(spaceAddress('https://copies.ams3.cdn.digitaloceanspaces.com')).toBe('https://copies.ams3.digitaloceanspaces.com');
    expect(spaceAddress('http://127.0.0.1:9000/copies/')).toBe('http://127.0.0.1:9000/copies');
    // The region alone names no space, and nothing at all is no address.
    expect(spaceAddress('https://ams3.digitaloceanspaces.com')).toBeNull();
    expect(spaceAddress('https://')).toBeNull();
  });

  it('says what is missing by name, and a lock the server made by itself is not somebody having begun', () => {
    expect(copySettings({ BACKUP_LOCK: LOCK })).toEqual({ missing: ['BACKUP_URL', 'BACKUP_KEY_ID', 'BACKUP_KEY_SECRET'], begun: false });
    expect(copySettings({ ...whole, BACKUP_KEY_SECRET: ' ' })).toEqual({ missing: ['BACKUP_KEY_SECRET'], begun: true });
    expect(copySettings({ ...whole, BACKUP_URL: 'https://ams3.digitaloceanspaces.com' })).toEqual({ missing: ['BACKUP_URL'], begun: true });
    expect(copySettings({ ...whole, BACKUP_LOCK: 'short' })).toEqual({ missing: ['BACKUP_LOCK'], begun: true });
  });
});

describe('the records as SQL', () => {
  it('writes a text on one line, whatever is in it', () => {
    expect(text("it's")).toBe("'it''s'");
    expect(text('a\\b')).toBe("'a\\b'");
    expect(text("a\\b\n'c'\r")).toBe("E'a\\\\b\\n''c''\\r'");
    expect(text(null)).toBe('NULL');
  });

  it('reads statements back at the end of a line and nowhere else, over any cut', async () => {
    const all = Buffer.from("-- a note\nSELECT 'é\u2028';\nSELECT 2;\nCOMMIT;", 'utf8');
    for (const size of [1, 2, 3, 7, 1000]) {
      const cut = async function* () {
        for (let i = 0; i < all.length; i += size) yield all.subarray(i, i + size);
      };
      const got: string[] = [];
      for await (const s of statementsOf(cut())) got.push(s);
      expect(got).toEqual(["SELECT 'é\u2028';", 'SELECT 2;', 'COMMIT;']);
    }
  });

  it('knows a collection that lost a record, one that is missing, and one too many', () => {
    expect(tallyDiffers({ a: [2, 10] }, { a: [2, 10] })).toBeNull();
    expect(tallyDiffers({ a: [2, 10] }, { a: [1, 10] })).toContain('a: 2 sent, 1 back');
    expect(tallyDiffers({ a: [2, 10] }, { a: [2, 9] })).not.toBeNull();
    expect(tallyDiffers({ a: [2, 10] }, {})).not.toBeNull();
    expect(tallyDiffers({}, { a: [2, 10] })).not.toBeNull();
  });
});

describe('a night’s copy', () => {
  let dir: string;
  const old = new Date('2026-12-01T00:00:00Z');
  const put = (name: string, body: string) => {
    writeFileSync(join(dir, name), body);
    utimesSync(join(dir, name), old, old);
  };
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'glos-copy-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const make = (shelf: MemoryShelf, now = NOW, rows = ROWS, pieceBytes?: number) => makeCopy({ db: rowsDb(rows).db, shelf, files: filesIn(dir), lock: LOCK, now, pieceBytes });

  it('holds every record as SQL and every file, locked, with the index written last', async () => {
    put('face1', 'a face');
    put('paper1', 'a paper');
    put('half.tmp', 'being written');
    const shelf = new MemoryShelf();
    const made = await make(shelf);
    expect(made).toMatchObject({ night: '20261229T013000Z', records: 3, files: 2, newFiles: 2 });
    const names = [...shelf.held.keys()];
    expect(names[names.length - 1]).toBe('nights/20261229T013000Z/index');
    for (const [name, body] of shelf.held) {
      expect(body.includes('face')).toBe(false);
      expect(name).not.toContain('face');
    }
    const index = await indexOf(shelf, LOCK, made.night);
    expect(index.collections).toEqual({ parcels: [2, Number(TALLY[0].bytes)], wallets: [1, 7] });
    const sql: string[] = [];
    for await (const s of statementsOf(sqlOf(shelf, LOCK, made.night, index.pieces))) sql.push(s);
    // One transaction, so a file cut off half-way puts back nothing; the live table's own shape; the numbering goes on after the last.
    expect(sql[0]).toBe('BEGIN;');
    expect(sql[sql.length - 1]).toBe('COMMIT;');
    expect(sql.some((s) => s.startsWith('CREATE TABLE IF NOT EXISTS glos_store'))).toBe(true);
    expect(sql.filter((s) => s.startsWith('INSERT INTO glos_store'))).toHaveLength(2);
    expect(sql.some((s) => s.includes("'{\"a\":\"it''s \u2028 here\"}'::json"))).toBe(true);
    expect(sql.some((s) => s.includes("E'w\\n1'"))).toBe(true);
    expect(sql.some((s) => /setval\(.*, 4\)/.test(s) || /setval\(.*, 3\)/.test(s))).toBe(true);
  });

  it('cuts the records into pieces, and puts them together again', async () => {
    const shelf = new MemoryShelf();
    const rows = Array.from({ length: 60 }, (_, i) => ({ collection: 'c', key: `k${i}`, value: JSON.stringify({ i, r: randomBytes(2000).toString('base64') }) }));
    const { night } = await make(shelf, NOW, rows, 20_000);
    const index = await indexOf(shelf, LOCK, night);
    expect(index.pieces).toBeGreaterThan(2);
    let all = '';
    for await (const b of sqlOf(shelf, LOCK, night, index.pieces)) all += b.toString();
    for (const r of rows) expect(all).toContain(r.value);
  });

  it('sends a file once: the next night only what is new, and again what went missing over there', async () => {
    put('one', '1');
    const shelf = new MemoryShelf();
    await make(shelf);
    put('two', '22');
    expect(await make(shelf, NOW + DAY)).toMatchObject({ files: 2, newFiles: 1 });
    expect(await make(shelf, NOW + 2 * DAY)).toMatchObject({ files: 2, newFiles: 0 });
    const lost = [...shelf.held.keys()].find((n) => n.startsWith('files/'))!;
    shelf.held.set(lost, Buffer.from('cut'));
    expect(await make(shelf, NOW + 3 * DAY)).toMatchObject({ files: 2, newFiles: 1 });
  });

  it('is no copy when it was cut off: no index, and the try says why', async () => {
    put('one', '1');
    class Full extends MemoryShelf {
      async put(name: string, body: Buffer): Promise<void> {
        if (name.startsWith('files/')) throw new CopyError('refused', 'no');
        return super.put(name, body);
      }
    }
    const shelf = new Full();
    await expect(make(shelf)).rejects.toMatchObject({ why: 'refused' });
    expect(await nightsIn(shelf)).toMatchObject({ whole: [], cutOff: ['20261229T013000Z'] });
    const down: Asked = { query: async () => Promise.reject(new Error('gone')) };
    await expect(makeCopy({ db: down, shelf: new MemoryShelf(), files: filesIn(dir), lock: LOCK, now: NOW })).rejects.toMatchObject({ why: 'database' });
  });

  it('a network with no file yet has a copy too', async () => {
    expect(await makeCopy({ db: rowsDb(ROWS).db, shelf: new MemoryShelf(), files: filesIn(join(dir, 'nowhere')), lock: LOCK, now: NOW })).toMatchObject({ files: 0, records: 3 });
  });

  it('a night’s name says when it was made, and sorts', () => {
    expect(nightAt(nightName(NOW))).toBe(NOW);
    expect(nightName(NOW) < nightName(NOW + DAY)).toBe(true);
  });

  describe('tidied', () => {
    it('keeps its days and takes the rest, with the files that stood only in those', async () => {
      const shelf = new MemoryShelf();
      put('gone-soon', 'x');
      await make(shelf, NOW);
      rmSync(join(dir, 'gone-soon'));
      put('stays', 'y');
      for (let d = 1; d <= 40; d += 1) await make(shelf, NOW + d * DAY);
      // Day 30: the first night is still within its days, and so is what somebody deleted.
      expect(await tidy(shelf, LOCK, 30, NOW + 30 * DAY)).toEqual({ nights: 0, files: 0 });
      expect((await shelf.list('files/')).length).toBe(2);
      expect(await tidy(shelf, LOCK, 30, NOW + 31 * DAY)).toEqual({ nights: 1, files: 1 });
      expect((await shelf.list('files/')).length).toBe(1);
      expect(await tidy(shelf, LOCK, 30, NOW + 40 * DAY)).toEqual({ nights: 9, files: 0 });
      expect((await nightsIn(shelf)).whole).toHaveLength(31);
    });

    it('never takes the last nights of a server that stood still', async () => {
      const shelf = new MemoryShelf();
      put('one', '1');
      for (let d = 0; d < 10; d += 1) await make(shelf, NOW + d * DAY);
      expect(await tidy(shelf, LOCK, 30, NOW + 365 * DAY)).toEqual({ nights: 10 - KEEP_NIGHTS, files: 0 });
      expect((await nightsIn(shelf)).whole).toHaveLength(KEEP_NIGHTS);
    });

    it('takes away a night that was cut off, two days later, and no file while one may be under way', async () => {
      const shelf = new MemoryShelf();
      put('one', '1');
      await make(shelf, NOW);
      const cut = `nights/${nightName(NOW + DAY)}/records-0001`;
      shelf.held.set(cut, Buffer.from('x'));
      shelf.held.set('files/feed', Buffer.from('sent already'));
      expect(await tidy(shelf, LOCK, 30, NOW + 2 * DAY)).toEqual({ nights: 0, files: 0 });
      expect(await tidy(shelf, LOCK, 30, NOW + 4 * DAY)).toEqual({ nights: 1, files: 1 });
      expect(shelf.held.has(cut)).toBe(false);
    });
  });

  describe('put back as a test', () => {
    it('runs every statement and counts what came of it', async () => {
      put('one', '1');
      const shelf = new MemoryShelf();
      const { night } = await make(shelf);
      const back = into(TALLY);
      expect(await testCopy({ shelf, lock: LOCK, night, into: back.db })).toEqual({ records: 3, files: 1 });
      expect(back.ran.filter((s) => s.startsWith('INSERT'))).toHaveLength(2);
    });

    it('fails on a record too few, a piece that was changed, a file that is gone and one that is not what it was', async () => {
      put('one', '1');
      const shelf = new MemoryShelf();
      const { night } = await make(shelf);
      const fails = (over: Partial<Record<string, Buffer | null>>, tally = TALLY) => {
        const other = new MemoryShelf();
        for (const [n, b] of shelf.held) other.held.set(n, b);
        for (const [n, b] of Object.entries(over)) if (b) other.held.set(n, b); else other.held.delete(n);
        return expect(testCopy({ shelf: other, lock: LOCK, night, into: into(tally).db })).rejects.toMatchObject({ why: 'broken' });
      };
      const file = [...shelf.held.keys()].find((n) => n.startsWith('files/'))!;
      await fails({}, [TALLY[0]]);
      await fails({ [file]: null });
      await fails({ [file]: Buffer.alloc(shelf.held.get(file)!.length) });
      const piece = `nights/${night}/records-0001`;
      const changed = Buffer.from(shelf.held.get(piece)!);
      changed[changed.length - 20] ^= 1;
      await fails({ [piece]: changed });
      await fails({ [piece]: null });
      const bad: Asked = { query: async (sql) => (sql.startsWith('INSERT') ? Promise.reject(new Error('syntax error')) : { rows: [] }) };
      await expect(testCopy({ shelf, lock: LOCK, night, into: bad })).rejects.toMatchObject({ why: 'broken' });
    });
  });

  describe('put back by hand', () => {
    const run = async (shelf: MemoryShelf, args: string[], to?: string) => {
      const out = new PassThrough();
      let written = '';
      out.on('data', (b) => (written += b.toString()));
      const said: string[] = [];
      const code = await restore(args, shelf, LOCK, out, (l) => said.push(l), to);
      await new Promise((r) => setImmediate(r));
      return { code, written, said: said.join('\n') };
    };

    it('lists the nights, gives the SQL of one, and puts back the files that are not there', async () => {
      put('one', '1');
      put('two', '22');
      const shelf = new MemoryShelf();
      await make(shelf);
      await make(shelf, NOW + DAY);
      expect(await run(shelf, ['list'])).toMatchObject({ code: 0, written: '20261230T013000Z\n20261229T013000Z\n' });
      const sql = await run(shelf, ['sql', '20261229T013000Z']);
      expect(sql.code).toBe(0);
      expect(sql.written).toMatch(/^-- SeeBuyGet[\s\S]*COMMIT;\n$/);
      expect((await run(shelf, ['sql', 'newest'])).said).toContain('2026-12-30T01:30');
      rmSync(join(dir, 'two'));
      expect(await run(shelf, ['files', 'newest'], dir)).toMatchObject({ code: 0, said: '2 files in that night: 1 put back, 1 were still there' });
      expect(readFileSync(join(dir, 'two'), 'utf8')).toBe('22');
      expect(readdirSync(dir).sort()).toEqual(['one', 'two']);
      // With its own time back on it, the next night knows the file.
      expect(await make(shelf, NOW + 2 * DAY)).toMatchObject({ files: 2, newFiles: 0 });
    });

    it('says what is wrong with what was asked, and never writes outside the folder', async () => {
      const shelf = new MemoryShelf();
      expect((await run(shelf, ['list'])).code).toBe(1);
      await make(shelf);
      expect((await run(shelf, ['sql'])).code).toBe(2);
      expect((await run(shelf, ['sql', '20200101T000000Z'])).code).toBe(1);
      const evil = new MemoryShelf();
      await makeCopy({ db: rowsDb([]).db, shelf: evil, lock: LOCK, now: NOW, files: { each: async function* () { yield { name: '../evil', size: 1, mtime: 0 }; }, read: async () => Buffer.from('x') } });
      await expect(run(evil, ['files', 'newest'], dir)).rejects.toThrow('not a file');
    });
  });
});

describe('the storage', () => {
  const KEYS = { keyId: 'AKID', keySecret: 'the-secret', region: 'fra1', folder: 'abc' };
  let server: Server;
  let url: string;
  const held = new Map<string, Buffer>();
  let answers: Array<[number, string]> = [];
  let asked: Array<{ method: string; path: string }> = [];
  const body = (req: IncomingMessage) => new Promise<Buffer>((done) => { const b: Buffer[] = []; req.on('data', (c) => b.push(c)); req.on('end', () => done(Buffer.concat(b))); });

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const bytes = await body(req);
      asked.push({ method: req.method!, path: req.url! });
      const now = answers.shift();
      if (now) { res.writeHead(now[0]); return res.end(now[1]); }
      // The signature as a storage checks it: over the bytes that came, with the secret both know.
      const date = String(req.headers['x-amz-date']);
      const at = new Date(`${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${date.slice(9, 11)}:${date.slice(11, 13)}:${date.slice(13, 15)}Z`);
      const want = signatureParts({ method: req.method!, url: url + req.url!.slice('/space'.length), body: bytes, accessKeyId: KEYS.keyId, secretAccessKey: KEYS.keySecret, region: 'fra1', now: at, ...(req.method === 'PUT' ? { headers: { 'content-type': 'application/octet-stream' } } : {}) });
      if (!String(req.headers.authorization).endsWith(want.signature)) { res.writeHead(403); return res.end('<Error><Code>SignatureDoesNotMatch</Code></Error>'); }
      const u = new URL(req.url!, 'http://x');
      const key = u.pathname.slice('/space/'.length);
      if (req.method === 'PUT') { held.set(key, bytes); return res.end(); }
      if (req.method === 'DELETE') { held.delete(key); res.writeHead(204); return res.end(); }
      if (u.searchParams.get('list-type') === '2') {
        const all = [...held].filter(([k]) => k.startsWith(u.searchParams.get('prefix')!)).sort();
        const from = Number(u.searchParams.get('continuation-token')?.split('&')[1] ?? 0);
        const some = all.slice(from, from + 2);
        const more = from + 2 < all.length;
        return res.end(`<ListBucketResult><IsTruncated>${more}</IsTruncated>${some.map(([k, b]) => `<Contents><Key>${k}</Key><Size>${b.length}</Size></Contents>`).join('')}${more ? `<NextContinuationToken>t/+=&amp;${from + 2}</NextContinuationToken>` : ''}</ListBucketResult>`);
      }
      const got = held.get(key);
      if (!got) { res.writeHead(404); return res.end('<Error><Code>NoSuchKey</Code></Error>'); }
      return res.end(got);
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/space`;
  });
  afterAll(() => new Promise((done) => server.close(done)));
  beforeEach(() => { held.clear(); answers = []; asked = []; });
  const shelf = () => new SpaceShelf({ url, ...KEYS }, async () => undefined);

  it('puts, gets, lists page after page and removes, in this server’s own folder', async () => {
    const s = shelf();
    for (const n of ['nights/a/index', 'nights/a/records-0001', 'nights/b/index', 'files/1', 'files/2']) await s.put(n, Buffer.from(n));
    held.set('another-server/nights/z/index', Buffer.from('not ours'));
    expect([...held.keys()][0]).toBe('abc/nights/a/index');
    expect((await s.get('files/2')).toString()).toBe('files/2');
    expect(await s.list('nights/')).toEqual([{ name: 'nights/a/index', size: 14 }, { name: 'nights/a/records-0001', size: 21 }, { name: 'nights/b/index', size: 14 }]);
    await s.remove('files/1');
    expect((await s.list('files/')).map((f) => f.name)).toEqual(['files/2']);
  });

  it('a night made and put back through it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'glos-copy-'));
    writeFileSync(join(dir, 'one'), '1');
    const made = await makeCopy({ db: rowsDb(ROWS).db, shelf: shelf(), files: filesIn(dir), lock: LOCK, now: NOW });
    expect(await testCopy({ shelf: shelf(), lock: LOCK, night: made.night, into: into(TALLY).db })).toEqual({ records: 3, files: 1 });
    rmSync(dir, { recursive: true, force: true });
  });

  it('asks again where the storage was busy, and says whose it is where it refuses', async () => {
    answers = [[503, ''], [500, '']];
    await shelf().put('files/1', Buffer.from('x'));
    expect(asked).toHaveLength(3);
    answers = [[503, ''], [503, ''], [503, '']];
    await expect(shelf().put('files/1', Buffer.from('x'))).rejects.toMatchObject({ why: 'unreachable' });
    asked = [];
    answers = [[403, '<Error><Code>AccessDenied</Code><Message>key AKID</Message></Error>']];
    await expect(shelf().put('files/1', Buffer.from('x'))).rejects.toMatchObject({ why: 'refused', message: 'the storage answered 403 AccessDenied to PUT' });
    expect(asked).toHaveLength(1);
    answers = [[404, '<Error><Code>NoSuchBucket</Code></Error>']];
    await expect(shelf().put('files/1', Buffer.from('x'))).rejects.toMatchObject({ why: 'nospace' });
    await expect(shelf().get('files/none')).rejects.toMatchObject({ why: 'broken' });
    await expect(new SpaceShelf({ url: 'http://127.0.0.1:1/space', ...KEYS }, async () => undefined).list('files/')).rejects.toMatchObject({ why: 'unreachable' });
    await expect(new SpaceShelf({ url, ...KEYS, keySecret: 'wrong' }, async () => undefined).list('files/')).rejects.toMatchObject({ why: 'refused' });
  });
});
