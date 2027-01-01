import { hashPhone } from '../../foundation/identity/phone';
import { StaffCountryRegistry } from '../../foundation/auth/staff-country.registry';
import { StaffCountryInterceptor } from '../../foundation/auth/staff-country.interceptor';
import { countrySourceOf } from '../../foundation/auth/staff-country-sources';
import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import { ConsoleSearchService, looksLikePhone } from './console-search.service';
import type { ConsoleSearchResult } from './console-search.types';

/*
 * 2026-12-21 — THE CONSOLE'S ONE SEARCH: exact matches, each kind only for staff whose roles open its screen, each row only in the
 * reader's countries (the list rules of staff-country-sources.ts, kept by the interceptor every list goes through), and a person
 * found by their full number only — the search noted, never the number.
 */
const PHONE = '+254712345678';
/** 2026-12-21 — a customer: a number that only sends and receives parcels. */
const BUYER = '+254799000111';
const staff = (roles: string[], countries: string[] | null = ['KE']) => ({ role: 'operator', revocationKey: 'operator:stf_1', actorName: 'Wanjiru', staffRoles: roles, ...(countries ? { staffCountries: countries } : {}) }) as never;

function make() {
  const notes: Array<{ route: string; record: string }> = [];
  const parcel = { parcelId: 'P-100', status: 'AT_DEST' };
  const buyer = hashPhone(BUYER);
  const bought = [
    { parcelId: 'P-300', status: 'Delivered', senderPhoneHash: buyer, acceptedAt: '2026-12-01T08:00:00Z', country: 'KE' },
    { parcelId: 'P-301', status: 'AT_DEST', receiverPhoneHash: buyer, acceptedAt: '2026-12-10T08:00:00Z', country: 'KE' },
    { parcelId: 'P-302', status: 'AT_DEST', receiverPhoneHash: buyer, acceptedAt: '2026-12-15T08:00:00Z', country: 'NL' },
  ];
  const load = { freightId: 'frt_1', code: 'FRT-12', pickupLabel: 'Nairobi', destLabel: 'Mombasa', status: 'posted' };
  const bag = { code: 'BAG-7', status: 'CLOSED' };
  const shops = [
    { did: 'did:shop:ke', shopName: 'Kilima Duka', status: 'ACTIVE', country: 'KE' },
    { did: 'did:shop:nl', shopName: 'Kilimanjaro Winkel', status: 'ACTIVE', country: 'NL' },
  ];
  const hubs = [{ mdpId: 'mdp_1', did: 'did:hub:1', name: 'Athi Hub', country: 'KE' }];
  const drivers = [{ did: 'did:drv:1', displayName: 'Driver A.', badgeId: 'B-77', status: 'ACTIVE' }];
  const svc = new ConsoleSearchService(
    { get: (id: string) => (id === 'P-100' ? parcel : (() => { throw new Error('no'); })()), ofPhoneHash: (h: string) => (h === buyer ? bought : []) } as never,
    { freightByCode: (c: string) => (c === 'FRT-12' ? load : undefined), requireFreightPublic: () => { throw new Error('no'); } } as never,
    { byCodeMaybe: (c: string) => (c === 'BAG-7' ? bag : undefined) } as never,
    { list: () => [{ vehicleId: 'veh_1', plate: 'KDA 123A', vehicleClass: 'van', status: 'ACTIVE' }] } as never,
    { list: () => shops, find: (did: string) => shops.find((s) => s.did === did) } as never,
    { list: () => hubs, byDid: (did: string) => hubs.find((h) => h.did === did), find: (id: string) => hubs.find((h) => h.mdpId === id) } as never,
    { get: (id: string) => (id === 'case_9' ? { caseId: 'case_9', subject: 'P-100', kind: 'Late', state: 'open' } : (() => { throw new Error('no'); })()) } as never,
    { list: () => [{ entityId: 'ent_ke', name: 'SeeBuyGet Kenya', kind: 'sister', jurisdiction: 'KE' }, { entityId: 'ent_biz', name: 'Kilima Traders', kind: 'business', jurisdiction: 'KE' }] } as never,
    { findByHash: (h: string) => (h === hashPhone(PHONE) ? { roles: [{ role: 'driver', entityDid: 'did:drv:1' }, { role: 'agent', entityDid: 'did:shop:ke' }] } : undefined) } as never,
    { find: (did: string) => drivers.find((d) => d.did === did), byBadge: (b: string) => drivers.find((d) => d.badgeId === b) } as never,
    { get: () => { throw new Error('no'); } } as never,
    { note: (_a: unknown, route: string, record: string) => notes.push({ route, record }) } as never,
    { countriesOf: (kind: string, id: string) => (kind === 'parcel' ? [bought.find((b) => b.parcelId === id)?.country ?? 'KE'] : null) } as never,
  );
  return { svc, notes };
}

