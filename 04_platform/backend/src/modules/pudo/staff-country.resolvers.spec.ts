import { StaffCountryResolvers } from './staff-country.resolvers';

/*
 * 2026-11-06 — A FLAG CASE IS NAMED AFTER WHAT IT IS ABOUT. A Bags_Waiting case: its place — a shop, a store's own place, or
 * (since bags waiting at a hub get the same; the owner: "I follow point 1 to 6") a hub. A Cargo_After_Shift case: the
 * driver, by their pass. Staff of a country see the cases of their country's places and drivers.
 */
describe('a flag case’s subject, read as a country', () => {
  const resolvers = (over: { shops?: unknown[]; docks?: unknown[]; hubs?: unknown[]; drivers?: Record<string, { did: string; jurisdiction?: string }> } = {}) => {
    const none = {} as never;
    const parcels = { get: () => { throw new Error('not a parcel'); } };
    const dispatch = { freightByCode: () => undefined };
    const totes = { byCodeMaybe: () => undefined };
    const agents = { list: () => over.shops ?? [] };
    const vendors = { list: () => over.docks ?? [], get: () => ({ country: 'UG' }) };
    const hubs = (over.hubs ?? []) as Array<{ did?: string; mdpId?: string }>;
    const mdps = { list: () => hubs, byDid: (did: string) => hubs.find((m) => m.did === did), find: (id: string) => hubs.find((m) => m.mdpId === id) };
    const byBadge = over.drivers ?? {};
    const drivers = { byBadge: (badge: string) => byBadge[badge], get: (did: string) => Object.values(byBadge).find((d) => d.did === did) };
    return new StaffCountryResolvers(none, agents as never, mdps as never, vendors as never, none, drivers as never, none, parcels as never, dispatch as never, none, none, none, none, none, none, none, none, none, none, totes as never, none, none, none);
  };
  const subjectOf = (r: StaffCountryResolvers, subject: string) => (r as unknown as { flagSubjectCountries(s: string): string[] | null }).flagSubjectCountries(subject);

  it('a hub, by its name: its country', () => {
    expect(subjectOf(resolvers({ hubs: [{ mdpId: 'mdp_1', name: 'Central Sort', country: 'KE' }] }), 'Central Sort')).toEqual(['KE']);
  });

  it('a driver, by their pass: their country', () => {
    expect(subjectOf(resolvers({ drivers: { 'DRV-0042': { did: 'did:drv:amos', jurisdiction: 'TZ' } } }), 'DRV-0042')).toEqual(['TZ']);
  });

  it('a shop by its name comes first; a subject nobody has is nothing', () => {
    expect(subjectOf(resolvers({ shops: [{ shopName: 'Central Sort', country: 'TZ' }], hubs: [{ mdpId: 'mdp_1', name: 'Central Sort', country: 'KE' }] }), 'Central Sort')).toEqual(['TZ']);
    expect(subjectOf(resolvers(), 'Nowhere')).toBeNull();
  });
});

/*
 * 2026-12-06 — A SHOP OR HUB WHERE ID NUMBERS WERE NOT THE DRIVER'S, READ AS A COUNTRY (the owner: "fix as recommended", the
 * fifth). What staff found there is written by its DID, which may be a shop's or a hub's: either one answers its country, and
 * a DID that is neither is no such record, so the door says so in its own words.
 */
describe('a counter, by its DID, read as a country', () => {
  const counterOf = (shops: { did: string; country: string }[], hubs: { did: string; country: string }[]) => {
    const kinds = new Map<string, (id: string) => string[] | null>();
    const registry = { register: (kind: string, fn: (id: string) => string[] | null) => void kinds.set(kind, fn) };
    const none = {} as never;
    const agents = { find: (did: string) => shops.find((s) => s.did === did), list: () => shops };
    const mdps = { list: () => hubs, byDid: (did: string) => hubs.find((m) => m.did === did), find: () => undefined };
    new StaffCountryResolvers(registry as never, agents as never, mdps as never, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none, none).onModuleInit();
    return kinds.get('counter')!;
  };

  it('a shop answers its country, a hub its own, and a DID that is neither is no such record', () => {
    const counter = counterOf([{ did: 'did:glos:shop-ke', country: 'KE' }], [{ did: 'did:glos:hub-tz', country: 'TZ' }]);
    expect(counter('did:glos:shop-ke')).toEqual(['KE']);
    expect(counter('did:glos:hub-tz')).toEqual(['TZ']);
    expect(counter('did:glos:nobody')).toBeNull();
  });
});

