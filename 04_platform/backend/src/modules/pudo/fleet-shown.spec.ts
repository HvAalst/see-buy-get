import { carrierRefusalsShown, fleetShown } from './fleet-shown';
import type { FleetManager } from './fleet.types';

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
