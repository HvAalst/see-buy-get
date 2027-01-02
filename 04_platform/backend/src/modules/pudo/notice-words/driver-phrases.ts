/*
 * 2026-12-30 — WHAT A DRIVER READS FROM THE SERVER (the owner: "I know many drivers from the east who speak russian as their second
 * language", and "driver apps is what they will mostly use, those assigning the drivers will in many instances also speak english").
 *
 * Seven languages are written for everybody (NOTICE_LANGS). Polish and Russian are written for whoever drives, and only for them: the
 * Driver app, its notices, its refusals and the emails it sends. This is that part of the catalogue, by family: every phrase under a
 * name here is written in each of DRIVER_LANGS (driver-phrases.spec.ts), and the translators' tools take it from here
 * (translations/tools/extract.cjs <lang> --driver). A phrase that is not here is said in English to them, whole, as a phrase that is
 * not written always was (say.ts): never half of a notice.
 *
 * A family belongs here when the Driver app can be told it or refused with it. When in doubt it does: a driver who reads one refusal in
 * their language and the next in English takes the second for a fault.
 */
export const DRIVER_PHRASES: readonly string[] = [
  // The bell, and what a notice is made of.
  'bell', 'welcome.tap', 'welcome.driver', 'payout.bankChanged', 'payout.notArrived',
  // Loads, bags, shifts, vehicles, papers: what the network tells whoever drives.
  'dispatch', 'dispatch2', 'dispatchService', 'board', 'vehicle', 'bag', 'code', 'declaration', 'pickupAhead', 'bagOffer', 'savedTrip', 'papersWatch',
  'personLoadPay.priceAccepted', 'personLoadPay.lapsedDriver', 'personLoadPay.why', 'personLoadPay.routed', 'mdp.checkInShortDriver', 'mdp.loadOut',
  'mdp.collectable', 'mdp.redirect', 'closedBox.driver', 'leftAboard', 'shiftBreak', 'shiftWeek', 'ratingReview', 'caseReach', 'conversation',
  'recordDeclaration.driverHeldNow', 'recordDeclaration.driverHeld', 'stopDesk', 'takeOut', 'training', 'documentNotice', 'countryNotice', 'vehicleOrder',
  // The account: who somebody is, and what keeps it theirs.
  'accountSafety', 'accountRecovery', 'accountClosing', 'idDispute',
  'mail.email-code', 'mail.yes-it-is-me', 'mail.account-may-close', 'mail.appointment-reminder', 'mail.support-received', 'mail.support-answer', 'mail.support-first',
  'mail.safety', 'mail.footer', 'mail.app', 'mail.party',
  // Why something was refused.
  'refuse.form', 'refuse.ask', 'refuse.account', 'refuse.accountDoor', 'refuse.accountMove', 'refuse.accountClosing', 'refuse.identity', 'refuse.passkey', 'refuse.driverInvite',
  'refuse.person', 'refuse.otp', 'refuse.emailCode', 'refuse.recovery', 'refuse.idNumber', 'refuse.idDispute', 'refuse.driver', 'refuse.fleet', 'refuse.fleetMove',
  'refuse.fleetOffer', 'refuse.vehicle', 'refuse.vehicleCare', 'refuse.vehicleCareDoor', 'refuse.breakdown', 'refuse.sticker', 'refuse.near', 'refuse.trailer',
  'refuse.trailerDoor', 'refuse.plateClaim', 'refuse.plateClaimDoor', 'refuse.vehicleManifest', 'refuse.vehicleStandstill', 'refuse.vehicleStandstillDoor',
  'refuse.vehicleTakeOff', 'refuse.dispatch', 'refuse.load', 'refuse.loadFinder', 'refuse.work', 'refuse.cargo', 'refuse.consignment', 'refuse.consignmentNote',
  'refuse.liveAnimals', 'refuse.containerNo', 'refuse.securityDeclaration', 'refuse.securityDeclarationDoor', 'refuse.savedTrip', 'refuse.loadSeal', 'refuse.loadSealDoor',
  'refuse.loadPassage', 'refuse.loadPassageDoor', 'refuse.loadDetention', 'refuse.loadPay', 'refuse.directPay', 'refuse.mollie', 'refuse.mollieDoor', 'refuse.liveDoor',
  'refuse.carMessages', 'refuse.roadMap', 'refuse.routing', 'refuse.fieldObservation', 'refuse.routeConstraint', 'refuse.sevenPoint', 'refuse.tamper', 'refuse.telemetry',
  'refuse.destination', 'refuse.parcel', 'refuse.mdp', 'refuse.tote', 'refuse.bagClosure', 'refuse.bagClosureDoor', 'refuse.bagOffer', 'refuse.pickupAhead', 'refuse.shopChoice',
  'refuse.closedBox', 'refuse.leftAboard', 'refuse.hubHours', 'refuse.caseReach', 'refuse.claimant', 'refuse.damageReport', 'refuse.conversation', 'refuse.conversationDoor',
  'refuse.rating', 'refuse.ratingReview', 'refuse.stopDesk', 'refuse.training', 'refuse.payout', 'refuse.payoutNumber', 'refuse.payoutWhy', 'refuse.takeOut', 'refuse.walletGate',
  'refuse.selfBilling', 'refuse.upload', 'refuse.media', 'refuse.mediaDoor', 'refuse.filedPhoto', 'refuse.decodeImage', 'refuse.decodeAudio', 'refuse.decodeDocument',
  'refuse.notification', 'refuse.notificationsDoor', 'refuse.support', 'refuse.helpDoor', 'refuse.rateLimit', 'refuse.computer', 'refuse.begunForm', 'refuse.numbers',
  // What the doors themselves say (the controller): the ones a driver knocks on.
  'refuse.controller.passportByOffice', 'refuse.controller.driverNotInFleet', 'refuse.controller.licenceByOffice', 'refuse.controller.cardReadByOffice',
  'refuse.controller.onlyTheDriverCanSayYes', 'refuse.controller.onlyTheDriverCanLeaveA', 'refuse.controller.onlyTheDriverSaysTheyRested',
  'refuse.controller.onlyTheDriverReadsWhatRiding', 'refuse.controller.onlyTheDriverCanChooseTo', 'refuse.controller.onlyTheDriverAddsAVehicle',
  'refuse.controller.onlyTheDriverTakesAVehicle', 'refuse.controller.onlyTheDriverCanAnswerAn', 'refuse.controller.onlyTheRiderSendsAPhoto',
  'refuse.controller.badgePhotoOwn', 'refuse.controller.badgePhotoByOffice', 'refuse.controller.badgePhotoNotMeOwn', 'refuse.controller.badgeNumberToFind',
  'refuse.controller.counterNameToFind', 'refuse.controller.renewedIdNotRunning', 'refuse.controller.onlyTheDriverCarryingTheBag',
  'refuse.controller.onlyTheDriverCarryingTheBag2', 'refuse.controller.onlyTheDriverHoldingTheParcel', 'refuse.controller.onlyTheDriverHoldingTheParcel2',
  'refuse.controller.codesNotTexted', 'refuse.controller.reviewCodeHeld', 'refuse.controller.weCannotSendACodeTo', 'refuse.controller.weCannotSendATextTo',
  'refuse.controller.weCannotConfirmANumberIn', 'refuse.controller.confirmingANumberByTruecallerIs', 'refuse.controller.unlockingWithFingerprintOrFaceIs',
  'refuse.controller.thatPictureCouldNotBeAttached', 'refuse.controller.onlyTheFleetThatOwnsThis', 'refuse.controller.onlyTheFleetThatOwnsThis2',
  'refuse.controller.onlyTheFleetThatOwnsThis3', 'refuse.controller.onlyTheFleetThatOwnsThis4', 'refuse.controller.giveAPlaceAsLatAnd',
  'refuse.controller.enterAnAddressOrAPlace', 'refuse.controller.noPlaceFoundForThatTry', 'refuse.controller.onlyADriverWithABadge',
  'refuse.controller.aDriverTakesABagOnto', 'refuse.controller.scanTheBadgeOnTheDriver', 'refuse.controller.bagNotAtYourCounter',
  'refuse.controller.movingBetweenFleetsIsNotRunning', 'refuse.controller.thisVehicleIsNotYours', 'refuse.controller.aDriverSRecordIsTheirs',
  'refuse.controller.onlyTheDriverCanDoThis', 'refuse.controller.thisPhoneIsNotRegisteredTo', 'refuse.controller.fleetOffersAreNotRunningIn',
  'refuse.controller.thePapersCheckIsNotRunning', 'refuse.controller.onlyTheDriverCanSendTheir', 'refuse.controller.thisLoadIsNotOnYou',
  'refuse.controller.onlyTheDriverItIsOn', 'refuse.controller.signInFirst', 'refuse.controller.signInWithYourPhoneAnd', 'refuse.controller.enterYourPinToStartThe',
  'refuse.controller.scanTheVehicleQrOrPick', 'refuse.controller.takingParcelsOnAheadIsNot', 'refuse.controller.onlyTheDriverSendsTheirOwn',
  'refuse.controller.whoWorksWithADriverIs', 'refuse.controller.giveThePickupSPin', 'refuse.controller.onlyADriverSaysWhatIs', 'refuse.controller.noPaymentForThatLoad',
  'refuse.controller.onlyTheDriverWhoNamedThe', 'refuse.controller.theDriverWhoCarriedItAnswers', 'refuse.controller.freightNotFound', 'refuse.controller.driverNotFound',
  'refuse.controller.savedTripsAreNotAvailableOn', 'refuse.controller.findingAnotherShopIsNotRunning', 'refuse.controller.quietHoursAreTwoTimes',
  'refuse.controller.thatIsNotATimeZone', 'refuse.controller.giveAMapsLink', 'refuse.controller.mapsLinkNotRead', 'refuse.controller.youCanOnlyRateADriver',
];

/** Whether a phrase of the catalogue is one a driver reads: under a family of the list, or a phrase named in it. */
const families = new Set(DRIVER_PHRASES);
export function driverReads(key: string): boolean {
  for (let end = key.length; end > 0; end = key.lastIndexOf('.', end - 1)) if (families.has(key.slice(0, end))) return true;
  return false;
}
