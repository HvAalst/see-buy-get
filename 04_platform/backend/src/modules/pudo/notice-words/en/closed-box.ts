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
  // 2026-12-16 — the bells of a closed box: the driver collecting a bag where one waits, the hub it is on its way to; and a shift not ended with one aboard,
  'closedBox.driver.title': 'A closed box to take to {hub}',
  'closedBox.driver.body': '{shop} has closed box {parcel} for {hub}, where you are taking a bag. Ask for it when you collect the bag: the shop scans your pass to hand it to you.',
  'closedBox.hub.title': '{count, plural, one {A closed box is on its way to you} other {# closed boxes are on their way to you}}',
  'closedBox.hub.body': '{driver} has {parcels} from {shop}, closed by SeeBuyGet staff. Scan each in from the driver under “Closed boxes” on Drop a bag, and keep it apart from the sort.',
  'refuse.closedBox.endShiftWithBox': '{count, plural, one {You still carry closed box {parcels} for {hub}. Take it there and have it scanned in before you end your shift.} other {You still carry # closed boxes ({parcels}) for {hub}. Take them there and have them scanned in before you end your shift.}}',
} as const;
