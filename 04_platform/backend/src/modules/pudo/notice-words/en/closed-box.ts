/**
 * 2026-12-16 — a box staff closed, going to the hub (../../closed-box.service.ts, E8 `shopDoes: 'to_hub'`): every step on its trail,
 * and every refusal on the way. English; the other languages beside it (../<lang>/closed-box.ts).
 */
export const EN_CLOSED_BOX = {
  'refuse.closedBox.notGoingToAHub': 'Parcel {parcel} is not a closed box on its way to a hub',
  'refuse.closedBox.notAtThisShop': 'Box {parcel} is not at this shop',
  'refuse.closedBox.noneScanned': 'Scan the closed box you hand over',
  'refuse.closedBox.notOurDriver': 'A closed box goes only to a SeeBuyGet driver on shift: scan the pass on their phone',
  'refuse.closedBox.driverNotForHub': 'This driver is not taking a bag to {hub} now: give the box to the driver who is',
  'refuse.closedBox.notForThisHub': 'Box {parcel} goes to {hub}, not here',
  'refuse.closedBox.notWithADriver': 'Box {parcel} was not scanned out to a driver at its shop: the shop scans it out to the driver first',
  'refuse.closedBox.atHubAlready': 'Box {parcel} was taken in here already',
  'refuse.closedBox.notAtHubYet': 'Box {parcel} is not at {hub} yet: record what was done once the hub has taken it in',
  'refuse.closedBox.doneAlready': 'What was done with box {parcel} was recorded already',
  'scanNote.closedBoxForHub': 'the box goes to {hub}: its shop hands it to the next driver for that hub · still its owner’s',
  'scanNote.closedBoxToDriver': 'closed box handed by {shop} to driver {driver}, for {hub}',
  'scanNote.closedBoxAtHub': 'closed box taken in at {hub} · kept for disposal',
  'scanNote.closedBoxDone': 'what was done with the box under the law of {country}: {after} · recorded by SeeBuyGet staff',
} as const;
