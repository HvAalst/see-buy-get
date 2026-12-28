import type { EN_CASE_REACH } from '../en/case-reach';

export const NL_CASE_REACH: Record<keyof typeof EN_CASE_REACH, string> = {
  'caseReach.ask.title': 'Wanneer komt {code}?',
  'caseReach.ask.body': 'Medewerkers van SeeBuyGet vragen naar je lading voor {dest}. Open hem om hem af te leveren, of meld met één tik wanneer hij komt.',
  'caseReach.record.title': 'Leg de aflevering van {code} vast',
  'caseReach.record.body': 'Je hebt medewerkers van SeeBuyGet verteld dat hij is afgeleverd bij {dest}. Open hem en leg de aflevering daar vast: tot die tijd blijft hij voor de verzender onderweg.',
  'refuse.caseReach.askedAMomentAgo': 'De chauffeur is vanuit deze zaak minder dan {minutes} minuten geleden gevraagd: bel, of vraag het later opnieuw',
  'refuse.caseReach.theCaseIsClosed': 'Deze zaak is gesloten: een nummer zoek je op voor een zaak die nog open is',
  'refuse.caseReach.nobodyOfThatKind': 'Zo iemand is er niet bij deze zaak',
  'refuse.caseReach.notALateLoad': 'Dit is voor een lading die met een chauffeur onderweg is en nog niet is aangekomen',
  'refuse.caseReach.namedSignIn': 'Log in met je eigen naam om een nummer op te zoeken: het opzoeken wordt bewaard met wie het vroeg',
};
