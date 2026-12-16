/**
 * The names on a company's list of amounts — see `amounts.ts` for what each is and whose list applies.
 *
 * In a file of their own, with no imports, because the company's own types name them (an enum on a response class)
 * and those types are read before most of this module is: nothing here can be waiting on anything else.
 */
export const AMOUNT_KEYS = [
  'wholesale',
  'labourFee',
  'handoverFee',
  'shelvingFee',
  'releaseFee',
  'toteLoadFee',
  'mdpSortFee',
  'mdpPassOnFee',
  'mdpReceivePallet',
  'mdpReceiveCarton',
  'mdpReceiveCage',
  'mdpReceiveSack',
  'holdingFeePerDay',
  'freightPerKm',
  'freightBaseFee',
  'directPayFee',
] as const;
export type AmountKey = (typeof AMOUNT_KEYS)[number];

/**
 * 2026-12-15 — A HUB'S RECEIVING LIST FIGURES, ONE PER KIND OF UNIT (E3; the owner: "We need receiving fee limits indeed for units.
 * That means we also need a fee set per unit and not just per bag."): the figure on the company's list each kind of unit a hub takes
 * in from a store is measured against, as its sort fee is against `mdpSortFee`. The kinds are HUB_UNIT_KINDS (hub-arrival.types.ts).
 */
export const RECEIVING_AMOUNT_KEYS = { pallet: 'mdpReceivePallet', carton: 'mdpReceiveCarton', cage: 'mdpReceiveCage', sack: 'mdpReceiveSack' } as const;

export function isAmountKey(key: string): key is AmountKey {
  return (AMOUNT_KEYS as readonly string[]).includes(key);
}
