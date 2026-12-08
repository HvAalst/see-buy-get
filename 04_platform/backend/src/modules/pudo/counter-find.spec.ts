import { SbgController } from './pudo.controller';

/**
 * 2026-12-07 — A SHOP OR HUB FOUND BY PART OF ITS NAME (the owner: "Still many weaknesses, fix them as well", W1): on Badge
 * photos, so what is kept about the ID numbers typed there can be read after it left the list of shops and hubs where they
 * were not the drivers'. Matched on its name alone; every one whose name matches, steps or none; counts and a date only;
 * refused with nothing typed, before anything is read.
 */
describe('a shop or hub found by part of its name', () => {
  const SHOP = 'did:glos:shop-mawe';
  const CORNER = 'did:glos:shop-kilima';
  const ZAWADI = 'did:glos:shop-zawadi';
  const HUB = 'did:glos:hub-mawe';
  const AMANI = 'did:glos:hub-amani';
  const LATEST = '2026-12-06T12:00:00.000Z';
  const STEPS: Record<string, Array<Record<string, unknown>>> = {
    // Newest first, as the service keeps them.
    [SHOP]: [
      { act: 'seen', at: LATEST, drivers: 5, by: 'Amina Otieno', reason: 'A new clerk typed the plate; shown how to read the card.' },
      { act: 'told', at: '2026-12-06T11:00:00.000Z', drivers: 5, checked: 22 },
    ],
    [CORNER]: [{ act: 'told', at: '2026-12-05T09:00:00.000Z', drivers: 5 }],
  };

  /** The controller with stand-ins that note when the shops and the hubs are read. */
  function controllerWith(waiting: string[] = []) {
    const read: string[] = [];
    const controller = Object.create(SbgController.prototype) as SbgController;
    Object.assign(controller as object, {
      agents: {
        list: () => {
          read.push('shops');
          return [
            { did: SHOP, shopName: 'Mawe Shop', ownerName: 'Juma Mwangi', mobile: '+254700000001', country: 'KE' },
            { did: CORNER, shopName: 'Kilima Corner Shop', ownerName: 'Neema Mushi', mobile: '+255700000002', country: 'TZ' },
            { did: ZAWADI, shopName: 'Zawadi Shop', ownerName: 'Baraka Odhiambo', mobile: '+254700000003', country: 'KE' },
          ];
        },
        countryOf: (a: { country: string }) => a.country,
      },
      mdps: {
        list: () => {
          read.push('hubs');
          return [
            { did: HUB, name: 'Mawe Sort Hub', country: 'KE', contactPhone: '+254711000111' },
            { did: AMANI, name: 'Amani Sort Hub', country: 'KE', contactPhone: '+254711000222' },
          ];
        },
        countryOf: (m: { country: string }) => m.country,
      },
      drivers: {
        idMissCounterHistory: (did: string) => STEPS[did] ?? [],
        idMissCounterWaiting: (did: string) => waiting.includes(did),
      },
    });
    return { controller, read };
  }
  const names = (r: { items: Array<{ name: string }> }) => r.items.map((x) => x.name);
  const refusal = (fn: () => unknown): { code?: string } => {
    try {
      fn();
    } catch (e) {
      return e as { code?: string };
    }
    throw new Error('not refused');
  };

  it('finds by every word typed, in any order and any case, in the name alone — never by the owner, a phone, the DID or the country', () => {
    const { controller } = controllerWith();
    expect(names(controller.findCounters('MAWE'))).toEqual(['Mawe Shop', 'Mawe Sort Hub']);
    expect(names(controller.findCounters('  shop mawe  '))).toEqual(['Mawe Shop']);
    expect(names(controller.findCounters('corner KILIMA'))).toEqual(['Kilima Corner Shop']);
    for (const q of ['Juma', 'Mwangi', '+254700000001', '+254711000111', SHOP, 'glos', 'KE', 'TZ']) expect(controller.findCounters(q)).toEqual({ items: [] });
  });

  it('says what is kept with each in a count and a date, and whether it waits on the list now — none kept said as none', () => {
    const { controller } = controllerWith([SHOP]);
    expect(controller.findCounters('mawe')).toEqual({
      items: [
        { did: SHOP, name: 'Mawe Shop', kind: 'shop', country: 'KE', steps: 2, lastAt: LATEST, waiting: true },
        { did: HUB, name: 'Mawe Sort Hub', kind: 'hub', country: 'KE', steps: 0, waiting: false },
      ],
    });
    // Nothing kept: no date at all, not an empty one.
    expect('lastAt' in controller.findCounters('mawe sort').items[0]).toBe(false);
    expect(controllerWith().controller.findCounters('mawe shop').items[0].waiting).toBe(false);
  });

  it('lists what has steps first, the latest first, then the rest by name — shops and hubs together', () => {
    const { controller } = controllerWith();
    expect(names(controller.findCounters('a'))).toEqual(['Mawe Shop', 'Kilima Corner Shop', 'Amani Sort Hub', 'Mawe Sort Hub', 'Zawadi Shop']);
  });

  it('is refused with nothing typed, before any shop or hub is read', () => {
    const { controller, read } = controllerWith();
    for (const q of [undefined, '', '   ']) expect(refusal(() => controller.findCounters(q))).toMatchObject({ code: 'FIELD_REQUIRED' });
    expect(read).toEqual([]);
  });

  it('carries counts and a date only: never a step’s words, who did it, the owner, a phone or an ID number', () => {
    const { controller } = controllerWith([SHOP]);
    const found = controller.findCounters('mawe');
    const allowed = ['country', 'did', 'kind', 'lastAt', 'name', 'steps', 'waiting'];
    for (const row of found.items) expect(Object.keys(row).filter((k) => !allowed.includes(k))).toEqual([]);
    const json = JSON.stringify(found);
    for (const secret of ['Amina', 'new clerk', 'Juma', '+254700000001', '+254711000111', '"reason"', '"by"', '"checked"']) expect(json).not.toContain(secret);
  });
});
