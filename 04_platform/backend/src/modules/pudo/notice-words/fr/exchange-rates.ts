import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const FR_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Taux de change',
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
};
