/**
 * 2026-12-26 — where a sender pays a carrier itself (carrier-permit.service.ts setPayWay, pay-code.ts) and the card of each country's
 * payments on the staff console (country-payment.service.ts). English; the other languages beside it (../<lang>/pay-ways.ts).
 */
export const EN_PAY_WAYS = {
  'refuse.payWay.notAPayment': 'This code is not a way to pay you. Scan the code your bank or wallet gave you for payments.',
  'refuse.payWay.iban': 'This IBAN is not right: a letter or a figure is missing or wrong. Compare it with your bank app.',
  'refuse.payWay.tooLong': 'This code is too long to show on a shop’s screen. Give your number instead.',
  'refuse.payWay.notWhole': 'This code could not be read completely. Scan it again, straight and in good light.',
  'refuse.payWay.onePayment': 'This code was made for one payment. Give the code that stays the same for every payment.',
  'refuse.payWay.otherCountry': 'This code belongs to a business in another country. Give one for {country}.',
  'refuse.payWay.otherMoney': 'This code is for another currency. Give one for {currency}.',
  'sells.payWay.title': '{name} changed where senders pay you',
  'sells.payWay.body': 'Shops show the new number or code from {when}. Until then senders pay in cash. If nobody in your company did this, put the old one back now and tell SeeBuyGet.',
  'refuse.countryPay.noSuchCountry': 'There is no such country',
  'refuse.countryPay.noSuchWay': 'There is no such way to pay',
  'refuse.countryPay.leastOverMost': 'The lowest fee is higher than the highest one',
  'refuse.countryPay.sayWhereRead': 'Give the link to the page where you read this fee',
  'refuse.countryPay.lawyerFirst': 'A lawyer answers first for this country: sanctions law applies. Write the answer down, then choose.',
  'refuse.countryPay.feeUnknown': 'Nobody publishes what {name} costs. Say in ten letters or more why you choose it.',
  'refuse.countryPay.overCeiling': '{name} costs {pct}% of a usual parcel, above the limit of {ceiling}%. Say in ten letters or more why you choose it.',
  'refuse.countryPay.sayWhatTheLawyerSaid': 'Write down what the lawyer said',
  'refuse.countryPay.notSwitchedOn': 'A lawyer answers first for {country}: sanctions law applies. Write the answer on the page with its payments, then ask again.',
};
