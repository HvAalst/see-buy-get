import { ATTENTION_MOST, HubAttentionService } from './hub-attention.service';
import { hoursAtHub, overDwell, waitedLongForDriver, waitingForDriverSince } from './hub-attention';
import { HubCheckInService } from './hub-check-in.service';
import type { MdpService } from './mdp.service';
import type { ParcelService } from './parcel.service';
import type { ToteService } from './tote.service';
import type { Parcel, Tote } from './pudo.types';
import { BAGS_WAITING_H, MDP_DWELL_H } from './pudo.config';

/*
 * 2026-12-08 — WHAT NEEDS ATTENTION AT A HUB (hub plan part 6). Held to here: one list at a standard hub or a sort centre — held
 * units, moves owed, new labels due, short and extra from check-in, parcels over the dwell limit, bags no driver came for, bags held
 * for room — each with the act that clears it, a parcel or bag once, under the first that holds it; nothing at a small hub; the
 * dwell and bag-wait rules the same as staff's flags; never a person's name.
 */
const H = 3_600_000;
const NOW = Date.parse('2026-12-08T12:00:00Z');
const ago = (hours: number) => new Date(NOW - hours * H).toISOString();
const hold = (hours: number) => ({ since: ago(hours), finding: 'wrap_cut' as const, stage: 'delivery' as const, exceptionId: 'ex_1', where: 'at Central Sort' });

type P = Partial<Parcel> & { parcelId: string };
type T = Partial<Tote> & { code: string };

