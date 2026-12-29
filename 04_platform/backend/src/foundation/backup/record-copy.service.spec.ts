import { CopyError } from './backup.types';
import { MemoryShelf } from './copy-shelf';
import { nightsIn, type LocalFiles } from './night-copy';
import { LATE_AFTER_MS, nightDue, RecordCopyService } from './record-copy.service';
import type { Asked } from './records-dump';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A Tuesday, half an hour after the night's copy was due. */
const T0 = Date.parse('2026-12-29T02:00:00.000Z');
const SET = { DATABASE_URL: 'postgres://x', BACKUP_URL: 'https://copies.fra1.digitaloceanspaces.com', BACKUP_KEY_ID: 'DO00', BACKUP_KEY_SECRET: 'secret', BACKUP_LOCK: 'a-lock-of-the-tests-long-enough-to-be-one-0123' };

describe('the nightly copy, kept going', () => {
  const env = process.env;
  afterEach(() => {
    process.env = env;
  });
  const none: LocalFiles = { each: async function* () {}, read: async () => Buffer.alloc(0) };

  function setUp(over: Record<string, string | undefined> = {}) {
    process.env = { ...env, GLOS_ENV: 'production', ...SET, ...over };
    const shelf = new MemoryShelf();
    const svc = new RecordCopyService();
    const did = { copies: 0, tests: 0 };
    const state: { fails?: CopyError; testFails?: CopyError; hold?: Promise<void> } = {};
    const rows: Asked = { query: async (sql) => (sql.startsWith('FETCH') || sql.startsWith('SELECT collection') ? { rows: [] } : { rows: [] }) };
    svc.useHands({
      shelf: () => shelf,
      files: none,
      records: async (work) => {
        did.copies += 1;
        await state.hold;
        if (state.fails) throw state.fails;
        return work(rows);
      },
      empty: async (work) => {
        did.tests += 1;
        if (state.testFails) throw state.testFails;
        return work(rows);
      },
    });
    return { svc, shelf, did, state };
  }

  it('is due at half past one at night, by the clock of the world', () => {
    expect(new Date(nightDue(T0)).toISOString()).toBe('2026-12-29T01:30:00.000Z');
    expect(new Date(nightDue(Date.parse('2026-12-29T01:29:00Z'))).toISOString()).toBe('2026-12-28T01:30:00.000Z');
  });

  it('makes the first at once and tests it at once, then one a night and a test a week', async () => {
    const { svc, shelf, did } = setUp();
    await svc.look(T0);
    expect(did).toEqual({ copies: 1, tests: 1 });
    expect(svc.connection(T0)).toMatchObject({ state: 'on', host: 'copies.fra1.digitaloceanspaces.com', keepDays: 30, busy: false, late: false, last: { at: '2026-12-29T02:00:00.000Z', records: 0 }, test: { ok: true }, next: '2026-12-30T01:30:00.000Z' });
    for (const later of [5 * 60_000, 12 * HOUR, 23 * HOUR]) await svc.look(T0 + later);
    expect(did.copies).toBe(1);
    for (let d = 1; d <= 7; d += 1) await svc.look(T0 + d * DAY);
    expect(did).toEqual({ copies: 8, tests: 2 });
    expect((await nightsIn(shelf)).whole).toHaveLength(8);
  });

  it('tries again an hour after one that failed, and tells of the night once it is late', async () => {
    const { svc, did, state } = setUp();
    state.fails = new CopyError('refused', 'the storage answered 403');
    await svc.look(T0);
    await svc.look(T0 + 30 * 60_000);
    expect(did.copies).toBe(1);
    await svc.look(T0 + HOUR);
    expect(did.copies).toBe(2);
    expect(svc.connection(T0 + HOUR)).toMatchObject({ late: false, missed: { why: 'refused' } });
    expect(svc.toTell(T0 + HOUR)).toEqual([]);
    const late = nightDue(T0) + LATE_AFTER_MS;
    expect(svc.connection(late)).toMatchObject({ late: true });
    expect(svc.toTell(late)).toEqual([{ kind: 'missed', since: '2026-12-29' }]);
    // Put right: nothing more to tell, and the reason is gone.
    state.fails = undefined;
    await svc.look(late);
    expect(svc.toTell(late)).toEqual([]);
    expect(svc.connection(late).missed).toBeUndefined();
    // The next night is a night of its own.
    state.fails = new CopyError('unreachable', 'no answer');
    await svc.look(late + DAY);
    expect(svc.toTell(late + DAY)).toEqual([{ kind: 'missed', since: '2026-12-30' }]);
  });

  it('a copy that cannot be put back is told, and tried again with the next night’s', async () => {
    const { svc, did, state } = setUp();
    state.testFails = new CopyError('room', 'too little');
    await svc.look(T0);
    expect(svc.connection(T0)).toMatchObject({ last: { records: 0 }, test: { ok: false, why: 'room' } });
    expect(svc.toTell(T0)).toEqual([{ kind: 'broken', since: '2026-12-29' }]);
    state.testFails = undefined;
    await svc.look(T0 + DAY);
    expect(did.tests).toBe(2);
    expect(svc.toTell(T0 + DAY)).toEqual([]);
  });

  it('staff ask for one now: it says at once that it is being made, and one at a time', async () => {
    const { svc, did, state } = setUp();
    let go = () => {};
    state.hold = new Promise((done) => (go = done));
    expect(svc.begin(T0)).toMatchObject({ busy: true });
    expect(svc.begin(T0)).toMatchObject({ busy: true });
    await svc.look(T0);
    go();
    for (let i = 0; i < 50 && svc.connection(T0).busy; i += 1) await new Promise((r) => setTimeout(r, 5));
    expect(did).toEqual({ copies: 1, tests: 1 });
    // Asked for again the same day: a copy, and a test with it.
    await svc.run(T0 + HOUR, true);
    expect(did).toEqual({ copies: 2, tests: 2 });
  });

  it('a live server with no second place says which settings are missing, never what they are, and is told of once a week', async () => {
    const { svc, did } = setUp({ BACKUP_KEY_SECRET: undefined });
    await svc.look(T0);
    expect(did.copies).toBe(0);
    expect(svc.connection(T0)).toEqual({ state: 'incomplete', missing: ['BACKUP_KEY_SECRET'], keepDays: 30, busy: false, late: false });
    // Sunday 27 December to Saturday 2 January is one week.
    expect(svc.toTell(T0)).toEqual([{ kind: 'unset', since: '2026-12-27' }]);
    expect(svc.toTell(Date.parse('2027-01-02T23:00:00Z'))).toEqual([{ kind: 'unset', since: '2026-12-27' }]);
    expect(svc.toTell(Date.parse('2027-01-03T01:00:00Z'))).toEqual([{ kind: 'unset', since: '2027-01-03' }]);
    expect(setUp({ BACKUP_URL: undefined, BACKUP_KEY_ID: undefined, BACKUP_KEY_SECRET: undefined }).svc.connection(T0).state).toBe('off');
  });

  it('a sandbox and a laptop are left alone', async () => {
    expect(setUp({ GLOS_ENV: 'sandbox', BACKUP_URL: undefined }).svc.toTell(T0)).toEqual([]);
    const { svc, did } = setUp({ DATABASE_URL: undefined });
    await svc.look(T0);
    expect(svc.begin(T0)).toMatchObject({ state: 'nodatabase', busy: false });
    expect(svc.toTell(T0)).toEqual([]);
    expect(did.copies).toBe(0);
  });
});