describe('the console search', () => {
  it('finds a parcel, a load and a bag by their codes for support — and none of them for somebody who holds only vetting', () => {
    const { svc } = make();
    const r = (q: string, roles: string[]) => svc.search(q, staff(roles));
    expect(r('P-100', ['support']).parcels.map((h) => h.open)).toEqual(['P-100']);
    expect(r('frt-12', ['support']).loads.map((h) => h.label)).toEqual(['FRT-12']);
    expect(r('BAG-7', ['support']).bags.map((h) => h.screen)).toEqual(['support']);
    expect(r('P-100', ['vetting']).parcels).toEqual([]);
    expect(r('FRT-12', ['vetting']).loads).toEqual([]);
    expect(r('case_9', ['support']).cases.map((h) => h.id)).toEqual(['case_9']);
    expect(r('case_9', ['money']).cases).toEqual([]);
  });

  it('a business opens for vetting, a company of ours for administration — each only for its role', () => {
    const { svc } = make();
    expect(svc.search('Kilima Tr', staff(['vetting'])).companies.map((h) => [h.id, h.screen])).toEqual([['ent_biz', 'businesses']]);
    expect(svc.search('SeeBuyGet', staff(['vetting'])).companies).toEqual([]);
    expect(svc.search('SeeBuyGet', staff(['admin'])).companies.map((h) => h.screen)).toEqual(['companies']);
  });

  it('a name from three letters, its start only; a plate whatever its spaces and case', () => {
    const { svc } = make();
    expect(svc.search('Ki', staff(['support'])).shops).toEqual([]);
    expect(svc.search('kilima', staff(['support'])).shops.map((h) => h.id)).toEqual(['did:shop:ke', 'did:shop:nl']);
    expect(svc.search('lima', staff(['support'])).shops).toEqual([]);
    expect(svc.search('kda123a', staff(['vetting'])).vehicles.map((h) => h.label)).toEqual(['KDA 123A']);
  });

  it('a person by their FULL number only: their accounts found, the search noted — never the number', () => {
    const { svc, notes } = make();
    const r = svc.search('+254 712 345 678', staff(['vetting']));
    expect(r.byPhone).toBe(true);
    expect(r.drivers.map((h) => h.id)).toEqual(['did:drv:1']);
    expect(r.shops.map((h) => h.id)).toContain('did:shop:ke');
    expect(notes).toHaveLength(1);
    expect(notes[0].route).toBe('GET sbg/console/search');
    expect(notes[0].record).toContain('did:drv:1');
    expect(notes[0].record).not.toMatch(/712|345|678/);
    // Part of the number finds nobody, and is noted nowhere.
    const part = svc.search('+2547123456', staff(['vetting']));
    expect(part.drivers).toEqual([]);
    expect(part.byPhone).toBe(false);
    expect(notes).toHaveLength(1);
    expect(looksLikePhone('12345')).toBe(false);
  });

  it('every working role may ask; each kind of thing found is kept to the reader’s countries by its own record', () => {
    expect(STAFF_AREAS['GET sbg/console/search']).toBe('any');
    const source = countrySourceOf('GET sbg/console/search');
    expect(source && 'list' in source).toBe(true);
    const rules = (source as { list: Array<{ at: string; row: { of: string } }> }).list;
    expect(Object.fromEntries(rules.map((r) => [r.at, r.row.of]))).toEqual({ parcels: 'parcel', loads: 'freight', bags: 'tote', vehicles: 'vehicle', shops: 'counter', hubs: 'mdp', cases: 'flag-case', companies: 'entity', drivers: 'driver', customers: 'parcel' });
    // The interceptor every list passes keeps the Kenyan shop and drops the Dutch one for somebody who works in Kenya.
    const registry = new StaffCountryRegistry();
    registry.register('counter', (did) => (did === 'did:shop:ke' ? ['KE'] : did === 'did:shop:nl' ? ['NL'] : null));
    const keep = (new StaffCountryInterceptor(registry) as unknown as { keep(body: unknown, rules: unknown, scope: string[]): ConsoleSearchResult }).keep.bind(new StaffCountryInterceptor(registry));
    const { svc } = make();
    const found = svc.search('kilima', staff(['support']));
    expect(keep(found, [rules.find((r) => r.at === 'shops')], ['KE']).shops.map((h) => h.id)).toEqual(['did:shop:ke']);
  });

  it('a customer by their full number: their parcels in the reader’s countries, sent and received, the latest to open — noted, never the number (2026-12-21)', () => {
    const { svc, notes } = make();
    const r = svc.search(BUYER, staff(['support']));
    expect(r.customers).toEqual([{ id: 'P-301', label: '…0111', sent: 1, received: 1, screen: 'support', open: 'P-301' }]);
    expect(r.parcels.map((h) => h.id)).toEqual(['P-301', 'P-300']);
    expect(r.byPhone).toBe(true);
    expect(notes).toHaveLength(1);
    expect(notes[0].record).toContain('customer (2 parcels)');
    expect(notes[0].record).not.toMatch(/799|0111/);
    // Somebody who works in every country sees the Dutch one too, and it is the latest.
    expect(svc.search(BUYER, staff(['support'], null)).customers[0]).toMatchObject({ open: 'P-302', received: 2 });
    // Without support's role, no customer: their parcels open in Support.
    expect(svc.search(BUYER, staff(['vetting'])).customers).toEqual([]);
  });

  it('a number written without its country code is read in the reader’s own countries, never in Kenya alone (2026-12-21)', () => {
    const { svc } = make();
    expect(svc.search('0712 345 678', staff(['vetting'], ['KE'])).drivers.map((h) => h.id)).toEqual(['did:drv:1']);
    // Read as a Dutch number by somebody who works in the Netherlands: nobody.
    expect(svc.search('0712 345 678', staff(['vetting'], ['NL'])).drivers).toEqual([]);
    // Somebody who works in every country: every country's reading, the Kenyan one among them.
    expect(svc.search('0712345678', staff(['vetting'], null)).drivers.map((h) => h.id)).toEqual(['did:drv:1']);
    // 2027-01-01 — every country as an account says it: nobody who held it found a number written at home.
    expect(svc.search('0712345678', staff(['vetting'], ['*'])).drivers.map((h) => h.id)).toEqual(['did:drv:1']);
    // Written with its code, it is read as written whoever reads it.
    expect(svc.search('+254712345678', staff(['vetting'], ['NL'])).drivers.map((h) => h.id)).toEqual(['did:drv:1']);
  });
});
