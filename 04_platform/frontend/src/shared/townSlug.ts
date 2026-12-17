/**
 * "Dar es Salaam" → "dar-es-salaam", "አዲስ አበባ" → "አዲስ-አበባ": a town's address, the same as the server's (backend
 * network-pulse.service.ts, townSlug), which names the town pages and the front page's prices by it. A shop's town is its
 * `zone`, as it was typed. Both are held to townSlug.samples.json (here by townSlug.test.ts, there by town-slug.spec.ts).
 *
 * 2026-12-17 — in the town's own script (internationalised addresses, percent-encoded on the wire): letters, marks and digits of
 * every script are kept; Latin accents still go. A name with no letter or digit at all has no address (''), and no page.
 */
export function townSlug(town: string): string {
  return town
    .normalize('NFKD')
    .replace(/(\p{Script=Latin})[\u0300-\u036f]+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * 2026-12-17 — BORDER TOWNS. Towns in more than one country can share a name (Busia is in Kenya and in Uganda; Moyale in Kenya and
 * in Ethiopia): the server then gives each its own address, its country's code appended (`busia-ke`, `busia-ug`); a town in one
 * country keeps its plain address (backend network-pulse.service.ts, townAddresses; the samples' `border` cases).
 */
export function countryAddress(slug: string, country: string): string {
  return `${slug}-${country.toLowerCase()}`;
}

/**
 * Whether a shop stands at a town's address: its town's plain address, or the one with its country's code. Which of the two the
 * server gave depends on every town it lists, and that list is the server's: a shop is found by either, and a border town's
 * address (`busia-ke`) finds only that country's shops.
 */
export function atTownAddress(shop: { zone: string; country?: string }, address: string): boolean {
  const slug = townSlug(shop.zone);
  if (!slug || !address) return false;
  return address === slug || Boolean(shop.country && address === countryAddress(slug, shop.country));
}

/** Whether a town's address carries its country's code (`busia-ke`): a town that shares its name with one in another country. */
export function sharesItsName(p: { town: string; slug: string; country?: string }): boolean {
  const slug = townSlug(p.town);
  return Boolean(slug && p.country && p.slug === countryAddress(slug, p.country));
}

/**
 * 2026-12-17 — A TOWN AS A PAGE NAMES IT (the coordinator): "Busia, Kenya" where its address carries its country's code, so that
 * people and search engines can tell Busia in Kenya from Busia in Uganda — the country named in the reader's language (English
 * where the device has no name for it, the code where neither). Every other town, its name alone, as before.
 */
export function townCalled(p: { town: string; slug: string; country?: string }, locale: string | undefined): string {
  if (!sharesItsName(p)) return p.town;
  let country = p.country!;
  try {
    country = new Intl.DisplayNames(locale ? [locale, 'en'] : ['en'], { type: 'region' }).of(country) ?? country;
  } catch {
    // The code itself: still tells the two towns apart.
  }
  return `${p.town}, ${country}`;
}

/** A town's address as an address carries it: `/towns/አዲስ-አበባ/` arrives as `/towns/%E1%8A%A0…/`. Undefined when it is not one. */
export function townSlugOf(segment: string): string | undefined {
  let said: string;
  try {
    said = decodeURIComponent(segment);
  } catch {
    return undefined;
  }
  return said && said.length <= 120 && townSlug(said) === said ? said : undefined;
}
