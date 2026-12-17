import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { weekDayName } from '../../shared/shopWeek';
import './english';
import type { HubCutOffsView } from './outOnTime';
import type { ToteView } from './types';
import { boardStops, COUNTDOWN_MOST_MIN, cutOffWords, deskShows, fillWords, lateBags, lateWords, minutesTo, outboundCount, soonestCutOff, wallEnds, wallLosesRole, wallOffered, type HubAttentionView } from './wall';

/*
 * 2026-12-09 — THE FLOOR AT A GLANCE (hub plan part 8): what the desk beside the scanning and the wall board say, from the reads the
 * floor already has. Held to here: each next stop with bags on the floor, once, with its bay, its fullest open bag, its bags waiting
 * and its late ones; the soonest cut-off first; a cut-off said as minutes to go, now, or — far off — its day; fill as a number and a
 * word; late bags from the attention list, each bag once, the oldest first; and no field that could carry a person's name.
 */

const NOW = Date.parse('2026-12-09T10:00:00.000Z');
const bag = (code: string, over: Partial<ToteView> = {}): ToteView => ({ toteId: `t-${code}`, code, status: 'filling', locationId: 'MDP-1', destinationNodeId: 'SHOP-A', destinationLabel: 'Duka A', parcels: [], unitsUsed: 0, weightKg: 0, ...over });
const CUT_OFFS: HubCutOffsView = {
  mdpId: 'MDP-1',
  required: true,
  missing: false,
  stops: [
    { nextStopId: 'SHOP-A', label: 'Duka A', kind: 'pudo', bay: 'Bay 4', days: { wed: '10:25' }, next: { day: '2026-12-09', weekday: 'wed', clock: '10:25', at: '2026-12-09T10:25:00.000Z', soon: true }, bags: 2, parcels: 5 },
    { nextStopId: 'MDP-2', label: 'Nakuru Hub', kind: 'mdp', days: { wed: '16:00' }, next: { day: '2026-12-09', weekday: 'wed', clock: '16:00', at: '2026-12-09T16:00:00.000Z' }, bags: 1, parcels: 2 },
    { nextStopId: 'MDP-3', label: 'Eldoret Hub', kind: 'mdp', days: {}, bags: 0, parcels: 0 },
  ],
};
const attention = (items: HubAttentionView['items']): HubAttentionView => ({ mdpId: 'MDP-1', level: 'sort_centre', on: true, count: items.length, items });

describe('the late bags, from what needs attention', () => {
  it('a closed bag no driver came for and a bag holding a parcel too long — each bag once, the oldest first; nothing else', () => {
    const late = lateBags(
      attention([
        { kind: 'driver', act: 'load', bag: 'BAG-9', to: 'Nakuru Hub', since: '2026-12-09T08:00:00.000Z' },
        { kind: 'late', act: 'load', parcelId: 'P1', bag: 'BAG-2', since: '2026-12-09T06:00:00.000Z' },
        { kind: 'late', act: 'load', parcelId: 'P2', bag: 'bag-2', since: '2026-12-09T05:00:00.000Z' },
        // A parcel not in a bag is sorted, not loaded: not a late bag.
        { kind: 'late', act: 'sort', parcelId: 'P3', since: '2026-12-09T04:00:00.000Z' },
        { kind: 'room', act: 'wait', bag: 'BAG-5', to: 'Thika Hub', since: '2026-12-09T03:00:00.000Z' },
        { kind: 'held', act: 'apart', bag: 'BAG-6', since: '2026-12-09T03:00:00.000Z' },
      ]),
    );
    expect(late).toEqual([
      { bag: 'bag-2', since: '2026-12-09T05:00:00.000Z', why: 'late' },
      { bag: 'BAG-9', to: 'Nakuru Hub', since: '2026-12-09T08:00:00.000Z', why: 'driver' },
    ]);
    expect(lateBags(null)).toEqual([]);
    expect(lateBags(attention([]))).toEqual([]);
  });

  it('says each in words: which bag, where it goes, why', () => {
    expect(lateWords({ bag: 'BAG-9', to: 'Nakuru Hub', since: '', why: 'driver' }, t)).toBe('Bag BAG-9 to Nakuru Hub: closed, and no driver has come for it');
    expect(lateWords({ bag: 'BAG-9', since: '', why: 'driver' }, t)).toBe('Bag BAG-9: closed, and no driver has come for it');
    expect(lateWords({ bag: 'BAG-2', since: '', why: 'late' }, t)).toBe('Bag BAG-2: a parcel in it has been on this floor too long');
  });
});

