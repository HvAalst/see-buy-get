// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import './english';
import { offlineFetch, outboxItems } from '../../shared/outbox';
import { comingFromTable, floorQueueOf, isKeptFloorStep, keepMoves, keepTable, moveLine, moveOfDrop, moveOfSort, movesFromServer, readMoves, readTable, receivedFromTable, sortFromTable, tableIsStale, withMove, type SortTable } from './keptSort';

/*
 * 2026-12-08 — SORTING AND RECEIVING WITH NO SIGNAL (hub plan part 2; the owner, D2: "Yes, thin + standard"). Held to here: a
 * scan answered from the kept table — the bag for its stop with room, counted so the next scan sees it full, a whole bag for a
 * far hub never taking a next-stop parcel, set aside where no bag is known, for its own counter, or for a parcel the table does
 * not have; the server's answers to kept steps turned into the moves to make, and the slot said by its name; and the two kept
 * steps — a sort that says `kept`, a bag received without a driver's pass — waiting on the phone, while an ordinary sort and a
 * bag from another country never do.
 */

const ORIGIN = 'https://api.example';

function aTable(over: Partial<SortTable> = {}): SortTable {
  return {
    mdpId: 'MDP-1',
    at: new Date().toISOString(),
    capacity: 10,
    stops: [
      { id: 'SHOP-A', label: 'Duka A', kind: 'pudo', bay: 'Bay 4' },
      { id: 'MDP-2', label: 'Hub Two', kind: 'mdp' },
      { id: 'COUNTER', label: 'Our counter', kind: 'counter' },
    ],
    bags: [
      { code: 'BAG-1', toteId: 't1', to: 'SHOP-A', units: 8 },
      { code: 'BAG-2', toteId: 't2', to: 'MDP-2', through: 'MDP-9', units: 0 },
    ],
    parcels: [
      { parcelId: 'P1', units: 1, to: 'SHOP-A' },
      { parcelId: 'P2', units: 1, to: 'SHOP-A' },
      { parcelId: 'P3', units: 1, to: 'SHOP-A' },
      { parcelId: 'P4', units: 1, to: 'MDP-2' },
      // Set aside by the server (held, or a sort would refuse it), though its stop has a bag with room.
      { parcelId: 'P5', units: 1, to: 'SHOP-A', aside: true },
      { parcelId: 'P6', units: 1, to: 'COUNTER' },
      { parcelId: 'P7', units: 1, inBag: 'BAG-1' },
      { parcelId: 'P8', units: 1, to: 'SHOP-A' },
    ],
    coming: [{ code: 'BAG-IN', toteId: 't9', closedWith: 'seal', parcels: ['P8'] }],
    ...over,
  };
}

