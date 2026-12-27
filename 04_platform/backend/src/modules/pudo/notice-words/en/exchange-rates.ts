/**
 * 2026-12-24 — the exchange rates (../../exchange-rates.service.ts): the screen's name in a staff notice, and every refusal on the way to setting a
 * rate by hand and going back to the daily one. English; the other languages beside it (../<lang>/exchange-rates.ts).
 */
export const EN_EXCHANGE_RATES = {
  'staffNotice.screen.fxrates': 'Exchange rates',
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
  'refuse.fxRates.noSuchCurrency': 'There is no currency {currency} here',
} as const;