describe('each next stop on the board', () => {
  it('once, with its bay, its fullest open bag, its bags waiting, its next cut-off and its late bags — the soonest cut-off first', () => {
    const bags = [
      bag('BAG-1', { unitsUsed: 4, bay: 'Bay 4' }),
      bag('BAG-2', { unitsUsed: 8, bay: 'Bay 4' }),
      bag('BAG-3', { status: 'available', unitsUsed: 10, bay: 'Bay 4' }),
      bag('BAG-4', { status: 'claimed', destinationNodeId: 'MDP-2', destinationLabel: 'Nakuru Hub' }),
      bag('BAG-7', { destinationNodeId: 'MDP-7', destinationLabel: 'Thika Hub', unitsUsed: 20, capacityUnits: 40 }),
      // An empty bag, and one gone on the road: not on the floor going out.
      bag('BAG-8', { status: 'free', destinationNodeId: undefined, destinationLabel: undefined }),
      bag('BAG-9', { status: 'in_transit' }),
    ];
    const stops = boardStops(bags, CUT_OFFS, [{ bag: 'bag-3', since: '', why: 'driver' }]);
    expect(stops.map((s) => s.id)).toEqual(['SHOP-A', 'MDP-2', 'MDP-7']);
    expect(stops[0]).toEqual({ id: 'SHOP-A', stop: 'Duka A', bay: 'Bay 4', open: { code: 'BAG-2', pct: 80 }, filling: 2, closed: 1, late: 1, cutOff: { clock: '10:25', weekday: 'wed', at: '2026-12-09T10:25:00.000Z', soon: true } });
    expect(stops[1]).toMatchObject({ stop: 'Nakuru Hub', filling: 0, closed: 1, late: 0, cutOff: { clock: '16:00', soon: false } });
    expect(stops[1].open).toBeUndefined();
    expect(stops[1].bay).toBeUndefined();
    // A bigger bag's fill is of its own size; a stop with no cut-off comes after those with one.
    expect(stops[2]).toMatchObject({ stop: 'Thika Hub', open: { code: 'BAG-7', pct: 50 } });
    expect(stops[2].cutOff).toBeUndefined();
    expect(outboundCount(bags)).toBe(5);
    // Whichever bag is listed first, a stop with a cut-off comes before one with none.
    expect(boardStops([bags[4], bags[0]], CUT_OFFS).map((s) => s.id)).toEqual(['SHOP-A', 'MDP-7']);
    expect(boardStops(null, null)).toEqual([]);
  });

  it('carries nothing that could hold a person’s name: what, where and when only', () => {
    const keys = new Set(boardStops([bag('BAG-1', { bay: 'Bay 4' })], CUT_OFFS).flatMap((s) => Object.keys(s)));
    for (const k of keys) expect(['id', 'stop', 'bay', 'open', 'filling', 'closed', 'cutOff', 'late']).toContain(k);
  });
});

