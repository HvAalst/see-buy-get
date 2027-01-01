/**
 * 2026-12-24 — the exchange rates (../../exchange-rates.service.ts): the screen's name in a staff notice, and every refusal on the way to setting a
 * rate by hand and going back to the daily one. English; the other languages beside it (../<lang>/exchange-rates.ts).
 */
export const EN_EXCHANGE_RATES = {
  'staffNotice.screen.fxrates': 'Exchange rates',
  // 2026-12-31 — a price card waiting for a second person (../../price-card.service.ts).
  'staffNotice.screen.zoneprices': 'Prices',
  // 2026-12-27 — app health (../../use-health.service.ts): the screen's name, and the notice to a country's administrators.
  'staffNotice.screen.apphealth': 'App health',
  'staffNotice.appHealth.title': 'Our apps go less well than they did: {count}',
  'staffNotice.appHealth.body': 'In {country}, {count, plural, one {# thing goes} other {# things go}} less well in our apps than before. App health says what, in which app, and with which version it began.',
  'refuse.fxRates.notARate': 'Give how many of the currency one US dollar buys: a number above zero',
  'refuse.fxRates.reasonNeeded': 'Say in a few words why the daily rate does not serve',
  'refuse.fxRates.alreadyWaits': 'A rate for {currency} already waits for a second person',
  'refuse.fxRates.nothingWaits': 'No rate for {currency} waits for a second person',
  'refuse.fxRates.secondPerson': 'A second member of staff approves this rate: you asked for it yourself',
  'refuse.fxRates.notByHand': 'The rate for {currency} was not set by hand',
  'refuse.fxRates.noDaily': 'There is no recent daily rate for {currency} to go back to',
  'refuse.fxRates.dailyUnsure': 'The two sources do not agree about {currency} today, so the rate set by hand stays',
  'refuse.fxRates.theMeasure': 'Every rate is counted against {currency}, so its own cannot be changed',
  // 2027-01-01 — the steps for a rate by hand: as its source writes it, its last day, and what became of it.
  'refuse.fxRates.quoted': 'Give the rate as its source writes it, with {currency} on one side and another currency on the other',
  'refuse.fxRates.noRateFor': 'There is no rate for {currency} here yet, so this one cannot be worked out from it. Give it against the US dollar',
  'refuse.fxRates.link': 'A link begins with https:// and names a site',
  'refuse.fxRates.until': 'The last day is today or later, and no more than a year from now',
  'refuse.fxRates.untilPast': 'The last day of this rate has passed while it waited. Decline it, and have a new one asked for',
  'refuse.fxRates.changed': 'Another rate for {currency} was asked for while you looked. Read it, and decide on that one',
  'staffNotice.rateUsed.title': 'The {currency} rate you asked for is in use',
  'staffNotice.rateUsed.body': 'A colleague approved it. Open it to see who, and until when it is used.',
  'staffNotice.rateDeclined.title': 'The {currency} rate you asked for is not used',
  'staffNotice.rateDeclined.body': 'A colleague declined it and wrote why. The rate in use stays as it was.',
  'staffNotice.textPublished.title': 'The text you wrote is published',
  'staffNotice.textPublished.body': 'A colleague published it, and everybody it is for has been told. Open it to see how many agreed so far.',
  'staffNotice.textAnnounced.title': 'The text you wrote starts on its day',
  'staffNotice.textAnnounced.body': 'A colleague approved it, and everybody it is for has been told. Open it to see from which day it counts.',
  'staffNotice.textDeclined.title': 'The text you wrote is not published',
  'staffNotice.textDeclined.body': 'A colleague gave it back and wrote why. Open it to read the reason, and go on with your own text.',
  'refuse.fxRates.noSuchCurrency': 'There is no currency {currency} here',
  'staffNotice.screen.connections': 'Connections',
  'staffNotice.copies.unset.title': 'Our records are not saved every night',
  'staffNotice.copies.unset.body': 'There is a copy on the server’s own disk only. Connections says which settings are still missing.',
  'staffNotice.copies.missed.title': 'Last night’s copy of our records was not made',
  'staffNotice.copies.missed.body': 'It is tried again every hour. Connections says why it failed, and one tap there makes a copy now.',
  'staffNotice.copies.broken.title': 'The copy of our records could not be put back',
  'staffNotice.copies.broken.body': 'Every week the newest copy is put back in an empty database as a test, and this time it failed. Connections says why. The live records are not touched by it.',
} as const;
