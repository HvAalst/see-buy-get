import { CorridorService } from './corridor.service';
import { LineZonesController } from './line-zones.controller';
import { LineZonesService, tallyZones, zoneOfAddress } from './line-zones.service';
import { corridorShown } from './load-shown';
import type { Corridor, GeoPoint } from './pudo.types';
import { ROLES_KEY } from '../../foundation/auth/scopes.decorator';

/**
 * 2026-12-30 — THE ENDS OF A LINE, PINNED (the owner: "From zone - To zone should rather be pinned in place of written"). A parcel finds
 * a line by the exact word its shops wrote for their zone, so the word has to come from the place and never from somebody's typing.
 */
const NAKURU = { lat: -0.3031, lng: 36.08 };
const NAIVASHA = { lat: -0.7172, lng: 36.431 };
const AMSTERDAM = { lat: 52.3702, lng: 4.8952 };

const shop = (shopName: string, zone: string, location: GeoPoint, over: Record<string, unknown> = {}) => ({ did: `did:${shopName}`, shopName, zone, location, status: 'ACTIVE', country: 'KE', ...over });
const hub = (name: string, zones: string[], location: GeoPoint) => ({ mdpId: name, name, zones, location, country: 'KE' });

function zonesOf(shops: ReturnType<typeof shop>[], hubs: ReturnType<typeof hub>[] = [], parts?: { country?: string; postcode?: string; town?: string }) {
  const agents = { list: () => shops, countryOf: (a: { country: string }) => a.country };
  const mdps = { approvedList: () => hubs, countryOf: (m: { country: string }) => m.country };
  const addresses = { partsAt: async () => parts };
  return new LineZonesService(agents as never, mdps as never, addresses as never, undefined);
}
const near = (p: GeoPoint, km: number): GeoPoint => ({ lat: p.lat + km / 111, lng: p.lng });

describe('the zone a pin is in', () => {
  it('is the word the shops there wrote, letter for letter, with how many there are', async () => {
    const s = zonesOf([shop('Mama Njeri', 'Nakuru Town', NAKURU), shop('Kilele', 'Nakuru Town', near(NAKURU, 2)), shop('Lakeside', 'NAIVASHA', NAIVASHA)], [hub('Rift hub', ['Nakuru Town'], NAKURU)]);
    const at = await s.at(near(NAKURU, 4));
    expect(at).toMatchObject({ zone: 'Nakuru Town', country: 'KE', shops: 2, hubs: 1 });
    expect(at.km).toBeCloseTo(2, 0);
  });

  it('offers the next zones beside it, nearest first, and none from the other end of the country', async () => {
    const s = zonesOf([shop('A', 'Nakuru Town', NAKURU), shop('B', 'Njoro', near(NAKURU, 18)), shop('C', 'Gilgil', near(NAKURU, 40)), shop('D', 'Mombasa', { lat: -4.05, lng: 39.66 })]);
    const at = await s.at(NAKURU);
    expect(at.others.map((o) => o.zone)).toEqual(['Njoro', 'Gilgil']);
    expect(at.others[0]).toMatchObject({ zone: 'Njoro', shops: 1, km: 18 });
  });

  it('counts no shop whose papers still wait: a zone with only that one reaches nobody', async () => {
    const s = zonesOf([shop('Waiting', 'Nakuru Town', NAKURU, { status: 'KYC_PENDING' }), shop('Begun', 'Nakuru Town', NAKURU, { status: 'DRAFT' })]);
    expect(s.all().zones).toEqual([]);
    expect(await s.at(NAKURU)).toMatchObject({ zone: 'Nakuru', shops: 0, hubs: 0 });
  });

  it('counts a shop that is shut for now, its float run low: parcels may be on their way to it, so its end of a line never moves', async () => {
    const s = zonesOf([shop('Low', 'Nakuru Town', NAKURU, { status: 'LOCKED' }), shop('New', 'Nakuru Town', NAKURU, { status: 'APPROVED_UNFUNDED' })]);
    expect(s.held('Nakuru Town')).toEqual({ shops: 2, hubs: 0 });
    expect(await s.at(NAKURU)).toMatchObject({ zone: 'Nakuru Town', shops: 2 });
  });

  it('takes the name off the map where nobody of ours is, as a shop signing up there would be given it', async () => {
    // The Netherlands: the first part of the postcode, which is what the sign-up of a shop writes.
    expect(await zonesOf([], [], { country: 'NL', postcode: '1012 JS', town: 'Amsterdam' }).at(AMSTERDAM)).toMatchObject({ zone: '1012', near: 'Amsterdam', country: 'NL', shops: 0, hubs: 0 });
    // Kenya: no postcode is asked, so the town.
    expect(await zonesOf([], [], { country: 'KE', postcode: '20100', town: 'Nakuru' }).at(NAKURU)).toMatchObject({ zone: 'Nakuru', country: 'KE' });
    // No address service: the towns we know.
    expect(await zonesOf([]).at(near(NAKURU, 3))).toMatchObject({ zone: 'Nakuru', shops: 0 });
  });

  it('says it has no name rather than making one up', async () => {
    const at = await zonesOf([]).at({ lat: 3.2, lng: 40.9 });
    expect(at.zone).toBeUndefined();
    expect(at).toMatchObject({ shops: 0, hubs: 0, others: [] });
  });

  it('makes the word of an address as a shop’s sign-up does', () => {
    expect(zoneOfAddress({ country: 'NL', postcode: '3011ab', town: 'Rotterdam' })).toBe('3011');
    expect(zoneOfAddress({ country: 'BG', postcode: '1000', town: 'Sofia' })).toBe('1000');
    expect(zoneOfAddress({ country: 'KE', postcode: '00100', town: ' Nairobi ' })).toBe('Nairobi');
    expect(zoneOfAddress({ country: 'NL', town: 'Rotterdam' })).toBe('Rotterdam');
    expect(zoneOfAddress(undefined)).toBeUndefined();
  });
});

