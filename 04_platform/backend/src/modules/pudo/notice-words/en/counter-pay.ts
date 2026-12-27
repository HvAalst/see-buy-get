/**
 * 2026-12-27 — a parcel paid by phone or QR code at a shop's counter to our own company, and a country that takes no cash there
 * (counter-pay.service.ts, country-checklist.ts counterCashOn). English; the other languages beside it (../<lang>/counter-pay.ts).
 */
export const EN_COUNTER_PAY = {
  'refuse.counterPay.notHere': 'Nobody can pay by phone or QR code at {shopName} yet',
  'refuse.counterPay.nothingToPay': 'There is nothing to pay here for {parcelId}',
  'refuse.counterPay.used': 'This payment was used for {parcelId} already, so it is not given back here. Undo the parcel first, while that is still possible.',
  'refuse.counterPay.givenBack': 'This payment was given back: ask for a new one',
  'refuse.counterPay.notPaid': 'This payment was not made, so there is nothing to give back',
  'refuse.counterPay.cashOffHere': '{shopName} takes no cash: the payment is made first, by phone or QR code',
  'refuse.counterPay.carrierNoCash': 'No cash is taken for {carrier} here: the sender pays {carrier} directly, and you type the reference of the payment',
  'scanNote.dropOffPaidCounter': 'peer-send drop-off · paid by phone or QR code at the counter',
};
