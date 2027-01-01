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
  // 2026-12-08 — why a booking cannot move to another drop-off shop (parcel.service moveRefusal), said beside the new price.
  'refuse.dropOffMove.cannotPriceFromThere': 'It cannot be priced from that shop right now',
  'refuse.dropOffMove.handedInAlready': 'It has been handed in already: it can no longer move to another shop',
  'refuse.dropOffMove.notHandedInAtAShop': 'This parcel is not handed in at a shop, so there is no shop to move it from',
  'refuse.dropOffMove.bookedThereAlready': 'That is the shop it is booked at already',
  'refuse.dropOffMove.shopTakesNoNewParcels': 'That shop takes no new parcels',
  'refuse.dropOffMove.sameCountryOnly': 'A booking moves to a shop in the same country',
  'refuse.dropOffMove.shopHasNoPlace': '{shop} has no place left for a new parcel right now',
  'refuse.dropOffMove.shopAtItsLimit': '{shop} is at its parcel limit for now',
  'refuse.dropOffMove.balanceShort': 'The balance is {short} short of the new price: top up first',
  // Why a bag of a route's load was not taken (dispatch.service takeRoadLoad).
  'refuse.dispatch.notWaitingForYourRoute': 'It is not waiting for a route your fleet runs, or it was taken meanwhile',
  'refuse.dispatch.bagCouldNotBeTaken': 'It could not be taken',
  // The odometer at a shift's end (vehicle-care.service recordEndReading; the end-session door).
  'refuse.vehicleCare.readingNotKept': 'The reading could not be kept',
  'refuse.vehicleCare.staffGiveNoReading': 'Staff standing in give no odometer reading: the driver does, from their own phone',
  // Orders handed on, each saying how it went (fleet-overflow.service), and a trip sent from the day's plan (fleet-plan.service).
  'refuse.fleetOverflow.couldNotBeOffered': 'It could not be offered',
  'refuse.fleetOverflow.couldNotBePassedOn': 'It could not be passed on',
  'refuse.fleetOverflow.couldNotBeReleased': 'It could not be released',
  'refuse.fleetPlan.couldNotBePutOnTruck': 'It could not be put on the truck',
  // A staff sign-in's second step (operator-account.service checkCode), the networks staff work from, and the setup key's door.
  'refuse.staffCode.tooManyWrong': 'Too many wrong codes. Wait 15 minutes, then use the code your authenticator app shows.',
  'refuse.staffCode.typeTheCode': 'Type the 6-digit code from your authenticator app',
  'refuse.staffCode.notRight': 'That code is not right — type the one your authenticator app shows now',
  'refuse.staffWelcome.typeTheCode': 'Type the six digits a colleague told you',
  'refuse.staffWelcome.notRight': 'That code is not right. Call the colleague who told you. {left, plural, one {You can try # more time} other {You can try # more times}}, and then the link stops working.',
  'refuse.staffWelcome.codeSpent': 'The code was typed wrong too often, so this link no longer works. Ask a colleague to send you a new one: it comes with a new code.',
  'refuse.staffWelcome.sign': 'Type your name under the promise',
  'refuse.staffNetwork.onlyFromStaffNetworks': 'Staff access is open only from the networks SeeBuyGet staff work on',
  'refuse.setupKey.signInNotOpenHere': 'Signing in with the setup key is not open on this server: no client secret is configured',
} as const;
