import type { RosterView } from './fleet-roster.types';
import { carrierRefusalsShown, fleetShown, rosterShown, vehiclePublicShown, vehicleShown } from './fleet-shown';
import type { FleetManager, Vehicle } from './fleet.types';

/*
 * 2026-12-07 — A FLEET'S RECORD AS ITS OFFICE READS IT: what was decided, when and why, never who of SeeBuyGet staff did it; who in
 * the office sent a document stays; the record itself untouched.
 */
describe('a fleet’s record as its office reads it', () => {
  const AT = '2026-12-07T10:00:00.000Z';
  const STAFF = ['Staff Entered', 'Staff Rejected', 'Staff Papers', 'Staff Refused'];
  const record = (): FleetManager =>
    ({
      managerId: 'mgr_1',
      did: 'did:glos:fleet-shown',
      vaultRef: 'vault_1',
      companyName: 'Shown Haulage',
      contactPhone: '+254700000001',
      location: { lat: -1.28, lng: 36.82 },
      requirements: { registrationNumber: 'CPR/1', operatorLicence: 'OL-1', taxId: 'P051' },
      kyc: { businessRegCertRef: 'med_reg', operatorLicenceRef: 'med_ol', proofOfAddressRef: 'med_addr', submittedAt: AT, enteredBy: 'Staff Entered' },
      kycRejection: { reason: 'The licence photo is cut off', at: AT, by: 'Staff Rejected' },
      papers: {
        licenceExpiresAt: '2099-01-01',
        insuranceExpiresAt: '2099-01-01',
        recordedBy: 'Staff Papers',
        recordedAt: AT,
        sent: { operator_licence: { copyRef: 'med_x', ownerDid: 'did:glos:office-person', expiresAt: '2099-01-01', sentAt: AT, sentBy: 'Office Person' } },
        refused: { carrier_insurance: { reason: 'The quote, not the certificate', at: AT, by: 'Staff Refused' } },
      },
      bondPaid: true,
      loginCode: 'FLT-123',
      status: 'ACTIVE',
      createdAt: AT,
    }) as unknown as FleetManager;

  it('names nobody of SeeBuyGet staff, and keeps what was decided, when and why — and what the office sent, by whom', () => {
    const shown = fleetShown(record());
    const text = JSON.stringify(shown);
    for (const name of STAFF) expect(text).not.toContain(name);
    expect(shown).toMatchObject({
      kyc: { businessRegCertRef: 'med_reg', submittedAt: AT },
      kycRejection: { reason: 'The licence photo is cut off', at: AT },
      papers: {
        licenceExpiresAt: '2099-01-01',
        recordedAt: AT,
        sent: { operator_licence: { copyRef: 'med_x', ownerDid: 'did:glos:office-person', sentBy: 'Office Person' } },
        refused: { carrier_insurance: { reason: 'The quote, not the certificate', at: AT } },
      },
      did: 'did:glos:fleet-shown',
      companyName: 'Shown Haulage',
      loginCode: 'FLT-123',
      status: 'ACTIVE',
    });
  });

  it('changes nothing in the record, and adds nothing that was not there', () => {
    const m = record();
    const before = JSON.stringify(m);
    fleetShown(m);
    expect(JSON.stringify(m)).toBe(before);
    for (const name of STAFF) expect(before).toContain(name);
    const bare = { managerId: 'mgr_2', did: 'did:glos:bare', vaultRef: 'v', companyName: 'Bare', contactPhone: '+2547', location: { lat: 0, lng: 0 }, requirements: {}, bondPaid: false, status: 'DRAFT', createdAt: AT } as unknown as FleetManager;
    expect(Object.keys(fleetShown(bare)).sort()).toEqual(Object.keys(bare).sort());
    // Papers with nothing turned down: no `refused` added.
    const papered = { ...bare, papers: { insuranceExpiresAt: '2099-01-01', recordedAt: AT } } as unknown as FleetManager;
    expect(fleetShown(papered)).toEqual(papered);
  });

  it('a refusal of a document sent says why and when, never by whom; none says nothing', () => {
    expect(carrierRefusalsShown({ carrier_insurance: { reason: 'Blurred', at: AT, by: 'Staff Refused' } })).toEqual({ carrier_insurance: { reason: 'Blurred', at: AT } });
    expect(carrierRefusalsShown(undefined)).toEqual({});
    expect(carrierRefusalsShown({})).toEqual({});
  });
});

/*
 * 2026-12-08 — A FLEET'S DAY ROSTER AS ITS OFFICE READS IT (the staff-names sweep): the office's own name stays; one of SeeBuyGet
 * staff, or a side that cannot be told, goes — the side stays, for the app to say "SeeBuyGet staff" in its reader's language.
 */