describe('a scan answered from the kept sort table', () => {
  it('puts it in the bag for its stop with room, said with its bay — and counts it, so the bag fills on the phone', () => {
    const first = sortFromTable(aTable(), 'p1');
    expect(first.answer).toMatchObject({ kind: 'bag', parcelId: 'P1', bag: 'BAG-1', stop: { bay: 'Bay 4' } });
    expect(first.table.bags[0].units).toBe(9);
    expect(first.table.parcels.find((p) => p.parcelId === 'P1')?.inBag).toBe('BAG-1');
    const second = sortFromTable(first.table, 'P2');
    expect(second.answer).toMatchObject({ kind: 'bag', bag: 'BAG-1' });
    // The bag is full now: the third is set aside for its stop, never put in a bag that would not take it.
    const third = sortFromTable(second.table, 'P3');
    expect(third.answer).toMatchObject({ kind: 'aside', parcelId: 'P3', stop: { id: 'SHOP-A' } });
    expect(third.table).toBe(second.table);
  });

  it('2026-12-08 — fills a bigger bag to its own size, not the standard one (hub plan part 3)', () => {
    const big = aTable({ bags: [{ code: 'CAGE-1', toteId: 'c1', to: 'SHOP-A', units: 9, capacity: 40 }] });
    const first = sortFromTable(big, 'P1');
    expect(first.answer).toMatchObject({ kind: 'bag', bag: 'CAGE-1' });
    expect(sortFromTable(first.table, 'P2').answer).toMatchObject({ kind: 'bag', bag: 'CAGE-1' });
  });

  it('never puts a next-stop parcel in a whole bag for a far hub', () => {
    expect(sortFromTable(aTable(), 'P4').answer).toMatchObject({ kind: 'aside', stop: { id: 'MDP-2' } });
  });

  it('sets aside a parcel a sort would not bag, one for its own counter (the server gives the slot) and one it does not have', () => {
    expect(sortFromTable(aTable(), 'P5').answer).toMatchObject({ kind: 'aside', parcelId: 'P5' });
    // Even where a bag stood filling for the counter: a counter's parcel goes on its shelf, by the slot only the server gives.
    const withCounterBag = aTable({ bags: [...aTable().bags, { code: 'BAG-C', toteId: 'tc', to: 'COUNTER', units: 0 }] });
    expect(sortFromTable(withCounterBag, 'P6').answer).toMatchObject({ kind: 'aside', stop: { kind: 'counter' } });
    expect(sortFromTable(aTable(), 'NOPE').answer).toEqual({ kind: 'aside', parcelId: 'NOPE' });
  });

  it('answers a parcel already in a bag with that bag, and counts nothing again', () => {
    const table = aTable();
    const again = sortFromTable(table, 'P7');
    expect(again.answer).toMatchObject({ kind: 'bag', bag: 'BAG-1' });
    expect(again.table).toBe(table);
  });

  it('receives a bag coming in off the table, its parcels to sort; the floor is what is in no bag and not still coming', () => {
    const table = aTable();
    expect(comingFromTable(table, 'bag-in')).toMatchObject({ closedWith: 'seal' });
    expect(comingFromTable(table, '')).toBeUndefined();
    expect(floorQueueOf(table)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    const got = receivedFromTable(table, 'BAG-IN');
    expect(got.parcels).toEqual(['P8']);
    expect(got.table.coming).toEqual([]);
    expect(floorQueueOf(got.table)).toContain('P8');
  });
});

describe('the table and the moves kept on the phone', () => {
  beforeEach(() => localStorage.clear());

  it('2026-12-08 — keeps each move under the id the server gave, one per parcel, and reads the hub’s list as the server keeps it', () => {
    expect(moveOfSort({ parcelId: 'P1', toteCode: 'BAG-3', moveFrom: 'BAG-1', moveId: 'mv_1' }, 'P1')?.id).toBe('mv_1');
    expect(moveOfSort({ parcelId: 'P9', aside: { code: 'NOT_FOUND' }, moveId: 'mv_2' }, 'P9')?.id).toBe('mv_2');
    expect(moveOfDrop({ code: 'BAG-9', held: { why: 'Held.' }, moveId: 'mv_3' })?.id).toBe('mv_3');
    // A newer move for the same parcel replaces the last, as on the server.
    const two = withMove([{ id: 'mv_1', kind: 'move', parcelId: 'P1', from: 'BAG-1', to: 'BAG-3' }, { id: 'mv_3', kind: 'held', bag: 'BAG-9' }], { id: 'mv_4', kind: 'out', parcelId: 'P1', from: 'BAG-3' });
    expect(two.map((m) => m.id)).toEqual(['mv_3', 'mv_4']);
    expect(movesFromServer({ items: [{ moveId: 'mv_5', kind: 'shelf', parcelId: 'P6', slot: 'Green-3', at: 'x', why: '' }, { moveId: 7, kind: 'put' }, { moveId: 'mv_6', kind: 'fly' }] })).toEqual([{ id: 'mv_5', kind: 'shelf', parcelId: 'P6', slot: 'Green-3' }]);
    expect(movesFromServer(null)).toBeNull();
  });

  it('keeps one table per hub, read again once it is old', () => {
    keepTable(aTable());
    expect(readTable('MDP-1')?.bags).toHaveLength(2);
    expect(readTable('MDP-2')).toBeNull();
    expect(tableIsStale(readTable('MDP-1'))).toBe(false);
    expect(tableIsStale(aTable({ at: new Date(Date.now() - 11 * 60_000).toISOString() }))).toBe(true);
    expect(tableIsStale(null)).toBe(true);
  });

  it('turns the server’s answers to kept sorts into the moves to make — and asks nothing where it went where the server put it', () => {
    expect(moveOfSort({ parcelId: 'P1', toteCode: 'BAG-3', moveFrom: 'BAG-1', bay: 'Bay 2' }, 'P1')).toMatchObject({ kind: 'move', from: 'BAG-1', to: 'BAG-3', bay: 'Bay 2' });
    expect(moveOfSort({ parcelId: 'P3', toteCode: 'BAG-3', fromAside: true }, 'P3')).toMatchObject({ kind: 'put', to: 'BAG-3' });
    expect(moveOfSort({ parcelId: 'P6', toteCode: '', counterSlot: 'Green-3', fromAside: true }, 'P6')).toMatchObject({ kind: 'shelf', slot: 'Green-3' });
    expect(moveOfSort({ parcelId: 'P9', aside: { code: 'UNIT_HELD', why: 'Held.' }, moveFrom: 'BAG-1' }, 'P9')).toMatchObject({ kind: 'out', from: 'BAG-1', why: 'Held.' });
    expect(moveOfSort({ parcelId: 'P1', toteCode: 'BAG-1' }, 'P1')).toBeNull();
    expect(moveOfSort(undefined, 'P1')).toBeNull();
    expect(moveOfDrop({ code: 'BAG-IN', emptied: [], held: { why: 'Held at once.' } })).toMatchObject({ kind: 'held', bag: 'BAG-IN', why: 'Held at once.' });
    expect(moveOfDrop({ code: 'BAG-IN', emptied: ['P8'] })).toBeNull();
  });

  it('keeps the moves through a closed page, the same move asked twice once', () => {
    const move = moveOfSort({ parcelId: 'P1', toteCode: 'BAG-3', moveFrom: 'BAG-1' }, 'P1')!;
    keepMoves('MDP-1', withMove(withMove([], move), move));
    expect(readMoves('MDP-1')).toHaveLength(1);
    expect(readMoves('MDP-2')).toEqual([]);
  });

  it('says each move, and a shelf’s slot by its name — never as stored', () => {
    expect(moveLine({ id: 'a', kind: 'move', parcelId: 'P1', from: 'BAG-1', to: 'BAG-3' }, t)).toBe('Move parcel P1 from bag BAG-1 to bag BAG-3');
    expect(moveLine({ id: 'b', kind: 'out', parcelId: 'P9' }, t)).toBe('Keep parcel P9 set aside');
    expect(moveLine({ id: 'c', kind: 'held', bag: 'BAG-IN' }, t)).toMatch(/^Bag BAG-IN is held/);
    expect(moveLine({ id: 'd', kind: 'shelf', parcelId: 'P6', slot: 'Green-3' }, t)).not.toMatch(/Green-3$/);
  });

  it('knows a kept floor step of this hub, and no other hub’s', () => {
    expect(isKeptFloorStep('/v1/sbg/mdps/MDP-1/sort', 'MDP-1')).toBe(true);
    expect(isKeptFloorStep('/v1/sbg/mdps/MDP-1/drop-bag', 'MDP-1')).toBe(true);
    expect(isKeptFloorStep('/v1/sbg/mdps/MDP-2/sort', 'MDP-1')).toBe(false);
    expect(isKeptFloorStep('/v1/sbg/totes/BAG-1/close', 'MDP-1')).toBe(false);
  });
});

describe('the two kept steps, with no signal', () => {
  beforeEach(() => localStorage.clear());
  const down = vi.fn(async () => {
    throw new TypeError('Failed to fetch');
  }) as unknown as typeof fetch;
  const send = (path: string, body: unknown) => offlineFetch(down, () => ORIGIN)(`${ORIGIN}${path}`, { method: 'POST', body: JSON.stringify(body) });

  it('keeps a sort that says it was kept, and never an ordinary one — that one is answered from the table instead', async () => {
    await expect(send('/v1/sbg/mdps/MDP-1/sort', { parcelId: 'P1' })).rejects.toThrow();
    expect(outboxItems()).toHaveLength(0);
    const kept = await send('/v1/sbg/mdps/MDP-1/sort', { parcelId: 'P1', kept: { bag: 'BAG-1' } });
    expect(kept.status).toBe(202);
    expect(outboxItems()[0]).toMatchObject({ path: '/v1/sbg/mdps/MDP-1/sort', body: { kept: { bag: 'BAG-1' } } });
  });

  it('keeps a bag received at the hub — and never one from another country, handed over on a driver’s pass', async () => {
    expect((await send('/v1/sbg/mdps/MDP-1/drop-bag', { code: 'BAG-IN', receipt: { photoRef: 'held:1', asClosed: true } })).status).toBe(202);
    await expect(send('/v1/sbg/mdps/MDP-1/drop-bag', { code: 'BAG-X', driverBadgeId: 'BDG-1', receipt: { photoRef: 'held:2', asClosed: true } })).rejects.toThrow();
    await expect(send('/v1/sbg/mdps/MDP-1/drop-bag', { code: 'BAG-Y', exceptions: [{ note: 'torn' }] })).rejects.toThrow();
    expect(outboxItems()).toHaveLength(1);
  });
});
