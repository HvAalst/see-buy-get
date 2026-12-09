/**
 * 2026-12-09 — a shop or a hub stopped by SeeBuyGet staff (the owner's S3; ../../site-stop.ts): the refusals, the bell notices the
 * place reads, and the notice the holder of a bag reads when its hub takes no new bags (never why). English; the other languages
 * beside it (../<lang>/site-stop.ts).
 */
export const EN_SITE_STOP = {
  'refuse.siteStop.namedStaff': 'This needs your own staff sign-in — the shared operator key cannot say who is at the keyboard, and the place’s staff history keeps who did it',
  'refuse.siteStop.stopNeedsWhy': 'Say why this place is stopped: it is shown your words',
  'refuse.siteStop.workAgainNeedsWhy': 'Say why this place may work again: it is shown your words',
  'refuse.siteStop.alreadyStopped': '{name} is stopped already',
  'refuse.siteStop.notStopped': '{name} is not stopped: there is nothing to lift',
  'refuse.siteStop.stoppedAgainSince': 'This place was stopped again since you read its record, for a reason you have not seen: read it again before you lift the stop',
  'refuse.siteStop.shopNotWorkingYet': '{shop} is not working on the network yet: there is nothing to stop',
  'refuse.siteStop.hubNotWorkingYet': '{hub} is not approved on the network yet: there is nothing to stop',
  'refuse.siteStop.shopStoppedHere': 'SeeBuyGet staff stopped this shop from taking new parcels in. They wrote: “{reason}” Parcels on your shelf are still handed out and collected, and a parcel booked to be handed in here is still taken in.',
  'refuse.siteStop.counterHubStopped': 'SeeBuyGet staff stopped {hub}, and its counter with it: no new parcel is taken in here. They wrote: “{reason}” Parcels on the shelf are still handed out and collected.',
  'refuse.siteStop.hubNoNewBag': 'SeeBuyGet staff stopped {hub} from taking new bags, so bag {code} cannot be left here: it was not on its way here. They wrote: “{reason}” Bags already on their way here are still received.',
  'refuse.siteStop.hubNotTaking': '{hub} is not taking new parcels for now. Choose another hub.',
  'mdp.bagWaitsStopped.title': 'Bag {code} waits: no hub can take it now',
  'mdp.bagWaitsStopped.body': '{hub} is not taking new bags for now, and no other hub for {where} can take bag {code} either. Keep it where it is: it is offered to drivers again by itself when a hub can take it, and you are told then.',
  'mdp.bagGoesStraight.title': 'Bag {code} goes straight to {shop}',
  'mdp.bagGoesStraight.body': '{hub} is not taking new bags for now, so bag {code} goes straight to {shop}, the shop all its parcels are for, and is offered to drivers again.',
  'refuse.siteStop.zoneHubNotTaking': '{shop} receives its parcels through a hub that is not taking new parcels now, and no other way reaches it: choose another shop in {zone}, or book again later.',
  'siteStop.shopStopped.title': 'SeeBuyGet staff stopped your shop from taking new parcels',
  'siteStop.shopStopped.body': 'Staff wrote: “{reason}” Parcels on your shelf are still handed out and collected by drivers, and a parcel booked to be handed in here is still taken in. No new parcel is taken in, and no new booking names your shop, until staff let it work again. To answer, write to SeeBuyGet from the help.',
  'siteStop.hubStopped.title': 'SeeBuyGet staff stopped your hub from taking new bags',
  'siteStop.hubStopped.body': 'Staff wrote: “{reason}” The bags on your floor are still sorted and go out, and a bag a driver already took for you is still brought. No new bag is sent to you, and no new booking goes through you, until staff let your hub work again. To answer, write to SeeBuyGet from the help.',
  'siteStop.shopWorksAgain.title': 'Your shop can take new parcels again',
  'siteStop.hubWorksAgain.title': 'Your hub can take new bags again',
  'siteStop.worksAgain.body': 'SeeBuyGet staff lifted the stop. They wrote: “{reason}”',
} as const;
