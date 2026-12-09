import { SbgController } from './pudo.controller';

/**
 * 2026-12-06 — CALL THE SHOP, OR THE HUB (the owner: "fix all as recommended", the second): the number behind the console's
 * call button on the list of shops and hubs where ID numbers typed were not the drivers'. Only while it waits on staff, and
 * looked up only then: a hub's own contact number, a shop's mobile from the vault with a receipt against who asked. A number
 * handed out is a step kept with the shop or hub; none held is an answer, and no step.
 */
describe('the number behind “Call the shop” and “Call the hub”', () => {
  const staff = { active: true, role: 'operator', sub: 'operator:opr_a', did: 'operator:opr_a', scopes: ['*'], actorName: 'Amina Otieno', revocationKey: 'operator:opr_a' } as never;
  const HUB = 'did:glos:hub-thika';
  const SHOP = 'did:glos:shop-mawe';

  /** The controller with stand-ins that note each step kept and each look into a shop's vault. */
  function controllerWith(opts: { waiting?: boolean; hubPhone?: string; shopPhone?: string }) {
    const steps: Array<{ did: string; reach: string; by: string }> = [];
    const looked: Array<{ did: string; requester: string; purpose: string }> = [];
    const controller = Object.create(SbgController.prototype) as SbgController;
    Object.assign(controller as object, {
      drivers: {
        idMissCounterWaiting: () => opts.waiting ?? true,
        idMissCounterCalled: (did: string, reach: string, by: string) => void steps.push({ did, reach, by }),
      },
      mdps: { list: () => [{ did: HUB, contactPhone: opts.hubPhone }], byDid: (did: string) => (did === HUB ? { did: HUB, contactPhone: opts.hubPhone } : undefined) },
      agents: { phoneForStaff: (did: string, requester: string, purpose: string) => (looked.push({ did, requester, purpose }), opts.shopPhone) },
    });
    return { controller, steps, looked };
  }
  const refusal = (fn: () => unknown): { code?: string } => {
    try {
      fn();
    } catch (e) {
      return e as { code?: string };
    }
    throw new Error('not refused');
  };

  it('calls a hub on the contact number it gave, and a shop on its mobile, looked up with a receipt against who asked', () => {
    const hub = controllerWith({ hubPhone: ' +254 711 000 111 ' });
    expect(hub.controller.counterReach(HUB, staff)).toEqual({ who: 'hub', held: true, phone: '+254 711 000 111' });
    expect(hub.steps).toEqual([{ did: HUB, reach: 'hub', by: 'Amina Otieno' }]);
    // A hub keeps its number on its record: no shop's vault is opened for it.
    expect(hub.looked).toEqual([]);
    const shop = controllerWith({ shopPhone: '+254722000222' });
    expect(shop.controller.counterReach(SHOP, staff)).toEqual({ who: 'shop', held: true, phone: '+254722000222' });
    expect(shop.looked).toEqual([{ did: SHOP, requester: 'operator:opr_a', purpose: 'badge-id-miss-counter' }]);
    expect(shop.steps).toEqual([{ did: SHOP, reach: 'shop', by: 'Amina Otieno' }]);
  });

  it('says when no number is held — a hub that gave none, a shop with none in the vault — and keeps no step', () => {
    const hub = controllerWith({ hubPhone: '   ' });
    expect(hub.controller.counterReach(HUB, staff)).toEqual({ who: 'hub', held: false });
    const shop = controllerWith({});
    expect(shop.controller.counterReach(SHOP, staff)).toEqual({ who: 'shop', held: false });
    expect([...hub.steps, ...shop.steps]).toEqual([]);
  });

  it('is refused while nothing waits about the shop or hub, before any number is looked up', () => {
    const shop = controllerWith({ waiting: false, shopPhone: '+254722000222' });
    expect(refusal(() => shop.controller.counterReach(SHOP, staff))).toMatchObject({ code: 'INVALID_STATE' });
    const hub = controllerWith({ waiting: false, hubPhone: '+254711000111' });
    expect(refusal(() => hub.controller.counterReach(HUB, staff))).toMatchObject({ code: 'INVALID_STATE' });
    expect([...shop.looked, ...shop.steps, ...hub.steps]).toEqual([]);
  });
});
