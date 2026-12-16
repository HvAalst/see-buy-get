import type { FleetDriver } from './fleet.types';

/**
 * 2026-12-06 — A DRIVER'S RECORD AS THE DRIVER AND THEIR OFFICE READ IT (the owner: "fix all as recommended … and while you are
 * fixing and find new small gaps like these, fix them also"): without the names of the SeeBuyGet staff who compared their badge
 * photo, took it off or put it back, read their papers, saw their ID photo, refused an ask to ride for themselves, or read their
 * insurance policy. What was decided, when and why is theirs to read; who of us did it is staff's alone, as a stop by staff
 * already is (DriverStop), and the badge photo history keeps it for staff. The owner, 2026-12-05: "The use of id in combination
 * with names should be minimum".
 *
 * 2026-12-07 (the owner: "Still many weaknesses, fix them as well"): the name on a licence date, a passport or a renewed card that
 * was refused stays only where the driver's own office wrote it — marked 'office' when it was written. Unmarked, or marked
 * 'staff', the name is left out: a door that forgets the mark hides a name rather than showing one. Who took a driver off a fleet
 * is never in their view: the fleet's own record and staff keep it.
 *
 * Only what staff alone write is taken out. The record itself is never changed: a copy is returned, and staff read the record
 * whole.
 */
export function driverShown(d: FleetDriver): FleetDriver {
  const portrait = d.portrait ? { ...unnamed(d.portrait, 'checkedBy'), ...(d.portrait.upheld ? { upheld: unnamed(d.portrait.upheld, 'by') } : {}) } : undefined;
  const cover = d.cover ? { ...unnamed(d.cover, 'recordedBy'), ...(d.cover.refused ? { refused: unnamed(d.cover.refused, 'by') } : {}) } : undefined;
  return {
    ...d,
    ...(d.licence ? { licence: d.licence.recordedByRole === 'office' ? d.licence : unnamed(d.licence, 'recordedBy') } : {}),
    ...(d.passport ? { passport: d.passport.byRole === 'office' ? d.passport : unnamed(d.passport, 'by') } : {}),
    ...(d.licenceRenewalRefusal ? { licenceRenewalRefusal: d.licenceRenewalRefusal.byRole === 'office' ? d.licenceRenewalRefusal : unnamed(d.licenceRenewalRefusal, 'by') } : {}),
    ...(d.removedFrom ? { removedFrom: unnamed(d.removedFrom, 'by') } : {}),
    ...(portrait ? { portrait } : {}),
    ...(d.portraitRefusal ? { portraitRefusal: unnamed(d.portraitRefusal, 'by') } : {}),
    ...(d.portraitTakenOff ? { portraitTakenOff: unnamed(d.portraitTakenOff, 'by') } : {}),
    ...(d.portraitDisputed ? { portraitDisputed: unnamed(d.portraitDisputed, 'checkedBy') } : {}),
    ...(d.courierAskRefusal ? { courierAskRefusal: unnamed(d.courierAskRefusal, 'by') } : {}),
    ...(d.idCheck ? { idCheck: unnamed(d.idCheck, 'seenBy') } : {}),
    ...(d.idCheckRefusal ? { idCheckRefusal: unnamed(d.idCheckRefusal, 'by') } : {}),
    ...(d.kyc ? { kyc: unnamed(d.kyc, 'checkedBy') } : {}),
    ...(d.kycRejection ? { kycRejection: unnamed(d.kycRejection, 'by') } : {}),
    // 2026-12-16 — who checked their record after they joined: their own office's name stays; a member of staff's never does.
    ...(d.recordCheckedBy ? { recordCheckedBy: d.recordCheckedBy.byRole === 'office' ? d.recordCheckedBy : unnamed(d.recordCheckedBy, 'by') } : {}),
    ...(cover ? { cover } : {}),
  };
}

/**
 * Whose side wrote a name, at a door only a fleet's office and staff reach (a licence date, a passport, a renewed card refused):
 * staff, or the office. Kept with the name, so driverShown can tell the office's own name from ours.
 */
export function sideOf(actor: { role?: string } | undefined): 'office' | 'staff' {
  return actor?.role === 'operator' ? 'staff' : 'office';
}

/** A copy of `o` without `key`: the original is the record, and stays as it is. Shared by fleet-shown.ts and site-shown.ts. */
export function unnamed<T extends object, K extends keyof T>(o: T, key: K): Omit<T, K> {
  const copy: Partial<T> = { ...o };
  delete copy[key];
  return copy as Omit<T, K>;
}
