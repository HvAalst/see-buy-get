import type { EN_CARRIER_INVITES } from '../en/carrier-invites';

export const NL_CARRIER_INVITES: Record<keyof typeof EN_CARRIER_INVITES, string> = {
  'carrierInvite.signedUp.title': '{name} heeft zich met je uitnodiging aangemeld',
  'carrierInvite.signedUp.body': 'De vervoerder die je uitnodigde, heeft zich aangemeld als {name}. Medewerkers van SeeBuyGet controleren eerst de papieren. Je krijgt bericht als het bedrijf mag werken; dan kan het je zijn contract aanbieden. Jij hoeft niets te doen.',
  'carrierInvite.ready.title': '{name} mag nu werken',
  'carrierInvite.ready.body': 'Medewerkers van SeeBuyGet hebben {name} gecontroleerd, de vervoerder die je uitnodigde. Het bedrijf is gevraagd zijn contract met jou vast te leggen. Je leest het onder Vervoerders, en een eigenaar van je bedrijf accepteert het daar.',
  'carrierInvite.ask.title': '{name} wacht op je contract',
  'carrierInvite.ask.body': 'Je hebt je aangemeld met de uitnodiging van {name}, en je vloot mag nu werken. Leg je contract met {name} vast vanuit deze melding, of onder Orders › Contracten. Het wordt aan {name} aangeboden in de app, en een eigenaar daar accepteert het. Tot die tijd is er niets afgesproken.',
  'refuse.carrierInvite.notCheckedYet': 'Je kunt een vervoerder uitnodigen zodra onze medewerkers je bedrijf hebben gecontroleerd, zodat de vervoerder op de naam in de uitnodiging kan vertrouwen',
  'refuse.carrierInvite.nameTheCarrier': 'Typ de naam van je vervoerder',
  'refuse.carrierInvite.tooManyOpen': 'Je hebt {most} uitnodigingen openstaan: trek eerst de uitnodigingen in die je niet nodig hebt',
  'refuse.carrierInvite.tooManyToday': 'Je hebt vandaag {most} uitnodigingen gemaakt: maak er morgen meer',
  'refuse.carrierInvite.noSuchInvitation': 'Die uitnodiging is er niet meer',
  'refuse.carrierInvite.usedAlready': '{name} heeft deze uitnodiging al gebruikt: als het bedrijf je een contract aanbiedt, kun je het afwijzen',
  'refuse.carrierInvite.codeUnknown': 'Deze code is niet bekend. Misschien klopt er een letter niet, is hij al gebruikt, of is hij verlopen: vraag wie hem stuurde om een nieuwe',
  'refuse.carrierInvite.tooManyCodes': 'Te veel codes die niet klopten: wacht een uur, of vraag het bedrijf om een nieuwe link',
  'refuse.carrierInvite.businessOnly': 'Een bedrijf nodigt zijn vervoerder uit: log in bij je bedrijf',
  'refuse.carrierInvite.viewer': 'Een meelezer leest dit; iemand van het bedrijf die mag handelen, doet het',
};
