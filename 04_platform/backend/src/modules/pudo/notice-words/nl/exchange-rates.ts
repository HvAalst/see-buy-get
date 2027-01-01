import type { EN_EXCHANGE_RATES } from '../en/exchange-rates';

export const NL_EXCHANGE_RATES: Record<keyof typeof EN_EXCHANGE_RATES, string> = {
  'staffNotice.screen.fxrates': 'Wisselkoersen',
  // 2026-12-31 — a price card waiting for a second person (../../price-card.service.ts).
  'staffNotice.screen.zoneprices': 'Prijzen',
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
  // 2027-01-01 — the steps for a rate by hand: as its source writes it, its last day, and what became of it.
  'refuse.fxRates.quoted': 'Geef de koers zoals de bron hem schrijft, met {currency} aan de ene kant en een andere munt aan de andere',
  'refuse.fxRates.noRateFor': 'Er is hier nog geen koers voor {currency}, dus deze kan er niet uit worden berekend. Geef hem tegen de Amerikaanse dollar',
  'refuse.fxRates.link': 'Een link begint met https:// en noemt een site',
  'refuse.fxRates.until': 'De laatste dag is vandaag of later, en niet meer dan een jaar vanaf nu',
  'refuse.fxRates.untilPast': 'De laatste dag van deze koers is voorbijgegaan terwijl hij wachtte. Wijs hem af, en laat een nieuwe aanvragen',
  'refuse.fxRates.changed': 'Terwijl je keek is een andere koers voor {currency} aangevraagd. Lees hem, en beslis over die',
  'staffNotice.rateUsed.title': 'De koers voor {currency} die je vroeg, is in gebruik',
  'staffNotice.rateUsed.body': 'Een collega keurde hem goed. Open hem om te zien wie, en tot wanneer hij wordt gebruikt.',
  'staffNotice.rateDeclined.title': 'De koers voor {currency} die je vroeg, wordt niet gebruikt',
  'staffNotice.rateDeclined.body': 'Een collega wees hem af en schreef waarom. De koers in gebruik blijft zoals hij was.',
  'refuse.fxRates.noSuchCurrency': 'De munt {currency} bestaat hier niet',
  'staffNotice.screen.connections': 'Koppelingen',
  'staffNotice.copies.unset.title': 'Onze gegevens worden niet elke nacht bewaard',
  'staffNotice.copies.unset.body': 'Er staat alleen een kopie op de schijf van de server zelf. “Koppelingen” zegt welke instellingen nog ontbreken.',
  'staffNotice.copies.missed.title': 'Vannacht is er geen kopie van onze gegevens gemaakt',
  'staffNotice.copies.missed.body': 'Elk uur wordt het opnieuw geprobeerd. “Koppelingen” zegt waarom het niet lukte, en met één tik daar maak je nu een kopie.',
  'staffNotice.copies.broken.title': 'De kopie van onze gegevens kon niet worden teruggezet',
  'staffNotice.copies.broken.body': 'Elke week wordt de nieuwste kopie als proef in een lege database teruggezet, en deze keer lukte dat niet. “Koppelingen” zegt waarom. De echte gegevens blijven daarbij ongemoeid.',
};