describe('the zones on the map', () => {
  it('stand where their shops are, and a hub counts in every zone it serves', () => {
    const { zones, places } = zonesOf([shop('A', 'Nakuru Town', NAKURU)], [hub('Rift hub', ['Nakuru Town', 'Njoro'], NAIVASHA)]).all();
    expect(zones.map((z) => [z.zone, z.shops, z.hubs])).toEqual([['Nakuru Town', 1, 1], ['Njoro', 0, 1]]);
    expect(zones[0].centre).toEqual(NAKURU);
    // Served by a hub alone: the hub is the only place there is to show.
    expect(zones[1].centre).toEqual(NAIVASHA);
    expect(places.map((p) => [p.kind, p.zone])).toEqual([['shop', 'Nakuru Town'], ['hub', 'Nakuru Town']]);
  });

  it('keeps two spellings apart: they are two zones to a parcel as well', () => {
    expect([...tallyZones([{ kind: 'shop', name: 'A', zones: ['Nakuru'] }, { kind: 'shop', name: 'B', zones: ['nakuru'] }, { kind: 'shop', name: 'C', zones: [' '] }]).keys()]).toEqual(['Nakuru', 'nakuru']);
  });
});

describe('what a line reaches', () => {
  const lines = () => {
    const s = new CorridorService();
    const mine = s.proposeLine({ managerDid: 'fleet:a', company: 'Alpha', originZone: 'Nakuru Town', destZone: 'naivasha' });
    s.publish(mine.corridorId, 'Wanjiru of staff');
    s.addCorridor({ name: 'Network', originZone: 'Nakuru Town', destZone: 'Naivasha', originPin: NAKURU, destPin: NAIVASHA });
    return s;
  };
  const z = zonesOf([shop('A', 'Nakuru Town', NAKURU), shop('C', 'Naivasha', NAIVASHA)]);

  it('tells staff and its own fleet that an end is nobody’s, and nobody else anything', () => {
    const s = lines();
    const staff = z.withReach(s.listCorridors(), { staff: true });
    expect(staff[0].reach).toMatchObject({ origin: { shops: 1, mayChange: false }, dest: { shops: 0, hubs: 0, mayChange: true } });
    expect(staff[0].reach!.km).toBeUndefined();
    expect(staff[1].reach).toMatchObject({ dest: { shops: 1, mayChange: false } });
    expect(staff[1].reach!.km).toBeGreaterThan(50);

    // Published, so the fleet reads it and staff put it right.
    const fleet = z.withReach(s.listCorridors(), { staff: false, managerDid: 'fleet:a' });
    expect(fleet[0].reach).toMatchObject({ dest: { shops: 0, mayChange: false } });
    expect(fleet[1].reach).toBeUndefined();
    expect(z.withReach(s.listCorridors(), { staff: false, managerDid: 'fleet:b' }).every((c) => !c.reach)).toBe(true);
    expect(z.withReach(s.listCorridors(), { staff: false }).every((c) => !c.reach)).toBe(true);
  });
});

