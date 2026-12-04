import { bagHolderOf, type BagHolderLookups } from './bag-holder';

/**
 * 2026-12-03 — WHO HOLDS A BAG, for every notice about a bag where it stands. A business's own place is a store record
 * nobody signs in to: the business is told in its own bell, never that record.
 */
describe('who holds a bag, to be told of it', () => {
  const look: BagHolderLookups = {
    hubDid: (id) => (id === 'mdp_1' ? 'did:glos:hub-1' : undefined),
    isShop: (did) => did === 'did:glos:shop-1',
    businessOf: (did) => (did === 'did:glos:dock-of-business' ? 'did:glos:business-1' : undefined),
  };

  it('is the hub by its sign-in, the shop, the business itself, or the store at whose dock it stands', () => {
    expect(bagHolderOf({ locationId: 'mdp_1' }, look)).toEqual({ did: 'did:glos:hub-1', at: 'hub' });
    expect(bagHolderOf({ locationId: 'did:glos:shop-1' }, look)).toEqual({ did: 'did:glos:shop-1', at: 'shop' });
    expect(bagHolderOf({ locationId: 'did:glos:dock-of-business' }, look)).toEqual({ did: 'did:glos:business-1', at: 'business' });
    expect(bagHolderOf({ locationId: 'did:glos:store-1' }, look)).toEqual({ did: 'did:glos:store-1', at: 'store' });
  });

  it('is the driver carrying it on a bus — and nobody where no app driver carries it', () => {
    expect(bagHolderOf({ locationId: 'bus:BADGE-1', carriedBy: 'did:glos:driver-1' }, look)).toEqual({ did: 'did:glos:driver-1', at: 'driver' });
    expect(bagHolderOf({ locationId: 'bus:STAFF-LIST' }, look)).toBeUndefined();
    expect(bagHolderOf({ locationId: '' }, look)).toBeUndefined();
  });

  it('asks whether it is a hub first: a hub is never taken for a shop or a store', () => {
    const everything: BagHolderLookups = { hubDid: () => 'did:glos:hub-2', isShop: () => true, businessOf: () => 'did:glos:business-2' };
    expect(bagHolderOf({ locationId: 'mdp_2' }, everything)).toEqual({ did: 'did:glos:hub-2', at: 'hub' });
  });
});
