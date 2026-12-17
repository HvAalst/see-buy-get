/**
 * 2026-12-17 — "WHAT DOES IT COST?" ON THE FRONT PAGE: its own words (the owner: "Build 1 to 5 now"; proposal 1, the price
 * in two taps, and 3, in the visitor's money). The block is drawn only once the network has priced towns, and its code is
 * fetched after the first screen (PriceQuote.tsx adds these as its file loads), so a visitor on an empty network, or one
 * who never scrolls, downloads none of it. Their translations are in words/<locale>/front.ts, fetched with the rest of the
 * front page's when a language is chosen. Not `as const`: values are typed `string`, so a translation may differ.
 */
export const enQuote = {
  'front.quote.title': 'What does it cost?',
  'front.quote.lede': 'Two towns and a size: the price shows at once, with no account.',
  'front.quote.country': 'Country',
  'front.quote.from': 'From',
  'front.quote.to': 'To',
  'front.quote.size': 'Size',
  'front.quote.sizes': 'Small fits in one hand, medium is a shoebox, large needs both arms. Heavier goods are priced in the Send app.',
  // The lowest price between the two towns' shops: "from", as the town pages say it. The marked part is drawn large.
  'front.quote.price': 'From *{price}*',
  'front.quote.counter': 'The price you pay at the counter ({currency}): the lowest between the shops of the two towns. The Send app shows the exact price for your two shops before you send.',
  'front.quote.send': 'Choose your shops and send',
  'front.quote.all': 'Every price from {town}',
};
