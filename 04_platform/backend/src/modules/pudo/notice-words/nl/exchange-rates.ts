import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const NL_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Wisselkoersen',
  // 2026-12-27 — app health (../../use-health.service.ts): the screen's name, and the notice to a country's administrators.
  'staffNotice.screen.apphealth': 'Hoe onze apps lopen',
  'staffNotice.appHealth.title': 'Onze apps lopen minder goed dan eerst: {count}',
  'staffNotice.appHealth.body': 'In {country} {count, plural, one {gaat # ding} other {gaan # dingen}} in onze apps minder goed dan eerst. “Hoe onze apps lopen” zegt wat, in welke app, en met welke versie het begon.',
  'refuse.fxRates.notARate': 'Geef aan hoeveel van de munt je voor één Amerikaanse dollar krijgt: een getal boven nul',
  'refuse.fxRates.reasonNeeded': 'Zeg in een paar woorden waarom de dagkoers niet voldoet',
  'refuse.fxRates.alreadyWaits': 'Er wacht al een koers voor {currency} op een tweede persoon',
  'refuse.fxRates.nothingWaits': 'Er wacht geen koers voor {currency} op een tweede persoon',
  'refuse.fxRates.secondPerson': 'Een tweede medewerker keurt deze koers goed: je hebt hem zelf gevraagd',
  'refuse.fxRates.notByHand': 'De koers voor {currency} is niet met de hand ingesteld',
  'refuse.fxRates.noDaily': 'Er is geen recente dagkoers voor {currency} om naar terug te gaan',
  'refuse.fxRates.dailyUnsure': 'De twee bronnen zijn het vandaag niet eens over {currency}, dus de met de hand ingestelde koers blijft',
  'refuse.fxRates.theMeasure': 'Elke koers wordt gerekend tegen {currency}, dus die van {currency} zelf kan niet worden gewijzigd',
  'refuse.fxRates.noSuchCurrency': 'De munt {currency} bestaat hier niet',
};
