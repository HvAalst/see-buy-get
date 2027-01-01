import { CaseReachService } from './case-reach.service';

/**
 * WHO IS ON A CASE (case-reach.service.ts), found from what the case is about: a load of a business carried by a fleet, a parcel on a bus,
 * a bag at a hub, a driver whose day ended with goods aboard. The route itself is held by test/case-reach.e2e-spec.ts.
 */
describe('who can be called about a case', () => {
  const none = () => {
    throw new Error('not there');
  };
  const DRIVERS: Record<string, { did: string; displayName: string; badgeId: string; managerDid?: string }> = {
    'did:amos': { did: 'did:amos', displayName: 'Amos', badgeId: 'DRV-1', managerDid: 'did:kilima' },
    'did:sara': { did: 'did:sara', displayName: 'Sara', badgeId: 'DRV-2' },
  };
  const SHOPS: Record<string, { did: string; shopName: string; vaultRef?: string }> = { 'did:a': { did: 'did:a', shopName: 'Shop A', vaultRef: 'v1' }, 'did:b': { did: 'did:b', shopName: 'Shop B' } };
  const HUB = { mdpId: 'mdp_1', did: 'did:hub', name: 'Hub One', contactPhone: '+254700000009' };
  const FREIGHT: Record<string, object> = {
    'FRT-1': { freightId: 'f1', code: 'FRT-1', status: 'in_transit', claimedBy: 'did:amos', pickupLabel: 'Nakuru', destLabel: 'Nairobi', carriage: { plate: 'KDA 1A' }, postedByDid: 'did:biz' },
    'FRT-2': { freightId: 'f2', code: 'FRT-2', status: 'in_transit', claimedBy: 'did:amos', pickupLabel: 'Nakuru', destLabel: 'Nairobi', contract: { shipperName: 'Typed Shipper' } },
  };
  const PARCELS: Record<string, object> = {
    'PUD-1': { parcelId: 'PUD-1', status: 'On_Bus', toteId: 't1', originAgentDid: 'did:a', destAgentDid: 'did:b', vendorId: 'ven_1' },
    'PUD-2': { parcelId: 'PUD-2', status: 'At_MDP', atMdpId: 'mdp_1', originAgentDid: 'did:a', destAgentDid: 'did:a' },
    'PUD-3': { parcelId: 'PUD-3', status: 'On_Bus', originAgentDid: 'did:a', destAgentDid: 'did:b', custody: [{ holderKind: 'driver', holderId: 'did:amos', to: 'x' }, { holderKind: 'driver', holderId: 'did:sara' }] },
  };
  const TOTES: Record<string, object> = { t1: { toteId: 't1', code: 'BAG-1', carriedBy: 'did:sara', locationId: 'did:a' }, t2: { toteId: 't2', code: 'BAG-2', locationId: 'mdp_1' } };

  function reachOf(kind: string, subject: string, state = 'open') {
    const c = { caseId: 'c1', kind, subject, state, history: [] };
    const service = new CaseReachService(
      { get: () => c } as never,
      { freightByCode: (code: string) => FREIGHT[code], senderDidOf: (f: { postedByDid?: string }) => f.postedByDid ?? 'did:kilima', carrierOf: () => 'did:kilima' } as never,
      { get: (id: string) => PARCELS[id] ?? none() } as never,
      { requireById: (id: string) => TOTES[id] ?? none(), requireByCode: (code: string) => Object.values(TOTES).find((t) => (t as { code: string }).code === code) ?? none() } as never,
      { find: (did: string) => SHOPS[did], list: () => Object.values(SHOPS), hasPhone: (did: string) => Boolean(SHOPS[did]?.vaultRef), phoneForStaff: () => '+254711' } as never,
      { find: (id: string) => (id === HUB.mdpId ? HUB : undefined), byDid: (did: string) => (did === HUB.did ? HUB : undefined), list: () => [HUB] } as never,
      { find: (did: string) => DRIVERS[did], byBadge: (b: string) => Object.values(DRIVERS).find((d) => d.badgeId === b), hasPhone: () => true, phoneForStaff: () => '+254722' } as never,
      { get: (did: string) => (did === 'did:kilima' ? { did, companyName: 'Kilima Haulage Ltd', tradingName: 'Kilima', contactPhone: '+254733' } : none()) } as never,
      { byDid: (did: string) => (did === 'did:store' ? { did, name: 'Duka' } : undefined), has: (id: string) => id === 'ven_1', get: () => ({ did: 'did:store', name: 'Duka' }) } as never,
      { byDid: (did: string) => (did === 'did:biz' ? { entityId: 'ent_1', name: 'Biz Ltd' } : undefined) } as never,
      { of: (id: string) => (id === 'ent_1' ? { contactName: 'Wanjiru', phone: '+254744' } : undefined) } as never,
      { subscriptionsFor: (did: string) => (did === 'did:sara' ? [{}] : []) } as never,
      { vehicleForDriver: () => ({ plate: 'KDB 2B' }), atWork: () => ({ state: 'off', since: '2026-12-28T18:00:00.000Z' }) } as never,
    );
    return service.of('c1');
  }
  const who = (r: { parties: Array<{ party: string; name: string; line?: string; held: boolean }> }) => r.parties.map((p) => `${p.party}: ${p.name}${p.line ? ` (${p.line})` : ''}${p.held ? '' : ' — no number'}`);

  it('a load: its driver with the vehicle it was taken over in, the fleet’s office, and the business that sent it by its contact card', () => {
    const r = reachOf('Load_Not_Arrived', 'FRT-1');
    expect(who(r)).toEqual(['driver: Amos (DRV-1 · KDA 1A)', 'office: Kilima', 'sender: Biz Ltd (Wanjiru)']);
    expect(r.load).toMatchObject({ code: 'FRT-1', from: 'Nakuru', to: 'Nairobi' });
    expect(r).toMatchObject({ canAsk: true, canSay: true });
    expect(JSON.stringify(r)).not.toMatch(/\+2547/);
    // Before somebody is rung: whether they are at work, and whether a notice would be heard at all. A fleet's driver has no file of their own here.
    expect(r.parties[0]).toMatchObject({ atWork: { state: 'off', since: '2026-12-28T18:00:00.000Z' }, takesNotices: false });
    expect(r.parties[0]).not.toHaveProperty('opens');
    expect(reachOf('Ghost_Bus', 'PUD-1').parties[0]).toMatchObject({ takesNotices: true, opens: { kind: 'drivers', ref: 'did:sara' } });
  });

  it('a load the carrier typed in itself: the shipper by name, never the carrier’s own office as who sent it; and the vehicle its driver has now', () => {
    expect(who(reachOf('Load_Not_Arrived', 'FRT-2'))).toEqual(['driver: Amos (DRV-1 · KDB 2B)', 'office: Kilima', 'sender: Typed Shipper — no number']);
  });

  it('only a load that has not arrived is asked about, and only while its case is open', () => {
    expect(reachOf('Held_By_Authority', 'FRT-1')).toMatchObject({ canAsk: false, canSay: false });
    expect(reachOf('Load_Not_Arrived', 'FRT-1', 'done')).toMatchObject({ canAsk: false, canSay: false });
  });

  it('a parcel: whoever has it now first, then its two shops, then the store', () => {
    expect(who(reachOf('Ghost_Bus', 'PUD-1'))).toEqual(['driver: Sara (DRV-2 · KDB 2B)', 'shop_from: Shop A', 'shop_to: Shop B — no number', 'sender: Duka — no number']);
    // Not in a bag: the driver who holds it now, not one who had it before.
    expect(who(reachOf('Ghost_Bus', 'PUD-3'))[0]).toBe('driver: Sara (DRV-2 · KDB 2B)');
    // At a hub, sent and collected at one shop: that shop once.
    expect(who(reachOf('Stuck_At_MDP', 'PUD-2'))).toEqual(['hub: Hub One', 'shop_from: Shop A']);
    expect(reachOf('Stuck_At_MDP', 'PUD-2').opens).toEqual({ kind: 'parcels', ref: 'PUD-2' });
  });

  it('a bag, a shop, a hub and a driver by what the case calls them', () => {
    expect(who(reachOf('Tamper_Hold', 'BAG-2'))).toEqual(['hub: Hub One']);
    expect(who(reachOf('Shop_Found_Shut', 'Shop A'))).toEqual(['shop: Shop A']);
    expect(who(reachOf('Hub_Down_Unconfirmed', 'Hub One'))).toEqual(['hub: Hub One']);
    expect(who(reachOf('Cargo_After_Shift', 'DRV-1'))).toEqual(['driver: Amos (DRV-1 · KDB 2B)', 'office: Kilima']);
    expect(who(reachOf('Blocked_Corridor', 'A to B'))).toEqual([]);
  });
});