describe('the cut-off and the fill, in words', () => {
  it('the soonest cut-off of the hub, with its bay', () => {
    expect(soonestCutOff(CUT_OFFS)).toEqual({ stop: 'Bay 4 · Duka A', clock: '10:25', weekday: 'wed', at: '2026-12-09T10:25:00.000Z', soon: true });
    expect(soonestCutOff({ ...CUT_OFFS, stops: [CUT_OFFS.stops[2]] })).toBeNull();
    expect(soonestCutOff(null)).toBeNull();
  });

  it('minutes to go under two hours, now when past, and its day and time further off', () => {
    expect(minutesTo('2026-12-09T10:25:00.000Z', NOW)).toBe(25);
    expect(minutesTo('2026-12-09T10:00:30.000Z', NOW)).toBe(1);
    expect(minutesTo('2026-12-09T09:59:00.000Z', NOW)).toBe(0);
    expect(cutOffWords({ clock: '10:25', weekday: 'wed', at: '2026-12-09T10:25:00.000Z' }, NOW, t)).toBe('Cut-off 10:25: in 25 minutes');
    expect(cutOffWords({ clock: '10:01', weekday: 'wed', at: '2026-12-09T10:00:30.000Z' }, NOW, t)).toBe('Cut-off 10:01: in 1 minute');
    expect(cutOffWords({ clock: '10:00', weekday: 'wed', at: '2026-12-09T10:00:00.000Z' }, NOW, t)).toBe('Cut-off 10:00: now');
    const far = new Date(NOW + COUNTDOWN_MOST_MIN * 60_000).toISOString();
    expect(cutOffWords({ clock: '12:00', weekday: 'wed', at: far }, NOW, t)).toBe(`Cut-off ${weekDayName('wed', undefined, 'short')} 12:00`);
  });

  it('a bag’s fill as a number and a word — full said as such', () => {
    expect(fillWords(0, t)).toBe('0% full');
    expect(fillWords(80, t)).toBe('80% full');
    expect(fillWords(100, t)).toBe('Full');
  });
});

describe('who opens the wall board, when it ends, where a desk shows the floor', () => {
  it('the wall board on an open floor for the hub’s own sign-in and a supervisor — never a clerk', () => {
    expect([wallOffered(true, null), wallOffered(true, { role: 'supervisor' }), wallOffered(true, { role: 'clerk' }), wallOffered(true, {})]).toEqual([true, true, false, false]);
    expect([wallOffered(false, null), wallOffered(false, { role: 'supervisor' })]).toEqual([false, false]);
  });

  it('2026-12-09: a wall board whose supervisor was made a clerk ends; the hub’s own sign-in and a supervisor keep it (weakness A)', () => {
    expect([wallLosesRole(null), wallLosesRole({ role: 'supervisor' }), wallLosesRole({ role: 'clerk' }), wallLosesRole({})]).toEqual([false, false, true, true]);
    // The app ends it as it ends a wall whose sign-in ended — signed out, said why — and hands the board the live view's state.
    const app = readFileSync('src/apps/mdp/app.tsx', 'utf8');
    expect(app).toMatch(/if \(!wall \|\| state\.phase !== 'ready' \|\| !wallLosesRole\(state\.staff\)\) return;\s*keepWall\(null\);\s*setWall\(null\);\s*actions\.signOutSaying\(t\('mdp\.live\.wallClosed'\)\);/);
    expect(app).toMatch(/<WallBoard sbg=\{sbg\} hub=\{state\.hub\} onLeave=\{leaveWall\} live=\{state\.live\} \/>/);
  });

  it('ends where its sign-in does: at the sign-in and at the lock; it stays while the hub is open', () => {
    expect(['signin', 'locked', 'ready', 'boot', 'outdated'].map(wallEnds)).toEqual([true, true, false, false, false]);
  });

  it('beside the scanning on a wide screen, on an open floor, not while the phone is handed over', () => {
    const on = { wide: true, open: true, switching: false };
    expect(['sort', 'drop', 'load', 'home', 'arrivals', 'settings', 'print', 'newtote'].filter((screen) => deskShows({ ...on, screen }))).toEqual(['sort', 'drop', 'load']);
    expect([deskShows({ ...on, screen: 'sort', wide: false }), deskShows({ ...on, screen: 'sort', open: false }), deskShows({ ...on, screen: 'sort', switching: true })]).toEqual([false, false, false]);
  });
});
