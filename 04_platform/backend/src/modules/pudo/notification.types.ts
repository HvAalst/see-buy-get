/**
 * The notification layer — the data shapes shared by the push spine (N1) and, later, the event
 * dispatcher + in-app inbox (N2/N3). Kept dependency-free (no Nest, no services) so both the sender
 * implementations and the service can import it without a cycle.
 *
 * The apps are PWAs: a notification is not only a mail or an in-app toast — it is a REAL Web Push
 * message that the browser's service worker paints on the device's lock/start screen even when the
 * app is closed. That path needs (a) the browser's PushSubscription (endpoint + keys) captured per
 * device, and (b) a VAPID-signed, payload-encrypted POST to the push service. This file models the
 * former; `push-sender.ts` is the seam for the latter.
 */
import type { NoticeLang, SaidNotice } from './notice-words/say';

/** The raw browser PushSubscription, exactly as `pushManager.subscribe(...).toJSON()` yields it. */
export interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/**
 * One subscribed device, durably stored. `ownerDid` is the token's acting DID (a person's personDid
 * for a consumer, the entity DID for an agent/driver/…); `role` is captured so the dispatcher can
 * fan a payload out by role without a second lookup. A person may hold several (phone + tablet), so
 * the store is keyed by `${ownerDid}:${endpointHash}`, never by owner alone.
 */
export interface PushSubscriptionRecord {
  ownerDid: string;
  role: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
  lastSeenAt?: string;
  /** 2026-11-26 — the language its app had when it turned notifications on, or last opened: what it is pushed in. */
  lang?: NoticeLang;
  /**
   * 2026-11-27 — the country whose review of that language its app reads its words in (the x-sbg-words-country header): the
   * country's own words for a notice's phrases are laid over version 1 when it is pushed.
   */
  wordsCountry?: string;
  /**
   * 2026-12-02 — WHOSE DEVICE IT IS, where the owner is a business: the person who turned notifications on with the
   * business's sign-in. The inbox is the business's; the phone is theirs. It is pushed to only while they are in the
   * business, and it goes when they are taken out or leave. Absent for a person's own sign-in, whose owner is them.
   */
  personDid?: string;
}

/** The closed vocabulary of what we push. The spine (N1) fires `test`; N2/N3 add the rest;
 *  `intake_expected` (a parcel minted → its drop-off PUDO should expect it) is the genesis rule. */
