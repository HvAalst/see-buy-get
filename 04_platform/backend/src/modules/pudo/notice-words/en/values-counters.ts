/**
 * 2026-11-29 — words our code once handed into the phrases of hubs and shops at their counters as English (the owner: "fix the remaining weaknesses as
 * recommended"): each said in the reader's language now, its English word for word as before. The other languages beside it
 * (../<lang>/values-counters.ts).
 */
export const EN_VALUES_COUNTERS = {
  // A place on a shop’s shelf: its colour and row, and beside them the column’s letter with the row (shelf-slot.ts).
  'shelf.slot': '{colour}-{row} · {place}',
  'shelf.colour.red': 'Red',
  'shelf.colour.orange': 'Orange',
  'shelf.colour.amber': 'Amber',
  'shelf.colour.green': 'Green',
  'shelf.colour.teal': 'Teal',
  'shelf.colour.blue': 'Blue',
  'shelf.colour.indigo': 'Indigo',
  'shelf.colour.violet': 'Violet',
  'shelf.colour.pink': 'Pink',
  'shelf.colour.brown': 'Brown',
  'refuse.mdp.capability.hazmat': 'hazmat',
  'refuse.mdp.capability.coldChain': 'coldChain',
  'refuse.mdp.capability.carriesBulk': 'carriesBulk',
  'refuse.mdp.capability.allowsFragile': 'allowsFragile',
  'refuse.parcel.customsOutcome.held': 'held',
  'refuse.parcel.customsOutcome.released': 'released',
  'refuse.parcel.anEarlierDay': 'an earlier day',
  'refuse.parcel.customsWhy.held': 'held by customs until {amount} {currency} is paid (customs reference {reference})',
  'refuse.parcel.customsWhy.undecided': 'customs has not decided on it yet',
  'refuse.parcel.shopFullNear': '{shopName} has no place left for a new parcel right now. Shops near it with room: {shops}.',
  'refuse.parcel.shopFullNone': '{shopName} has no place left for a new parcel right now. No shop near it has room either right now — try again later.',
  'refuse.parcel.shopFullNearOne': '{shopName} ({km} km)',
} as const;
