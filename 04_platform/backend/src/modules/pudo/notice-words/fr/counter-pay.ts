import type { EN_COUNTER_PAY } from '../en/counter-pay';

/** 2026-12-27 — ../en/counter-pay.ts says what these are for. */
export const FR_COUNTER_PAY: Record<keyof typeof EN_COUNTER_PAY, string> = {
  'refuse.counterPay.notHere': 'Personne ne peut encore payer par téléphone ou par code QR chez {shopName}',
  'refuse.counterPay.nothingToPay': 'Il n’y a rien à payer ici pour {parcelId}',
  'refuse.counterPay.used': 'Ce paiement a déjà servi pour {parcelId} : il n’est donc pas rendu ici. Annulez d’abord le colis, tant que c’est encore possible.',
  'refuse.counterPay.givenBack': 'Ce paiement a été rendu : demandez-en un nouveau',
  'refuse.counterPay.notPaid': 'Ce paiement n’a pas été fait : il n’y a rien à rendre',
  'refuse.counterPay.cashOffHere': '{shopName} n’accepte pas d’espèces : on paie d’abord, par téléphone ou par code QR',
  'refuse.counterPay.carrierNoCash': 'Aucune espèce n’est acceptée ici pour {carrier} : l’expéditeur paie {carrier} directement, et vous saisissez la référence du paiement',
  'scanNote.dropOffPaidCounter': 'dépôt d’un envoi entre particuliers · payé au comptoir par téléphone ou par code QR',
};
