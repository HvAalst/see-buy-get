import { DriverService } from './driver.service';
import { NETWORK_JURISDICTION } from './pudo.config';

/*
 * 2026-12-15 — A FLEET DRIVER'S HOME COUNTRY, AS STAFF SEE IT. The fleet's own country; a fleet with none on its record, its
 * company's (StaffCountryResolvers.fleetCountries reads it the same way, so a road hazard the driver reports is kept in the
 * country staff find the driver in); only a fleet with neither falls to the network's.
 */
describe('a fleet driver’s home country', () => {
  const fleets: Record<string, { jurisdiction?: string; entityId?: string }> = {
    fm_own: { jurisdiction: 'UG', entityId: 'ent_tz' },
    fm_company: { entityId: 'ent_tz' },
    fm_neither: {},
    fm_lost_company: { entityId: 'ent_gone' },
  };
  const managers = { get: (did: string) => fleets[did] ?? (() => { throw new Error('no such fleet'); })() };
  const entities = { get: (id: string) => (id === 'ent_tz' ? { jurisdiction: 'TZ' } : (() => { throw new Error('no such company'); })()) };
  const none = {} as never;
  const drivers = new DriverService(none, none, none, none, managers as never, entities as never, none);

  it('the fleet’s own country first', () => {
    expect(drivers.homeCountryOf('did:glos:d1', 'fm_own')).toBe('UG');
  });

  it('a fleet with none: its company’s', () => {
    expect(drivers.homeCountryOf('did:glos:d1', 'fm_company')).toBe('TZ');
  });

  it('a fleet with neither, or whose company is not on record: the network’s', () => {
    expect(drivers.homeCountryOf('did:glos:d1', 'fm_neither')).toBe(NETWORK_JURISDICTION);
    expect(drivers.homeCountryOf('did:glos:d1', 'fm_lost_company')).toBe(NETWORK_JURISDICTION);
  });

  it('a fleet no longer on record: none', () => {
    expect(drivers.homeCountryOf('did:glos:d1', 'fm_gone')).toBeUndefined();
  });
});
