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
  // 2027-01-01 — the steps for a rate by hand: as its source writes it, its last day, and what became of it.
  'refuse.fxRates.quoted': 'Donnez le taux comme la source l’écrit, avec {currency} d’un côté et une autre monnaie de l’autre',
  'refuse.fxRates.noRateFor': 'Il n’y a pas encore de taux pour {currency} ici : celui-ci ne peut pas en être calculé. Donnez-le par rapport au dollar américain',
  'refuse.fxRates.link': 'Un lien commence par https:// et nomme un site',
  'refuse.fxRates.until': 'Le dernier jour est aujourd’hui ou plus tard, et au plus dans un an',
  'refuse.fxRates.untilPast': 'Le dernier jour de ce taux est passé pendant qu’il attendait. Refusez-le, et faites-en demander un nouveau',
  'refuse.fxRates.changed': 'Un autre taux pour {currency} a été demandé pendant que vous regardiez. Lisez-le, et décidez de celui-là',
  'staffNotice.rateUsed.title': 'Le taux que vous avez demandé pour {currency} est utilisé',
  'staffNotice.rateUsed.body': 'Un collègue l’a approuvé. Ouvrez-le pour voir qui, et jusqu’à quand il est utilisé.',
  'staffNotice.rateDeclined.title': 'Le taux que vous avez demandé pour {currency} n’est pas utilisé',
  'staffNotice.rateDeclined.body': 'Un collègue l’a refusé et a écrit pourquoi. Le taux utilisé reste comme il était.',
  'refuse.fxRates.noSuchCurrency': 'La monnaie {currency} n’existe pas ici',
  'staffNotice.screen.connections': 'Connexions',
  'staffNotice.copies.unset.title': 'Nos données ne sont pas sauvegardées chaque nuit',
  'staffNotice.copies.unset.body': 'Il n’y a de copie que sur le disque du serveur lui-même. « Connexions » dit quels réglages manquent encore.',
  'staffNotice.copies.missed.title': 'La copie de nos données n’a pas été faite la nuit dernière',
  'staffNotice.copies.missed.body': 'Un nouvel essai est fait toutes les heures. « Connexions » dit pourquoi elle a échoué, et un seul geste y fait une copie maintenant.',
  'staffNotice.copies.broken.title': 'La copie de nos données n’a pas pu être remise en place',
  'staffNotice.copies.broken.body': 'Chaque semaine, la copie la plus récente est remise en place dans une base vide, pour essai, et cette fois l’essai a échoué. « Connexions » dit pourquoi. Les vraies données ne sont pas touchées.',
};
