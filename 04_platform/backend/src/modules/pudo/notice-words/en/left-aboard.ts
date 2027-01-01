/**
 * 2026-12-17 — BAGS LEFT ABOARD WHEN A SHIFT ENDS (E13, the owner: "answer b, allowed with a reason"; ../../left-aboard.service.ts):
 * the refusal that asks for the reason, the reasons, the step on each parcel's trail, and the bell to each bag's next place.
 * English; the other languages beside it (../<lang>/left-aboard.ts).
 */
export const EN_LEFT_ABOARD = {
  'refuse.leftAboard.reasonNeeded': '{count, plural, one {Bag {bags} is still aboard. Say why it stays with you before you end your shift.} other {# bags are still aboard ({bags}). Say why they stay with you before you end your shift.}}',
  'refuse.leftAboard.otherNeedsWords': 'Say in a few words why the bags stay aboard',
  'refuse.leftAboard.workedSince': 'Your shift went on after you ended it: you worked a load or a bag at {time}. End it now.',
  // Why the bags stay aboard, as each is said inside a step, a bell or a staff line.
  'leftAboard.reason.several_days': 'a run over several days',
  'leftAboard.reason.breakdown': 'a breakdown',
  'leftAboard.reason.closed': 'the hub or shop was closed',
  'leftAboard.reason.other': 'another reason the driver gave',
  'leftAboard.reason.staff': 'the shift was ended by SeeBuyGet staff',
  'leftAboard.reason.system': 'the shift was ended for the driver',
  'scanNote.leftAboard': 'kept aboard its vehicle when the shift ended: {reason}',
  // The bell to each bag's next shop or hub: once, opening where the bag is expected.
  'leftAboard.place.title': '{count, plural, one {A bag for you stays on its vehicle} other {# bags for you stay on their vehicle}}',
  'leftAboard.place.body': '{driver} ended their shift with {bags} still aboard: {reason}. Expect {count, plural, one {it} other {them}} on a later shift.',
  'leftAboard.place.staffBody': '{bags} {count, plural, one {is} other {are}} on a vehicle that does not drive on now. SeeBuyGet staff have {count, plural, one {it} other {them}} brought to you another way.',
  'refuse.leftAboard.notAllowed': '{count, plural, one {Bag {bags} is still aboard.} other {# bags are still aboard ({bags}).}} In this country bags may not stay aboard overnight: hand them in at a hub or a shop, then end your shift.',
  'refuse.leftAboard.whereKept': 'Say where the bags are kept overnight before you end your shift',
} as const;
