import type { FigurePeriodKind } from './figures';

/**
 * 2026-12-27 — QUESTIONS WITH THE FIGURE THAT ANSWERS THEM, in the languages our staff write: what any AI is tried on before it is switched on for
 * the console, and again after it, its brief (figure-ask.ts) or the figures change: `npm run figure-asks`. Asked on Wednesday 16 December 2026.
 */
export interface FigureExample {
  asks: string;
  figure?: string;
  /** The first day of the period meant, where the question names one. */
  from?: string;
  kind?: FigurePeriodKind;
  /** No figure of the list: one is to be written out, or it is something we do not count. */
  else?: 'new_figure' | 'not_counted';
}
export const EXAMPLES_ASKED_AT = Date.parse('2026-12-16T09:00:00Z');
export const FIGURE_EXAMPLES: readonly FigureExample[] = [
  { asks: 'How many deliveries did we do in Kenya in November?', figure: 'deliveries-by-country', kind: 'month', from: '2026-11-01' },
  { asks: 'What part of the parcels in capitals goes by bike?', figure: 'bike-share-capital' },
  { asks: 'Are we on time in Nakuru?', figure: 'on-time-by-city' },
  { asks: 'which shops were busiest last week', figure: 'busiest-places', kind: 'week', from: '2026-12-06' },
  { asks: 'How long do parcels stand on the shelf in Kampala?', figure: 'shelf-hours-by-city' },
  { asks: 'How much did we earn per country this quarter?', figure: 'fee-by-country', kind: 'quarter', from: '2026-10-01' },
  { asks: 'How many parcels are never collected?', figure: 'not-collected-share' },
  { asks: 'Hoeveel procent van de pakketten gaat over de grens?', figure: 'cross-border-share' },
  { asks: 'Hoeveel kilo is er vorige maand in Rotterdam bezorgd?', figure: 'kg-by-city', kind: 'month', from: '2026-11-01' },
  { asks: 'Worden pakketten vaker aan de deur bezorgd of bij een winkel opgehaald?', figure: 'door-or-shop' },
  { asks: 'Vifurushi vingapi vilifika kwa wakati Mombasa?', figure: 'on-time-by-city' },
  { asks: 'Combien de temps met un colis pour arriver ?', figure: 'trip-hours-by-week' },
  { asks: 'Колко пратки са доставени в България през ноември?', figure: 'deliveries-by-country', kind: 'month', from: '2026-11-01' },
  { asks: 'كم دفعنا للمتاجر مقابل حفظ الطرود؟', figure: 'holding-by-us' },
  { asks: 'በመዲናዎች በየትኛው ተሽከርካሪ ነው የሚደርሰው?', figure: 'vehicle-share-capital' },
  { asks: 'How many kilograms went by truck, per week?', else: 'new_figure' },
  { asks: 'Average hours on the shelf at hubs against shops', else: 'new_figure' },
  { asks: 'How much diesel did our drivers use?', else: 'not_counted' },
  { asks: 'Which driver is the slowest?', else: 'not_counted' },
  { asks: 'What is the weather in Nairobi tomorrow?', else: 'not_counted' },
];
