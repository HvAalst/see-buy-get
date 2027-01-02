// Canonical GLOS event catalog — the cross-module cascade spine (T-002).
// These string constants are the contract between modules; payload shapes are added
// alongside the feature that emits them. Mirrors the hook maps in 02_epic_domains/.

export const GlosEvent = {
  Did: {
    Generated: 'did.generated',
  },
  Identity: {
    Verified: 'identity.verified',
    TierUpgraded: 'identity.tier_upgraded',
    AccountSuspended: 'identity.account_suspended',
    VcIssued: 'identity.vc_issued',
    VcRevoked: 'identity.vc_revoked',
    ConsentReceiptLogged: 'identity.consent_logged',
  },
  Wallet: {
    Provisioned: 'wallet.provisioned',
    PayoutCompleted: 'wallet.payout_completed',
  },
  Shipment: {
    Created: 'shipment.created',
    Enriched: 'shipment.enriched',
    Amended: 'shipment.amended',
    LegDecomposed: 'shipment.leg_decomposed',
    JobRequirementVectorReady: 'shipment.jrv_ready',
    LabelGenerated: 'shipment.label_generated',
  },
  Match: {
    Confirmed: 'match.confirmed',
    OfferSent: 'match.offer_sent',
    OfferAccepted: 'match.offer_accepted',
    FallbackCascaded: 'match.fallback_cascaded',
  },
  Tracking: {
    PickupOk: 'tracking.pickup_ok',
    HandoverOk: 'tracking.handover_ok',
    Delivered: 'tracking.delivered',
    ExceptionRaised: 'tracking.exception_raised',
  },
  Settlement: {
    EscrowCreated: 'settlement.escrow_created',
    EscrowFunded: 'settlement.escrow_funded',
    MilestoneReleased: 'settlement.milestone_released',
    DisputeResolved: 'settlement.dispute_resolved',
  },
  Reputation: {
    RatingSubmitted: 'reputation.rating_submitted',
    ScoreUpdated: 'reputation.score_updated',
    BadgeIssued: 'reputation.badge_issued',
  },
  Pudo: {
    AgentActivated: 'pudo.agent_activated',
    AgentLocked: 'pudo.agent_locked',
    /**
     * A shop finished the registration form. It is in DRAFT and has sent nothing yet.
     *
     * Published so the applicant can be told what is still needed AT THAT MOMENT, which is the only
     * moment they are certain to be holding the phone. The sweep that follows catches everyone who was
     * already stuck when this shipped, and everyone who half-finishes later — but a sweep alone would
     * mean a shop finishes a form, is told nothing, and hears from us hours later.
     */
    AgentRegistered: 'pudo.agent_registered',
    /** A KYC decision went against the applicant. Carries the reason, because they are shown it. */
    AgentKycRejected: 'pudo.agent_kyc_rejected',
    /** The same, for a heavy-registry driver: they are shown the reason and can send fresh papers. */
    DriverKycRejected: 'pudo.driver_kyc_rejected',
    /** A member of staff decided on a hub's papers: approved, or sent back with the reason it is shown. Told to the hub. */
    HubPapersDecided: 'pudo.hub_papers_decided',
    // A driver in no fleet asked to ride for themselves on something heavy, and staff decided: told to the driver.
    DriverRideAloneDecided: 'pudo.driver_ride_alone_decided',
    // 2026-11-21 — "I bought it": the owner of the vehicle carrying a plate is asked; the asker told when it closes; staff when it lapses.
    PlateClaimAsked: 'pudo.plate_claim_asked',
    // 2026-11-21 — a Send-app booking paid online when booked (the payments plan, 5a): its sender told the label is ready.
    BookingPaidOnline: 'pudo.booking_paid_online',
    // 2026-11-21 — its money given back to the account that paid (5c), or waiting to be: told to its sender.
    BookingRefunded: 'pudo.booking_refunded',
    PlateClaimClosed: 'pudo.plate_claim_closed',
    PlateClaimLapsed: 'pudo.plate_claim_lapsed',
    // Round 39 — a light courier's ID photo seen by staff, or sent back with the reason: told to the rider.
    DriverIdPhotoDecided: 'pudo.driver_id_photo_decided',
    // 2026-12-05 — a badge photo sent after the papers, compared by staff with the driver's ID: accepted (counters show it
    // from now) or sent back with the reason. Told to whoever sent it, and to the driver when their office did.
    DriverBadgePhotoDecided: 'pudo.driver_badge_photo_decided',
    // 2026-12-05 — "This is not me": a driver took the badge photo counters showed off every counter. Told to their office.
    DriverBadgePhotoDisputed: 'pudo.driver_badge_photo_disputed',
    // 2026-12-05 — staff took a badge photo off, or put back one a driver said is not them, with the reason. Told to the
    // driver and their office.
    DriverBadgePhotoTakenOff: 'pudo.driver_badge_photo_taken_off',
    DriverBadgePhotoPutBack: 'pudo.driver_badge_photo_put_back',
    // 2026-12-05 — a renewed ID card's number, read off a photo by two members of staff, is on record. Told to the driver.
    DriverIdRenewed: 'pudo.driver_id_renewed',
    // 2026-12-06 — the third number in a day typed at a counter that was not the driver's: told to the driver and their office.
    DriverIdMisses: 'pudo.driver_id_misses',
    // 2026-12-06 — staff stopped a driver, or let them drive again, with the reason: told to the driver and their office.
    DriverStopped: 'pudo.driver_stopped',
    DriverDrivesAgain: 'pudo.driver_drives_again',
    // 2026-12-07 — staff stopped a fleet, or let it work again: its office told why, its drivers that it is stopped (never why).
    FleetStopped: 'pudo.fleet_stopped',
    FleetWorksAgain: 'pudo.fleet_works_again',
    // 2026-12-09 — a fleet's owner closed its account: its drivers are released and told (FleetBlockWatch).
    FleetClosed: 'pudo.fleet_closed',
    // 2026-12-09 — a person muted their account, or woke it: whatever they own rests or works again (FleetBlockWatch tells drivers).
    AccountRestChanged: 'pudo.account_rest_changed',
    // 2026-12-09 — a bag or a load claimed and never collected went back on the board: its driver and their office are told.
    ClaimLapsed: 'pudo.claim_lapsed',
    // 2026-12-09 — a closed fleet's final settlement was approved by a second member of staff and handed to its rail: the fleet told, never who.
    FleetFinalSettlement: 'pudo.fleet_final_settlement',
    // 2026-12-09 — staff stopped a shop or a hub from taking new work, or let it work again (S3): the place told why, never who.
    SiteStopped: 'pudo.site_stopped',
    SiteWorksAgain: 'pudo.site_works_again',
    // 2026-12-09 — staff refused a shop's or a hub's name (moderation): the place told why, never who, and asked to choose another.
    SiteNameRefused: 'pudo.site_name_refused',
    // 2026-12-09 (w6-hub round 2) — a shop or a hub placed from its address sent its papers: told to drop its own pin, opened in one tap.
    SitePinAsked: 'pudo.site_pin_asked',
    // 2026-12-10 — the clock a hub's owner chose is no longer one its country keeps: its owner told once, to choose again in one tap.
    HubClockLost: 'pudo.hub_clock_lost',
    // 2026-12-09 — staff took one vehicle out of service, or put it back in service (w2-fleet 1): its fleet and its driver told why, never who.
    VehicleOutOfService: 'pudo.vehicle_out_of_service',
    VehicleBackInService: 'pudo.vehicle_back_in_service',
    // 2026-12-09 — staff replaced a fleet's sign-in code (w2-fleet 2): its office told, with why and the country's office, never who.
    FleetCodeRotatedByStaff: 'pudo.fleet_code_rotated_by_staff',
    // Round 40 — staff recorded a shop's trading licence to a new date, or sent back the one it sent with the reason: told to the shop.
    ShopLicenceChecked: 'pudo.shop_licence_checked',
    // Round 39 — a corridor or hub rated for a threat (the risk register): told to whoever works under it.
    RiskRated: 'pudo.risk_rated',
    // A fleet office put a driver on a day's roster, or took them off a day they had been told they drive.
    DriverRostered: 'pudo.driver_rostered',
    // A defect reported on a vehicle (its office is told), and the office's word on it (the driver who reported it is told).
    VehicleDefectReported: 'pudo.vehicle_defect_reported',
    VehicleDefectDecided: 'pudo.vehicle_defect_decided',
    // A fleet's vehicle comes due for a service, or is overdue: its office is told, once each.
    VehicleServiceDue: 'pudo.vehicle_service_due',
    // A vehicle broke down on the road (its office and the shippers of what is aboard are told), and how it ended.
    VehicleBrokeDown: 'pudo.vehicle_broke_down',
    TelematicsUitChanged: 'pudo.telematics_uit_changed', // 2026-11-24 — the UIT codes a watched vehicle carries changed: the fleet's system is told
    TelematicsSignalLost: 'pudo.telematics_signal_lost', // 2026-11-24 — no position for 15 minutes from a vehicle in Romania: its driver and office told
    TelematicsSignalBack: 'pudo.telematics_signal_back', // 2026-11-24 — …and heard again
    TelematicsSessionClosed: 'pudo.telematics_session_closed', // 2026-11-24 — a watch ended: out of Romania, delivered, handed over or its shift ended
    FiscalCodeExpiring: 'pudo.fiscal_code_expiring', // 2026-11-24 — a UIT or UTN within a day of its end, or past it: the sender, the driver and the office told once
    VehicleGoneSilent: 'pudo.vehicle_gone_silent', // round 17 — the phone on a shift said nothing longer than its fleet allows, last heard away from any stop; its fleet's managers are told
    VehicleStandingStill: 'pudo.vehicle_standing_still', // round 16 — a vehicle on a shift stood still longer than its fleet allows, away from any stop; its fleet's managers are told
    VehicleBreakdownResolved: 'pudo.vehicle_breakdown_resolved',
    // A broken-down vehicle's loads were taken over by another of the fleet's vehicles.
    VehicleLoadsHandedOver: 'pudo.vehicle_loads_handed_over',
    // 2026-12-09 — loads the office moved, and the driver handing over has not read the named driver's badge two hours on: the office told once.
    HandoverUnconfirmed: 'pudo.handover_unconfirmed',
    // 2026-12-09 (w4-console round 4) — the fleet's office confirmed such a hand-over by phone: the driver handing over told quietly.
    HandoverConfirmedByPhone: 'pudo.handover_confirmed_by_phone',
    // 2026-12-10 (w4-console round 5) — such a hand-over closed unconfirmed: the driver handing over and the office told quietly.
    HandoverClosedUnconfirmed: 'pudo.handover_closed_unconfirmed',
    // The receiver added a note to a damage claim report, after handover: the sender is told.
    DamageReportNoted: 'pudo.damage_report_noted',
    /**
     * A renewed licence a courier sent was checked: recorded (they may start shifts again) or refused,
     * with the reason. Published only when somebody was waiting on the answer.
     */
    DriverLicenceChecked: 'pudo.driver_licence_checked',
    /**
     * A driver sent a renewed licence to be read. Carries the fleet they drive for, when there is one: its
     * office is who reads the card, and an office is not watching a queue the way network staff are.
     */
    DriverLicenceSent: 'pudo.driver_licence_sent',
    /**
     * The same, for a fleet OPERATOR's own licence or cover: a document the fleet sent was recorded or turned
     * down. Published only when the fleet was waiting on the answer — a date staff typed on their own is not
     * news to anybody.
     */
    FleetPaperChecked: 'pudo.fleet_paper_checked',
    /**
     * 2026-12-07 — staff recorded a fleet operator's papers, whatever was sent: news to nobody's bell, but the fleet's own open
     * screens read again (live.service.ts), so a renewed paper's date opens "Put it on the board" without a reload (the third
     * review of W5).
     */
    FleetPapersRecorded: 'pudo.fleet_papers_recorded',
    WalletToppedUp: 'pudo.wallet_topped_up',
    InboundCreated: 'pudo.inbound_created',
    ParcelPaid: 'pudo.parcel_paid', // vendor prepaid the full cost → label unblocked + drop-off PUDO notified
    ParcelMinted: 'pudo.parcel_minted', // PG1 — a person pre-minted a peer send in-app (cash at drop-off) → twin + journey born now
    ParcelAccepted: 'pudo.parcel_accepted',
    ParcelHandedToBus: 'pudo.parcel_handed_to_bus',
    /** 2026-11-19 — a parcel abroad at its customs warehouse: released, held, its duty paid, or not paid in time (parcels across a border, step 3). */
    ParcelCustomsDecided: 'pudo.parcel_customs_decided',
    ReceiverCodeWanted: 'pudo.receiver_code_wanted', // 2026-11-15 — a load naming its receiver is on a vehicle: a code, where the receiver can be given it
    DeliveryCodeIssued: 'pudo.delivery_code_issued', // 2026-11-15 — a load's delivery code made: its named receiver is given it (plan R2)
    ParcelShortShipped: 'pudo.parcel_short_shipped', // a waiting parcel knowingly left behind at handover (short-ship)
    ParcelReadyForPickup: 'pudo.parcel_ready_for_pickup',
    // The parcel's release secret was burned by wrong guesses and an operator rotated it. Deliberately
    // NOT a re-published ParcelReadyForPickup: the parcel did not arrive twice, and the twin's journey
    // must not grow a second out-for-delivery scan just because a code changed.
    ParcelReleaseCodeReissued: 'pudo.parcel_release_code_reissued',
    ParcelReleaseCodeClosed: 'pudo.parcel_release_code_closed', // 2027-01-02 — closed by too many wrong ones: whoever reads it is told, and takes a new one
    ParcelDelivered: 'pudo.parcel_delivered',
    ParcelDisputed: 'pudo.parcel_disputed',
    /** A dispute on a parcel was decided — upheld, in part, or rejected — with the reason the people concerned are shown. */
    ParcelDisputeDecided: 'pudo.parcel_dispute_decided',
    ParcelVoided: 'pudo.parcel_voided',
    /** Declared lost by staff after a search; the sender is told, and holds a damage claim report. */
    ParcelLost: 'pudo.parcel_lost',
    /** A lost parcel turned up, and carries on from where it was lost. */
    ParcelFound: 'pudo.parcel_found',
    /** 2026-11-05 — a booking was refused at a shop with no place left to hold for it: the shop is asked to make room. */
    BookingTurnedAway: 'pudo.booking_turned_away',
    /** 2026-12-14 — a receiver gave up a parcel waiting on a shop's shelf: the shop is told, once (UnclaimedService.relinquish). */
    ParcelGivenUp: 'pudo.parcel_given_up',
    /** 2026-12-14 — staff closed a parcel from "Awaiting disposal": the shop holding it is told, with what it was paid (writeOff). */
    ParcelWrittenOff: 'pudo.parcel_written_off',
    // 2026-12-13 — a booked parcel refused at the counter it is booked for: why, with a photo (ParcelService.refuseAtCounter).
    ParcelRefusedAtCounter: 'pudo.parcel_refused_at_counter',
    /** 2026-11-06 — a booking moved by its booker to another drop-off shop, re-priced: the new shop is told to expect it. */
    DropOffMoved: 'pudo.drop_off_moved',
    BagLoaded: 'pudo.bag_loaded', // a tote (with its parcels) scanned onto a bus
    HubDown: 'pudo.hub_down', // 2026-11-11 — a hub said down (ISO 28000 gap 12)
    HubUp: 'pudo.hub_up', // …and open again
    BagPassedOn: 'pudo.bag_passed_on', // 2026-11-12 — a whole bag passed on unopened at a hub on its way (step 5)
    BagArrivedAtMdp: 'pudo.bag_arrived_at_mdp', // bus drops a bag; MDP empties it
    BagDelivered: 'pudo.bag_delivered', // a tote unloaded at the destination PUDO (parcels shelved/arrived)
    ParcelSorted: 'pudo.parcel_sorted', // a parcel routed into its next-hop bag at an MDP
    DriverActivated: 'pudo.driver_activated', // driver onboarded → badge issued
    DriverCoupled: 'pudo.driver_coupled', // driver ↔ vehicle coupling formed
    DriverUncoupled: 'pudo.driver_uncoupled',
    DriverMoved: 'pudo.driver_moved', // a live GPS fix — the trigger for "there is a load on your road NOW"
    ToteAvailable: 'pudo.tote_available', // a full/aged/SEALED tote published to the claim marketplace
    ToteNeedsSeal: 'pudo.tote_needs_seal', // a SHOP bag is full/aged but still open — ask the shop to close it
    FreightPosted: 'pudo.freight_posted',
    FreightAssigned: 'pudo.freight_assigned',
    FreightInstructed: 'pudo.freight_instructed',
    FreightNotPaidAnswered: 'pudo.freight_not_paid_answered', // the shipper answers a driver's "not paid": it paid, with a reference (2026-10-27); the driver and their fleet's office are told
    FreightNotPaidDirect: 'pudo.freight_not_paid_direct', // delivered, and its carrier says the shipper has not paid yet (2026-10-27); the shipper is told
    FreightPaidDirectAsked: 'pudo.freight_paid_direct_asked', // delivered three days ago and nothing said: its carrier is asked whether it was paid
    FreightPaidDirect: 'pudo.freight_paid_direct', // a load settled between the parties: its carrier says the shipper paid it (2026-10-27); the shipper is told
    PartnerBank: 'pudo.partner_bank', // 2026-12-29 — a partner's account: a file read, a line explained or asked about (partner-bank.service.ts)
    PartnerMail: 'pudo.partner_mail', // 2026-12-29 — an email to its country's address: arrived, answered, passed on (support.service.ts)
    PartnerPayout: 'pudo.partner_payout', // 2026-11-20 — a partner's payout to a hand made, paid, or waiting (the payments plan, 4c)
    HubPayment: 'pudo.hub_payment', // 2026-11-20 — a payment through the payment hub asked of a phone, paid or failed (the payments plan, step 4)
    PartnerOwed: 'pudo.partner_owed', // 2026-11-20 — in a Partnered country, a step of a parcel carried under the partner's promise: what the partner owes the hand that did it (the payments plan, 3a)
    FreightHandedBack: 'pudo.freight_handed_back', // FP8 — a driver gave a claimed load back before pickup; the sender (and the office that put it on them) is told // FP7 — the sender's instructions changed on a load a driver holds; the driver is told // FP5 — the fleet office put a load on one of its drivers; the driver is told
    NoteFrozen: 'pudo.note_frozen', // a copy of a consignment note was frozen — the trigger for delivering the bundle to a party's own storage
    NoteExpiringSoon: 'pudo.note_expiring_soon', // a consignment note reaches the end of its retention window — the parties are told while they can still export it
    FreightPickedUp: 'pudo.freight_picked_up', // the carrier took the goods over — the consignment note's first original is frozen here
    FreightCountDiffers: 'pudo.freight_count_differs', // 2026-12-24 — the driver counted another number of packages than the note says as they took the goods over; the sender is told
    FreightDelivered: 'pudo.freight_delivered', // FP2 — the consignment closes: the sender is sent its receipt // a dedicated-freight load registered → ping drivers near its pickup
    FreightCancelled: 'pudo.freight_cancelled', // FP3 — the sender (or the network) withdrew a load before it was taken over; a driver who had claimed it is told
    FreightRefusalDecided: 'pudo.freight_refusal_decided', // refused at the door: the sender decided — or the 48 hours did — back, elsewhere or given up; the driver is told
    FreightRefusalReminder: 'pudo.freight_refusal_reminder', // …and before the 48 hours end, the sender is told what happens with no answer
    FreightDeliveryFailed: 'pudo.freight_delivery_failed', // FP3b — the driver was at the door and could not hand over; the load stays on the van, the sender is told
    FreightHeld: 'pudo.freight_held', // a load held by the police, customs or another authority, as its driver said; operations' case, the shipper and the fleet told
    FreightLetGo: 'pudo.freight_let_go', // …and let go, as its driver said
    FreightPassed: 'pudo.freight_passed', // round 14 — the driver said the load is at a border post, cleared it, or is at a hub; its shipper's and its fleet's systems are told
    FreightStillComing: 'pudo.freight_still_coming', // 2026-12-23 — a load that should have arrived: its driver said when it comes; whoever sent it is told
    UnitHeld: 'pudo.unit_held', // round 35 — a load or a parcel held under the tamper protocol: operations' case at once, the shipper's bell, the store's system
    UnitReleased: 'pudo.unit_released', // round 35 — operations released it, with a reason; the same people told
    FreightSealBroken: 'pudo.freight_seal_broken', // round 15 — a seal on a load found broken on the road; the shipper (bell + system) and the fleet's system told at once, the note frozen
    FreightClaimOpened: 'pudo.freight_claim_opened', // FP3b — the sender says the goods arrived damaged, short, or not at all
    FreightClaimDecided: 'pudo.freight_claim_decided', // FP3b — an operator decided it, with a reason the claimant is shown
    LoadClaimed: 'pudo.load_claimed', // a driver claimed a tote/freight along their route
    // F3/F4 — a fleet's own departure. Until these existed DepartureService published nothing at all, so a
    // run could be called off with five shippers aboard and not one of them could be told.
    DepartureBooked: 'pudo.departure_booked', // a shipper took space on a run; the fleet office is told
    OrderSplit: 'pudo.order_split', // an order is coming in several loads (or one again): its shipper is told
    OrderDoorClosed: 'pudo.order_door_closed', // 2026-12-25 — the place an order goes to now takes no goods on the order's day: its shipper is told at once
    OrderLeftOut: 'pudo.order_left_out', // a carrier's accepted plan leaves an order on no vehicle (or has it on one after all): its shipper is told
    OrderWindowPlanned: 'pudo.order_window_planned', // a carrier's accepted plan has an order outside the window asked for (or inside it again): its shipper is told
    OrderHandedOn: 'pudo.order_handed_on', // P4 — orders moved between a fleet and its partners; the other office is told
    OrderPlaced: 'pudo.order_placed', // an order came in under a fleet's contract — from its shipper, or a sheet the office uploaded
    InboundAddressed: 'pudo.inbound_addressed', // a load posted to a business's receiving point: it is coming in to them (inbound, reading A)
    BagHeldUp: 'pudo.bag_held_up', // 2026-11-06 — a closed bag no driver could be found for in a day of hourly tries: its parcels' people are told
    BagOnTheRoadAgain: 'pudo.bag_on_the_road_again', // …and when a driver has taken it on after that
    ParcelExpectedLate: 'pudo.parcel_expected_late', // 2026-11-06 — its plan, made again, expects it at least an hour after the time it was promised: its people are told before that time comes
    ParcelTakenInAtHub: 'pudo.parcel_taken_in_at_hub', // a store's parcel scanned off its pallet at a hub it was handed in at (inbound, reading B) — or a person's goods turned round at a hub: either way its journey starts there
    ParcelAtDoor: 'pudo.parcel_at_door', // a business's parcel delivered at its own door by the driver of its last leg (2026-10-29)
    ParcelWithdrawn: 'pudo.parcel_withdrawn', // staff withdrew a person's parcel at a hub: it goes back to the shop it was handed in at, as a new parcel to its sender (2026-10-27)
    InboundClosed: 'pudo.inbound_closed', // the receiver closed what was still expected of a delivered load: it came after all, or is not coming (D9)
    OrderChanged: 'pudo.order_changed', // the office changed an order in a way nothing else says: pinned where it goes, took it back off the board
    DayPlanAccepted: 'pudo.day_plan_accepted', // a fleet office accepted its plan for a day
    DepartureBookingCancelled: 'pudo.departure_booking_cancelled', // a shipper gave the space back; it is for sale again
    DepartureDeparted: 'pudo.departure_departed', // the truck has gone — the last moment anything could change
    /** A different truck was put on a run before it left. Shippers see a vehicle's CLASS, never its plate, so they are told only when the class changed. */
    DepartureVehicleChanged: 'pudo.departure_vehicle_changed',
    /** A driver took a fleet's offer and now drives for it. Both fleets are told; the driver said yes. */
    DriverChangedFleet: 'pudo.driver_changed_fleet',
    /** A fleet offered a place to a driver already on the network — the driver, by name, is the only one who can answer. */
    FleetOfferMade: 'pudo.fleet_offer_made',
    /** The driver said no, or the fleet took its offer back. The other side is told. */
    FleetOfferClosed: 'pudo.fleet_offer_closed',
    /** A fleet took a driver off its fleet. The driver is told why; the fleet's other managers see who did it. */
    DriverLeftFleet: 'pudo.driver_left_fleet',
    /** The fleet office put a vehicle on a driver's list for today. It starts nothing — the driver does, with their PIN. */
    DriverVehicleSuggested: 'pudo.driver_vehicle_suggested',
    /**
     * 2026-12-03 — a driver started a shift on a fleet's vehicle by its sticker, a vehicle not on their own list (not driven
     * lately, not put there by the office): its office is told, since a photograph of a sticker scans like the sticker.
     */
    VehicleStartedBySticker: 'pudo.vehicle_started_by_sticker',
    /** 2026-12-03 — five wrong check codes for a fleet vehicle's sticker closed typing its plate: its office is told. */
    StickerTypingClosed: 'pudo.sticker_typing_closed',
    /** 2026-12-03 — five wrong check codes for a bag's tag closed typing its number: whoever holds the bag is told. */
    BagTypingClosed: 'pudo.bag_typing_closed',
    /** 2026-12-03 — five wrong codes with a driver's pass gave it a new code: the driver and their office are told. */
    DriverPassReplaced: 'pudo.driver_pass_replaced',
    /** 2026-12-06 — staff gave a driver's badge a new code (FleetService.giveBadgeNewCode): the driver and their office are told. */
    DriverPassGivenByStaff: 'pudo.driver_pass_given_by_staff',
    // 2026-12-05 — a shop's or hub's own sign-in, shared at its counter, reached the day's limit of wrong badge codes: the
    // place is told how to add its people under their own name, each counted on their own.
    CounterScanOnly: 'pudo.counter_scan_only',
    /** Five wrong PINs for one phone: the PIN is locked until the phone is verified by code, and its owner is told. */
    PersonPinLocked: 'pudo.person_pin_locked',
    /** A PIN was REPLACED by a code — forgotten, or locked. Its holder is told, because a code to a phone is something somebody else may have read. */
    PersonPinReplaced: 'pudo.person_pin_replaced',
    /** A phone or browser this person's PIN had never worked on was confirmed by a code. Their PIN works there now, and they are told. */
    PersonDeviceConfirmed: 'pudo.person_device_confirmed',
    /** 2026-12-23 — five wrong passwords for one person's email address: the sign-in is locked for a while, and its holder is told. */
    PersonPasswordLocked: 'pudo.person_password_locked',
    DepartureDelivered: 'pudo.departure_delivered', // one booking reached its destination and was handed over
    DepartureCancelled: 'pudo.departure_cancelled', // the run is not happening, and everybody aboard has to be told
    DepartureClaimOpened: 'pudo.departure_claim_opened', // the shipper says something went wrong; the carrier is told, and nobody adjudicates
    DepartureClaimAnswered: 'pudo.departure_claim_answered', // the carrier's own words about their own liability, back to the shipper
    FreightTempBreach: 'pudo.freight_temp_breach', // S33b — a cold-chain freight logged an out-of-band temperature; round 25 — the shipper and the carrying fleet told (bell + system), the note frozen
    FleetManagerActivated: 'pudo.fleet_manager_activated', // operator vetted + bonded → may build a fleet
  },
  Orchestration: {
    SignalReceived: 'orchestration.signal_received',
    DisruptionDetected: 'orchestration.disruption_detected',
    ImpactAssessed: 'orchestration.impact_assessed',
    RecommendationGenerated: 'orchestration.recommendation_generated',
    ApprovalRequested: 'orchestration.approval_requested',
    AutonomousActionExecuted: 'orchestration.action_executed',
    ActionRolledBack: 'orchestration.action_rolled_back',
    AutoResponseCompleted: 'orchestration.auto_response_completed',
  },
} as const;
