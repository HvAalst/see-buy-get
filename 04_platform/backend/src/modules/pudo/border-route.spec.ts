import type { EntityService } from '../../foundation/entity/entity.service';
import type { PresenceService } from '../../foundation/presence/presence.service';
import { ZoneMapService } from './zone-map.service';
import { BorderRouteService } from './border-route.service';
import type { FleetManagerService } from './fleet-manager.service';
import type { DirectoryService } from './directory.service';
import type { MdpService } from './mdp.service';
import type { NotificationService } from './notification.service';
import type { ClearingLicenceService } from './clearing-licence.service';
import type { ClearingConductService } from './clearing-conduct.service';

/*
 * 2026-11-18 — PARCELS ACROSS A BORDER, STEP 1: THE ROUTES ON THE CONSOLE (the plan, D1–D9 "As recommended"; the owner on
 * D1: "staff can block and open airports of a single country (for example Schiphol yes, Maastricht airport block)"; on the
 * plan: an agreement with customs at each arrival airport names the warehouse, under a temporary-storage licence).
 * Route by route, off by default, two people to switch one on and one to switch it off, refused while anything it needs
 * is missing — each thing by name.
 */
describe('a route across a border', () => {
  const NOW = Date.parse('2026-11-18T10:00:00Z');
  const AMINA = { name: 'Amina Staff', key: 'acct-amina' };
  const BRIAN = { name: 'Brian Staff', key: 'acct-brian' };

  /** 2026-11-23 — the fleets not working now; a test may send one to sleep. */
  const asleep = new Set<string>(['did:fleet:asleep']);
  /** 2026-12-07 — the fleets SeeBuyGet staff stopped (W5): still active, taking on nothing new. */
  const stopped = new Set<string>();
  /** When each stop began, if a test says so: a question asked for a moment before it is answered "not stopped" (second review of W5). */
  const stoppedSince = new Map<string, number>();
  const setup =(o: { open?: string[]; testing?: string[]; companies?: string[]; notifications?: NotificationService; licences?: ClearingLicenceService; conduct?: ClearingConductService } = {}) => {
    const open = o.open ?? ['NL', 'KE'];
    const testing = o.testing ?? [];
    const companies = o.companies ?? ['NL', 'KE'];
    const presence = {
      resolve: (c: string) => ({ capabilities: { signUp: open.includes(c), takeIn: open.includes(c) } }),
      testing: (c: string) => testing.includes(c),
    } as unknown as PresenceService;
    const sister = (c: string) => ({ entityId: `sbg-${c.toLowerCase()}`, name: `SeeBuyGet ${c}`, kind: 'sister', jurisdiction: c, currency: c === 'KE' ? 'KES' : 'EUR' });
    const agent = { entityId: 'agent-1', did: 'did:sbg:entity:agent-1', name: 'Swift Clearing Ltd', kind: 'business', jurisdiction: 'KE', status: 'active' };
    const forwarder = { entityId: 'fwd-1', name: 'Freight Only Ltd', kind: 'business', jurisdiction: 'KE', status: 'active' };
    const nlForwarder = { entityId: 'fwd-nl', name: 'Holland Air Forwarding', kind: 'business', jurisdiction: 'NL', status: 'active' };
    const entities = {
      forJurisdiction: (c: string) => (companies.includes(c) ? sister(c) : undefined),
      find: (id: string) => [agent, forwarder, nlForwarder].find((e) => e.entityId === id),
      companies: () => [agent, forwarder, nlForwarder, ...companies.map(sister)],
    } as unknown as EntityService;
    const hubs = [
      { mdpId: 'mdp-nbo', name: 'Embakasi Hub', country: 'KE', approved: true },
      { mdpId: 'mdp-new', name: 'New Hub', country: 'KE', approved: false },
      { mdpId: 'mdp-ams', name: 'Schiphol Hub', country: 'NL', approved: true },
      // 2026-11-23 — Bulgaria's central hub, and one not approved (a road route, P3-1).
      { mdpId: 'mdp-sof', name: 'Sofia Central Hub', country: 'BG', approved: true },
      { mdpId: 'mdp-plv', name: 'Plovdiv Hub', country: 'BG', approved: false },
    ];
    const mdps = {
      find: (id: string) => hubs.find((h) => h.mdpId === id),
      list: () => hubs,
      countryOf: (h: { country: string }) => h.country,
      isApproved: (h: { approved: boolean }) => h.approved,
    } as unknown as MdpService;
    const directory = { kindsOfCompany: (e: { entityId: string }) => (e.entityId === 'agent-1' ? ['clearing_agent'] : ['forwarder']) } as unknown as DirectoryService;
    // 2026-11-23 — the fleets a road route may name: working ones of either country (P3-1).
    const fleetList = [
      { did: 'did:fleet:holland', companyName: 'Holland Express', jurisdiction: 'NL' },
      { did: 'did:fleet:balkan', companyName: 'Balkan Line', jurisdiction: 'BG' },
      { did: 'did:fleet:asleep', companyName: 'Sleeping Vans', jurisdiction: 'BG' },
      { did: 'did:fleet:nairobi', companyName: 'Nairobi Movers', jurisdiction: 'KE' },
    ];
    const fleets = { list: () => fleetList, isActive: (did: string) => !asleep.has(did), isStopped: (did: string, at?: number) => stopped.has(did) && (at == null || at >= (stoppedSince.get(did) ?? -Infinity)) } as unknown as FleetManagerService;
    // 2026-11-24 — each country's price groups, in its own words (route plan part 9).
    const zones = { groupsIn: (c: string) => (c === 'BG' ? [{ key: 'urban', name: 'Sofia city' }, { key: 'remote', name: 'Mountains' }] : [{ key: 'urban', name: 'Urban' }, { key: 'rural', name: 'Rural' }]) } as unknown as ZoneMapService;
    return new BorderRouteService(presence, entities, mdps, directory, fleets, zones, o.notifications, o.licences, o.conduct);
  };

  /** Everything Kenya needs as an arrival country — Nairobi open with its warehouse, our company clearing, the fee — and the
   *  route's own: leaving from Schiphol through our hub there, carried by a forwarder from the directory, priced per size. */
  const readyKenya = (svc: BorderRouteService) => {
    svc.setDeparture('NL', 'KE', { airport: 'AMS', mdpId: 'mdp-ams' }, 'Amina Staff', NOW);
    svc.setCarrier('NL', 'KE', 'fwd-nl', 'Amina Staff', NOW);
    svc.setArrival('NL', 'KE', 'NBO', 'Amina Staff', NOW);
    svc.setPrices('NL', 'KE', { S: 12, M: 19.5, L: 29 }, 'Amina Staff', NOW);
    svc.setWarehouse('KE', 'NBO', { mdpId: 'mdp-nbo', tstLicence: 'TST-KE-0042', validUntil: '2027-06-30', agreement: 'KRA/JKIA/2026/17' }, 'Amina Staff', NOW);
    svc.setAirport('KE', 'NBO', true, 'Amina Staff', NOW);
    svc.setClearer('KE', { kind: 'company', registration: 'KRA-CR-881' }, 'Amina Staff', NOW);
    svc.setFee('KE', 350, 'Amina Staff', NOW);
  };

  it('2026-12-07 — a fleet SeeBuyGet staff stopped is not offered to run a road route, nor named for one (W5)', () => {
    const svc = setup({ open: ['NL', 'BG', 'KE'], companies: ['NL', 'KE'] });
    stopped.add('did:fleet:balkan');
    try {
      expect(svc.prepare('NL', 'BG', NOW).fleets).toEqual([{ id: 'did:fleet:holland', name: 'Holland Express' }]);
      expect(() => svc.setFleet('NL', 'BG', 'did:fleet:balkan', 'Amina Staff', NOW)).toThrow(/No working fleet by that name in NL or BG/);
    } finally {
      stopped.delete('did:fleet:balkan');
    }
    expect(svc.prepare('NL', 'BG', NOW).fleets.map((f) => f.id)).toEqual(['did:fleet:balkan', 'did:fleet:holland']);
  });

  it('is refused while anything is missing, each thing by name', () => {
    const svc = setup();
    expect(svc.missing('NL', 'KE', NOW)).toEqual(['departure', 'carrier', 'price', 'clearer', 'fee', 'airport']);
    expect(() => svc.propose('NL', 'KE', AMINA, NOW)).toThrow(/no departure airport and hub in NL.*no carrier.*prices for a small.*nobody clears in KE yet.*clearance fee in KE is not set.*arrival airport in KE is not named/);
    const closed = setup({ open: ['NL'], companies: ['KE'] });
    expect(closed.missing('NL', 'KE', NOW)).toEqual(['open-to', 'sells-from', 'departure', 'carrier', 'price', 'clearer', 'fee', 'airport']);
    // Being tested is not open to everyone.
    expect(setup({ testing: ['KE'] }).missing('NL', 'KE', NOW)).toContain('open-to');
  });

  it('2026-11-23 — between two EU countries goes by road: its fleet, its central hub in the arrival country and its prices, switched on by two people (P3-1)', () => {
    const svc = setup({ open: ['NL', 'BG', 'KE'], companies: ['NL', 'KE'] });
    const route = svc.prepare('NL', 'BG', NOW);
    expect(route).toMatchObject({ by: 'road', fleets: [{ id: 'did:fleet:balkan', name: 'Balkan Line' }, { id: 'did:fleet:holland', name: 'Holland Express' }], arrivalHubs: [{ id: 'mdp-sof', name: 'Sofia Central Hub' }] });
    // No airport, no customs warehouse, nobody clearing, and no company of ours needed at the far end: the sender pays it all here.
    expect(route.conditions.map((c) => c.key)).toEqual(['open-from', 'open-to', 'sells-from', 'fleet', 'hub', 'price']);
    expect(() => svc.propose('NL', 'BG', AMINA, NOW)).toThrow(/no fleet is named to run this route.*no central hub in BG is named.*prices for a small/);
    // What an air route names is refused for it, and the other way round.
    expect(() => svc.setDeparture('NL', 'BG', { airport: 'AMS', mdpId: 'mdp-ams' }, 'Amina Staff', NOW)).toThrow(/goes by road between two EU countries: it names its fleet and its central hub, not a departure airport/);
    expect(() => svc.setCarrier('NL', 'BG', 'fwd-nl', 'Amina Staff', NOW)).toThrow(/not an outside carrier/);
    expect(() => svc.setFleet('NL', 'KE', 'did:fleet:holland', 'Amina Staff', NOW)).toThrow(/goes by air through a customs warehouse/);
    // Only a working fleet of either country, and only an approved hub in the arrival country.
    expect(() => svc.setFleet('NL', 'BG', 'did:fleet:nairobi', 'Amina Staff', NOW)).toThrow(/No working fleet by that name in NL or BG/);
    expect(() => svc.setFleet('NL', 'BG', 'did:fleet:asleep', 'Amina Staff', NOW)).toThrow(/No working fleet/);
    expect(() => svc.setHub('NL', 'BG', 'mdp-ams', 'Amina Staff', NOW)).toThrow(/Schiphol Hub is not in BG: a road route ends at a hub in the arrival country/);
    expect(() => svc.setHub('NL', 'BG', 'mdp-plv', 'Amina Staff', NOW)).toThrow(/not approved yet/);
    svc.setFleet('NL', 'BG', 'did:fleet:balkan', 'Amina Staff', NOW);
    svc.setHub('NL', 'BG', 'mdp-sof', 'Amina Staff', NOW);
    const priced = svc.setPrices('NL', 'BG', { S: 18, M: 27.5, L: 39 }, 'Amina Staff', NOW);
    expect(priced).toMatchObject({ fleet: { managerDid: 'did:fleet:balkan', name: 'Balkan Line' }, hub: { mdpId: 'mdp-sof', name: 'Sofia Central Hub' }, prices: { S: 18, M: 27.5, L: 39, currency: 'EUR' } });
    expect(svc.missing('NL', 'BG', NOW)).toEqual([]);
    expect(svc.propose('NL', 'BG', AMINA, NOW)).toMatchObject({ state: 'waiting' });
    expect(svc.approve('NL', 'BG', BRIAN, NOW)).toMatchObject({ state: 'on', approvedBy: 'Brian Staff' });
    expect(svc.isOn('NL', 'BG')).toBe(true);
    // Booked on as a road route (step 3b), never through a customs warehouse.
    expect(() => svc.bookable('NL', 'BG', NOW)).toThrow(/both in the EU: parcels between them go on a road route, not through a customs warehouse/);
    expect(svc.roadBookable('nl', 'bg', NOW)).toEqual({ from: 'NL', to: 'BG', hubMdpId: 'mdp-sof', hubName: 'Sofia Central Hub', fleetDid: 'did:fleet:balkan', fleetName: 'Balkan Line', prices: { S: 18, M: 27.5, L: 39, currency: 'EUR' } });
    expect(svc.roadsFrom('NL', NOW).map((r) => r.to)).toEqual(['BG']);
    expect(() => svc.roadBookable('NL', 'KE', NOW)).toThrow(/not both in the EU: a parcel between them goes by air/);
    expect(() => svc.roadBookable('BG', 'NL', NOW)).toThrow(/Parcels to the Netherlands are not sent from Bulgaria yet: no route between them is on/);
    // Its fleet stops working: booked on no longer, until it works again.
    asleep.add('did:fleet:balkan');
    expect(() => svc.roadBookable('NL', 'BG', NOW)).toThrow(/cannot be booked now: the route’s fleet no longer works, or its central hub is no longer approved/);
    expect(svc.roadsFrom('NL', NOW)).toEqual([]);
    asleep.delete('did:fleet:balkan');
    // 2026-12-07 — SeeBuyGet staff stop its fleet (W5). It is still active, but nothing new is booked on the route, and the route
    // shows staff that its fleet does not work now, so they can name another. A bag booked before still goes on with that fleet:
    // carriage asks only that it works. Lifted, the route is booked on again.
    stopped.add('did:fleet:balkan');
    try {
      expect(() => svc.roadBookable('NL', 'BG', NOW)).toThrow(/cannot be booked now: the route’s fleet no longer works/);
      expect(svc.roadsFrom('NL', NOW)).toEqual([]);
      expect(svc.missing('NL', 'BG', NOW)).toEqual(['fleet']);
      expect(svc.prepare('NL', 'BG', NOW).conditions.find((c) => c.key === 'fleet')).toEqual({ key: 'fleet', met: false });
      expect(svc.roadCarriedBy('NL', 'BG', NOW)).toMatchObject({ fleetDid: 'did:fleet:balkan', hubMdpId: 'mdp-sof' });
      // A take-in made with no signal before the stop, and sent once the signal came back, is judged as when it was made.
      stoppedSince.set('did:fleet:balkan', NOW + 60_000);
      expect(svc.roadBookable('NL', 'BG', NOW)).toMatchObject({ fleetDid: 'did:fleet:balkan' });
      expect(() => svc.roadBookable('NL', 'BG', NOW + 60_000)).toThrow(/cannot be booked now: the route’s fleet no longer works/);
    } finally {
      stopped.delete('did:fleet:balkan');
      stoppedSince.delete('did:fleet:balkan');
    }
    expect(svc.roadsFrom('NL', NOW).map((r) => r.to)).toEqual(['BG']);
    expect(svc.missing('NL', 'BG', NOW)).toEqual([]);
    // A fleet that no longer works carries nothing new on it either.
    asleep.add('did:fleet:balkan');
    expect(() => svc.roadCarriedBy('NL', 'BG', NOW)).toThrow(/cannot be booked now/);
    asleep.delete('did:fleet:balkan');
    svc.switchOff('NL', 'BG', BRIAN, NOW);
    expect(() => svc.roadBookable('NL', 'BG', NOW)).toThrow(/no route between them is on/);
    // A route out of the EU is as it was.
    readyKenya(svc);
    expect(svc.propose('NL', 'KE', AMINA, NOW)).toMatchObject({ state: 'waiting' });
  });

  // 2026-11-24 — THE PAIR'S PRICE CARD AT ITS ENDS (route plan part 9, BG-6): a charge per price group of each country's zones.
  it('names its charges at both ends by each country’s own price groups, in the sending company’s money; an air route has none', () => {
    const svc = setup({ open: ['NL', 'BG', 'KE'], companies: ['NL', 'KE'] });
    const route = svc.prepare('NL', 'BG', NOW);
    expect(route).toMatchObject({ fromGroups: [{ key: 'urban', name: 'Urban' }, { key: 'rural', name: 'Rural' }], toGroups: [{ key: 'urban', name: 'Sofia city' }, { key: 'remote', name: 'Mountains' }] });
    expect(route.ends).toBeUndefined();
    // Only a group its country keeps; from 0 to 1,000, to the cent; a zero adds nothing and is not kept.
    expect(() => svc.setEnds('NL', 'BG', { from: { remote: 2 }, to: {} }, 'Amina Staff', NOW)).toThrow(/NL keeps no price group "remote"/);
    expect(() => svc.setEnds('NL', 'BG', { from: {}, to: { remote: -1 } }, 'Amina Staff', NOW)).toThrow(/An end charge from 0 to 1,000/);
    expect(() => svc.setEnds('NL', 'BG', { from: {}, to: { remote: 1000.5 } }, 'Amina Staff', NOW)).toThrow(/An end charge from 0 to 1,000/);
    const set = svc.setEnds('NL', 'BG', { from: { urban: 1.504, rural: 0 }, to: { remote: 4 } }, 'Amina Staff', NOW);
    expect(set.ends).toEqual({ from: { urban: 1.5 }, to: { remote: 4 }, by: 'Amina Staff', at: new Date(NOW).toISOString() });
    // Switched on, a booking reads them; an air route has no ends, and a route nobody of ours sells from is refused.
    svc.setFleet('NL', 'BG', 'did:fleet:balkan', 'Amina Staff', NOW);
    svc.setHub('NL', 'BG', 'mdp-sof', 'Amina Staff', NOW);
    svc.setPrices('NL', 'BG', { S: 18, M: 27.5, L: 39 }, 'Amina Staff', NOW);
    svc.propose('NL', 'BG', AMINA, NOW);
    svc.approve('NL', 'BG', BRIAN, NOW);
    expect(svc.roadBookable('NL', 'BG', NOW).ends).toEqual({ from: { urban: 1.5 }, to: { remote: 4 } });
    expect(() => svc.setEnds('NL', 'KE', { from: {}, to: {} }, 'Amina Staff', NOW)).toThrow(/End charges are for a road route/);
    expect(() => setup({ open: ['NL', 'BG'], companies: ['KE'] }).setEnds('NL', 'BG', { from: {}, to: {} }, 'Amina Staff', NOW)).toThrow(/No company of ours sells in NL/);
    // While it is on, nothing is changed: switched off first, as its prices.
    expect(() => svc.setEnds('NL', 'BG', { from: {}, to: {} }, 'Amina Staff', NOW)).toThrow(/switch it off/);
  });

  it('two people switch it on: one proposes, a different one approves — one switches it off', () => {
    const svc = setup();
    readyKenya(svc);
    expect(svc.missing('NL', 'KE', NOW)).toEqual([]);
    expect(svc.propose('nl', 'ke', AMINA, NOW)).toMatchObject({ from: 'NL', to: 'KE', state: 'waiting', proposedBy: 'Amina Staff', mine: true });
    expect(svc.isOn('NL', 'KE')).toBe(false);
    expect(() => svc.approve('NL', 'KE', { name: 'amina  staff', key: 'acct-amina' }, NOW)).toThrow(/two people/);
    expect(svc.approve('NL', 'KE', BRIAN, NOW)).toMatchObject({ state: 'on', approvedBy: 'Brian Staff', mine: false });
    expect(svc.isOn('NL', 'KE')).toBe(true);
    // One direction only: Kenya to the Netherlands is its own route.
    expect(svc.isOn('KE', 'NL')).toBe(false);
    expect(svc.switchOff('NL', 'KE', AMINA, NOW + 1000).state).toBe('off');
    expect(svc.isOn('NL', 'KE')).toBe(false);
    expect(svc.view(AMINA, NOW).changes.map((c) => [c.what, c.by])).toEqual([
      ['off', 'Amina Staff'],
      ['approve', 'Brian Staff'],
      ['propose', 'Amina Staff'],
      ['fee', 'Amina Staff'],
      ['clearer', 'Amina Staff'],
      ['airport-open', 'Amina Staff'],
      ['warehouse', 'Amina Staff'],
      ['prices', 'Amina Staff'],
      ['arrival', 'Amina Staff'],
      ['carrier', 'Amina Staff'],
      ['departure', 'Amina Staff'],
    ]);
  });

  it('D16 — the route names its arrival airport; only that one, open with its licensed warehouse, counts', () => {
    const svc = setup();
    readyKenya(svc);
    expect(svc.missing('NL', 'KE', NOW)).toEqual([]);
    // Mombasa is named instead: it is not open, so the route is not ready — Nairobi being open does not count for it.
    svc.setArrival('NL', 'KE', 'MBA', 'Amina Staff', NOW);
    expect(svc.missing('NL', 'KE', NOW)).toEqual(['airport']);
    expect(() => svc.setArrival('NL', 'KE', 'AMS', 'Amina Staff', NOW)).toThrow(/not an airport we hold for KE/);
    svc.setArrival('NL', 'KE', 'NBO', 'Amina Staff', NOW);
    expect(svc.routeOf('NL', 'KE')?.arrival?.airport).toBe('NBO');
    expect(svc.warehouseAt('KE', 'NBO', NOW)).toMatchObject({ mdpId: 'mdp-nbo', tstLicence: 'TST-KE-0042' });
    expect(svc.warehouseAt('KE', 'NBO', Date.parse('2027-07-01T10:00:00Z'))).toBeUndefined();
    expect(svc.view(undefined, NOW).routes[0].arrivalAirports).toEqual(expect.arrayContaining(['NBO', 'MBA', 'KIS']));
  });

  it('2a — names where it leaves, who carries it and its prices, in the sending country; kept when it is switched off', () => {
    const svc = setup();
    expect(svc.prepare('NL', 'KE', NOW)).toMatchObject({ state: 'off', departureAirports: expect.arrayContaining(['AMS', 'MST', 'EIN']), departureHubs: [{ id: 'mdp-ams', name: 'Schiphol Hub' }], carriers: [{ id: 'fwd-nl', name: 'Holland Air Forwarding' }], currency: 'EUR' });
    // The departure is in the sending country: its airport, and an approved hub of ours there.
    expect(() => svc.setDeparture('NL', 'KE', { airport: 'NBO', mdpId: 'mdp-ams' }, 'Amina Staff', NOW)).toThrow(/not an airport we hold for NL/);
    expect(() => svc.setDeparture('NL', 'KE', { airport: 'AMS', mdpId: 'mdp-nbo' }, 'Amina Staff', NOW)).toThrow(/not in NL/);
    // The carrier is a forwarder or haulier from the sending country's directory — not a clearing agent, not another country's.
    expect(() => svc.setCarrier('NL', 'KE', 'agent-1', 'Amina Staff', NOW)).toThrow(/No forwarder or haulier/);
    expect(() => svc.setCarrier('NL', 'KE', 'fwd-1', 'Amina Staff', NOW)).toThrow(/No forwarder or haulier/);
    // The prices are the sending company's, in its money.
    expect(svc.setPrices('NL', 'KE', { S: 12.004, M: 19.5, L: 29 }, 'Amina Staff', NOW).prices).toMatchObject({ S: 12, M: 19.5, L: 29, currency: 'EUR' });
    expect(() => svc.setPrices('NL', 'KE', { S: 0, M: 1, L: 1 }, 'Amina Staff', NOW)).toThrow(/above nothing/);
    expect(() => setup({ companies: ['KE'] }).setPrices('NL', 'KE', { S: 1, M: 1, L: 1 }, 'Amina Staff', NOW)).toThrow(/No company of ours sells in NL/);
    readyKenya(svc);
    svc.propose('NL', 'KE', AMINA, NOW);
    // Not changed while waiting or on: what was approved is what parcels are booked on.
    expect(() => svc.setPrices('NL', 'KE', { S: 1, M: 1, L: 1 }, 'Amina Staff', NOW)).toThrow(/waiting for approval: switch it off or withdraw it/);
    svc.approve('NL', 'KE', BRIAN, NOW);
    expect(() => svc.setCarrier('NL', 'KE', 'fwd-nl', 'Amina Staff', NOW)).toThrow(/is on: switch it off/);
    svc.switchOff('NL', 'KE', AMINA, NOW);
    expect(svc.routeOf('NL', 'KE')).toMatchObject({ state: 'off', departure: { airport: 'AMS', mdpId: 'mdp-ams' }, carrier: { entityId: 'fwd-nl' }, prices: { M: 19.5 } });
  });

  it('a proposal is asked again at approval: what lapsed since refuses it', () => {
    const svc = setup();
    readyKenya(svc);
    svc.propose('NL', 'KE', AMINA, NOW);
    svc.setAirport('KE', 'NBO', false, 'Amina Staff', NOW);
    expect(() => svc.approve('NL', 'KE', BRIAN, NOW)).toThrow(/arrival airport in KE is not named, or not open/);
    expect(svc.decline('NL', 'KE', AMINA, NOW).state).toBe('off');
  });

  it('an airport is blocked until opened, and never opened without a licensed customs warehouse there', () => {
    const svc = setup();
    const view = svc.view(undefined, NOW);
    expect(view.arrivals).toEqual([]);
    expect(() => svc.setAirport('NL', 'MST', true, 'Amina Staff', NOW)).toThrow(/customs warehouse agreed there/);
    svc.setWarehouse('NL', 'AMS', { mdpId: 'mdp-ams', tstLicence: 'NL-TST-7', agreement: 'Douane Schiphol 2026-3' }, 'Amina Staff', NOW);
    // The owner's example: Schiphol open, Maastricht blocked.
    const nl = svc.setAirport('NL', 'AMS', true, 'Amina Staff', NOW);
    expect(nl.airports.filter((a) => ['AMS', 'MST', 'EIN'].includes(a.code)).map((a) => [a.code, a.open])).toEqual([
      ['AMS', true],
      ['MST', false],
      ['EIN', false],
    ]);
    expect(svc.openAirports('NL', NOW)).toEqual(['AMS']);
    // Not an airport of that country.
    expect(() => svc.setAirport('NL', 'NBO', true, 'Amina Staff', NOW)).toThrow(/not an airport we hold for NL/);
  });

  it('the warehouse is an approved hub of ours in the airport’s country; a licence that runs out closes the airport', () => {
    const svc = setup();
    expect(() => svc.setWarehouse('KE', 'NBO', { mdpId: 'mdp-ams', tstLicence: 'TST-1', agreement: 'AGR-1' }, 'Amina Staff', NOW)).toThrow(/not in KE/);
    expect(() => svc.setWarehouse('KE', 'NBO', { mdpId: 'mdp-new', tstLicence: 'TST-1', agreement: 'AGR-1' }, 'Amina Staff', NOW)).toThrow(/not approved/);
    expect(() => svc.setWarehouse('KE', 'NBO', { mdpId: 'mdp-nbo', tstLicence: 'TST-1', validUntil: '2026-01-01', agreement: 'AGR-1' }, 'Amina Staff', NOW)).toThrow(/already run out/);
    readyKenya(svc);
    const later = Date.parse('2027-07-01T10:00:00Z');
    expect(svc.openAirports('KE', later)).toEqual([]);
    const ke = svc.view(undefined, later).arrivals.find((a) => a.country === 'KE')!;
    expect(ke.airports.find((a) => a.code === 'NBO')).toMatchObject({ open: false, lapsed: true });
    expect(svc.missing('NL', 'KE', later)).toEqual(['airport']);
  });

  it('a clearing agent counts once it accepts, on its own side; our company clears only with its customs registration', () => {
    const svc = setup();
    expect(() => svc.setClearer('KE', { kind: 'agent', entityId: 'fwd-1' }, 'Amina Staff', NOW)).toThrow(/No clearing agent/);
    expect(svc.setClearer('KE', { kind: 'agent', entityId: 'agent-1' }, 'Amina Staff', NOW).clearer).toMatchObject({ kind: 'agent', name: 'Swift Clearing Ltd' });
    expect(svc.missing('NL', 'KE', NOW)).toContain('clearer');
    expect(() => svc.acceptAsClearer('KE', 'fwd-1', NOW)).toThrow(/not the clearing agent named/);
    svc.acceptAsClearer('KE', 'agent-1', NOW);
    expect(svc.missing('NL', 'KE', NOW)).not.toContain('clearer');
    expect(() => svc.setClearer('KE', { kind: 'company' }, 'Amina Staff', NOW)).toThrow(/registration as a customs representative/);
    expect(() => setup({ companies: ['NL'] }).setClearer('KE', { kind: 'company', registration: 'R-1' }, 'Amina Staff', NOW)).toThrow(/No company of ours stands in KE/);
  });

  // 2026-12-11 — the clearing-agent plan, part 3 (D1): where the arrival country asks it, only an agent whose licence is checked.
  it('names an agent to clear a country only with its licence there checked, and refused before anything is written', () => {
    const asked: Array<[string, string]> = [];
    const licences = {
      assertMayClear: (id: string, country: string) => {
        asked.push([id, country]);
        throw new Error('Swift Clearing Ltd has recorded no licence from Kenya Revenue Authority');
      },
    } as unknown as ClearingLicenceService;
    const svc = setup({ licences });
    expect(() => svc.setClearer('KE', { kind: 'agent', entityId: 'agent-1' }, 'Amina Staff', NOW)).toThrow(/no licence from Kenya Revenue Authority/);
    expect(asked).toEqual([['agent-1', 'KE']]);
    expect(svc.view(undefined, NOW).arrivals.find((a) => a.country === 'KE')?.clearer).toBeUndefined();
    // Our own company clears with its customs registration: no agent's licence is asked of it.
    expect(svc.setClearer('KE', { kind: 'company', registration: 'KRA-CR-881' }, 'Amina Staff', NOW).clearer).toMatchObject({ kind: 'company' });
  });

  // 2026-12-12 — part 6's W2: and only once its company agreed to the code of conduct in force; our own company is not asked.
  it('names an agent only once its company agreed to the code of conduct, refused before anything is written', () => {
    const conduct = {
      assertKept: (id: string) => {
        throw new Error(`${id} has not agreed to the code of conduct for clearing agents now in force`);
      },
    } as unknown as ClearingConductService;
    const svc = setup({ licences: { assertMayClear: () => undefined } as unknown as ClearingLicenceService, conduct });
    expect(() => svc.setClearer('KE', { kind: 'agent', entityId: 'agent-1' }, 'Amina Staff', NOW)).toThrow(/has not agreed/);
    expect(svc.view(undefined, NOW).arrivals.find((a) => a.country === 'KE')?.clearer).toBeUndefined();
    expect(svc.setClearer('KE', { kind: 'company', registration: 'KRA-CR-881' }, 'Amina Staff', NOW).clearer).toMatchObject({ kind: 'company' });
  });

  // 2026-12-11 — part 3's weaknesses: named under "warn only", the clearer keeps what it was named without.
  it('keeps on the clearer that it was named while its licence was not checked, the rule set to warn only', () => {
    const waived = { country: 'KE', authority: 'Kenya Revenue Authority', state: 'declared' as const, at: '2026-12-11T09:00:00.000Z' };
    const svc = setup({ licences: { assertMayClear: () => waived } as unknown as ClearingLicenceService });
    expect(svc.setClearer('KE', { kind: 'agent', entityId: 'agent-1' }, 'Amina Staff', NOW).clearer).toMatchObject({ kind: 'agent', licenceWaived: waived });
    const checked = setup({ licences: { assertMayClear: () => undefined } as unknown as ClearingLicenceService });
    expect(checked.setClearer('KE', { kind: 'agent', entityId: 'agent-1' }, 'Amina Staff', NOW).clearer?.licenceWaived).toBeUndefined();
  });

  // 2026-12-11 — the clearing-agent plan, part 1: the agent hears it is named, and hears of parcels on their way once it accepted.
  it('tells the agent it is named, and — once it accepted — of parcels on their way into its country', () => {
    const rung: Array<{ did: string; title: string; tag?: string }> = [];
    const notifications = { notify: (did: string, p: { title: string; tag?: string }) => (rung.push({ did, title: p.title, tag: p.tag }), Promise.resolve({})) } as unknown as NotificationService;
    const svc = setup({ notifications });
    svc.setClearer('KE', { kind: 'agent', entityId: 'agent-1' }, 'Amina Staff', NOW);
    expect(rung).toEqual([expect.objectContaining({ did: 'did:sbg:entity:agent-1', title: 'You are named to clear parcels into Kenya' })]);
    // Not accepted yet: nothing waits for it, so nobody is told.
    svc.tellParcelsComing('KE', 3, 'Kilimanjaro Air Cargo', 'AWB-176');
    expect(rung).toHaveLength(1);
    svc.acceptAsClearer('KE', 'agent-1', NOW);
    svc.tellParcelsComing('KE', 3, 'Kilimanjaro Air Cargo', 'AWB-176');
    expect(rung[1]).toMatchObject({ title: '3 parcels on the way into Kenya', tag: 'clearer:KE:coming:AWB-176' });
    // Our own company clearing is no agent to tell.
    svc.setClearer('KE', { kind: 'company', registration: 'KRA-CR-881' }, 'Amina Staff', NOW);
    svc.tellParcelsComing('KE', 1, 'Kilimanjaro Air Cargo', 'AWB-177');
    expect(rung).toHaveLength(2);
  });

  it('2b — a parcel is booked on a route only while it is on and its arrival airport open; it keeps the route as it stood', () => {
    const svc = setup();
    readyKenya(svc);
    expect(() => svc.bookable('NL', 'KE', NOW)).toThrow(/Parcels to Kenya are not sent from the Netherlands yet: no route between them is on/);
    expect(svc.onFrom('NL', NOW)).toEqual([]);
    svc.propose('NL', 'KE', AMINA, NOW);
    expect(() => svc.bookable('NL', 'KE', NOW)).toThrow(/no route between them is on/);
    svc.approve('NL', 'KE', BRIAN, NOW);
    const booked = svc.bookable('nl', 'ke', NOW);
    expect(booked).toEqual({
      from: 'NL',
      to: 'KE',
      departure: { airport: 'AMS', mdpId: 'mdp-ams', name: 'Schiphol Hub' },
      arrival: { airport: 'NBO', mdpId: 'mdp-nbo', name: 'Embakasi Hub' },
      carrier: { entityId: 'fwd-nl', name: 'Holland Air Forwarding' },
      prices: { S: 12, M: 19.5, L: 29, currency: 'EUR' },
    });
    expect(svc.onFrom('NL', NOW).map((r) => r.to)).toEqual(['KE']);
    expect(svc.onFrom('KE', NOW)).toEqual([]);
    // The warehouse's licence runs out while the route is on: nothing more is booked on it, and the counter is not offered it.
    const later = Date.parse('2027-07-01T10:00:00Z');
    expect(() => svc.bookable('NL', 'KE', later)).toThrow(/arrival airport is not open with its licensed customs warehouse/);
    expect(svc.onFrom('NL', later)).toEqual([]);
  });

  it('D20 — what a new receiver pays on top is set by the arrival company, in its money', () => {
    const svc = setup();
    expect(svc.readdressIn('KE')).toBeUndefined();
    expect(svc.setReaddressFees('KE', { storagePerDay: 49.999, handlingFee: 300 }, 'Amina Staff', NOW).readdress).toMatchObject({ storagePerDay: 50, handlingFee: 300, currency: 'KES' });
    expect(svc.readdressIn('ke')).toEqual({ storagePerDay: 50, handlingFee: 300, currency: 'KES' });
    expect(() => svc.setReaddressFees('KE', { storagePerDay: -1, handlingFee: 0 }, 'Amina Staff', NOW)).toThrow(/nothing or more/);
    expect(() => setup({ companies: ['NL'] }).setReaddressFees('KE', { storagePerDay: 1, handlingFee: 1 }, 'Amina Staff', NOW)).toThrow(/No company of ours stands in KE/);
  });

  it('4 — the countries a clearing agent is named for, and whether it has accepted there', () => {
    const svc = setup();
    expect(svc.clearsFor('agent-1')).toEqual([]);
    svc.setClearer('KE', { kind: 'agent', entityId: 'agent-1' }, 'Amina Staff', NOW);
    expect(svc.clearsFor('agent-1')).toEqual([{ country: 'KE', name: 'Kenya', namedAt: new Date(NOW).toISOString() }]);
    expect(svc.clearsIn('agent-1', 'KE')).toBe(false);
    svc.acceptAsClearer('KE', 'agent-1', NOW);
    expect(svc.clearsFor('agent-1')[0].acceptedAt).toBeDefined();
    expect(svc.clearsIn('agent-1', 'ke')).toBe(true);
    expect(svc.clearsIn('fwd-1', 'KE')).toBe(false);
    expect(svc.clearsFor('fwd-1')).toEqual([]);
  });

  it('the clearance fee is in the arrival company’s money; a route needs two countries', () => {
    const svc = setup();
    expect(svc.setFee('KE', 349.999, 'Amina Staff', NOW).fee).toMatchObject({ amount: 350, currency: 'KES' });
    expect(() => setup({ companies: ['NL'] }).setFee('KE', 100, 'Amina Staff', NOW)).toThrow(/No company of ours stands in KE/);
    expect(() => svc.propose('KE', 'KE', AMINA, NOW)).toThrow(/two different countries/);
    expect(() => svc.propose('NL', 'XX', AMINA, NOW)).toThrow(/No such country/);
  });
});
