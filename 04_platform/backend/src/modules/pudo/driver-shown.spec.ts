import { driverShown } from './driver-shown';
import type { FleetDriver } from './fleet.types';

/*
 * 2026-12-06 — A DRIVER'S RECORD AS THE DRIVER AND THEIR OFFICE READ IT: what was decided, when and why, never who of SeeBuyGet
 * staff did it; the record itself untouched.
 */
describe('a driver’s record as the driver and their office read it', () => {
  const AT = '2026-12-06T10:00:00.000Z';
  const STAFF = ['Staff Portrait', 'Staff Upheld', 'Staff Refusal', 'Staff TakenOff', 'Staff Disputed', 'Staff Ask', 'Staff IdCheck', 'Staff IdRefusal', 'Staff Kyc', 'Staff KycRejection', 'Staff Cover', 'Staff CoverRefused'];
  const record = (): FleetDriver =>
    ({
      driverId: 'drv_1',
      did: 'did:glos:amos',
      displayName: 'Amos K.',
      vaultRef: 'vault_1',
      status: 'ACTIVE',
      managerDid: 'did:glos:fleet',
      portrait: { photoRef: 'med_face', addedAt: AT, checkedAt: AT, checkedBy: 'Staff Portrait', upheld: { reason: 'It is them', at: AT, by: 'Staff Upheld' } },
      portraitRefusal: { reason: 'Blurred', at: AT, by: 'Staff Refusal' },
      portraitTakenOff: { reason: 'An old photo', at: AT, by: 'Staff TakenOff' },
      portraitDisputed: { photoRef: 'med_old', addedAt: AT, checkedAt: AT, checkedBy: 'Staff Disputed', saidAt: AT },
      courierAskRefusal: { reason: 'No record check yet', at: AT, by: 'Staff Ask' },
      idCheck: { sentAt: AT, seenAt: AT, seenBy: 'Staff IdCheck', photoDeletedAt: AT },
      idCheckRefusal: { reason: 'Cut off', at: AT, by: 'Staff IdRefusal' },
      kyc: { submittedAt: AT, checkedAt: AT, checkedBy: 'Staff Kyc' },
      kycRejection: { reason: 'The licence is missing', at: AT, by: 'Staff KycRejection' },
      cover: { policy: 'P-1', expiresAt: '2099-01-01', recordedBy: 'Staff Cover', recordedAt: AT, refused: { reason: 'An old policy', at: AT, by: 'Staff CoverRefused' } },
      licence: { number: 'L-1', classes: ['van'], expiresAt: '2099-01-01', recordedBy: 'did:glos:fleet-person', recordedByRole: 'office' },
      passport: { name: 'Amos K', number: 'P1', country: 'KE', expiresAt: '2099-01-01', recordedAt: AT, by: 'did:glos:fleet-person', byRole: 'office' },
      stoppedByStaff: { reason: 'Called the office', at: AT },
    }) as unknown as FleetDriver;

  it('names nobody of SeeBuyGet staff, and keeps what was decided, when and why', () => {
    const shown = driverShown(record());
    const text = JSON.stringify(shown);
    for (const name of STAFF) expect(text).not.toContain(name);
    expect(shown).toMatchObject({
      portrait: { photoRef: 'med_face', addedAt: AT, checkedAt: AT, upheld: { reason: 'It is them', at: AT } },
      portraitRefusal: { reason: 'Blurred', at: AT },
      portraitTakenOff: { reason: 'An old photo', at: AT },
      portraitDisputed: { photoRef: 'med_old', checkedAt: AT, saidAt: AT },
      courierAskRefusal: { reason: 'No record check yet', at: AT },
      idCheck: { sentAt: AT, seenAt: AT, photoDeletedAt: AT },
      idCheckRefusal: { reason: 'Cut off', at: AT },
      kyc: { submittedAt: AT, checkedAt: AT },
      kycRejection: { reason: 'The licence is missing', at: AT },
      cover: { policy: 'P-1', expiresAt: '2099-01-01', recordedAt: AT, refused: { reason: 'An old policy', at: AT } },
      stoppedByStaff: { reason: 'Called the office', at: AT },
    });
    // Not a name of ours: who at their own office recorded a licence or a passport stays.
    expect(shown.licence.recordedBy).toBe('did:glos:fleet-person');
    expect(shown.passport?.by).toBe('did:glos:fleet-person');
    expect(shown).toMatchObject({ did: 'did:glos:amos', displayName: 'Amos K.', status: 'ACTIVE', managerDid: 'did:glos:fleet' });
  });

  it('changes nothing in the record, and adds nothing that was not there', () => {
    const d = record();
    const before = JSON.stringify(d);
    driverShown(d);
    expect(JSON.stringify(d)).toBe(before);
    for (const name of STAFF) expect(before).toContain(name);
    // A record with none of it: the same fields, none added as empty.
    const bare = { driverId: 'drv_2', did: 'did:glos:baraka', displayName: 'Baraka', vaultRef: 'vault_2', status: 'ACTIVE' } as unknown as FleetDriver;
    expect(Object.keys(driverShown(bare)).sort()).toEqual(Object.keys(bare).sort());
    // A photo nobody compared, and an ask turned down with no name kept: as they were.
    const plain = { ...bare, portrait: { photoRef: 'med_face', addedAt: AT }, courierAskRefusal: { reason: 'No', at: AT } } as unknown as FleetDriver;
    expect(driverShown(plain)).toEqual(plain);
  });

  /*
   * 2026-12-07 (the owner: "Still many weaknesses, fix them as well"): a licence date, a passport or a renewed card refused can be
   * written by the driver's own office or by staff. The name stays only where it is marked as the office's; unmarked, it goes.
   */
  it('leaves out who of staff recorded a licence or a passport, refused a renewed card, or took the driver off a fleet; keeps what, when and why', () => {
    const NAMES = ['Staff Licence', 'Staff Passport', 'Staff Renewal', 'Staff Removal'];
    const byStaff = {
      driverId: 'drv_3',
      did: 'did:glos:wanjiru',
      displayName: 'Wanjiru',
      vaultRef: 'vault_3',
      status: 'ACTIVE',
      licence: { number: 'L-3', classes: ['van'], expiresAt: '2099-01-01', recordedAt: AT, recordedBy: 'Staff Licence', recordedByRole: 'staff' },
      passport: { name: 'Wanjiru M', number: 'P3', country: 'KE', expiresAt: '2099-02-01', recordedAt: AT, by: 'Staff Passport', byRole: 'staff' },
      licenceRenewalRefusal: { reason: 'The date is cut off', at: AT, by: 'Staff Renewal', byRole: 'staff' },
      removedFrom: { fleetDid: 'did:glos:old-fleet', companyName: 'Old Haulage', reason: 'other', note: 'The contract ended', at: AT, by: 'Staff Removal' },
    } as unknown as FleetDriver;
    const before = JSON.stringify(byStaff);
    const shown = driverShown(byStaff);
    for (const name of NAMES) expect(JSON.stringify(shown)).not.toContain(name);
    expect(shown).toMatchObject({
      licence: { number: 'L-3', expiresAt: '2099-01-01', recordedAt: AT },
      passport: { name: 'Wanjiru M', number: 'P3', country: 'KE', expiresAt: '2099-02-01', recordedAt: AT },
      licenceRenewalRefusal: { reason: 'The date is cut off', at: AT },
      removedFrom: { fleetDid: 'did:glos:old-fleet', companyName: 'Old Haulage', reason: 'other', note: 'The contract ended', at: AT },
    });
    expect(JSON.stringify(byStaff)).toBe(before);

    // With no mark at all, the name goes too: a door that forgot the mark hides a name, never shows one.
    const unmarked = {
      ...byStaff,
      licence: { number: 'L-3', classes: ['van'], expiresAt: '2099-01-01', recordedBy: 'Staff Licence' },
      passport: { name: 'Wanjiru M', number: 'P3', country: 'KE', expiresAt: '2099-02-01', recordedAt: AT, by: 'Staff Passport' },
      licenceRenewalRefusal: { reason: 'The date is cut off', at: AT, by: 'Staff Renewal' },
    } as unknown as FleetDriver;
    const unmarkedText = JSON.stringify(driverShown(unmarked));
    for (const name of NAMES) expect(unmarkedText).not.toContain(name);

    // Their own office's: kept, on each of the three. Who took them off a fleet: never, even the office's own person.
    const byOffice = {
      ...byStaff,
      licence: { ...byStaff.licence, recordedBy: 'Office Person', recordedByRole: 'office' },
      passport: { ...byStaff.passport, by: 'Office Person', byRole: 'office' },
      licenceRenewalRefusal: { reason: 'Blurred', at: AT, by: 'Office Person', byRole: 'office' },
      removedFrom: { ...byStaff.removedFrom, by: 'did:glos:office-person' },
    } as unknown as FleetDriver;
    const own = driverShown(byOffice);
    expect(own.licence.recordedBy).toBe('Office Person');
    expect(own.passport?.by).toBe('Office Person');
    expect(own.licenceRenewalRefusal?.by).toBe('Office Person');
    expect(own.removedFrom).toEqual({ fleetDid: 'did:glos:old-fleet', companyName: 'Old Haulage', reason: 'other', note: 'The contract ended', at: AT });
  });
});
