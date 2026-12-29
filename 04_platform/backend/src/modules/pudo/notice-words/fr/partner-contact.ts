import type { EN_PARTNER_CONTACT } from '../en/partner-contact';

export const FR_PARTNER_CONTACT: Record<keyof typeof EN_PARTNER_CONTACT, string> = {
  'refuse.partnerContact.notHere': 'Choisissez un membre de l’équipe qui travaille dans le pays du partenaire',
  'refuse.partnerContact.tooMany': 'Choisissez au plus {most} autres personnes',
  'refuse.partnerContact.anotherApproves': 'Vous êtes le contact de ce partenaire : un autre membre de l’équipe l’approuve',
  'refuse.partnerLook.ownSignIn': 'Connectez-vous à la console sous votre propre nom pour ouvrir l’application du partenaire',
  'refuse.partnerLook.notYours': 'Seuls les contacts de ce partenaire, et l’équipe chargée de l’argent dans son pays, peuvent ouvrir son application',
  'refuse.partnerLook.ended': 'Cette consultation est terminée. Rouvrez-la depuis la console.',
  'refuse.partnerLook.readOnly': 'Vous regardez en tant que membre de l’équipe SeeBuyGet : rien ne peut être modifié ici',
  'refuse.partnerMember.staffNumber': 'Ce numéro est celui d’un membre de l’équipe SeeBuyGet. L’équipe ouvre l’application du partenaire depuis la console.',
  'partner.contact.title': '{name} est votre contact chez SeeBuyGet',
  'partner.contact.body': '{name} s’occupe de {partner} et vous aide pour vos documents, vos prix et vos paiements. Les Réglages indiquent comment joindre notre bureau : demandez {name}.',
  'staffNotice.partnerYours.title': 'Vous êtes le contact d’un partenaire',
  'staffNotice.partnerYours.body': 'Vous vous occupez maintenant d’un partenaire dans ce pays : {country}. Ouvrez-le pour voir où il en est, et pour voir son application comme il la voit.',
  'staffNotice.partnerStuck.title': 'Un partenaire n’avance plus',
  'staffNotice.partnerStuck.body': 'Rien ne s’est passé depuis une semaine ou plus chez un partenaire dont vous vous occupez ({country}), et il ne travaille pas encore. Ouvrez-le pour voir l’étape suivante, et appelez-le.',
};
