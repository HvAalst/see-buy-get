import type { EN_PARTNER_CONTACT } from '../en/partner-contact';

export const NL_PARTNER_CONTACT: Record<keyof typeof EN_PARTNER_CONTACT, string> = {
  'refuse.partnerContact.notHere': 'Kies een medewerker die in het land van de partner werkt',
  'refuse.partnerContact.tooMany': 'Kies hoogstens {most} anderen',
  'refuse.partnerContact.anotherApproves': 'Je bent de contactpersoon van deze partner: een andere medewerker keurt het goed',
  'refuse.partnerLook.ownSignIn': 'Log onder je eigen naam in op de console om de app van de partner te openen',
  'refuse.partnerLook.notYours': 'Alleen de contactpersonen van deze partner, en medewerkers met de rol geld in dat land, kunnen de app van de partner openen',
  'refuse.partnerLook.ended': 'Dit meekijken is voorbij. Open het opnieuw vanuit de console.',
  'refuse.partnerLook.readOnly': 'Je kijkt mee als medewerker van SeeBuyGet: hier kun je niets veranderen',
  'refuse.partnerMember.staffNumber': 'Dit nummer is van een medewerker van SeeBuyGet. Medewerkers openen de app van de partner vanuit de console.',
  'partner.contact.title': '{name} is je contactpersoon bij SeeBuyGet',
  'partner.contact.body': '{name} zorgt voor {partner} en helpt met je papieren, je prijzen en je betalingen. Bij Instellingen staat hoe je ons kantoor bereikt: vraag daar naar {name}.',
  'staffNotice.partnerYours.title': 'Je bent de contactpersoon van een partner',
  'staffNotice.partnerYours.body': 'Je zorgt nu voor een partner in {country}. Open hem om te zien hoe ver hij is, en om zijn app te zien zoals de partner die ziet.',
  'staffNotice.partnerStuck.title': 'Een partner komt niet verder',
  'staffNotice.partnerStuck.body': 'Bij een partner in {country} waar jij voor zorgt is een week of langer niets gebeurd, en hij werkt nog niet. Open hem om de volgende stap te zien, en bel.',
};
