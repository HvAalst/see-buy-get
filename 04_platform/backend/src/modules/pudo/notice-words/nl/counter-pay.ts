import type { EN_COUNTER_PAY } from '../en/counter-pay';

/** 2026-12-27 — ../en/counter-pay.ts says what these are for. */
export const NL_COUNTER_PAY: Record<keyof typeof EN_COUNTER_PAY, string> = {
  'refuse.counterPay.notHere': 'Bij {shopName} kan nog niemand met de telefoon of een QR-code betalen',
  'refuse.counterPay.nothingToPay': 'Er is hier niets te betalen voor {parcelId}',
  'refuse.counterPay.used': 'Deze betaling is al gebruikt voor {parcelId} en wordt hier dus niet teruggegeven. Maak het pakket eerst ongedaan, zolang dat nog kan.',
  'refuse.counterPay.givenBack': 'Deze betaling is teruggegeven: vraag een nieuwe',
  'refuse.counterPay.notPaid': 'Deze betaling is niet gedaan, dus er is niets terug te geven',
  'refuse.counterPay.cashOffHere': '{shopName} neemt geen contant geld aan: er wordt eerst betaald met de telefoon of een QR-code',
  'refuse.counterPay.carrierNoCash': 'Hier wordt geen contant geld aangenomen voor {carrier}: de afzender betaalt {carrier} zelf, en jij vult het kenmerk van de betaling in',
  'scanNote.dropOffPaidCounter': 'afgegeven door een persoon · aan de balie betaald met de telefoon of een QR-code',
};