describe('a hub’s “Needs attention” list (hub plan part 6)', () => {
  let parcels: Map<string, P>;
  let bags: T[];
  let moves: Array<Record<string, unknown>>;
  let level: 'thin' | 'standard' | 'sort_centre';
  let checkIns: HubCheckInService;
  let svc: HubAttentionService;
  const say = (s: unknown) => (typeof s === 'string' ? s : `said:${JSON.stringify(s)}`);

  const parcel = (parcelId: string, over: Partial<Parcel> = {}): P => ({ parcelId, status: 'At_MDP', atMdpId: 'MDP-1', scans: [{ status: 'At_MDP', at: ago(1), by: 'Central Sort' }] as never, ...over });
  const put = (p: P) => parcels.set(p.parcelId, p);

  beforeEach(() => {
    parcels = new Map();
    bags = [];
    moves = [];
    level = 'standard';
    checkIns = new HubCheckInService();
    svc = new HubAttentionService(
      {
        require: (id: string) => ({ mdpId: id, name: 'Central Sort' }),
        levelOf: () => ({ level }),
        movesOf: () => moves,
      } as unknown as MdpService,
      {
        atHub: (id: string, status?: string) => [...parcels.values()].filter((p) => p.atMdpId === id && (!status || p.status === status)),
        get: (id: string) => {
          const p = parcels.get(id);
          if (!p) throw new Error('not found');
          return p;
        },
      } as unknown as ParcelService,
      { atLocation: (id: string) => bags.filter((t) => t.locationId === id) } as unknown as ToteService,
      checkIns,
    );
  });

  it('is off at a small hub: nothing new there', () => {
    level = 'thin';
    put(parcel('P-LATE', { scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 5) }] as never }));
    expect(svc.of('MDP-1', say, NOW)).toEqual({ mdpId: 'MDP-1', level: 'thin', on: false, count: 0, items: [] });
    level = 'sort_centre';
    expect(svc.of('MDP-1', say, NOW)).toMatchObject({ level: 'sort_centre', on: true, count: 1 });
  });

  it('lists each kind with the act that clears it, in order — held, moves, new labels, short and extra, late, no driver, no room', () => {
    put(parcel('P-HELD', { held: hold(2) }));
    bags.push({ code: 'BAG-HELD', locationId: 'MDP-1', status: 'filling', parcels: [], held: hold(3) });
    moves.push({ moveId: 'mv_1', mdpId: 'MDP-1', kind: 'move', parcelId: 'P-MOVED', from: 'BAG-A', to: 'BAG-B', at: ago(1), why: { key: 'refuse.mdp.parcelHeld' } });
    put(parcel('P-NEW', { returnOf: { parcelId: 'P-OLD', atMdpId: 'MDP-1', at: ago(4) } }));
    put(parcel('P-LATE', { scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 1) }] as never }));
    put(parcel('P-LATE-BAGGED', { toteId: 't_out', scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 2) }] as never }));
    put(parcel('P-FRESH'));
    bags.push({ code: 'BAG-OUT', toteId: 't_out', locationId: 'MDP-1', status: 'filling', parcels: ['P-LATE-BAGGED'] });
    bags.push({ code: 'BAG-WAIT', locationId: 'MDP-1', status: 'available', parcels: ['X'], sealedAt: ago(BAGS_WAITING_H + 1), destinationLabel: 'Nakuru' });
    bags.push({ code: 'BAG-FRESH', locationId: 'MDP-1', status: 'available', parcels: ['X'], sealedAt: ago(1) });
    bags.push({ code: 'BAG-ROOM', locationId: 'MDP-1', status: 'available', parcels: ['X'], sealedAt: ago(BAGS_WAITING_H + 9), waitsForRoom: { hubId: 'MDP-2', hubName: 'Eldoret Hub', since: ago(1), opensAt: ago(-5) } });
    bags.push({ code: 'BAG-ELSEWHERE', locationId: 'MDP-2', status: 'available', parcels: ['X'], sealedAt: ago(BAGS_WAITING_H + 1) });
    const c = checkIns.open('MDP-1', { code: 'BAG-IN', toteId: 't_in' }, ['P-SHORT', 'P-THERE'], { closureId: 'c', kind: 'photo', closedBy: { did: 'did:shop:1', name: 'Amina', place: 'Duka One' } } as never, 'Otieno', NOW - 3 * H);
    put(parcel('P-SHORT'));
    checkIns.scan('MDP-1', 'BAG-IN', 'P-THERE', 'Otieno', NOW - 3 * H);
    checkIns.scan('MDP-1', 'BAG-IN', 'P-EXTRA', 'Otieno', NOW - 3 * H);
    checkIns.close('MDP-1', 'BAG-IN', 'Otieno', NOW - 2 * H);

    const view = svc.of('MDP-1', say, NOW);
    expect(view).toMatchObject({ mdpId: 'MDP-1', level: 'standard', on: true, count: 10 });
    expect(view.items.map((r) => [r.kind, r.act, r.parcelId ?? r.bag])).toEqual([
      ['held', 'apart', 'BAG-HELD'],
      ['held', 'apart', 'P-HELD'],
      ['move', 'done', 'P-MOVED'],
      ['relabel', 'print', 'P-NEW'],
      ['short', 'seen', 'P-SHORT'],
      ['extra', 'seen', 'P-EXTRA'],
      ['late', 'load', 'P-LATE-BAGGED'],
      ['late', 'sort', 'P-LATE'],
      ['driver', 'load', 'BAG-WAIT'],
      ['room', 'wait', 'BAG-ROOM'],
    ]);
    const row = (id: string) => view.items.find((r) => (r.parcelId ?? r.bag) === id)!;
    expect(row('P-HELD')).toMatchObject({ since: ago(2), held: { finding: 'wrap_cut', where: 'at Central Sort' } });
    expect(row('P-MOVED').move).toMatchObject({ moveId: 'mv_1', kind: 'move', from: 'BAG-A', to: 'BAG-B', why: 'said:{"key":"refuse.mdp.parcelHeld"}' });
    expect(row('P-MOVED').move).not.toHaveProperty('mdpId');
    expect(row('P-NEW')).toMatchObject({ oldId: 'P-OLD', since: ago(4) });
    expect(row('P-SHORT')).toMatchObject({ bag: 'BAG-IN', checkInId: c.checkInId, fromPlace: 'Duka One', since: ago(2) });
    expect(row('P-LATE-BAGGED')).toMatchObject({ bag: 'BAG-OUT', since: ago(MDP_DWELL_H + 2) });
    expect(row('BAG-WAIT')).toMatchObject({ to: 'Nakuru', since: ago(BAGS_WAITING_H + 1) });
    expect(row('BAG-ROOM')).toMatchObject({ to: 'Eldoret Hub', opensAt: ago(-5), since: ago(1) });
    // Never a person's name: the closer, the people who checked it in.
    expect(JSON.stringify(view)).not.toMatch(/Amina|Otieno/);
  });

  it('2026-12-09 — lists a box kept aside for its return load’s driver and a parcel set aside for abroad, each with its act (the owner’s answer H5)', () => {
    const handovers = [
      { parcelId: 'P-BACK-WAIT', size: 'M', calledOffAt: ago(3), load: { freightId: 'f1', code: 'LD-1', status: 'available', driverName: 'Juma' } },
      { parcelId: 'P-BACK-TAKEN', size: 'S', calledOffAt: ago(2), load: { freightId: 'f2', code: 'LD-2', status: 'claimed', driverName: 'Juma' } },
    ];
    const withCallOffs = new HubAttentionService(
      (svc as unknown as { mdps: MdpService }).mdps,
      (svc as unknown as { parcels: ParcelService }).parcels,
      (svc as unknown as { totes: ToteService }).totes,
      checkIns,
      { handoversAt: (id: string) => (id === 'MDP-1' ? handovers : []) } as never,
    );
    const border = (over: Record<string, unknown> = {}) => ({ from: 'KE', to: 'NL', departure: { mdpId: 'MDP-1' }, arrival: { mdpId: 'MDP-9' }, carrier: { name: 'Sky Forwarders' }, ...over }) as never;
    put(parcel('P-ABROAD', { border: border(), scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 4) }] as never }));
    put(parcel('P-ABROAD-HANDED', { border: border({ handed: { at: ago(1), reference: 'AWB-1' } }) }));
    put(parcel('P-ABROAD-ELSEWHERE', { border: border({ departure: { mdpId: 'MDP-7' } }) }));
    put(parcel('P-ABROAD-HELD', { border: border(), held: hold(1) }));
    const view = withCallOffs.of('MDP-1', say, NOW);
    expect(view.items.map((r) => [r.kind, r.act, r.parcelId])).toEqual([
      ['held', 'apart', 'P-ABROAD-HELD'],
      ['handover', 'wait', 'P-BACK-WAIT'],
      ['handover', 'hand', 'P-BACK-TAKEN'],
      // Over the dwell limit as well, but never "Sort it": it is not sorted here.
      ['abroad', 'carrier', 'P-ABROAD'],
    ]);
    const row = (id: string) => view.items.find((r) => r.parcelId === id)!;
    expect(row('P-BACK-WAIT')).toMatchObject({ load: 'LD-1', since: ago(3) });
    expect(row('P-BACK-TAKEN')).toMatchObject({ load: 'LD-2', since: ago(2) });
    expect(row('P-ABROAD')).toMatchObject({ carrier: 'Sky Forwarders', to: 'NL', since: ago(MDP_DWELL_H + 4) });
    // Never a person's name: the driver who took the load is not on the list.
    expect(JSON.stringify(view)).not.toMatch(/Juma/);
  });

  it('lists a parcel or bag once, under the first that holds it', () => {
    // Held and late: held. Called off here and late: a new label. A move owed and late: the move. Short and late: short.
    put(parcel('P-1', { held: hold(1), scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 1) }] as never }));
    put(parcel('P-2', { returnOf: { parcelId: 'P-OLD', atMdpId: 'MDP-1', at: ago(1) }, scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 1) }] as never }));
    put(parcel('P-3', { scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 1) }] as never }));
    moves.push({ moveId: 'mv_3', mdpId: 'MDP-1', kind: 'out', parcelId: 'P-3', at: ago(1) });
    put(parcel('P-4', { scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 1) }] as never }));
    checkIns.open('MDP-1', { code: 'BAG-IN', toteId: 't_in' }, ['P-4'], undefined, 'Otieno', NOW - 2 * H);
    checkIns.close('MDP-1', 'BAG-IN', 'Otieno', NOW - H);
    // A bag held, and held for seal by a move with no signal: held.
    bags.push({ code: 'BAG-H', locationId: 'MDP-1', status: 'filling', parcels: [], held: hold(1) });
    moves.push({ moveId: 'mv_h', mdpId: 'MDP-1', kind: 'held', bag: 'BAG-H', at: ago(1) });
    const view = svc.of('MDP-1', say, NOW);
    expect(view.items.map((r) => [r.kind, r.parcelId ?? r.bag])).toEqual([
      ['held', 'P-1'],
      ['held', 'BAG-H'],
      ['move', 'P-3'],
      ['relabel', 'P-2'],
      ['short', 'P-4'],
    ]);
  });

  it('takes a short or extra parcel off once it is sorted here, or seen to by the hub’s people; a short one gone from the hub too', () => {
    put(parcel('P-A'));
    put(parcel('P-B'));
    put(parcel('P-C'));
    const c = checkIns.open('MDP-1', { code: 'BAG-IN', toteId: 't_in' }, ['P-A', 'P-B', 'P-C'], undefined, 'Otieno', NOW - 2 * H);
    checkIns.scan('MDP-1', 'BAG-IN', 'X-1', 'Otieno', NOW - 2 * H);
    checkIns.close('MDP-1', 'BAG-IN', 'Otieno', NOW - H);
    const ids = () => svc.of('MDP-1', say, NOW).items.map((r) => r.parcelId);
    expect(ids()).toEqual(['P-A', 'P-B', 'P-C', 'X-1']);
    // Found: sorted here since.
    checkIns.sorted('MDP-1', 'P-A', 'Otieno', NOW);
    // Gone from this hub in the records (sent on, declared lost).
    parcels.set('P-B', parcel('P-B', { status: 'On_Bus', atMdpId: undefined }));
    expect(ids()).toEqual(['P-C', 'X-1']);
    // Seen to by one of the hub's people: the list as it is then, without it.
    expect(svc.seeTo('MDP-1', c.checkInId, 'x-1', 'Wanjiru', say, NOW).items.map((r) => r.parcelId)).toEqual(['P-C']);
    // Said again: nothing more. Not short or extra there, another hub's, an unknown check-in: refused.
    expect(svc.seeTo('MDP-1', c.checkInId, 'X-1', 'Wanjiru', say, NOW).count).toBe(1);
    expect(() => svc.seeTo('MDP-1', c.checkInId, 'P-NOT', 'Wanjiru', say, NOW)).toThrow(/not short or extra/);
    expect(() => svc.seeTo('MDP-2', c.checkInId, 'P-C', 'Wanjiru', say, NOW)).toThrow(/not short or extra/);
    expect(() => svc.seeTo('MDP-1', 'ci_none', 'P-C', 'Wanjiru', say, NOW)).toThrow(/not short or extra/);
    expect(checkIns.of('MDP-1', NOW).closed[0].seenTo).toEqual([{ parcelId: 'X-1', by: 'Wanjiru', at: new Date(NOW).toISOString() }]);
    expect(checkIns.of('MDP-1', NOW).closed[0].found).toEqual([{ parcelId: 'P-A', at: new Date(NOW).toISOString() }]);
  });

  it('counts every row, and carries at most ATTENTION_MOST', () => {
    for (let i = 0; i < ATTENTION_MOST + 5; i += 1) put(parcel(`P-${String(i).padStart(4, '0')}`, { scans: [{ status: 'At_MDP', at: ago(MDP_DWELL_H + 1) }] as never }));
    const view = svc.of('MDP-1', say, NOW);
    expect(view).toMatchObject({ count: ATTENTION_MOST + 5, cut: true });
    expect(view.items).toHaveLength(ATTENTION_MOST);
  });
});