export const NOTIFICATION_KINDS = [
  /** 2026-11-24 — a load's UIT (Romania) or UTN (Bulgaria) runs out within a day, or ran out. */
  'fiscal_code_expiring',
  /** A consignment note is a month from the end of its retention window; export it while it is here. */
  'note_expiring',
  'test',
  'parcel_ready',
  // 2026-11-15 — a parcel on the road to its shop: its receiver told once (plan R1). 2026-12-13 — its sender too, once it leaves.
  'parcel_on_way',
  // 2026-12-13 — a parcel taken in at a shop: its sender told once, the shop and the code (proof of hand-in).
  'parcel_taken_in',
  'parcel_refused',
  // 2026-12-13 — a shop's bag on a driver's vehicle: the shop told, for its own record of what left.
  'bag_left',
  // 2026-12-13 — loose parcels a shop handed to a driver of ours: the driver asked to confirm them; a short answer told the shop.
  'handed_loose',
  'handover_short',
  // 2026-11-19 — a parcel abroad at customs: released, held with what to pay and to whom, paid, or not paid in time (step 3).
  'parcel_customs',
  // 2026-11-15 — a load is coming to its named receiver: the delivery code is on it in their Send app (plan R2).
  'load_code',
  /** 2026-11-05 — a store's order collected: its receiver is asked, once, what was right and what was not (two taps). */
  'store_rate',
  'load_nearby',
  'load_assigned',
  'load_instructions',
  'load_cancelled',
  'freight_problem',
  'claim_decided',
  /** Their country was lowered: what stops for them there from today, and what does not (CountryNoticeService). */
  'country_changed',
  /** 2026-10-25 — a new version of the terms of use, the data notice or the cookie statement: what changed, and whether
   *  they will be asked to agree to it (DocumentNoticeService). */
  'terms_updated',
  /** Round 39 — where they work was rated for a threat in the risk register: what a high rating asks of them from now. */
  'risk_rated',
  /** 2026-11-21 — a plate claimed: its owner asked whether they sold the vehicle; the asker told how it ended. */
  'plate_claim',
  /**
   * A DRIVER'S HOURS, said by the clock: an hour before the shift limit, at the limit, and — to somebody who asked —
   * when their rest is over. The fleet's office hears the limit being passed too. Until this, everything about the
   * limit waited to be asked: a driver at the wheel found out by being refused a load.
   */
  'shift_hours',
  'papers_due',
  'papers_lapsed',
  /** A business found the fleet in the logistics directory and asks it for a carriage contract (2026-10-30). */
  'contract_asked',
  /** The haulier recorded a contract with the business that asked: the business accepts or declines it in its app. */
  'contract_offered',
  /** 2026-12-28 — the carrier a business invited with a link signed its fleet up, and later: our staff let it work. */
  'carrier_invite_used',
  'carrier_invite_ready',
  /** Somebody who drove to a container yard said what they found there: the yard reads it and may answer (2026-12-02). */
  'yard_account',
  /** …and the yard said again that it holds empties: whoever gave the account is told (2026-12-02). */
  'yard_answered',
  /** A haulier announced a visit to a yard, or called one off: the yard reads it (2026-12-02). */
  'yard_arrival',
  /** …and the yard accepted or declined it: the haulier is told (2026-12-02). */
  'yard_arrival_answered',
  /** The business accepted or declined the contract its haulier offered. */
  'contract_answered',
  /** A renewed licence the driver sent was recorded, or refused with a reason they can act on. */
  'papers_checked',
  /** One of a fleet's drivers sent their renewed licence: the office is the one who has to read it. */
  'papers_sent',
  'bus_inbound',
  'intake_expected',
  'bag_ready_to_close',
  /**
   * 2026-11-02 — A HUB'S SPACE (the owner: "shouldn't a hub also declare its space?"): to whoever holds a bag, that it waits
   * for room at the hub it goes to, and that it goes on when there is room; to a hub, that today's sorting is full.
   */
  'hub_space',
  /**
   * 2026-12-08 — a bag checked in at a hub parcel by parcel (hub plan part 4, D4) found a parcel short or one extra: to the shop
   * or hub that closed the bag, there and then, by number. Reported, never judged (L82).
   */
  'bag_check_in',
  /**
   * 2026-12-08 — OUT ON TIME (hub plan part 5): to a hub, half an hour before a cut-off, to close the bags for that stop; and at
   * it, a bag that leaves only on a coded seal and so was not sent by itself.
   */
  'hub_cut_off',
  /** 2026-12-08 — a load-out list made at a hub (hub plan part 5): to the driver who took the bags, to confirm on their phone. */
  'load_out',
  /** 2026-11-12 — A HUB'S FEES ABOVE ITS COUNTRY'S CEILING (the owner's D3): to the hub, that staff approved them, or did not and why. */
  'hub_fees',
  /** 2026-11-12 — A SAVED TRIP (the owner: "much like an alarm"): before a run, the loads on the way; the evening before a morning run. */
  'trip',
  /** 2026-12-30 — SOLD IN A CHAT: to the seller, about an order of theirs; and that a buyer says they paid, to answer now (sale.service.ts). */
  'sale_order',
  'sale_paid',
  /** 2026-11-05 — PRE-DROP-OFF: to whoever booked a parcel, the time left on the place held for it at its drop-off shop. */
  'drop_off_hold',
  /** 2026-11-05 — to a shop, that bookings are going elsewhere because its shelf has no place left: make room. */
  'shelf_full',
  /**
   * 2026-12-14 — to a shop, about a parcel on its shelf nobody collects: past its free days, given up by its receiver, on the
   * staff list for want of an answer, or closed by staff. Each opens the parcel in one tap.
   */
  'shelf_uncollected',
  /**
   * 2026-12-15 — to a store, that a parcel of its nobody collects is offered back to it (E7: return offers to stores, switched on
   * per country): what the journey home and the shelf cost, and until when it may say yes. Opens its Orders, where it answers.
   */
  'return_offered',
  /** 2026-11-06 — to a shop, that its corner for closed bags has just filled: the next closed bag stands where it works. */
  'bag_room',
  /** 2026-11-15 — to a store's owner: their developer made a live key, or changed or removed where order updates go. */
  'store_connection',
  /**
   * 2026-12-15 — A RETURN A BUYER ASKS FOR (buyer-return.service.ts): to the store, a buyer asked (`return_asked`); to the buyer,
   * the store's answer, and their return taken in at a shop (`return_answered`).
   */
  'return_asked',
  'return_answered',
  /** 2026-11-16 — an email sent on somebody's behalf came back: a load's poster (the receiver's code), a store (its buyer). */
  'mail_bounced',
  /** 2026-11-06 — to a hub, the parcels standing there that can no longer be ready in time: sort them first, first in first out. */
  'sort_first',
  /** 2026-11-06 — to a parcel's people told it was held up, that it is on the road again. */
  'parcel_moving',
  /** 2026-11-06 — its pickup shop closed: choose one of the shops the driver with it can take it to; it went to another. */
  'parcel_choose_shop',
  'parcel_shop_changed',
  /** 2026-11-09 — to a buyer whose parcel is on its shelf: the shop closed (its free days stop running); it is open again. */
  'parcel_shop_closed',
  'parcel_shop_open',
  /** 2026-11-06 — to a shop: a driver found its door shut. */
  'shop_found_shut',
  /** 2026-11-09 — to a shop or a hub: SeeBuyGet gave its place a GS1 location number (GLN), or a new one after it moved. */
  'place_gln',
  /** 2026-11-05 — parcels taken on ahead: to the shop, who takes them; to the driver, that the bag is theirs (or went to everyone). */
  'pickup_ahead',
  /** 2026-12-16 — a closed box (E8): to a driver, one waits where they collect a bag for its hub; to a hub, one is on its way to it. */
  'closed_box',
  /** 2026-12-17 — to a bag's next shop or hub: its driver ended the shift with it still aboard, and why (E13). */
  'bag_left_aboard',
  'message',
  /**
   * Joining stopped short, and the applicant is the one who can finish it.
   *
   * A shop that registers and sends no documents sits in DRAFT for ever. The console could see it — a
   * chase list names the missing papers — and the shop itself was told nothing at all, so the one party
   * who could act was the only party kept in the dark. Both halves of onboarding now speak: what is
   * still needed, and what a rejection decided and why.
   */
  /**
   * A BOX IS DUE BACK, and this is the notification the detention story turns on.
   *
   * The charge arrives on an invoice weeks later, by which time nothing can be done about it. Both the
   * agent who booked the box and the importer who pays are told before the date, in days rather than in
   * money — what it costs is between them and the line.
   */
  'box_due',
  'signup_incomplete',
  'signup_rejected',
  /**
   * A PAYMENT THE SHOP MADE WAS CONFIRMED — or came back.
   *
   * Since money coming in stopped resting on the payer's word, a shop pays at a kiosk and then waits: the
   * confirmation arrives on a provider's callback minutes later, and until this existed the only way to
   * learn of it was to reopen the app and press "Check again". A shopkeeper standing at a counter, unable
   * to scan, refreshing a screen, is the worst moment this network has to offer.
   *
   * One kind for both directions. The title says which, exactly as `papers_checked` covers a licence that
   * was recorded and one that was refused: what a reader wants is the outcome, not a taxonomy.
   */
  'money_in',
  /**
   * 2026-11-26 — a partner's money, told in its own bell (the Partner app): what a company of ours owes it for a week, that it was
   * paid, and payouts waiting because its account is short.
   */
  'partner_money',
  /**
   * GOODS A SHIPPER SENT REACHED THE OTHER END.
   *
   * Its own kind rather than folded into `freight_problem`, because it is the only message in this list
   * that is unambiguously good news — and because until F3's ending existed there was nothing to send:
   * a run went departed and simply stopped, so the last thing a shipper ever heard about their load was
   * that they had booked it.
   */
  'freight_delivered',
  /**
   * Space on a fleet's run was bought. The event had been published since F3 under a comment promising
   * "the fleet office learns its space went" — and nothing listened, so the office learned nothing.
   */
  'space_sold',
  /** A shipper opened a claim on a load. The carrier is the one who has to answer it, so the carrier is told. */
  'claim_opened',
  /** The carrier answered a claim. The shipper who raised it is the one waiting to hear. */
  'claim_answered',
  /**
   * Somebody joined or left a fleet's roster: a driver took the fleet's offer, said no to it, left for another
   * fleet, or the fleet took them off. Whoever did not do it is told — a fleet learns it from us rather than from
   * an empty seat, and a driver taken off learns it, and why, from us rather than from a refused shift.
   */
  'roster_changed',
  /** The fleet office put a vehicle on this driver's list for today. Theirs to start, with their PIN. */
  'vehicle_today',
  /**
   * P4 — orders moved between a fleet and its partners: a partner is offered a batch, or the offer is taken back; the
   * fleet that offered hears that one was taken, that nobody took it, or that a partner gave it back and why. Whoever
   * did not do it is told — an order changing hands is two offices planning on the same thing.
   */
  'order_handed_on',
  'order_split',
  /**
   * The carrier's plan for the day has an order outside the window its shipper asked for — or, after that was said,
   * inside it again. Said to the shipper when the plan is accepted: the day before is when it can still ring the
   * door, or the carrier.
   */
  'order_window',
  /**
   * The carrier's accepted plan for the day leaves an order on no vehicle. The user, 2026-10-06: "It's commonly a
   * phonecall away, but he needs at least a notification." Said once per day and reason; that it is on a vehicle
   * after all is said as an `order_window` notice, with about when.
   */
  'order_left_out',
  /**
   * A load is running late, on its carrier's own clock: the hour its plan had it at the door has passed, or the whole
   * day it was ordered for. Nothing happens when a load does not arrive, so a sweep says it — once for the hour, and
   * once more for the day.
   */
  'order_late',
  /**
   * A parcel is running late: past the time it was promised to be ready, and still on its way. Said once, to the
   * receiver and to a person who sent it; a store hears on its webhook.
   */
  'parcel_late',
  /**
   * Declared lost by staff after a search, or found again (the user, 2026-10-18). To the receiver and to a person who
   * sent it, in the app — never a text; a store hears on its webhook. Lost says the damage claim report is theirs.
   */
  'parcel_lost',
  'parcel_found',
  /**
   * A person's parcel withdrawn by staff at a hub (the user, 2026-10-27: "Back to its shop, sender pays"): to its sender, that
   * it comes back to the shop they handed it in at and what they pay there in cash; to its receiver, that it will not come.
   * In the app, never a text.
   */
  'parcel_withdrawn',
  // 2026-11-13 — a parcel weighed later at a hub, unlike what its sender said (site tools, T2).
  'parcel_weight',
  // 2026-11-13 — the poster answered a driver's price with one of its own (unusual loads, U4).
  'freight_counter',
  // 2026-11-13 — a person's load paid first: accepted and being paid, paid, not paid in time, money back (part 3b).
  'load_payment',
  // 2026-11-15 — the driver's pay held after delivery: held, a problem reported, released, decided by the protocol.
  'pay_hold',
  // …and decided by the protocol: to the person who paid and the driver, linked to the page that explains it.
  'pay_decided',
  /**
   * A person's own door, paid first by mobile money (the user, 2026-10-27: "Mobile money first"): paid, a driver bringing it,
   * delivered and what goes back to their number, no driver yet, or the time to pay ran out. In their app, never a text.
   */
  'door_delivery',
  /**
   * A load the poster pays its driver for directly (2026-10-27): to the poster, that the driver (or their fleet's office) says it
   * was paid — or not paid yet; to the driver and the fleet's office, three days after delivery with nothing said, whether it was.
   */
  'freight_paid_direct',
  /**
   * 2026-11-20 — a month's invoice for our fee on payments by Mollie (the payments plan, part 2c): to the carrier it is made out
   * to — the courier, or the fleet. Already paid: Mollie took the fee from the payments. In Settings, under Mollie.
   */
  'fee_invoice',
  /**
   * 2026-12-22 — a month's invoice to a store or a business, for what it bought from the company of ours that settles it:
   * paid from its balance already. In the Store app's Books, or the Business app's Parcels, under Invoices.
   */
  'store_invoice',
  'self_billed_invoice',
  /**
   * 2026-12-23 — the month is ending and the invoice we make for this party would lack its address, or its word on a VAT number
   * (invoice-details.ts): once a month, to the party, opening its details.
   */
  'invoice_details',
  /** A fleet offered this driver a place, or took the offer back. Only the driver can answer it, so only they are told. */
  'fleet_offer',
  /**
   * The driver's fleet put them on a day's roster, or took them off a day they had been told they drive. Said to the
   * driver alone, once per day changed; on the phone a later change to the same day replaces it.
   */
  'driver_roster',
  /**
   * A defect on a vehicle: reported (to its fleet's office — off the road when it is not safe), and decided (to the
   * driver who reported it: fixed, or safe to drive as it is). Nobody else.
   */
  'vehicle_defect',
  /** A fleet's vehicle due for a service soon, or overdue: to its office, once each — never to a driver. */
  'vehicle_service',
  /**
   * 2026-12-03 — a fleet vehicle's dashboard sticker: a driver started a shift on it by the sticker though it was not on
   * their list, or five wrong check codes closed typing its plate. To its office, with what to do if it was not expected:
   * make a new sticker (a photograph of the old one scans like the old one).
   */
  'vehicle_sticker',
  /** 2026-12-03 — five wrong check codes closed typing a bag's number: to whoever holds the bag (hub, shop, store, driver). */
  'bag_sticker',
  /** 2026-12-03 — five wrong codes with a driver's pass gave it a new code: to the driver, and to their fleet's office. */
  'driver_pass',
  /**
   * 2026-12-27 — A LOW RATING, LOOKED AT BY A PERSON (rating-review.service.ts): to the driver that somebody will look, what was decided and
   * why, and that new loads are open again; to their fleet's office a pause and its end. Opens "Your rating", the fleet's drivers for an office.
   */
  'rating_review',
  /**
   * A vehicle broken down on the road: to its fleet's office at once, with where; how it ended, to the driver who was
   * out in it. The shippers of what was aboard are told as a freight problem, never by the plate.
   */
  'vehicle_breakdown',
  /**
   * A courier broke down with bags or parcels aboard: to the couriers on a shift near it, to go and take them on — by
   * what there is and how far, never who it is for (the user, 2026-10-25: "Split by the road").
   */
  'takeover_nearby',
  /**
   * Inbound, reading A: a load addressed to one of a business's receiving points — coming in, on its way, delivered, not
   * delivered, withdrawn — to that business's bell, by its own number for the order (the user, 2026-10-25: "Yes, A then B").
   */
  'inbound',
  /**
   * Reading B: a store's parcels handed in at a hub in bulk — all of them taken in, or which were not on it and are still
   * with the store, to bring next time. To the store's bell.
   */
  'hub_arrival',
  /**
   * Round 16 — a vehicle on a shift standing still longer than its fleet allows, away from anywhere it had reason to stop:
   * to its fleet's office, to call the driver. Never to a shipper: where a fleet's vehicles are is the fleet's.
   */
  'vehicle_standstill',
  /** Round 17 — the phone on a shift has said nothing longer than its fleet allows: to its office, with where it was last heard. */
  'vehicle_silent',
  /** 2026-11-24 — no position for 15 minutes from a vehicle in Romania (RO e-Transport's GPS watch). */
  'telematics_signal_lost',
  /**
   * Round 18 — two businesses say one GS1 company prefix is theirs: to the business using it when another disputes it, and
   * to both when staff decide — with their reason.
   */
  'gs1_dispute',
  /**
   * Something happened to the way somebody signs in that they did not do — five wrong PINs locked it. Said to the
   * person, because the one who typed them may know their number, and the owner is the only one who can act.
   */
  'security',
  /**
   * A business's own system has not taken our messages about its loads: given up after two days of tries. To the business, at
   * most once a day, with where to send them again (round 10: "the company, once a day"). Its owners are emailed too.
   */
  'system_down',
  /**
   * A version of the API a company's key calls is announced as stopping, or stops in a month (round 12: "A year, with
   * notice"). To every company holding a live key; its owners, or its contact email, are emailed too.
   */
  'api_version',
  /**
   * 2026-11-03 — a new rule inside a version of the API: announced, and said again shortly before it refuses a system's call
   * (the user: "Notice first, build now"). To every company holding a live key; emailed too.
   */
  'api_rule',
  /**
   * A business's parcel is ready at the shop for its last leg to the business's own door, and the parcel balance does not
   * cover the most it allows a driver (2026-10-29). To the business: top up and post it, or collect it at the shop.
   */
  'parcel_door_short',
  /**
   * 2026-11-02 — the bell's first notice, once per inbox: what arrives in this app's bell, and the way to its guide
   * (welcome.ts).
   */
  'welcome',
  /** 2026-11-21 — a booking paid online when booked (5a): its label is ready, to print at home or show at the shop. */
  'booking_paid',
  /** 2026-11-21 — a booking paid online called off (5c): its money going back to the account that paid. */
  'booking_refunded',
  /**
   * 2026-12-07 — SeeBuyGet staff stopped a fleet, or let it work again (W5). To its office, with staff's reason; to each of
   * its drivers, with the fleet's name only. Never who did it.
   */
  'fleet_stop',
  /** 2026-12-09 — SeeBuyGet staff stopped a shop or a hub from taking new work, or let it work again (S3): to the place, with why. */
  'site_stop',
  /**
   * 2026-12-09 — SeeBuyGet staff refused a shop's or a hub's name (moderation): to the place, with why, never who; it opens the
   * place's name to choose another, in one tap (`?go=name`).
   */
  'site_name',
  /**
   * 2026-12-09 (w6-hub round 2) — a shop or a hub that stands where its address placed it sent its papers: its approval waits for its
   * own pin. It opens the place's pin, in one tap (`?go=pin`).
   */
  'site_pin',
  /**
   * 2026-12-10 — the clock a hub's owner chose is no longer one of its country's (a new release of the time-zone database): to the
   * hub, once for that choice. It opens the hub's clock to choose again, in one tap (`?go=clock`).
   */
  'hub_clock',
  /**
   * 2026-12-15 — a shop's opening hours are below a shop's least (E6: open 5 days a week, 8 hours on each): to the shop, once for those
   * hours. It opens the shop's hours, in one tap (`?go=hours`). Never closed by itself: vetting staff are told too.
   */
  'shop_hours',
  /**
   * 2026-12-16 — the owner of a shop or a hub let in before its country asked a criminal record, asked once for their declaration now
   * (E5; RecordDeclarationService). It opens the app's home, where the declaration is (`?go=home`). Never stopped for it. 2026-12-16 —
   * reminded once 14 days later; and a fleet office told its drivers' record checks are its own to tick (E12), opening Drivers
   * (`?go=drivers`).
   */
  'record_declaration',
  /**
   * 2026-12-15 — the shop holding a receiver's parcel planned a closure, changed it, called it off, or opened again after it (E6): to
   * the receiver, with its days; their free days do not run while it is closed. It opens the parcel. Never a text message.
   */
  'parcel_shop_closure',
  /**
   * 2026-12-09 — SeeBuyGet staff took one vehicle out of service, or put it back in service (w2-fleet 1): to its fleet's office and to
   * its driver (on a shift in it, or whose own it is), with why. Never who did it. Not `vehicle_service`: that is a service due.
   */
  'vehicle_order',
  /**
   * 2026-12-05 — to a member of staff, while their console may be closed: what waits on them (staff-notice.service.ts). A
   * critical case nobody has taken and a decision waiting for a second person at once; the rest at most once an hour and
   * in the morning; counts only, never whose.
   */
  'staff_waiting',
  /** 2026-12-14 — a lesson asked of a member of staff: asked, due soon, past its day, a role's screens waiting for it, more time given. */
  'training_due',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * One inbox entry (N2). Every notification we push is ALSO recorded here, so the in-app notification
 * centre can show history and an unread count even on a device that never enabled push (or missed the
 * live message). `readAt` is set when the owner opens/marks it — once: who read a shared notice first stays who read it. Durable — a user's notification history
 * must survive a restart.
 */
export interface NotificationRecord {
  id: string;
  ownerDid: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link?: string;
  data?: Record<string, unknown>;
  createdAt: string;
  readAt?: string;
  /** Who read it, where the inbox is one several people share (a business's). Absent in a person's own. */
  readBy?: string;
  /** 2026-11-26 — its title and body as phrases (notice-words/say.ts): each reader is told it in their own language. */
  say?: SaidNotice;
  /**
   * 2026-12-05 — the tag it was pushed under, where a newer notice of the same tag takes its place in the bell while it is
   * unread (notify's `replaces`): a member of staff's bell holds one notice of each kind, as their screen does.
   */
  tag?: string;
}

/** What part of a load a notice to its poster is about, where that is plain: its road, its seals, a claim on it, or who clears it at the border. */
export type LoadAbout = 'road' | 'seals' | 'claim' | 'clearing';

/**
 * 2026-11-02 — THE LOAD A NOTICE TO ITS POSTER IS ABOUT (the owner: "wire it in"). Whoever posted a load may be a shop,
 * a store or a business, so the link is the same for all three — `/?load=<freightId>` — and each app opens that load
 * where it reads its loads; a tapped notification opens the app there, and Open under it in the bell goes to the same
 * place. `about` names the part of the load the notice concerns, for an app that reads a load in parts (the Business
 * app's sections); without it the load opens on its first part, where whatever waits for the poster's answer is.
 * A query on the app root, as every deep link here is — never a path the build does not contain.
 */
export function loadLink(freightId: string, about?: LoadAbout): string {
  return `/?load=${encodeURIComponent(freightId)}${about ? `&about=${about}` : ''}`;
}

/**
 * 2026-12-27 — THE LOAD A NOTICE TO ITS DRIVER IS ABOUT. My loads is a list, and a load opens on its own sheet: the notice opens the screen
 * and that load on it, in the one tap (shared/launch.ts). A load no longer in the driver's list leaves them at the list.
 */
export function driverLoadLink(freightId: string): string {
  return `/?go=loads&load=${encodeURIComponent(freightId)}`;
}

/**
 * 2026-11-02 — SPACE BOOKED ON A RUN (the owner: "we must reduce the tapping, so that's why it should open"): the run,
 * and the booking where the notice is about one — `/?run=<departureId>&booking=<bookingId>`. A shop and a business book
 * space; each opens its booking on that run where it reads its bookings. A run called off is told to every shipper on it
 * by the run alone: each app finds its own booking there.
 */
export function runLink(departureId: string, bookingId?: string): string {
  return `/?run=${encodeURIComponent(departureId)}${bookingId ? `&booking=${encodeURIComponent(bookingId)}` : ''}`;
}

/** 2026-11-02 — an export, or an import, a business reads under Import & export (one page since 2026-12-25): that one, opened. */
export function exportLink(exportId: string): string {
  return `/?export=${encodeURIComponent(exportId)}`;
}
/** 2026-12-12 — a road load an agent clears at the border (part 7): opened on its Clearing desk, never under Loads, which are the sender's. */
export function clearLink(freightId: string): string {
  return `/?clear=${encodeURIComponent(freightId)}`;
}
/** 2026-12-28 — clearing work an agent may take (clearing-job.service.ts): opened on its Clearing desk, at that job. */
export function clearJobLink(jobId: string): string {
  return `/?clearjob=${encodeURIComponent(jobId)}`;
}
export function importLink(importId: string): string {
  return `/?import=${encodeURIComponent(importId)}`;
}

/**
 * What the service worker renders. `title`/`body` are the visible lines; `link` is the app-relative
 * deep link opened on tap (notificationclick); `tag` lets the SW collapse a re-send of the same event
 * onto the existing notification instead of stacking duplicates; `data` carries anything the click
 * handler needs. Deliberately small and self-contained — it is the JSON the SW receives verbatim.
 */
export interface NotificationPayload {
  kind: NotificationKind;
  title: string;
  body: string;
  link?: string;
  tag?: string;
  /**
   * Buttons on the notification itself — a phone shows at most two, which is exactly what a decision taken
   * at the wheel can hold. The service worker maps `action` to what it does: anything but a known action
   * falls through to opening `link`.
   */
  actions?: Array<{ action: string; title: string }>;
  data?: Record<string, unknown>;
  /**
   * 2026-11-26 — the title and body as phrases (notice-words/say.ts, `noticeOf`), so each reader is told it in their own
   * language; `title` and `body` are its English. Never handed to a phone: a device is given the words in its language.
   */
  say?: SaidNotice;
  /**
   * 2026-12-05 — the number the app's icon shows (the service worker's setAppBadge): the notices unread in the bell, this
   * one counted, where the sender asks for it (`notify`'s `countUnread`). The same number the bell gives the icon while the
   * app is open, so the icon never says one thing closed and another open. Pushed only, never kept.
   */
  unread?: number;
}

/**
 * The delivery seam. The sandbox implementation (`OutboxPushSender`) records what WOULD be delivered —
 * no real push service is reachable from a dev box or a test run. A production `WebPushSender` that
 * VAPID-signs and AES-GCM-encrypts the payload and POSTs it to `sub.endpoint` slots in behind this same
 * interface, exactly as `FsBlobStore` ↔ a cloud BlobStore. Provided under the `PUSH_SENDER` token so the
 * swap is one line in the module.
 */
export interface PushSender {
  send(sub: PushSubscriptionRecord, payload: NotificationPayload): Promise<void>;
}

export const PUSH_SENDER = Symbol('PUSH_SENDER');
