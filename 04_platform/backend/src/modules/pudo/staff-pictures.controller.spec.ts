import { StaffPicturesController } from './staff-pictures.controller';
import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import { countrySourceOf } from '../../foundation/auth/staff-country-sources';

/**
 * 2026-12-15 — WHICH PICTURE EACH OF THE CONSOLE'S RECORD DOORS SERVES, and when (staff-pictures.controller.ts). The doors a person can
 * be put through end to end are walked in test/pictures-own-doors.e2e-spec.ts; here, with the records stood in for, the ones whose
 * records take a long road to make: a held payment's photos, a GS1 dispute's licences, an observation's evidence — and the role and
 * country every door is declared with.
 */
describe('StaffPicturesController — each picture through its own record, while the rule says', () => {
  const served: string[] = [];
  const media = { blob: (id: string) => (served.push(id), { bytes: Buffer.from('png'), contentType: 'image/png' }) };
  let holds: Array<Record<string, unknown>> = [];
  let disputes: Array<Record<string, unknown>> = [];
  let observations: Array<Record<string, unknown>> = [];
  let hazards: Array<Record<string, unknown>> = [];
  let tampered: Record<string, string[]> = {};
  let returned: Record<string, string[]> = {};
  const controller = new StaffPicturesController(
    media as never,
    {} as never,
    {} as never,
    {} as never,
    { holdQueue: () => holds } as never,
    { disputed: () => hazards } as never,
    { list: () => disputes } as never,
    { list: () => observations } as never,
    { photosOfUnit: (ref: string) => tampered[ref] ?? [] } as never,
    { staffPhotos: (id: string) => returned[id] ?? [] } as never,
  );
  const opens = (fn: () => unknown) => {
    fn();
    return true;
  };
  const refuses = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      expect((e as { code?: string }).code ?? (e as { response?: { code?: string } }).response?.code).toBe('NOT_FOUND');
      return true;
    }
    return false;
  };

  beforeEach(() => {
    served.length = 0;
  });

  it('a held payment’s photos — at pickup, at the door, with the report, with the answer — only while it waits', () => {
    holds = [{ freightId: 'frt_1', pickupPhotoRef: 'med_pick', doorPhotoRef: 'med_door', problem: { photoRef: 'med_report' }, answer: { photoRefs: ['med_answer'] } }];
    for (const ref of ['med_pick', 'med_door', 'med_report', 'med_answer']) expect(opens(() => controller.heldPayPhoto('frt_1', ref, undefined))).toBe(true);
    expect(served).toEqual(['med_pick', 'med_door', 'med_report', 'med_answer']);
    expect(refuses(() => controller.heldPayPhoto('frt_1', 'med_other', undefined))).toBe(true);
    expect(refuses(() => controller.heldPayPhoto('frt_2', 'med_pick', undefined))).toBe(true);
    // Decided: off the queue, and nothing is served.
    holds = [];
    expect(refuses(() => controller.heldPayPhoto('frt_1', 'med_pick', undefined))).toBe(true);
  });

  it('a GS1 dispute’s licences, the earlier ones too, while it is open or proposed — never once decided or withdrawn', () => {
    const row = (state: string) => ({ disputeId: 'gd_1', state, claimant: { entityId: 'e1', licenceRef: 'med_claim', earlier: ['med_claim_0'] }, holders: [{ entityId: 'e2', licenceRef: 'med_hold' }, { entityId: 'e3' }] });
    for (const state of ['open', 'proposed']) {
      disputes = [row(state)];
      for (const ref of ['med_claim', 'med_claim_0', 'med_hold']) expect(opens(() => controller.gs1LicencePhoto('gd_1', ref, 'thumb'))).toBe(true);
      expect(refuses(() => controller.gs1LicencePhoto('gd_1', 'med_else', undefined))).toBe(true);
    }
    for (const state of ['decided', 'withdrawn']) {
      disputes = [row(state)];
      expect(refuses(() => controller.gs1LicencePhoto('gd_1', 'med_claim', undefined))).toBe(true);
    }
  });

  it('an observation’s evidence while it keeps it (a lasting record); taken off, not served', () => {
    observations = [{ observationId: 'fob_1', country: 'KE', evidenceMediaId: 'med_ev' }, { observationId: 'fob_2', country: 'KE' }];
    expect(opens(() => controller.fieldEvidencePhoto('fob_1', 'med_ev', undefined))).toBe(true);
    expect(refuses(() => controller.fieldEvidencePhoto('fob_2', 'med_ev', undefined))).toBe(true);
    observations = [{ observationId: 'fob_1', country: 'KE' }];
    expect(refuses(() => controller.fieldEvidencePhoto('fob_1', 'med_ev', undefined))).toBe(true);
  });

  it('a hazard’s photos while it is on the disputed list', () => {
    hazards = [{ constraintId: 'rc_1', accounts: [{ photoRef: 'med_there' }, { note: 'no photo' }, { photoRef: 'med_gone' }] }];
    expect(opens(() => controller.hazardPhoto('rc_1', 'med_gone', undefined))).toBe(true);
    hazards = [];
    expect(refuses(() => controller.hazardPhoto('rc_1', 'med_gone', undefined))).toBe(true);
  });

  it('a unit held for tampering: the photographs of its own exceptions, and nothing else', () => {
    tampered = { 'TT-1': ['med_cut', 'med_seal'], 'TT-2': ['med_other'] };
    for (const ref of ['med_cut', 'med_seal']) expect(opens(() => controller.tamperPhoto('TT-1', ref, 'thumb'))).toBe(true);
    expect(refuses(() => controller.tamperPhoto('TT-1', 'med_other', undefined))).toBe(true);
    expect(refuses(() => controller.tamperPhoto('TT-9', 'med_cut', undefined))).toBe(true);
    expect(refuses(() => controller.tamperPhoto('TT-1', '', undefined))).toBe(true);
  });

  it('a return a buyer asked for: the photos the buyer added to it, and nothing else', () => {
    returned = { brt_1: ['med_zip', 'med_box'], brt_2: ['med_other'] };
    for (const ref of ['med_zip', 'med_box']) expect(opens(() => controller.buyerReturnPhoto('brt_1', ref, 'thumb'))).toBe(true);
    expect(refuses(() => controller.buyerReturnPhoto('brt_1', 'med_other', undefined))).toBe(true);
    expect(refuses(() => controller.buyerReturnPhoto('brt_9', 'med_zip', undefined))).toBe(true);
    expect(refuses(() => controller.buyerReturnPhoto('brt_1', '', undefined))).toBe(true);
  });

  it('every door is declared with the role that decides it and the country of its record', () => {
    const doors: Array<[string, string, unknown]> = [
      ['GET sbg/fleet/drivers/:did/licence-renewal/:mediaId', 'vetting', { record: 'driver', param: 'did' }],
      ['GET sbg/fleet/drivers/:did/cover/:mediaId', 'vetting', { record: 'driver', param: 'did' }],
      ['GET sbg/fleet/drivers/:did/portrait/:mediaId', 'vetting', { record: 'driver', param: 'did' }],
      ['GET sbg/agents/:did/licence/:mediaId', 'vetting', { record: 'agent', param: 'did' }],
      ['GET sbg/fleet/managers/:did/carrier-papers/:mediaId', 'vetting', { record: 'fleet', param: 'did' }],
      ['GET sbg/gs1-disputes/:disputeId/licences/:mediaId', 'vetting', { record: 'gs1-dispute', param: 'disputeId' }],
      ['GET sbg/holds/:freightId/photos/:mediaId', 'support', { record: 'freight', param: 'freightId' }],
      ['GET sbg/field-observations/:observationId/evidence/:mediaId', 'admin', { record: 'field-observation', param: 'observationId' }],
      // 2026-12-15 — a hazard, in the country of the driver who first reported it; goods held for tampering, in the unit's.
      ['GET sbg/route-constraints/:id/photos/:mediaId', 'support', { record: 'route-constraint', param: 'id' }],
      ['GET sbg/ops/tamper/:ref/photos/:mediaId', 'support', { record: 'tamper-unit', param: 'ref' }],
      // 2026-12-16 — a buyer's photos of a return, in the country of its parcel, as the list of returns shows its row.
      ['GET sbg/buyer-returns/:returnId/photos/:mediaId', 'support', { record: 'buyer-return', param: 'returnId' }],
    ];
    for (const [door, role, source] of doors) {
      expect([door, STAFF_AREAS[door]]).toEqual([door, role]);
      expect([door, countrySourceOf(door)]).toEqual([door, source]);
    }
    // …and the screens they are opened from, kept to the same countries: the disputed hazards, and the unit held for tampering.
    expect(countrySourceOf('GET sbg/route-constraints/disputed')).toEqual({ list: [{ at: 'items', row: { of: 'route-constraint', id: 'constraintId' } }] });
    expect(countrySourceOf('POST sbg/route-constraints/:id/clear')).toEqual({ record: 'route-constraint', param: 'id' });
    expect(countrySourceOf('GET sbg/ops/tamper/:ref')).toEqual({ record: 'tamper-unit', param: 'ref' });
    expect(countrySourceOf('POST sbg/ops/tamper/:ref/release')).toEqual({ record: 'tamper-unit', param: 'ref' });
  });
});
