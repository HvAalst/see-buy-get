import type { FleetDriver } from './fleet.types';

/**
 * 2026-12-06 — A DRIVER'S RECORD AS THE DRIVER AND THEIR OFFICE READ IT (the owner: "fix all as recommended … and while you are
 * fixing and find new small gaps like these, fix them also"): without the names of the SeeBuyGet staff who compared their badge
 * photo, took it off or put it back, read their papers, saw their ID photo, refused an ask to ride for themselves, or read their
 * insurance policy. What was decided, when and why is theirs to read; who of us did it is staff's alone, as a stop by staff
 * already is (DriverStop), and the badge photo history keeps it for staff. The owner, 2026-12-05: "The use of id in combination
 * with names should be minimum".
 *
 * Only what staff alone write is taken out. A licence's or a passport's "recorded by" may be the driver's own fleet office, and
 * stays. The record itself is never changed: a copy is returned, and staff read the record whole.
 */
export function driverShown(d: FleetDriver): FleetDriver {
  const portrait = d.portrait ? { ...unnamed(d.portrait, 'checkedBy'), ...(d.portrait.upheld ? { upheld: unnamed(d.portrait.upheld, 'by') } : {}) } : undefined;
  const cover = d.cover ? { ...unnamed(d.cover, 'recordedBy'), ...(d.cover.refused ? { refused: unnamed(d.cover.refused, 'by') } : {}) } : undefined;
  return {
    ...d,
    ...(portrait ? { portrait } : {}),
    ...(d.portraitRefusal ? { portraitRefusal: unnamed(d.portraitRefusal, 'by') } : {}),
    ...(d.portraitTakenOff ? { portraitTakenOff: unnamed(d.portraitTakenOff, 'by') } : {}),
    ...(d.portraitDisputed ? { portraitDisputed: unnamed(d.portraitDisputed, 'checkedBy') } : {}),
    ...(d.courierAskRefusal ? { courierAskRefusal: unnamed(d.courierAskRefusal, 'by') } : {}),
    ...(d.idCheck ? { idCheck: unnamed(d.idCheck, 'seenBy') } : {}),
    ...(d.idCheckRefusal ? { idCheckRefusal: unnamed(d.idCheckRefusal, 'by') } : {}),
    ...(d.kyc ? { kyc: unnamed(d.kyc, 'checkedBy') } : {}),
    ...(d.kycRejection ? { kycRejection: unnamed(d.kycRejection, 'by') } : {}),
    ...(cover ? { cover } : {}),
  };
}

/** A copy of `o` without `key`: the original is the record, and stays as it is. */
function unnamed<T extends object, K extends keyof T>(o: T, key: K): Omit<T, K> {
  const copy: Partial<T> = { ...o };
  delete copy[key];
  return copy as Omit<T, K>;
}
