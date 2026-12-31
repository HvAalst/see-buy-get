import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const FR_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Taux de change',
  // 2026-12-31 — a price card waiting for a second person (../../price-card.service.ts).
  'staffNotice.screen.zoneprices': 'Prix',
  // 2026-12-27 — app health (../../use-health.service.ts): the screen's name, and the notice to a country's administrators.
  'staffNotice.screen.apphealth': 'Santé des applications',
  'staffNotice.appHealth.title': 'Nos applications marchent moins bien qu’avant : {count}',
  'staffNotice.appHealth.body': 'En {country}, {count, plural, one {# chose marche} other {# choses marchent}} moins bien qu’avant dans nos applications. Santé des applications dit quoi, dans quelle application, et avec quelle version cela a commencé.',
  'refuse.fxRates.notARate': 'Indiquez combien d’unités de la monnaie achète un dollar américain : un nombre supérieur à zéro',
  'refuse.fxRates.reasonNeeded': 'Dites en quelques mots pourquoi le taux du jour ne convient pas',
  'refuse.fxRates.alreadyWaits': 'Un taux pour {currency} attend déjà une deuxième personne',
  'refuse.fxRates.nothingWaits': 'Aucun taux pour {currency} n’attend une deuxième personne',
  'refuse.fxRates.secondPerson': 'Un deuxième membre de l’équipe SeeBuyGet approuve ce taux : vous l’avez demandé vous-même',
  'refuse.fxRates.notByHand': 'Le taux pour {currency} n’a pas été fixé à la main',
  'refuse.fxRates.noDaily': 'Il n’y a pas de taux du jour récent pour {currency} auquel revenir',
  'refuse.fxRates.dailyUnsure': 'Les deux sources ne sont pas d’accord sur {currency} aujourd’hui : le taux fixé à la main reste',
  'refuse.fxRates.theMeasure': 'Chaque taux est compté par rapport à {currency}, le sien ne peut donc pas être modifié',
  'refuse.fxRates.noSuchCurrency': 'La monnaie {currency} n’existe pas ici',
  'staffNotice.screen.connections': 'Connexions',
  'staffNotice.copies.unset.title': 'Nos données ne sont pas sauvegardées chaque nuit',
  'staffNotice.copies.unset.body': 'Il n’y a de copie que sur le disque du serveur lui-même. « Connexions » dit quels réglages manquent encore.',
  'staffNotice.copies.missed.title': 'La copie de nos données n’a pas été faite la nuit dernière',
  'staffNotice.copies.missed.body': 'Un nouvel essai est fait toutes les heures. « Connexions » dit pourquoi elle a échoué, et un seul geste y fait une copie maintenant.',
  'staffNotice.copies.broken.title': 'La copie de nos données n’a pas pu être remise en place',
  'staffNotice.copies.broken.body': 'Chaque semaine, la copie la plus récente est remise en place dans une base vide, pour essai, et cette fois l’essai a échoué. « Connexions » dit pourquoi. Les vraies données ne sont pas touchées.',
};
