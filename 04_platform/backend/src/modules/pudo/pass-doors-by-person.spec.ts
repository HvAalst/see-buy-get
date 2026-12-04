import { BusinessDoorController } from './business-door.controller';
import { BusinessDoorService } from './business-door.service';
import { CallOffController } from './call-off.controller';
import { HubCarrierController } from './hub-carrier.controller';

/*
 * 2026-12-04 — WHO TYPED A DRIVER'S PASS, AT EVERY DOOR THAT TRIES ONE (the owner: "go ahead with your suggestions only"): a
 * place's wrong badge codes are counted per person where its people sign in as themselves (FleetService PassTypedAt.by),
 * so each door hands on the key of that person's own sign-in (staffKeyOf) — and nothing for the place's own sign-in, which
 * is counted as the place. Built by hand with stand-ins: what each door hands on is all that is looked at here; the
 * counting itself is the parcel service spec's.
 */
describe('a door that tries a driver’s pass says which of the place’s people typed it', () => {
  const SHOP = 'did:glos:door-shop';
  const HUB = 'did:glos:door-hub';
  const PASS = 'DRV-1A2B3C4D-123456';
  const person = (role: 'agent' | 'mdp', did: string) => ({ active: true, role, did, revocationKey: 'shopstaff:ssm_amina', actorName: 'Amina' }) as never;
  const place = (role: 'agent' | 'mdp', did: string) => ({ active: true, role, did }) as never;
  const hubs = { require: () => ({ mdpId: 'mdp_door', did: HUB, name: 'Ghala Moja' }) } as never;

  it('the shop handing a business’s parcel to the driver of its load', () => {
    const handed: unknown[][] = [];
    const doors = { hand: (...a: unknown[]) => (handed.push(a), []) } as unknown as BusinessDoorService;
    const c = new BusinessDoorController(doors, { get: () => ({ did: SHOP, shopName: 'Duka Moja' }) } as never);
    c.handToDoorDriver(SHOP, 'P-1', { badge: PASS } as never, person('agent', SHOP));
    c.handToDoorDriver(SHOP, 'P-1', { badge: PASS } as never, place('agent', SHOP));
    expect(handed.map((a) => a[5])).toEqual(['shopstaff:ssm_amina', undefined]);
    expect(handed.map((a) => a[3])).toEqual(['Amina', 'Duka Moja']);
  });

  it('…and the business door hands it on to the pass, with the shop as the place', () => {
    const tried: unknown[][] = [];
    const dispatch = {
      handDeliversParcel: (...a: unknown[]) => {
        tried.push(a);
        throw new Error('the pass is tried here');
      },
    };
    const parcels = { get: () => ({ destAgentDid: SHOP, status: 'Ready_For_Pickup' }), holdingOwed: () => ({ amount: 0, currency: 'KES' }) };
    const service = new BusinessDoorService(dispatch as never, parcels as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    (service as unknown as { doors: Map<string, unknown> }).doors.set('P-1', { parcelId: 'P-1', shopDid: SHOP, shopName: 'Duka Moja', state: 'posted', freightId: 'frt_door', vendorId: 'v_door', currency: 'KES' });
    expect(() => service.hand(SHOP, 'P-1', PASS, 'Amina', Date.now(), 'shopstaff:ssm_amina')).toThrow('the pass is tried here');
    expect(() => service.hand(SHOP, 'P-1', PASS, 'Duka Moja', Date.now())).toThrow('the pass is tried here');
    expect(tried.map((a) => a[5])).toEqual([{ did: SHOP, name: 'Duka Moja', by: 'shopstaff:ssm_amina' }, { did: SHOP, name: 'Duka Moja' }]);
  });

  it('the hub handing a called-off box to the driver bringing it back', () => {
    const handed: unknown[][] = [];
    const callOffs = { handToDriver: (...a: unknown[]) => (handed.push(a), []) };
    const c = new CallOffController(callOffs as never, {} as never, hubs, {} as never, {} as never);
    c.handToDriver('mdp_door', 'P-2', { badge: PASS } as never, person('mdp', HUB));
    c.handToDriver('mdp_door', 'P-2', { badge: PASS } as never, place('mdp', HUB));
    expect(handed.map((a) => a[5])).toEqual(['shopstaff:ssm_amina', undefined]);
  });

  it('the hub sending its carriers with a driver to another hub', () => {
    const sent: unknown[][] = [];
    const moves = { send: (...a: unknown[]) => (sent.push(a), {}) };
    const c = new HubCarrierController({} as never, hubs, moves as never);
    const dto = { carrierId: 'hc_1', count: 1, toMdpId: 'mdp_other', driverBadgeId: PASS, wayBack: 'with_driver' } as never;
    c.send('mdp_door', dto, person('mdp', HUB));
    c.send('mdp_door', dto, place('mdp', HUB));
    expect(sent.map((a) => a[4])).toEqual(['shopstaff:ssm_amina', undefined]);
  });
});