/*
 * 2026-12-15 — A ROAD HAZARD AND GOODS HELD FOR TAMPERING, READ AS A COUNTRY (least privilege for their photographs). A hazard: the
 * country of the driver who first reported it, none where none was kept (then only staff who work in every country reach it). A
 * unit held for tampering, by how people say it: a parcel's countries, a bag's, a load's; a name nothing was held under is no record.
 */
describe('a road hazard and goods held for tampering, read as a country', () => {
  const kindsOf = () => {
    const kinds = new Map<string, (id: string) => string[] | null>();
    const registry = { register: (kind: string, fn: (id: string) => string[] | null) => void kinds.set(kind, fn) };
    const none = {} as never;
    const shops = [{ did: 'did:glos:shop-tz', country: 'TZ' }];
    const hubs = [{ mdpId: 'mdp_ke', did: 'did:glos:hub-ke', country: 'KE' }];
    const agents = { find: (did: string) => shops.find((s) => s.did === did), list: () => shops };
    const mdps = { list: () => hubs, byDid: (did: string) => hubs.find((m) => m.did === did), find: (id: string) => hubs.find((m) => m.mdpId === id) };
    const parcels = { get: (id: string) => (id === 'p_1' ? { originAgentDid: 'did:glos:shop-tz' } : (() => { throw new Error('no parcel'); })()) };
    const dispatch = { requireFreightPublic: () => ({ pickupCountry: 'UG', destCountry: 'RW' }) };
    const totes = { requireById: () => ({ code: 'BAG-7' }), byCodeMaybe: (code: string) => (code === 'BAG-7' ? { locationId: 'mdp_ke' } : undefined) };
    const held: Record<string, { type: string; id: string }> = { 'p_1': { type: 'parcel', id: 'p_1' }, 'BAG-7': { type: 'bag', id: 'tote_7' }, 'LD-1': { type: 'load', id: 'frt_1' } };
    const tamper = { unitByRef: (ref: string) => held[ref] ?? null };
    const hazards: Record<string, { country?: string }> = { rc_ke: { country: 'KE' }, rc_old: {} };
    const constraints = { get: (id: string) => hazards[id] ?? (() => { throw new Error('no hazard'); })() };
    const trailOf: Record<string, { kind: string; id: string }> = { p_1: { kind: 'parcel', id: 'p_1' }, '(00) 3 1234567 000000001 8': { kind: 'load', id: 'frt_1' }, 'bag-7': { kind: 'bag', id: 'BAG-7' } };
    const trails = { unitOf: (ref: string) => trailOf[ref] ?? null };
    new StaffCountryResolvers(registry as never, agents as never, mdps as never, none, none, none, none, parcels as never, dispatch as never, none, none, none, none, none, none, none, none, none, none, totes as never, none, none, none, undefined, undefined, undefined, tamper as never, constraints as never, trails as never).onModuleInit();
    return kinds;
  };

  it('a hazard: the reporting driver’s country; one kept with none answers none', () => {
    const hazard = kindsOf().get('route-constraint')!;
    expect(hazard('rc_ke')).toEqual(['KE']);
    expect(hazard('rc_old')).toEqual([]);
    expect(() => hazard('rc_nobody')).toThrow(); // the registry reads a getter that throws as no such record
  });

  it('a unit held for tampering: the parcel’s, the bag’s or the load’s countries — and a name nothing was held under is no record', () => {
    const unit = kindsOf().get('tamper-unit')!;
    expect(unit('p_1')).toEqual(['TZ']);
    expect(unit('BAG-7')).toEqual(['KE']);
    expect(unit('LD-1')).toEqual(['UG', 'RW']);
    expect(unit('NOTHING')).toBeNull();
  });

  it('a unit’s trail, by any name it is asked by: the parcel’s, the bag’s or the load’s countries — and a name of nothing is no record', () => {
    const trail = kindsOf().get('trail-unit')!;
    expect(trail('p_1')).toEqual(['TZ']);
    expect(trail('bag-7')).toEqual(['KE']);
    expect(trail('(00) 3 1234567 000000001 8')).toEqual(['UG', 'RW']);
    expect(trail('NOTHING')).toBeNull();
  });
});
