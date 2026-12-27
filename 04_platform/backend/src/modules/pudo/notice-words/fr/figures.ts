import type { EN_FIGURES } from '../en/figures';

/** Français — version 1 of en/figures.ts (2026-12-22), key for key. Generated from translations/fr: edit there, not here. */
export const FR_FIGURES: Record<keyof typeof EN_FIGURES, string> = {
  'refuse.figures.nameLength': 'Donnez au chiffre un nom de 3 à 80 caractères',
  'refuse.figures.notAFact': 'Un chiffre ne peut pas être construit à partir de {wanted} : SeeBuyGet ne conserve pas cette donnée. Votre demande est gardée, pour que l’équipe SeeBuyGet la voie',
  'refuse.figures.partWrong': 'Vérifiez {field} : ce n’est pas un élément à partir duquel on peut construire un chiffre',
  'refuse.figures.noSuchFigure': 'Ce chiffre n’existe pas',
  'refuse.figures.builtInFixed': 'Un chiffre intégré ne peut pas être modifié ni retiré de l’usage',
  'refuse.figures.nothingWaits': 'Rien au sujet de ce chiffre n’attend une deuxième personne',
  'refuse.figures.secondPerson': 'Un deuxième membre de l’équipe SeeBuyGet doit approuver ceci : vous l’avez demandé vous-même',
  'refuse.figures.reasonNeeded': 'Dites pourquoi, en quelques mots',
  'refuse.figures.notInUse': 'Seul un chiffre en usage peut être retiré de l’usage',
  'refuse.figures.alreadyAsked': 'Le retrait de ce chiffre attend déjà une deuxième personne',
  'refuse.figures.badPeriod': 'Choisissez une semaine, un mois, un trimestre, ou des jours d’une date à une autre — un an au maximum',
  // 2026-12-27 — a driver's or a shop's own numbers (work-days.controller.ts).
  'refuse.numbers.notYours': 'Ces chiffres ne sont pas à vous : vous ne pouvez pas les consulter',
  'refuse.numbers.badPeriod': 'Choisissez une semaine, un mois ou une année qui a déjà commencé',
};
