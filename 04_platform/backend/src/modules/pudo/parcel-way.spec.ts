import { publicWayOf, wayKindOf, wayStateOf } from './parcel-way';

/** 2026-12-13 — a parcel's way as its sender and receiver read it (parcel-way.ts). */
describe('a parcel’s way, stop by stop', () => {
  const hops = [
    { type: 'pudo' as const, label: 'Duka Moja' },
    { type: 'mdp' as const, label: 'Nakuru Hub' },
    { type: 'mdp' as const, label: 'Kisumu Hub' },
    { type: 'pudo' as const, label: 'Mfano Mini-Market' },
  ];
  const states = (w: ReturnType<typeof publicWayOf>) => w?.stops.map((s) => s.state);

  it('names each stop’s kind as the reader is told it', () => {
    expect([wayKindOf('pudo'), wayKindOf('mdp'), wayKindOf('dock')]).toEqual(['shop', 'hub', 'dock']);
    // Staff read it standing: the stop last reached is where it is.
    expect([0, 1, 2, 3].map((i) => wayStateOf(i, 1, false))).toEqual(['passed', 'here', 'next', 'later']);
  });

  it('booked and not yet taken in: the first shop is next, said as the route planned now', () => {
    const w = publicWayOf({ hops, status: 'Created', kept: false });
    expect(states(w)).toEqual(['next', 'later', 'later', 'later']);
    expect(w).toMatchObject({ kept: false, moving: false });
  });

  it('at a hub: the stops before it passed, it here, the next hub next', () => {
    expect(states(publicWayOf({ hops, status: 'At_MDP', kept: true, at: 1 }))).toEqual(['passed', 'here', 'next', 'later']);
  });

  it('on the road: the stop it left is passed, not "here", and the one it is driven to is next', () => {
    const w = publicWayOf({ hops, status: 'On_Bus', kept: true, at: 2 });
    expect(states(w)).toEqual(['passed', 'passed', 'passed', 'next']);
    expect(w?.moving).toBe(true);
  });

  it('ready to collect or collected: at its last shop, whatever the plan last noted', () => {
    expect(states(publicWayOf({ hops, status: 'Ready_For_Pickup', kept: true, at: 2 }))).toEqual(['passed', 'passed', 'passed', 'here']);
    expect(states(publicWayOf({ hops, status: 'Delivered', kept: true, at: 3 }))).toEqual(['passed', 'passed', 'passed', 'here']);
  });

  it('sent another way: the place it is going to now, while it is still on its way', () => {
    expect(publicWayOf({ hops, status: 'On_Bus', kept: true, at: 1, heading: 'Kericho Hub' })?.headingTo).toBe('Kericho Hub');
    expect(publicWayOf({ hops, status: 'Ready_For_Pickup', kept: true, at: 3, heading: 'Kericho Hub' })?.headingTo).toBeUndefined();
  });

  it('never names a store’s own dispatch, and shows no way for one stop or a parcel no longer on its way', () => {
    const fromDock = publicWayOf({ hops: [{ type: 'dock', label: 'Back door, Godown 4, Industrial Area' }, ...hops.slice(1)], status: 'At_MDP', kept: true, at: 1 });
    expect(fromDock?.stops[0]).toEqual({ label: '', kind: 'dock', state: 'passed' });
    expect(publicWayOf({ hops: hops.slice(0, 1), status: 'At_PUDO', kept: true, at: 0 })).toBeUndefined();
    for (const status of ['Disputed', 'Voided', 'Returned', 'Lost'] as const) expect(publicWayOf({ hops, status, kept: true, at: 1 })).toBeUndefined();
  });

  it('says a hub by its name and the town it stands in, a shop by its name alone', () => {
    const withIds = [
      { type: 'pudo' as const, id: 'shop-1', label: 'Duka Moja' },
      { type: 'mdp' as const, id: 'hub-1', label: 'Rift Sorting Ltd' },
      { type: 'mdp' as const, id: 'hub-gone', label: 'Kisumu Hub' },
      { type: 'pudo' as const, id: 'shop-2', label: 'Mfano Mini-Market' },
    ];
    const asked: string[] = [];
    const townOf = (id: string) => (asked.push(id), id === 'hub-1' ? 'Nakuru' : undefined);
    const w = publicWayOf({ hops: withIds, status: 'At_MDP', kept: true, at: 1, townOf });
    expect(w?.stops.map((s) => s.town)).toEqual([undefined, 'Nakuru', undefined, undefined]);
    expect(w?.stops[1]).toEqual({ label: 'Rift Sorting Ltd', kind: 'hub', state: 'here', town: 'Nakuru' });
    // Only hubs are asked: a shop is said by its name, as it stands on the network's map.
    expect(asked).toEqual(['hub-1', 'hub-gone']);
  });
});
