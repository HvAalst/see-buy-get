import { MdpService } from './mdp.service';
import { RoutePlanService } from './route-plan.service';
import type { Mdp, Parcel } from './pudo.types';

/*
 * 2026-12-09 — A PARCEL'S NEXT STOP, PAST A HUB SEEBUYGET STAFF STOPPED (the owner's S3; the weaknesses of 12-09, w-stop 3). A hub
 * staff stopped is sent no new bag: the parcel's kept plan does not send it there from the hub it is at — its next stop is chosen
 * again around it, as for a hub that is down — and once the hub may work again, the plan sends it there as before.
 */
describe('a parcel’s next stop by its plan, past a hub stopped by staff (w-stop 3)', () => {
  const hubs = new Map<string, Mdp>(
    [
      { mdpId: 'mdp_a', name: 'Hub A' },
      { mdpId: 'mdp_b', name: 'Hub B' },
    ].map((h) => [h.mdpId, h as unknown as Mdp]),
  );
  const down = new Set<string>();
  const mdps = {
    registerRouteKeeper: () => undefined,
    require: (id: string) => {
      const h = hubs.get(id);
      if (!h) throw new Error('No such hub');
      return h;
    },
    isApproved: () => true,
    notOpenYet: () => false,
    // MdpService's own rule: new work goes to a hub neither down nor stopped by staff.
    takesNew: (m: Mdp, now?: number) => MdpService.prototype.takesNew.call({ isDown: (h: Mdp) => down.has(h.mdpId), isStopped: MdpService.prototype.isStopped, recordHeld: () => false } as unknown as MdpService, m, now),
  };
  const keeper = new RoutePlanService({ registerRouteKeeper: () => undefined } as never, mdps as never, {} as never, { find: () => undefined } as never);

  /** A parcel at hub A whose plan goes on to hub B. */
  const parcel = { parcelId: 'PUD-1', destZone: 'South', plan: { hops: [{ type: 'mdp', id: 'mdp_a', label: 'Hub A', zone: 'North' }, { type: 'mdp', id: 'mdp_b', label: 'Hub B', zone: 'South' }], mdpRouted: true, pickupReadyAt: '', plannedAt: '', at: 0 } } as unknown as Parcel;

  afterEach(() => {
    down.clear();
    delete (hubs.get('mdp_b') as Mdp & { stoppedByStaff?: unknown }).stoppedByStaff;
  });

  it('sends it on to the next hub while that hub may work', () => {
    expect(keeper.sortTarget(parcel, 'mdp_a')).toEqual({ type: 'mdp', id: 'mdp_b', label: 'Hub B', zone: 'South' });
  });

  it('does not send it to a hub staff stopped: its next stop is chosen again around it, as for one down — and is sent there again once let work again', () => {
    const b = hubs.get('mdp_b')!;
    b.stoppedByStaff = { reason: 'Papers in question', at: new Date(Date.now() - 60_000).toISOString() };
    expect(keeper.sortTarget(parcel, 'mdp_a')).toBeUndefined();
    delete b.stoppedByStaff;
    expect(keeper.sortTarget(parcel, 'mdp_a')).toMatchObject({ id: 'mdp_b' });
    down.add('mdp_b');
    expect(keeper.sortTarget(parcel, 'mdp_a')).toBeUndefined();
  });
});