describe('an end put right', () => {
  const held = (zone: string) => ({ shops: zone === 'Nakuru Town' ? 2 : 0, hubs: 0 });
  const published = () => {
    const s = new CorridorService();
    const line = s.proposeLine({ managerDid: 'fleet:a', company: 'Alpha', originZone: 'Nakuru Town', destZone: 'naivasha', destPin: { lat: 1, lng: 1 } });
    s.publish(line.corridorId, 'Wanjiru of staff');
    return { s, id: line.corridorId };
  };

  it('makes a parcel find the line, keeps its pin, and says the new zones in a name nobody gave', () => {
    const { s, id } = published();
    expect(s.forZones('Nakuru Town', 'Naivasha')).toBeUndefined();
    const line = s.changeEnds(id, { destZone: ' Naivasha ', destPin: { ...NAIVASHA, extra: 'x' } as never }, { by: 'Otieno of staff', held });
    expect(line).toMatchObject({ destZone: 'Naivasha', destPin: NAIVASHA, name: 'Nakuru Town → Naivasha', endsChangedBy: 'Otieno of staff', status: 'active' });
    expect(Object.keys(line.destPin!)).toEqual(['lat', 'lng']);
    expect(s.forZones('Nakuru Town', 'Naivasha')?.corridorId).toBe(id);
    // Who of us did it is staff's to read, as who published it is.
    expect(corridorShown(line, 'party')).not.toHaveProperty('endsChangedBy');
    expect(corridorShown(line, 'party')).not.toHaveProperty('publishedBy');
    expect(corridorShown(line, 'staff')).toHaveProperty('endsChangedBy');
  });

  it('leaves no pin behind in the old place, and a given name as it is', () => {
    const s = new CorridorService();
    const line = s.proposeLine({ managerDid: 'fleet:a', company: 'Alpha', name: 'The lake run', originZone: 'A', destZone: 'B', destPin: { lat: 1, lng: 1 } });
    const next = s.changeEnds(line.corridorId, { destZone: 'C' }, { held });
    expect(next).toMatchObject({ name: 'The lake run', destZone: 'C' });
    expect(next.destPin).toBeUndefined();
    expect(next.endsChangedBy).toBeUndefined();
  });

  it('never moves an end that shops of ours use on a line that runs, and writes nothing when it refuses', () => {
    const { s, id } = published();
    const before = JSON.stringify(s.requireCorridor(id));
    expect(() => s.changeEnds(id, { originZone: 'Njoro' }, { held })).toThrow(/Nakuru Town/);
    expect(() => s.changeEnds(id, { destZone: 'Nakuru Town' }, { held })).toThrow(/same zone/);
    s.addCorridor({ name: 'Network', originZone: 'Nakuru Town', destZone: 'Naivasha' });
    expect(() => s.changeEnds(id, { destZone: 'Naivasha' }, { held })).toThrow(/already runs/);
    expect(JSON.stringify(s.requireCorridor(id))).toBe(before);
  });

  it('is open on both ends while a line waits: nothing goes on it yet', () => {
    const s = new CorridorService();
    const line = s.proposeLine({ managerDid: 'fleet:a', company: 'Alpha', originZone: 'Nakuru Town', destZone: 'B' });
    expect(s.changeEnds(line.corridorId, { originZone: 'Njoro' }, { held })).toMatchObject({ originZone: 'Njoro', status: 'proposed' });
  });
});

describe('who may', () => {
  const of = (name: keyof LineZonesController) => Reflect.getMetadata(ROLES_KEY, LineZonesController.prototype[name] as object);
  it('asks a fleet’s office or staff for the map, staff for any line, and a fleet for its own while it waits', () => {
    expect(of('all')).toEqual(['fleet_manager', 'operator']);
    expect(of('at')).toEqual(['fleet_manager', 'operator']);
    expect(of('changeAny')).toEqual(['operator']);
    expect(of('changeOwn')).toEqual(['fleet_manager']);

    const s = new CorridorService();
    const door = new LineZonesController(zonesOf([]), s);
    const line: Corridor = s.proposeLine({ managerDid: 'fleet:a', company: 'Alpha', originZone: 'A', destZone: 'B' });
    const office = (tenant: string) => ({ active: true, role: 'fleet_manager', tenant, did: tenant }) as never;
    expect(() => door.changeOwn(line.corridorId, { destZone: 'C' }, office('fleet:b'))).toThrow(/not your fleet/);
    expect(door.changeOwn(line.corridorId, { destZone: 'C' }, office('fleet:a'))).toMatchObject({ destZone: 'C', reach: { dest: { mayChange: true } } });
    s.publish(line.corridorId, 'staff');
    expect(() => door.changeOwn(line.corridorId, { destZone: 'D' }, office('fleet:a'))).toThrow(/SeeBuyGet staff/);
    expect(() => door.at('', '')).toThrow();
    expect(() => door.at('95', '10')).toThrow();
  });
});
