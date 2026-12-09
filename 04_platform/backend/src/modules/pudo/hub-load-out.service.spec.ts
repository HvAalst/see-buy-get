import { HubLoadOutService, LOAD_OUT_KEPT_DAYS } from './hub-load-out.service';
import type { PersistentMap } from '../../foundation/store/persistent-map';
import type { HubLoadOutView } from './pudo.types';
import type { BagClosureService } from './bag-closure.service';
import type { DriverService } from './driver.service';
import type { FleetService } from './fleet.service';
import type { MdpService } from './mdp.service';
import type { NotificationService } from './notification.service';
import type { ToteService } from './tote.service';
import type { VehicleManifestService } from './vehicle-manifest.service';
import type { Tote } from './pudo.types';

/*
 * 2026-12-08 — A LOAD-OUT LIST (hub plan part 5). Held to here: it reads back what the hub's loads did — bags that left THIS hub
 * on ONE driver's vehicle, each trip once — with the vehicle's manifest, each bag's stop, seal and parcels; it refuses before it
 * keeps; the driver is told with one tap to it; a hub reads its own of the last day; a driver confirms their own, once.
 */
type Bag = Partial<Tote> & { code: string };

describe('a load-out list (hub plan part 5)', () => {
  const NOW = Date.parse('2026-12-08T10:00:00Z');
  let bags: Map<string, Bag>;
  let closings: Map<string, { closureId: string; kind: 'seal' | 'photo'; number?: string }>;
  let notify: jest.Mock;
  let manifest: unknown;
  let svc: HubLoadOutService;

  const bag = (code: string, over: Partial<Tote> = {}): Bag => ({ code, status: 'in_transit', loadedFrom: 'MDP-1', carriedBy: 'did:driver:juma', parcels: [`${code}-P1`, `${code}-P2`], destinationLabel: 'Nakuru', ...over });

  beforeEach(() => {
    bags = new Map();
    closings = new Map();
    notify = jest.fn(() => Promise.resolve());
    manifest = { manifestId: 'man_1', truckPlate: 'KDA 123A', trailerPlate: 'ZD 9', driverName: 'Juma', items: [{ kind: 'bag', ref: 'B-1', to: 'Nakuru Hub' }] };
    svc = new HubLoadOutService(
      { require: (id: string) => ({ mdpId: id, name: id === 'MDP-1' ? 'Central Sort' : 'Other Hub', did: `did:${id}` }) } as unknown as MdpService,
      { byCodeMaybe: (code: string) => bags.get(code.toUpperCase()) } as unknown as ToteService,
      { current: (t: Tote) => closings.get(t.code) } as unknown as BagClosureService,
      { get: () => ({ displayName: 'Juma the rider' }) } as unknown as DriverService,
      { vehicleForDriver: () => ({ plate: 'KBX 777' }) } as unknown as FleetService,
      {
        forDriver: () => {
          if (!manifest) throw new Error('on no shift');
          return manifest;
        },
      } as unknown as VehicleManifestService,
      { notify } as unknown as NotificationService,
    );
  });

  it('lists the bags loaded here onto one vehicle, with the manifest it is on, each bag’s stop, seal and parcels — and tells the driver', () => {
    bags.set('B-1', bag('B-1'));
    bags.set('B-2', bag('B-2', { destinationLabel: 'Eldoret', parcels: ['B-2-P1'] }));
    closings.set('B-1', { closureId: 'c1', kind: 'seal', number: 'KE 123' });
    closings.set('B-2', { closureId: 'c2', kind: 'photo' });
    const out = svc.finish('MDP-1', ['b-1', 'B-2', 'B-1'], 'Otieno', NOW);
    expect(out).toMatchObject({
      mdpId: 'MDP-1',
      hubName: 'Central Sort',
      driverDid: 'did:driver:juma',
      driverName: 'Juma',
      plate: 'KDA 123A',
      trailerPlate: 'ZD 9',
      manifestId: 'man_1',
      parcels: 3,
      by: 'Otieno',
      at: new Date(NOW).toISOString(),
      bags: [
        { code: 'B-1', to: 'Nakuru Hub', closedWith: 'seal', sealNumber: 'KE 123', parcels: ['B-1-P1', 'B-1-P2'] },
        { code: 'B-2', to: 'Eldoret', closedWith: 'photo', parcels: ['B-2-P1'] },
      ],
    });
    expect(out).not.toHaveProperty('closureIds');
    expect(out.confirmedAt).toBeUndefined();
    expect(notify).toHaveBeenCalledWith('did:driver:juma', expect.objectContaining({ kind: 'load_out', link: '/?go=load-out', tag: `load-out:${out.loadOutId}` }));
  });

  it('refuses before it keeps anything: not loaded here, off the vehicle, on a bus with no driver of ours, on two drivers, the same trip twice', () => {
    bags.set('B-1', bag('B-1'));
    bags.set('ELSE', bag('ELSE', { loadedFrom: 'MDP-2' }));
    bags.set('OFF', bag('OFF', { status: 'free' }));
    bags.set('BUS', bag('BUS', { carriedBy: undefined }));
    bags.set('TWO', bag('TWO', { carriedBy: 'did:driver:amina' }));
    closings.set('B-1', { closureId: 'c1', kind: 'seal', number: 'KE 1' });
    expect(() => svc.finish('MDP-1', ['ELSE'], 'Otieno', NOW)).toThrow(/not on a vehicle that left this hub/);
    expect(() => svc.finish('MDP-1', ['OFF'], 'Otieno', NOW)).toThrow(/not on a vehicle that left this hub/);
    expect(() => svc.finish('MDP-1', ['NOPE'], 'Otieno', NOW)).toThrow(/not on a vehicle that left this hub/);
    expect(() => svc.finish('MDP-1', ['BUS'], 'Otieno', NOW)).toThrow(/no SeeBuyGet driver/);
    expect(() => svc.finish('MDP-1', ['B-1', 'TWO'], 'Otieno', NOW)).toThrow(/more than one driver/);
    expect(() => svc.finish('MDP-1', [' '], 'Otieno', NOW)).toThrow(/at least one bag/);
    expect(svc.of('MDP-1', NOW).items).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
    svc.finish('MDP-1', ['B-1'], 'Otieno', NOW);
    expect(() => svc.finish('MDP-1', ['B-1'], 'Otieno', NOW + 1)).toThrow(/on a load-out list already/);
    // The same bag on its next trip (closed again) is a new line.
    closings.set('B-1', { closureId: 'c9', kind: 'photo' });
    expect(svc.finish('MDP-1', ['B-1'], 'Otieno', NOW + 2).bags[0]).toMatchObject({ code: 'B-1', closedWith: 'photo' });
  });

  it('on no shift, names the vehicle and the driver as they are kept, without a manifest', () => {
    manifest = undefined;
    bags.set('B-1', bag('B-1'));
    const out = svc.finish('MDP-1', ['B-1'], undefined, NOW);
    expect(out).toMatchObject({ plate: 'KBX 777', driverName: 'Juma the rider', by: 'Central Sort', bags: [{ code: 'B-1', to: 'Nakuru' }] });
    expect(out.manifestId).toBeUndefined();
  });

  it('keeps each bag loaded onto a vehicle on the server until its list is finished, so a phone that reloads finds it (a part 5 follow-up)', () => {
    bags.set('B-1', bag('B-1'));
    bags.set('B-2', bag('B-2', { destinationLabel: 'Eldoret', parcels: ['B-2-P1'] }));
    bags.set('B-3', bag('B-3'));
    svc.loaded('MDP-1', bags.get('B-1') as Tote, NOW);
    svc.loaded('MDP-1', bags.get('B-2') as Tote, NOW + 1_000);
    svc.loaded('MDP-1', bags.get('B-1') as Tote, NOW + 2_000);
    // A bag on no driver of ours is on no list.
    svc.loaded('MDP-1', { ...bags.get('B-3'), carriedBy: undefined } as Tote, NOW);
    expect(svc.of('MDP-1', NOW + 3_000).loading).toEqual([
      { driverDid: 'did:driver:juma', driverName: 'Juma the rider', plate: 'KBX 777', since: new Date(NOW).toISOString(), bags: [{ code: 'B-2', to: 'Eldoret', parcels: 1 }, { code: 'B-1', to: 'Nakuru', parcels: 2 }] },
    ]);
    expect(svc.of('MDP-2', NOW + 3_000).loading).toEqual([]);
    // A bag taken off the vehicle again is off the list.
    bags.set('B-2', bag('B-2', { status: 'free' }));
    expect(svc.of('MDP-1', NOW + 3_000).loading[0].bags.map((b) => b.code)).toEqual(['B-1']);
    // Finished: off the unfinished list.
    svc.finish('MDP-1', ['B-1'], 'Otieno', NOW + 4_000);
    expect(svc.of('MDP-1', NOW + 5_000).loading).toEqual([]);
    // A list never finished is let go after a day.
    svc.loaded('MDP-1', bags.get('B-3') as Tote, NOW);
    expect(svc.of('MDP-1', NOW + 60_000).loading).toHaveLength(1);
    expect(svc.of('MDP-1', NOW + 86_400_000 + 60_000).loading).toEqual([]);
  });

  it('lets a list go LOAD_OUT_KEPT_DAYS after it was made, a day at a time and never by reading them all again; past its age it is not found (the weaknesses of 12-09, B)', () => {
    const DAY = 86_400_000;
    bags.set('B-1', bag('B-1'));
    bags.set('B-2', bag('B-2'));
    closings.set('B-1', { closureId: 'c1', kind: 'photo' });
    closings.set('B-2', { closureId: 'c2', kind: 'photo' });
    const store = (svc as unknown as { loadOuts: PersistentMap<string, HubLoadOutView> }).loadOuts;
    const old = svc.finish('MDP-1', ['B-1'], 'Otieno', NOW); // the first let-go after a start reads them all, once
    const everyRead = jest.spyOn(store, 'values');
    // A minute past its age, no list finished since: its driver no longer finds it, and its trip is on no list any more.
    const past = NOW + LOAD_OUT_KEPT_DAYS * DAY + 60_000;
    expect(() => svc.confirm(old.loadOutId, 'did:driver:juma', past)).toThrow(/No load-out list of yours/);
    expect(store.has(old.loadOutId)).toBe(true);
    // Let go on a later day, as a list is finished: only the days come past the age are read.
    const next = svc.finish('MDP-1', ['B-1', 'B-2'], 'Otieno', NOW + (LOAD_OUT_KEPT_DAYS + 1) * DAY);
    expect(next.bags.map((b) => b.code)).toEqual(['B-1', 'B-2']);
    expect(store.has(old.loadOutId)).toBe(false);
    expect(store.has(next.loadOutId)).toBe(true);
    expect(everyRead).not.toHaveBeenCalled();
    everyRead.mockRestore();
  });

  it('is read by its hub (the last day, the newest first) and by its driver, and confirmed by that driver alone, once', () => {
    bags.set('B-1', bag('B-1'));
    bags.set('B-2', bag('B-2'));
    closings.set('B-1', { closureId: 'c1', kind: 'photo' });
    closings.set('B-2', { closureId: 'c2', kind: 'photo' });
    const first = svc.finish('MDP-1', ['B-1'], 'Otieno', NOW - 2 * 86_400_000);
    const second = svc.finish('MDP-1', ['B-2'], 'Otieno', NOW);
    expect(svc.of('MDP-1', NOW).items.map((o) => o.loadOutId)).toEqual([second.loadOutId]);
    expect(svc.of('MDP-2', NOW).items).toEqual([]);
    expect(svc.mine('did:driver:juma', NOW).map((o) => o.loadOutId)).toEqual([second.loadOutId]);
    expect(svc.mine('did:driver:amina', NOW)).toEqual([]);
    expect(() => svc.confirm(second.loadOutId, 'did:driver:amina', NOW)).toThrow(/No load-out list of yours/);
    const confirmed = svc.confirm(second.loadOutId, 'did:driver:juma', NOW + 60_000);
    expect(confirmed.confirmedAt).toBe(new Date(NOW + 60_000).toISOString());
    expect(svc.confirm(second.loadOutId, 'did:driver:juma', NOW + 120_000).confirmedAt).toBe(confirmed.confirmedAt);
    expect(svc.of('MDP-1', NOW).items[0].confirmedAt).toBe(confirmed.confirmedAt);
    expect(first.loadOutId).not.toBe(second.loadOutId);
  });
});
