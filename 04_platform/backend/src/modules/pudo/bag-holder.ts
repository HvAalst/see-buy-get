/**
 * 2026-12-03 — WHO HOLDS A BAG, to be told of it in their own bell (the owner: "I agree on all the weaknesses"). Asked by every
 * notice about a bag where it stands: a bag held for room at its hub, let go on, and typing its number closed.
 *
 * Where the bag stands (`Tote.locationId`) says who: a hub by its id, a shop by its DID, a driver's bus by `bus:<badge>` with
 * the driver who carries it (`carriedBy`, an app driver; a bus on staff's corridor list has nobody to tell), and a dock by the
 * store record's DID. A BUSINESS's own place is a store record nobody signs in to (VendorService.openForBusiness): the
 * business reads its own bell, so it is told there — never the record's, which nobody reads.
 */
export type BagHolderAt = 'hub' | 'driver' | 'shop' | 'business' | 'store';

export interface BagHolder {
  did: string;
  at: BagHolderAt;
}

export interface BagHolderLookups {
  /** The DID of the hub with this id, if it is a hub's. */
  hubDid(locationId: string): string | undefined;
  /** Whether this DID is a shop's. */
  isShop(did: string): boolean;
  /** The business whose parcel account this store record is, if it is one. */
  businessOf(did: string): string | undefined;
}

export function bagHolderOf(bag: { locationId: string; carriedBy?: string }, look: BagHolderLookups): BagHolder | undefined {
  const where = bag.locationId;
  if (!where) return undefined;
  const hub = look.hubDid(where);
  if (hub) return { did: hub, at: 'hub' };
  if (where.startsWith('bus:')) return bag.carriedBy ? { did: bag.carriedBy, at: 'driver' } : undefined;
  if (look.isShop(where)) return { did: where, at: 'shop' };
  const business = look.businessOf(where);
  if (business) return { did: business, at: 'business' };
  return { did: where, at: 'store' };
}
