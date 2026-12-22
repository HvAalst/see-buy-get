import type { Messages } from './en';

/** Français — French (2026-12-22: France, Belgium, Switzerland, Luxembourg and French-speaking Africa). Partial — any missing
 *  key falls back to English; the full version 1 is words/fr/, fetched when French is chosen, and a country's review lays over it. */
export const fr: Partial<Messages> = {
  'common.readAloud': 'Lire cet écran à voix haute',
  'common.stop': 'Arrêter',
  'common.retry': 'Réessayer',
  'common.cancel': 'Annuler',
  'common.close': 'Fermer',
  'common.back': 'Retour',
  'common.done': 'Terminé',
  'common.save': 'Enregistrer',
  'common.skip': 'Passer',
  'common.next': 'Suivant',
  'common.loading': 'Chargement…',
  'common.yes': 'Oui',
  'common.no': 'Non',
  'common.language': 'Langue',
  'common.chooseLanguage': 'Choisissez votre langue',
  'common.greeting': 'Bonjour, {name}',
  'account.title': 'Votre compte',
  'update.title': 'Cette application doit être mise à jour',
  'update.body': 'Une version plus récente est nécessaire pour que vous puissiez continuer à travailler.',
  'update.cta': 'Mettre à jour maintenant',
  'offline.banner': 'Pas de signal — affichage de ce que nous savions en dernier.',
};
