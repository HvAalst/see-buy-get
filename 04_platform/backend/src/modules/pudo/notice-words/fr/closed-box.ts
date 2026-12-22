import type { EN_CLOSED_BOX } from '../en/closed-box';

/** Français — version 1 of en/closed-box.ts (2026-12-22), key for key. Generated from translations/fr: edit there, not here. */
export const FR_CLOSED_BOX: Record<keyof typeof EN_CLOSED_BOX, string> = {
  'refuse.closedBox.notGoingToAHub': 'Le colis {parcel} n’est pas une boîte fermée en route vers un hub',
  'refuse.closedBox.notAtThisShop': 'La boîte {parcel} n’est pas dans ce point relais',
  'refuse.closedBox.noneScanned': 'Scannez la boîte fermée que vous remettez',
  'refuse.closedBox.notOurDriver': 'Une boîte fermée ne se remet qu’à un chauffeur SeeBuyGet en service : scannez le badge sur son téléphone',
  'refuse.closedBox.driverNotForHub': 'Ce chauffeur ne transporte pas de sac vers {hub} pour le moment : remettez la boîte au chauffeur qui le fait',
  'refuse.closedBox.notForThisHub': 'La boîte {parcel} va à {hub}, pas ici',
  'refuse.closedBox.notWithADriver': 'La boîte {parcel} n’a pas été scannée en sortie à un chauffeur dans son point relais : le point relais la scanne d’abord en sortie au chauffeur',
  'refuse.closedBox.atHubAlready': 'La boîte {parcel} a déjà été prise en charge ici',
  'refuse.closedBox.notAtHubYet': 'La boîte {parcel} n’est pas encore à {hub} : enregistrez ce qui en a été fait une fois que le hub l’a prise en charge',
  'refuse.closedBox.doneAlready': 'Ce qui a été fait de la boîte {parcel} a déjà été enregistré',
  'scanNote.closedBoxForHub': 'la boîte va à {hub} : son point relais la remet au prochain chauffeur pour ce hub · toujours à son propriétaire',
  'scanNote.closedBoxToDriver': 'boîte fermée remise par {shop} au chauffeur {driver}, pour {hub}',
  'scanNote.closedBoxAtHub': 'boîte fermée prise en charge à {hub} · conservée pour élimination',
  'scanNote.closedBoxDone': 'ce qui a été fait de la boîte selon la loi de {country} : {after} · enregistré par l’équipe SeeBuyGet',
  'closedBox.driver.title': 'Une boîte fermée à apporter à {hub}',
  'closedBox.driver.body': '{shop} a la boîte fermée {parcel} pour {hub}, où vous apportez un sac. Demandez-la quand vous retirez le sac : le point relais scanne votre badge pour vous la remettre.',
  'closedBox.hub.title': '{count, plural, one {Une boîte fermée est en route vers vous} other {# boîtes fermées sont en route vers vous}}',
  'closedBox.hub.body': '{driver} a {parcels} de {shop}, fermées par l’équipe SeeBuyGet. Scannez chacune à son arrivée sous “Boîtes fermées” dans Déposer un sac, et gardez-les à part du tri.',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {Vous transportez encore la boîte fermée {parcels} pour {hub}. Apportez-la là-bas et faites-la scanner avant de terminer votre service.} other {Vous transportez encore # boîtes fermées ({parcels}) pour {hub}. Apportez-les là-bas et faites-les scanner avant de terminer votre service.}}',
};
