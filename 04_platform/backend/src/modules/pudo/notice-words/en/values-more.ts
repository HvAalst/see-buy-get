/**
 * 2026-11-29 — words our code once handed into phrases as English, found once the first pass was done (the owner: "fix the remaining
 * weaknesses as recommended"): each said in the reader's language now, its English word for word as before. The other languages
 * beside it (../<lang>/values-more.ts).
 */
export const EN_VALUES_MORE = {
  // A hub's opening hours: the first day the hours it takes parcels in bulk go outside the hours it is open (outsideSaid).
  'refuse.hubHours.day.sun': 'Sunday',
  'refuse.hubHours.day.mon': 'Monday',
  'refuse.hubHours.day.tue': 'Tuesday',
  'refuse.hubHours.day.wed': 'Wednesday',
  'refuse.hubHours.day.thu': 'Thursday',
  'refuse.hubHours.day.fri': 'Friday',
  'refuse.hubHours.day.sat': 'Saturday',
  'refuse.hubHours.closedThen': '{day} — the hub is closed then',
  'refuse.hubHours.openOther': '{day} {from}–{to} — the hub is open {openFrom}–{openTo}',
  // Where a tamper check was made, beside the stage words (dispatch.loadHeld.where.*): at a shop or a hub.
  'refuse.tamper.atPlace': 'at {name}',
  'refuse.tamper.atTheShop': 'at the shop',
  // Why a payout was not sent: the payee's number (payout-number.service destinationOf).
  'refuse.payoutWhy.paysByHand': 'this country pays by hand',
  'refuse.payoutWhy.noNumberYet': 'no payout number yet: the payee sets it in Settings',
  'refuse.payoutWhy.numberChanged': 'the payout number was changed: nothing is paid to it before {before} UTC',
  // Who may claim a load, and why (dispatch.service claimantWhySaid).
  'refuse.claimant.noTermRecorded': 'No trade term was recorded for this load, so the sender claims, as before',
  'refuse.claimant.riskPassesAtOrigin': '{term} passes the risk at the origin, so a loss in transit belongs to the receiver',
  'refuse.claimant.riskStaysWithSender': '{term} keeps the risk with the sender until delivery, so a loss in transit belongs to the sender',
  // Why a driver is not a Mollie payee (mollie.controller payeeOf): our own words, not Mollie's.
  'refuse.mollie.notPayeeFleet': 'Your fleet is paid for your work: its office connects Mollie',
} as const;
