import type { EN_CASE_REACH } from '../en/case-reach';

export const FR_CASE_REACH: Record<keyof typeof EN_CASE_REACH, string> = {
  'caseReach.ask.title': 'Quand arrive {code} ?',
  'caseReach.ask.body': 'Le personnel de SeeBuyGet demande des nouvelles de votre chargement pour {dest}. Ouvrez-le pour le livrer, ou indiquez d’un geste quand il arrive.',
  'caseReach.record.title': 'Enregistrez la livraison de {code}',
  'caseReach.record.body': 'Vous avez dit au personnel de SeeBuyGet qu’il a été livré à {dest}. Ouvrez-le et enregistrez-y la livraison : d’ici là, il reste sur la route pour l’expéditeur.',
  'refuse.caseReach.askedAMomentAgo': 'Le chauffeur a été interrogé depuis ce dossier il y a moins de {minutes} minutes : appelez-le, ou redemandez plus tard',
  'refuse.caseReach.theCaseIsClosed': 'Ce dossier est clos : un numéro se consulte pour un dossier encore ouvert',
  'refuse.caseReach.nobodyOfThatKind': 'Il n’y a personne de ce type dans ce dossier',
  'refuse.caseReach.notALateLoad': 'Ceci concerne un chargement en route avec un chauffeur et pas encore arrivé',
  'refuse.caseReach.namedSignIn': 'Connectez-vous sous votre propre nom pour consulter un numéro : la consultation est gardée avec le nom du demandeur',
};
