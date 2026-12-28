import type { EN_CARRIER_INVITES } from '../en/carrier-invites';

export const FR_CARRIER_INVITES: Record<keyof typeof EN_CARRIER_INVITES, string> = {
  'carrierInvite.signedUp.title': '{name} s’est inscrit avec votre invitation',
  'carrierInvite.signedUp.body': 'Le transporteur que vous avez invité s’est inscrit sous le nom de {name}. L’équipe de SeeBuyGet vérifie d’abord ses documents. Vous serez prévenu quand il pourra travailler ; il pourra alors vous proposer son contrat. Vous n’avez rien à faire.',
  'carrierInvite.ready.title': '{name} peut travailler maintenant',
  'carrierInvite.ready.body': 'L’équipe de SeeBuyGet a vérifié {name}, le transporteur que vous avez invité. Il est invité à enregistrer son contrat avec vous. Vous le lirez dans Transporteurs, et un propriétaire de votre entreprise l’acceptera là.',
  'carrierInvite.ask.title': '{name} attend votre contrat',
  'carrierInvite.ask.body': 'Vous vous êtes inscrit avec l’invitation de {name}, et votre flotte peut travailler maintenant. Enregistrez votre contrat avec {name} depuis cet avis, ou sous Commandes › Contrats. Il est proposé à {name} dans son application, et un propriétaire de là-bas l’accepte. Rien n’est convenu avant.',
  'refuse.carrierInvite.notCheckedYet': 'Vous pourrez inviter un transporteur quand notre équipe aura vérifié votre entreprise, pour qu’il puisse se fier au nom de l’invitation',
  'refuse.carrierInvite.nameTheCarrier': 'Écrivez le nom de votre transporteur',
  'refuse.carrierInvite.tooManyOpen': 'Vous avez {most} invitations ouvertes : retirez d’abord celles dont vous n’avez pas besoin',
  'refuse.carrierInvite.tooManyToday': 'Vous avez créé {most} invitations aujourd’hui : créez-en d’autres demain',
  'refuse.carrierInvite.noSuchInvitation': 'Cette invitation n’existe plus',
  'refuse.carrierInvite.usedAlready': '{name} a déjà utilisé cette invitation : quand il vous proposera un contrat, vous pourrez le refuser',
  'refuse.carrierInvite.codeUnknown': 'Ce code n’est pas connu. Une lettre est peut-être fausse, il a peut-être déjà servi, ou il a expiré : demandez-en un nouveau à la personne qui l’a envoyé',
  'refuse.carrierInvite.tooManyCodes': 'Trop de codes ne correspondaient pas : attendez une heure, ou demandez un nouveau lien à l’entreprise',
  'refuse.carrierInvite.businessOnly': 'Une entreprise invite son transporteur : connectez-vous à votre entreprise',
  'refuse.carrierInvite.viewer': 'Un observateur lit ceci ; une personne de l’entreprise qui peut agir le fait',
};
