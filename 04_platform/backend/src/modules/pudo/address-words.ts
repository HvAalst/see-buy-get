/**
 * AN ADDRESS AS PEOPLE WRITE IT (2026-12-23 — the owner, on a route's destination: "The found location should appear more
 * prominent"). OpenStreetMap's own line starts with the house number and names every level there is — the number, the street, the
 * neighbourhood, the town, the municipality, the province, the country, the postcode, the country again — where an envelope says
 * three things: the street and the number, the postcode and the town, the country. This makes those three of the parts it sends.
 */

/** The parts of an address as a Nominatim-compatible service names them (addressdetails=1) — only what is read. */
export interface AddressParts {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  square?: string;
  footway?: string;
  cycleway?: string;
  path?: string;
  place?: string;
  city?: string;
  town?: string;
  village?: string;
  hamlet?: string;
  municipality?: string;
  county?: string;
  state?: string;
  postcode?: string;
  country?: string;
  country_code?: string;
}

/** Where the house number follows the street ("Dorpsstraat 12"): the rest of the world writes it before ("12 Moi Avenue"). */
const NUMBER_AFTER = new Set(
  'nl be de at ch li dk se no fi is ee lv lt pl cz sk hu ro bg hr si rs ba me mk al gr cy it es pt tr ua by ru md br ar cl co mx pe uy'.split(' '),
);
/** Where the postcode follows the town ("London SW1A 1AA", "Nairobi 00100"): elsewhere it stands before it ("1011 AB Amsterdam"). */
const POSTCODE_AFTER = new Set('gb ie us ca au nz ke ug tz rw et ng gh za in pk bd sg hk th id my ph jp eg ae sa'.split(' '));

const said = (v: string | undefined): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

/**
 * The address in three parts, or `undefined` where the service sent too little to make one of — its own line is then used. The
 * name of a place that has one of its own (a market, a station) goes first; a town says its province, for two towns of one name.
 */
export function addressWords(parts: AddressParts | undefined, name?: string): string | undefined {
  if (!parts) return undefined;
  const cc = said(parts.country_code).toLowerCase();
  const road = said(parts.road) || said(parts.pedestrian) || said(parts.square) || said(parts.footway) || said(parts.cycleway) || said(parts.path) || said(parts.place);
  const number = said(parts.house_number);
  if (number && !road) return undefined;
  const town = said(parts.city) || said(parts.town) || said(parts.village) || said(parts.hamlet) || said(parts.municipality) || said(parts.county);
  const called = said(name);
  if (!road && !town && !called) return undefined;
  const street = !number ? road : NUMBER_AFTER.has(cc) ? `${road} ${number}` : `${number} ${road}`;
  // A postcode is the house's own; of a street or a town it is one of several.
  const code = number ? said(parts.postcode).replace(cc === 'nl' ? /^(\d{4})([A-Za-z]{2})$/ : /^$/, '$1 $2') : '';
  const place = !code ? town : !town ? code : POSTCODE_AFTER.has(cc) ? `${town} ${code}` : `${code} ${town}`;
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const own = called && !same(called, road) && !same(called, number) && !same(called, town) ? called : '';
  const province = !road && !own ? said(parts.state) : '';
  const line: string[] = [];
  for (const part of [own, street, place, province, said(parts.country)]) if (part && !line.some((p) => same(p, part))) line.push(part);
  return line.length ? line.join(', ') : undefined;
}
