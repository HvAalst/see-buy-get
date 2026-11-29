/**
 * 2026-11-29 — refusals said where they are built: a shop's or a rider's custody cap, a code that could not be texted, a
 * trailer a vehicle may not tow, a hub's bag places, dangerous goods not described, a vehicle not checked today, as phrases:
 * the app is told them in its language (notice-words/refuse.ts). The other languages beside it (../<lang>/refusals-checks.ts).
 */
export const EN_REFUSALS_CHECKS = {
  'refuse.check.thisRider': 'This rider',
  'refuse.check.capUnseenShop': '{who} holds {holds, plural, one {# parcel} other {# parcels}}; a rider whose ID has not been seen yet carries at most {cap} here. Send a photo of your ID card from the Driver app’s home screen: once SeeBuyGet has seen it, the limit grows with each parcel handed on.',
  'refuse.check.capUnseenRider': '{who} carries {holds, plural, one {# parcel} other {# parcels}}; a rider whose ID has not been seen yet carries at most {cap} here. Send a photo of your ID card from the Driver app’s home screen: once SeeBuyGet has seen it, the limit grows with each parcel handed on.',
  'refuse.check.capShop': '{who} holds {holds, plural, one {# parcel} other {# parcels}}; a new shop holds at most {cap} here for now. It grows by one with each parcel handed on ({completed} so far) and lifts after {liftedAfter}.',
  'refuse.check.capRider': '{who} carries {holds, plural, one {# parcel} other {# parcels}}; a new independent rider carries at most {cap} here for now. It grows by one with each parcel handed on ({completed} so far) and lifts after {liftedAfter}.',
  'refuse.check.codesPaused': 'So many codes were asked for in the last while that texting them is paused. Try again later.',
  'refuse.check.codeToNumber': 'The code to the {party}’s number could not be texted. Try again in a minute.',
  'refuse.check.codeNotTexted': 'The code could not be texted. Try again in a minute.',
  'refuse.check.codeNotSentThatWay': 'The code could not be sent that way. Try again in a minute.',
  'refuse.check.codeNotTextedToNumber': 'The code could not be texted to that number. Try again in a minute.',
  'refuse.check.codeNotSent': 'We could not send the code just now. Try again in a little while.',
  'refuse.check.towNotCarOrVan': 'A trailer is towed by a car or a van, not a {vehicleClass}',
  'refuse.check.towSayLimits': 'Say what {plate} may tow first, braked and unbraked, from its registration',
  'refuse.check.towUnbrakedTooHeavy': 'A trailer without brakes weighs at most {max} kg loaded: this one is {kg} kg',
  'refuse.check.towOverLimitBraked': '{plate} may tow {may} kg braked: this trailer is {kg} kg',
  'refuse.check.towOverLimitUnbraked': '{plate} may tow {may} kg unbraked: this trailer is {kg} kg',
  'refuse.check.towSayGross': 'Say {plate}\'s own maximum weight, from its registration: whether your licence covers this trailer depends on the two together',
  'refuse.check.towNlBe': 'Van and trailer together are {total} kg: in the Netherlands that needs BE on your licence',
  'refuse.check.towNlBeOr96': 'Van and trailer together are {total} kg: in the Netherlands that needs BE, or B with code 96 on your licence',
  'refuse.check.towUgBe': 'A trailer over 750 kg in Uganda needs BE on your licence',
  'refuse.check.towElsewhere': 'In {country} a car or van tows a trailer up to 750 kg on the ordinary licence; a heavier one waits until the law is confirmed',
  'refuse.check.bagPlacesWrong': 'Say how many bags can stand on your floor at once: a whole number from {min} to {max}',
  'refuse.check.sortPerDayWrong': 'Say how many parcels you sort in a day: a whole number from {min} to {max}',
  'refuse.check.dangerousGoodsGap': 'These goods are declared dangerous: give their UN number, proper shipping name and class, as on their safety data sheet — the consignment note prints them and the driver’s papers need them.',
} as const;
