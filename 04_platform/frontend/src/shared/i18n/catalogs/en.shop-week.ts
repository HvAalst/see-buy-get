/**
 * 2026-12-17 — A SHOP'S WHOLE WEEK OF OPENING HOURS, wherever the public reads one shop (shared/ui/ShopWeek.tsx; the owner: "Fix the
 * opening hours"): the Send app's shop sheet, the front page's "Shops near you", a town's page and a shop's own page. Carried by the
 * part that draws it (it adds these as its file loads), never in the front page's first download. Day names, times and dates come
 * from the browser in the reader's language (shared/shopWeek.ts): only these words are ours. Their translations are in
 * words/<locale>/shop-week.ts. Not `as const`: values are typed `string`, so a translation may differ.
 */
export const enShopWeek = {
  'shopWeek.title': 'Opening hours',
  // Beside today's day name, in words: today is never marked by a colour alone.
  'shopWeek.today': 'Today',
  'shopWeek.closed': 'Closed',
  // A day of the coming week that falls in a closure the shop planned, in place of its usual hours.
  'shopWeek.closedOn': 'Closed on {date}',
  // The shop's own clock, named only to a reader on another (e.g. "East Africa Time", from the browser).
  'shopWeek.clock': 'Times in {clock}',
  // A closure the shop planned within a fortnight, by its dates ("24–26 December", from the browser).
  'shopWeek.closedDays': 'Closed {days}',
  // A period that closes after midnight, on the day it opens ("18:00 – 02:00 the next day"): the times from the browser.
  'shopWeek.nextDay': '{from} – {to} the next day',
};
