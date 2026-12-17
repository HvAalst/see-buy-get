/**
 * 2026-12-17 — "SHOPS NEAR YOU", "WHERE WE ARE" AND A LINE OF ACTIVITY ON THE FRONT PAGE: their own words (the owner: "Build 1 to
 * 5 now"; proposals 2, 4 and 5). The block is drawn only once the network has a trading shop, and its code is fetched after the
 * first screen (FrontNear.tsx adds these as its file loads), so a visitor on an empty network downloads none of it. Their
 * translations are in words/<locale>/front.ts, fetched with the rest of the front page's when a language is chosen. Not
 * `as const`: values are typed `string`, so a translation may differ.
 */
export const enNear = {
  'front.near.title': 'Shops near you',
  'front.near.lede': 'The nearest shops that take parcels: open now or when they open, and the way there.',
  'front.near.here': 'Use my location',
  // Said while the phone is asked: the page never guesses a position, it waits for the phone's answer.
  'front.near.asking': 'Asking your phone where you are…',
  'front.near.hereNone': 'Your phone did not say where you are. Choose a town instead.',
  'front.near.noneNear': 'No shop within {km} km of you yet. Choose a town instead.',
  'front.near.unreachable': 'The shops could not be read just now. Try again in a moment.',
  'front.near.fromHere': 'Nearest to where you are',
  'front.near.town': 'Town',
  'front.near.openUntil': 'Open now, until {time}',
  'front.near.open': 'Open now',
  'front.near.closed': 'Closed now',
  'front.near.opensToday': 'Closed now, opens at {time}',
  'front.near.opensOn': 'Closed now, opens {day} at {time}',
  'front.near.today': 'Today {from} to {to}',
  'front.near.todayHours': 'Today {hours}',
  'front.near.notToday': 'Not open today',
  'front.near.away': '{km} km away',
  'front.near.directions': 'Directions',
  'front.near.send': 'Send from a shop',
  'front.near.all': 'All {n, plural, one {# shop} other {# shops}} in {town}',

  'front.where.title': 'Where we are',
  'front.where.lede': 'Every town with a shop taking parcels today. Each town has a page with its shops and its prices.',
  'front.where.shops': '{n, plural, one {# shop} other {# shops}}',
  'front.where.week': '{n, plural, one {# parcel} other {# parcels}} collected this week',
  'front.where.activity': 'This week',
  'front.where.activityLine': '{n, plural, one {# parcel} other {# parcels}} collected in {town} this week',
  // Small-count suppression, said where the figures are: why a town may have none.
  'front.where.weekNote': 'Parcels collected in the last seven days. A town’s figure is shown only from {min, plural, one {# parcel} other {# parcels}} up, so no single shop or parcel can be picked out.',
};
