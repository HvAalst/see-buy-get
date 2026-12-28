/**
 * 2026-12-28 — what a driver is told when staff ask about a load from its case, and what is refused there (../../case-reach.service.ts).
 * English; the other languages beside it (../<lang>/case-reach.ts).
 */
export const EN_CASE_REACH = {
  'caseReach.ask.title': 'When does {code} come?',
  'caseReach.ask.body': 'SeeBuyGet staff ask about your load to {dest}. Open it to deliver it, or say in one tap when it comes.',
  'caseReach.record.title': 'Record the delivery of {code}',
  'caseReach.record.body': 'You told SeeBuyGet staff that it was delivered at {dest}. Open it and record the delivery there: until you do, it stays on the road for whoever sent it.',
  'refuse.caseReach.askedAMomentAgo': 'The driver was asked from this case less than {minutes} minutes ago: call them, or ask again later',
  'refuse.caseReach.theCaseIsClosed': 'This case is closed: a number is looked up for a case that is still open',
  'refuse.caseReach.nobodyOfThatKind': 'There is nobody of that kind on this case',
  'refuse.caseReach.notALateLoad': 'This is for a load that is on the road with a driver and has not arrived',
  'refuse.caseReach.namedSignIn': 'Sign in under your own name to look up a number: the look-up is kept with who asked',
} as const;
