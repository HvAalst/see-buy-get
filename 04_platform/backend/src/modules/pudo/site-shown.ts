import { unnamed } from './driver-shown';
import type { HubDown } from './hub-down.types';
import type { Agent, Mdp } from './pudo.types';

/**
 * 2026-12-08 — A SHOP'S AND A HUB'S RECORD AS THE PLACE ITSELF READS IT (the staff-names sweep; the owner: "staff names sweep it
 * is"): without the names of the SeeBuyGet staff who turned its papers down, typed the date its trading licence runs to, refused a
 * renewed licence it sent, approved or refused a hub's papers, refused the fees it asked for, or said it down or its bags
 * collectable. What was decided, when and why is the place's to read; who of us did it is staff's alone, as on a driver's record
 * (driver-shown.ts) and a fleet's (fleet-shown.ts). The owner, 2026-12-05: "The use of id in combination with names should be
 * minimum".
 *
 * Only what staff write is taken out. A hub's own word that it is down, or that drivers may come for its bags, keeps the name of
 * whoever at the hub said it — marked `byRole: 'hub'` when it was written. Any other mark, or none, leaves the name out: a door
 * that forgets the mark hides a name rather than showing one. The Hub app says "SeeBuyGet staff" from `byRole`, in its reader's
 * language — never a name, and never English kept in the record.
 *
 * The record itself is never changed: a copy is returned, and staff read the record whole.
 */
export function shopShown(a: Agent): Agent {
  return {
    ...a,
    ...(a.kycRejection ? { kycRejection: unnamed(a.kycRejection, 'by') } : {}),
    ...(a.licence ? { licence: unnamed(a.licence, 'recordedBy') } : {}),
    ...(a.licenceRenewalRefusal ? { licenceRenewalRefusal: unnamed(a.licenceRenewalRefusal, 'by') } : {}),
  };
}

/** A hub's record as the hub reads it: its papers decided, its fees refused and its being down said — never by whom of staff. */
export function hubShown(m: Mdp): Mdp {
  const vetting = m.vetting ? { ...unnamed(m.vetting, 'approvedBy'), ...(m.vetting.refusal ? { refusal: unnamed(m.vetting.refusal, 'by') } : {}) } : undefined;
  const down = hubDownShown(m.down);
  return {
    ...m,
    ...(vetting ? { vetting } : {}),
    ...(m.feeRefused ? { feeRefused: unnamed(m.feeRefused, 'by') } : {}),
    ...(down ? { down } : {}),
  };
}

/** A hub's being down as the hub reads it: the name of whoever said it, or said its bags may be collected, only where the hub did. */
export function hubDownShown(down: HubDown | undefined): HubDown | undefined {
  if (!down) return undefined;
  const collectable = down.collectable ? (down.collectable.byRole === 'hub' ? down.collectable : unnamed(down.collectable, 'by')) : undefined;
  return { ...(down.byRole === 'hub' ? down : unnamed(down, 'by')), ...(collectable ? { collectable } : {}) };
}
