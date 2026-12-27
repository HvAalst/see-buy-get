import type { EN_FIGURES } from '../en/figures';

export const SW_FIGURES: Record<keyof typeof EN_FIGURES, string> = {
  'refuse.figures.nameLength': 'Ipe takwimu jina la herufi 3 hadi 80',
  'refuse.figures.notAFact': 'Takwimu haiwezi kujengwa kutoka {wanted}: SeeBuyGet haihifadhi taarifa hiyo. Ombi lako limehifadhiwa, ili wafanyakazi walione',
  'refuse.figures.partWrong': 'Angalia {field}: takwimu haiwezi kujengwa kutoka hapo',
  'refuse.figures.noSuchFigure': 'Hakuna takwimu kama hiyo',
  'refuse.figures.builtInFixed': 'Takwimu iliyojengwa ndani haiwezi kubadilishwa wala kuondolewa kwenye matumizi',
  'refuse.figures.nothingWaits': 'Hakuna chochote kuhusu takwimu hii kinachomsubiri mtu wa pili',
  'refuse.figures.secondPerson': 'Mfanyakazi wa pili ndiye anayeidhinisha hili: uliliomba wewe mwenyewe',
  'refuse.figures.reasonNeeded': 'Sema kwa nini, kwa maneno machache',
  'refuse.figures.notInUse': 'Takwimu inayotumika tu ndiyo inayoweza kuondolewa kwenye matumizi',
  'refuse.figures.alreadyAsked': 'Kuondoa takwimu hii kwenye matumizi tayari kunamsubiri mtu wa pili',
  'refuse.figures.badPeriod': 'Chagua wiki, mwezi, robo mwaka, au siku kutoka tarehe moja hadi nyingine — mwaka mmoja zaidi',
  // 2026-12-27 — a driver's or a shop's own numbers (work-days.controller.ts).
  'refuse.numbers.notYours': 'Takwimu hizi si zako kuziona',
  'refuse.numbers.badPeriod': 'Chagua wiki, mwezi au mwaka ambao tayari umeanza',
};
