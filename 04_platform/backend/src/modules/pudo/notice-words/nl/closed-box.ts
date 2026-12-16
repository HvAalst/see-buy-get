import type { EN_CLOSED_BOX } from '../en/closed-box';

export const NL_CLOSED_BOX: Record<keyof typeof EN_CLOSED_BOX, string> = {
  'refuse.closedBox.notGoingToAHub': 'Pakket {parcel} is geen afgesloten doos op weg naar een hub',
  'refuse.closedBox.notAtThisShop': 'Doos {parcel} is niet bij deze winkel',
  'refuse.closedBox.noneScanned': 'Scan de afgesloten doos die je meegeeft',
  'refuse.closedBox.notOurDriver': 'Een afgesloten doos gaat alleen mee met een chauffeur van SeeBuyGet die aan het werk is: scan de pas op zijn telefoon',
  'refuse.closedBox.driverNotForHub': 'Deze chauffeur brengt nu geen zak naar {hub}: geef de doos mee aan de chauffeur die dat wel doet',
  'refuse.closedBox.notForThisHub': 'Doos {parcel} gaat naar {hub}, niet hierheen',
  'refuse.closedBox.notWithADriver': 'Doos {parcel} is bij de winkel niet naar een chauffeur uitgescand: de winkel scant hem eerst naar de chauffeur uit',
  'refuse.closedBox.atHubAlready': 'Doos {parcel} is hier al ingenomen',
  'refuse.closedBox.notAtHubYet': 'Doos {parcel} is nog niet bij {hub}: leg vast wat ermee gedaan is zodra de hub hem heeft ingenomen',
  'refuse.closedBox.doneAlready': 'Wat er met doos {parcel} gedaan is, is al vastgelegd',
  'scanNote.closedBoxForHub': 'de doos gaat naar {hub}: de winkel geeft hem mee aan de volgende chauffeur voor die hub · nog steeds van de eigenaar',
  'scanNote.closedBoxToDriver': 'afgesloten doos door {shop} meegegeven aan chauffeur {driver}, voor {hub}',
  'scanNote.closedBoxAtHub': 'afgesloten doos ingenomen bij {hub} · bewaard tot de afhandeling',
  'scanNote.closedBoxDone': 'wat er met de doos gedaan is volgens de wet van {country}: {after} · vastgelegd door medewerkers van SeeBuyGet',
};
