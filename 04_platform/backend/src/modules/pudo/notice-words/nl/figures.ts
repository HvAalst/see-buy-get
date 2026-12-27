import type { EN_FIGURES } from '../en/figures';

export const NL_FIGURES: Record<keyof typeof EN_FIGURES, string> = {
  'refuse.figures.nameLength': 'Geef het cijfer een naam van 3 tot 80 tekens',
  'refuse.figures.notAFact': 'Een cijfer kan niet worden gemaakt uit {wanted}: SeeBuyGet houdt dat gegeven niet bij. Je wens wordt bewaard, zodat medewerkers hem zien',
  'refuse.figures.partWrong': 'Controleer {field}: daaruit kan geen cijfer worden gemaakt',
  'refuse.figures.noSuchFigure': 'Dat cijfer bestaat niet',
  'refuse.figures.builtInFixed': 'Een ingebouwd cijfer kan niet worden gewijzigd of uit gebruik genomen',
  'refuse.figures.nothingWaits': 'Bij dit cijfer wacht niets op een tweede persoon',
  'refuse.figures.secondPerson': 'Een tweede medewerker keurt dit goed: je hebt het zelf gevraagd',
  'refuse.figures.reasonNeeded': 'Zeg in een paar woorden waarom',
  'refuse.figures.notInUse': 'Alleen een cijfer dat in gebruik is, kan uit gebruik worden genomen',
  'refuse.figures.alreadyAsked': 'Dit cijfer uit gebruik nemen wacht al op een tweede persoon',
  'refuse.figures.badPeriod': 'Kies een week, een maand, een kwartaal of dagen van de ene datum tot de andere — hoogstens een jaar',
  // 2026-12-27 — a driver's or a shop's own numbers (work-days.controller.ts).
  'refuse.numbers.notYours': 'Je mag deze cijfers niet bekijken',
  'refuse.numbers.badPeriod': 'Kies een week, een maand of een jaar dat al begonnen is',
};