describe('one rule for the hub’s list and staff’s flags (hub-attention.ts)', () => {
  it('a parcel is over the dwell limit past MDP_DWELL_H since its last scan, and not at it', () => {
    const at = (hours: number) => ({ scans: [{ at: ago(hours) }] as never });
    expect(hoursAtHub(at(3), NOW)).toBe(3);
    expect(overDwell(at(MDP_DWELL_H), NOW)).toBe(false);
    expect(overDwell(at(MDP_DWELL_H + 0.01), NOW)).toBe(true);
    expect(overDwell({ scans: [] as never }, NOW)).toBe(false);
  });

  it('a bag waits for a driver while offered or claimed, never held for room or under the tamper protocol; long past BAGS_WAITING_H', () => {
    const b = { status: 'available' as const, sealedAt: ago(2), availableAt: ago(1) };
    expect(waitingForDriverSince(b)).toBe(ago(2));
    expect(waitingForDriverSince({ ...b, sealedAt: undefined })).toBe(ago(1));
    expect(waitingForDriverSince({ ...b, status: 'claimed' })).toBe(ago(2));
    expect(waitingForDriverSince({ ...b, status: 'filling' })).toBeUndefined();
    expect(waitingForDriverSince({ ...b, waitsForRoom: { hubId: 'h', hubName: 'h', since: ago(1) } })).toBeUndefined();
    expect(waitingForDriverSince({ ...b, held: hold(1) })).toBeUndefined();
    expect(waitedLongForDriver(BAGS_WAITING_H)).toBe(false);
    expect(waitedLongForDriver(BAGS_WAITING_H + 0.1)).toBe(true);
  });
});