describe('a fleet’s day roster as its office reads it', () => {
  const AT = '2026-12-08T10:00:00.000Z';
  const view = (over: Partial<RosterView> = {}): RosterView => ({ day: '2026-12-09', source: 'roster', drivers: 1, list: [], setAt: AT, setBy: 'Amina Office', setByRole: 'office', ...over });

  it('keeps the name the office itself said it under', () => {
    expect(rosterShown(view())).toEqual(view());
  });

  it('leaves out the name of staff, keeping when and whose side', () => {
    const shown = rosterShown(view({ setBy: 'Staff Roster', setByRole: 'staff' }));
    expect(JSON.stringify(shown)).not.toContain('Staff Roster');
    expect(shown).toEqual({ day: '2026-12-09', source: 'roster', drivers: 1, list: [], setAt: AT, setByRole: 'staff' });
  });

  it('a day said before the side was kept hides the name', () => {
    const unmarked = view({ setBy: 'Somebody' });
    delete unmarked.setByRole;
    expect(rosterShown(unmarked).setBy).toBeUndefined();
    // Nothing said for the day: nothing to hide, nothing added.
    const none: RosterView = { day: '2026-12-09', source: 'everyone', drivers: 2, list: [] };
    expect(rosterShown(none)).toEqual(none);
  });

  it('changes nothing in what it was given', () => {
    const v = view({ setBy: 'Staff Roster', setByRole: 'staff' });
    const before = JSON.stringify(v);
    rosterShown(v);
    expect(JSON.stringify(v)).toBe(before);
  });
});

/*
 * 2026-12-08 — A VEHICLE AS ITS OWNER READS IT, AND ON THE OPEN LIST (the staff-names sweep): its fleet's and its driver's names
 * stay for the owner; staff's go, the side kept. On the open list nobody's: what it takes, never who said so.
 */
describe('a vehicle as its owner and the open list read it', () => {
  const AT = '2026-12-08T10:00:00.000Z';
  const record = (): Vehicle =>
    ({
      vehicleId: 'veh_1',
      plate: 'KAA 001A',
      capacityKg: 600,
      equipment: ['MAN', 'PLT'],
      loadSpaceSetBy: { name: 'Staff Space', role: 'staff', at: AT },
      equipmentSetBy: { name: 'Fleet Person', role: 'fleet', at: AT },
      towLimits: { brakedKg: 1500, unbrakedKg: 750, setBy: { name: 'Staff Tow', role: 'staff', at: AT } },
      plateHistory: [{ plate: 'KAA 000A', until: AT, by: 'Fleet Person', role: 'fleet' }],
    }) as unknown as Vehicle;

  it('its owner reads its own side’s names, never staff’s — the side and the time kept', () => {
    const shown = vehicleShown(record());
    const text = JSON.stringify(shown);
    expect(text).not.toMatch(/Staff Space|Staff Tow/);
    expect(shown).toMatchObject({
      capacityKg: 600,
      loadSpaceSetBy: { role: 'staff', at: AT },
      equipmentSetBy: { name: 'Fleet Person', role: 'fleet', at: AT },
      towLimits: { brakedKg: 1500, unbrakedKg: 750, setBy: { role: 'staff', at: AT } },
    });
    expect(shown.loadSpaceSetBy).not.toHaveProperty('name');
    // A driver's own word keeps their name too.
    expect(vehicleShown({ ...record(), loadSpaceSetBy: { name: 'Van Driver', role: 'driver', at: AT } }).loadSpaceSetBy).toEqual({ name: 'Van Driver', role: 'driver', at: AT });
  });

  it('a side it cannot tell hides the name', () => {
    const odd = { ...record(), equipmentSetBy: { name: 'Somebody', at: AT } } as unknown as Vehicle;
    expect(JSON.stringify(vehicleShown(odd))).not.toContain('Somebody');
  });

  it('the open list reads what it takes and may tow, never who said so', () => {
    const shown = vehiclePublicShown(record());
    expect(shown).not.toHaveProperty('loadSpaceSetBy');
    expect(shown).not.toHaveProperty('equipmentSetBy');
    expect(shown.towLimits).toEqual({ brakedKg: 1500, unbrakedKg: 750 });
    expect(shown).toMatchObject({ capacityKg: 600, equipment: ['MAN', 'PLT'] });
  });

  it('changes nothing in the record, and adds nothing that was not there', () => {
    const v = record();
    const before = JSON.stringify(v);
    vehicleShown(v);
    vehiclePublicShown(v);
    expect(JSON.stringify(v)).toBe(before);
    const bare = { vehicleId: 'veh_2', plate: 'KAA 002A', capacityKg: 100 } as unknown as Vehicle;
    expect(vehicleShown(bare)).toEqual(bare);
    expect(vehiclePublicShown(bare)).toEqual(bare);
  });
});
