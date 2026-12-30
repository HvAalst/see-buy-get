/**
 * 2026-12-30 — THE SELLER OF EVERY EXAMPLE of an order link: in the practice round of the Store app, on the buyer's example page and on the page
 * /@hana-fashion, so whoever goes from one to the other meets the same store. The page name is nobody's, for good (the server never gives it:
 * backend/src/foundation/handle/handle.service.ts).
 */
export const EXAMPLE_SELLER = 'Hana Fashion';
export const EXAMPLE_PAGE = 'hana-fashion';
/** The address of one of its three things, under the front door: the country says the money, and no code of a real link holds an L. */
export const exampleLinkPath = (country: string, item: 1 | 2 | 3): string => `@${EXAMPLE_PAGE}/EXAMP-LE${country}${item}`;
