import { TerminalSlotChangeDto } from './air-terminal.types';
import { inCountry } from '../../foundation/mail/mail.desks';
import { countryAndMoney } from '../../foundation/money/currency';
import { ClearingMandateService } from './clearing-mandate.service';
import { ClearingLicenceService } from './clearing-licence.service';
import { ClearingConductService } from './clearing-conduct.service';
import { FreightClearingService } from './freight-clearing.service';
import { listPage } from './query';
import { TelemetryService } from './telemetry.service';
import { countryNear } from './geo-gazetteer';
import { cityAt } from './fact-days';
import { FactDaysService } from './fact-days.service';
import { HubTransferService } from './hub-transfer.service';
import { driversNow } from './driver-now';
import { DriverInviteService } from './driver-invite.service';
import { VehicleManifestService } from './vehicle-manifest.service';
import { CarriageContractService } from './carriage-contract.service';
import { driverPapers, lapsedOf, offRoadLineSaid } from './papers';
import { PapersWatchService } from './papers-watch.service';
import { RailCheckDto, RailNoteDto, type RailNoteCheckView, type RailwayList } from './rail-note.types';
import { railwayRows } from './rail-note';
import { ImportByRailDto, RailArrivalDto, RailCollectAnywayDto } from './rail-leg.types';
import { AIR_AGENCIES_SOURCE, airAgenciesOf, ImportAirAnywayDto, ImportAirDto, ImportAirStepDto, type AirAgency } from './air-release.types';
import { FblDto, FblVerifiedDto } from './fbl-note.types';
import { checkRailNote } from '../../foundation/carriage-law/rail';
import type { CounterFoundRow, FleetDriver, FleetManager, FleetSetupRow, FleetStaffStep, IdMissCounterStep, Vehicle, VehicleStaffStep } from './fleet.types';
import { StaffVehicleRow } from './fleet.types';
import type { SiteStaffStep, SiteStop } from './site-stop';
import { HubStopRow } from './site-stop';
import { driverShown, sideOf } from './driver-shown';
import { carrierRefusalsShown, fleetShown, vehicleShown } from './fleet-shown';
import { hubDownShown, hubShown, shopShown } from './site-shown';
import { floorHandOf, transferShown } from './hub-floor-shown';
import type { AddressChangeRow, Agent, KycQueueRow, Mdp } from './pudo.types';
import { NearSetting } from './fleet.types';
import { rowMatches } from './list-page.interceptor';
import { formerlyOf, renameStanding, shopNameMatches } from './former-names';
import { ConsignmentNoteService } from './consignment-note.service';
import { DepartureNoteService } from './departure-note.service';
import { NoteArchiveService } from './note-archive.service';
import { NoteBundleService } from './note-bundle.service';
import { DestinationService } from './destination.service';
import { FleetMoveService } from './fleet-move.service';
import { FleetOfferService } from './fleet-offer.service';
import { NetworkPulseService, townSlug } from './network-pulse.service';
import { TownPricesService } from './town-prices.service';
import { SiteService, SITE_BASIS, type Site } from './site.service';
import { TransitAuthorityService, TRANSIT_BASIS } from './transit-authority.service';
import { FieldObservationService, OBSERVATION_BASIS } from './field-observation.service';
import { MailService } from '../../foundation/mail/mail.service';
import { SmsService } from '../../foundation/sms/sms.service';
import { CodeRouteService } from '../../foundation/sms/code-route.service';
import { CodeWays, TruecallerStart, TruecallerStatus } from '../../foundation/sms/code-routes.types';
import { TruecallerService } from './truecaller.service';
import { appUrl } from '../../foundation/mail/mail.templates';
import { InterestService } from '../../foundation/interest/interest.service';
import { DepartureService } from './departure.service';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessService } from './business.service';
import { FleetHookService } from './fleet-hooks.service';
import { LoadPostingService } from './load-posting.service';
import { INVOICE_COPIES } from './commercial-invoice.types';
import { ParcelInvoiceService } from './parcel-invoice.service';
import { VehicleStandstillService } from './vehicle-standstill.service';
import { boardDocId } from './note-archive.types';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Inject, Param, Patch, Post, Put, Query, Req, Res, StreamableFile, Optional, UseGuards, UseInterceptors } from '@nestjs/common';
import { staffNetworkAllows } from '../../foundation/auth/staff-network';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { PersonLoadPayService } from './person-load-pay.service';
import { LoadPayDto, LoadPaymentView } from './person-load-pay.types';
import { HeldPay } from './pay-hold.types';
import { HoldAnswerDto, HoldOverrideDto, HoldQueueResponse, HoldStaffDto } from './pay-hold-queue.types';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { LEVEL_DEFAULTS, PRESENCE_CAPABILITIES, PRESENCE_LEVELS, PresenceTester, PresenceTesterCode, PresenceTesterList, type PresenceCapability, type PresenceLevel } from '../../foundation/presence/presence.types';
import { capabilitiesOf } from '../../foundation/presence/presence.service';
import { requireCountryCode, requireNoGoodsWithOwnRules, unionPassageBetween } from './country';
import { locatedByOf, pinApartOf, setUpLeftOf, SET_UP_LEAST } from './shop-set-up';
import { closedDaysOf } from './shop-closure';
import { hoursSayOpen, openNowAndNext, shopClock, shopWeekOf } from './hours';
import { OpenLongerDto } from './open-longer.types';
import { shopHoursWatch } from './shop-hours.service';
import { PlanClosureDto, ShortenClosureDto, ShopHoursWatchRow } from './shop-hours.types';
import { fiscalCardOf, fiscalCodesFor, fiscalIndemnityFor } from './fiscal-codes';
import { unionBetween } from '../../foundation/countries/customs-union';
import { countryImpactOf } from './country-impact';
import { BorderRuleService } from './border-rules.service';
import { BorderRouteService } from './border-route.service';
import type { BookedRoute, CounterAbroadView } from './border-routes.types';
import type { Response } from 'express';
import { zplOut } from '../../foundation/label/zpl';
import { CompanyDocumentService } from '../../foundation/entity/company-documents.service';
import { HandleService } from '../../foundation/handle/handle.service';
import { HandleDirectory } from './handle-directory.service';
import { DirectoryService } from './directory.service';
import { ProfileView, presenceSays, profileDoes, shopHoursOnPage } from './profile.types';
import { MOBILISATION_MEASURED } from './mobilisation';
import { AGENT_MEASURED, RECORD_SAYS } from './agent-record';
import { CONTAINER_TYPES, type ContainerTypeSpec } from './container-type';
import { MoversView } from './movers.types';
import { ImportService } from './import.service';
import { findersAnswer, type FoundAgent } from './agent-finder';
import { AgentCard, AgentFinderResponse, ClearanceOffer, ClearanceRecordResponse, ContainerBoxView, ImportDetail, ImportRow, KnownPaper } from './import.types';
import { CompanyReadinessService } from '../../foundation/entity/company-readiness.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { COUNTRY_CATALOGUE, catalogueEntry, countryOfPhone } from '../../foundation/countries/catalogue';
import { appsSpeak } from '../../foundation/countries/app-languages';
import { checkAddress, formatAddress } from '../../foundation/countries/address-format';
import { ApiHeader, ApiQuery } from '@nestjs/swagger';
import { GlosError } from '../../foundation/http/glos-error';
import { BuyerReturnService } from './buyer-return.service';
import { CounterPayService } from './counter-pay.service';
import { CounterPayBackResult, CounterPaymentView, type CounterPayAsk } from './counter-pay.types';
import { Public } from '../../foundation/auth/public.decorator';
import { AgreementService } from '../../foundation/documents/agreement.service';
import { DocumentsService } from '../../foundation/documents/documents.service';
import { CountryTermsService } from './country-terms.service';
import { Roles, Scopes, SignedIn } from '../../foundation/auth/scopes.decorator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { ForTheDeveloper, isStoreDeveloper } from '../../foundation/auth/for-the-developer';
import { StoreActivityService } from './store-activity.service';
import { StoreInvoiceService } from './store-invoice.service';
import { SelfBillingService } from './self-billing.service';
import { actingDid, actingTenant, auditActor, auditHand } from '../../foundation/auth/acting';
import { PresenceService } from '../../foundation/presence/presence.service';
import { namedStaff, staffOf, throughTheSteps } from './staff-of';
import { bagsOvernightOf, criminalRecordAsked, unclaimedRuleOf, type BagsOvernight } from './country-checklist';
import { ClosedFleetSettlementService } from './closed-fleet-settlement.service';
import { ClosedFleetsHeld, FinalSettlementApproveDto, FinalSettlementDeclineDto, FinalSettlementProposeDto, FinalSettlementShown } from './closed-fleet-settlement.types';
import { COUNTRY_PICKED_HEADER, pickedScope, readerScope } from '../../foundation/auth/staff-country.interceptor';
import { SetupKeyMay, setupKeyOutsideSandbox } from '../../foundation/auth/setup-key';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { RenewedIdService } from './renewed-id.service';
import { WallScreenService } from './wall-screen.service';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { AuthService } from '../../foundation/auth/auth.service';
import { AgentService } from './agent.service';
import { WalletGateService } from './wallet-gate.service';
import { CorridorService } from './corridor.service';
import { LineZonesService } from './line-zones.service';
import { CorridorView } from './line-zones.types';
import { operationalParcelView, parcelCurrency, ParcelService, planVsActual, takenInView } from './parcel.service';
import { MonitorService } from './monitor.service';
import { RatingService, belowFloor } from './rating.service';
import { RatingReviewService } from './rating-review.service';
import { VendorService } from './vendor.service';
import { storeDeskOf, storeRowOf, type StoreDesk, type StoreRecord, type StoreRow, type StoreStanding } from './store-desk';
import { ShelfService } from './shelf.service';
import { DamageReportService } from './damage-report.service';
import { RoutingService, publicQuote, type QuoteCarriers, type ShipmentQuote } from './routing.service';
import { HubArrivalService } from './hub-arrival.service';
import { HubContactService } from './hub-contact.service';
import { DropOffHoldService } from './drop-off-hold.service';
import { ShopScreenService } from './shop-screen.service';
import { PickupAheadService } from './pickup-ahead.service';
import { MorningPayoutRun } from './morning-payout.run';
import { MdpService } from './mdp.service';
import { ToteService } from './tote.service';
import { ConsignmentService } from './consignment.service';
import { VehicleService } from './vehicle.service';
import { takeOffVehicle } from './vehicle-take-off';
import { DriverService } from './driver.service';
import { FleetLiveService } from './fleet-live.service';
import { shiftFor } from './live-place';
import { DriverPingDto } from './fleet-live.types';
import { FleetService } from './fleet.service';
import { DispatchService, markingOf } from './dispatch.service';
import { withPacking, type Marking } from './packing';
import { isFor } from './addressed-to';
import { RouteConstraintService } from './route-constraint.service';
import { ConstraintView, ConstraintsResponse, RouteConstraintsResponse } from './route-constraint.types';
import { Freight, RefusalDecidedView, type BoardBlocker } from './dispatch.types';
import { boardSaidIn } from './freight-board';
import { saidFor, sayWhyFor } from '../../foundation/http/problem.filter';
import { FreightBoardResponse, FreightProposalsResponse, MarketResponse, MarketSeries, LaneCarriers, PostedFreightResponse, FreightCancelledResponse, FreightClaimResponse, FreightClaimQueueRow } from './dispatch.types';
import { MarketPulseService } from './market-pulse.service';
import { CargoService } from './cargo.service';
import { MediaService } from './media.service';
import { EmptyDepot, EmptyDepotService, type DepotRegister } from './empty-depot.service';
import { DepotArrivalService } from './depot-arrival.service';
import { arrivalShown, entryShown, gateBookShown, registerShown, yardReaderOf, type YardEntryShown, type YardReader } from './yard-shown';
import { CONTACT_BASIS, ContactCardService } from './contact-card.service';
import { contactShown, entryReaderOf, importReaderOf, importRowShown, importShown, offerShown, transitShown, type EntryReader, type ImportHand } from './import-shown';
import { loadReaderOf } from './load-shown';
import { changesShown, companyReaderOf, documentShown, holdShown, siteShown, type SiteShown } from './company-shown';
import { CarrierQuote } from './carrier.types';
import { CountryNoticeService } from './country-notice.service';
import { JourneyPlanService } from './journey-plan.service';
import { VehicleCareService } from './vehicle-care.service';
import { OurGlnBook } from './our-gln.book';
import { bagTagSvg, bagTagZpl } from './bag-tag';
import { ShipperCodesService, vendorCoder } from './shipper-codes.service';
import { Gs1DisputeService, type Gs1Business } from './gs1-dispute.service';
import { OpenGs1DisputeDto, SendGs1LicenceDto, type Gs1DisputeView } from './gs1-dispute.types';
import { BusinessGs1Dto } from './business.dto';
import type { BusinessGs1View } from './business.types';
import { ContactCardView, DepotArrivalList, DepotArrivalView, DepotListResponse, DepotRegisterView, DepotRow, GateBookView } from './depot.types';
import { FleetManagerService } from './fleet-manager.service';
import { AccountService } from './account.service';
import { PasskeyService } from './passkey.service';
import { AccountUnlockDto, AccountUnlockOptionsDto } from './passkey.dto';
import { OtpService } from './otp.service';
import { sendPhoneCode, type PhoneCodeSent } from './phone-code';
import { PersonService } from './person.service';
import { TRUCK_SUBTYPE_CATALOG } from './fleet.config';
import { AcceptParcelDto, CounterPaymentDto, BookFreightDto, OpenConsignmentDto, ConsignmentDepositDto, ArriveDto, AssignCorridorDto, AssignNodeDto, AssignToteDto, AvailabilityDto, CheckoutDto, ClassifyDto, CollectDto, CorridorDto, CorridorStatusDto,
  ProposeLineDto,
  RegisterImportDto,
  AppointAgentDto,
  RevokeAgentDto,
  PublishRequiredDto,
  ReleaseDto,
  FieldObservationDto,
  RemoveEvidenceDto,
  TransitAuthorityDto,
  WithdrawTransitDto,
  SupplyPaperDto,
  PaperDecisionDto,
  KnownPapersQueryDto,
  QuoteClearanceFeeDto,
  AcceptClearanceFeeDto,
  ClearanceFeeStatusDto,
  RecordCustomsHoldDto,
  AnswerCustomsHoldDto,
  ReleaseCustomsHoldDto,
  ClearanceOfferDto,
  FindAgentsQueryDto,
  DeclareCargoDto,
  BoxArrivedDto,
  BoxFreeDaysDto,
  BoxEndingDto,
  BoxReturnLegDto,
  BoxInterchangeDto,
  DeclareDepotDto,
  DepotBoxDto,
  DepotVisitDto,
  DepotGateDto,
  DepotProfileDto,
  DepotArrivalDto,
  DepotArrivalAnswerDto,
  ByDto,
  ContactCardDto,
  MintRoadLegDto,
  PresenceDto,
  PresenceTesterDto,
  DriverHelpersDto,
  NearSettingDto,
  CounterProposalDto,
  PresenceDecisionDto,
  CreateCompanyDto,
  CompanyRecordDto,
  CompanyDeclarationDto,
  CompanyDocumentDto,
  DocumentDecisionDto,
  StoreAccountDto, BorderRuleDto, BagBaysDto, CollectionPointDto, OpenDockBagDto, DockAnotherWayDto, ShopChoiceAskDto, DeclineOfferDto, SuggestVehicleDto, CarrierPlaceDto, ReservationAnswerDto, SendDriverCoverDto, RecordDriverCoverDto, DeclareAreaDto, DeclareLegDto, DeclineReturnDto, DerivedLegDto, NudgeMinEarnDto, PayoutFailureDto, PayoutSettleDto, PayoutStaffDto, SnoozeDto, AnswerRestDto, SuggestNearbyDto, TakeOnAheadDto, DisputeDto, DriverDto, DriverKycDecisionDto, DriverKycDto, IdPhotoDto, IdPhotoDecisionDto, BadgePhotoDto, BadgePhotoDecisionDto, BadgePhotoReasonDto, FleetStopDto, FleetWorkAgainDto, DriveAgainDto, RenewedIdDto, DropBagDto, EntityAdminDto, EntityAdminLoginDto, EntityAdminForgotDto, StaffLoginDto, TwoStepCodeDto, StaffProposalDeclineDto, StaffWelcomeCheckDto, StaffWelcomeDto, StaffOwnPasswordDto, StaffPromiseDto, EntityAdminPasswordDto, EntityFeeDto, EntityInsuranceDto, CarrierPapersDto, SealRulesDto, RunPayDto, VehicleLoadSpaceDto, VehicleEquipmentDto, SiteToolsDto, HubPriceDto, HubBayDto, HubFeeCeilingDto, HubBagUnitsMaxDto, HubFeeDecisionDto, CustodyCapsDto, ImportZoneAreasDto, ZoneGroupsDto, ZoneChangeDto, CatchmentAssignDto, ZoneMergeDto, ZoneMoveDto, ZonePublishDto, PriceCardSettingsDto, PricingModeDto, PriceCardStartDto, PriceCardTermsDto, PriceCardRefDto, PriceCardApproveDto, PriceCardBackDto, StaffProposalDto, StaffRolesDto, StaffCountriesDto, CarrierPapersRecordDto, SendCarrierPaperDto, RefuseCarrierPaperDto, CancelBookingDto, SwapVehicleDto, BookDepartureDto, AddOwnLoadDto, DeliverDepartureDto, SecureDepartureDto, OpenBookingClaimDto, AnswerBookingClaimDto, DeclareDepartureDto, DepartureStatusDto, AssignDepartureDriverDto, WaitingStopDto, WaiveWaitingDto, EntityAmountsDto, EntityRatesDto, EntityTaxDto, EntityTopUpFeeDto, InterestDto, OpenBagDto, SealBagDto, FillToteDto, HandoverDto, HandoverManifestDto, HandOverSheetAnswerDto, HandOverShopAnswerDto, ReadBadgeDto, CheckBadgeIdDto, InboundOrderDto, IntakeDto, CancelParcelDto, ForgotDto, KycDecisionDto, LoadBagDto, LocateDto, LoginDto, ConfirmLinkDto, TakeHandOverDto, TakeCarryDto, PairChallengeDto, ManagerKycDecisionDto, ManagerKycDto, ManagerLoginDto, ManagerSessionDto, ManagerChoicesDto, DriverSessionDto, FleetOfferDto, FleetOfferView, DriverOfferView, RemoveDriverDto, RideAloneDto, OwnVehicleDto, VehiclePlateDto, PlateCorrectedView, VehicleStickerView, BagStickerView, FleetMoveView, FleetLeaveView, ChangePasswordDto, RotateSecretDto, PhoneRequestDto, PhoneVerifyDto, ReceiveBagDto, ResetDto, SignupDto, PickupDto, PlanJourneyDto, RateDto, RateDriverDto, RegisterAgentDto, RegisterDriverDto, RegisterFleetManagerDto, RegisterFreightDto, RegisterMdpDto, RegisterVehicleDto, RegisterVendorDto, ResolveDisputeDto, SetHoursDto, SetLocationDto, SetPriceDto, IssueApiKeyDto, ShelfDto, ShopfrontDto, RenameShopDto, RenameHubDto, SiteAddressDto, HubAddressDto, AddressSeenDto,ShelveDto, SortParcelDto, StartSessionDto, EndSessionDto, SubmitKycDto, SuggestRouteDto, SurgeRuleDto, TopUpDto, StorePinAddressView, UpdateVendorDto, VendorLoginDto, VehicleDocsDto, VoidDto, RefuseAtCounterDto, FreightActionDto, CancelFreightDto, LoadArrivedDto, LoadReceiverEmailDto, FreightDeliveryFailedDto, DecideRefusalDto, AnswerNotPaidDto, OpenFreightClaimDto, FreightBoardQueryDto, MarketQueryDto, MarketSeriesQueryDto, LaneCarriersQueryDto, DeclareSiteDto, SiteGlnDto, OurGs1StatusView, BagTagView, BagTagsView, SiteLoadingDto, SitesQueryDto, ProposeFreightDto, WithdrawProposalDto, RecordTempDto, VendorOrdersQueryDto, VendorLedgerQueryDto, AgentParcelsQueryDto, AgentLedgerQueryDto, DriverJobsQueryDto, FleetEarningsQueryDto, FleetShiftsQueryDto, WriteOffParcelDto, ReportConstraintDto, RefuteConstraintDto, ConfirmConstraintDto, ClearConstraintDto, ConstraintsNearQueryDto, ConstraintsRouteQueryDto, RenewLicenceDto, SendLicenceRenewalDto, RefuseLicenceRenewalDto, ShopLicenceRenewalDto, ShopLicenceRecordDto, FleetDispatchQueryDto, FleetAssignDto, RateFreightDto, FreightInstructionsDto, FreightLabelsDto, HandBackDto, NoteArchiveQueryDto, VerifyNoteDto, ConnectDestinationDto, AccountDeviceDto, AccountDevicePhoneDto, AccountDeviceAgainDto, TruecallerStartDto, StoreReplyDto, TakeRoadLoadDto, FiscalCodesDto, TelematicsProviderDto, ListQueryDto, VehicleOutOfServiceDto, VehicleBackInServiceDto, FleetCodeRotateDto, ClearanceStepDto, WithdrawClearanceStepDto } from './pudo.dto';
import { CarrierInviteService } from './carrier-invite.service';
import { PartnerContactService } from './partner-contact.service';
import { SaleService } from './sale.service';
import { OwnReceiptService } from './own-receipt.service';
import { PayoutAnswerService } from './payout-answer.service';
import { UnclaimedService } from './unclaimed.service';
import { MerchantRatingService } from './merchant-rating.service';
import { classifySize, measuredFactor, NETWORK_CURRENCY, NETWORK_JURISDICTION, SIZE_WEIGHT_KG } from './pudo.config';
import { EntityService } from '../../foundation/entity/entity.service';
import { EntityAdminView, OperatorAccountView, StaffAccountList, StaffInvited, StaffProposalView, EntityChanges, EntityPricing } from '../../foundation/entity/entity.types';
import { EntityAdminService, type DoneBy } from '../../foundation/entity/entity-admin.service';
import { CompanyPapersWatch } from '../../foundation/entity/company-papers-watch.service';
import { CompanyDeclarationService, COMPANY_PAPER_KINDS, PAPER_BOUND_SECTIONS, recordKeeper } from '../../foundation/entity/company-declarations.service';
import { CompanyPaperReportService } from '../../foundation/entity/company-paper-reports.service';
import { OperatorAccountService, staffIdOf } from '../../foundation/entity/operator-account.service';
import { CARGO_LANES, DANGEROUS_GOODS_NATURES, dangerousGoodsGapSaid } from './cargo.types';
import { ReturnService } from './return.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { payeePayoutsPage, PayeePayoutsView, payoutsPageOf } from './payee-payouts';
import { FundingService } from '../../foundation/funding/funding.service';
import { BooksService } from '../../foundation/books/books.service';
import { FxService } from '../../foundation/money/fx.service';
import { BagPlanService } from './bag-plan.service';
import { ForthcomingService } from './forthcoming.service';
import { DockService } from './dock.service';
import { ApiKeyService } from './api-key.service';
import { haversineKm } from './geo';
import { DriverPassportDto } from './border-manifest.types';
import { HubCollectDto, HubDownDto, HubDownUpDto, HubReopeningDto, type HubDown } from './hub-down.types';
import type { DriverPassport } from './fleet.types';
import { phoneAtHandover } from './handover-position';
import { AddressSearchService, GEOCODER, Geocoder, placedFrom } from './geocoder';
import { isMapsLink, readMapsLink, type MapsLinkPlace } from './maps-link';
import { CounterLogInterceptor } from './shop-staff.controller';
import { ClosedBoxService } from './closed-box.service';
import { LeftAboardService } from './left-aboard.service';
import { AtTheCounter, staffKeyOf } from '../../foundation/auth/at-the-counter';
import { badgePicture } from './badge-picture';
import { PilotService } from './pilot.service';
import { CounterHandOverService } from './counter-handover.service';
import { BadgeHolderView, BadgeIdCheckView, CounterHandOverView, CounterHandOversView, BadgePhotoShownView, CustodyCapView, HandoverManifest, HubBaysView, HubMovesView, HubSortTable, Parcel, SiteToolsView, type Tote } from './pudo.types';
import { stickerParts, type StickerProofInput } from './sticker-proof';
import { scaleCounts, shopCardTools, type SiteToolsInput } from './site-tools';
import { isShopState, shopStateOf } from './shop-state';
import { hubStateOf, isHubState } from './hub-state';
import { offPlanSaid } from './route-plan.types';
import { ShopChoiceService } from './shop-choice.service';
import { ZoneMapService } from './zone-map.service';
import { PriceCardService, type Doer } from './price-card.service';
import { BusinessRateService } from './business-rate.service';
import { SavedTripService } from './saved-trip.service';
import { FleetTripDto, SavedTripDto, TripPauseDto, TripSkipDto, type SavedTripView } from './saved-trip.types';
import { BusinessRateDto, type BusinessRatesView } from './business-rate.types';
import { whenSeen } from './observed-at';
import { loadPhotosOf } from './load-photos';
import { OfferAgainDto, OfferedAgain } from './load-untaken';
import { CounterPriceService, type CounterPriceRow } from './counter-price.service';
import { PriceReportService, PriceReportView } from './price-report.service';
import { CatchmentService, CatchmentsView } from './catchment.service';
import { RoadMapService } from './road-map.service';
import { HubDensityService } from './hub-density.service';
import { DensityReachDto, HubDensityView } from './hub-density.types';
import { HubListService } from './hub-list.service';
import { HubListView, HubRowDto, HubRowNewDto } from './hub-list.types';
import { RoadMapLinkDto, RoadMapMinKmDto, RoadMapRoleDto, RoadMapView } from './road-map.types';
import type { PriceCardTerms, PriceCardsView, ZonePrice } from './price-card.types';
import type { ZoneSetupView, ZoneShapesView } from './zone-map.types';
import { countryName as countryShown, said, type Said } from './notice-words/say';
import { requireNothingForbidden } from './forbidden-goods';
import { refuseUnlikelyIdNumber } from './id-numbers';
import { refused } from './notice-words/refuse';
import { screenOf, type AskedIn } from './reader-language.service';
import { codeSaid } from './notice-words/codes';

interface ModuleInfo {
  module: string;
  name: string;
  edition: string;
  status: 'active';
}

/**
 * PUDO Light — emerging-market Tier 1/2 on-ramp. DID-authenticated (global guard; no @Public).
 * Surface = the operator Control Tower (agents / finance / corridors / dashboard / support) + the
 * 3-screen agent app (accept / handover / pickup) over the pre-paid wallet gate.
 */
/**
 * The ceiling an award on this shipment is checked against, and where that ceiling comes from.
 *
 * The same walk `resolveDispute` makes before it refuses one: a stated cover limit if the shipment has
 * one, else the sanity bound. Computed once, here, so the number an adjudicator is shown and the number
 * they are refused by are the same number — which they were not, because the queue used to send neither.
 *
 * `basis` matters as much as the figure. "Covered to 6,000 because they declared it" and "covered to
 * 5,000 because that is what we carry for free" invite different conversations with the claimant, and
 * "there is no cover at all" makes an award a goodwill decision rather than a policy one.
 */
export function awardCapOf(p: { coverLimit?: number; declaredValue?: number }): {
  coverLimit?: number;
  declaredValue?: number;
  awardCap: number;
  capBasis: 'declared' | 'free-limit' | 'none';
} {
  const stated = p.coverLimit != null && p.coverLimit > 0;
  return {
    ...(p.coverLimit != null ? { coverLimit: p.coverLimit } : {}),
    ...(p.declaredValue != null ? { declaredValue: p.declaredValue } : {}),
    // No cover stated is no award at all: the company pays nothing from its own books, and the report is the answer.
    awardCap: stated ? p.coverLimit! : 0,
    capBasis: stated ? (p.declaredValue ? 'declared' : 'free-limit') : 'none',
  };
}


/** 2026-11-06 — the outbox's mark on a step made with no signal (Sbg-Queued-At), or nothing. */
function queuedAtOf(req?: { headers?: Record<string, unknown> }): string | undefined {
  const v = req?.headers?.['sbg-queued-at'];
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

/** 2026-12-27 — a payment asked at a counter where our own company sells (counter-pay.service.ts), not a partner's. */
const isOurs = (paymentId?: string): boolean => Boolean(paymentId?.startsWith('cp_'));

/** What a walk-up is priced from: as it is taken in, or — 2026-12-27 — as its payment is asked. */
type WalkUpAsked = Pick<AcceptParcelDto, 'destPudoDid' | 'dimensionsCm' | 'size' | 'weightKg' | 'fragile'> & Partial<Pick<AcceptParcelDto, 'observedAt' | 'paymentMode' | 'paymentId'>>;

/** 2026-12-09 — the most bag tags a hub reads in one call (weakness A2): a print batch, not the whole network's bags. */
export const BAG_TAGS_AT_ONCE = 200;

/**
 * 2026-12-09 (w6-hub) — `pinFromAddressKm` where both are known (shop-set-up.ts): a staff row's word on a pin far from its address.
 * Round 2: measured only against an address found to the street, and `addressFoundTo` said wherever an address found a place.
 */
function pinApart(a: Agent): { pinFromAddressKm?: number; addressFoundTo?: 'street' | 'town' } {
  return pinApartOf(locatedByOf(a) === 'pin', a);
}

/** 2026-12-10 (w6-hub round 4) — an address-change row's word on its pin since the change: when staff asked for it, when it was dropped. */
function pinAskOf(c: { pinAskedAt?: string; pinnedAt?: string }): { pinAskedAt?: string; pinnedAt?: string } {
  return { ...(c.pinAskedAt ? { pinAskedAt: c.pinAskedAt } : {}), ...(c.pinnedAt ? { pinnedAt: c.pinnedAt } : {}) };
}

@Controller('sbg')
// B1 — a business sign-in reaches about forty of these routes; whether that person is still in the business, and may
// change anything, is asked live on every one of them. Every other caller passes through untouched.
@UseGuards(BusinessMemberGuard)
@UseInterceptors(CounterLogInterceptor)
export class SbgController {
  constructor(
    private readonly agents: AgentService,
    private readonly gate: WalletGateService,
    private readonly corridors: CorridorService,
    private readonly parcels: ParcelService,
    private readonly unclaimed: UnclaimedService,
    private readonly merchants: MerchantRatingService,
    private readonly monitor: MonitorService,
    private readonly ratings: RatingService,
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    private readonly companyDocuments: CompanyDocumentService,
    private readonly handles: HandleService,
    private readonly handleDirectory: HandleDirectory,
    private readonly imports: ImportService,
    private readonly sites: SiteService,
    private readonly transit: TransitAuthorityService,
    private readonly observations: FieldObservationService,
    private readonly readiness: CompanyReadinessService,
    private readonly borderRules: BorderRuleService,
    private readonly entityAdmins: EntityAdminService,
    private readonly operatorAccounts: OperatorAccountService,
    private readonly notes: ConsignmentNoteService,
    private readonly fx: FxService,
    private readonly apiKeys: ApiKeyService,
    private readonly books: BooksService,
    private readonly bagPlans: BagPlanService,
    private readonly forthcoming: ForthcomingService,
    private readonly vendors: VendorService,
    private readonly dock: DockService,
    private readonly shelf: ShelfService,
    private readonly damageReports: DamageReportService,
    private readonly routing: RoutingService,
    private readonly mdps: MdpService,
    private readonly totes: ToteService,
    private readonly consignments: ConsignmentService,
    private readonly vehicles: VehicleService,
    private readonly drivers: DriverService,
    private readonly payouts: PayoutService,
    private readonly funding: FundingService,
    private readonly returns: ReturnService,
    private readonly fleet: FleetService,
    private readonly dispatch: DispatchService,
    private readonly constraints: RouteConstraintService,
    private readonly managers: FleetManagerService,
    private readonly accounts: AccountService,
    private readonly otp: OtpService,
    private readonly auth: AuthService,
    private readonly persons: PersonService,
    private readonly cargo: CargoService,
    private readonly market: MarketPulseService,
    // Y3 — the box's gate photographs are served from here, under the IMPORT's own party rule rather than
    // the media module's owner-or-operator one: the driver took them, and the two parties are who need them.
    private readonly media: MediaService,
    // Y4 — a yard that says it holds empties, and what is on its way to it.
    private readonly depots: EmptyDepotService,
    private readonly depotArrivals: DepotArrivalService,
    // A company's own entry: how to reach them. One card, read by every directory.
    private readonly contacts: ContactCardService,
    @Inject(GEOCODER) private readonly geocoder: Geocoder,
    // An address anywhere the network runs: a Nominatim-compatible service where one is set, the gazetteer otherwise.
    // Optional for the specs that build this controller by hand; app.boot.spec catches it missing from the module.
    // 2026-12-09 (w2-shop) — typed as the class alone: a union with null can be written into the injection metadata as Object
    // where the code is compiled file by file (the test runner), and the service is then not handed in at all.
    @Optional() private readonly places: AddressSearchService,
    private readonly interest: InterestService,
    private readonly departures: DepartureService,
    private readonly departureNotes: DepartureNoteService,
    private readonly archive: NoteArchiveService,
    private readonly bundles: NoteBundleService,
    private readonly destinations: DestinationService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly papers?: PapersWatchService,
    // Optional so the specs that hand-list this controller's providers keep working; app.boot.spec catches it
    // missing from the module.
    @Optional() private readonly fleetMove?: FleetMoveService,
    @Optional() private readonly fleetOffers?: FleetOfferService,
    @Optional() private readonly pulse?: NetworkPulseService,
    // 2026-11-18 — what it costs from each town, for the town pages.
    @Optional() private readonly townPrices?: TownPricesService,
    @Optional() private readonly contracts?: CarriageContractService,
    @Optional() private readonly businesses?: BusinessService,
    @Optional() private readonly companyPapers?: CompanyPapersWatch,
    @Optional() private readonly declarations?: CompanyDeclarationService,
    @Optional() private readonly paperReports?: CompanyPaperReportService,
    @Optional() private readonly sms?: SmsService,
    // 2026-11-16 — the ways a code may go: the apps offered to a number's country (the plan, D2 and D3).
    @Optional() private readonly codeRoutes?: CodeRouteService,
    // 2026-11-17 — a number confirmed by Truecaller instead of a code.
    @Optional() private readonly truecallerService?: TruecallerService,
    @Optional() private readonly countryNotice?: CountryNoticeService,
    @Optional() private readonly journeyPlans?: JourneyPlanService,
    // A vehicle's upkeep: the odometer read as a shift starts and ends.
    @Optional() private readonly care?: VehicleCareService,
    // A shipper's own GS1 codes for the packages of the loads it posts.
    @Optional() private readonly shipperCodes?: ShipperCodesService,
    // The pilot's own numbers: what each counter handover was due to load, how long each take-in took (pilot.types.ts).
    @Optional() private readonly pilot?: PilotService,
    // A fleet's own system: staff read its counts; a driver on a shift is told when it hears where they are.
    @Optional() private readonly fleetHooks?: FleetHookService,
    // Posting a load: the same checks whether a person posts it here or a business's own system does, with its key.
    @Optional() private readonly loadPosting?: LoadPostingService,
    // A store parcel's papers abroad (round 13): the invoice a crossing shipment made in the Store app goes with.
    @Optional() private readonly parcelInvoices?: ParcelInvoiceService,
    // Round 16 — the watch on vehicles standing still: the driver's session says whether their fleet is told.
    @Optional() private readonly standstill?: VehicleStandstillService,
    // Round 29 — a store's GS1 prefix disputed: the store is a party, as a business is.
    @Optional() private readonly gs1Disputes?: Gs1DisputeService,
    // 2026-10-25 — every sign-up agrees to the terms of use, the data notice and the cookie statement that count now.
    @Optional() private readonly agreements?: AgreementService,
    // 2026-10-25 — a company of ours switched on publishes its country's terms naming it, in the same act.
    @Optional() private readonly documents?: DocumentsService,
    @Optional() private readonly countryTerms?: CountryTermsService,
    // Reading B — a store's parcels handed in at a hub, in bulk (the user, 2026-10-25: "Yes, A then B").
    @Optional() private readonly hubArrivals?: HubArrivalService,
    // A hub's opening hours and how to reach it, on its public page as far as it chose (the user, 2026-10-26).
    @Optional() private readonly hubContacts?: HubContactService,
    // The payout run the system raises every morning (the user, 2026-10-27: "Morning run, one approves").
    @Optional() private readonly morningRun?: MorningPayoutRun,
    // 2026-11-02 — a fingerprint or face in place of a shop's, a hub's or a store's password, on its own phones.
    @Optional() private readonly passkeys?: PasskeyService,
    // 2026-11-05 — the places held at a shop for parcels booked to be handed in there (pre-drop-off).
    @Optional() private readonly dropOffHolds?: DropOffHoldService,
    // 2026-11-05 — parcels a driver takes on ahead (pre-drop-off, the driver side).
    @Optional() private readonly pickupAhead?: PickupAheadService,
    // 2026-11-06 — a bag for a shop that is closed: the driver's pick, its buyers choosing (point 6).
    @Optional() private readonly shopChoices?: ShopChoiceService,
    @Optional() private readonly zones?: ZoneMapService,
    @Optional() private readonly lineZones?: LineZonesService,
    @Optional() private readonly priceCards?: PriceCardService,
    // 2026-11-08 — what a counter keeps to price a walk-up with no signal (zone pricing, step 3b).
    @Optional() private readonly counterPrices?: CounterPriceService,
    // 2026-11-08 — price against planned cost per pair of zones, a week at a time (zone pricing, step 4).
    @Optional() private readonly priceReports?: PriceReportService,
    // 2026-11-12 — a large sender's own rate (the owner's D3).
    @Optional() private readonly businessRates?: BusinessRateService,
    // 2026-11-12 — a driver's saved trips (the owner: "much like an alarm").
    @Optional() private readonly savedTrips?: SavedTripService,
    // 2026-11-09 — the GLNs SeeBuyGet gave its hubs and collection points, under its own GS1 prefix.
    @Optional() private readonly ourGlns?: OurGlnBook,
    // 2026-11-09 — which hub serves each zone (the catchments-and-runs plan, Part A).
    @Optional() private readonly catchments?: CatchmentService,
    // 2026-11-12 — the road map of hubs (the plan "Hubs on the Road", step 2).
    @Optional() private readonly roadMaps?: RoadMapService,
    // 2026-11-12 — where hubs are needed (the plan "Hubs on the Road", step 3).
    @Optional() private readonly hubDensity?: HubDensityService,
    // 2026-11-12 — the country's hub list (the owner's D2 and D7).
    @Optional() private readonly hubList?: HubListService,
    // 2026-11-13 — a person paying for a load they posted, held until delivery (part 3b).
    @Optional() private readonly loadPay?: PersonLoadPayService,
    // 2026-11-15 — who did what on a store's Connect page: keys, the update address, the secret (the owner).
    @Optional() private readonly storeActivity?: StoreActivityService,
    // 2026-11-18 — routes across a border (the plan "Parcels across a border", step 2b): a parcel abroad at the counter.
    @Optional() private readonly borderRoutes?: BorderRouteService,
    // 2026-11-24 — the master manifest of a vehicle on a shift (corridor compliance, slice 2).
    @Optional() private readonly manifestsSvc?: VehicleManifestService,
    // 2026-11-24 — the GPS watch of RO e-Transport (corridor compliance, slice 3).
    @Optional() private readonly telemetry?: TelemetryService,
    // 2026-11-24 — bags handed over at a hub from another country (corridor compliance, slice 4).
    @Optional() private readonly transfers?: HubTransferService,
    // 2026-12-05 — a renewed card's number, read off a badge photo's ID by two members of staff.
    @Optional() private readonly renewedIds?: RenewedIdService,
    // 2026-12-09 — how many wall screens a hub has paired, the number only, on staff's row of the hub (the owner: "just the number").
    @Optional() private readonly wallScreens?: WallScreenService,
    // 2026-12-09 — a closed fleet's final settlement, by hand: proposed by one member of staff who keeps the money, approved by another.
    @Optional() private readonly finalSettlements?: ClosedFleetSettlementService,
    // 2026-12-11 — a firm that took itself off the directory is off the public agent finder too (the clearing-agent plan, part 0).
    @Optional() private readonly directory?: DirectoryService,
    // 2026-12-11 — the authorisation an appointment runs under, and who signs it (the clearing-agent plan, part 2).
    @Optional() private readonly mandates?: ClearingMandateService,
    // 2026-12-11 — where its country asks it, a stranger finds an agent only once its licence is checked (part 3, D4).
    @Optional() private readonly licences?: ClearingLicenceService,
    // 2026-12-11 — the code of conduct, agreed when an agent publishes what it clears (part 6).
    @Optional() private readonly conduct?: ClearingConductService,
    // 2026-12-12 — a road load's release by customs, on the driver's card (part 7's W3); road loads in an agent's record (part 8).
    @Optional() private readonly freightClearing?: FreightClearingService,
    // 2026-12-13 — the sheet of each hand-over at the counter, answered by the driver (the counter, round C, item 8).
    @Optional() private readonly handOverSheets?: CounterHandOverService,
    // 2026-12-16 — a shift is not ended by its driver with a closed box aboard, as a box must reach its hub (closed-box.service.ts).
    @Optional() private readonly closedBoxes?: ClosedBoxService,
    // 2026-12-17 — bags kept aboard when a shift ends: the driver says why in one tap (E13, left-aboard.service.ts).
    @Optional() private readonly leftAboard?: LeftAboardService,
    // 2026-12-20 — a place's days counted again when its town changes (fact-days.service.ts recountPlace).
    @Optional() private readonly facts?: FactDaysService,
    // 2026-12-23 — what a party's invoices must carry comes before its paid work, and a store's address before it pays money in.
    @Optional() private readonly selfBilling?: SelfBillingService,
    @Optional() private readonly storeInvoices?: StoreInvoiceService,
    // 2026-12-24 — a shop's screens: the place of the parcel being handed out goes large on them (shop-screen.service.ts).
    @Optional() private readonly shopScreens?: ShopScreenService,
    // 2026-12-26 — whether a driver's office is looking at its live map, and what the Driver app says of itself (fleet-live.service.ts).
    @Optional() private readonly liveMap?: FleetLiveService,
    // 2026-12-27 — paid by phone or QR code at a shop's counter, to our own company; and a buyer's return paid so.
    @Optional() private readonly counterPay?: CounterPayService,
    @Optional() private readonly buyerReturns?: BuyerReturnService,
    // 2026-12-27 — where a look at a driver's low rating stands, on their own record (rating-review.service.ts).
    @Optional() private readonly ratingReviews?: RatingReviewService,
    // 2026-12-29 — which business invited a fleet that is being set up.
    @Optional() private readonly carrierInvites?: CarrierInviteService,
    // 2026-12-29 — a partner's contact at SeeBuyGet, who never verifies its papers.
    @Optional() private readonly partnerContacts?: PartnerContactService,
    // 2026-12-30 — how far each driver of a fleet is with the app, and the invitation that brings them there.
    @Optional() private readonly driverInvites?: DriverInviteService,
    // 2026-12-30 — the page of somebody who sells in a chat (sale.service.ts).
    @Optional() private readonly sales?: SaleService,
    // 2027-01-01 — the numbers a shop or a store typed from its receipts (own-receipt.service.ts).
    @Optional() private readonly ownReceipts?: OwnReceiptService,
    // 2027-01-02 — who each payout is for by name, and what one of us said of it that waits for a second (payout-answer.service.ts).
    @Optional() private readonly payoutAnswers?: PayoutAnswerService,
  ) {}

  /** 2026-12-11 (part 6) — where a company stands with the code of conduct; nothing where it cannot be read. */
  private conductOf(entityId: string) {
    try {
      return this.conduct?.standing(entityId);
    } catch {
      return undefined;
    }
  }

  /** The manifests, where this module holds them. A method, not a getter: the route audits walk every member. */
  private manifests(): VehicleManifestService {
    if (!this.manifestsSvc) throw refused('INVALID_STATE', said('refuse.controller.manifestsAreNotAvailableHere'));
    return this.manifestsSvc;
  }

  /**
   * 2026-11-05 — WHAT IS BOOKED TO BE HANDED IN AT THIS COUNTER, each holding a place on its shelf for 24 hours (pre-drop-off).
   * A store is named; a person is not — the counter meets them when they come. Where it goes next, so the shop can plan its
   * bags. A place that ran out is still listed while the booking stands.
   */
  private expectedAt(did: string): Array<{ parcelId: string; from: 'store' | 'sender'; name?: string; size: string; heldUntil: string; state: 'held' | 'lapsed'; sameShop?: boolean; nextStop?: string; takenBy?: string }> {
    if (!this.dropOffHolds) return [];
    const now = Date.now();
    const out: Array<{ parcelId: string; from: 'store' | 'sender'; name?: string; size: string; heldUntil: string; state: 'held' | 'lapsed'; sameShop?: boolean; nextStop?: string; takenBy?: string }> = [];
    for (const h of this.dropOffHolds.forShop(did)) {
      let parcel;
      try {
        parcel = this.parcels.get(h.parcelId);
      } catch {
        continue;
      }
      if (parcel.status !== 'Created') continue;
      const sameShop = this.parcels.isSameShop(parcel);
      let nextStop: string | undefined;
      let takenBy: string | undefined;
      if (!sameShop) {
        try {
          const hop = this.bagPlans.hopOf(parcel);
          nextStop = hop.label;
          takenBy = this.pickupAhead?.takenFor(did, hop.key, now);
        } catch {
          nextStop = undefined;
        }
      }
      out.push({
        parcelId: parcel.parcelId,
        from: parcel.vendorId ? 'store' : 'sender',
        ...(parcel.vendorId && this.vendors.has(parcel.vendorId) ? { name: this.vendors.get(parcel.vendorId).name } : {}),
        size: parcel.size,
        heldUntil: h.until,
        state: this.dropOffHolds.isHeld(h, now) ? 'held' : 'lapsed',
        ...(sameShop ? { sameShop: true } : {}),
        ...(nextStop ? { nextStop } : {}),
        ...(takenBy ? { takenBy } : {}),
      });
    }
    return out;
  }

  /**
   * PLAN VERSUS ACTUAL, lane by lane: every parcel ready to collect in the last `days` (30 unless said) against the plan
   * kept when it was taken in — how many by the time promised, how late the late ones usually were, and how many went
   * through the shops and hubs planned. The late lanes first. Operator-only.
   */
  @Roles('operator')
  @Get('network/plan-vs-actual')
  @ApiQuery({ name: 'days', required: false })
  planVersusActual(@Query('days') days?: string, @Actor() actor?: IntrospectionResult, @Req() req?: { header(name: string): string | undefined }) {
    const window = Math.min(Math.max(Math.round(Number(days)) || 30, 1), 365);
    return { days: window, lanes: this.journeyPlans?.lanes(window, Date.now(), this.monitor.parcelsWithin(readerScope(actor, req))) ?? [] };
  }

  /**
   * What a change to a country TOOK AWAY, worked out from what it could do before and what it can do now — and, where
   * that is anything, everybody registered there is told (CountryNoticeService). Sent after the change, never ahead of it.
   */
  private tellWhatStopped(jurisdiction: string, before: Record<PresenceCapability, boolean>): void {
    const after = this.presence.resolve(jurisdiction);
    const lost = PRESENCE_CAPABILITIES.filter((c) => before[c] && !after.capabilities[c]);
    if (lost.length) void this.countryNotice?.tellLowered({ jurisdiction, level: after.level, lost }).catch(() => undefined);
  }

  // --- phone verification (mandatory at onboarding — control-tower contact + GPS) ---
  // (CODE_NOT_SENT, below the class: one sentence for a code that could not be texted, whichever way it could not.)
  // These six are @Public(): they are the PRE-auth flow. A caller cannot hold an actor token before
  // they have signed up or logged in, and once GLOS_CLIENT_SECRET gates /auth/token (S0) the browser
  // can no longer mint a machine token to reach them either. They must be reachable unauthenticated.

  /**
   * Issue a verification code for a phone. The code comes back in the answer ONLY in a sandbox: anywhere else,
   * handing it to whoever asked would let anyone verify anyone's phone — it has to reach the phone itself, and it
   * goes there as a text (`SmsService`).
   *
   * "SENT" IS SAID ONLY WHEN IT WAS. Off a sandbox with no provider wired in, or when the provider did not take the
   * text, the person is told it could not be sent — not left at a screen waiting for a text that is not coming —
   * and the try is given back (`OtpService.notSent`): they may ask again at once.
   *
   * A number in a country that is not switched on is turned away before a code is made or counted: a text is paid
   * for, and codes asked for to numbers abroad is how that is abused. Switching a country on is what lets its
   * numbers be texted (`SmsService.mayGoTo`) — there is no list beside it.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 15 * 60)
  @Post('auth/phone/request')
  phoneRequest(@Body() dto: PhoneRequestDto): Promise<PhoneCodeSent> {
    return sendPhoneCode({ otp: this.otp, presence: this.presence, persons: this.persons, sms: this.sms }, dto);
  }

  /**
   * 2026-11-16 — THE APPS A PERSON MAY ASK THEIR CODE BY (the plan, D2 and D3): for their number's country, the ones staff
   * offer there and that are set up — WhatsApp, Telegram — in the order the code screen lists them. Nothing about the number
   * itself: a country's choices, the same for every number in it. None where codes do not go.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 15 * 60)
  @Get('auth/phone/ways')
  phoneWays(@Query('phone') phone: string): CodeWays {
    const to = this.otp.phoneFor(phone ?? '');
    if (this.sms && this.sms.sends() && !this.sms.mayGoTo(to)) return { ways: [] };
    return { ways: this.codeRoutes?.ways(to) ?? [] };
  }

  /**
   * 2026-11-17 — A NUMBER CONFIRMED BY TRUECALLER INSTEAD OF A CODE (the owner, of the BRICS nations' own apps: "as recommended …
   * build it"): for a number in a country where it is offered, from an Android phone. The same fences as a code: a country being
   * tested lets only its testers in, and a country not switched on is not confirmed at all.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 15 * 60)
  @Post('auth/truecaller/start')
  truecallerStart(@Body() dto: TruecallerStartDto): TruecallerStart {
    const to = this.otp.phoneFor(dto.phone);
    const testing = this.presence.testingWithout(to);
    if (testing) this.presence.requireTester(testing, to, said('refuse.presence.what.signingInWithTruecaller'));
    if (this.sms?.sends() && !this.sms.mayGoTo(to)) throw refused('PHONE_NOT_SERVED', said('refuse.controller.weCannotConfirmANumberIn'), { field: 'phone' });
    return this.truecallerConfirm().start(dto.phone, dto.lang ?? 'en');
  }

  /** Where a Truecaller confirmation is: the page asks until it is done, by the secret request number only it holds. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(600, 15 * 60)
  @Get('auth/truecaller/:nonce')
  truecallerStatus(@Param('nonce') nonce: string): TruecallerStatus {
    return this.truecallerConfirm().status(nonce);
  }

  /** Where Truecaller reports: opened, declined, or approved with a token. Set as the callback in its developer portal. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(600, 15 * 60)
  @Post('auth/truecaller/callback')
  @HttpCode(200)
  async truecallerCallback(@Body() body: Record<string, unknown>): Promise<{ ok: true }> {
    await this.truecallerConfirm().callback(body);
    return { ok: true };
  }

  /** Confirm the code → marks the phone verified for sign-up. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Post('auth/phone/verify')
  phoneVerify(@Body() dto: PhoneVerifyDto): { verified: boolean; hasPin?: true } {
    const checked = this.otp.verify(dto.phone, dto.code);
    const tester = this.otp.testerConfirms(dto.phone);
    // A code made for an account is taken once: the next phone asks staff for one of its own.
    if (tester) this.presence.dropTesterCode(this.otp.phoneFor(dto.phone));
    // 2026-12-23 — whether this number already opens with a PIN, told only to who has just shown they hold it: a sign-up then asks
    // for that PIN, and a wrong one is refused — it used to be taken as a new PIN in the old one's place.
    const hasPin = (tester || this.otp.isVerified(dto.phone)) && Boolean(this.persons.findByPhone(dto.phone)?.pinHash);
    return { ...checked, ...(hasPin ? { hasPin: true as const } : {}) };
  }

  // --- participant accounts: sign up / sign in / reset (PUDO field apps) ---

  /** Create a participant account + its domain entity (PUDO agent / driver / MDP) → an actor token. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 15 * 60)
  @Post('auth/signup')
  async signup(@Body() dto: SignupDto) {
    // 2026-12-25 — A NUMBER NO ID CARD OR PASSPORT CARRIES is refused here, before anything is made (id-numbers.ts).
    const typed = dto.profile as { agent?: { nationalId?: unknown }; driver?: { nationalId?: unknown } } | undefined;
    refuseUnlikelyIdNumber(dto.role === 'pudo' ? typed?.agent?.nationalId : dto.role === 'driver' ? typed?.driver?.nationalId : undefined, { field: 'nationalId' });
    // EVERY SIGN-UP AGREES (the user, 2026-10-25) — refused before the account or the shop is made.
    // …to the general documents and to those of the country it signs up in.
    const profile = dto.profile as { agent?: { country?: string; physicalAddress?: string }; mdp?: { country?: string; address?: string }; driver?: { jurisdiction?: string } } | undefined;
    const country = catalogueEntry(profile?.agent?.country ?? profile?.mdp?.country ?? profile?.driver?.jurisdiction)?.code ?? countryOfPhone(dto.phone, dto.agreement?.country);
    const agreed = this.agreements?.require(dto.agreement, country);
    // 2026-12-09 (w6-hub) — A SHOP'S TYPED ADDRESS IS PLACED AS AT THE STAFF DOOR (register, below): the address search (the outside
    // geocoder where one is set, the offline gazetteer where not; never a stand-in point), kept to the shop's country. Where neither
    // finds it and the shop dropped no pin of its own, AgentService.register refuses NOT_FOUND before anything is written.
    // 2026-12-09 (w6-hub round 2) — a hub's the same (a second path carries the first one's protections), and how precisely each was
    // found is handed on with the place: a pin is measured only against a street.
    const site = dto.role === 'pudo' ? { address: profile?.agent?.physicalAddress, country: profile?.agent?.country } : dto.role === 'mdp' ? { address: profile?.mdp?.address, country: profile?.mdp?.country } : null;
    const address = site?.address?.trim();
    const found = address && this.places ? await this.places.search(address, [requireCountryCode(site?.country)]) : null;
    // 2026-12-23 — A SHOP'S PAPERS GO IN AT THEIR OWN DOOR (submitKyc), never along with its sign-up: sent here, no picture was asked
    // to be the shop's own, and its invoice details were not asked at all. No app sends them here.
    const made = this.accounts.signup(dto.role === 'pudo' ? { ...dto, profile: { ...dto.profile, kyc: undefined } } : dto, placedFrom(found));
    if (agreed) this.agreements?.record(`account:${made.did}`, agreed, 'auth/signup', country);
    return made;
  }

  /**
   * Sign in with email + password → an actor-scoped token the app carries. The Shop and Hub apps' door (and a
   * courier's who signs in by email).
   *
   * TWO COUNTS. Per ACCOUNT: five wrong passwords lock it (`AccountService`), whoever typed them and from wherever —
   * that is the one a guesser cannot spread out. Per CALLER, here: sixty in a quarter of an hour, which a street of
   * shops behind one mobile network's address fits and one machine working through a list of accounts does not.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Post('auth/login')
  authLogin(@Body() dto: LoginDto) {
    // The password — or, 2026-11-02, the ticket a fingerprint or face on this phone was just checked for, in its place.
    return this.accounts.login(dto.email, dto.password, dto.device, Date.now(), dto.unlock, dto.role);
  }

  /**
   * 2026-11-03 — "YES, IT IS ME" (the owner: "a confirmation mail will ask the user to click the 'yes it is me' button"): the
   * button in the email links a second kind of account to the address it shares — its shop to its store — and it signs in.
   * Public: the email is the proof; the token is long, random and once.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 15 * 60)
  @Post('auth/link/confirm')
  confirmLink(@Body() dto: ConfirmLinkDto) {
    return this.accounts.confirmLink(dto.token);
  }

  /**
   * UNLOCK WITH FINGERPRINT OR FACE, IN PLACE OF A SHOP'S, A HUB'S OR A STORE'S PASSWORD (the owner, 2026-11-02: "ok go
   * ahead with the fingerprint"), step one: what the phone needs to sign — asked by the address and this phone's key.
   * The same shape for every address there is or is not. Limited as the sign-in is.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Post('auth/unlock/options')
  accountUnlockOptions(@Body() dto: AccountUnlockOptionsDto) {
    return this.passkeyDoor().accountUnlockOptions(dto.email, dto.device);
  }

  /**
   * …step two: the phone's answer, for a TICKET — one use, two minutes — that the account's own door (auth/login,
   * vendors/session) takes in place of the password. The password's lock is asked first; a bad answer counts with the
   * wrong passwords. Limited as the sign-in is.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Post('auth/unlock')
  accountUnlock(@Body() dto: AccountUnlockDto) {
    return this.passkeyDoor().accountUnlock(dto.email, dto.device, dto.response as never);
  }

  private truecallerConfirm(): TruecallerService {
    if (!this.truecallerService) throw refused('INVALID_STATE', said('refuse.controller.confirmingANumberByTruecallerIs'));
    return this.truecallerService;
  }

  private passkeyDoor(): PasskeyService {
    if (!this.passkeys) throw refused('INVALID_STATE', said('refuse.controller.unlockingWithFingerprintOrFaceIs'));
    return this.passkeys;
  }

  /**
   * A NEW PHONE OR BROWSER FOR A SHOP, confirmed: the code the sign-in texted to the shop's number, typed here. It is one
   * of the shop's phones from now, and signed in. Counted per caller, as the PIN's own door is; five wrong codes burn it.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('auth/device')
  confirmAccountDevice(@Body() dto: AccountDeviceDto) {
    const signedIn = this.accounts.confirmDevice(dto.challenge, dto.code);
    // Round 40 — a store's app opens on the store, as its own sign-in door answers.
    if (signedIn.role !== 'vendor') return signedIn;
    const vendor = this.vendors.byDid(signedIn.did);
    return vendor ? { ...VendorService.publicView(vendor), email: signedIn.email, hasAccount: true, token: signedIn.token, device: signedIn.device, role: signedIn.role, did: signedIn.did } : signedIn;
  }

  /**
   * 2026-11-03 — A NEW PHONE'S PAIRING CODE (AccountService.startPairing): shown as a QR code for a phone the account already
   * uses to scan. Public, as the sign-in is: the challenge came from the right password.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('auth/device/pair')
  startPairing(@Body() dto: PairChallengeDto) {
    return this.accounts.startPairing(dto.challenge);
  }

  /** The new phone asking, every few seconds, whether its code was scanned: then signed in, answered as a confirmed phone is. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(240, 15 * 60)
  @Post('auth/device/pair/status')
  pairingStatus(@Body() dto: PairChallengeDto) {
    const status = this.accounts.pairingStatus(dto.challenge);
    if (!status.linked || status.role !== 'vendor') return status;
    const vendor = this.vendors.byDid(status.did);
    return vendor ? { ...VendorService.publicView(vendor), email: status.email, hasAccount: true, token: status.token, device: status.device, role: status.role, did: status.did, linked: true } : status;
  }

  /**
   * 2026-11-03 — A HAND-OVER TAKEN: the app of the other kind, opened from "Your SeeBuyGet apps" on the same phone, signs in
   * with the one-time code the first app was given. Answered as a confirmed phone is, so each app enters as it always does.
   */
  /**
   * 2026-11-04 — what a signed-in app carried to the front page's sign-up (AccountService.takeCarry): the details, once, and
   * the number counted as checked, so the sign-up asks no text code for it.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('auth/join-carry')
  takeCarry(@Body() dto: TakeCarryDto) {
    return this.accounts.takeCarry(dto.code);
  }

  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('auth/hand-over')
  takeHandOver(@Body() dto: TakeHandOverDto) {
    const signedIn = this.accounts.takeHandOver(dto.code);
    if (signedIn.role !== 'vendor') return signedIn;
    const vendor = this.vendors.byDid(signedIn.did);
    return vendor ? { ...VendorService.publicView(vendor), email: signedIn.email, hasAccount: true, token: signedIn.token, device: signedIn.device, role: signedIn.role, did: signedIn.did } : signedIn;
  }

  /**
   * Round 40 — A HUB OR A STORE WITH NO NUMBER YET GIVES ONE (one made before they were bound): its sign-in was answered with a
   * challenge, the password having been right; a code goes to the number given, and typed (auth/device) that number is kept.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('auth/device/phone')
  addAccountDevicePhone(@Body() dto: AccountDevicePhoneDto) {
    return this.accounts.addDevicePhone(dto.challenge, dto.phone, Date.now(), dto.via);
  }

  /**
   * 2026-11-16 — THE NEW PHONE'S CODE, ANOTHER WAY (the owner: "they should be given the same choice"): the same code again,
   * by text or by an app offered for the account's number, a minute after the last. Nothing else about the sign-in changes.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('auth/device/again')
  accountDeviceAgain(@Body() dto: AccountDeviceAgainDto) {
    return this.accounts.deviceCodeAgain(dto.challenge, dto.via);
  }

  /**
   * Request a password reset. The token comes back in the answer ONLY in a sandbox: anywhere else it is the
   * credential itself, and returning it would let anyone reset anyone's password. Outside a sandbox the answer is
   * also the same for an email nobody holds, so this route cannot be used to find out which accounts exist.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('auth/forgot')
  authForgot(@Body() dto: ForgotDto, @Req() req?: AskedIn) {
    // 2026-11-27 — the code in the language of the screen that asked for it.
    const issued = this.accounts.forgot(dto.email, dto.role, screenOf(req));
    return isSandbox() ? issued : { sent: true };
  }

  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('auth/reset')
  authReset(@Body() dto: ResetDto) {
    return this.accounts.reset(dto.token, dto.password);
  }

  /**
   * Change your own password — shop, hub, courier account. @Public because it proves itself with the CURRENT
   * password, never with a session. Every other session is signed out; the answer carries a fresh sign-in.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('auth/password')
  changeAccountPassword(@Body() dto: ChangePasswordDto) {
    return this.accounts.changePassword(dto.email, dto.password, dto.newPassword, dto.device, dto.role);
  }

  @SignedIn()
  @Get('module-info')
  @AtTheCounter()
  info(): ModuleInfo {
    return { module: 'PUDO', name: 'PUDO Light — Pick-Up/Drop-Off network', edition: 'Light v1.0 (GLOS Phase 1, emerging markets)', status: 'active' };
  }

  // --- agents (↔ M1 Tiers 1–2) ---

  /**
   * Put a shop on the network WITHOUT its owner signing up — network staff, and on a laptop the seeder. A shop that
   * signs itself up goes through `auth/signup`, with a phone it has proven. This took any valid token: any signed-in
   * driver or store could mint shops.
   */
  @Roles('operator')
  @Post('agents')
  async register(@Body() dto: RegisterAgentDto) {
    // 2026-12-25 — the floor every door holds for an ID number (id-numbers.ts): a second path carries the first one's protections.
    refuseUnlikelyIdNumber(dto.nationalId, { field: 'nationalId' });
    // 2026-12-09 — the owner, S5: staff do not act for a company. Its hours, shelf and map pin are the shop's own, set from its
    // sign-in once it has one; staff sending them are refused whole, by name, so nothing they typed is silently dropped. The shop
    // is placed from its address until it drops its own pin, and its hours and shelf are held to a shop's least when it sends its
    // papers (AgentService.submitKyc).
    const typed = (['openingHours', 'shelf', 'location'] as const).filter((k) => dto[k] !== undefined);
    if (typed.length) throw refused('INVALID_INPUT', said('refuse.controller.theShopSetsItsHoursShelfAndPin'), { field: typed[0] });
    // 2026-12-09 (w2-shop) — WHERE ITS ADDRESS PLACES IT, found as the place search finds an address (the outside geocoder where
    // one is set, the offline gazetteer where not; never a stand-in point), kept to the shop's country. Nothing found is said by
    // AgentService.register, before anything is written: the address is typed fuller, or the nearest town named.
    const address = dto.physicalAddress?.trim();
    const found = address && this.places ? await this.places.search(address, [requireCountryCode(dto.country)]) : null;
    return this.agents.register(dto, placedFrom(found));
  }

  /** A shop sends its papers — a copy of an ID, its trading licence, a photograph of the shop — and they go to staff. */
  @Roles('agent', 'operator')
  @Post('agents/:did/submit-kyc')
  submitKyc(@Param('did') did: string, @Body() dto: SubmitKycDto, @Actor() actor: IntrospectionResult) {
    this.assertAgentActs(did, actor);
    const shop = this.agents.get(did);
    if (shop.status !== 'DRAFT') throw refused('INVALID_STATE', said('refuse.controller.agentIsExpectedDraft', { status: codeSaid('agent', shop.status) }));
    // 2026-12-23 — what its invoices must carry comes first (self-billing.service.ts): no shop starts without it.
    this.selfBilling?.assertDetails('shop', did);
    // EACH PAPER IS A PICTURE THIS SHOP UPLOADED. A name with no file behind it was taken as a paper — the seeder sent
    // three — and staff were then asked to approve a shop on pictures nobody could open. Somebody else's picture is not
    // this shop's paper either. It also makes the sending the shop's own act: staff cannot supply what they then check.
    const papers: Array<[string, 'kyc_id' | 'kyc_licence' | 'shop']> = [[dto.idCopyRef, 'kyc_id'], [dto.tradingLicenceRef, 'kyc_licence'], ...dto.shopPhotoRefs.map((ref): [string, 'shop'] => [ref, 'shop'])];
    for (const [ref, kind] of papers) {
      if (!this.media.adopt(ref, did, { type: 'agent', id: did }, kind)) throw refused('PHOTO_REQUIRED', said('refuse.controller.thatPictureCouldNotBeAttached'));
    }
    return this.shopFor(this.agents.submitKyc(did, dto), actor);
  }

  /** Operator vetting decision — a field token must never approve/reject KYC. */
  @Roles('operator')
  @Post('agents/:did/kyc-decision')
  decideKyc(@Param('did') did: string, @Body() dto: KycDecisionDto, @Actor() actor: IntrospectionResult) {
    throughTheSteps(dto.approve);
    return this.agents.decideKyc(did, dto.approve, auditActor(actor, dto.by), dto.reason, dto.licenceExpiresAt);
  }

  /**
   * Round 40 — A SHOP SENDS ITS RENEWED TRADING LICENCE (the user: "Expiry, notice, grace"): a photograph it took, and the
   * date the licence runs to as it reads it. From the shop's own sign-in and nobody else's — staff or somebody at the counter
   * sending one "for it" would be the checker supplying the thing checked. Waits for staff to read it.
   */
  @Roles('agent')
  @Post('agents/:did/licence-renewal')
  sendShopLicence(@Param('did') did: string, @Body() dto: ShopLicenceRenewalDto, @Actor() actor: IntrospectionResult) {
    this.assertAgentSelf(did, actor, said('refuse.controller.onlyTheShopSendsItsOwn'));
    const a = this.agents.sendLicenceRenewal(did, { copyRef: dto.copyRef, expiresAt: dto.expiresAt });
    return { did, licenceStanding: this.agents.licenceStandingOf(did), ...(a.licenceRenewal ? { licenceRenewal: a.licenceRenewal } : {}) };
  }

  /**
   * Round 40 — staff record the date a shop's trading licence runs to, read off the renewed licence it sent (or the licence
   * on record). The date is the whole of a renewal: a shop whose new parcels had stopped starts them again at once.
   */
  @Roles('operator')
  @Post('agents/:did/licence')
  recordShopLicence(@Param('did') did: string, @Body() dto: ShopLicenceRecordDto, @Actor() actor: IntrospectionResult) {
    const a = this.agents.recordLicence(did, dto.expiresAt, auditActor(actor, dto.by));
    return { did, licence: a.licence, licenceStanding: this.agents.licenceStandingOf(did) };
  }

  /** Round 40 — the licence a shop sent is not accepted, with the reason it is shown; it sends another. */
  @Roles('operator')
  @Post('agents/:did/licence-renewal/refuse')
  refuseShopLicence(@Param('did') did: string, @Body() dto: RefuseLicenceRenewalDto, @Actor() actor: IntrospectionResult) {
    const a = this.agents.refuseLicenceRenewal(did, dto.reason, auditActor(actor, dto.by));
    return { did, licenceStanding: this.agents.licenceStandingOf(did), ...(a.licenceRenewalRefusal ? { licenceRenewalRefusal: a.licenceRenewalRefusal } : {}) };
  }

  /**
   * Record the refundable equipment/starter-kit deposit.
   *
   * STAFF, not the shop. It used to be the shop's own to declare, which made it the second thing in this
   * system a party could say about its own money and have believed. Unlike a top-up it is not a candidate
   * for a payment rail: it is taken once, at onboarding, in cash or in kind, by the person handing over
   * the printer — so the network genuinely is the observer here, and the question the user raised about
   * staff confirming *every* top-up does not arise for something that happens once per shop.
   *
   * It is still a FLAG rather than a posting. A refundable deposit is money we hold and owe back, and it
   * belongs in the books beside the float it must never be mixed with — named as a gap on progress.html
   * rather than guessed at here, because it needs an amount in the sister's own currency and the constant
   * it has today is in dollars.
   */
  @Roles('operator')
  @Post('agents/:did/deposit')
  deposit(@Param('did') did: string) {
    return this.agents.recordDeposit(did);
  }

  /**
   * EVERY COUNTRY, AND WHERE THE NETWORK STANDS IN IT.
   *
   * This used to return only the countries goods may be taken in — nine of the two hundred and forty-three
   * that exist — on the reasoning that a list should not offer a dead end. A driver in the Netherlands
   * showed why that is the wrong reading: a country that is simply ABSENT teaches nobody anything. You
   * cannot tell "we are not there yet" from "this form is broken", and the conclusion they reached was
   * that the product could only be joined through a fleet.
   *
   * So the list is the atlas, and each entry carries its own answer. `joinable` says whether anybody may
   * register there at all; `settles` whether a company of ours handles the money, and `settlesAs` names
   * it. Three states, and a form that shows all three tells somebody exactly where they stand at the
   * country step — which is far earlier, and far kinder, than discovering it at the end of a wizard or,
   * worse, never finding themselves on the list and assuming the fault is theirs.
   *
   * Nothing is loosened by saying more: `joinable` is read off the same presence the server enforces, and
   * registering in a country where it is false is refused exactly as it was before.
   *
   * `name` is the COUNTRY's name for all of them — it was the sister's ("SeeBuyGet Kenya") where one
   * existed, which reads as a company in a list of places and is unscannable among two hundred entries.
   * Who would contract you is a different fact, and it has its own field.
   */
  @Public()
  @Get('countries')
  countries() {
    return COUNTRY_CATALOGUE.map((c) => this.countryRow(c.code, c.name));
  }

  /**
   * ONE COUNTRY, as the list says it — for an app to tell somebody who signed up there before it opened that it is not
   * open yet (COMING, 2026-10-25), without reading every country to find their own.
   */
  @Public()
  @Get('countries/:code')
  country(@Param('code') code: string) {
    const entry = catalogueEntry(code);
    if (!entry) throw refused('NOT_FOUND', said('refuse.controller.noSuchCountry', { code }));
    return this.countryRow(entry.code, entry.name);
  }

  private countryRow(code: string, name: string) {
    const sister = this.entities.forJurisdiction(code);
    const can = this.presence.resolve(code).capabilities;
    return {
      country: code,
      name,
      ...(sister?.currency ? { currency: sister.currency } : {}),
      settles: Boolean(sister),
      ...(sister ? { settlesAs: sister.name } : {}),
      // Sign-ups are taken where the network operates — and where it is COMING (2026-10-25): signed up now, at
      // work the day it opens. `coming` says which of the two, so a form can say it before anybody signs up.
      joinable: can.signUp,
      ...(can.signUp && !can.takeIn ? { coming: true } : {}),
      // 2026-11-13 — TEST MODE: only the numbers on its test list join and work there until it opens to everyone.
      ...(this.presence.testing(code) ? { testing: true } : {}),
    };
  }

  /**
   * WHERE THE VISITOR IS, AS FAR AS A PHONE NUMBER'S COUNTRY CODE GOES (the user, 2026-10-25: "use the country prefix
   * based on geolocation for UX").
   *
   * Cloudflare, which carries the site, reads the country from the visitor's internet address and says it in
   * CF-IPCountry. That is the first guess for the country code beside every phone number box — without asking the
   * phone for its location, a permission prompt on the very first screen. A hint for a form, never a decision: the
   * person changes it in one tap, nothing is kept, and nothing anywhere is allowed or refused by it. XX (unknown) and T1
   * (Tor) are no country; without Cloudflare in front, the web server drops the header (Caddyfile), so the answer is empty.
   */
  @Public()
  @Get('visitor')
  visitor(@Headers('cf-ipcountry') read?: string): { country?: string } {
    const country = catalogueEntry(read)?.code;
    return country ? { country } : {};
  }

  /**
   * ASK TO BE TOLD WHEN THE NETWORK REACHES YOUR COUNTRY.
   *
   * Public, and unverified on purpose: this is evidence for a decision, not an account. A bad address
   * costs one person their answer and nothing else, and making somebody prove a phone before they may
   * say "I would carry freight here" is friction on the cheapest, most useful thing they can give us.
   *
   * A country that is ALREADY open is refused by name rather than thanked for waiting — there is nothing
   * to wait for, and the right answer is the sign-up.
   *
   * COUNTED PER CALLER, because each one sends an email to an address nobody has confirmed: without a count this
   * is a way to make us write to anybody, as often as somebody likes.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('countries/:code/interest')
  registerInterest(@Param('code') code: string, @Body() dto: InterestDto) {
    // 2026-11-13 — a country being tested is not open to the person asking: they wait with everybody else (test mode, T3).
    const asked = code.trim().toUpperCase();
    const open = this.presence.resolve(asked).capabilities.takeIn && !this.presence.testing(asked);
    const note = this.interest.add({ country: code, kind: dto.kind, email: dto.email, message: dto.message }, open);
    const country = catalogueEntry(note.country)?.name ?? note.country;
    void this.mail?.send('interest-received', { address: note.email }, { country: countryShown(country, note.country), kind: note.kind }).catch(() => undefined);
    return { noteId: note.noteId, country: note.country, name: country };
  }

  /** Who is waiting, by country, biggest first — the shape the switch-on decision is actually made in. */
  @Roles('operator')
  @Get('interest')
  interestQueue() {
    return { items: this.interest.byCountry() };
  }

  /** Take a note back. Removed, not flagged: somebody withdrawing has withdrawn. */
  @Roles('operator')
  @Delete('interest/:noteId')
  withdrawInterest(@Param('noteId') noteId: string) {
    this.interest.withdraw(noteId);
    return { noteId, withdrawn: true };
  }

  /**
   * CA1 — every country that exists, with what the network knows of it and where it stands. Public: it is the
   * atlas, not a decision. `priceable` says whether the rate book can convert its currency, which is what
   * switching a country on requires; `spoken` (2026-12-31), whether the apps are written in its main language, the
   * first of `languages`: a company of ours is not ready there before they are.
   */
  @Public()
  @Get('country-catalogue')
  countryCatalogue() {
    return {
      items: COUNTRY_CATALOGUE.map((c) => ({ ...c, priceable: Boolean(this.fx.point(c.currency)), level: this.presence.resolve(c.code).level, spoken: appsSpeak(c.languages[0] ?? 'en') })),
    };
  }

  /**
   * MAY THIS CALLER ACT ON THIS COMPANY — and is it acting as network staff or as the company itself?
   *
   * Two callers reach these routes now. An OPERATOR is network staff and reaches every company, which is
   * what the wildcard scope has always meant. An ENTITY_ADMIN reaches the company its token names and any
   * company under it, which is the org chart asked a question rather than a permission list somebody has
   * to keep in step with it.
   *
   * A company an admin does not reach answers NOT FOUND rather than FORBIDDEN: "you may not touch this"
   * confirms it exists, and which companies a group owns is not a stranger's business.
   */
  /**
   * The name a TWO-PERSON rule records — and outside a sandbox, only a name the network established at sign-in.
   *
   * The shared operator key cannot say who holds it, so its token carries no name and the console used to send one
   * typed beside it. Two typed names are not two people: one person holding the key could approve their own change
   * by typing a colleague's name. On a laptop the typed name is still accepted, so a demo can play both people.
   */
  /** Whoever is READING, as a two-person rule tells them from the one who acted. No account, no key: only their name. */
  private reader(actor: IntrospectionResult | undefined): Signer {
    return { name: actor?.actorName ?? '', ...(actor?.actorName && actor.revocationKey ? { key: actor.revocationKey } : {}) };
  }

  /** Who is acting, for an act a DIFFERENT person must second: their name for the record, their account beside it. */
  private signed(actor: IntrospectionResult, typed?: string): { by: string; byKey: string } {
    const who = staffOf(actor, typed);
    return { by: who.name, byKey: who.key };
  }

  private namedActor(actor: IntrospectionResult, typed?: string): string {
    if (!isSandbox() && !actor?.actorName) {
      throw refused('FORBIDDEN', said('refuse.controller.aDecisionThatNeedsTwoPeople'));
    }
    return auditActor(actor, typed);
  }

  /**
   * CL2a — WHICH COMPANY IS ACTING, for a route where that is the whole access question.
   *
   * A company administrator acts as their own company and cannot name another: the token carries the entity,
   * so naming a different one is refused rather than ignored. Network staff hold no company of their own, so
   * they must say which one they are acting for — there is no sensible default, and defaulting to the first
   * company on the system would put a decision on a real importer's record.
   */
  private actingCompany(actor: IntrospectionResult, typed?: string): string {
    // B1 — somebody acting for a customer's business acts as that business and no other, exactly like an administrator.
    // Whether they are still a member, and may act at all, BusinessMemberGuard has already asked.
    if (actor?.role === 'entity_admin' || actor?.role === 'business') {
      const own = actingTenant(actor);
      if (!own) throw refused('FORBIDDEN', said('refuse.controller.thisSignInCarriesNoCompany'));
      if (typed && typed !== own) throw refused('FORBIDDEN', said('refuse.controller.youActForOneCompanyAnd'));
      return own;
    }
    if (!typed) throw refused('FIELD_REQUIRED', said('refuse.controller.nameTheCompanyYouAreActing'));
    return this.entities.get(typed).entityId;
  }

  /**
   * 2026-12-09 — WHAT A COMPANY DOES ON AN IMPORT, IT DOES ITSELF (the owner: "refuse staff acting for a company"): the importer
   * registers, appoints, accepts and pays; its clearing agent asks for papers, quotes, records holds and the box's clock — each
   * signed in as that company. Staff read every import (actingCompany, the reads) and are refused here by name, before anything
   * is asked of the company. What staff did before keeps its mark, and both parties read "SeeBuyGet staff" there (import-shown.ts).
   */
  private companyActs(actor: IntrospectionResult, typed?: string): string {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.anImportIsItsCompanies'));
    return this.actingCompany(actor, typed);
  }

  private requireReach(actor: IntrospectionResult, entityId: string): void {
    if (actor?.role === 'operator') return;
    if (actor?.role === 'entity_admin' && this.entities.mayAdminister(actor.tenant, entityId)) return;
    // A business reaches itself. It has no parent and is nobody's: the company structure's reach does not apply.
    if (actor?.role === 'business' && actor.tenant === entityId) return;
    throw refused('NOT_FOUND', said('refuse.controller.noSuchCompany', { entityId }));
  }

  /* ------------------------------------------------- how established we are -- */

  /**
   * HOW ESTABLISHED THE NETWORK IS, COUNTRY BY COUNTRY.
   *
   * Read by everybody who has to know what may be promised where, so it is not operator-only: a shop
   * asking whether it may take goods in, and under whose promise, is asking this. What it never
   * carries is money — a level says what is permitted, never what is held.
   */
  @SignedIn()
  @Get('presence')
  @AtTheCounter()
  listPresence() {
    // CA3/CA7 — each country carries the companies standing (or being prepared) there, and whether each is ready.
    return {
      items: this.presence.list().map((p) => ({
        ...p,
        companies: this.entities
          .companies()
          .filter((c) => c.jurisdiction === p.jurisdiction)
          .map((c) => ({ entityId: c.entityId, name: c.name, kind: c.kind, status: c.status ?? 'active', ready: this.readiness.readinessOf(c.entityId).ready })),
      })),
    };
  }

  /**
   * CA1 — a country is switched on only from the catalogue, and only once the network can price in its money:
   * "refuse until mapped", asked of the person deciding instead of discovered at the first price.
   */
  private requirePriceableSwitchOn(jurisdiction: string, level: string): void {
    const country = catalogueEntry(jurisdiction);
    if (!country) throw refused('INVALID_INPUT', said('refuse.controller.notACountryInCatalogue', { country: jurisdiction.toUpperCase() }));
    // Switching ON is the change that lets goods move — not one that only takes sign-ups (COMING, 2026-10-25), which
    // prices nothing and so needs no exchange rate yet.
    const switchingOn = !this.presence.can(country.code, 'takeIn') && Boolean(LEVEL_DEFAULTS[level as PresenceLevel]?.takeIn);
    if (switchingOn && !this.fx.point(country.currency)) {
      throw refused('INVALID_STATE', said('refuse.controller.noExchangeRateYet', { currency: country.currency, country: countryShown(country.name, country.code) }));
    }
  }

  /**
   * 2026-12-16 — NO PARCELS MOVE IN A COUNTRY BEFORE ITS RULE FOR GOODS NOBODY COLLECTS IS IN FORCE (E8; helper K, round 3). A change
   * that would let goods be taken in where they are not now — any level that grants it, or an override that does — is refused while
   * the country's tick list has no confirmed answer for unclaimed goods: the day a parcel is not collected, somebody must know how long
   * it is kept, how its owner is told and what is done after. Asked when it is proposed and again when it is approved, as the rate is.
   * A country already taking goods keeps running (grandfathered, as a new licensing condition commonly applies to new grants and not to
   * operations already lawful): Where we operate shows its rule is missing, and its administrators are told (staff-notice.sources.ts).
   */
  private requireUnclaimedRuleToSwitchOn(jurisdiction: string, level: string, overrides?: Partial<Record<PresenceCapability, boolean>>): void {
    const code = jurisdiction.trim().toUpperCase();
    const country = catalogueEntry(code);
    if (!country || !LEVEL_DEFAULTS[level as PresenceLevel]) return;
    const switchingOn = !this.presence.can(code, 'takeIn') && capabilitiesOf(level as PresenceLevel, overrides).takeIn;
    if (switchingOn && !unclaimedRuleOf(code)) throw refused('INVALID_STATE', said('refuse.controller.noUnclaimedRuleYet', { country: countryShown(country.name, country.code) }));
  }

  /**
   * CA9 — what lowering or closing a country would leave behind, read BEFORE anybody presses it: parcels on shelves
   * there and whose promise they were taken in under, loads starting or ending there, what our companies still owe
   * suppliers there, and who is registered there. Operator-only.
   */
  @Roles('operator')
  @Get('presence/:jurisdiction/impact')
  presenceImpact(@Param('jurisdiction') jurisdiction: string, @Query('level') level?: string) {
    const toLevel = (PRESENCE_LEVELS as readonly string[]).includes(level ?? '') ? (level as PresenceLevel) : 'observed';
    const code = jurisdiction.trim().toUpperCase();
    const current = this.presence.resolve(code).capabilities;
    const next = capabilitiesOf(toLevel);
    return countryImpactOf({
      jurisdiction: code,
      toLevel,
      lost: PRESENCE_CAPABILITIES.filter((c) => current[c] && !next[c]),
      gained: PRESENCE_CAPABILITIES.filter((c) => !current[c] && next[c]),
      shops: this.agents.list().map((a) => ({ did: a.did, country: this.agents.countryOf(a) })),
      parcels: this.parcels.list(),
      stores: this.vendors.list().map((v) => ({ country: v.country })),
      hubs: this.mdps.list().map((m) => ({ did: m.did, country: this.mdps.countryOf(m) })),
      fleets: this.managers.list().map((m) => ({ did: m.did, jurisdiction: m.jurisdiction })),
      couriers: this.drivers.list().map((d) => ({ did: d.did, jurisdiction: d.jurisdiction, managerDid: d.managerDid })),
      freight: this.dispatch.listFreight(),
      payables: this.entities.sisters().map((e) => ({ entityId: e.entityId, name: e.name, currency: e.currency ?? '', outstanding: this.books.outstanding(e.entityId, ACCOUNT_CODES.PAYABLE_PROVIDER) })),
    });
  }

  /** CA2 — changes to a country waiting for a second person, and the ones already decided. Operator-only. */
  @Roles('operator')
  @Get('presence/proposals')
  presenceProposals(@Actor() actor: IntrospectionResult) {
    // `mine` is said per reader, so the console offers "Approve" by ACCOUNT: two colleagues may share a name.
    const reader = this.reader(actor);
    // A switch-on that will publish the country's terms naming its company says so, to the person about to approve it.
    const publishes = (p: { level: string; status: string; jurisdiction: string }) => {
      const terms = p.level === 'established' && p.status === 'pending' ? this.countryTerms?.waitingFor(p.jurisdiction) : undefined;
      // 2026-12-31 — and who wrote them: that person cannot approve it, and is told so with the way out before they press.
      return terms ? { publishes: { title: terms.version.title, company: this.countryTerms!.nameOf(terms.company), writtenBy: terms.version.writtenBy, mine: Boolean(this.documents?.writtenByReader(terms.version.versionId, reader)) } } : {};
    };
    return { items: this.presence.listProposals().map((p) => ({ ...p, mine: this.presence.proposedByReader(p.proposalId, reader), ...publishes(p) })) };
  }

  /** CA2 — the second person approves. Never the proposer; the rate book is asked again if this switches a country on. */
  @Roles('operator')
  @Post('presence/proposals/:proposalId/approve')
  approvePresence(@Param('proposalId') proposalId: string, @Body() dto: PresenceDecisionDto, @Actor() actor: IntrospectionResult) {
    const who = staffOf(actor, dto.by);
    const by = who.name;
    // Everything that could refuse is asked BEFORE anything changes: the second person, the rate book, and — for
    // Established or Partnered — whether the company is ready. Only then is a draft company switched on.
    const proposal = this.presence.assertApprovable(proposalId, by, undefined, who.key);
    this.requirePriceableSwitchOn(proposal.jurisdiction, proposal.level);
    this.requireUnclaimedRuleToSwitchOn(proposal.jurisdiction, proposal.level, proposal.overrides);
    const company = this.requireReadyCompanyFor(proposal.jurisdiction, proposal.level);
    /*
     * THE COUNTRY'S TERMS NAMING THE COMPANY, published by this approval (the user, 2026-10-25: "staff publish that
     * country's own terms naming the company; everyone there is told in the bell and agrees on their next opening;
     * their records move to that company at the same time" — "yes"). Asked here, with the other refusals: the person
     * approving must not be the one who wrote them, as for any version. Published below, once the company is on.
     */
    const terms = proposal.level === 'established' ? this.countryTerms?.waitingFor(proposal.jurisdiction) : undefined;
    if (terms) this.documents?.assertPublishable(terms.version.versionId, who);
    if (company) this.entities.activate(company.entityId, { name: by, byStaff: true });
    // The one promise the waiting list makes, kept by the approval rather than by anybody remembering.
    // After the refusals above and before the change, so a switch-on that is about to be rejected never
    // sends mail — and the list is read now, while the people on it are still marked as waiting.
    /*
     * THE ONE PROMISE THE WAITING LIST MAKES, kept by the approval rather than by anybody remembering.
     *
     * Read BEFORE the change and sent AFTER it. Before, because every refusal above has already had its
     * say and the list must still show these people as waiting; after, because a country is not open
     * until it is, and an email that arrives ahead of the fact is the same false note as a form promising
     * a company that does not exist.
     */
    const waiting = this.interest.waitingFor(proposal.jurisdiction);
    // A change that raises one thing may lower another (an override switched off beside a level going up).
    const before = { ...this.presence.resolve(proposal.jurisdiction).capabilities };
    // Its FIRST opening: everybody registered there signed up while it was coming. A country opened again after being
    // lowered was told what stopped at the time, and is not told it is new.
    const firstOpening = !this.presence.resolve(proposal.jurisdiction).openedAt;
    const levelBefore = this.presence.resolve(proposal.jurisdiction).level;
    // 2026-11-13 — TEST MODE: while only testers use it, the country has not opened to anybody else — nobody is written to;
    // the day the list is lifted is the day it opens to everybody, and they are told then.
    const testingBefore = this.presence.testing(proposal.jurisdiction);
    const decided = this.presence.approve(proposalId, by, undefined, who.key);
    const testingAfter = this.presence.testing(proposal.jurisdiction);
    this.tellWhatStopped(proposal.jurisdiction, before);
    // Its terms, now that the company they name is on. A country that was already open is told who it works with from
    // today, by name; one opening today is told it is open (below), and these are its new terms.
    if (terms) this.documents?.publish(terms.version.versionId, who, undefined, firstOpening ? undefined : { established: { company: this.countryTerms!.nameOf(terms.company) } });
    // A country that opened with nobody of ours behind the money told the people who asked about it "when a company is
    // established there, that changes and we will write again". This is that — to the ones who have not signed up there
    // since: those registered hear it in their app, and by email, with the terms (DocumentNoticeService).
    if (proposal.level === 'established' && levelBefore !== 'established' && !firstOpening && !testingAfter) {
      const company = this.entities.forJurisdiction(proposal.jurisdiction);
      if (company) {
        const companyName = this.countryTerms?.nameOf(company) ?? company.name;
        const registered = new Set((this.countryNotice?.recipientsIn(proposal.jurisdiction) ?? []).map((r) => r.email?.trim().toLowerCase()).filter(Boolean));
        const promised = this.interest.toldWithoutCompany(proposal.jurisdiction);
        const country = catalogueEntry(proposal.jurisdiction)?.name ?? proposal.jurisdiction;
        for (const note of promised.filter((n) => !registered.has(n.email))) {
          void this.mail?.send('country-settles', { address: note.email }, { country: countryShown(country, proposal.jurisdiction), company: companyName, joinUrl: appUrl('home') }).catch(() => undefined);
        }
        this.interest.told(promised.map((n) => n.noteId), 'established');
      }
    }

    const after = this.presence.resolve(proposal.jurisdiction).capabilities;
    const name = catalogueEntry(proposal.jurisdiction)?.name ?? proposal.jurisdiction;
    const sister = this.entities.forJurisdiction(proposal.jurisdiction);
    const opensToPublic = testingBefore && !testingAfter && after.takeIn;
    const opened = !testingAfter && after.takeIn && ((!before.takeIn && firstOpening) || opensToPublic);
    if (waiting.length && after.takeIn && !testingAfter) {
      // Somebody who asked, was told it was coming, and then signed up hears about the opening once: as somebody
      // registered there (below), which also says whether they can start today.
      const registered = new Set(opened ? (this.countryNotice?.recipientsIn(proposal.jurisdiction) ?? []).map((r) => r.email?.trim().toLowerCase()).filter(Boolean) : []);
      for (const note of waiting.filter((n) => !registered.has(n.email))) {
        void this.mail
          ?.send('country-open', { address: note.email }, { country: countryShown(name, proposal.jurisdiction), settles: Boolean(sister), ...(sister ? { company: sister.name } : {}), joinUrl: appUrl('home') })
          .catch(() => undefined);
      }
      // Marked told so a later raise — matched to established — does not repeat the same sentence. The
      // second change deserves its own message, and that is a slice of its own, named in the doc.
      this.interest.told(waiting.map((n) => n.noteId), proposal.level);
    } else if (after.signUp && !before.signUp) {
      // COMING (the user, 2026-10-25): the people who asked can sign up now, and start the day it opens. Told once —
      // the ones told before are left alone — and still waiting for the opening, which tells them again.
      const fresh = waiting.filter((n) => !n.toldAt);
      for (const note of fresh) void this.mail?.send('country-coming', { address: note.email }, { country: countryShown(name, proposal.jurisdiction), joinUrl: appUrl('home') }).catch(() => undefined);
      this.interest.told(fresh.map((n) => n.noteId), 'coming');
    }
    // OPENED: everybody who signed up while it was coming is told it is open, and whether they can start today.
    if (opened) void this.countryNotice?.tellOpened({ jurisdiction: proposal.jurisdiction, level: proposal.level, ...(sister ? { company: sister.name } : {}) }).catch(() => undefined);

    return decided;
  }

  /** CA2 — anyone declines (the proposer withdrawing included), always with a reason. */
  @Roles('operator')
  @Post('presence/proposals/:proposalId/decline')
  declinePresence(@Param('proposalId') proposalId: string, @Body() dto: PresenceDecisionDto, @Actor() actor: IntrospectionResult) {
    return this.presence.decline(proposalId, this.namedActor(actor, dto.by), dto.reason);
  }

  @SignedIn()
  @Get('presence/:jurisdiction')
  @AtTheCounter()
  presenceFor(@Param('jurisdiction') jurisdiction: string) {
    return this.presence.resolve(jurisdiction);
  }

  /**
   * Move a country up or down the ladder. Operator-only, and the change is NAMED: “we launched in
   * Zambia” must be a record with a person on it rather than a deploy.
   *
   * ESTABLISHED cannot be claimed here without a sister that actually transacts there. The service
   * refuses it, because that claim would unlock a Merchant of Record, a float and a claims provision
   * that do not exist.
   */
  @Roles('operator')
  @Post('presence/:jurisdiction')
  setPresence(@Param('jurisdiction') jurisdiction: string, @Body() dto: PresenceDto, @Actor() actor: IntrospectionResult) {
    this.requirePriceableSwitchOn(jurisdiction, dto.level);
    this.requireUnclaimedRuleToSwitchOn(jurisdiction, dto.level, dto.overrides as Partial<Record<PresenceCapability, boolean>> | undefined);
    this.requireReadyCompanyFor(jurisdiction, dto.level);
    // CA2 — a change that raises the country becomes a proposal for a second person; a lowering is applied now — and
    // the people it lowers it for are told.
    const before = { ...this.presence.resolve(jurisdiction).capabilities };
    const result = this.presence.propose({
      // CL1 — the trade terms this country allows, per direction. A term switched ON is a gain like any
      // other, so the service holds it to the same two-person rule.
      incoterms: dto.incoterms,
      jurisdiction,
      level: dto.level,
      // 2026-11-13 — test mode: only the listed numbers use the apps; switched off, the country opens to everybody.
      ...(dto.testersOnly !== undefined ? { testersOnly: dto.testersOnly } : {}),
      overrides: dto.overrides as never,
      note: dto.note,
      ...this.signed(actor, dto.by),
    });
    if (result.applied) this.tellWhatStopped(jurisdiction, before);
    return result;
  }

  /* ------------------------------------------------- test mode: a country's test list -- */

  /** 2026-11-13 — TEST MODE (T2): a country's test list and what was changed on it, newest first. */
  @Roles('operator')
  @Get('presence/:jurisdiction/testers')
  presenceTesters(@Param('jurisdiction') jurisdiction: string): PresenceTesterList {
    return this.presence.testersOf(jurisdiction);
  }

  /** Put somebody on the list. One person is enough — a tester only gets the apps — and the change is kept with their name. */
  @Roles('operator')
  @Post('presence/:jurisdiction/testers')
  addPresenceTester(@Param('jurisdiction') jurisdiction: string, @Body() dto: PresenceTesterDto, @Actor() actor: IntrospectionResult): PresenceTester {
    return this.presence.addTester(jurisdiction, { phone: dto.phone, name: dto.name, role: dto.role }, auditActor(actor, dto.by));
  }

  /**
   * 2026-12-20 — A SIGN-IN CODE FOR A TESTER (foundation/presence/tester-code.ts): shown once here, for staff to send the tester
   * themselves (WhatsApp) while texts cannot go. For a number that already has its account (2026-12-23) it confirms the phone or
   * browser they are on, once; their own PIN is still asked.
   */
  @Roles('operator')
  @Post('presence/:jurisdiction/testers/:phoneHash/code')
  presenceTesterCode(@Param('jurisdiction') jurisdiction: string, @Param('phoneHash') phoneHash: string, @Actor() actor: IntrospectionResult): PresenceTesterCode {
    const held = this.persons.findByHash(phoneHash);
    return { ...this.presence.issueTesterCode(jurisdiction, phoneHash, auditActor(actor), Date.now(), Boolean(held)), ...(held?.pinHash ? { hasPin: true } : {}) };
  }

  /** Take somebody off the list, by the fingerprint the list shows. Their account stays; it waits for the country to open. */
  @Roles('operator')
  @Delete('presence/:jurisdiction/testers/:phoneHash')
  removePresenceTester(@Param('jurisdiction') jurisdiction: string, @Param('phoneHash') phoneHash: string, @Actor() actor: IntrospectionResult): PresenceTesterList {
    this.presence.removeTester(jurisdiction, phoneHash, auditActor(actor));
    return this.presence.testersOf(jurisdiction);
  }

  /* ----------------------------------------------- CA6: the rules of crossing a border -- */

  /** CA6 — every recorded rule between two countries. Read by anybody signed in: a driver needs it as much as staff. */
  @SignedIn()
  @Get('border-rules')
  @AtTheCounter()
  borderRuleList() {
    return { items: this.borderRules.list() };
  }

  /** CA6 — record or replace the rule for one direction. Operator-only, and named. Absent a rule, nothing is permitted. */
  @Roles('operator')
  @Post('border-rules')
  setBorderRule(@Body() dto: BorderRuleDto, @Actor() actor: IntrospectionResult) {
    const { by, ...rule } = dto;
    return this.borderRules.set(rule as never, auditActor(actor, by));
  }

  /* ----------------------------------- CA3–CA5, CA7, CA8: a company, recorded properly -- */

  /**
   * The readiness gate for Established (a company of ours) and Partnered (a partner), asked when the change is
   * proposed and again when it is approved. A company already active has been switched on before and is not asked
   * again; a country with no company at all is refused by the presence, by name.
   */
  private requireReadyCompanyFor(jurisdiction: string, level: string): Entity | undefined {
    if (level !== 'established' && level !== 'partnered') return undefined;
    const found = level === 'established' ? this.entities.sisterRecordFor(jurisdiction) : this.entities.partnerFor(jurisdiction, { includeDraft: true });
    if (!found || found.status !== 'draft') return undefined;
    // 2026-12-31 — several partners in draft there: the one that is ready, where the first on record held up a switch-on for the other.
    const company = level === 'established' ? found : (this.entities.companies().find((e) => e.kind === 'partner' && e.jurisdiction === found.jurisdiction && e.status === 'draft' && this.readiness.readinessOf(e.entityId).ready) ?? found);
    const readiness = this.readiness.readinessOf(company.entityId);
    if (!readiness.ready) {
      const missing = readiness.items.filter((i) => !i.met).map((i) => i.label);
      throw refused('INVALID_STATE', said('refuse.controller.companyNotReadyToSwitchOn', { name: company.name, missing: missing.join('; ') }));
    }
    return company;
  }

  /** CA3/CA7 — create a company of ours or a partner, as a draft. Operator-only: the super-admin side. */
  @Roles('operator')
  @Post('entities')
  createCompany(@Body() dto: CreateCompanyDto, @Actor() actor: IntrospectionResult) {
    return this.entities.createCompany({ kind: dto.kind, jurisdiction: dto.jurisdiction, name: dto.name }, auditHand(actor, dto.by));
  }

  /** CA3 — everything about one company: the record, whether it is ready, its papers, what lapsed, what changed. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('entities/:entityId/record')
  companyRecord(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    const entity = this.entities.get(entityId);
    return {
      entity: { entityId: entity.entityId, name: entity.name, kind: entity.kind, jurisdiction: entity.jurisdiction, currency: entity.currency, status: entity.status ?? 'active', ...holdShown(entity.hold, companyReaderOf(actor)) },
      // Their own public address. A company reading its own record should be able to see the page a
      // shipper reads about them, and until now the only way to learn your own handle was to be an
      // appointed clearing agent and read it off the clearance record.
      ...(this.handleOf(entityId) ? { handle: this.handleOf(entityId) } : {}),
      // WHO KEEPS THIS RECORD: staff until the company is switched on, the company itself from then. A screen offers
      // a change only to whoever that is — the other reads.
      keeper: recordKeeper(entity),
      record: this.entities.recordOf(entityId),
      // The company's own changes to the parts that switch something, each with what it was, what it is, and its paper.
      declarations: this.declarations?.list(entityId).slice(0, 50) ?? [],
      // What has been said against its papers, and what was decided: in full for staff; for the company and the company
      // above it, what was said — never by whom, and never what the reporter attached.
      reports: this.paperReports?.forEntity(entityId, actor?.role === 'operator' ? 'staff' : 'company') ?? [],
      readiness: entity.kind === 'group' ? null : this.readiness.readinessOf(entityId),
      // `mine` is said per reader, so the console offers "Verify" by ACCOUNT: two colleagues may share a name.
      // 2026-12-08 — the company reads its own people's names on its papers, and "SeeBuyGet staff" for ours (company-shown.ts).
      documents: this.companyDocuments.list(entityId).map((d) => documentShown({ ...d, mine: this.companyDocuments.uploadedByReader(d, this.reader(actor)) }, companyReaderOf(actor))),
      obligations: catalogueEntry(entity.jurisdiction)?.obligations ?? [],
      lapses: this.entities.lapsesFor(entity.jurisdiction).filter((l) => l.entityId === entityId),
      // What is running OUT, and what the company's administrators were told about it — beside what has already
      // lapsed, on the one screen every administrator of a company has.
      expiring: this.papersRunningOut(60, new Set([entityId])),
      changes: changesShown(this.entities.changes(entityId, 50), companyReaderOf(actor)),
    };
  }

  /**
   * CA3 — save sections of a company's record. BY WHOEVER KEEPS IT, and by nobody else.
   *
   * Until a company is switched on, that is network staff: entering the record is the readiness check, and it is
   * unchanged. Once it is on, the company keeps its own record (the user, 2026-10-09: "sbg should only interact at
   * dispute") — its administrators save it, and staff no longer can. That refusal is the point, not a side effect:
   * one member of staff who could still type a company's licence date could switch a country off alone, and
   * striking a paper takes two.
   *
   * The parts that switch something do not come through here at all for a company: each changes with its paper,
   * one at a time (`record/declare`).
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/record')
  saveCompanyRecord(@Param('entityId') entityId: string, @Body() dto: CompanyRecordDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    const entity = this.entities.get(entityId);
    const { by, ...patch } = dto;
    if (recordKeeper(entity) === 'staff') {
      if (actor?.role !== 'operator') {
        throw refused('FORBIDDEN', said('refuse.controller.entityNotSwitchedOnStaffEnter', { name: entity.name }));
      }
      return this.entities.updateRecord(entityId, patch as Record<string, unknown>, auditHand(actor, by));
    }
    if (actor?.role === 'operator') {
      throw refused('FORBIDDEN', said('refuse.controller.entitySwitchedOnKeepsRecord', { name: entity.name }));
    }
    if (PAPER_BOUND_SECTIONS.some((section) => (patch as Record<string, unknown>)[section] !== undefined)) {
      throw refused('VALIDATION_FAILED', said('refuse.controller.aLicenceAnInsurancePolicyA'));
    }
    return this.entities.updateRecord(entityId, patch as Record<string, unknown>, auditActor(actor));
  }

  /**
   * ONE CHANGE TO A PART THAT SWITCHES SOMETHING, WITH ITS PAPER — the company's own act, and only the company's.
   * It counts at once; its other administrators and those of the company above it are told.
   */
  @Roles('entity_admin')
  @Post('entities/:entityId/record/declare')
  async declareCompanyChange(@Param('entityId') entityId: string, @Body() dto: CompanyDeclarationDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    // SAID HERE, NOT LEFT TO @Roles: the guard lets a staff token through every labelled route ("operator satisfies
    // everything"), and this is the one act staff must not be able to do — it is a company's licence date, changed alone.
    if (actor?.role !== 'entity_admin') {
      throw refused('FORBIDDEN', said('refuse.controller.aCompanySOwnAdministratorMakes'));
    }
    if (!this.declarations) throw refused('INVALID_STATE', said('refuse.controller.aCompanySOwnChangesAre'));
    const { declaration, document, told } = await this.declarations.declare({
      entityId,
      section: dto.section,
      was: dto.was,
      item: dto.item,
      paper: dto.paperDataUrl ? { kind: dto.paperKind, title: dto.paperTitle, dataUrl: dto.paperDataUrl } : undefined,
      by: auditActor(actor),
      byKey: actor?.revocationKey,
    });
    return { declaration, document, told, record: this.entities.recordOf(entityId) };
  }

  /** CA4 — put a document on record: fingerprinted, versioned, waiting for a second person to verify it. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('entities/:entityId/documents')
  uploadCompanyDocument(@Param('entityId') entityId: string, @Body() dto: CompanyDocumentDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    // A paper a switched-on company keeps ABOUT ITSELF is its own to put on record, and counts when it does: staff do
    // not put one there for it. The papers of one consignment live in the same store and keep their own readers.
    const entity = this.entities.get(entityId);
    const own = recordKeeper(entity) === 'company' && (COMPANY_PAPER_KINDS as readonly string[]).includes(dto.kind);
    if (own && actor?.role === 'operator') {
      throw refused('FORBIDDEN', said('refuse.controller.entitySwitchedOnKeepsPapers', { name: entity.name }));
    }
    return this.companyDocuments.upload({
      entityId,
      kind: dto.kind,
      title: dto.title,
      dataUrl: dto.dataUrl,
      relatesTo: dto.relatesTo,
      expiresAt: dto.expiresAt,
      ...this.signed(actor, dto.by),
      // The side, from the sign-in (2026-12-08): the company reads "SeeBuyGet staff" where staff put it there, never a name.
      ...(actor?.role === 'operator' ? { byStaff: true } : {}),
      declared: own,
    });
  }

  /** CA4 — the file itself, with the fingerprint it was kept under and whether the stored bytes still match it. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('entities/:entityId/documents/:documentId/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  companyDocumentFile(
    @Param('entityId') entityId: string,
    @Param('documentId') documentId: string,
    @Actor() actor: IntrospectionResult,
    @Res({ passthrough: true }) res: Response,
  ): StreamableFile {
    this.requireReach(actor, entityId);
    const file = this.companyDocuments.file(entityId, documentId);
    res.setHeader('X-Fingerprint', file.fingerprint);
    res.setHeader('X-Fingerprint-Intact', String(file.intact));
    res.setHeader('Access-Control-Expose-Headers', 'X-Fingerprint, X-Fingerprint-Intact');
    return new StreamableFile(file.bytes, { type: file.contentType });
  }

  /** CA4 — a second person verifies a document. Never the uploader. */
  @Roles('operator')
  @Post('entities/:entityId/documents/:documentId/verify')
  verifyCompanyDocument(@Param('entityId') entityId: string, @Param('documentId') documentId: string, @Body() dto: DocumentDecisionDto, @Actor() actor: IntrospectionResult) {
    const who = staffOf(actor, dto.by);
    // 2026-12-29 — a partner's papers are verified by somebody else than its contact, who helped it bring them together.
    this.partnerContacts?.refuseContact(entityId, who.key);
    return this.companyDocuments.verify(entityId, documentId, who.name, undefined, who.key);
  }

  /** CA4 — reject a document, always with a reason. */
  @Roles('operator')
  @Post('entities/:entityId/documents/:documentId/reject')
  rejectCompanyDocument(@Param('entityId') entityId: string, @Param('documentId') documentId: string, @Body() dto: DocumentDecisionDto, @Actor() actor: IntrospectionResult) {
    return this.companyDocuments.reject(entityId, documentId, this.namedActor(actor, dto.by), dto.reason);
  }

  /**
   * CA5 — licences and policies lapsing soon, or already lapsed. Soonest first.
   *
   * Network staff see every company's. A COMPANY'S OWN ADMINISTRATOR sees their company's, and those of the companies
   * under it: it is their paper, and until now the list of what was about to stop them was one they could not read.
   * Each row says what the company was last told and when — or that there was NOBODY to tell, which is the one row
   * staff must not miss.
   */
  @Roles('operator', 'entity_admin')
  @Get('companies/expiring')
  expiringCompanyPapers(@Actor() actor: IntrospectionResult, @Query('withinDays') withinDays?: string) {
    const days = Number(withinDays);
    const reach = actor?.role === 'operator' ? undefined : new Set(this.entities.administrable(actor?.tenant).map((e) => e.entityId));
    const within = Number.isFinite(days) && days > 0 ? Math.min(days, 365) : 60;
    return { items: this.papersRunningOut(within, reach) };
  }

  /** CA5 — the papers running out, with what each company was told. Without the watch (a hand-built module) it is the same list, saying nothing of who was told. */
  private papersRunningOut(withinDays: number, reach?: Set<string>) {
    return this.companyPapers ? this.companyPapers.list(Date.now(), withinDays, reach) : this.entities.expiring(Date.now(), withinDays).filter((p) => !reach || reach.has(p.entityId));
  }

  /* ------------------------------------------- CL2a — a container, and its papers -- */

  /**
   * THE IMPORTER'S SIDE and THE AGENT'S SIDE, on one set of routes.
   *
   * Both parties are companies, so both sign in as a company administrator and act as themselves — there is
   * no shared login anywhere in this, and the service decides which side of a consignment the caller is on
   * rather than the route trusting a claim in the body. Network staff reach every consignment, the same
   * reach `requireReach` already gives them over every company record; they are an onlooker on each, and
   * an onlooker is owed nothing and can act on nothing.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports')
  registerImport(@Body() dto: RegisterImportDto, @Actor() actor: IntrospectionResult) {
    const acting = this.companyActs(actor, dto.importerEntityId);
    /*
     * THE TWO PLACES, RESOLVED FROM SAVED SITES. A screen sends ids; staff typing through the API may
     * still send labels, which is why both survive. Resolved here and not in the import service, for the
     * same reason the road leg's are: that service has no business holding an address book.
     */
    const clearsAt = dto.clearanceSiteId ? this.sites.require(acting, dto.clearanceSiteId) : undefined;
    const discharge = dto.dischargeSiteId ? this.sites.require(acting, dto.dischargeSiteId) : undefined;
    return this.imports.register(
      {
        ...dto,
        importerEntityId: acting,
        destPort: clearsAt?.name ?? dto.destPort,
        ...(discharge?.name ?? dto.dischargePort ? { dischargePort: discharge?.name ?? dto.dischargePort } : {}),
      },
      this.namedActor(actor, dto.by),
    );
  }

  /**
   * A COMPANY'S PUBLIC ADDRESS, attached wherever the console names an agent.
   *
   * §6a's page closes the findability gap only if somebody can get to it, and an entity id is not an
   * address. Resolved in the controller rather than inside ImportService on purpose: that service has no
   * business knowing about handles, and giving it the dependency would mean every hand-listed provider
   * spec in this module needs it too — the DI trap this project has already paid for once.
   */
  private handleOf(entityId?: string): string | undefined {
    if (!entityId) return undefined;
    return this.handles.list().find((h) => h.id === entityId)?.handle;
  }

  private withHandles<T extends { agentEntityId?: string }>(row: T): T & { agentHandle?: string } {
    const agentHandle = this.handleOf(row.agentEntityId);
    return agentHandle ? { ...row, agentHandle } : row;
  }

  /** The consignments this company is a party to. Staff naming no company see the network's. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('imports')
  listImports(@Actor() actor: IntrospectionResult, @Query('entityId') entityId?: string): { items: ImportRow[] } {
    const rows = actor?.role === 'operator' && !entityId ? this.imports.list('', { all: true }) : this.imports.list(this.actingCompany(actor, entityId));
    // 2026-12-08 — no name of staff who stood in for a party, for anybody but staff (import-shown.ts).
    return { items: rows.map((r) => importRowShown(this.withHandles(r), importReaderOf(actor))) };
  }

  /**
   * 2026-12-08 — who acts on an import, a quotation or a company's own entry, as the record keeps it: their name, and staff
   * marked where an operator stands in for a company (the staff-names sweep, family D, group 2). Refused before anything is
   * written where the sign-in carries no name, as before.
   *
   * 2026-12-09 — staff no longer stand in for a company at any door that writes with this hand (the owner, S5): each refuses them
   * by name first (companyActs, setContactCard), so it is the company's own person, always. What staff wrote before keeps its
   * staff mark on the record. staff-act-for-none.spec asks every caller as staff.
   */
  private importHand(actor: IntrospectionResult, typed?: string): ImportHand {
    return this.namedActor(actor, typed);
  }

  /** 2026-12-08 — one import as the one asking reads it: staff whole; a party without the names of staff (importShown). */
  private importFor<T extends ImportDetail>(actor: IntrospectionResult | undefined, detail: T): T {
    return importShown(detail, importReaderOf(actor));
  }

  /**
   * WHAT AGENTS HAVE BEEN ASKED FOR AT A PORT — the foreknowledge that separates the user's two imports.
   *
   * Declared BEFORE `imports/:importId`, because a path parameter would otherwise swallow it.
   *
   * Every row is first-hand: it exists only because an agent clearing a real container published it as
   * something they would need. There is no route that accepts a claim about a border from somebody who was
   * not clearing anything, which is how rumour is refused at intake rather than stored at low confidence.
   * It is never phrased as a requirement — we say who asked, how often, and when.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Get('imports/known-papers')
  knownImportPapers(@Query() q: KnownPapersQueryDto): { items: KnownPaper[] } {
    return { items: this.imports.knownPapers(q.country, q.port) };
  }

  /** The agencies that may have to release air cargo in a country, and what each looks at (2026-10-29): the importer or its agent chooses. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('imports/air/agencies')
  importAirAgencies(@Query('country') country?: string): { items: AirAgency[]; source: string } {
    return { items: airAgenciesOf(country), source: AIR_AGENCIES_SOURCE };
  }

  @Roles('operator', 'entity_admin', 'business')
  @Get('imports/:importId')
  importDetail(@Param('importId') importId: string, @Actor() actor: IntrospectionResult, @Query('entityId') entityId?: string): ImportDetail {
    const detail = actor?.role === 'operator' && !entityId ? this.imports.detail(importId, '', { all: true }) : this.imports.detail(importId, this.actingCompany(actor, entityId));
    return this.importFor(actor, this.withHandles(detail));
  }

  /** Appoint a clearing agent — the act that grants them the papers. The importer's decision alone. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/appoint')
  appointClearingAgent(@Param('importId') importId: string, @Body() dto: AppointAgentDto, @Actor() actor: IntrospectionResult): ImportDetail {
    const acting = this.companyActs(actor, dto.entityId);
    const authorise = dto.authorise ? { terms: dto.authorise, signer: this.mandates?.signerOf(actor) } : undefined;
    return this.importFor(actor, this.imports.appoint(importId, dto.agentEntityId, acting, this.importHand(actor, dto.by), Date.now(), authorise));
  }

  /** End it. Immediate, and visible to both sides: the grants are marked revoked, never deleted. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/revoke')
  revokeClearingAgent(@Param('importId') importId: string, @Body() dto: RevokeAgentDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.revoke(importId, this.companyActs(actor, dto.entityId), this.importHand(actor, dto.by), dto.reason));
  }

  /**
   * CL5 — MAY A PHOTOGRAPH BE KEPT HERE, AND WHAT MUST BE AGREED TO FIRST?
   *
   * Asked BEFORE the camera is offered, never after. Somebody who has already photographed a customs
   * document and is then told we cannot hold it has been made to do something they cannot undo — the
   * picture is on their phone either way, and we invited it.
   *
   * The notice travels with the answer so no screen has to keep its own copy of the words, which is how
   * two versions of a consent text start existing.
   */
  @Roles('operator', 'entity_admin', 'business', 'agent', 'driver', 'fleet_manager')
  @Get('field-observations/notice')
  @AtTheCounter()
  observationNotice(@Query('country') country?: string) {
    return { country: country?.toUpperCase(), mayHoldEvidence: this.observations.mayHoldEvidence(country), ...this.observations.notice() };
  }

  /**
   * CL5 — record what you were asked for. First-hand or refused; positive by the shape of the form.
   *
   * Open to the people who are actually at a counter — a driver, a shopkeeping agent, a fleet office, a
   * company administrator — because a form that only staff can fill in collects what staff already know.
   */
  @Roles('operator', 'entity_admin', 'business', 'agent', 'driver', 'fleet_manager')
  @Post('field-observations')
  @AtTheCounter()
  recordFieldObservation(@Body() dto: FieldObservationDto, @Actor() actor: IntrospectionResult) {
    return this.observations.record(
      {
        country: dto.country,
        place: dto.place,
        subject: dto.subject,
        note: dto.note,
        happenedOn: dto.happenedOn,
        firstHand: dto.firstHand,
        evidenceMediaId: dto.evidenceMediaId,
        ...(dto.consentAgreed !== undefined || dto.consentNoticeVersion
          ? { consent: { agreed: Boolean(dto.consentAgreed), noticeVersion: dto.consentNoticeVersion ?? '' } }
          : {}),
      },
      { did: actor?.did ?? actor?.sub ?? 'unknown', name: this.namedActor(actor, dto.by) },
    );
  }

  /** CL5 — what has been observed at a place, newest first by the date it HAPPENED. */
  @Roles('operator', 'entity_admin', 'business', 'agent', 'driver', 'fleet_manager')
  @Get('field-observations')
  @AtTheCounter()
  listFieldObservations(@Query('country') country?: string, @Query('place') place?: string) {
    const items = country ? this.observations.at(country, place) : this.observations.list();
    return { items, basis: OBSERVATION_BASIS };
  }

  /**
   * CL5 — take a photograph back off an observation, keeping the words.
   *
   * Operator-only, and it exists for the two days that will come: a country's answer changing, and
   * somebody photographing a number they meant to cover.
   */
  @Roles('operator')
  @Post('field-observations/:observationId/remove-evidence')
  removeObservationEvidence(@Param('observationId') observationId: string, @Body() dto: RemoveEvidenceDto, @Actor() actor: IntrospectionResult) {
    return this.observations.removeEvidence(observationId, this.namedActor(actor, dto.by), dto.reason);
  }

  /**
   * BL1 — the appointed agent records that customs released the container.
   *
   * The agent's, because they are the party at the counter and the only one who knows. It is what lets a
   * split chain mint its delivery leg: before it, the box is still the state's business.
   */
  /** The railway's note, where the box came inland by rail: the importer's or its agent's — staff read it, and write nothing in their name. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/rail')
  holdImportRail(@Param('importId') importId: string, @Body() dto: RailNoteDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.theRailwaySNoteIsThe'));
    return this.importFor(actor, this.imports.holdRail(importId, this.actingCompany(actor), dto, this.namedActor(actor)));
  }

  /**
   * INLAND BY RAIL (2026-10-29): the rail terminal the box comes to, from the acting company's own places — the importer's
   * or its agent's. Staff write nothing in their name.
   */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/by-rail')
  importByRail(@Param('importId') importId: string, @Body() dto: ImportByRailDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.theRailLegIsTheImporter'));
    const acting = this.actingCompany(actor);
    const site = this.sites.require(acting, dto.terminalSiteId);
    if (site.kind !== 'port' && site.kind !== 'clearance') throw refused('VALIDATION_FAILED', said('refuse.controller.chooseTheRailTerminalFromYour'), { field: 'terminalSiteId' });
    return this.importFor(actor, this.imports.setByRail(importId, acting, { terminal: { label: site.name, location: site.location }, ...(dto.expectedAt ? { expectedAt: dto.expectedAt } : {}), ...(dto.freeDays != null ? { freeDays: dto.freeDays } : {}) }, this.namedActor(actor)));
  }

  /** When the train left the port with the box: the line's clock outside the terminal starts then (2026-10-29). */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/by-rail/left-port')
  importRailLeftPort(@Param('importId') importId: string, @Body() dto: RailArrivalDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.whenTheTrainLeftIsThe'));
    return this.importFor(actor, this.imports.recordRailDeparture(importId, this.actingCompany(actor), dto.at, this.namedActor(actor)));
  }

  /** The railway's arrival notice: the box is at the rail terminal, and the road leg from it opens. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/by-rail/arrived')
  importRailArrived(@Param('importId') importId: string, @Body() dto: RailArrivalDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.theArrivalIsTheImporterS'));
    return this.importFor(actor, this.imports.recordRailArrival(importId, this.actingCompany(actor), dto, this.namedActor(actor)));
  }

  /** By air (2026-10-29): the waybill, the flights, the handler's shed, the cargo and the agencies the goods need. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/air')
  importAir(@Param('importId') importId: string, @Body() dto: ImportAirDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.theAirWaybillIsTheImporter'));
    const acting = this.actingCompany(actor);
    // Live animals (2026-10-30): the place the veterinary officer named, from the acting company's own places.
    const place = dto.animals?.quarantineSiteId ? this.sites.require(acting, dto.animals.quarantineSiteId) : undefined;
    return this.importFor(actor, this.imports.setAir(importId, acting, { ...dto, ...(place ? { quarantine: { label: place.address ?? place.name, location: place.location } } : {}) }, this.namedActor(actor)));
  }

  /** One step of the release by air: the notice of arrival, customs, an agency, the delivery order — with its reference. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/air/release')
  importAirRelease(@Param('importId') importId: string, @Body() dto: ImportAirStepDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.theReleaseIsTheImporterS'));
    return this.importFor(actor, this.imports.recordAirStep(importId, this.actingCompany(actor), dto, this.namedActor(actor)));
  }

  /** 2026-11-01 — the truck's slot at the shed, as the shed gave it to the importer or its agent; told to the driver. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/air/slot')
  importAirSlot(@Param('importId') importId: string, @Body() dto: TerminalSlotChangeDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.theSlotIsTheImporterS'));
    return this.importFor(actor, this.imports.setAirSlot(importId, this.actingCompany(actor), dto, this.namedActor(actor)));
  }

  /** The importer's word to send the truck before the release — with why, and that the waiting is its own. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/air/collect-anyway')
  importAirCollectAnyway(@Param('importId') importId: string, @Body() dto: ImportAirAnywayDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.onlyTheImporterDecidesToSend'));
    return this.importFor(actor, this.imports.collectAirAnyway(importId, this.actingCompany(actor), dto, this.namedActor(actor)));
  }

  /** The importer's word to send the truck before the arrival notice — with why. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/by-rail/collect-anyway')
  importRailCollectAnyway(@Param('importId') importId: string, @Body() dto: RailCollectAnywayDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.onlyTheImporterDecidesToSend2'));
    return this.importFor(actor, this.imports.collectAnyway(importId, this.actingCompany(actor), dto.reason, this.namedActor(actor)));
  }

  /** The forwarder's FIATA bill or waybill the goods came under: the importer's or its agent's to keep (2026-10-29). */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/fbl')
  holdImportFbl(@Param('importId') importId: string, @Body() dto: FblDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.theBillIsTheImporterS'));
    return this.importFor(actor, this.imports.holdFbl(importId, this.actingCompany(actor), dto, this.namedActor(actor)));
  }

  /** What the importer or its agent saw on FIATA's page for an electronic bill, with the result attached: their word, never ours. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/fbl/verified')
  importFblVerified(@Param('importId') importId: string, @Body() dto: FblVerifiedDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.whatFiataSPageShowedIs'));
    return this.importFor(actor, this.imports.verifyFbl(importId, this.actingCompany(actor), dto, this.namedActor(actor)));
  }

  /** The railways we know, and whether we have read what each one's note must carry. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('rail/railways')
  railways(): RailwayList {
    return { items: railwayRows() };
  }

  /** A draft rail note, checked against the law of its lane before it is held. Nothing is written. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('rail/check')
  railCheck(@Body() dto: RailCheckDto): RailNoteCheckView {
    return checkRailNote({ ...dto, from: dto.from.toUpperCase(), to: dto.to.toUpperCase() });
  }

  /** 2026-12-11 — part 4: the appointed agent records a step of the clearance; the importer is told. Staff read it and record none. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/steps')
  recordImportStep(@Param('importId') importId: string, @Body() dto: ClearanceStepDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.anImportIsItsCompanies'));
    return this.importFor(actor, this.imports.recordStep(importId, this.actingCompany(actor), dto, this.importHand(actor, dto.by)));
  }

  /** 2026-12-11 — part 4: a step taken back, with why; it stays on the file, marked. */
  @Roles('entity_admin', 'business')
  @Post('imports/:importId/steps/:key/withdraw')
  withdrawImportStep(@Param('importId') importId: string, @Param('key') key: string, @Body() dto: WithdrawClearanceStepDto, @Actor() actor: IntrospectionResult): ImportDetail {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.anImportIsItsCompanies'));
    return this.importFor(actor, this.imports.withdrawStep(importId, this.actingCompany(actor), key, dto.reason, this.importHand(actor, dto.by)));
  }

  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/released')
  recordImportRelease(@Param('importId') importId: string, @Body() dto: ReleaseDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.recordRelease(importId, this.companyActs(actor, dto.entityId), this.importHand(actor, dto.by)));
  }

  /**
   * BL1 — a carrier's permission to move uncleared goods, and the register of them.
   *
   * Operator-recorded. A carrier stating their own transit licence would be the only paper on this
   * network nobody else ever looks at, and this one decides whether somebody's uncleared cargo may be
   * put on their truck — so it goes through the same desk that already records a lapsed driving licence.
   */
  @Roles('operator')
  @Post('carriers/:carrierDid/transit-authorities')
  declareTransitAuthority(@Param('carrierDid') carrierDid: string, @Body() dto: TransitAuthorityDto, @Actor() actor: IntrospectionResult) {
    return this.transit.declare({ carrierDid, country: dto.country, reference: dto.reference, expiresAt: dto.expiresAt }, this.namedActor(actor, dto.by));
  }

  @Roles('operator', 'entity_admin', 'business')
  @Get('carriers/:carrierDid/transit-authorities')
  listTransitAuthorities(@Param('carrierDid') carrierDid: string, @Actor() actor: IntrospectionResult) {
    // 2026-12-08 — staff record and withdraw every one: a company reads neither name (import-shown.ts).
    const reader = importReaderOf(actor);
    return { items: this.transit.list(carrierDid).map((a) => transitShown(a, reader)), basis: TRANSIT_BASIS };
  }

  @Roles('operator')
  @Post('carriers/:carrierDid/transit-authorities/:authorityId/withdraw')
  withdrawTransitAuthority(@Param('authorityId') authorityId: string, @Body() dto: WithdrawTransitDto, @Actor() actor: IntrospectionResult) {
    return this.transit.withdraw(authorityId, this.namedActor(actor, dto.by), dto.reason);
  }

  /** The agent publishes what they will need. We never assert this list — see the service. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/required')
  publishRequiredPapers(@Param('importId') importId: string, @Body() dto: PublishRequiredDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.publishRequired(importId, this.companyActs(actor, dto.entityId), dto.items, this.importHand(actor, dto.by)));
  }

  /** The importer attaches one of their own papers. There is deliberately no upload on this route. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/supply')
  supplyRequiredPaper(@Param('importId') importId: string, @Body() dto: SupplyPaperDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.supply(importId, this.companyActs(actor, dto.entityId), dto.key, dto.documentId, this.importHand(actor, dto.by)));
  }

  /** The agent ticks one off. An expired paper is refused HERE, not at the counter. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/required/:key/accept')
  acceptRequiredPaper(@Param('importId') importId: string, @Param('key') key: string, @Body() dto: PaperDecisionDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.accept(importId, this.companyActs(actor, dto.entityId), key, this.importHand(actor, dto.by)));
  }

  /** Send one back, always with a reason. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/required/:key/reject')
  rejectRequiredPaper(@Param('importId') importId: string, @Param('key') key: string, @Body() dto: PaperDecisionDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.reject(importId, this.companyActs(actor, dto.entityId), key, this.importHand(actor, dto.by), dto.reason));
  }

  /**
   * Read a shared paper. The grant decides, and the same rule serves this route and the screens.
   *
   * A document the caller may not read answers NOT FOUND rather than FORBIDDEN: the alternative confirms to
   * somebody probing that a document with this id exists on a company they cannot see.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Get('imports/:importId/documents/:documentId/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  importDocumentFile(
    @Param('importId') importId: string,
    @Param('documentId') documentId: string,
    @Actor() actor: IntrospectionResult,
    @Res({ passthrough: true }) res: Response,
    @Query('entityId') entityId?: string,
  ): StreamableFile {
    const reader = actor?.role === 'operator' && !entityId ? '' : this.actingCompany(actor, entityId);
    const found = this.imports.readableDocument(importId, reader, documentId);
    const file = this.companyDocuments.file(found.entityId, found.documentId);
    res.setHeader('X-Fingerprint', file.fingerprint);
    res.setHeader('X-Fingerprint-Intact', String(file.intact));
    res.setHeader('Access-Control-Expose-Headers', 'X-Fingerprint, X-Fingerprint-Intact');
    return new StreamableFile(file.bytes, { type: file.contentType });
  }

  /* ------------------------------------- CL2b — paying the agent, and the road leg -- */

  /** CL2b — the agent names their price. Allowed even where we cannot handle the money: it is their agreement. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/fee')
  quoteClearanceFee(@Param('importId') importId: string, @Body() dto: QuoteClearanceFeeDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.quoteFee(importId, this.companyActs(actor, dto.entityId), dto.amount, dto.note, this.importHand(actor, dto.by), Date.now(), { currency: dto.currency, reference: dto.reference, lines: dto.lines }));
  }

  /** CL2b — the importer agrees the figure. Nothing moves here; agreeing is not paying. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/fee/accept')
  acceptClearanceFee(@Param('importId') importId: string, @Body() dto: AcceptClearanceFeeDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.acceptFee(importId, this.companyActs(actor, dto.entityId), this.importHand(actor, dto.by)));
  }

  /**
   * CL2b — the importer or the agent says the fee is paid, or back to open (2026-10-04: we do not manage the agent's
   * fee; we keep the quotation). Recorded by name with their reference. Nothing moves through our books.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/fee/status')
  setClearanceFeeStatus(@Param('importId') importId: string, @Body() dto: ClearanceFeeStatusDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.setFeeStatus(importId, this.companyActs(actor, dto.entityId), dto.status, this.importHand(actor, dto.by), dto.reference));
  }

  /* --------------------------------------- CL4 — what the state did, and the record -- */

  /**
   * Record that the state did something to this container: selected it, examined it, queried the papers.
   *
   * §6 divides a clearing agent's record in two, and this is the half that is NOT their doing. It is
   * recorded, shown and labelled as such — and never blended, because blending is what makes bribery look
   * like competence. Either party may record one; in practice the agent, who is the one standing there.
   *
   * That makes it self-serving by construction, so it is built like a road-hazard dispute: attributed,
   * visible to the other party at once, answerable BESIDE rather than instead, and never erased.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/customs-holds')
  recordCustomsHold(@Param('importId') importId: string, @Body() dto: RecordCustomsHoldDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.recordCustomsHold(
      importId,
      this.companyActs(actor, dto.entityId),
      { kind: dto.kind as never, at: dto.at, note: dto.note },
      this.importHand(actor, dto.by),
    ));
  }

  /** The other party's account of the same hold. Never a deletion — see the service. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/customs-holds/:holdId/answer')
  answerCustomsHold(@Param('importId') importId: string, @Param('holdId') holdId: string, @Body() dto: AnswerCustomsHoldDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.answerCustomsHold(importId, this.companyActs(actor, dto.entityId), holdId, dto.stance as never, dto.note, this.importHand(actor, dto.by)));
  }

  /** It ended. Once: a release date that moves is not a record. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/customs-holds/:holdId/release')
  releaseCustomsHold(@Param('importId') importId: string, @Param('holdId') holdId: string, @Body() dto: ReleaseCustomsHoldDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.imports.releaseCustomsHold(importId, this.companyActs(actor, dto.entityId), holdId, dto.at));
  }

  /**
   * ONE CLEARING AGENT'S RECORD — theirs to read about themselves, and an operator's to read about them.
   *
   * The same object the public profile page carries, so an agent's own copy cannot differ from what a
   * shipper reads: a record handed down is a verdict, one both parties hold is an account. The public page
   * is the other route to this, and the drive compares the two payloads field for field.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Get('entities/:entityId/clearance-record')
  clearanceRecord(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ClearanceRecordResponse {
    const me = this.actingCompany(actor, entityId);
    const handle = this.handleOf(me);
    // Their own page's address travels with their own copy: "the same thing a shipper reads" is a claim
    // somebody should be able to go and check.
    // 2026-12-08 — the company reads who of its own people wrote it, never a name of staff (import-shown.ts).
    const offer = this.imports.offerOf(me);
    const shown = offer ? offerShown(offer, this.entryReader(actor, me)) : undefined;
    const conduct = this.conductOf(me);
    return { record: this.imports.agentRecord(me), measured: AGENT_MEASURED, ...(handle ? { handle } : {}), ...(shown ? { offer: shown } : {}), ...(conduct ? { conduct } : {}) };
  }

  /**
   * CL7 — SAY WHAT KIND OF BOX IT IS, AND WHAT IS IN IT.
   *
   * The question this answers: an open top and a 40ft high-cube used to book identically, as did a
   * food-grade tank and a crude-oil tank. Everything about the BOX is now derived from its ISO code —
   * height, roof, the bodies that can carry it, the gear that lifts it — and everything about the GOODS
   * is DECLARED, because no code distinguishes edible oil from gas oil and reading it out of a
   * description would be us classifying goods. Same line as duty: regulated, and not ours to draw.
   *
   * The importer's, because the goods are theirs.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/cargo')
  declareImportCargo(@Param('importId') importId: string, @Body() dto: DeclareCargoDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.withHandles(
      this.imports.declareCargo(
        importId,
        this.companyActs(actor, dto.entityId),
        {
          containerNo: dto.containerNo,
          cscPlateDate: dto.cscPlateDate,
          containerType: dto.containerType,
          natureCode: dto.natureCode,
          cargoHeightM: dto.cargoHeightM,
          tank: dto.tank,
          dangerous: dto.dangerous,
        },
        this.namedActor(actor, dto.by),
      ),
    ));
  }


  /* ------------------------- Y0 + Y1 — the box is somebody else's, and a clock runs on it -- */

  /**
   * WHEN IT LANDED — the demurrage clock's start, and the one date here that a person has to state.
   *
   * Detention is derived: the out-gate is our own road leg's pickup, so the leg we mint is literally what
   * starts it. An arrival is somebody else's event and nothing in this system watches a vessel berth, so
   * it is recorded with a name against it — and until it is, the clock says in words that demurrage is
   * not running rather than counting from an ETA that was a guess.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/box/arrived')
  recordBoxArrival(@Param('importId') importId: string, @Body() dto: BoxArrivedDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.withHandles(
      this.imports.recordBoxArrival(importId, this.companyActs(actor, dto.entityId), dto.at, this.namedActor(actor, dto.by)),
    ));
  }

  /**
   * HOW MANY FREE DAYS THE IMPORTER SAYS THEY WERE GIVEN — the importer's alone, and a claim.
   *
   * Not an access decision but a truthfulness one: the free days are in a contract between them and the
   * shipping line that we have never seen, so nobody else is in a position to state the figure. We carry
   * it, attribute it, and count — and we never compute what being late costs, because that is the duty
   * line again and the penalty lands on somebody who is not us.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/box/free-days')
  claimBoxFreeDays(@Param('importId') importId: string, @Body() dto: BoxFreeDaysDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.withHandles(
      this.imports.claimBoxFreeDays(importId, this.companyActs(actor, dto.entityId), dto.kind as never, dto.days, this.importHand(actor, dto.by)),
    ));
  }

  /**
   * HOW THE SPELL ENDED: returned, or BOUGHT — and the second is why this takes a kind at all.
   *
   * Containers are traded goods, sold in the market and very often never returned, so "returned" is one
   * ending of three rather than the only exit. The clock stops on a recorded fact with a name and a date,
   * and never on somebody dismissing an alarm: an alarm a person can wave away teaches them to wave away
   * the next one, and the next one is the bill this exists to prevent.
   *
   * Either party may record it, and usually the agent will — they booked the box, they owe the return and
   * they are the one standing at the depot gate.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/box/ending')
  endBox(@Param('importId') importId: string, @Body() dto: BoxEndingDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.withHandles(
      this.imports.endBox(
        importId,
        this.companyActs(actor, dto.entityId),
        dto.kind as never,
        { at: dto.at, where: dto.where, note: dto.note },
        this.importHand(actor, dto.by),
      ),
    ));
  }


  /**
   * Y2 — POST THE LEG HOME, laden or empty, to the same board as any other load.
   *
   * The leg a laden run inland always implies and that nothing modelled: no driver was ever offered it,
   * the agent arranged it by telephone, and the board whose whole subject is repositioning could not see
   * it. It is very often NOT empty — a box is a dry lockable body, so cargo goes portward inside it — and
   * when it is empty it says so, because a driver who learns at the quay that there was nothing to carry
   * is a driver who stops taking container work.
   *
   * The weight is the box's own tare on an empty run, and it is asked for rather than invented: an empty
   * container is not a light one, and the figure is painted on the door.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/box/return-leg')
  mintReturnLeg(@Param('importId') importId: string, @Body() dto: BoxReturnLegDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.withHandles(
      this.imports.mintReturnLeg(
        importId,
        this.companyActs(actor, dto.entityId),
        {
          depotLabel: dto.depotLabel,
          depotLocation: dto.depotLocation as never,
          fromLabel: dto.fromLabel,
          fromLocation: dto.fromLocation as never,
          weightKg: dto.weightKg,
          cargo: dto.cargo,
          depotEntityId: dto.depotEntityId,
        },
        this.namedActor(actor, dto.by),
      ),
    ));
  }


  /**
   * Y3 — SAY WHAT THE BOX LOOKED LIKE AT A GATE, beside whatever is already recorded there.
   *
   * The driver's half needs nobody: a securement photograph at pickup and a delivery photograph at the
   * depot are already demanded by the freight flow, and on a container leg what the driver took over IS
   * the box. This is the other half — the importer who says the hole was there before it was loaded, the
   * agent who says it was not — added BESIDE, never over, with nothing adjudicating the two.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/box/interchange')
  recordInterchange(@Param('importId') importId: string, @Body() dto: BoxInterchangeDto, @Actor() actor: IntrospectionResult): ImportDetail {
    return this.importFor(actor, this.withHandles(
      this.imports.recordInterchange(
        importId,
        this.companyActs(actor, dto.entityId),
        actor?.did ?? '',
        { side: dto.side as never, stance: dto.stance as never, note: dto.note, photoIds: dto.photoIds },
        this.importHand(actor, dto.by),
      ),
    ));
  }

  /**
   * ONE PHOTOGRAPH OF THIS BOX AT A GATE — and this route exists because of who took it.
   *
   * The driver owns those bytes, and the media module serves them to their owner and to an operator. That
   * is exactly useless here: the whole point of photographing a container at a gate is that the OTHER
   * party can look at it when the argument starts. So the read is widened, and no wider than the record
   * itself — this box, this spell, and the two parties to it, with the citation as the permission.
   *
   * A photograph the caller may not read answers NOT FOUND rather than FORBIDDEN, for the same reason the
   * document route does: the alternative confirms to somebody probing that it exists.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Get('imports/:importId/box/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  boxPhoto(
    @Param('importId') importId: string,
    @Param('mediaId') mediaId: string,
    @Actor() actor: IntrospectionResult,
    @Query('entityId') entityId?: string,
    @Query('variant') variant?: string,
  ): StreamableFile {
    const operator = actor?.role === 'operator' && !entityId;
    const reader = operator ? '' : this.actingCompany(actor, entityId);
    const id = this.imports.readableBoxPhoto(importId, reader, mediaId, { all: operator });
    const { bytes, contentType } = this.media.blob(id, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /**
   * EVERY BOX WE HAVE BEEN TOLD ABOUT, with its clock. Operator-only, because it spans companies.
   *
   * The per-container view is on the consignment and both parties see it. This one is the network's own
   * question — which boxes are out, and which are running out of time — and it is a read with no verdict
   * in it: no ranking, no charge, and the sentence each box carries says whose numbers produced it.
   */
  @Roles('operator')
  @Get('boxes')
  boxesOut(): { items: ContainerBoxView[] } {
    return { items: this.imports.boxesOut() as ContainerBoxView[] };
  }

  /**
   * The boxes this network books, with their real measurements. @Public — it is a catalogue, not data.
   *
   * Sent rather than mirrored into every client for the reason every derived table here is sent: two
   * copies of one table drift, and the copy on the screen drifts silently.
   */
  @Public()
  @Get('container-types')
  containerTypes(): { items: ContainerTypeSpec[] } {
    return { items: CONTAINER_TYPES };
  }



  /**
   * A COMPANY'S OWN ENTRY: how to reach them, written by them and changed by them whenever they like.
   *
   * The gap this closes was one the yard finder made: it said the next step was a telephone call and then
   * printed no telephone number. The clearing-agent directory had the same hole. So there is ONE card per
   * company — carried by the yard finder, the agent directory and the public page — because a telephone
   * number kept in three places drifts in two of them.
   *
   * A MERGE, so correcting a number does not drop the website; an empty string clears a field. Shapes are
   * checked and choices never are: we do not ring it, write to it, or open the site. And it is PUBLISHED,
   * which is the point of writing one — so it wants the gate's number rather than somebody's private one.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('entities/:entityId/contact')
  setContactCard(@Param('entityId') entityId: string, @Body() dto: ContactCardDto, @Actor() actor: IntrospectionResult): ContactCardView {
    // 2026-12-09 — written by the company itself (the owner, S5: staff do not act for a company): staff read the card (contactCard)
    // and are refused here by name. A card staff wrote before keeps its mark, and the company reads "SeeBuyGet staff" there.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCompanyWritesItsOwnEntry'));
    const own = this.actingCompany(actor, entityId);
    if (own !== entityId) throw refused('FORBIDDEN', said('refuse.controller.aCompanySOwnEntryIs'));
    const card = this.contacts.set(
      own,
      { contactName: dto.contactName, phone: dto.phone, phoneAlt: dto.phoneAlt, deskPhone: dto.deskPhone, email: dto.email, website: dto.website, address: dto.address, location: dto.location, hours: dto.hours, visitDays: dto.visitDays, visitFrom: dto.visitFrom, visitTo: dto.visitTo, visitHoursByDay: dto.visitHoursByDay, closedDates: dto.closedDates, visitorsPerHour: dto.visitorsPerHour },
      this.importHand(actor, dto.by),
    );
    return { ...contactShown(card, this.entryReader(actor, own)), basis: CONTACT_BASIS } as never;
  }

  /** 2026-12-08 — who reads a company's own entry: staff, the company itself, or anybody else (import-shown.ts). */
  private entryReader(actor: IntrospectionResult | undefined, ownerId: string): EntryReader {
    return entryReaderOf(actor, ownerId, actor?.role === 'operator' ? undefined : actingTenant(actor));
  }

  /** Their card as it stands, for the screen that edits it. The same object every directory shows. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('entities/:entityId/contact')
  contactCard(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ContactCardView {
    const own = actor?.role === 'operator' ? this.entities.get(entityId).entityId : this.actingCompany(actor, entityId);
    // The whole card, the desk number too: this is the screen that edits it.
    const card = this.contacts.own(own);
    if (!card) throw refused('NOT_FOUND', said('refuse.controller.thatCompanyHasWrittenNoEntry'));
    // 2026-12-08 — the company reads who of its own people wrote it, never a name of staff (import-shown.ts).
    return { ...contactShown(card, this.entryReader(actor, own)), basis: CONTACT_BASIS } as never;
  }

  /* ------------------------------ Y4 — a yard that wants to be findable, and what is coming to it -- */

  /**
   * A YARD OPTS IN. A claim, exactly as a clearing agent's advertisement is one: attributed, dated, and
   * never checked, because we run no yards and have nothing to check it against.
   *
   * WHAT THIS IS NOT is the more interesting half. Yard management is mainly smart planning — where to put
   * a box so it is not moved twice — and that needs the yard's geometry, the rules that bind a slot to a
   * box (a powered row for a reefer, segregation distances for dangerous goods, tier weights, ground
   * bearing) and the departure order. The first two are a model of a site we have never seen, and getting
   * a segregation distance wrong is the kind of advice that hurts somebody. So the layout stays theirs.
   * The departure side is ours already, because the leg home is on the board.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots')
  declareDepot(@Body() dto: DeclareDepotDto, @Actor() actor: IntrospectionResult): YardEntryShown<EmptyDepot> {
    // 2026-12-09 — a yard opts itself in (the owner, S5): staff are refused by name before anything is written.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aYardKeepsItsOwnRegister'));
    const depot = this.depots.declare(
      this.actingCompany(actor, dto.entityId),
      { placeLabel: dto.placeLabel, country: dto.country, location: dto.location as never, note: dto.note },
      this.yardHand(actor, dto.by),
    );
    return entryShown(depot, this.yardReader(actor, depot.entityId));
  }

  /** It stopped holding empties. Marked, never deleted — it held them last month. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/close')
  closeDepot(@Param('entityId') entityId: string, @Body() dto: ByDto, @Actor() actor: IntrospectionResult): YardEntryShown<EmptyDepot> {
    const yard = this.depotKeeperActs(actor, entityId);
    return entryShown(this.depots.close(yard, this.yardHand(actor, dto.by)), this.yardReader(actor, yard));
  }

  /**
   * THE FINDER — alphabetical, never ranked, for the same reason the agent directory refused a league
   * table: an ordering is a judgement, and a yard that learns how to climb a list will climb it.
   *
   * Counts travel and the numbers do not. Which boxes are standing in a yard is a map of somebody else's
   * assets, and it serves nobody who is deciding where to drive — what they need is which yards exist,
   * near where, and whether there is anything in them. The next step is a telephone call.
   */
  // 2026-12-02 — and a fleet: hauliers are the ones who drive to a yard, and their app had no way to find one.
  @Roles('operator', 'entity_admin', 'business', 'fleet_manager')
  @Get('depots')
  findDepots(
    @Actor() actor: IntrospectionResult,
    @Query('country') country?: string,
    @Query('q') q?: string,
    @Query('type') type?: string,
    @Query('line') line?: string,
    @Query('service') service?: string,
  ): DepotListResponse {
    return {
      // 2026-12-08 — each row as the one asking reads it: staff whole; the yard its own people's names; anybody else none (yard-shown.ts).
      items: this.depots.list({ country, text: q, type, line, service }).map((d) => entryShown(d, this.yardReader(actor, d.entityId))) as never,
      basis: 'Alphabetical by name, never ranked. Each yard’s counts are its own claim and our own derivation, kept apart.',
    };
  }

  /**
   * ONE YARD'S REGISTER: what it says is there, what we derived, and what is on its way.
   *
   * The yard's own, and an operator's. Not a participant's: the box-level list is an inventory of another
   * company's assets, and the finder above already answers the question a haulier actually has.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Get('depots/:entityId/register')
  depotRegister(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): DepotRegisterView {
    const yard = this.requireDepotKeeper(actor, entityId);
    return this.registerFor(this.depots.registerOf(yard), actor);
  }

  /**
   * The yard says a box is standing there — with the position IN THEIR OWN WORDS, if they keep one.
   *
   * "C-12, third row" is their handwriting, kept so a haulier can be told where to drive and a gate man
   * can find the box. Recording a position and assigning one are different jobs and only the first is
   * honestly ours, which is the whole of the layout argument in one field.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/boxes')
  depotSays(@Param('entityId') entityId: string, @Body() dto: DepotBoxDto, @Actor() actor: IntrospectionResult): DepotRegisterView {
    const register = this.depots.say(
      this.depotKeeperActs(actor, entityId),
      dto.containerNo,
      { position: dto.position, note: dto.note, typeCode: dto.typeCode, line: dto.line, condition: dto.condition },
      this.yardHand(actor, dto.by),
    );
    return this.registerFor(register, actor);
  }

  /**
   * 2026-12-02 — THE GATE (the owner: "professionalise the yard"). A box comes in: what it is, whose it is, its state,
   * the truck and driver that brought it, who it came from, and photographs taken there. Refused whole where the box
   * is already standing in this yard.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/gate/in')
  depotGateIn(@Param('entityId') entityId: string, @Body() dto: DepotGateDto, @Actor() actor: IntrospectionResult): DepotRegisterView {
    const yard = this.depotKeeperActs(actor, entityId);
    // Made for an announced visit: asked first whether that visit may be ticked off, and ticked off once the box is in.
    if (dto.arrivalId) this.depotArrivals.requireAccepted(yard, dto.arrivalId);
    const register = this.depots.gateIn(yard, { ...dto, photoRefs: this.gatePhotos(dto, actor) }, this.yardHand(actor, dto.by));
    if (dto.arrivalId) this.depotArrivals.done(yard, dto.arrivalId);
    return this.registerFor(register, actor);
  }

  /** …and goes out: only a box standing here, with its state at the gate and who took it. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/gate/out')
  depotGateOut(@Param('entityId') entityId: string, @Body() dto: DepotGateDto, @Actor() actor: IntrospectionResult): DepotRegisterView {
    const yard = this.depotKeeperActs(actor, entityId);
    if (dto.arrivalId) this.depotArrivals.requireAccepted(yard, dto.arrivalId);
    const register = this.depots.gateOut(yard, dto.containerNo, { ...dto, photoRefs: this.gatePhotos(dto, actor) }, this.yardHand(actor, dto.by));
    if (dto.arrivalId) this.depotArrivals.done(yard, dto.arrivalId);
    return this.registerFor(register, actor);
  }

  /** The photographs a gate move may cite: ones the caller sent and we hold, tied to the box. Refused before the move is written. */
  private gatePhotos(dto: DepotGateDto, actor: IntrospectionResult): string[] {
    const ids = (dto.photoIds ?? []).slice(0, 4);
    const link = { type: 'box' as const, id: dto.containerNo.trim().toUpperCase() };
    for (const id of ids) this.media.requireHeld(id, actor?.did ?? '', link, 'photoIds');
    for (const id of ids) this.media.adopt(id, actor?.did ?? '', link, 'interchange');
    return ids;
  }

  /** 2026-12-02 — WHAT THE YARD OFFERS: the lines it takes, its services, its lifting equipment, whether it buys or sells. Its own claim. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/profile')
  depotProfile(@Param('entityId') entityId: string, @Body() dto: DepotProfileDto, @Actor() actor: IntrospectionResult): DepotRegisterView {
    return this.registerFor(this.depots.setProfile(this.depotKeeperActs(actor, entityId), dto, this.yardHand(actor, dto.by)), actor);
  }

  /**
   * 2026-12-02 — A HAULIER ANNOUNCES A VISIT (the owner: "professionalise the yard"): to collect or to return, the kind
   * of box or the line's release reference, the truck, the driver and the time. Under the company's or fleet's own
   * name, taken from the sign-in. The yard is told.
   */
  @Roles('operator', 'entity_admin', 'business', 'fleet_manager')
  @Post('depots/:entityId/arrivals')
  announceArrival(@Param('entityId') entityId: string, @Body() dto: DepotArrivalDto, @Actor() actor: IntrospectionResult): DepotArrivalView {
    const asked = this.depotArrivals.announce(entityId, this.visitorActs(actor, dto.entityId), dto);
    return arrivalShown(asked, this.yardReader(actor, asked.yardId)) as never;
  }

  /** The visits announced to this yard — the yard's own, and an operator's. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('depots/:entityId/arrivals')
  yardArrivals(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): DepotArrivalList {
    const yard = this.requireDepotKeeper(actor, entityId);
    const reader = this.yardReader(actor, yard);
    return { items: this.depotArrivals.forYard(yard).map((a) => arrivalShown(a, reader)) as never };
  }

  /** The yard accepts or declines, once. The haulier is told. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/arrivals/:arrivalId/answer')
  answerArrival(@Param('entityId') entityId: string, @Param('arrivalId') arrivalId: string, @Body() dto: DepotArrivalAnswerDto, @Actor() actor: IntrospectionResult): DepotArrivalView {
    const yard = this.depotKeeperActs(actor, entityId);
    return arrivalShown(this.depotArrivals.answer(yard, arrivalId, { accept: dto.accept, reason: dto.reason }, this.yardHand(actor, dto.by)), this.yardReader(actor, yard)) as never;
  }

  /** The gate ticks a visit off: the truck has been. It moves no box — the gate book does that. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/arrivals/:arrivalId/done')
  arrivalDone(@Param('entityId') entityId: string, @Param('arrivalId') arrivalId: string, @Actor() actor: IntrospectionResult): DepotArrivalView {
    const yard = this.depotKeeperActs(actor, entityId);
    return arrivalShown(this.depotArrivals.done(yard, arrivalId), this.yardReader(actor, yard)) as never;
  }

  /** What the caller's own company or fleet has announced, at any yard. */
  @Roles('operator', 'entity_admin', 'business', 'fleet_manager')
  @Get('depot-arrivals/mine')
  myArrivals(@Actor() actor: IntrospectionResult, @Query('entityId') entityId?: string): DepotArrivalList {
    // 2026-12-08 — the haulier reads the yard's answer, never who at the yard (or of staff) gave it (yard-shown.ts).
    return { items: this.depotArrivals.forWho(this.visitorOf(actor, entityId).id).map((a) => arrivalShown(a, this.yardReader(actor, a.yardId))) as never };
  }

  /** The haulier calls its own visit off. Somebody else's is not found. The yard is told. */
  @Roles('operator', 'entity_admin', 'business', 'fleet_manager')
  @Post('depot-arrivals/:arrivalId/cancel')
  cancelArrival(@Param('arrivalId') arrivalId: string, @Body() dto: ByDto, @Actor() actor: IntrospectionResult): DepotArrivalView {
    const off = this.depotArrivals.cancel(arrivalId, this.visitorActs(actor, dto.entityId).id);
    return arrivalShown(off, this.yardReader(actor, off.yardId)) as never;
  }

  /** ONE MONTH OF THE GATE BOOK — the yard's own, and an operator's. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('depots/:entityId/gate')
  depotGate(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult, @Query('month') month?: string): GateBookView {
    const yard = this.requireDepotKeeper(actor, entityId);
    return gateBookShown(this.depots.gateBook(yard, month), this.yardReader(actor, yard)) as never;
  }

  /** One photograph the gate book cites. Not found, rather than forbidden, where this yard's book does not cite it. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('depots/:entityId/gate/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  depotGatePhoto(@Param('entityId') entityId: string, @Param('mediaId') mediaId: string, @Actor() actor: IntrospectionResult, @Query('variant') variant?: string): StreamableFile {
    const yard = this.requireDepotKeeper(actor, entityId);
    if (!this.depots.citesPhoto(yard, mediaId)) throw refused('NOT_FOUND', said('refuse.import.noSuchPhotograph'));
    const { bytes, contentType } = this.media.blob(mediaId, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /** It left. Removed from what the yard SAYS — never from what we derived, which is a movement record. */
  @Roles('operator', 'entity_admin', 'business')
  @Delete('depots/:entityId/boxes/:containerNo')
  depotGone(@Param('entityId') entityId: string, @Param('containerNo') containerNo: string, @Actor() actor: IntrospectionResult): DepotRegisterView {
    return this.registerFor(this.depots.gone(this.depotKeeperActs(actor, entityId), containerNo), actor);
  }

  /**
   * 2026-12-02 — A VISITOR SAYS WHAT THEY FOUND (the owner: "Both can correct it"). Any company but the yard: its name
   * goes on the account, taken from the sign-in and never typed. Staff name the company they act for.
   */
  @Roles('operator', 'entity_admin', 'business', 'fleet_manager')
  @Post('depots/:entityId/visits')
  depotVisit(@Param('entityId') entityId: string, @Body() dto: DepotVisitDto, @Actor() actor: IntrospectionResult): DepotRow {
    const register = this.depots.visit(entityId, this.visitorActs(actor, dto.entityId), { found: dto.found, note: dto.note });
    // The visitor is answered with the finder's row, never the yard's register: that list of boxes is the yard's own. As the
    // finder hands it (2026-12-08): no name of the yard's people or of staff for anybody but staff (yard-shown.ts).
    const row = this.depots.list().find((d) => d.entityId === register.entityId);
    return (row ? entryShown(row, this.yardReader(actor, row.entityId)) : row) as never;
  }

  /** Who is saying what they found: a fleet under its own name, a company under its own, staff for the company they name. */
  private visitorOf(actor: IntrospectionResult, typed?: string): { id: string; name: string } {
    if (actor?.role === 'fleet_manager') {
      const did = actingTenant(actor);
      if (!did) throw refused('FORBIDDEN', said('refuse.controller.thisSignInCarriesNoCompany'));
      return { id: did, name: this.managers.get(did).companyName };
    }
    const own = this.actingCompany(actor, typed);
    return { id: own, name: this.entities.get(own).name };
  }

  /** …AND THE YARD HAS THE LAST WORD ("the status can be overriden by the Yard"): it holds empties, said again. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('depots/:entityId/confirm')
  depotConfirm(@Param('entityId') entityId: string, @Body() dto: ByDto, @Actor() actor: IntrospectionResult): DepotRegisterView {
    return this.registerFor(this.depots.confirm(this.depotKeeperActs(actor, entityId), this.yardHand(actor, dto.by)), actor);
  }

  /**
   * 2026-12-09 — WHAT A YARD WRITES, IT WRITES ITSELF (the owner, S5: staff do not act for a company): its register, its gate book,
   * its offer, its answers to visits and its last word, each from its own sign-in. Staff read all of it (requireDepotKeeper, the
   * reads) and are refused here by name, before anything is asked of the yard. What staff wrote before keeps its mark (yardHand's
   * byStaff then), and the yard reads "SeeBuyGet staff" there.
   */
  private depotKeeperActs(actor: IntrospectionResult, entityId: string): string {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aYardKeepsItsOwnRegister'));
    return this.requireDepotKeeper(actor, entityId);
  }

  /** 2026-12-09 — and a haulier announces, calls off and reports its own visits: staff read them (myArrivals) and say none for it. */
  private visitorActs(actor: IntrospectionResult, typed?: string): { id: string; name: string } {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aYardKeepsItsOwnRegister'));
    return this.visitorOf(actor, typed);
  }

  /** A yard's own register is the yard's, and network staff read it by naming which yard (since 2026-12-09 they write none of it). */
  private requireDepotKeeper(actor: IntrospectionResult, entityId: string): string {
    if (actor?.role === 'operator') return this.entities.get(entityId).entityId;
    const own = this.actingCompany(actor, entityId);
    if (own !== entityId) throw refused('FORBIDDEN', said('refuse.controller.aYardSRegisterIsIts'));
    return own;
  }

  /**
   * 2026-12-08 — who acts at a yard, as the record keeps it: their name, and staff marked where an operator stands in for the yard
   * (the staff-names sweep, yards). Refused before anything is written where the sign-in carries no name, as before.
   *
   * 2026-12-09 — staff stand in for a yard no more (the owner, S5): every door that writes with this hand refuses them first
   * (depotKeeperActs, declareDepot), so it is the yard's own person. What staff wrote before keeps its staff mark.
   */
  private yardHand(actor: IntrospectionResult, typed?: string): { name: string; byStaff?: true } {
    return { name: this.namedActor(actor, typed) };
  }

  /** 2026-12-08 — who reads this yard's record: staff, the yard's own company, or anybody else (a company, a fleet, a haulier). */
  private yardReader(actor: IntrospectionResult | undefined, yardId: string): YardReader {
    return yardReaderOf(actor, yardId, actor?.role === 'operator' ? undefined : actingTenant(actor));
  }

  /** 2026-12-08 — a yard's register as the one asking reads it: staff whole; the yard without the names of staff (registerShown). */
  private registerFor(register: DepotRegister, actor: IntrospectionResult): DepotRegisterView {
    return registerShown(register, this.yardReader(actor, register.entityId)) as never;
  }

  /* ------------------------------ CL6 — what an agent says they clear, and finding one -- */

  /**
   * AN AGENT'S OWN ADVERTISEMENT. Theirs to write, theirs to change, and never checked by us.
   *
   * The one asserted thing in the agent design. Identity and record stay derived — that is what stops
   * squatting and stops a record that can only flatter — but what somebody OFFERS cannot be derived at
   * all: nobody but the agent knows they clear livestock at Mombasa, and waiting to observe it would list
   * every agent as doing nothing until they had already been hired for it.
   *
   * Written by the company itself. An operator may write one on their behalf (they carry every company's
   * reach already), and the name on it says who did.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('entities/:entityId/clearance-offer')
  setClearanceOffer(@Param('entityId') entityId: string, @Body() dto: ClearanceOfferDto, @Actor() actor: IntrospectionResult): ClearanceOffer {
    const company = this.companyActs(actor, entityId);
    // 2026-12-11 (part 6) — the code of conduct, agreed for the company where it must: refused before anything is written.
    const agreed = this.conduct?.requireFor(company, dto.conduct);
    const hand = this.importHand(actor, dto.by);
    // 2026-12-08 — the name on it is staff's alone where staff wrote it: the company reads "SeeBuyGet staff" (import-shown.ts).
    const offer = this.imports.setOffer(company, { specialisms: dto.specialisms, places: dto.places, placeIds: dto.placeIds, words: dto.words }, hand);
    if (agreed) this.conduct!.record(company, agreed, typeof hand === 'string' ? hand : hand.name);
    return offerShown(offer, this.entryReader(actor, company));
  }

  /**
   * FINDING AN AGENT — @Public, because this is market dynamics and a directory nobody can read is not one.
   *
   * §6a refused a RANKED directory and that refusal holds in full. This answers with a list of PAGES,
   * ordered alphabetically and saying so in `basis`, so that advertising more cannot move anybody up it.
   * There is no relevance score, because a relevance score is the league table wearing a name that hides
   * it — and while this network is the party an importer appoints an agent through, publishing an ordering
   * of them is self-dealing.
   *
   * WHAT STOPS IT BEING GAMED is not a gate on the claim: we do not check claims, and an agent who claims
   * everything appears in every list. It is that every result carries the claim NEXT TO the record, so a
   * claim with nothing behind it and a claim with forty consignments behind it are visibly different.
   * Claiming more gets you seen; it does not get you credited.
   */
  @Public()
  @Get('agents/find')
  findAgents(@Query() q: FindAgentsQueryDto): AgentFinderResponse {
    // Who a stranger may find, and why not everybody: agent-finder.ts, the one rule for this list, its map and the clearing jobs.
    const { rows, place, elsewhere } = findersAnswer({ imports: this.imports, directory: this.directory, licences: this.licences, conduct: this.conduct }, { specialism: q.specialism, place: q.place, placeId: q.placeId, country: q.country });
    // A directory that says "go and ring them" and prints no number is half a directory. The card is the
    // agent's own entry, written and published by them, and it is the SAME card the yard finder shows.
    const card = (r: FoundAgent): AgentCard => ({
      ...r,
      ...(this.handleOf(r.entityId) ? { handle: this.handleOf(r.entityId) } : {}),
      ...(this.licences?.shown(r.entityId, r.country) ? { licence: this.licences.shown(r.entityId, r.country) } : {}),
      ...(this.conduct?.agreedOn(r.entityId) ? { conductAgreed: this.conduct.agreedOn(r.entityId) } : {}),
      ...(this.contacts.of(r.entityId) ? { contact: { ...this.contacts.of(r.entityId)!, basis: CONTACT_BASIS } } : {}),
    });
    return {
      items: rows.map(card),
      total: rows.length,
      basis: 'alphabetical-never-ranked',
      ...(place ? { place } : {}),
      ...(elsewhere ? { elsewhere: elsewhere.map(card) } : {}),
    };
  }

  /* ---- the places a company keeps: the ports it collects from, the addresses it delivers to ---- */

  /**
   * Save a place. One company's own list — see SiteService for why it is not pooled.
   *
   * The point comes from a dropped pin or from an address resolved through the gazetteer, and the record
   * says WHICH, because a resolved address is the centre of a town and a pin is somebody pointing at a
   * gate. Both end up on a consignment note, where the difference has legal weight.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Post('entities/:entityId/sites')
  declareSite(@Param('entityId') entityId: string, @Body() dto: DeclareSiteDto, @Actor() actor: IntrospectionResult): Site {
    // 2026-12-09 — a company saves its own places (the owner, S5), as it sets their loading hours and GLN: staff read the list and
    // are refused here by name. A place staff saved before keeps its staff mark (byStaff), read as "SeeBuyGet staff".
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCompanyWritesItsOwnEntry'));
    return this.sites.declare(
      this.actingCompany(actor, entityId),
      { kind: dto.kind, name: dto.name, ...(dto.location ? { location: dto.location } : {}), ...(dto.address ? { address: dto.address } : {}) },
      this.namedActor(actor, dto.by),
    );
  }

  /**
   * When goods are loaded at one of this company's places, and how many trucks at once — its own word, which the
   * carriers whose day plans collect there read. The company's alone to change: staff read it, and change none of it.
   */
  @Roles('business')
  @Post('entities/:entityId/sites/:siteId/loading')
  setSiteLoading(@Param('entityId') entityId: string, @Param('siteId') siteId: string, @Body() dto: SiteLoadingDto, @Actor() actor: IntrospectionResult): Site {
    // Staff pass every role check; this one names them. The company keeps its own record.
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.controller.aCompanyKeepsItsOwnLoading'));
    return this.sites.setLoading(this.actingCompany(actor, entityId), siteId, { ...(dto.hours !== undefined ? { hours: dto.hours } : {}), ...(dto.bays !== undefined ? { bays: dto.bays } : {}) }, this.namedActor(actor));
  }

  /**
   * 2026-11-09 — A place's Global Location Number, from GS1: printed as the place on its notes and as the ship-to on the
   * labels of goods sent there. The company's alone to change: staff read it, and change none of it.
   */
  @Roles('business')
  @Post('entities/:entityId/sites/:siteId/gln')
  setSiteGln(@Param('entityId') entityId: string, @Param('siteId') siteId: string, @Body() dto: SiteGlnDto, @Actor() actor: IntrospectionResult): Site {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.controller.aCompanyKeepsItsOwnPlaces'));
    return this.sites.setGln(this.actingCompany(actor, entityId), siteId, dto.gln, this.namedActor(actor));
  }

  /** This company's saved places, alphabetical. Theirs alone: nobody else's list is reachable here. */
  @Roles('operator', 'entity_admin', 'business')
  @Get('entities/:entityId/sites')
  sitesOf(@Param('entityId') entityId: string, @Query() q: SitesQueryDto, @Actor() actor: IntrospectionResult): { sites: SiteShown[]; basis: string } {
    return { sites: this.sites.list(this.actingCompany(actor, entityId), q.kind).map((s) => siteShown(s, companyReaderOf(actor))), basis: SITE_BASIS };
  }

  /** CL2b — mint the road leg from the port. A person does this; we observe no arrival and invent none. */
  @Roles('operator', 'entity_admin', 'business')
  @Post('imports/:importId/road-leg')
  mintImportRoadLeg(@Param('importId') importId: string, @Body() dto: MintRoadLegDto, @Actor() actor: IntrospectionResult): ImportDetail {
    const acting = this.companyActs(actor, dto.entityId);
    /*
     * A SAVED PLACE ANSWERS BOTH QUESTIONS AT ONCE — the point a truck is routed to and the name that
     * goes on the consignment note. Resolved here rather than inside the import service, which has no
     * business knowing about somebody's address book; what it receives is the same shape it always did.
     */
    const from = dto.pickupSiteId ? this.sites.require(acting, dto.pickupSiteId) : undefined;
    const to = dto.destSiteId ? this.sites.require(acting, dto.destSiteId) : undefined;
    // Inland by rail (2026-10-29), the box is collected where the train brings it: no port to choose.
    const pickupLocation = from?.location ?? dto.pickupLocation ?? this.imports.railTerminalOf(importId)?.location;
    if (!pickupLocation) throw refused('FIELD_REQUIRED', said('refuse.controller.sayWhichPortItIsCollected'));
    // Live animals by air go to the place the veterinary officer named (2026-10-30): no destination to choose.
    const vetPlace = this.imports.animalsDestinationOf(importId);
    const destLabel = to ? (to.address ?? to.name) : (dto.destLabel ?? vetPlace?.label);
    if (!destLabel) throw refused('FIELD_REQUIRED', said('refuse.controller.sayWhereTheContainerIsGoing'));
    return this.importFor(actor, this.imports.mintRoadLeg(
      importId,
      acting,
      {
        pickupLocation,
        pickupLabel: from?.name ?? dto.pickupLabel,
        destLabel,
        destLocation: to?.location ?? dto.destLocation ?? vetPlace?.location,
        weightKg: dto.weightKg,
      },
      this.namedActor(actor, dto.by),
    ));
  }

  /**
   * The group and its sister companies — who is registered where, and which of them may transact.
   * Operator-only: it is the shape of the business, not a public directory. Structural facts only;
   * no balances, no accounts (those belong to the sisters' books, which do not exist yet).
   */
  @Roles('operator', 'entity_admin')
  @Get('entities')
  listEntities(@Actor() actor: IntrospectionResult) {
    // An operator sees the whole structure; an administrator sees only what it administers. Filtering
    // HERE rather than on the screen is the point: a console can only render what it was given.
    // Never a customer's business: this is the structure of OUR companies, read by the rates, money and register
    // screens. Businesses have their own staff list (`GET businesses`).
    const rows = (actor?.role === 'operator' ? this.entities.list() : this.entities.administrable(actor?.tenant)).filter((e) => e.kind !== 'business');
    // 2026-11-12 — its warnings still to see to (the owner: "fix these weaknesses indeed"): counted on the Companies list.
    return rows.map((e) => ({ ...e, ...holdShown(e.hold, companyReaderOf(actor)), holdsCustody: this.entities.canHoldCustody(e.entityId), ...(e.kind !== 'group' ? { warnings: this.readiness.readinessOf(e.entityId).warnings.filter((w) => !w.met).length } : {}) }));
  }

  /**
   * A sister's books: the trial balance, whether it balances, and the coverage read — money held against
   * money owed. Operator-only, and the closest thing the network has to an answer for "are we solvent",
   * which could not even be ASKED before the postings existed.
   */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/books')
  entityBooks(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return {
      entityId,
      accounts: this.books.trialBalance(entityId),
      integrity: this.books.balances(entityId),
      coverage: this.books.coverage(entityId),
    };
  }

  /* ------------------------------------------------ paying the people we owe -- */

  /**
   * Settle today's provider payables — raise a payout for everybody this sister owes.
   *
   * It RAISES, it does not pay: the run decides, the rail carries, and only the rail's answer moves the
   * books. Idempotent per payee per day, so a retry, an overlapping cron or two operators pressing the
   * same button cannot pay one day's work twice. A payee it cannot cover is SKIPPED and told why — a
   * part-payment nobody asked for reads as a wrong amount rather than as short cash.
   */
  @Roles('operator')
  @Post('entities/:entityId/payouts/run')
  runPayouts(@Param('entityId') entityId: string, @Body() dto: PayoutStaffDto, @Actor() actor: IntrospectionResult) {
    return this.payouts.runFor(entityId, Date.now(), staffOf(actor, dto?.by));
  }

  /**
   * Hand a raised payout to the rail. Still not a payment — an attempt, with a reference. Approved by a different member
   * of staff from the one who raised it.
   */
  @Roles('operator')
  @Post('payouts/:payoutId/submit')
  submitPayout(@Param('payoutId') payoutId: string, @Body() dto: PayoutStaffDto, @Actor() actor: IntrospectionResult) {
    // Answered once the rail has said its first word — taken, refused, or that it could not tell — not before.
    return this.payouts.handedOver(this.payouts.submit(payoutId, Date.now(), staffOf(actor, dto?.by)).payoutId);
  }

  /**
   * 2027-01-02 — WHAT BECAME OF ONE IS SAID STEP BY STEP (payout-answer.controller.ts), where it is asked what the statement says. The three doors
   * below stand in for the rail on a sandbox, and are closed anywhere else.
   */
  private onlyTheRail(): void {
    if (!isSandbox()) throw refused('INVALID_STATE', said('refuse.payoutAnswer.throughSteps'));
  }

  /**
   * The rail says it landed — the one call that moves money in the books.
   *
   * Operator-gated because in the sandbox a person presses it. In a live deployment this is what the
   * provider's callback drives, and the door is deliberately the same one: nothing above here is allowed
   * to learn that a payment can complete merely because we asked for it.
   */
  @Roles('operator')
  @Post('payouts/:payoutId/settle')
  settlePayout(@Param('payoutId') payoutId: string, @Body() dto: PayoutSettleDto) {
    this.onlyTheRail();
    return this.payouts.settleByHand(payoutId, dto.providerRef);
  }

  /** It did not go. The payable stands, because the money is still owed. */
  @Roles('operator')
  @Post('payouts/:payoutId/fail')
  failPayout(@Param('payoutId') payoutId: string, @Body() dto: PayoutFailureDto) {
    // One only raised, which a shop asked for itself, is refused here before it is sent: nothing went.
    if (this.payouts.get(payoutId).status !== 'requested') this.onlyTheRail();
    return this.payouts.failByHand(payoutId, dto.reason);
  }

  /** It went and came back. Its own entry, never an unwinding of the first. */
  @Roles('operator')
  @Post('payouts/:payoutId/reverse')
  reversePayout(@Param('payoutId') payoutId: string, @Body() dto: PayoutFailureDto) {
    this.onlyTheRail();
    return this.payouts.reverse(payoutId, dto.reason);
  }

  /** A sister's payouts, newest first — the settlement page. */
  /**
   * What this company has raised for the people it owes.
   *
   * READABLE by the company itself, because it is its own money and its own obligations — the same
   * reasoning that lets a sister read its own books. RAISING a run and moving a payout along the rail
   * stay with network staff: those are acts on a payment rail, and a company telling the network that
   * money has left is not a claim it gets to make about itself.
   */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/payouts')
  listPayouts(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    // When the system last raised this company's morning run, by its own clock's day: staff see whether six o'clock came.
    const all = this.payouts.list({ entityId });
    // 2027-01-02 — a company that reads its own is not told who of us raised, sent or answered for one.
    const items = actor.role !== 'operator' ? all.map(({ requestedBy: _raised, approvedBy: _sent, saidBy: _said, ...rest }) => rest) : this.payoutAnswers ? this.payoutAnswers.beside(all) : all;
    return { items, morningRun: { at: '06:00', lastRanOn: this.morningRun?.lastRanOn(entityId) ?? null } };
  }

  /**
   * 2026-12-09 — THE CLOSED FLEETS WITH MONEY HELD (the coordinator's gap 1): each fleet whose account closed and that its sister still
   * owes — what, in its currency, and since when it closed — with its latest final settlement. The console's payouts screen counts them
   * in one line that opens this list, searched and paged. Staff who keep the money, of the fleet's country (the reader's countries are
   * taken out before the page is cut); `country` narrows it to one.
   */
  @Roles('operator')
  @Get('closed-fleets/held')
  @Header('Cache-Control', 'private, no-store')
  closedFleetsHeld(@Actor() actor: IntrospectionResult, @Headers(COUNTRY_PICKED_HEADER) picked?: string, @Query('country') country?: string): ClosedFleetsHeld {
    const reader = actor?.role === 'operator' ? staffOf(actor) : undefined;
    return this.settlementsOrFail().held(reader, pickedScope(picked, actor?.staffCountries) ?? null, country);
  }

  /**
   * 2026-12-09 — A CLOSED FLEET'S FINAL SETTLEMENT, PROPOSED (the coordinator's gap 2): by a member of staff who keeps the money, signed
   * in as themselves, with why. Nothing is paid until a different member of staff approves it.
   */
  @Roles('operator')
  @Post('closed-fleets/:did/final-settlement')
  proposeFinalSettlement(@Param('did') did: string, @Body() dto: FinalSettlementProposeDto, @Actor() actor: IntrospectionResult): FinalSettlementShown {
    return this.settlementsOrFail().propose(did, dto.reason, staffOf(actor, dto.by));
  }

  /**
   * Approved by a DIFFERENT member of staff: paid through the payout rail of the fleet's country with the morning run's own checks, kept
   * in the fleet's staff history, the fleet told without a name. A second approval does nothing. Answered once the rail said its first word.
   */
  @Roles('operator')
  @Post('closed-fleets/:did/final-settlement/approve')
  async approveFinalSettlement(@Param('did') did: string, @Body() dto: FinalSettlementApproveDto, @Actor() actor: IntrospectionResult): Promise<FinalSettlementShown> {
    const shown = this.settlementsOrFail().approve(did, dto.settlementId, staffOf(actor, dto.by));
    if (shown.payoutId) await this.payouts.handedOver(shown.payoutId);
    return this.settlementsOrFail().approve(did, dto.settlementId, staffOf(actor, dto.by));
  }

  /** Declined, with why — by any member of staff who keeps the money, its proposer too. The money stays held. */
  @Roles('operator')
  @Post('closed-fleets/:did/final-settlement/decline')
  declineFinalSettlement(@Param('did') did: string, @Body() dto: FinalSettlementDeclineDto, @Actor() actor: IntrospectionResult): FinalSettlementShown {
    return this.settlementsOrFail().decline(did, dto.settlementId, dto.reason, staffOf(actor, dto.by));
  }

  private settlementsOrFail(): ClosedFleetSettlementService {
    if (!this.finalSettlements) throw refused('INVALID_STATE', said('refuse.finalSettlement.notFound'));
    return this.finalSettlements;
  }

  /**
   * Everything one sister charges, on every lane, in one read — what it earns, what it collects for an
   * authority, what it covers, where each of those answers came from, and the bounds the next edit will be
   * held to.
   *
   * The endpoint the operator console's rate screen is built on. The knobs below can each be read one lane
   * at a time, which is the right shape for a service asking about one shipment and the wrong shape for a
   * person deciding whether a lane should differ from the default: that is a comparison, and it needs the
   * whole table at once.
   *
   * Operator-only like its neighbours. The three-layer split is for running the business and is never
   * customer-facing on either side.
   */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/pricing')
  entityPricing(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): EntityPricing {
    this.requireReach(actor, entityId);
    // The lane vocabulary is passed IN because it belongs to this module: foundation holds numbers against
    // keys and has always refused to learn what a parcel is.
    // `editable` is the same question this route already answered to get here, reported so the screen
    // renders what the caller can actually do instead of guessing at it.
    const pricing = this.entities.pricingFor(entityId, [...CARGO_LANES], { editable: true });
    return { ...pricing, recentChanges: changesShown(pricing.recentChanges, companyReaderOf(actor)) };
  }

  /** What was changed here, by whom, and what it was before. Same reach as the knobs themselves. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/changes')
  entityChanges(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): EntityChanges {
    this.requireReach(actor, entityId);
    return { entityId, items: changesShown(this.entities.changes(entityId), companyReaderOf(actor)) };
  }

  /* ------------------------------------------------ who administers a company -- */

  /**
   * Create an administrator for a company.
   *
   * There is deliberately NO public route to this. An administrator is created by somebody who already
   * administers the company — network staff, or the group's own admin over its sisters — because a
   * signup form that could mint "admin of SeeBuyGet Kenya" for whoever asked would make every other rule
   * about who may change a price decoration.
   *
   * The password comes back EXACTLY ONCE and is never stored in a form anybody can read again. 2026-12-25 — the new
   * administrator is also emailed a link to choose their own (two days, once); in a sandbox, where no email leaves, the
   * link comes back here too, as a member of staff's does.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/admins')
  createEntityAdmin(@Param('entityId') entityId: string, @Body() dto: EntityAdminDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    // 2026-12-09 (the owner, weakness 5) — who made it is kept on the record and read back by staff alone.
    const made = this.entityAdmins.create(entityId, { email: dto.email, name: dto.name }, this.adminMailBy(actor, entityId), auditHand(actor));
    if (companyReaderOf(actor) !== 'staff') return made;
    return { ...(this.entityAdmins.staffViewOf(entityId, made.adminId) ?? made), temporaryPassword: made.temporaryPassword, ...(made.link ? { link: made.link } : {}) };
  }

  /**
   * 2026-12-09 — WHO THE MAIL SAYS DID IT (the owner, S6): a company's own administrator by name; SeeBuyGet staff as
   * "SeeBuyGet staff" with the office of the company's country, read from that country's own card — never a staff name.
   * The side comes from the sign-in, never from anything typed.
   */
  private adminMailBy(actor: IntrospectionResult, entityId: string): DoneBy {
    if (actor?.role !== 'operator') return auditActor(actor);
    const office = this.contacts.officeOf(this.entities.find(entityId)?.jurisdiction);
    return { byStaff: office ? { office } : {} };
  }

  /**
   * Who administers this company. Never a hash, never anybody else's company. 2026-12-09 (the owner, weakness 5): SeeBuyGet
   * staff read every login, the ones taken away too, with who made it and who took it away; the company reads its logins
   * that still work, and never who of anybody made or removed them.
   */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/admins')
  listEntityAdmins(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): { items: EntityAdminView[] } {
    this.requireReach(actor, entityId);
    return { items: companyReaderOf(actor) === 'staff' ? this.entityAdmins.listForStaff(entityId) : this.entityAdmins.list(entityId) };
  }

  /**
   * 2026-12-09 — THE LOGINS TAKEN AWAY, A PAGE AT A TIME (w2-fleet 4): newest first, searched by name, address or who made or took it
   * away. It grows with every login ever taken away, so it is read from here by page and no longer sent with the logins that work.
   * SeeBuyGet staff only: the company does not read who of anybody took a login away — refused by hand, as `@Roles` lets through
   * nobody else but would let a future role in.
   */
  @Roles('operator')
  @Get('entities/:entityId/admins/taken-away')
  @Header('Cache-Control', 'private, no-store')
  takenAwayEntityAdmins(@Param('entityId') entityId: string, @Query() q: ListQueryDto, @Actor() actor: IntrospectionResult): { items: EntityAdminView[]; total: number } {
    if (companyReaderOf(actor) !== 'staff') throw refused('NOT_FOUND', said('refuse.controller.noSuchCompany', { entityId }));
    this.entities.get(entityId); // 404 if unknown
    return listPage(this.entityAdmins.takenAwayForStaff(entityId), q, (a) => [a.name, a.email, a.createdBy?.name, a.revokedBy?.name]);
  }

  /** Take a login away. The record is KEPT — "who changed this rate in March" outlives the person. */
  @Roles('operator', 'entity_admin')
  @Delete('entities/:entityId/admins/:adminId')
  revokeEntityAdmin(@Param('entityId') entityId: string, @Param('adminId') adminId: string, @Actor() actor: IntrospectionResult): EntityAdminView {
    this.requireReach(actor, entityId);
    const revoked = this.entityAdmins.revoke(entityId, adminId, this.adminMailBy(actor, entityId), auditHand(actor));
    return companyReaderOf(actor) === 'staff' ? (this.entityAdmins.staffViewOf(entityId, adminId) ?? revoked) : revoked;
  }

  /**
   * 2026-12-25 — SEND THE LINK AGAIN to a login whose holder has not chosen a password yet (the owner made a login for
   * themselves, saw no password and had no way in). It goes to the login's own address, whoever asks; the link sent before
   * stops working. Asked by whoever may make the login. Somebody who has chosen a password asks for themselves, at the
   * sign-in screen ("entities/admins/forgot").
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/admins/:adminId/password-link')
  sendEntityAdminLink(@Param('entityId') entityId: string, @Param('adminId') adminId: string, @Actor() actor: IntrospectionResult): EntityAdminView & { link?: string } {
    this.requireReach(actor, entityId);
    const sent = this.entityAdmins.sendLink(entityId, adminId);
    if (companyReaderOf(actor) !== 'staff') return sent;
    return { ...(this.entityAdmins.staffViewOf(entityId, adminId) ?? sent), ...(sent.link ? { link: sent.link } : {}) };
  }

  /* ------------------------------------------------------ who works for the network -- */

  /**
   * Make a staff account with the SETUP KEY, alone — outside a sandbox only while nobody can sign in. A member of
   * staff with an account of their own never makes another alone, anywhere: they ask (`operators/proposals`) and a
   * second person approves. One stolen staff sign-in must not be able to become two people.
   */
  @Roles('operator')
  @SetupKeyMay()
  @Post('operators')
  createOperator(@Body() dto: EntityAdminDto, @Actor() actor: IntrospectionResult) {
    if (staffIdOf(actor?.revocationKey)) {
      throw refused('FORBIDDEN', said('refuse.controller.askForTheAccountInsteadAnd'));
    }
    return this.operatorAccounts.create({ email: dto.email, name: dto.name }, auditActor(actor));
  }

  /** Every staff account that can still sign in, and the ones asked for that wait for a second member of staff. */
  @Roles('operator')
  @SetupKeyMay()
  @Get('operators')
  listOperators(@Actor() actor: IntrospectionResult): StaffAccountList {
    const me = staffIdOf(actor?.revocationKey);
    return {
      // 2027-01-01 — the code a new colleague is told is read by members of staff, never by the setup key.
      items: me ? this.operatorAccounts.listForStaff() : this.operatorAccounts.list(),
      waiting: this.operatorAccounts.waitingFor(me),
      givenBack: this.operatorAccounts.givenBackTo(me),
      // Outside a sandbox this is all the setup key reaches: said, so the console shows it and nothing else.
      ...(setupKeyOutsideSandbox(actor) ? { setupOnly: true } : {}),
    };
  }

  /** A member of staff ASKS for a new staff account. Nothing can sign in until a second member approves it. */
  @Roles('operator')
  @Post('operators/proposals')
  proposeOperator(@Body() dto: StaffProposalDto, @Actor() actor: IntrospectionResult): StaffProposalView {
    return this.operatorAccounts.propose({ email: dto.email, name: dto.name, roles: dto.roles, ...(dto.countries ? { countries: dto.countries } : {}), ...(dto.from ? { from: dto.from } : {}) }, this.staffSelf(actor));
  }

  /**
   * 2026-11-01 — ASK that a member of staff work in other countries (the owner: staff "separated by country"). Nothing
   * changes until a second member of staff approves it; the person is then signed out, and signs in to the new.
   */
  @Roles('operator')
  @Post('operators/:operatorId/countries')
  proposeOperatorCountries(@Param('operatorId') operatorId: string, @Body() dto: StaffCountriesDto, @Actor() actor: IntrospectionResult): StaffProposalView {
    return this.operatorAccounts.proposeCountries(operatorId, dto.countries, this.staffSelf(actor));
  }

  /**
   * Round 38 — ASK that a member of staff hold other roles (the user: "Four roles"). Nothing changes until a second member
   * of staff approves it, on the same list as an account asked for; the person is then signed out, and signs in to the new.
   */
  @Roles('operator')
  @Post('operators/:operatorId/roles')
  proposeOperatorRoles(@Param('operatorId') operatorId: string, @Body() dto: StaffRolesDto, @Actor() actor: IntrospectionResult): StaffProposalView {
    return this.operatorAccounts.proposeRoles(operatorId, dto.roles, this.staffSelf(actor));
  }

  /**
   * The second person approves — never the one who asked. A member of staff; or the setup key, where
   * nobody else on staff could. No password is made: the new person is emailed a link to choose their own.
   */
  @Roles('operator')
  @SetupKeyMay()
  @Post('operators/proposals/:proposalId/approve')
  approveOperator(@Param('proposalId') proposalId: string, @Actor() actor: IntrospectionResult): Promise<StaffInvited> {
    const operatorId = staffIdOf(actor?.revocationKey);
    return this.operatorAccounts.approve(proposalId, operatorId ? { operatorId } : { setupKey: true });
  }

  /** Send somebody who has not chosen a password yet a NEW link, to their own address. The old one stops working. */
  @Roles('operator')
  @Post('operators/:operatorId/welcome-link')
  resendStaffWelcome(@Param('operatorId') operatorId: string): Promise<StaffInvited> {
    return this.operatorAccounts.sendWelcome(operatorId);
  }

  /**
   * 2026-12-25 — "FORGOT YOUR PASSWORD?" for SeeBuyGet staff (the owner: "Staff also get a forgot link"). A link goes to the
   * address if it is a member of staff's, and the answer is the same when it is not: the door names nobody. Two-step sign-in
   * stays on: the link changes the password, and the authenticator's code is still asked. From the staff network only, where
   * one is named.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('operators/forgot')
  staffForgot(@Body() dto: EntityAdminForgotDto, @Req() req: { ip?: string }): { ok: true } {
    this.assertStaffNetwork(req.ip);
    return this.operatorAccounts.forgot(dto.email);
  }

  /** Whose link is this? Asked by the console before it shows "choose your password". One answer for every bad link. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('operators/welcome/check')
  staffWelcomeCheck(@Body() dto: StaffWelcomeCheckDto, @Req() req: { ip?: string }) {
    this.assertStaffNetwork(req.ip);
    return this.operatorAccounts.welcomeFor(dto.token);
  }

  /** A member of staff chooses their own password, proven by the link they were emailed: the first, or a new one. It works once. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('operators/welcome')
  staffWelcome(@Body() dto: StaffOwnPasswordDto, @Req() req: { ip?: string }) {
    this.assertStaffNetwork(req.ip);
    return this.operatorAccounts.choosePassword(dto.token, dto.password, Date.now(), { ...(dto.code ? { code: dto.code } : {}), ...(dto.signedAs ? { signedAs: dto.signedAs } : {}) });
  }

  /** The setup key asked to take a sign-in away, and everybody was told: any member of staff stops it. */
  @Roles('operator')
  @Post('operators/:operatorId/removal/stop')
  stopStaffRemoval(@Param('operatorId') operatorId: string, @Actor() actor: IntrospectionResult): OperatorAccountView {
    return this.operatorAccounts.stopRemoval(operatorId, this.staffSelf(actor));
  }

  /** Decline an account somebody asked for, with the reason — or take back your own. */
  @Roles('operator')
  @Post('operators/proposals/:proposalId/decline')
  declineOperator(@Param('proposalId') proposalId: string, @Body() dto: StaffProposalDeclineDto, @Actor() actor: IntrospectionResult) {
    return this.operatorAccounts.decline(proposalId, this.staffSelf(actor), dto.reason);
  }

  /**
   * Take a staff login away. By a member of staff: at once, and its open sessions end; the record is kept. By the
   * SETUP KEY outside a sandbox: announced to everybody on staff first, and finished a day later unless one stops it.
   */
  @Roles('operator')
  @SetupKeyMay()
  @Delete('operators/:operatorId')
  revokeOperator(@Param('operatorId') operatorId: string, @Actor() actor: IntrospectionResult): OperatorAccountView {
    return staffIdOf(actor?.revocationKey) ? this.operatorAccounts.revoke(operatorId, auditActor(actor)) : this.operatorAccounts.removeByKey(operatorId);
  }

  /**
   * A staff member signs in: the password, then the code from their authenticator app. The token carries their name,
   * so nothing has to be typed beside it. An account without two-step sign-in, where it is required, is answered
   * with a secret to scan instead of a token. Rate-limited per caller; each account's code also locks after five misses.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('operators/login')
  operatorLogin(@Body() dto: StaffLoginDto, @Req() req: { ip?: string }) {
    this.assertStaffNetwork(req.ip);
    return this.operatorAccounts.login(dto.email, dto.password, dto.code);
  }

  /** A staff member changes their own password, proven with the current one. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('operators/password')
  changeOperatorPassword(@Body() dto: EntityAdminPasswordDto, @Req() req: { ip?: string }) {
    this.assertStaffNetwork(req.ip);
    return this.operatorAccounts.changePassword(dto.email, dto.password, dto.newPassword);
  }

  /** The signed-in member of staff's own account — what their Settings reads. */
  @Roles('operator')
  @Get('operators/me')
  myStaffAccount(@Actor() actor: IntrospectionResult) {
    return this.operatorAccounts.view(this.staffSelf(actor).operatorId);
  }

  /** 2027-01-01 — promise to keep what they see here to themselves, for whoever came on staff before it was asked at the door. */
  @Roles('operator')
  @Post('operators/me/promise')
  promiseAsStaff(@Body() dto: StaffPromiseDto, @Actor() actor: IntrospectionResult) {
    return this.operatorAccounts.promise(this.staffSelf(actor).operatorId, dto.name);
  }

  /** Set up two-step sign-in from Settings: a secret to scan. Its first code turns it on (`…/confirm`). */
  @Roles('operator')
  @Post('operators/me/two-step')
  startTwoStep(@Actor() actor: IntrospectionResult) {
    return this.operatorAccounts.startTwoStep(this.staffSelf(actor).operatorId);
  }

  @Roles('operator')
  @Post('operators/me/two-step/confirm')
  confirmTwoStep(@Body() dto: TwoStepCodeDto, @Actor() actor: IntrospectionResult) {
    return this.operatorAccounts.confirmTwoStep(this.staffSelf(actor).operatorId, dto.code);
  }

  /**
   * Somebody lost their authenticator. The first member of staff to call this ASKS; a second, different one — and
   * neither of them the person concerned — completes it. Their sessions end; the next sign-in sets it up again.
   */
  @Roles('operator')
  @Post('operators/:operatorId/two-step/reset')
  resetTwoStep(@Param('operatorId') operatorId: string, @Actor() actor: IntrospectionResult) {
    return this.operatorAccounts.resetTwoStep(operatorId, this.staffSelf(actor));
  }

  /** Staff sign-in is fenced to the networks a deployment names (`GLOS_STAFF_NETWORKS`); open everywhere when it names none. */
  private assertStaffNetwork(ip: string | undefined): void {
    if (!staffNetworkAllows(ip)) throw refused('FORBIDDEN', said('refuse.controller.staffSignInIsOpenOnly'));
  }

  /** The member of staff behind this token. The shared setup key is nobody in particular, so it cannot act as one. */
  private staffSelf(actor: IntrospectionResult | undefined): { operatorId: string; name: string } {
    const operatorId = staffIdOf(actor?.revocationKey);
    if (!operatorId) throw refused('FORBIDDEN', said('refuse.controller.signInWithYourOwnStaff'));
    return { operatorId, name: auditActor(actor) };
  }

  /**
   * A company administrator signs in — @Public, like every other login on the network.
   *
   * The token it mints carries the ENTITY (the person acts as the company) and the person's NAME, which
   * is what the audit trail records. That name is established here, at login, rather than typed into a
   * request body later: a self-asserted name is a name anybody can type.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('entities/admins/login')
  entityAdminLogin(@Body() dto: EntityAdminLoginDto) {
    return this.entityAdmins.login(dto.email, dto.password);
  }

  /**
   * Who this company sign-in is: its name and its company, read off the token itself. The console asks it when a tab
   * comes back, instead of signing in again with a password it kept (the user, 2026-10-22: the browser's password
   * manager keeps the password, not the console). A dead or revoked token answers 401, and the console asks to sign in.
   */
  @Roles('entity_admin')
  @Get('entities/admins/me')
  entityAdminMe(@Actor() actor: IntrospectionResult) {
    // Said here, not left to @Roles: a staff token passes every labelled route, and staff are not a company's administrator.
    if (actor?.role !== 'entity_admin' || !actor.tenant) throw refused('FORBIDDEN', said('refuse.controller.onlyACompanySOwnAdministrator'));
    return { name: actor.actorName ?? '', entityId: actor.tenant };
  }

  /**
   * Change your own password — @Public because it proves itself with the CURRENT one.
   *
   * The other half of handing somebody a generated password: without it, "have them change it" is advice
   * nobody can take. It is deliberately not gated on the session: a tab left signed in is not proof that
   * the person at it is the account holder, and the old password is.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('entities/admins/password')
  changeEntityAdminPassword(@Body() dto: EntityAdminPasswordDto) {
    return this.entityAdmins.changePassword(dto.email, dto.password, dto.newPassword);
  }

  /**
   * 2026-12-25 — "FORGOT YOUR PASSWORD?" for a company's sign-in (the owner: "a forgot password link should be emailed"). A
   * link goes to the address if it is a company's sign-in, and the answer is the same when it is not: the door names no
   * login. The link is never in the answer, not even in a sandbox — there the outbox shows the email.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('entities/admins/forgot')
  entityAdminForgot(@Body() dto: EntityAdminForgotDto): { ok: true } {
    return this.entityAdmins.forgot(dto.email);
  }

  /** Whose link is this? Asked by the console before it shows "choose your password". One answer for every bad link. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('entities/admins/password-link/check')
  entityAdminLinkCheck(@Body() dto: StaffWelcomeCheckDto) {
    return this.entityAdmins.passwordLinkFor(dto.token);
  }

  /** A company's administrator chooses their own password, proven by the link they were emailed. It works once. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('entities/admins/password-link')
  entityAdminLinkPassword(@Body() dto: StaffWelcomeDto) {
    return this.entityAdmins.choosePassword(dto.token, dto.password);
  }

  /**
   * Turn a sister's margin knob. Operator-gated today because there is no per-sister admin role yet —
   * when there is, this is the endpoint it owns, scoped to its own entity and nobody else's.
   *
   * It reprices nothing already quoted: every parcel carries the rate it was minted at.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/fee')
  setEntityFee(@Param('entityId') entityId: string, @Body() dto: EntityFeeDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return this.entities.setFeePct(entityId, dto.feePct, auditHand(actor));
  }

  /**
   * Turn a sister's rate knobs — cost of risk, profit on risk, margin — for one lane of work or for
   * everything it does.
   *
   * Three layers rather than one number because they answer different questions, and blended they answer
   * none: a sister earning well cannot otherwise tell whether the market is good or whether it is carrying
   * risk nobody is paying for. They ADD, they do not compound, and their sum is bounded so three
   * innocent-looking numbers cannot price a market out of existence.
   *
   * Operator-gated for now, like the knob above. When sisters get their own administration this is one of
   * the endpoints it owns — scoped to its own entity — and a group-level console reads them side by side.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/rates')
  setEntityRates(@Param('entityId') entityId: string, @Body() dto: EntityRatesDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return this.entities.setRates(entityId, dto, auditHand(actor));
  }

  /** What this sister actually charges for a lane of work, with the three layers stated. Operator-only:
   *  the split is for running the business, never for a customer. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/rates')
  entityRates(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult, @Query('lane') lane?: string) {
    this.requireReach(actor, entityId);
    return { entityId, lane: lane ?? null, ...this.entities.ratesFor(entityId, lane) };
  }

  /**
   * Set what a sister charges a shop or a store to put money in.
   *
   * The knob behind a design decided on 2026-08-18: the payment provider's cost is per PAYMENT, so it is
   * recovered where it occurs rather than baked into a parcel price where the shop that tops up sensibly
   * would be subsidising the one that drips. Flat below a threshold, free above it.
   *
   * Sending `{}` REMOVES the rule, which is how a sister says it charges nothing — distinct from a fee of
   * zero, which the service refuses. Absent means no fee anywhere it is read, so removal is a real and
   * reachable state rather than a number small enough to ignore.
   *
   * It reprices nothing already asked for: a funding request carries the terms it was opened under.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/top-up-fee')
  setEntityTopUpFee(@Param('entityId') entityId: string, @Body() dto: EntityTopUpFeeDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    const removing = dto.freeAbove === undefined && dto.amount === undefined;
    return this.entities.setTopUpFee(entityId, removing ? null : { freeAbove: dto.freeAbove as number, amount: dto.amount as number }, auditHand(actor));
  }

  /**
   * Set what a parcel costs and what each step pays at this company, in its own money.
   *
   * These were constants in the code. Each company now keeps its own figure where it has set one and stands at what
   * every company starts from where it has not, so nothing moves until somebody decides it should.
   *
   * It reprices nothing that has happened: a parcel keeps what its shop was charged and paid at the counter, and a
   * parcel already past its free time keeps the daily rate it started at. A step done after the change is paid at
   * the new figure.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/amounts')
  setEntityAmounts(@Param('entityId') entityId: string, @Body() dto: EntityAmountsDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    const entity = this.entities.setAmounts(entityId, { ...dto }, auditHand(actor));
    // THE PRICE OF A PARCEL IS THE FLOAT A SHOP NEEDS, so every open or shut counter of this company is judged again
    // against the new one, now. A shop's state is otherwise only worked out when money moves on its own float: a
    // shop shut at the old price would stay shut at a price it can afford until its next payment. Only shops that
    // are open or shut — one that was never funded is not opened by a change of price.
    for (const shop of this.agents.list()) {
      if ((shop.status === 'ACTIVE' || shop.status === 'LOCKED') && this.agents.entityIdOrNone(shop) === entityId) this.agents.refreshLock(shop.did);
    }
    return entity;
  }

  /**
   * Set the tax a sister collects — a different kind of knob from the three above, and the one place in
   * this system where a rate is not ours to choose.
   *
   * Two things it refuses. A rate above zero without a registration number: charging tax you are not
   * registered to collect is money taken from a customer in the name of an authority that has never heard
   * of you. And the group: it is the merchant of record nowhere, so it collects nothing anywhere.
   *
   * Like every other rate here it reprices nothing already sold — a shipment carries the tax rate it was
   * minted at, because a rate change has a date and every sale before it was correctly taxed at the old one.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/tax')
  setEntityTax(@Param('entityId') entityId: string, @Body() dto: EntityTaxDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return this.entities.setTax(entityId, dto, auditHand(actor));
  }

  /** The tax that applies to a lane of work, and the registration it is collected under. Operator-gated
   *  like its neighbours, though unlike the rate split this is not a secret: what a customer was charged
   *  and by whom appears on their own receipt. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/tax')
  entityTax(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult, @Query('lane') lane?: string) {
    this.requireReach(actor, entityId);
    return { entityId, lane: lane ?? null, ...this.entities.taxFor(entityId, lane) };
  }

  /**
   * Set what a sister covers when it breaks something, and what it charges to cover more.
   *
   * This is the policy an upheld damage award is checked against. Until it existed the network's
   * liability was undefined — an adjudicator had a number to type and nothing to check it against — and
   * a sanity bound in a service method was standing in for a commercial decision.
   *
   * Every sister starts covering nothing, because a free limit invented in this codebase would be a
   * promise nobody costed. Setting one is a deliberate commercial act, exactly like the rates and the tax.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/insurance')
  setEntityInsurance(@Param('entityId') entityId: string, @Body() dto: EntityInsuranceDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    // PAYING FROM A COMPANY'S OWN BOOKS IS NOT OPEN YET. Stating cover is what switches it on, and two things it
    // needs are not built: an award would be one member of staff's decision, and nothing pays — or even lists — an
    // award owed to a sender who paid at a counter. Until both exist every reported problem ends in the damage claim
    // report (the user, 2026-10-12: "I wonder whether that is our jurisdiction"). Taking cover AWAY is always allowed.
    if ((dto.freeLimit ?? 0) > 0 || (dto.premiumPct ?? 0) > 0) {
      throw refused('INVALID_STATE', said('refuse.controller.aCompanyCannotStateCoverYet'));
    }
    return this.entities.setInsurance(entityId, dto, auditHand(actor));
  }

  /** What this sister covers on a lane of work. Not a secret — a shipper cannot decide whether to declare
   *  a value without knowing what is already covered and what more would cost, so the same figures ride
   *  on every public quote. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/insurance')
  entityInsurance(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult, @Query('lane') lane?: string) {
    this.requireReach(actor, entityId);
    return { entityId, lane: lane ?? null, ...this.entities.insuranceFor(entityId, lane) };
  }

  /**
   * Say which of a CARRIER's own papers this sister will not trade without.
   *
   * The dates themselves are recorded and shown whatever is set here — this decides only the consequence
   * of one having lapsed: the carrier's runs come off the board and it can be sold no new work, or it
   * stays a red row somebody has to act on. See CarrierPapersRule for why nothing is the default.
   *
   * The whole list, every time. "Which papers do you enforce" has a complete answer, and a patch could
   * never express turning the last one off.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/carrier-papers')
  setEntityCarrierPapers(@Param('entityId') entityId: string, @Body() dto: CarrierPapersDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return this.entities.setCarrierPapers(entityId, dto.enforce ?? [], auditHand(actor));
  }

  /**
   * Round 38 — where this country's company requires a seal (the user: "Each country decides"): on loads taken over in its
   * country that cross a border, on container legs. Staff and the company's own administrators, as for the carrier papers.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/seal-rules')
  setEntitySealRules(@Param('entityId') entityId: string, @Body() dto: SealRulesDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    this.entities.setSealRules(entityId, dto, auditHand(actor));
    return { entityId, ...this.entities.sealRulesFor(entityId) };
  }

  /**
   * Round 38 — the custody cap for new shops and new independent riders here (the user: "Count cap that grows"): what a
   * new one holds or carries at once, and after how many hand-overs it lifts. Staff and the company's own administrators.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/custody-caps')
  setEntityCustodyCaps(@Param('entityId') entityId: string, @Body() dto: CustodyCapsDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    this.entities.setCustodyCaps(entityId, { shop: dto.shop, rider: dto.rider }, auditHand(actor));
    return { entityId, ...this.entities.custodyCapsFor(entityId) };
  }

  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/custody-caps')
  entityCustodyCaps(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return { entityId, ...this.entities.custodyCapsFor(entityId) };
  }

  /* --- 2026-11-08 — a country's zones (zone pricing, step 1): its company's own administrators, or staff. --- */

  /** Its price groups, the map in force, a draft being worked on, the versions, and the shops and hubs in no zone. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/zones')
  entityZones(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().setup(entityId);
  }

  /** The shapes of a map's areas, and the zone each is in: the draft when one is open, else the map in force. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/zones/shapes')
  @ApiQuery({ name: 'version', required: false })
  entityZoneShapes(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult, @Query('version') version?: string): ZoneShapesView {
    this.requireReach(actor, entityId);
    const v = version != null && version !== '' ? Number(version) : undefined;
    if (v != null && !(Number.isInteger(v) && v > 0)) throw refused('VALIDATION_FAILED', said('refuse.controller.aMapVersionIsAWhole'), { field: 'version' });
    return this.zonesOf().shapes(entityId, v);
  }

  /** The country's official areas from a boundary file: a new draft, one zone per area. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/areas')
  importEntityZoneAreas(@Param('entityId') entityId: string, @Body() dto: ImportZoneAreasDto, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().importAreas(entityId, dto, auditHand(actor));
  }

  /** A draft from the first map proposed for this country, where there is one (Kenya's, for Kenya's company alone). */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/proposal')
  startEntityZoneProposal(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().startFromProposal(entityId, auditHand(actor));
  }

  /* --- 2026-11-09 — which hub serves each zone (the catchments-and-runs plan, Part A, D1): its company, or staff. --- */

  /** Each zone of the map in force with its hub, the country's hubs, and how many zones no hub serves yet. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/catchments')
  entityCatchments(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): CatchmentsView {
    this.requireReach(actor, entityId);
    return this.catchmentsOf().view(entityId);
  }

  /** Every zone without a hub given the nearest of the country's hubs by road: a proposal until a person keeps it. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/catchments/propose')
  proposeCatchments(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): CatchmentsView {
    this.requireReach(actor, entityId);
    return this.catchmentsOf().propose(entityId, auditHand(actor));
  }

  /** 2026-11-09 — a net of hubs: a hub added to a zone, or taken away from it (the zone it stands in too). */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/catchments/:code')
  assignCatchment(@Param('entityId') entityId: string, @Param('code') code: string, @Body() dto: CatchmentAssignDto, @Actor() actor: IntrospectionResult): CatchmentsView {
    this.requireReach(actor, entityId);
    return this.catchmentsOf().setServing(entityId, code, dto.mdpId, dto.serve, auditHand(actor));
  }

  private catchmentsOf(): CatchmentService {
    if (!this.catchments) throw refused('INVALID_STATE', said('refuse.controller.catchmentsAreNotAvailableHere'));
    return this.catchments;
  }

  /* --- 2026-11-12 — a country's road map of hubs (the plan "Hubs on the Road", step 2): its company, or staff. --- */

  /** The system's proposal, the map being looked at, the map in force, and the hubs joined or gone since. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/road-map')
  entityRoadMap(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): RoadMapView {
    this.requireReach(actor, entityId);
    return this.roadMapsOf().view(entityId);
  }

  /** The proposal made the map being looked at. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/road-map/propose')
  proposeRoadMap(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): RoadMapView {
    this.requireReach(actor, entityId);
    return this.roadMapsOf().propose(entityId, auditHand(actor));
  }

  /** A hub made a stop, or local only. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/road-map/hubs/:mdpId')
  setRoadMapRole(@Param('entityId') entityId: string, @Param('mdpId') mdpId: string, @Body() dto: RoadMapRoleDto, @Actor() actor: IntrospectionResult): RoadMapView {
    this.requireReach(actor, entityId);
    return this.roadMapsOf().setRole(entityId, mdpId, dto.role, auditHand(actor));
  }

  /** A road between two stops added, or taken away. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/road-map/links')
  setRoadMapLink(@Param('entityId') entityId: string, @Body() dto: RoadMapLinkDto, @Actor() actor: IntrospectionResult): RoadMapView {
    this.requireReach(actor, entityId);
    return this.roadMapsOf().setLink(entityId, dto.a, dto.b, dto.on, auditHand(actor));
  }

  /** The country's minimum distance between two stops (D1). */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/road-map/min-km')
  setRoadMapMinKm(@Param('entityId') entityId: string, @Body() dto: RoadMapMinKmDto, @Actor() actor: IntrospectionResult): RoadMapView {
    this.requireReach(actor, entityId);
    return this.roadMapsOf().setMinKm(entityId, dto.km, auditHand(actor));
  }

  /** The map being looked at, put in force. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/road-map/confirm')
  confirmRoadMap(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): RoadMapView {
    this.requireReach(actor, entityId);
    return this.roadMapsOf().confirm(entityId, auditHand(actor));
  }

  /* --- 2026-11-12 — where hubs are needed (the plan "Hubs on the Road", step 3): its company, or staff. --- */

  /** Coverage, demand and pressure by zone and hub, and what the map suggests, most strongly first. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/hub-density')
  entityHubDensity(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): HubDensityView {
    this.requireReach(actor, entityId);
    return this.hubDensityOf().view(entityId);
  }

  /* --- 2026-11-12 — the country's hub list (the owner's D2 and D7): its company, or staff. --- */

  /** Its hubs (joined), the places a hub is needed, and the places staff added — with their fields and status. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/hub-list')
  entityHubList(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): HubListView {
    this.requireReach(actor, entityId);
    return this.hubListOf().view(entityId);
  }

  /** A hub place staff add themselves. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/hub-list')
  addHubRow(@Param('entityId') entityId: string, @Body() dto: HubRowNewDto, @Actor() actor: IntrospectionResult): HubListView {
    this.requireReach(actor, entityId);
    return this.hubListOf().add(entityId, dto, auditHand(actor));
  }

  /** A row's fields filled in, its status moved (never to joined; rejected with why). */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/hub-list/:rowId')
  updateHubRow(@Param('entityId') entityId: string, @Param('rowId') rowId: string, @Body() dto: HubRowDto, @Actor() actor: IntrospectionResult): HubListView {
    this.requireReach(actor, entityId);
    return this.hubListOf().update(entityId, rowId, dto, auditHand(actor));
  }

  /** The invitation to join from a row: its code made, for the link staff send. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/hub-list/:rowId/invite')
  inviteHubRow(@Param('entityId') entityId: string, @Param('rowId') rowId: string, @Actor() actor: IntrospectionResult): HubListView {
    this.requireReach(actor, entityId);
    return this.hubListOf().invite(entityId, rowId, auditHand(actor));
  }

  private hubListOf(): HubListService {
    if (!this.hubList) throw refused('INVALID_STATE', said('refuse.controller.theHubListIsNotAvailable'));
    return this.hubList;
  }

  /** How far a zone's shops may be from a hub, by its group (D6). */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/hub-density/reach')
  setDensityReach(@Param('entityId') entityId: string, @Body() dto: DensityReachDto, @Actor() actor: IntrospectionResult): HubDensityView {
    this.requireReach(actor, entityId);
    return this.hubDensityOf().setReach(entityId, dto, auditHand(actor));
  }

  private hubDensityOf(): HubDensityService {
    if (!this.hubDensity) throw refused('INVALID_STATE', said('refuse.controller.whereHubsAreNeededIsNot'));
    return this.hubDensity;
  }

  private roadMapsOf(): RoadMapService {
    if (!this.roadMaps) throw refused('INVALID_STATE', said('refuse.controller.theRoadMapOfHubsIs'));
    return this.roadMaps;
  }

  /* --- 2026-11-08 — a country's price card (zone pricing, step 2): its company's own administrators, or staff. --- */

  /**
   * 2026-11-08 — PRICE AND COST PER PAIR OF ZONES, a week at a time (step 4): what its card priced each pair at and what
   * carrying them was planned to cost, worst first, with the pairs priced below cost counted. `week`: a day in it.
   */
  @Roles('operator', 'entity_admin')
  @ApiQuery({ name: 'week', required: false, description: 'YYYY-MM-DD — a day in the week (Sunday to Saturday); this week where absent' })
  @Get('entities/:entityId/price-cards/report')
  entityPriceReport(@Param('entityId') entityId: string, @Query('week') week: string | undefined, @Actor() actor: IntrospectionResult): PriceReportView {
    this.requireReach(actor, entityId);
    if (!this.priceReports) throw refused('NOT_FOUND', said('refuse.controller.thePriceReportIsNotAvailable'));
    return this.priceReports.weekOf(entityId, week);
  }

  /** Its settings, the card in force, the cards on their way with what still stops them, and each cell's estimated cost. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/price-cards')
  entityPriceCards(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().overview(entityId);
  }

  /**
   * 2026-11-12 — the owner's D3: how parcels are priced in the country — a fixed card (one price per size, near or far) or by
   * factors (the zones card). Every country starts on a fixed card. Logged.
   */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/pricing-mode')
  setEntityPricingMode(@Param('entityId') entityId: string, @Body() dto: PricingModeDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    this.entities.setPricingMode(entityId, dto.mode, auditHand(actor));
    return this.cardsOf().overview(entityId);
  }

  /**
   * 2026-11-12 — A LARGE SENDER'S OWN RATE (the owner's D3: "Large senders negotiate"): the country's rates, its sender accounts,
   * and the weights a contract card is priced at. Proposed by staff, approved by a second member of staff, ended by staff.
   */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/business-rates')
  entityBusinessRates(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): BusinessRatesView {
    this.requireReach(actor, entityId);
    return this.ratesOf().view(entityId);
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/business-rates')
  proposeBusinessRate(@Param('entityId') entityId: string, @Body() dto: BusinessRateDto, @Actor() actor: IntrospectionResult): BusinessRatesView {
    this.requireReach(actor, entityId);
    return this.ratesOf().propose(entityId, dto, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/business-rates/:vendorId/approve')
  approveBusinessRate(@Param('entityId') entityId: string, @Param('vendorId') vendorId: string, @Actor() actor: IntrospectionResult): BusinessRatesView {
    this.requireReach(actor, entityId);
    return this.ratesOf().approve(entityId, vendorId, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/business-rates/:vendorId/end')
  endBusinessRate(@Param('entityId') entityId: string, @Param('vendorId') vendorId: string, @Actor() actor: IntrospectionResult): BusinessRatesView {
    this.requireReach(actor, entityId);
    return this.ratesOf().end(entityId, vendorId, this.doerOf(actor));
  }

  /** Whether its regulator must have each card filed and cleared, and how many days' notice a new card gives. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/settings')
  setEntityPriceCardSettings(@Param('entityId') entityId: string, @Body() dto: PriceCardSettingsDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().setSettings(entityId, dto, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/draft')
  startEntityPriceCard(@Param('entityId') entityId: string, @Body() dto: PriceCardStartDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().startDraft(entityId, dto.zoneMapVersion, this.doerOf(actor), Date.now(), dto.kind ?? 'zones');
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/draft/terms')
  saveEntityPriceCard(@Param('entityId') entityId: string, @Body() dto: PriceCardTermsDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().saveDraft(entityId, dto as unknown as PriceCardTerms, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Delete('entities/:entityId/price-cards/draft')
  discardEntityPriceCard(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().discardDraft(entityId, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/draft/ready')
  readyEntityPriceCard(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().ready(entityId, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/:version/filed')
  fileEntityPriceCard(@Param('entityId') entityId: string, @Param('version') version: string, @Body() dto: PriceCardRefDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().filed(entityId, this.versionOf(version), dto.reference, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/:version/cleared')
  clearEntityPriceCard(@Param('entityId') entityId: string, @Param('version') version: string, @Body() dto: PriceCardRefDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().cleared(entityId, this.versionOf(version), dto.reference, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/:version/approve')
  approveEntityPriceCard(@Param('entityId') entityId: string, @Param('version') version: string, @Body() dto: PriceCardApproveDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().approve(entityId, this.versionOf(version), dto.from, this.doerOf(actor), Date.now(), dto.takesOver === true);
  }

  /** 2026-12-31 — a ready card given back to be changed: a draft again, its prices kept, with what to change. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/:version/back')
  giveBackEntityPriceCard(@Param('entityId') entityId: string, @Param('version') version: string, @Body() dto: PriceCardBackDto, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().back(entityId, this.versionOf(version), dto.why, this.doerOf(actor));
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/price-cards/:version/withdraw')
  withdrawEntityPriceCard(@Param('entityId') entityId: string, @Param('version') version: string, @Actor() actor: IntrospectionResult): PriceCardsView {
    this.requireReach(actor, entityId);
    return this.cardsOf().withdraw(entityId, this.versionOf(version), this.doerOf(actor));
  }

  /** A price tried on a card: two zones, a weight or measurements, door or shop, fragile or not — line by line. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/price-cards/price')
  @ApiQuery({ name: 'version', required: false })
  @ApiQuery({ name: 'kg', required: false })
  @ApiQuery({ name: 'l', required: false })
  @ApiQuery({ name: 'w', required: false })
  @ApiQuery({ name: 'h', required: false })
  @ApiQuery({ name: 'door', required: false })
  @ApiQuery({ name: 'fragile', required: false })
  tryEntityPrice(
    @Param('entityId') entityId: string,
    @Actor() actor: IntrospectionResult,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('version') version?: string,
    @Query('kg') kg?: string,
    @Query('l') l?: string,
    @Query('w') w?: string,
    @Query('h') h?: string,
    @Query('door') door?: string,
    @Query('fragile') fragile?: string,
  ): ZonePrice {
    this.requireReach(actor, entityId);
    const n = (v?: string) => (v != null && v !== '' && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : undefined);
    const dims = n(l) && n(w) && n(h) ? { l: n(l)!, w: n(w)!, h: n(h)! } : undefined;
    return this.cardsOf().price(entityId, { from, to, kg: n(kg), dims, door: door === 'true', fragile: fragile === 'true' }, version ? this.versionOf(version) : undefined);
  }

  /** The country's price groups, the whole list in its order. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/groups')
  setEntityZoneGroups(@Param('entityId') entityId: string, @Body() dto: ZoneGroupsDto, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().setGroups(entityId, dto.groups, auditHand(actor));
  }

  /** A new draft, copied from the newest published map. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/draft')
  startEntityZoneDraft(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().startDraft(entityId, auditHand(actor));
  }

  @Roles('operator', 'entity_admin')
  @Delete('entities/:entityId/zones/draft')
  discardEntityZoneDraft(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().discardDraft(entityId, auditHand(actor));
  }

  /** A zone of the draft renamed, or given another group. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/draft/zones/:code')
  changeEntityZone(@Param('entityId') entityId: string, @Param('code') code: string, @Body() dto: ZoneChangeDto, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().changeZone(entityId, code, dto, auditHand(actor));
  }

  /** Zones of the draft made one. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/draft/merge')
  mergeEntityZones(@Param('entityId') entityId: string, @Body() dto: ZoneMergeDto, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().merge(entityId, dto.codes, dto.name, auditHand(actor));
  }

  /** Areas of the draft moved to another zone, or into a new one. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/draft/move')
  moveEntityZoneAreas(@Param('entityId') entityId: string, @Body() dto: ZoneMoveDto, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().move(entityId, dto.areas, dto.to, dto.name, auditHand(actor));
  }

  /** The draft published, from now or a date to come. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/zones/draft/publish')
  publishEntityZones(@Param('entityId') entityId: string, @Body() dto: ZonePublishDto, @Actor() actor: IntrospectionResult): ZoneSetupView {
    this.requireReach(actor, entityId);
    return this.zonesOf().publish(entityId, dto.from, auditHand(actor));
  }

  /**
   * Round 38 — WHERE THE CALLER STANDS UNDER THE CUSTODY CAP: a shop (and its people at the counter) or an independent rider.
   * Nothing when no cap applies to them now — set by nobody, lifted, or a fleet's driver.
   */
  @SignedIn()
  @Get('custody-cap')
  @AtTheCounter()
  custodyCap(@Actor() actor: IntrospectionResult): CustodyCapView {
    const standing = actor?.role === 'agent' && actor.did ? this.parcels.shopStanding(actor.did) : actor?.role === 'driver' && actor.did ? this.parcels.riderStanding(actor.did) : undefined;
    return standing ? { capped: true, ...standing } : { capped: false };
  }

  /** 2026-11-12 — the owner's D3: the ceiling on a hub's fees, as a multiple of the list figure. Staff and its administrators. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/hub-fee-ceiling')
  setHubFeeCeiling(@Param('entityId') entityId: string, @Body() dto: HubFeeCeilingDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    this.entities.setHubFeeCeiling(entityId, dto.multiple, auditHand(actor));
    return { entityId, multiple: this.entities.hubFeeCeilingFor(entityId) };
  }

  /** 2026-12-08 — hub plan part 3: the largest bag a hub in this country may use, in units. Staff and its administrators. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/hub-bag-units-max')
  setHubBagUnitsMax(@Param('entityId') entityId: string, @Body() dto: HubBagUnitsMaxDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    this.entities.setHubBagUnitsMax(entityId, dto.units, auditHand(actor));
    return { entityId, units: this.entities.hubBagUnitsMaxFor(entityId) };
  }

  /** 2026-11-12 — hubs that asked for fees above the ceiling, waiting for a member of staff: the fees, the ceiling, the list. */
  @Roles('operator')
  @Get('hub-fees')
  hubFeesAsked() {
    // 2026-12-15 — with what it charges per kind of unit received now, beside any receiving fee it asked (E3).
    return this.mdps.feesAsked().map((m) => {
      const receiving = this.mdps.receivingFeesOf(m.mdpId);
      return { mdpId: m.mdpId, name: m.name, country: this.mdps.countryOf(m), currency: this.mdps.currencyOf(m), pricePerParcel: m.pricePerParcel, passOnFee: this.mdps.passOnFeeOf(m), ...(receiving ? { receiving } : {}), asked: m.feeAsked!, ceiling: this.mdps.feeCeilingOf(m) };
    });
  }

  /** 2026-11-12 — a member of staff decides them: approved, they are the hub's fees; refused, with why. */
  @Roles('operator')
  @Post('mdps/:id/fee-decision')
  decideHubFees(@Param('id') id: string, @Body() dto: HubFeeDecisionDto, @Actor() actor: IntrospectionResult) {
    return this.mdps.decideFees(id, dto.approve, staffOf(actor).name, dto.reason);
  }

  /** 2026-11-09 (D6) — how a country's company pays runs and extra legs: by bag or by km. Staff and its own administrators. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/run-pay')
  entityRunPay(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return { entityId, mode: this.entities.runPayFor(entityId) };
  }

  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/run-pay')
  setEntityRunPay(@Param('entityId') entityId: string, @Body() dto: RunPayDto, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    this.entities.setRunPay(entityId, dto.mode, auditHand(actor));
    return { entityId, mode: this.entities.runPayFor(entityId) };
  }

  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/seal-rules')
  entitySealRules(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return { entityId, ...this.entities.sealRulesFor(entityId) };
  }

  /** What this sister enforces against its carriers. An empty list is the answer for most of them. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/carrier-papers')
  entityCarrierPapers(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    return { entityId, ...this.entities.carrierPapersFor(entityId) };
  }

  /**
   * What a margin change actually did. Not just what each rate earned — that half is arithmetic — but
   * what happened to the NUMBER of shipments after it, which can only be observed. Read as a timeline of
   * spells, so a rate raised and then lowered again shows as two separate periods to compare.
   */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/rate-impact')
  entityRateImpact(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult) {
    this.requireReach(actor, entityId);
    const entity = this.entities.get(entityId);
    return { entityId, currency: entity.currency, currentPct: this.entities.feePctOf(entityId), ...this.parcels.rateImpact(entityId) };
  }

  /** Operator KYC review queue — agents awaiting a decision. */
  @Roles('operator')
  @Get('agents/kyc-queue')
  kycQueue(): KycQueueRow[] {
    // 2026-12-09 — a shop stopped by staff shows its stop as every staff view of it reads it: with who did it (w-stop 2).
    // 2026-12-09 (w6-hub) — and how far its own pin is from where its typed address places it: advice for staff, never a gate.
    // 2026-12-15 — and whether its country's law asks a shop's owner for a clean criminal record (E5): the row says the
    // declaration only there.
    return this.agents.kycQueue().map((a) => ({ ...(a.stoppedByStaff ? { ...a, stoppedByStaff: this.agents.stopOf(a.did) } : a), ...pinApart(a), recordAsked: criminalRecordAsked(this.agents.countryOf(a), 'shop') }));
  }

  /**
   * One paper a shop sent, while it waits for staff to decide: its trading licence, its owner's ID or a photo of its front (or its
   * thumbnail via ?variant=thumb). For staff who check papers, in the shop's country. Any other picture, and any paper once staff
   * have decided, is not found.
   */
  @Roles('operator')
  @Get('agents/:did/papers/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  shopPaper(@Param('did') did: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined): StreamableFile {
    if (!this.agents.papersAwaitingDecision(did).includes(mediaId)) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    const { bytes, contentType } = this.media.blob(mediaId, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /**
   * Shops that started joining and stopped.
   *
   * Deliberately NOT part of the KYC queue: nothing here is waiting on a decision by us, so it does not
   * belong in a list whose count means "somebody must act". It is a list of people to ring.
   */
  @Roles('operator')
  @Get('agents/unfinished')
  unfinishedSignups() {
    return { items: this.agents.unfinished() };
  }

  @Roles('agent', 'operator')
  @Post('agents/:did/ping')
  @AtTheCounter()
  ping(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — "online" is what the shop's own phone says (the owner, S5): staff could make a shop look online that is not.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.onlyTheShopSaysItIsOnline'));
    this.assertAgentActs(did, actor);
    return this.shopFor(this.agents.ping(did), actor);
  }

  /** Agent marks the shop open or temporarily closed. */
  @Roles('agent', 'operator')
  @Post('agents/:did/availability')
  @AtTheCounter()
  setAvailability(@Param('did') did: string, @Body() dto: AvailabilityDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    return this.shopFor(this.agents.setAvailability(did, dto.open), actor);
  }

  /**
   * 2026-12-24 — THE SHOP STAYS OPEN LONGER TODAY (open-longer.ts; the owner: "Same extra time for a shop in fact"): one tap, by half
   * an hour, an hour or two; 0 closes at the usual time again. The shop's own act, at its counter as "close for now" is (its owner or
   * whoever works the counter), never staff in its name; kept in the counter's own record of who did what. Today only.
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/open-longer')
  @AtTheCounter()
  openLonger(@Param('did') did: string, @Body() dto: OpenLongerDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    const a = this.agents.openLonger(did, dto.minutes);
    const longer = this.agents.longerOf(a);
    return { ...this.shopFor(a, actor), ...(longer ? { longer } : {}) };
  }

  /**
   * Set the weekly opening schedule (pickup window + ETA constraint). 2026-12-15 — once approved, never below a shop's least: 5 days a
   * week, 8 hours on each (E6; AgentService.setHours refuses, saying what is needed).
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/hours')
  setHours(@Param('did') did: string, @Body() dto: SetHoursDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    return this.shopFor(this.agents.setHours(did, dto.openingHours), actor);
  }

  /**
   * 2026-12-15 — THE SHOP PLANS A CLOSURE (a holiday; the owner, E6): its first and last day, and why if it wishes. The shop's own act,
   * from its owner's sign-in; refused before anything is written (shop-closure.ts). The receivers of its shelf are told its days.
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/closures')
  planClosure(@Param('did') did: string, @Body() dto: PlanClosureDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    this.agents.planClosure(did, dto);
    return this.shopFor(this.agents.get(did), actor);
  }

  /** 2026-12-15 — a closure's last day brought forward (E6): the receivers of its shelf are told the new days. */
  @Roles('agent', 'operator')
  @Post('agents/:did/closures/:closureId/shorten')
  shortenClosure(@Param('did') did: string, @Param('closureId') closureId: string, @Body() dto: ShortenClosureDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    this.agents.shortenClosure(did, closureId, dto.to);
    return this.shopFor(this.agents.get(did), actor);
  }

  /** 2026-12-15 — a closure called off (E6): before its first day it closes nothing; during it, the shop opens again now. */
  @Roles('agent', 'operator')
  @Post('agents/:did/closures/:closureId/call-off')
  callOffClosure(@Param('did') did: string, @Param('closureId') closureId: string, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    this.agents.callOffClosure(did, closureId);
    return this.shopFor(this.agents.get(did), actor);
  }

  /**
   * Reconfigure the shelf grid (rows × columns). Through the shelf itself, which knows what is standing on
   * it: a change that would strand a parcel in a slot that no longer exists is refused, by slot and parcel.
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/shelf')
  setShelf(@Param('did') did: string, @Body() dto: ShelfDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    return this.shopFor(this.shelf.reconfigure(did, dto), actor);
  }

  /** Declare the floor room for outbound BAGS — the shelf's counterpart for the other pile in the room. */
  @Roles('agent', 'operator')
  @Post('agents/:did/bag-bays')
  setBagBays(@Param('did') did: string, @Body() dto: BagBaysDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — its bag room is the shop's own setting (assertShopSetsItsOwn): staff are refused before anything else.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aShopSetsItsOwnSettings'));
    return this.shopFor(this.agents.setBagBays(actingDid(actor, did), dto.bays, dto.closedRoom), actor);
  }

  /** Move the shop's map pin (My-shop location editor). */
  @Roles('agent', 'operator')
  @Post('agents/:did/location')
  setLocation(@Param('did') did: string, @Body() dto: SetLocationDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    const shop = this.agents.setLocation(did, { lat: dto.lat, lng: dto.lng }, Date.now(), dto.city);
    if (dto.city !== undefined) this.facts?.recountPlace(did);
    return this.shopFor(shop, actor);
  }

  /**
   * 2026-12-09 (w6-hub round 2) — THE SHOP CHANGES ITS ADDRESS, placed again by the same search as at sign-up (the outside geocoder
   * where one is set, the offline gazetteer where not; never a stand-in point), kept to the shop's country. An address no search
   * finds is refused NOT_FOUND before anything is written (AgentService.setAddress). Its own word from its own sign-in, as its pin.
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/address')
  async setShopAddress(@Param('did') did: string, @Body() dto: SiteAddressDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    const shop = this.agents.get(did);
    const address = dto.physicalAddress?.trim();
    const found = address && this.places ? await this.places.search(address, [this.agents.countryOf(shop)]) : null;
    return this.shopFor(this.agents.setAddress(did, dto.physicalAddress, placedFrom(found)), actor);
  }

  /**
   * 2026-11-13 — A SHOP'S TOOLS (the owner: "shop and hub tools"): read by the shop and by staff; said by the shop alone, from
   * its own sign-in — what it has at its counter is its word, and staff change nothing in its name.
   */
  @Roles('agent', 'operator')
  @Get('agents/:did/tools')
  shopTools(@Param('did') did: string, @Actor() actor: IntrospectionResult): SiteToolsView {
    this.assertAgentActs(did, actor);
    return this.agents.toolsOf(this.agents.get(did));
  }

  @Roles('agent', 'operator')
  @Put('agents/:did/tools')
  setShopTools(@Param('did') did: string, @Body() dto: SiteToolsDto, @Actor() actor: IntrospectionResult): SiteToolsView {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aShopSaysItsOwnTools'));
    this.assertAgentActs(did, actor);
    return this.agents.setTools(did, dto as unknown as SiteToolsInput, auditActor(actor));
  }

  /** Set (or clear) the shop-front photo shown on the My-shop dashboard. */
  @Roles('agent', 'operator')
  @Post('agents/:did/shopfront')
  setShopfront(@Param('did') did: string, @Body() dto: ShopfrontDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    return this.shopFor(this.agents.setShopfront(did, dto.mediaId), actor);
  }

  /**
   * 2026-12-09 — THE SHOP TAKES A NEW NAME (P3; settled by common practice: a renamed business is listed "formerly …" for a
   * while). Its own word from its own sign-in, as its hours and its pin: staff are refused before anything else. Its former name
   * still finds it for 90 days, wherever a shop is looked for by name, shown beside the new one (former-names.ts).
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/name')
  renameShop(@Param('did') did: string, @Body() dto: RenameShopDto, @Actor() actor: IntrospectionResult) {
    this.assertShopSetsItsOwn(did, actor);
    const renamed = this.agents.rename(did, dto.shopName);
    return { ...this.shopFor(renamed, actor), ...formerlyOf(renamed), ...renameStanding(renamed) };
  }

  /**
   * 2026-12-09 — STAFF REFUSE A SHOP'S NAME (moderation; the coordinator, settled by common practice): with why, by their own
   * sign-in — never a name typed for the shop (S2). Back to its previous name at once; told why, never who; asked to choose
   * another, which does not wait 30 days. Who and why: its staff history. Staff who vet places.
   */
  @Roles('operator')
  @Post('agents/:did/name/refuse')
  refuseShopName(@Param('did') did: string, @Body() dto: FleetStopDto, @Actor() actor: IntrospectionResult): { did: string; shopName: string; nameRefused?: Agent['nameRefused'] } {
    const a = this.agents.refuseName(did, dto.reason, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { did, shopName: a.shopName, nameRefused: a.nameRefused };
  }

  /**
   * What this shop should be bagging: its waiting parcels grouped by NEXT HOP, plus the bags it already
   * has open. Several bags at once is the normal case — direct-to-Addis alongside one for the local hub.
   */
  @Roles('agent', 'operator')
  @Get('agents/:did/bag-plan')
  @AtTheCounter()
  bagPlan(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    return this.bagPlans.forShop(actingDid(actor, did));
  }

  /** Drop a waiting parcel into the shop's bag — refuses one that is going somewhere else. */
  @Roles('agent', 'operator')
  @Post('agents/:did/totes/:code/fill')
  @AtTheCounter()
  @ApiHeader({ name: 'sbg-queued-at', required: false, description: 'Sent by the app’s outbox with a step made where there was no signal: when it was made. Done already, it is recorded — never refused for going another way than the parcel’s plan.' })
  fillShopBag(@Param('did') did: string, @Param('code') code: string, @Body() dto: FillToteDto, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    return this.mdps.fillShopBag(code, actingDid(actor, did), dto.parcelId, dto.observedAt, offPlanSaid(dto, queuedAtOf(req)));
  }

  /** Seal the bag — where the completeness gate lives for a bagged hand-over (see sealShopBag). */
  @Roles('agent', 'operator')
  @Post('agents/:did/totes/:code/seal')
  @AtTheCounter()
  sealShopBag(@Param('did') did: string, @Param('code') code: string, @Body() dto: SealBagDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    return this.mdps.sealShopBag(code, actingDid(actor, did), { ...dto, by: actor?.actorName });
  }

  /** The shelf grid + free-slot availability for a PUDO. */
  @Roles('agent', 'operator')
  @Get('agents/:did/shelf')
  @AtTheCounter()
  getShelf(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertAgentOwner(did, actor);
    // 2026-11-05 — PRE-DROP-OFF: the places held for bookings, and the bookings themselves — what is coming to be handed in.
    return { grid: this.shelf.grid(did), capacity: this.shelf.capacity(did), available: this.shelf.available(did), held: this.shelf.held(did), expected: this.expectedAt(did) };
  }

  // `currency` travels with every balance that leaves the system: a bare number is ambiguous the moment
  // a second currency exists anywhere in the network, and that is a change nobody remembers to audit for.
  /** Every shop. Network staff read the whole record; anybody else signed in gets the card the public map shows. */
  @SignedIn()
  @Get('agents')
  @AtTheCounter()
  @ApiQuery({ name: 'view', required: false, description: 'Staff: `light` gives each shop’s name, place, state and last sign of life only — for a map and a count.' })
  @ApiQuery({ name: 'state', required: false, description: 'Staff: only the shops whose row says this state (locked, kyc, draft, unfunded, offline, nofloat, low, active).' })
  listAgents(@Actor() actor: IntrospectionResult, @Query('view') view?: string, @Query('state') state?: string): object[] {
    // THE WHOLE RECORD IS THE NETWORK'S: a shop's float, its papers and what was said about them, the tablet it is
    // bound to. This answered ANY sign-in with all of it — the driver's app asks here for the places it can route
    // toward, and was handed every shop's balance with them.
    if (actor?.role !== 'operator') return this.agents.list().map((a) => this.shopCard(a));
    // 2026-11-30 — THE LIGHT LIST: what the console's map, its count of shops heard from, and a pick by name need of
    // EVERY shop. The float, the rating, the shelf and the tools are worked out for the rows of a page only (asked with
    // q, limit and offset), not for every shop of a country at each read.
    // 2026-12-09 (w2-shop) — and two facts off the record itself, nothing worked out: who placed it (its own pin, or its address),
    // and a stop staff made, as when and why — so a pick by name (crediting a payment) shows the stop beside the shop. Who of
    // staff made it is read from its staff history on the full rows only.
    // And whether we hold a float for it at all (`noFloat`, said only where we hold none): which company it stands under, read off
    // the record and the country — no book is read — so the payment pick can say "no float here" before a payment is applied.
    // 2026-12-09 — and the name it was known by within 90 days of a rename (P3; former-names.ts): a pick by name finds it by that too.
    if (view === 'light') return this.agents.list().map((a) => ({ did: a.did, shopName: a.shopName, ...formerlyOf(a), zone: a.zone, country: this.agents.countryOf(a), location: a.location, locatedBy: locatedByOf(a), ...pinApart(a), status: a.status, lastPingAt: a.lastPingAt, ...(this.agents.entityIdOrNone(a) ? {} : { noFloat: true }), ...(a.stoppedByStaff ? { stoppedByStaff: { reason: a.stoppedByStaff.reason, at: a.stoppedByStaff.at } } : {}) }));
    // Beside each float, what one parcel costs at that shop's own company and the money both are in: a float is thin
    // or not against THAT, and a console that measured every shop against one figure of its own could not say.
    // 2026-11-13 — and what its tools let it take, read by staff and changed by nobody but the shop (site-tools.ts).
    // 2026-11-30 — and the ONE word the row says of the shop (shop-state.ts), so the console can ask for the shops in one
    // state: its list is searched here, where the word the screen prints is not a field. A state nobody knows asks nothing.
    const now = Date.now();
    const rows = this.agents.list().map((a) => {
      const money = { balance: this.agents.balance(a.did), ...this.shopMoney(a.did) };
      // 2026-12-09 — and, where staff stopped it, the stop with who did it (S3): staff's list only, from its staff history.
      const stopped = this.agents.stopOf(a.did);
      return { ...a, locatedBy: locatedByOf(a), ...pinApart(a), ...money, state: shopStateOf({ status: a.status, lastPingAt: a.lastPingAt, ...money }, now), rating: this.ratings.agentRating(a.did), freeSlots: this.shelf.available(a.did), capacity: this.shelf.capacity(a.did), ...this.glnOf('shop', a.did), toolsView: this.agents.toolsOf(a), ...(stopped ? { stoppedByStaff: stopped } : {}), ...formerlyOf(a, now) };
    });
    return isShopState(state) ? rows.filter((r) => r.state === state) : rows;
  }

  @Roles('agent', 'operator')
  @Get('agents/:did')
  @AtTheCounter()
  getAgent(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertAgentOwner(did, actor);
    const a = this.agents.get(did);
    // Round 40 — and where its trading licence stands, so the home screen says it before the counter refuses anything.
    // 2026-11-08 — and the zone it stands in, on its country's map in force (absent where the country keeps none yet).
    const priceZone = this.zones?.zoneOfShop(a);
    // 2026-12-08 — the shop's own record without a name of SeeBuyGet staff (shopFor; the staff-names sweep).
    // 2026-12-09 (w2-shop) — and what it has still to set itself, with the least its hours and shelf are held to: the home screen
    // lists them before its papers could be refused for them (shop-set-up.ts, the same rule submitKyc keeps).
    // 2026-12-09 — and the name it was known by, within 90 days of a rename (P3): the shop sees what its customers see beside its name.
    // 2026-12-14 — and beside the balance, its credit line: the limit and what is left of it (null where the balance is).
    // 2026-12-17 — and whether its hours on its own clock say open now (absent where they cannot say): the home screen tells the shop
    // in one line beside its open/closed switch when the two disagree, as the public pages show it open only when both say so (hours.ts).
    const hoursOpen = hoursSayOpen(a, shopClock(this.agents.countryOf(a), a.location, Date.now()), Date.now());
    // 2026-12-24 — and what it may say about today's closing time, with what it said (open-longer.ts): absent where nothing can move.
    const longer = this.agents.longerOf(a);
    return { ...this.shopFor(a, actor), ...(hoursOpen !== undefined ? { hoursSayOpen: hoursOpen } : {}), ...(longer ? { longer } : {}), locatedBy: locatedByOf(a), setUpLeft: setUpLeftOf(a), setUpLeast: SET_UP_LEAST, balance: this.agents.balance(did), credit: this.agents.creditLine(did), ...this.shopMoney(did), rating: this.ratings.agentRating(did), licenceStanding: this.agents.licenceStandingOf(did), ...(priceZone ? { priceZone } : {}), ...this.glnOf('shop', did), ...formerlyOf(a), ...renameStanding(a) };
  }

  /** 2026-11-09 — the GLN SeeBuyGet gave one of its places, where it has one: `{ gln }` or nothing. */
  private glnOf(kind: 'shop' | 'hub', id: string): { gln?: string } {
    const gln = this.ourGlns?.of(kind, id);
    return gln ? { gln } : {};
  }

  /**
   * 2026-11-09 — SEEBUYGET'S OWN GS1 PREFIX, as the server has it (the owner writes it in the server's settings; staff read
   * it and change nothing): how many location numbers are given under it and how many it holds. Without it, no place is
   * numbered — and the console says so.
   */
  @Roles('operator')
  @Get('gs1/ours')
  ourGs1(): OurGs1StatusView {
    const s = this.ourGlns?.status() ?? { used: 0, capacity: 0, live: 0 };
    return s;
  }

  /** The money a shop's float is in, and what one parcel costs it there: its own company's (amounts.ts). */
  private shopMoney(did: string): { currency: string; parcelPrice: number } {
    const list = this.agents.amountsOf(did);
    return { currency: list.currency ?? NETWORK_CURRENCY, parcelPrice: list.wholesale };
  }

  /** The money a shop's prices are in: the one `shopMoney` tells the shop it keeps. */
  private shopCurrency(did: string): string {
    return this.agents.amountsOf(did).currency ?? NETWORK_CURRENCY;
  }

  /**
   * P3 — what this counter must SAY before it takes a walk-up in: whose promise the goods are under, who
   * answers for them, and the cover. Asked when the take-in screen opens rather than learned from a
   * refusal after the photo is taken. Owner-scoped: it names the sister behind this shop.
   */
  @Scopes('agent:read:self')
  @Get('agents/:did/take-in-terms')
  @AtTheCounter()
  takeInTerms(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertAgentOwner(did, actor);
    return this.parcels.takeInTerms(did);
  }

  /**
   * 2026-11-08 — WHAT THIS COUNTER KEEPS TO PRICE A WALK-UP WITH NO SIGNAL (zone pricing, step 3b): its country's price
   * cards (in force, and coming), every shop's own fee and zone, our fee and the tax by size class. The phone keeps the last
   * answer and works out the price the server would; a take-in it keeps is priced again by the server, at its moment.
   * Owner-scoped, as the take-in terms are.
   */
  @Scopes('agent:read:self')
  @Get('agents/:did/counter-prices')
  @AtTheCounter()
  counterPriceRow(@Param('did') did: string, @Actor() actor: IntrospectionResult): CounterPriceRow {
    this.assertAgentOwner(did, actor);
    if (!this.counterPrices) throw refused('NOT_FOUND', said('refuse.controller.counterPricesAreNotAvailableOn'));
    return this.counterPrices.rowFor(did);
  }

  // --- pre-paid wallet (Light SSE) ---

  /**
   * 'No money, no scan' gate. Returns 200 with `{ ok, canTransact, code, balance, shortfall }` — a
   * locked wallet is a readable state, not an error status carrying a payload (S4). The client reads
   * `code` to choose between the top-up and unlock prompts.
   */
  @Roles('agent', 'operator')
  @Get('agents/:did/can-transact')
  @AtTheCounter()
  canTransact(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }) {
    this.assertAgentOwner(did, actor);
    const gate = this.gate.canTransact(did);
    // 2026-12-09 — STOPPED: the sentence a walk-up is refused with at this counter, in the reader's language, so the home screen
    // says it before anybody walks up — one message in both places (S12). A hub's counter reads its hub's name and why.
    const stop = gate.code === 'SHOP_STOPPED' ? this.agents.stopSaidOf(did) : undefined;
    // 2026-12-27 — open for a parcel the sender pays by phone or QR code, whatever the shop's balance is: only where that works here.
    const paidOk = gate.paidOk && Boolean(this.counterPay?.offerAt(did));
    return { ...gate, paidOk, ...(stop ? { stopSaid: saidFor(req, stop.said), ...(stop.hub ? { stoppedHub: stop.hub } : {}) } : {}) };
  }

  /**
   * ASK TO TOP UP. It hands back a reference and how to pay; **it moves no money.**
   *
   * Until 2026-09-22 this route credited the float with whatever number arrived in the body, and the
   * books recorded cash the network could not prove it held. Money is now created only by a confirmed
   * payment — rule 5 of the money model, and the user's own words: *"if a shop tops up then we need proof
   * of that… we need psp, airtime or mobile money webhook confirmation."* See `foundation/funding`.
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/top-up')
  topUp(@Param('did') did: string, @Body() dto: TopUpDto, @Actor() actor: IntrospectionResult) {
    this.assertAgentActs(did, actor);
    return this.funding.open({ payerKind: 'agent', payerDid: did, amount: dto.amount, payerPhone: dto.phone });
  }

  /** What this shop is waiting to have confirmed, and what has been confirmed lately. Owner-scoped:
   *  it is their money and nobody else's business. */
  @Roles('agent', 'operator')
  @Get('agents/:did/funding')
  agentFunding(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertAgentActs(did, actor);
    // The TERMS travel with it, so the top-up sheet can say what a fee would be BEFORE the shop commits
    // to an amount. A charge somebody discovers afterwards is the opaque deduction this design refuses.
    return {
      open: this.funding.openFor(did),
      items: this.funding.list({ payerDid: did }).slice(0, 10),
      terms: this.entities.topUpFeeFor(this.agents.entityIdOf(this.agents.get(did)), 0),
      // 2026-12-14 — whether the sheet asks for a phone: false where the money goes through a payment page.
      needsPhone: this.funding.payerNeedsPhone('agent', did),
      // 2027-01-01 — the numbers it typed from its receipts that are not in the wallet yet, and what became of each.
      receipts: this.ownReceipts?.of({ kind: 'agent', id: did }) ?? [],
    };
  }

  /** A shop's EARNINGS register (R4): its OWN ledger (top-ups / handling pay / shipping fees / refunds),
   *  server-side searched / filtered / sorted / paginated → { items, total }. Owner-scoped (was unscoped —
   *  a data-firewall fix: a shop's money history must not be readable by another token via the path did). */
  @Scopes('wallet:read:self')
  @Get('agents/:did/ledger')
  agentLedger(@Param('did') did: string, @Query() query: AgentLedgerQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertAgentOwner(did, actor);
    return this.gate.agentLedgerPage(did, query);
  }

  /** Running totals (in / out / net / count) for the current filter + the always-current wallet balance. Owner-scoped. */
  @Scopes('wallet:read:self')
  @Get('agents/:did/ledger/summary')
  agentLedgerSummary(@Param('did') did: string, @Query() query: AgentLedgerQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertAgentOwner(did, actor);
    return { ...this.gate.agentLedgerSummary(did, query), balance: this.agents.balance(did) };
  }

  /** Export the whole matching set (every page, current filters) as CSV — the shop's OWN earnings export. Owner-scoped. */
  @Scopes('wallet:read:self')
  @Get('agents/:did/ledger/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="earnings.csv"')
  agentLedgerExport(@Param('did') did: string, @Query() query: AgentLedgerQueryDto, @Actor() actor: IntrospectionResult): string {
    this.assertAgentOwner(did, actor);
    return this.gate.agentLedgerCsv(did, query);
  }

  /** A shop's PARCEL-HISTORY register (R4): the parcels it handled (drop-off origin or collection dest),
   *  server-side searched / filtered / sorted / paginated → { items, total }. Owner-scoped. */
  @Scopes('agent:read:self')
  @Get('agents/:did/parcels')
  @AtTheCounter()
  agentParcels(@Param('did') did: string, @Query() query: AgentParcelsQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertAgentOwner(did, actor);
    return this.parcels.agentParcelsPage(did, query);
  }

  /** Export the shop's parcel history (every page, current filters) as CSV. Owner-scoped. */
  @Scopes('agent:read:self')
  @Get('agents/:did/parcels/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="parcels.csv"')
  agentParcelsExport(@Param('did') did: string, @Query() query: AgentParcelsQueryDto, @Actor() actor: IntrospectionResult): string {
    this.assertAgentOwner(did, actor);
    return this.parcels.agentParcelsCsv(did, query);
  }

  // --- corridors + drivers (↔ M3 light) ---

  /**
   * A CORRIDOR IS NETWORK GEOGRAPHY, AND ONLY THE NETWORK MAY DRAW IT.
   *
   * It is not one manager's route: a corridor is the promise that a bus runs between two zones, and the
   * whole network reads it. A shop may only take in a cross-zone parcel that some corridor serves
   * (`RoutingService.plan` refuses "We do not carry parcels from {zone} to {zone2} yet: …" where no hub can route it instead),
   * and the shop-counter handover manifest is built from the corridor's destination zone. So one fleet
   * manager adding a corridor would change what shops in that zone are allowed to accept, and blocking
   * one would stop parcels being taken in by people who never heard of them.
   *
   * These three writes were UNLABELLED, which under the guard's pre-migration default means any valid
   * token at all — a driver's, a shopkeeper's — could draw a route across the network or close one.
   */
  @Roles('operator')
  @Post('corridors')
  addCorridor(@Body() dto: CorridorDto) {
    return this.corridors.addCorridor(dto);
  }

  /** Readable by everyone who has to work with them: the fleet app offers them, the agent app checks them. */
  @SignedIn()
  @Get('corridors')
  @AtTheCounter()
  listCorridors(@Actor() actor: IntrospectionResult): CorridorView[] {
    // A fleet's PROPOSED line is its plan, not yet geography: its own fleet and the operator see it.
    const [managerDid, staff] = [actingTenant(actor), actor?.role === 'operator'];
    const lines = this.corridors.visibleTo(managerDid, staff);
    // 2026-12-30 — and what each end reaches, for the fleet whose line it is and for staff: a zone nobody of ours is in carries nothing.
    return this.lineZones?.withReach(lines, { staff, managerDid }) ?? lines;
  }

  /** Blocking one stops every cross-zone take-in it was serving. Operator only, for that reason. */
  @Roles('operator')
  @Post('corridors/:id/status')
  setCorridorStatus(@Param('id') id: string, @Body() dto: CorridorStatusDto) {
    return this.corridors.setStatus(id, dto.status);
  }

  /**
   * F2 — the network publishes a fleet's proposed line. Operator only, for the same reason as drawing one:
   * a published line changes what every shop in its origin zone may take in.
   */
  @Roles('operator')
  @Post('corridors/:id/publish')
  publishCorridor(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    return this.corridors.publish(id, auditActor(actor, undefined));
  }

  /**
   * F1 — a fleet proposes a line its own vehicles will run. In a country where we only MATCH, the fleet is
   * the local operator, and this is how its routes enter the network at all. Pinned to the fleet on the
   * token: nobody proposes a line in somebody else's name.
   */
  @Roles('fleet_manager')
  @Post('fleet/lines')
  proposeLine(@Body() dto: ProposeLineDto, @Actor() actor: IntrospectionResult) {
    const managerDid = actingTenant(actor);
    const manager = managerDid ? this.managers.list().find((m) => m.did === managerDid) : undefined;
    if (!manager) throw refused('FORBIDDEN', said('refuse.controller.onlyAFleetCanProposeA'));
    if (manager.status !== 'ACTIVE') throw refused('FORBIDDEN', said('refuse.controller.fleetNotActiveCannotProposeLine', { name: manager.companyName }));
    // 2026-12-07 — a fleet SeeBuyGet staff stopped offers no new line while stopped (W5): a line is work it would take on. Said
    // as a carrier not taking new work, as declaring a run is, so its office reads the sentence and not "not allowed" (the
    // review of W5). The stop alone: a paused account or a lapsed paper is not asked here, as before.
    if (manager.stoppedByStaff) throw refused('CARRIER_NOT_TRADING', said('refuse.controller.fleetStoppedCannotProposeLine', { name: manager.companyName }));
    return this.corridors.proposeLine({ ...dto, managerDid: manager.did, company: manager.companyName });
  }

  /** The corridor whitelist — a badge that may take a handover without being a fleet driver at all. Same
   *  reasoning as the corridor itself, and a stronger one: this is the list that says who may be handed
   *  other people's goods. */
  @Roles('operator')
  @Post('drivers')
  addDriver(@Body() dto: DriverDto) {
    return this.corridors.addDriver(dto);
  }

  /**
   * 2026-12-13 — A BUS DRIVER'S CARD GIVEN AGAIN (the counter reviewed by common practice, round C): lost, or its code seen by
   * somebody else. The old code and QR code stop at once; staff print the new card from the console's list of routes. Why is kept
   * with who on staff did it — their own sign-in on a live server (staff-of.ts).
   */
  @Roles('operator')
  @Post('drivers/:badgeId/new-card')
  busDriverNewCard(@Param('badgeId') badgeId: string, @Body() dto: BadgePhotoReasonDto, @Actor() actor: IntrospectionResult) {
    return this.corridors.newCard(badgeId, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed')));
  }

  // Staff's list, as adding to it is. It was read by any sign-in "because the apps work with corridors" — no app reads
  // it — and a badge on it is what a counter hands parcels to (corridor-authority.spec.ts).
  @Roles('operator')
  @Get('drivers')
  listDrivers() {
    return this.corridors.listDrivers();
  }

  // 2026-12-10 — RETIRED: `POST sbg/drivers/payout` booked a payable typed by one member of staff, no name kept, and no screen
  // called it (the coordinator, 12-10). What a driver is owed is booked by the act that earned it (a load delivered, a bag carried)
  // and paid by the payout run, sent by a second member of staff of its company's country.

  // --- agent app: 3 screens ---

  @Roles('agent', 'operator')
  @Post('parcels/accept')
  @AtTheCounter()
  accept(@Body() dto: AcceptParcelDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-13 — the counter asked the sender: nothing in it is on the list of goods we never carry. Refused first.
    requireNothingForbidden(dto.nothingForbidden);
    const agentDid = actingDid(actor, dto.agentDid);
    const { sameShopQuote, walkInQuote, abroad } = this.walkUpQuotes(agentDid, dto);
    const taken = this.parcels.accept({ ...dto, agentDid, ...(sameShopQuote ? { sameShopQuote } : {}), ...(walkInQuote ? { walkInQuote } : {}), ...(abroad ? { abroadRoute: abroad.route, abroadQuote: abroad.quote } : {}) });
    // How long it took at the counter, by the app's own clock: kept beside the parcel for the pilot, never on it. Counted in
    // the week it reached us, not the week it was done: a pilot week is frozen when it ends, and a late one must not vanish.
    this.pilot?.noteTakeIn((taken as { parcelId?: string }).parcelId ?? dto.parcelId, agentDid, dto.takeInSeconds, Date.now(), dto.entry);
    return taken;
  }

  /** What prices a walk-up at this counter, for its take-in and — 2026-12-27 — for a payment asked before it. */
  private walkUpQuotes(agentDid: string, dto: WalkUpAsked): { sameShopQuote?: ShipmentQuote; walkInQuote?: ShipmentQuote; abroad?: { route: BookedRoute; quote: ShipmentQuote } } {
    // 2026-11-05 — collected at this same shop: priced by its route, one stop (the shop's fee once, no transport), as a
    // Send parcel is — the counter collects that price in cash.
    // 2026-11-09 — a walk-up to or from a zone its company does not serve: refused by name, whatever prices it.
    const counter = this.agents.get(agentDid);
    this.zones?.refuseUnserved(this.agents.countryOf(counter), counter.location, 'from');
    if (dto.destPudoDid && dto.destPudoDid !== agentDid) {
      const dest = this.agents.get(dto.destPudoDid);
      this.zones?.refuseUnserved(this.agents.countryOf(dest), dest.location, 'to');
    }
    const sameShopQuote = dto.destPudoDid && dto.destPudoDid === agentDid ? this.sameShopQuote(agentDid, dto) : undefined;
    // 2026-11-08 — and where its country's price card is in force, a walk-up to another shop is priced from the card too: the
    // counter collects that price in cash, as for a booking. Elsewhere it is the flat price it always was.
    // 2026-11-18 — to a shop in another country (step 2b): only on a route that is on — refused by name otherwise — priced by it.
    // 2026-11-23 — to a shop in another EU country: on its road route, priced by it — refused by name where none is on (step 3b).
    const road = !sameShopQuote && dto.destPudoDid ? this.roadQuote(agentDid, dto) : undefined;
    const abroad = !sameShopQuote && !road && dto.destPudoDid ? this.abroadQuote(agentDid, dto) : undefined;
    const walkInQuote = road ?? (!sameShopQuote && !abroad && dto.destPudoDid ? this.walkInQuote(agentDid, dto) : undefined);
    return { ...(sameShopQuote ? { sameShopQuote } : {}), ...(walkInQuote ? { walkInQuote } : {}), ...(abroad ? { abroad } : {}) };
  }

  /**
   * 2026-11-20 — A WALK-UP PAID BY PHONE (the payments plan, 4b; P3-c "payment by phone only" in a partner's country): the counter
   * asks for the payment — a prompt on the payer's phone, into the partner's account, for the partner's price — and takes the
   * parcel in once it is paid. A shop asks at its own counter; staff ask nothing in its name.
   *
   * 2026-12-27 — and where our own company sells: by a prompt or a QR code, as its country's money goes, for whatever is paid at a
   * counter (`for`), at the price the take-in itself would charge. The price is worked out here, never taken from the counter.
   */
  @Roles('agent', 'operator')
  @Post('parcels/phone-payment')
  @AtTheCounter()
  askPhonePayment(@Body() dto: CounterPaymentDto, @Actor() actor: IntrospectionResult): Promise<CounterPaymentView> {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aPaymentIsAskedAtThe'));
    const agentDid = actingDid(actor, dto.agentDid);
    const due = this.counterPay ? this.dueAtCounter(agentDid, dto) : undefined;
    if (due) return this.counterPay!.ask(agentDid, { ...due, ...(dto.expectedTotal != null ? { expected: dto.expectedTotal } : {}) }, dto.phone);
    return this.parcels.askPhonePayment(agentDid, dto.parcelId, dto.phone);
  }

  /** What is paid for at this counter and how much, where our own company sells; nothing where a partner's price is asked instead. */
  private dueAtCounter(agentDid: string, dto: CounterPaymentDto): CounterPayAsk | undefined {
    const ref = dto.parcelId.trim().toUpperCase();
    const what = dto.for ?? 'take_in';
    if (what === 'booked') return { for: what, ref, ...this.parcels.bookingToPay(ref, agentDid, this.routing.weighedAtCounter(this.parcels.get(ref), agentDid, dto.weighedKg)) };
    if (what === 'collection') return { for: what, ref, ...this.parcels.collectionToPay(ref, agentDid) };
    if (what === 'buyer_return') return this.buyerReturns ? { for: what, ...this.buyerReturns.toPay(ref, agentDid) } : undefined;
    const terms = this.parcels.takeInTerms(agentDid);
    if (terms.promise !== 'ours' || !terms.counterPay) return undefined;
    const { sameShopQuote, walkInQuote, abroad } = this.walkUpQuotes(agentDid, dto);
    return { for: what, ref, ...this.parcels.walkUpToPay({ ...dto, agentDid, parcelId: ref, ...(sameShopQuote ? { sameShopQuote } : {}), ...(walkInQuote ? { walkInQuote } : {}), ...(abroad ? { abroadQuote: abroad.quote } : {}) }) };
  }

  /** Where the counter's payment stands: asked of its provider now. The counter that asked it alone reads it. */
  @Roles('agent', 'operator')
  @Get('parcels/phone-payment/:paymentId')
  @AtTheCounter()
  phonePayment(@Param('paymentId') paymentId: string, @Actor() actor: IntrospectionResult): Promise<CounterPaymentView> {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aPaymentIsReadAtThe'));
    if (this.counterPay && isOurs(paymentId)) return this.counterPay.state(actingDid(actor), paymentId);
    return this.parcels.phonePaymentState(actingDid(actor), paymentId);
  }

  /**
   * 2026-12-27 — GIVEN BACK BEFORE THE PARCEL WAS TAKEN IN: the sender changed their mind, or the parcel cannot go. The whole payment, to
   * the account or the phone it came from. One a parcel was taken in with goes back as that parcel is undone.
   */
  @Roles('agent', 'operator')
  @Post('parcels/phone-payment/:paymentId/give-back')
  @AtTheCounter()
  givePhonePaymentBack(@Param('paymentId') paymentId: string, @Actor() actor: IntrospectionResult): CounterPayBackResult {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aPaymentIsReadAtThe'));
    if (!this.counterPay || !isOurs(paymentId)) throw refused('NOT_FOUND', said('refuse.parcel.noPaymentAskedAtThisCounter'));
    return this.counterPay.backAtTheCounter(actingDid(actor), paymentId);
  }

  /**
   * A walk-up's price from its country's price card (2026-11-08), or nothing: no card in force there, a take-in that is not
   * cash of ours, or a route the card does not price (a pin in no zone). A quote that cannot be made at all leaves the
   * walk-up at the flat price it always had, rather than turning a customer away at the counter.
   */
  private walkInQuote(agentDid: string, dto: WalkUpAsked) {
    // 2026-12-27 — paid by phone or QR code to our own company, it is priced as cash is.
    if (!this.priceCards || (dto.paymentMode && dto.paymentMode !== 'cash' && !isOurs(dto.paymentId))) return undefined;
    // At the moment it was taken in: a take-in kept with no signal is priced from the card in force then (step 3b).
    const at = whenSeen(dto.observedAt).at;
    if (!this.priceCards.inForceFor(this.agents.countryOf(this.agents.get(agentDid)), at)) return undefined;
    const kg = dto.weightKg ?? SIZE_WEIGHT_KG[dto.size ?? 'M'];
    const size = dto.dimensionsCm ? classifySize({ ...dto.dimensionsCm, kg }) : (dto.size ?? 'M');
    const measured = dto.dimensionsCm ? measuredFactor({ ...dto.dimensionsCm, kg }) : undefined;
    try {
      const quote = this.routing.quoteShipment(agentDid, dto.destPudoDid!, size, measured, { kg, fragile: dto.fragile, ...(dto.dimensionsCm ? { dims: dto.dimensionsCm } : {}), consumer: true, at });
      return quote.zone ? quote : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * 2026-11-18 — A WALK-UP TO A SHOP IN ANOTHER COUNTRY (step 2b): the route it goes on, as it stands, and its price by it (D15) —
   * or nothing for a parcel staying in the country. A route that is not on, or whose arrival airport has closed, is refused by
   * name here, before the parcel is looked at.
   */
  /** 2026-11-23 — a walk-up to a shop in another EU country: its price on the road route that is on (step 3b), or refused by name. */
  private roadQuote(agentDid: string, dto: WalkUpAsked): ShipmentQuote | undefined {
    const from = this.agents.countryOf(this.agents.get(agentDid));
    const to = this.agents.countryOf(this.agents.get(dto.destPudoDid!));
    if (!unionBetween(from, to)) return undefined;
    const kg = dto.weightKg ?? SIZE_WEIGHT_KG[dto.size ?? 'M'];
    const size = dto.dimensionsCm ? classifySize({ ...dto.dimensionsCm, kg }) : (dto.size ?? 'M');
    return this.routing.quoteRoad({ agentDid }, dto.destPudoDid!, size, { kg, fragile: dto.fragile, ...(dto.dimensionsCm ? { dims: dto.dimensionsCm } : {}), consumer: true, at: whenSeen(dto.observedAt).at });
  }

  private abroadQuote(agentDid: string, dto: WalkUpAsked): { route: BookedRoute; quote: ShipmentQuote } | undefined {
    const from = this.agents.countryOf(this.agents.get(agentDid));
    const to = this.agents.countryOf(this.agents.get(dto.destPudoDid!));
    if (from === to || !this.borderRoutes) return undefined;
    const at = whenSeen(dto.observedAt).at;
    const route = this.borderRoutes.bookable(from, to, at);
    const kg = dto.weightKg ?? SIZE_WEIGHT_KG[dto.size ?? 'M'];
    const size = dto.dimensionsCm ? classifySize({ ...dto.dimensionsCm, kg }) : (dto.size ?? 'M');
    return { route, quote: this.routing.quoteAbroad(agentDid, dto.destPudoDid!, size, route, { kg, fragile: dto.fragile, ...(dto.dimensionsCm ? { dims: dto.dimensionsCm } : {}), consumer: true, at }) };
  }

  /**
   * 2026-11-18 — WHERE THIS COUNTER CAN SEND A PARCEL ABROAD (step 2b): the countries a route is on to from its own, with the
   * airports it goes by — what the take-in screen offers shops in. Owner-scoped, as the take-in terms are.
   */
  @Scopes('agent:read:self')
  @Get('agents/:did/abroad')
  @AtTheCounter()
  abroadRoutes(@Param('did') did: string, @Actor() actor: IntrospectionResult): CounterAbroadView {
    this.assertAgentOwner(did, actor);
    const from = this.agents.countryOf(this.agents.get(did));
    const routes = this.borderRoutes?.onFrom(from) ?? [];
    // 2026-11-23 — and the road routes to other EU countries (step 3b): no airports, no declaration — the goods word instead.
    const roads = this.borderRoutes?.roadsFrom(from) ?? [];
    return {
      routes: [
        ...routes.map((r) => ({ to: r.to, name: catalogueEntry(r.to)?.name ?? r.to, by: 'air' as const, departure: r.departure.airport, arrival: r.arrival.airport })),
        ...roads.map((r) => ({ to: r.to, name: catalogueEntry(r.to)?.name ?? r.to, by: 'road' as const })),
      ].sort((a, b) => a.to.localeCompare(b.to)),
    };
  }

  /** A parcel's price where it is handed in and collected at the one shop: its size as the counter measured it, one stop. */
  private sameShopQuote(agentDid: string, dto: WalkUpAsked) {
    const kg = dto.weightKg ?? SIZE_WEIGHT_KG[dto.size ?? 'M'];
    const size = dto.dimensionsCm ? classifySize({ ...dto.dimensionsCm, kg }) : (dto.size ?? 'M');
    const measured = dto.dimensionsCm ? measuredFactor({ ...dto.dimensionsCm, kg }) : undefined;
    return this.routing.quoteShipment(agentDid, agentDid, size, measured, { kg, fragile: dto.fragile, ...(dto.dimensionsCm ? { dims: dto.dimensionsCm } : {}), consumer: true, at: whenSeen(dto.observedAt).at });
  }

  /** F2 — the counter books a too-big (dedicated, P4+) walk-up as FREIGHT instead of refusing it (the perishable
   *  "book immediate or planned" + rural "the shop IS the PUDO" path). The acting agent is pinned to its token
   *  (2026-12-09: staff no longer stand in for it, S9 and S7) and is the on-platform originator; the customer pays a CASH budget cap at the counter
   *  (→ the freight's maxSpend ceiling, so no driver can claim above it) and settles OFF-PLATFORM — no shipperDid,
   *  so the load stays 'unpaid' and the agent's parcel-sized wallet is never billed a truck haul (the driver is
   *  still paid on delivery by the platform, as for any bulletin freight). Immediate or planned (F1). Returns a
   *  tracking code the agent prints for a phone-less customer. */
  @Roles('agent', 'operator')
  @Post('parcels/book-freight')
  @AtTheCounter()
  bookFreight(@Body() dto: BookFreightDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — S9 and S7 (the owners' rules: staff do not stand in at a counter; "Only a sender can declare what's on their
    // CMR"): a shop's own people book freight at its counter, with the sender's word as the sender gives it. Refused first.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterBooksItsOwnFreight'));
    const agentDid = actingDid(actor, dto.agentDid);
    const origin = this.agents.get(agentDid); // 404 if the acting id is not an agent
    if (dto.destPudoDid === agentDid) throw refused('INVALID_INPUT', said('refuse.controller.aShipmentCannotBeSentTo'));
    // 2026-12-24 — several packages at the counter, a line for each kind: their weight together, and the biggest one's measurements.
    const packed = withPacking(dto);
    dto = packed.load;
    const dest = this.agents.get(dto.destPudoDid); // 404 on an unknown destination
    // Freight moves wherever the network operates: asked at the counter, of both ends, is only whether goods may be
    // taken in there. Where no sister stands the haul settles off-platform between shipper and carrier (the
    // conversation's settlement card records it) and the delivery books nothing for the driver — never a refusal.
    for (const end of [origin, dest]) this.presence.require(this.agents.countryOf(end), 'takeIn');
    const dimsCm: [number, number, number] = packed.figures?.dimensionsCm ?? [dto.dimensionsCm.l, dto.dimensionsCm.w, dto.dimensionsCm.h];
    const cargoClass = this.cargo.classify({ kg: dto.weightKg, dimsCm });
    // Freight is the DEDICATED (P4+) lane only. A bus-sized load must be taken in as a normal parcel, not booked
    // as a truck haul — reject it so the counter can't turn an ordinary parcel into an (unpaid) freight job.
    if (!this.cargo.dedicatedRequired(cargoClass)) {
      throw refused('INVALID_INPUT', said('refuse.controller.loadFitsParcelNetwork', { kind: cargoClass }));
    }
    // Dangerous goods come with their UN number from the counter too (the gaps check, 2026-10-29).
    const dangerous = dangerousGoodsGapSaid(dto.natureCode, dto.dangerousGoods);
    if (dangerous) throw refused('FIELD_REQUIRED', dangerous, { field: 'dangerousGoods' });
    // 2026-11-22 — to a shop in another EU country: the sender's word on what it holds, said at the counter (BG-2).
    const passage = unionPassageBetween(this.agents.countryOf(origin), this.agents.countryOf(dest));
    requireNoGoodsWithOwnRules(passage, dto.noGoodsWithOwnRules, 'noGoodsWithOwnRules', dto.natureCode);
    // 2026-11-23 — to or from a shop in Romania or Bulgaria: its UIT or UTN, or the sender's word that none is needed, at the counter.
    const fiscalCodes = fiscalCodesFor(dto.fiscalCodes, { pickupCountry: this.agents.countryOf(origin), destCountry: this.agents.countryOf(dest), weightKg: dto.weightKg }, { now: Date.now(), by: actor?.actorName ?? agentDid });
    const fiscalIndemnity = fiscalIndemnityFor(dto.fiscalCodes, fiscalCodes, { now: Date.now(), by: actor?.actorName ?? agentDid });
    const freight = this.dispatch.registerFreight({
      description: `Counter freight (${cargoClass}) booked at ${origin.shopName}`,
      pickupLocation: origin.location,
      pickupLabel: origin.shopName,
      destLabel: dest.shopName,
      destLocation: dest.location,
      weightKg: dto.weightKg,
      dimensionsCm: dimsCm,
      natureCode: dto.natureCode,
      fragile: dto.fragile,
      // FB5 — the clerk is asked outright, because they are the one looking at it. Absent falls back to the
      // DEPLOYMENT default rather than to 'palletised': a walk-up in Nakuru arrives in sacks far more often
      // than on a pallet, and that is a fact about where the counter is, not about walk-ups.
      packaging: dto.packaging,
      ...(dto.packageLines ? { packageLines: dto.packageLines } : {}),
      // shipperDid intentionally omitted: a cash counter booking settles OFF-PLATFORM (paidStatus 'unpaid'), so
      // no wallet is billed — the customer's cash cap is the money, held by the agent (the F2 model the user chose).
      originEquipment: origin.equipment,
      destEquipment: dest.equipment,
      // CA6 — the country at each end, so the rules of crossing a border can be asked of this load.
      pickupCountry: this.agents.countryOf(origin),
      destCountry: this.agents.countryOf(dest),
      ...(passage ? { withinUnion: { ...passage, saidNoneAt: new Date().toISOString() } } : {}),
      ...(fiscalCodes.length ? { fiscalCodes } : {}),
      ...(fiscalIndemnity ? { fiscalIndemnity } : {}),
      postedByDid: agentDid, // FB0c — the booking shop negotiates for it, even though the cash settles off-platform
      commitMode: dto.commitMode,
      // 2026-11-13 — what it takes to move it (unusual loads): any extra work makes it negotiated.
      work: dto.work,
      // FB2c — the two facts only a person standing at the load can supply. They reach canonicalBody() inside
      // registerFreight, so the body stamped on this load is derived from what the counter actually saw.
      indivisible: dto.indivisible,
      bodyHint: dto.bodyHint as never,
      excludedBodies: dto.excludedBodies as never,
      buyerMobile: dto.customerMobile, // hashed on the freight (never the cleartext) so the customer can track it
      // 2026-11-15 — who receives it: the code emailed to them once a driver has it (the number above is the sender's).
      ...(dto.receiverEmail?.trim() ? { receiverEmail: dto.receiverEmail, codeForReceiver: true, codeByEmailOnly: true } : {}),
      ...(dto.receiverEmail?.trim() && dto.receiverLanguage ? { receiverLanguage: dto.receiverLanguage } : {}),
      ...(dto.receiverName?.trim() ? { receiverName: dto.receiverName } : {}),
      maxSpend: dto.budgetCap, // the cash cap → dispatch won't OFFER or let a driver CLAIM above it
      scheduledPickupAt: dto.scheduledPickupAt,
      allowEarlyClaim: dto.allowEarlyClaim,
      // CMR boxes 2 and 9, as the clerk took them down (the gaps check, 2026-10-29).
      ...(dto.consignee?.name?.trim() ? { consignee: { name: dto.consignee.name.trim(), ...(dto.consignee.address?.trim() ? { address: dto.consignee.address.trim() } : {}) } } : {}),
      ...(dto.dangerousGoods ? { dangerousGoods: dto.dangerousGoods } : {}),
      // FP7 — box 13, as the clerk took it down at the counter.
      instructions: dto.instructions,
      contactName: dto.contactName,
      contactPhone: dto.contactPhone,
      deliveryWindow: dto.deliveryWindow,
    });
    // A focused, PII-free receipt for the counter: the human FRT code + the public tracking key to print, the
    // status/date, and the site-equipment advisory (a small shop may not be able to load a pallet).
    return {
      freightId: freight.freightId,
      code: freight.code,
      trackingKey: freight.trackingKey,
      status: freight.status,
      scheduledPickupAt: freight.scheduledPickupAt,
      destLabel: freight.destLabel,
      weightKg: freight.weightKg,
      cargoClass: freight.cargoClass,
      equipmentGaps: freight.equipmentGaps,
      maxSpend: freight.maxSpend,
      // The money that cap is in: the shop’s company’s, stamped on the load as it was booked.
      ...(freight.postedCurrency ? { currency: freight.postedCurrency } : {}),
    };
  }

  /**
   * 2026-12-04 — WHO A BADGE IS, at a counter (the owner: "go ahead with your suggestions", of showing the driver's face and
   * name where a badge is read): the driver's name, the plate of their shift's vehicle and their badge picture, read with the
   * pass the counter was shown and proved as at every door (FleetService.badgeShown: a wrong code counts as one, a slip of
   * one digit does not). So whoever is at the counter sees who they hand to, and a badge lent to somebody else shows a face
   * that is not the one in front of them. The Fleet app has promised it since the picture was first asked for ("so a
   * shopkeeper handing over a bag can see who they are expecting"); no counter showed it. A bus driver on staff's corridor
   * list has no picture. Nothing of it is kept on a phone.
   */
  @Roles('agent', 'mdp', 'operator')
  @Post('fleet/badges/read')
  @AtTheCounter()
  @UseGuards(RateLimitGuard)
  @RateLimit(240, 15 * 60)
  @Header('Cache-Control', 'private, no-store')
  readBadge(@Body() dto: ReadBadgeDto, @Actor() actor: IntrospectionResult): BadgeHolderView {
    if (!dto.driverBadgeId?.trim()) throw refused('FIELD_REQUIRED', said('refuse.controller.scanTheBadgeOnTheDriver'));
    const badgeId = this.fleet.badgeShown(dto.driverBadgeId, this.counterSeen(actor));
    const ours = this.fleet.resolveBadge(badgeId);
    if (ours) {
      const photo = this.badgePictureOf(ours.driverDid);
      // 2026-12-06 — no photo to compare: the counter may check the number on the driver's card (checkBadgeId below).
      const workCountry = photo ? undefined : this.drivers.countryOfWork(ours.driverDid);
      return {
        badgeId,
        name: this.drivers.get(ours.driverDid).displayName,
        plate: ours.vehicle.plate,
        ...(photo ? { photo } : { idCheck: true, ...(workCountry ? { workCountry } : {}) }),
      };
    }
    const bus = this.corridors.driverByBadge(badgeId);
    if (bus) return { badgeId, name: bus.name, corridor: true };
    const known = this.drivers.byBadge(badgeId);
    throw refused('INVALID_INPUT', known ? this.fleet.cannotLoadSaid(known.did, 'counter') : said('refuse.parcel.unknownDriverBadgeNotARegistered'), { field: 'driverBadgeId' });
  }

  /**
   * 2026-12-06 — THE NUMBER ON A DRIVER'S CARD, CHECKED AT A COUNTER THAT HAS NO BADGE PHOTO TO COMPARE (the owner: "we can ask
   * the number on the id document for dutch nationals"): read with the pass the counter was shown, proved as at every door,
   * and answered with whether the number typed is the one the driver signed up with: never the number, and nothing kept. A
   * badge photo shown is compared instead, so the door says so; a bus driver on staff's list has no number here. In the
   * Netherlands it is the card's own number: a BSN is refused before anything is done with it (DriverService.numberOnCardMatches).
   */
  @Roles('agent', 'mdp', 'operator')
  @Post('fleet/badges/check-id')
  @AtTheCounter()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Header('Cache-Control', 'private, no-store')
  checkBadgeId(@Body() dto: CheckBadgeIdDto, @Actor() actor: IntrospectionResult): BadgeIdCheckView {
    if (!dto.driverBadgeId?.trim()) throw refused('FIELD_REQUIRED', said('refuse.controller.scanTheBadgeOnTheDriver'));
    // Asked before the pass is tried, so a missing number costs the driver's pass no try.
    if (!dto.idNumber?.trim()) throw refused('FIELD_REQUIRED', said('refuse.driver.idNumberToCheck'), { field: 'idNumber' });
    const badgeId = this.fleet.badgeShown(dto.driverBadgeId, this.counterSeen(actor));
    const ours = this.fleet.resolveBadge(badgeId);
    if (!ours) {
      if (this.corridors.driverByBadge(badgeId)) throw refused('INVALID_STATE', said('refuse.driver.idCheckBusDriver'));
      const known = this.drivers.byBadge(badgeId);
      throw refused('INVALID_INPUT', known ? this.fleet.cannotLoadSaid(known.did, 'counter') : said('refuse.parcel.unknownDriverBadgeNotARegistered'), { field: 'driverBadgeId' });
    }
    if (this.badgePictureOf(ours.driverDid)) throw refused('INVALID_STATE', said('refuse.driver.idCheckPhotoShown'));
    // 2026-12-06 — a number that is not theirs is counted, with the counter it was typed at: the third in a day tells the
    // driver, their office and staff (the owner: "fix 3 and 4", the third). Never the number. 2026-12-06 — and for the
    // counter too: the fifth different driver of its day tells staff (the owner: "fix as recommended", the fifth), when they
    // are one in four of the drivers checked there that day (the owner: "fix all as recommended", the third).
    return { matches: this.drivers.checkNumberOnCard(ours.driverDid, dto.idNumber, { foreignDocument: dto.foreignDocument }, this.counterPlace(actor)) };
  }

  /**
   * 2026-12-06 — the shop or hub a number was typed at, with what staff are told of it: its name, which of the two it is, and
   * its country (the owner: "fix as recommended", the fifth). Staff in the console are said as staff, as counterSeen says them.
   */
  private counterPlace(actor: IntrospectionResult): { did: string; name?: string; staff?: boolean; by?: string; kind?: 'shop' | 'hub'; country?: string } | undefined {
    const seen = this.counterSeen(actor);
    if (!seen || seen.staff) return seen;
    if (actor.role === 'mdp') {
      const hub = this.mdps.byDid(actor.did);
      return { ...seen, kind: 'hub', ...(hub ? { country: this.mdps.countryOf(hub) } : {}) };
    }
    const shop = this.agents.find(seen.did);
    return { ...seen, kind: 'shop', ...(shop ? { country: this.agents.countryOf(shop) } : {}) };
  }

  /**
   * 2026-12-04 — the driver's badge picture, small, as a data URL, for a counter that has just proved their pass: none where
   * their fleet added none, or it is gone. Read here, after the pass, so the photo store stays owner-or-staff for every other
   * caller (MediaService.viewableBy is not widened for counters).
   */
  private badgePictureOf(driverDid: string): string | undefined {
    // 2026-12-09 — one reading of it, for the driver handing loads over at a broken-down vehicle too (badge-picture.ts, F7).
    return badgePicture(this.drivers, this.media, driverDid);
  }

  /**
   * THE BUS'S LIST, after the driver's pass (the user, 2026-10-18: "scan at the bus handover"): what this shop must scan
   * onto this bus. Read with the same pass the handover asks for — its number alone shows nobody what is due.
   */
  @Roles('agent', 'operator')
  @Post('parcels/handover/manifest')
  @AtTheCounter()
  // 2026-12-04 — a door that checks a driver's pass, so a limit on how often one account knocks (the review of 12-04).
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  handoverManifest(@Body() dto: HandoverManifestDto, @Actor() actor: IntrospectionResult): HandoverManifest {
    const driverBadgeId = this.fleet.badgeShown(dto.driverBadgeId, this.counterSeen(actor));
    return this.parcels.handoverManifest(actingDid(actor, dto.agentDid), driverBadgeId);
  }

  /** Handing parcels to a driver is the driver's act: the counter scans the pass on the driver's own phone (badgeShown). */
  @Roles('agent', 'operator')
  @Post('parcels/handover')
  @AtTheCounter()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @ApiHeader({ name: 'sbg-queued-at', required: false, description: 'Sent by the app’s outbox with a step made where there was no signal: when it was made. Done already, it is recorded — never refused for going another way than the parcel’s plan.' })
  handover(@Body() dto: HandoverDto, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }) {
    const queuedAt = queuedAtOf(req);
    const driverBadgeId = this.fleet.badgeShown(dto.driverBadgeId, this.counterSeen(actor));
    const agentDid = actingDid(actor, dto.agentDid);
    const said = offPlanSaid(dto, queuedAt);
    const loaded = this.parcels.handover({ ...dto, driverBadgeId, agentDid, ...(said ? { offPlan: said } : {}) });
    // The handshake the pilot is judged on: what was due onto the bus, and what the shop scanned onto it.
    this.pilot?.noteHandover(agentDid, loaded);
    // 2026-12-13 — its sheet kept, and a driver of ours asked on their bell to confirm it (round C, item 8).
    this.handOverSheets?.keep(agentDid, loaded);
    return loaded;
  }

  /** 2026-12-13 — a driver's own hand-over sheets of the last day: those to answer, and those answered. */
  @Roles('driver')
  @Get('handed-loose/mine')
  @Header('Cache-Control', 'private, no-store')
  myHandOverSheets(@Actor() actor: IntrospectionResult): CounterHandOversView {
    if (!actor?.did) throw refused('FORBIDDEN', said('refuse.parcel.handOverSheetNotFound'));
    return { items: this.handOverSheets?.mine(actor.did) ?? [] };
  }

  /** The driver's answer: all of the sheet's parcels are with them, or these are not. Theirs only; answered once. */
  @Roles('driver')
  @Post('handed-loose/:manifestId/answer')
  answerHandOverSheet(@Param('manifestId') manifestId: string, @Body() dto: HandOverSheetAnswerDto, @Actor() actor: IntrospectionResult): CounterHandOverView {
    if (!actor?.did || !this.handOverSheets) throw refused('NOT_FOUND', said('refuse.parcel.handOverSheetNotFound'));
    const sheet = this.handOverSheets.answer(manifestId, actor.did, dto.missing);
    // The pilot keeps the first answer only, as the sheet does.
    this.pilot?.noteDriverAnswer(manifestId, sheet.missing?.length ?? 0);
    return sheet;
  }

  /** 2026-12-13 — a shop's hand-over sheets of the last week, with each driver's answer and its own. */
  @Roles('agent', 'operator')
  @Get('agents/:did/handovers')
  @AtTheCounter()
  shopHandOverSheets(@Param('did') did: string, @Actor() actor: IntrospectionResult): CounterHandOversView {
    this.assertAgentOwner(did, actor);
    return { items: this.handOverSheets?.ofShop(did) ?? [] };
  }

  /** The shop's one answer to a sheet its driver said was short, kept beside the driver's: its own act, never staff's. */
  @Roles('agent')
  @Post('agents/:did/handovers/:manifestId/answer')
  @AtTheCounter()
  answerShopHandOver(@Param('did') did: string, @Param('manifestId') manifestId: string, @Body() dto: HandOverShopAnswerDto, @Actor() actor: IntrospectionResult): CounterHandOverView {
    this.assertAgentOwner(did, actor);
    if (!this.handOverSheets) throw refused('NOT_FOUND', said('refuse.parcel.handOverSheetNotFound'));
    return this.handOverSheets.shopAnswer(manifestId, did, dto.text, actor?.actorName);
  }

  @Roles('agent', 'operator')
  @Post('parcels/:id/arrive')
  @AtTheCounter()
  arrive(@Param('id') id: string, @Body() dto: ArriveDto, @Actor() actor: IntrospectionResult) {
    return this.parcels.arrive(id, actingDid(actor, dto.destAgentDid), dto.observedAt);
  }

  @Roles('agent', 'operator')
  @Post('parcels/:id/pickup')
  @AtTheCounter()
  pickup(@Param('id') id: string, @Body() dto: PickupDto, @Actor() actor: IntrospectionResult) {
    const shop = actingDid(actor, dto.agentDid);
    const handed = this.parcels.pickup(id, shop, dto.otp, dto.deliveredPhotoRef, dto.paymentId);
    this.shopScreens?.handedOut(shop, id);
    return handed;
  }

  @Roles('agent', 'operator')
  @Post('parcels/:id/void')
  @AtTheCounter()
  voidParcel(@Param('id') id: string, @Body() dto: VoidDto, @Actor() actor: IntrospectionResult) {
    return this.parcels.void(id, actingDid(actor, dto.agentDid), dto.voidedPhotoRef);
  }

  /**
   * 2026-12-13 — a booked parcel refused at the counter it is booked for: why, with a photo; its sender is told and the booking
   * stays open. The shop itself, at its counter: staff do not refuse a parcel they cannot see.
   */
  @Roles('agent')
  @Post('parcels/:id/refuse')
  @AtTheCounter()
  refuseAtCounter(@Param('id') id: string, @Body() dto: RefuseAtCounterDto, @Actor() actor: IntrospectionResult) {
    if (!actor?.did || actor.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.thisParcelIsBookedForDrop'));
    return this.parcels.refuseAtCounter(id, actor.did, dto);
  }

  /**
   * The operational parcel list (agent + hub screens). PG2: PROJECTED for everyone but an operator —
   * the raw record carries phones, hashes and the handover secrets (collection code / OTP), none of
   * which a list surface needs; before this, ANY valid token could read them all.
   *
   * `status` takes a COMMA-SEPARATED list. A shop counter has two piles — what is waiting to go on a bus
   * and what a customer is coming to collect — and a single-status query made the second pile impossible
   * to ask for in one breath. The alternative, omitting the filter, returns every parcel the shop has ever
   * handled: unbounded, and growing, on the cheapest phone in the network.
   */
  @Roles('agent', 'mdp', 'operator')
  @Get('parcels')
  @AtTheCounter()
  listParcels(@Query('status') status?: string, @Query('agent') agent?: string, @Actor() actor?: IntrospectionResult) {
    // WHOSE LIST. A shop's is its own parcels, whatever shop the request names; a hub's is what stands at it; staff
    // name any shop, or none. The shop used to come from the request alone, so any sign-in read any shop's parcels —
    // and, naming none, every parcel on the network.
    const staff = actor?.role === 'operator';
    const shop = staff ? agent : actor?.role === 'agent' ? actor.did : undefined;
    const hub = actor?.role === 'mdp' && actor.did ? this.mdps.byDid(actor.did)?.mdpId : undefined;
    if (!staff && !shop && !hub) throw refused('FORBIDDEN', said('refuse.controller.theParcelListIsAShop'));
    const wanted = (status ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    // 2026-12-08 — a hub's by index (hub plan part 1): what stands at it, never the network's read and filtered.
    const all = hub
      ? wanted.length ? wanted.flatMap((s) => this.parcels.atHub(hub, s as never)) : this.parcels.atHub(hub)
      : wanted.length
        ? wanted.flatMap((s) => this.parcels.list({ status: s as never, agentDid: shop }))
        : this.parcels.list({ agentDid: shop });
    // 2026-11-06 — a hub's, first in first out (the owner): the parcels that came first, first — the order they are sorted in.
    const cameAt = (p: { scans?: Array<{ status: string; at: string }> }) => [...(p.scans ?? [])].reverse().find((s) => s.status === 'At_MDP')?.at ?? '';
    const rows = hub ? all.filter((p) => p.atMdpId === hub).sort((a, b) => cameAt(a).localeCompare(cameAt(b))) : all;
    // What a shelf slot has cost, in the holding shop's money — the figure the counter will ask for (2026-10-25).
    return staff ? rows : rows.map((p) => operationalParcelView(p, p.unclaimedAt ? this.parcels.holdingOwed(p) : undefined));
  }

  /**
   * A parcel's history, to a counter. NEED TO KNOW (the ISO 28000 check): it answered any shop with every scan and photo
   * id, so knowing a parcel's number opened its history. A shop reads the whole of it for a parcel of its own — taken in
   * there (the shop it is committed to, from the moment it is booked) or addressed there — and, for one coming off a bus,
   * only what it needs to take it in.
   */
  @Roles('agent', 'operator')
  @Get('parcels/:id')
  @AtTheCounter()
  getParcel(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn, @Query('fetching') fetching?: string) {
    // Staff read its way as well: its plan's stops and the steps it took off them (2026-11-06). A shop reads its history.
    // 2026-12-09 — each step's note in the reader's language (weakness C).
    if (actor?.role === 'operator') return this.monitor.parcelTimeline(id, { staff: true, say: sayWhyFor(req) });
    const shop = actingDid(actor);
    const p = this.parcels.get(id);
    // 2026-12-24 — read at the counter to hand it out by its 4-digit code (`fetching`): its shelf place goes large on the shop's
    // screens, as it does for a parcel looked up by its collection code. Kept for minutes, in memory; nothing is written.
    if (fetching && p.destAgentDid === shop) this.shopScreens?.lookedUp(shop, p.parcelId);
    if (p.originAgentDid === shop || p.destAgentDid === shop) return this.monitor.parcelTimeline(id, { say: sayWhyFor(req) });
    if (p.status === 'On_Bus') return { parcelId: p.parcelId, status: p.status, size: p.size, origin: p.originZone, destination: p.destZone };
    throw refused('NOT_FOUND', said('refuse.controller.noParcelOfThisShopHas'));
  }

  /** The planned route for a parcel (origin PUDO → MDP(s) → dest PUDO), once a destination is known. */
  @Scopes('vendor:manage:self')
  @Get('parcels/:id/route')
  parcelRoute(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    const parcel = this.parcels.get(id);
    // Read by the store that shipped it (its screen after minting). A parcel no store shipped has no store to ask.
    if (actor?.role !== 'operator') {
      if (!parcel.vendorId) throw refused('FORBIDDEN', said('refuse.controller.thisParcelWasNotShippedBy'));
      this.assertVendorOwner(parcel.vendorId, actor);
    }
    if (!parcel.destAgentDid) return { planned: false, reason: 'No destination PUDO nominated yet (set at accept or arrival).' };
    // Beside today's estimate: the PROMISE kept when it was taken in, and — once it is ready to collect — how it went
    // against that promise. A store reading its own order sees the same comparison staff read by the lane.
    const against = planVsActual(parcel);
    return {
      planned: true,
      ...this.routing.planJourney({ originAgentDid: parcel.committedNodeDid ?? parcel.originAgentDid, destAgentDid: parcel.destAgentDid }),
      ...(parcel.plan ? { promise: parcel.plan } : {}),
      ...(against ? { againstPromise: against } : {}),
    };
  }

  /** DT — the printable label for a parcel (reprint). The label no longer carries any release secret (it
   *  prints the public tracking key and the creation date), but reprinting someone's parcel label is still
   *  a support action rather than a public one, so it stays operator-only. */
  @Roles('operator')
  @Get('parcels/:id/label')
  parcelLabel(@Param('id') id: string) {
    return this.parcels.labelFor(id);
  }

  /**
   * Round 27 — a parcel's label for the shop's thermal label printer (ZPL): only a parcel this shop took in at its own
   * counter, at that counter. What is sent to the printer as it is.
   */
  @Roles('agent', 'operator')
  @Get('agents/:did/parcels/:id/label.zpl')
  @Header('Cache-Control', 'private, no-store')
  @AtTheCounter()
  shopLabelZpl(@Param('did') did: string, @Param('id') id: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): string {
    this.assertAgentOwner(did, actor);
    this.parcels.takenInAt(did, id);
    return zplOut(res, this.parcels.labelZplFor(id));
  }

  /** Reverse logistics: cancel a not-yet-delivered parcel (Created / At_PUDO / At_MDP) — operator only. */
  @Roles('operator')
  @Post('parcels/:id/cancel')
  cancelParcel(@Param('id') id: string, @Body() dto: CancelParcelDto, @Actor() actor: IntrospectionResult) {
    return this.parcels.cancel(id, auditActor(actor, dto.by), dto.reason);
  }

  /** Destination PUDO receives a whole bag → shelves each parcel + frees the tote (closes the tote leg). */
  @Roles('agent', 'operator')
  @Post('agents/:did/receive-bag')
  @AtTheCounter()
  @UseGuards(RateLimitGuard)
  @RateLimit(240, 15 * 60)
  receiveBag(@Param('did') did: string, @Body() dto: ReceiveBagDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — the shop's own people take a bag in at its counter (the owner's rule, S9: staff do not stand in at a counter), as
    // a hub's receive theirs (drop-bag): staff are refused by name before the bag is looked for.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aShopTakesItsOwnBagsIn'));
    this.assertAgentActs(did, actor);
    // 2026-12-03 — the bag's tag in front of the counter: its QR code scanned, or its number typed with the check code.
    // 2026-12-04 — asked by deliverBag once the bag is known to be this shop's to take in (the review of 12-04).
    const tote = this.totes.requireByCode(dto.code);
    return this.mdps.deliverBag(did, tote.code, dto.receipt, actor?.actorName, () => this.totes.proveHeld(tote, this.bagProofOf(dto.code, dto.bagQr, dto.bagCheck), this.counterSeen(actor)));
  }

  // --- e-commerce vendors + inbound pickup-at-PUDO ---

  /** Register an e-commerce vendor (returns a signing secret for callback verification).
   *  @Public (S15): this IS a signup — the same pre-auth reasoning as auth/signup. The
   *  secret is in the response exactly once; vendors/login is how it is used ever after. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('vendors')
  registerVendor(@Body() dto: RegisterVendorDto) {
    // EVERY SIGN-UP AGREES (the user, 2026-10-25), a store's through its own system included — refused before it is made.
    const country = catalogueEntry(dto.country)?.code ?? NETWORK_JURISDICTION;
    const agreed = this.agreements?.require(dto.agreement, country);
    const { email, password, agreement: _agreement, addressParts, ...store } = dto;
    // A store may bring its own signing secret (its shop system may already have one). It is a machine's credential,
    // and for a store with no account yet it still opens the console: so it is long, or it is ours — never "1234".
    if (dto.secret !== undefined && dto.secret.length < 24) throw refused('VALIDATION_FAILED', said('refuse.controller.aSigningSecretYouChooseYourself'), { field: 'secret' });
    const withAccount = email !== undefined || password !== undefined;
    // The account is checked BEFORE the store is made: an email somebody already holds must not leave a store behind it.
    if (withAccount) this.accounts.checkNewAccount(email, password, dto.name);
    // 2026-12-24 — AND ITS ADDRESS (the owner: "the weakness must be fixed"): a store that signs itself up gives it, as every invoice we make
    // for it and every consignment note of what it sends must carry it. A store made by a system or by staff is asked in the Store app.
    if (addressParts) store.address = formatAddress(checkAddress(addressParts)).slice(0, 200);
    if (withAccount && (store.address?.trim().length ?? 0) < 5) throw refused('FIELD_REQUIRED', said('refuse.controller.storeAddressFirst'), { field: 'address' });
    // Round 40 — and its number, verified by a code: a new phone or browser of the store's is confirmed by a code to it.
    // Read ONCE, here, before the store's person is made: the review code's verification counts for nothing once its
    // number has an account (otp.service.ts) — and making the store gives it one.
    const phoneVerified = withAccount ? Boolean(this.accounts.assertVerifiedPhone(dto.ownerPhone)) : false;
    const vendor = this.vendors.register(store);
    if (agreed) this.agreements?.record(`account:${vendor.did}`, agreed, 'vendors', country);
    // S20: if the operator gave a phone, link this store to their person identity — same human, one account.
    if (dto.ownerPhone) this.persons.tryAttachRole(dto.ownerPhone, 'vendor', vendor.did);
    if (!withAccount) return vendor;
    // ITS OWN ACCOUNT, in the same act: the store signs in with these from now on, and never with its secret.
    const account = this.accounts.setUpStore({ did: vendor.did, name: vendor.name, email: email ?? '', password: password ?? '', phone: dto.ownerPhone, phoneVerified });
    return { ...vendor, email: account.email, token: account.token, ...(account.device ? { device: account.device } : {}), ...(account.linkPending ? { linkPending: true } : {}) };
  }

  /**
   * STORE SIGN-IN, BY ITS ACCOUNT: an email and a password → the same store-bound token the console has always
   * carried. @Public for the reason every sign-in is. One answer for everything that can be wrong.
   *
   * EVERY TRY IS COUNTED. The secret this replaces as the way in was 96 random bits; a password is something a
   * person chose, and a door that takes one without counting is a door that can be guessed at all night.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('vendors/session')
  async vendorSession(@Body() dto: LoginDto) {
    // Round 40 — the store's sign-in works only on its own phones and browsers: this one's key goes with it.
    // The password — or, 2026-11-02, the ticket a fingerprint or face on this phone was just checked for, in its place.
    const account = await this.accounts.storeLogin(dto.email, dto.password, dto.device, Date.now(), dto.unlock);
    const vendor = this.vendors.byDid(account.did);
    if (!vendor) throw refused('AUTH_FAILED', said('refuse.controller.wrongEmailOrPassword'));
    return { ...VendorService.publicView(vendor), email: account.email, hasAccount: true, token: account.token };
  }

  /**
   * A STORE THAT ALREADY EXISTS SETS UP ITS ACCOUNT — signed in the old way, one last time. THE STORE'S OWN ACT AND
   * NOBODY ELSE'S: every other store route lets network staff act for a store (`assertVendorOwner`), and here that
   * would be staff choosing the password a store signs in with. So this route does not use that check. What refuses
   * staff today is that a staff token carries no store; the role is named as well, so that it stays refused if one
   * ever does.
   */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/account')
  setUpVendorAccount(@Param('id') id: string, @Body() dto: StoreAccountDto, @Actor() actor: IntrospectionResult) {
    const vendor = this.vendors.get(id);
    if (!actor?.did || actor.did !== vendor.did || actor.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aStoreSetsUpItsOwn'));
    const account = this.accounts.setUpStore({ did: vendor.did, name: vendor.name, email: dto.email, password: dto.password });
    return { vendorId: vendor.vendorId, email: account.email, hasAccount: true, token: account.token, ...(account.linkPending ? { linkPending: true } : {}) };
  }

  /**
   * Merchant console sign-in (S15): store ID + the signing secret (issued once, at
   * registration) → a genesis-role actor token bound to the vendor's DID. @Public for the
   * same reason auth/login is: a caller cannot hold an actor token before signing in.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('vendors/login')
  vendorLogin(@Body() dto: VendorLoginDto) {
    const vendor = this.vendors.login(dto.vendorId, dto.secret);
    // ONCE A STORE HAS AN ACCOUNT, ITS SECRET SIGNS NOBODY IN. Said only to somebody who holds the right secret, so
    // it tells a stranger nothing; and it is what makes the secret a machine's again rather than a second password.
    if (this.accounts.emailForDid(vendor.did)) throw refused('FORBIDDEN', said('refuse.controller.thisStoreHasAnAccountSign'));
    return { ...VendorService.publicView(vendor), hasAccount: false, token: this.auth.mintActorToken({ role: 'genesis', did: vendor.did }) };
  }

  /**
   * Rotate the store's signing secret. The store's own token AND a second proof — a console left open is not
   * enough on its own. For a store with an account that proof is its PASSWORD, so a store that has lost its secret
   * can still replace it; for one without, it is the current secret, as before. The new secret is returned exactly
   * once, with a fresh sign-in for this device. The tries are counted: this asks for the password too, and a console
   * left open must not be a place to guess it from.
   */
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/secret/rotate')
  rotateVendorSecret(@Param('id') id: string, @Body() dto: RotateSecretDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    const store = this.vendors.get(id);
    let vendor: ReturnType<VendorService['get']>;
    // A WRONG PROOF HERE IS A 403 OF ITS OWN, never a 401: the store is signed in, and every app reads a 401 as
    // "your sign-in ended" — one mistyped password would sign it out.
    if (this.accounts.emailForDid(store.did)) {
      if (!this.accounts.passwordOpens(store.did, dto.password)) throw refused('PASSWORD_WRONG', said('refuse.controller.thatIsNotThisStoreS'));
      vendor = this.vendors.replaceSecret(id);
    } else {
      try {
        vendor = this.vendors.rotateSecret(id, dto.secret ?? '');
      } catch (err) {
        if (err instanceof GlosError && err.code === 'AUTH_FAILED') throw refused('SECRET_WRONG', said('refuse.controller.thatIsNotThisStoreS2'));
        throw err;
      }
    }
    this.storeActivity?.note(id, actor, { act: 'secret_made' });
    return { vendorId: vendor.vendorId, secret: vendor.secret, secretRotatedAt: vendor.secretRotatedAt, token: this.auth.mintActorToken({ role: 'genesis', did: vendor.did }) };
  }

  /**
   * EVERY STORE, for network staff: the list a support desk finds one in.
   *
   * This answered with every store's whole record, less its signing secret — the owner's phone number
   * among it — and no screen read it. It answers now with a row made for the purpose (store-desk.ts):
   * who the store is, which company of ours settles it, what its float is and in what money, and how it
   * signs in. Nothing personal, and nothing a list has no use for.
   */
  @Roles('operator')
  @Get('vendors')
  listVendors(): StoreRow[] {
    return this.vendors.list().map((v) => storeRowOf(v, this.storeStanding(v)));
  }

  /**
   * ONE STORE, OPENED BY NETWORK STAFF — what somebody answering its call needs to see, and no more.
   *
   * Staff's sign-in already opens each of the store's OWN routes (assertVendorOwner admits it), and those
   * carry what the store needs and a support desk does not: buyers' numbers and collection codes on the
   * shipment register, signatures and whole bodies on the callback list. The console does not call them.
   * It calls this, which is assembled field by field from what may be shown (storeDeskOf), and which
   * only network staff are answered by — the store has its own app for its own record.
   */
  @Roles('operator')
  @Get('vendors/:id/desk')
  storeDesk(@Param('id') id: string): StoreDesk {
    const vendor = VendorService.publicView(this.vendors.get(id)); // 404 if unknown
    return storeDeskOf({
      vendor,
      standing: this.storeStanding(vendor),
      // A store pays under its vendorId, not its DID — the key its top-up is opened against.
      funding: this.funding.list({ payerDid: id }),
      ledger: this.vendors.settlementsFor(id),
      parcels: this.parcels.list({ vendorId: id }),
      stats: this.parcels.vendorOrderStats(id),
      callbacks: this.vendors.outboxFor(id),
      keys: this.apiKeys.list(id),
      returnsWaiting: this.returns.pendingFor(id).length,
      scorecard: this.merchants.scorecard(id),
    });
  }

  /** Which company of ours settles a store and in what money, its float today, and whether it has an account. */
  private storeStanding(vendor: StoreRecord): StoreStanding {
    const company = this.vendors.settledBy(vendor);
    return {
      ...(company ? { companyName: company.name, currency: company.currency } : {}),
      balance: this.vendors.balanceOrNone(vendor.vendorId),
      hasAccount: Boolean(this.accounts.emailForDid(vendor.did)),
    };
  }

  /**
   * Load a single vendor (so the merchant console can sign back into an existing store via ?vendor=).
   * Returns the public view — the signing secret is issued once at registration and never re-exposed.
   */
  @Scopes('vendor:manage:self')
  @ForTheDeveloper()
  @Get('vendors/:id')
  getVendor(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    // Its balance, the number to reach it on and where its systems are called: the store's own. Its id was all it took.
    this.assertVendorReads(id, actor);
    const vendor = this.vendors.get(id);
    // Whether it has an account of its own — never the address: a console signed in the old way is told to set one up.
    // And the money every figure of its own is in, named once for its screens.
    const currency = this.vendors.currencyOf(vendor);
    return { ...VendorService.publicView(vendor), hasAccount: Boolean(this.accounts.emailForDid(vendor.did)), ...(currency ? { currency } : {}), ...this.storeGs1(id) };
  }

  /**
   * 2026-12-24 — THE ADDRESS THE STORE'S PIN STANDS AT (the owner, of the Store app: "besides the three words, the address if
   * available is preferred"): looked up from its pin when its own page is opened, and kept nowhere but a day in memory. It is never
   * put on the store's papers by itself: the address there is the one the store says (PATCH vendors/:id).
   */
  @Scopes('vendor:manage:self')
  @Get('vendors/:id/pin-address')
  async vendorPinAddress(@Param('id') id: string, @Actor() actor: IntrospectionResult): Promise<StorePinAddressView> {
    this.assertVendorReads(id, actor);
    const pin = this.vendors.get(id).location;
    const found = pin ? await this.places?.addressAt(pin) : undefined;
    return found ? { address: found.address, street: found.precision === 'street' } : {};
  }

  /**
   * Round 29 — THE STORE'S GS1 COMPANY PREFIX (the user: "A store's labels carry a GS1 code"; "In the Store app, as a
   * business does"). Set by the store at its own sign-in — staff change nothing in a store's name — and held to every rule a
   * business's is (shipper-codes.service): never a digit another uses, never a number twice, a decided prefix locked. From
   * then on each of its parcels, once paid, carries an SSCC under it.
   */
  @Scopes('vendor:manage:self')
  @Put('vendors/:id/gs1')
  setVendorGs1(@Param('id') id: string, @Body() dto: BusinessGs1Dto, @Actor() actor: IntrospectionResult): { gs1?: BusinessGs1View } {
    this.assertVendorSelf(id, actor);
    this.requireShipperCodes().set(vendorCoder(id), { companyPrefix: dto.companyPrefix, extensionDigit: dto.extensionDigit }, this.vendors.get(id).name);
    return this.storeGs1(id);
  }

  /** Round 29 — given up: parcels paid from now on carry no SSCC; those already labelled keep theirs. */
  @Scopes('vendor:manage:self')
  @Delete('vendors/:id/gs1')
  clearVendorGs1(@Param('id') id: string, @Actor() actor: IntrospectionResult): { gs1?: BusinessGs1View } {
    this.assertVendorSelf(id, actor);
    this.requireShipperCodes().set(vendorCoder(id), null, this.vendors.get(id).name);
    return this.storeGs1(id);
  }

  /** Round 29 — the GS1 prefix disputes the store is in: as a claimant, or as a store using a prefix another claims. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/gs1/disputes')
  vendorGs1Disputes(@Param('id') id: string, @Actor() actor: IntrospectionResult): { items: Gs1DisputeView[] } {
    this.assertVendorReads(id, actor);
    return { items: this.requireGs1Disputes().forBusiness(vendorCoder(id)) };
  }

  /** Round 29 — "this prefix is ours", by a store refused a prefix another uses: opened with the store's GS1 licence. */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/gs1/disputes')
  openVendorGs1Dispute(@Param('id') id: string, @Body() dto: OpenGs1DisputeDto, @Actor() actor: IntrospectionResult): Gs1DisputeView {
    this.assertVendorSelf(id, actor);
    if (dto.forClientId) throw refused('INVALID_INPUT', said('refuse.controller.aStoreClaimsAPrefixFor'), { field: 'forClientId' });
    return this.requireGs1Disputes().open(this.storeParty(id), { companyPrefix: dto.companyPrefix, extensionDigit: dto.extensionDigit, licenceRef: dto.licenceRef, note: dto.note });
  }

  /** Round 29 — a store using a prefix another claims sends its own licence. */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/gs1/disputes/:disputeId/licence')
  @HttpCode(200)
  vendorGs1Licence(@Param('id') id: string, @Param('disputeId') disputeId: string, @Body() dto: SendGs1LicenceDto, @Actor() actor: IntrospectionResult): Gs1DisputeView {
    this.assertVendorSelf(id, actor);
    return this.requireGs1Disputes().sendLicence(this.storeParty(id), disputeId, { licenceRef: dto.licenceRef, note: dto.note });
  }

  /** Round 29 — the store that opened it takes it back. */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/gs1/disputes/:disputeId/withdraw')
  @HttpCode(200)
  withdrawVendorGs1Dispute(@Param('id') id: string, @Param('disputeId') disputeId: string, @Actor() actor: IntrospectionResult): Gs1DisputeView {
    this.assertVendorSelf(id, actor);
    return this.requireGs1Disputes().withdraw(this.storeParty(id), disputeId);
  }

  /** The store's prefix as its own screens read it: the digit, how many codes are left under it, who set it and when. */
  private storeGs1(id: string): { gs1?: BusinessGs1View } {
    const key = vendorCoder(id);
    const s = this.shipperCodes?.of(key);
    return s ? { gs1: { companyPrefix: s.companyPrefix, extensionDigit: s.extensionDigit, left: this.shipperCodes!.left(key) ?? 0, setAt: s.setAt, ...(s.setBy ? { setBy: s.setBy } : {}), ...(s.setByStaff ? { setByStaff: true } : {}) } } : {};
  }

  /** The store as a party to a dispute: by its own key, told at its own sign-in. */
  private storeParty(id: string): Gs1Business {
    const vendor = this.vendors.get(id);
    return { entityId: vendorCoder(id), did: vendor.did, name: vendor.name, by: vendor.name };
  }

  private requireShipperCodes(): ShipperCodesService {
    if (!this.shipperCodes) throw refused('INVALID_STATE', said('refuse.controller.gs1CodesAreNotAvailableHere'));
    return this.shipperCodes;
  }

  private requireGs1Disputes(): Gs1DisputeService {
    if (!this.gs1Disputes) throw refused('INVALID_STATE', said('refuse.controller.gs1DisputesAreNotAvailableHere'));
    return this.gs1Disputes;
  }

  /** Update the store profile: map pin (origin-PUDO ranking), address, callback URL, split policy.
   *  Owner-scoped (PG0): the callback URL + split policy are the store's webhook/money config — an
   *  unlabelled write would let ANY token redirect another store's callbacks or rewrite its pricing. */
  @Scopes('vendor:manage:self')
  @ForTheDeveloper()
  @Patch('vendors/:id')
  updateVendor(@Param('id') id: string, @Body() dto: UpdateVendorDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    // 2026-11-15 — a developer sets where the store's order updates go, and nothing else of the store's: refused before writing.
    if (isStoreDeveloper(actor)) {
      const theirs = new Set(['callbackUrl', 'callbackCarriesCode']);
      const other = Object.entries(dto).find(([k, v]) => v !== undefined && !theirs.has(k));
      if (other) throw refused('FORBIDDEN', said('refuse.controller.aDeveloperSetsWhereTheOrder'));
    }
    // 2026-11-15 — where updates go, and whether the code rides in them, written down when they change, with who.
    const was = this.vendors.get(id);
    const nextUrl = dto.callbackUrl?.trim();
    if (dto.callbackUrl !== undefined && (nextUrl || '') !== (was.callbackUrl || '')) {
      this.storeActivity?.note(id, actor, nextUrl ? { act: 'address_set', url: nextUrl } : { act: 'address_cleared' });
    }
    if (dto.callbackCarriesCode !== undefined && dto.callbackCarriesCode !== (was.callbackCarriesCode !== false)) {
      this.storeActivity?.note(id, actor, { act: 'code_setting', on: dto.callbackCarriesCode });
    }
    return VendorService.publicView(this.vendors.updateProfile(id, dto));
  }

  /**
   * OWNER GATE for READING a vendor's own data (PG0; the writes have assertVendorSelf below). 404 on an unknown store; 403 unless the caller IS
   * that store — a vendor's token carries did = vendor.did (mintActorToken at vendors/login), so we compare
   * the acting DID to the record; an operator (client-secret gated) may act on any store. Without this, an
   * unlabelled route is admitted for ANY valid token: on reads the path id alone would expose one store's
   * orders + buyer PII to another, and on writes (mint / settle / top-up / profile) the BODY's vendorId
   * would let any token bill or reconfigure another store. `@Scopes(...)` additionally keeps roles that
   * never carry vendor authority off these routes.
   */
  private assertVendorOwner(id: string, actor: IntrospectionResult): void {
    const vendor = this.vendors.get(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== vendor.did)) {
      throw refused('FORBIDDEN', said('refuse.controller.thisStoreIsNotYoursTo'));
    }
  }

  /**
   * THE STORE ITSELF, AND NOBODY STANDING IN — the gate on everything a store READS of its own.
   *
   * The user, 2026-10-15, after staff lost the door to change a store: staff do not read its own routes either. They
   * answered a staff sign-in with each buyer’s number and email, each parcel’s collection code, each message to the
   * store’s systems with its signature and body — and nothing recorded that anybody looked. No screen of the console
   * called them: staff read a store under Stores (vendors/:id/desk, made field by field for a support desk) and a
   * parcel under Find a parcel. So a store’s orders, checkouts, messages, returns, keys, dock, money and reports are
   * read by the store, signed in as itself, and staff are told where theirs is.
   */
  private assertVendorReads(id: string, actor: IntrospectionResult): void {
    const vendor = this.vendors.get(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aStoreSOwnRecordsAre'));
    if (!actor?.did || actor.did !== vendor.did) throw refused('FORBIDDEN', said('refuse.controller.thisStoreIsNotYoursTo'));
  }

  /**
   * THE STORE ITSELF, AND NOBODY STANDING IN — the gate on everything that CHANGES a store.
   *
   * The user, 2026-10-12: "better that staff does not have that door to make changes." assertVendorOwner lets
   * network staff through, and it stood on the writes as well as the reads: a staff sign-in could move a store's
   * callback address, change what it charges for shipping, revoke its keys, open a payment in its name or mint
   * an order against its float — and none of it carried a name, so the store's own record could not say that
   * it was staff, or who. A store's settings, its keys, its dock and its orders are changed by the store,
   * signed in as itself. What staff do about a store they do by their own doors, under their own names:
   * a payment is confirmed under Money in, a parcel is cancelled or its release code reissued from the desk.
   *
   * Said to staff in a sentence of its own, so a refusal reads as the rule it is rather than as a wrong id.
   */
  private assertVendorSelf(id: string, actor: IntrospectionResult): void {
    const vendor = this.vendors.get(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aStoreMakesItsOwnChanges'));
    if (!actor?.did || actor.did !== vendor.did) throw refused('FORBIDDEN', said('refuse.controller.thisStoreIsNotYoursTo2'));
  }

  /** OWNER GATE for a shop's own data (R4). 404 on an unknown shop; 403 unless the caller IS that shop — a
   *  shop's token carries did = the agent did — or an operator. The did IS the record key, so we compare it
   *  directly. Without this, the earnings ledger + parcel history would be readable for any shop by path did. */
  private assertAgentOwner(did: string, actor: IntrospectionResult): void {
    this.agents.get(did); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== did)) {
      throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
    }
  }

  /**
   * What only the SHOP does — its hours, shelf, prices, pin, papers, float, the bags it receives — from its own
   * sign-in, or network staff standing in for it. These took any valid token: any account could close a
   * shop, reprice it, move its pin, or credit its float.
   */
  /** Round 40 — the shop ONLY, from its own sign-in: not staff standing in for it — the checker never supplies the thing checked. */
  private assertAgentSelf(did: string, actor: IntrospectionResult, refusal: Said): void {
    this.agents.get(did); // 404 if unknown
    if (actor?.role !== 'agent' || actor.did !== did) throw refused('FORBIDDEN', refusal);
  }

  /**
   * 2026-12-09 — A SHOP'S SETTINGS ARE ITS OWN (the owner: "the shop changes its own"): its hours, open or closed, shelf, bag room,
   * map pin and photo are said from its own sign-in, never by staff in its name. Staff keep what is theirs: approving it, its
   * papers, a stop. Staff are refused before the owner check, so they read why — never "not yours".
   */
  private assertShopSetsItsOwn(did: string, actor: IntrospectionResult): void {
    this.agents.get(did); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aShopSetsItsOwnSettings'));
    this.assertAgentActs(did, actor);
  }

  private assertAgentActs(did: string, actor: IntrospectionResult): void {
    this.agents.get(did); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== did)) {
      throw refused('FORBIDDEN', said('refuse.controller.onlyTheShopCanDoThis'));
    }
  }

  /** OWNER GATE for a driver's own data (R5). 404 on an unknown driver; 403 unless the caller IS that driver
   *  (its token carries did = the driver did) or an operator. */
  private assertDriverOwner(did: string, actor: IntrospectionResult): void {
    this.drivers.get(did); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== did)) {
      throw refused('FORBIDDEN', said('refuse.controller.theseJobsAreNotYoursTo'));
    }
  }

  /* --- a vendor's own collection point: OUTBOUND ONLY (see CollectionPoint) --- */

  /**
   * Turn the store's own address into a place the network collects from — a saved drop-off trip, and one
   * handover fewer for the goods. It grants exactly one power: a driver may be sent here for a sealed bag.
   * It is NOT a PUDO — no shelf, no release, never a destination, and no intake fee, because nobody takes
   * in a box its own owner packed.
   */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/collection-point')
  setCollectionPoint(@Param('id') id: string, @Body() dto: CollectionPointDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return VendorService.publicView(this.vendors.setCollectionPoint(id, dto));
  }

  /* --- merchant API keys: who the shipping API sees when this store calls it --- */

  /**
   * Mint a key. The SECRET is in this response and in no other, ever — see ApiKeyService.
   *
   * A store issues its own, as many as it likes: one per environment, one per storefront, one to rotate
   * into before revoking the old. Keys being cheap is what makes revoking one an easy decision.
   */
  @Scopes('vendor:manage:self')
  @ForTheDeveloper()
  @Post('vendors/:id/api-keys')
  issueApiKey(@Param('id') id: string, @Body() dto: IssueApiKeyDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    this.vendors.get(id); // 404 on an unknown store before anything is minted
    const { key, secret } = this.apiKeys.issue(id, dto.kind, dto.mode ?? 'test', dto.label);
    // `secret` is the only place the full value appears. The stored record is a hash for a secret key.
    const made = this.apiKeys.list(id).find((k) => k.keyId === key.keyId)!;
    this.storeActivity?.note(id, actor, { act: 'key_made', kind: made.kind, mode: made.mode, hint: made.hint, ...(made.label ? { label: made.label } : {}) });
    return { ...made, secret };
  }

  /** This store's keys, in a shape safe to render — never a secret, not even to its owner. */
  @Scopes('vendor:read:self')
  @ForTheDeveloper()
  @Get('vendors/:id/api-keys')
  listApiKeys(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.apiKeys.list(id);
  }

  /** Stop a key working. Kept rather than deleted, so "what was that key doing" stays answerable. */
  @Scopes('vendor:manage:self')
  @ForTheDeveloper()
  @Delete('vendors/:id/api-keys/:keyId')
  revokeApiKey(@Param('id') id: string, @Param('keyId') keyId: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    const gone = this.apiKeys.revoke(id, keyId);
    this.storeActivity?.note(id, actor, { act: 'key_revoked', kind: gone.kind, mode: gone.mode, hint: gone.hint, ...(gone.label ? { label: gone.label } : {}) });
    return gone;
  }

  /** Stop collecting here. Bags already claimed stay with the drivers who claimed them. */
  @Scopes('vendor:manage:self')
  @Delete('vendors/:id/collection-point')
  clearCollectionPoint(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return VendorService.publicView(this.vendors.clearCollectionPoint(id));
  }

  /** What this dock should be bagging: paid parcels grouped by destination, plus the bags already open. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/dock')
  dockPlan(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.dock.plan(id);
  }

  /**
   * 2026-12-04 — A BAG ON THIS DOCK, ITS CODE FOR THE SCREEN (the owner: "I love the idea of point 1 and 2"): the code that
   * changes every 30 seconds, which the driver loading the bag scans off the store's screen, wherever their phone says it is.
   * Only a bag standing on this store's dock; never kept on a device.
   */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/dock/bags/:code/sticker')
  @Header('Cache-Control', 'no-store')
  dockBagSticker(@Param('id') id: string, @Param('code') code: string, @Actor() actor: IntrospectionResult): BagStickerView {
    this.assertVendorReads(id, actor);
    return this.dock.liveTag(id, code);
  }

  /**
   * 2026-11-06 — its waiting parcels sent through another hub than their plans' — no driver going their way, the hub on it
   * full, faster, or another reason in its words (as a shop can): the step kept on each, and from then they are bagged for it.
   */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/dock/another-way')
  dockAnotherWay(@Param('id') id: string, @Body() dto: DockAnotherWayDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return this.dock.sendAnotherWay(id, dto.parcelIds, dto.toHubId, { reason: dto.offPlanReason, ...(dto.offPlanNote?.trim() ? { note: dto.offPlanNote.trim() } : {}) });
  }

  @Scopes('vendor:manage:self')
  @Post('vendors/:id/dock/bags')
  openDockBag(@Param('id') id: string, @Body() dto: OpenDockBagDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return this.dock.openBag(id, dto.destZone);
  }

  @Scopes('vendor:manage:self')
  @Post('vendors/:id/dock/bags/:code/fill')
  fillDockBag(@Param('id') id: string, @Param('code') code: string, @Body() dto: FillToteDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return this.dock.fillBag(code, id, dto.parcelId);
  }

  /** Close the bag: the store's commitment, and the moment drivers near the dock are told it is ready. */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/dock/bags/:code/seal')
  sealDockBag(@Param('id') id: string, @Param('code') code: string, @Body() dto: SealBagDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return this.dock.sealBag(code, id, { ...(dto ?? {}), by: actor?.actorName });
  }

  /** A vendor's shipment register (R0): their OWN inbound parcels, server-side searched / filtered /
   *  sorted / paginated. Returns { items, total } so the console can page. Owner-scoped (403 for non-owners). */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/orders')
  vendorOrders(@Param('id') id: string, @Query() query: VendorOrdersQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.parcels.vendorOrdersPage(id, query);
  }

  /** Export the WHOLE matching set (every page, current filters) as CSV — the vendor's OWN shipment export.
   *  Owner-scoped. Declared before the :parcelId route so "export" is not captured as a parcel id. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/orders/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="shipments.csv"')
  vendorOrdersExport(@Param('id') id: string, @Query() query: VendorOrdersQueryDto, @Actor() actor: IntrospectionResult): string {
    this.assertVendorReads(id, actor);
    return this.parcels.vendorOrdersCsv(id, query);
  }

  /** Store-wide shipment counts (total / unpaid / active) for the console header — computed over the WHOLE
   *  store, never the current register page, so the "top up" nudge stays honest under any filter. Owner-scoped.
   *  Declared before the :parcelId route so "stats" is not captured as a parcel id. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/orders/stats')
  vendorOrderStats(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.parcels.vendorOrderStats(id);
  }

  /** The damage claim reports on this store's orders, newest first — each with where it was emailed, where the store names an insurer. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/damage-reports')
  vendorDamageReports(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return { items: this.damageReports.listForStore(id, actor) };
  }

  /** Full detail for one order (the watch-only status screen's drill-down). Owner-scoped; strips the
   *  control-tower-only short-ship marker before it reaches the external merchant. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/orders/:parcelId')
  vendorOrder(@Param('id') id: string, @Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertVendorReads(id, actor);
    return this.parcels.vendorOrderView(id, parcelId, sayWhyFor(req));
  }

  /** Round 27 — an order's label, to print again: the store's own, once paid. Before, a store printed it once or never. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/orders/:parcelId/label')
  vendorOrderLabel(@Param('id') id: string, @Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.parcels.orderLabel(id, parcelId);
  }

  /** Round 27 — the same label for the store's thermal label printer (ZPL), sent to the printer as it is. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/orders/:parcelId/label.zpl')
  @Header('Cache-Control', 'private, no-store')
  vendorOrderLabelZpl(@Param('id') id: string, @Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): string {
    this.assertVendorReads(id, actor);
    this.parcels.orderLabel(id, parcelId);
    return zplOut(res, this.parcels.labelZplFor(parcelId));
  }

  /** The buyer's checkout selections waiting to be shipped (the console's incoming-orders inbox). Owner-scoped:
   *  these carry buyer email/mobile, so only the store itself (or an operator) may read them. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/checkouts')
  vendorCheckouts(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.vendors.checkoutsFor(id);
  }

  /**
   * The embedded PUDO-picker node (or a webhook, or manual entry): capture the buyer's destination-PUDO
   * choice + email so it can pre-fill a shipment in the console. This is what hooks into the vendor's checkout.
   */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/checkout')
  captureCheckout(@Param('id') id: string, @Body() dto: CheckoutDto, @Actor() actor: IntrospectionResult) {
    // THAT store's own sign-in (or staff). The id in the address was all it took: any account could file orders in any store's name.
    this.assertVendorSelf(id, actor);
    return this.vendors.captureCheckout({ vendorId: id, destAgentDid: dto.destPudoDid, buyerEmail: dto.buyerEmail, buyerMobile: dto.buyerMobile, externalOrderId: dto.externalOrderId, items: dto.items, subtotal: dto.subtotal, source: dto.source });
  }

  /** Vendor status-callback outbox (HMAC-signed ready_for_pickup / collected / disputed). Owner-scoped —
   *  the outbox holds signatures + payloads for this store only. */
  @Scopes('vendor:read:self')
  @ForTheDeveloper()
  @Get('vendors/:id/callbacks')
  vendorCallbacks(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.vendors.outboxFor(id);
  }

  /* ----------------------------------------------- returning what nobody came for -- */

  /**
   * Returns waiting on this store's decision.
   *
   * A parcel nobody collected is still the BUYER'S — they paid for the goods — so this is not a store
   * choosing whether to abandon something. It is a store choosing whether to pay for its journey home.
   * Declining settles who is not paying; it settles nothing about whose goods they are.
   */
  @Scopes('shipment:create')
  @Get('vendors/:id/returns')
  vendorReturns(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return { items: this.returns.pendingFor(id) };
  }

  /** Yes: mint the journey home, bill this store the figure the offer showed, and hand the shop its
   *  shelf slot back — which is the whole reason any of this exists. */
  @Scopes('shipment:create')
  @Post('vendors/:id/returns/:offerId/accept')
  acceptReturn(@Param('id') id: string, @Param('offerId') offerId: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return this.returns.accept(offerId, id);
  }

  /** No. The parcel stays exactly where it is, because it is still somebody else's property. */
  @Scopes('shipment:create')
  @Post('vendors/:id/returns/:offerId/decline')
  declineReturn(@Param('id') id: string, @Param('offerId') offerId: string, @Body() dto: DeclineReturnDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return this.returns.decline(offerId, id, dto.reason);
  }

  /**
   * A measurement off the query string, or undefined when there isn't a whole one.
   *
   * All four or none: three sides without a weight cannot say whether a box is books or bubble wrap, and
   * half a measurement priced as though it were whole is worse than the band it replaced. When it IS
   * whole the SIZE comes from it too, so a caller who sends dims and a contradicting `size` gets the one
   * the tape measure supports — the same precedence every mint in the system already applies.
   */
  private measuredFrom(l?: string, w?: string, h?: string, kg?: string): { size: 'S' | 'M' | 'L' | 'HEAVY'; factor: number } | undefined {
    const [dl, dw, dh, dkg] = [l, w, h, kg].map((v) => Number(v));
    if (![dl, dw, dh, dkg].every((n) => Number.isFinite(n) && n > 0)) return undefined;
    const dims = { l: dl, w: dw, h: dh, kg: dkg };
    const factor = measuredFactor(dims);
    return factor == null ? undefined : { size: classifySize(dims), factor };
  }

  /** Derive the size tier from dimensions (cm) + weight (kg) — live preview for the mint form. S32c also
   *  returns the cargo class + whether it needs dedicated freight, so the mint form can warn BEFORE minting
   *  that a P4+ load won't ride the parcel network (it will be diverted to the dedicated-freight lane).
   *  @Public (PG3): a pure derivation over the open size/cargo thresholds — no data is read, nothing is
   *  written. The anonymous Send wizard needs it: dims+weight are the ONLY size input now (no self-declared
   *  tiers), and a guest pricing a parcel must derive the tier before the (equally public) quote. */
  @Public()
  @Post('size/classify')
  classify(@Body() dto: ClassifyDto) {
    const cargoClass = this.cargo.classify({ kg: dto.kg, dimsCm: [dto.l, dto.w, dto.h] });
    return { size: classifySize(dto), cargoClass, dedicated: this.cargo.dedicatedRequired(cargoClass) };
  }

  /** Quote a shipment from the open-data participant rates: flexible (any carrier) vs locked (cheapest).
   *  @Public (S13): the quote is derived ONLY from open-data prices — it is the SEE of See-Buy-Get,
   *  and a consumer holds no account to authenticate with. */
  @Public()
  // The measurement, when the caller has one. Optional and declared so, because a required query
  // parameter that is not required is a lie a widget author finds out about at runtime.
  @ApiQuery({ name: 'l', required: false })
  @ApiQuery({ name: 'w', required: false })
  @ApiQuery({ name: 'h', required: false })
  @ApiQuery({ name: 'kg', required: false })
  // Which carriers price it (the user, 2026-10-25): only those that can carry it — fragile goods only by those that
  // take them — and, with `near` ("lat,lng"), only those near the asker.
  @ApiQuery({ name: 'fragile', required: false })
  @ApiQuery({ name: 'near', required: false, description: 'lat,lng — price from the carriers near here' })
  @ApiQuery({ name: 'consumer', required: false, description: 'true — a person pays it: rounded to the country’s cash step, where it has one' })
  @Get('quote')
  quote(@Query('origin') origin: string, @Query('dest') dest: string, @Query('size') size?: string, @Query('l') l?: string, @Query('w') w?: string, @Query('h') h?: string, @Query('kg') kg?: string, @Query('fragile') fragile?: string, @Query('near') near?: string, @Query('consumer') consumer?: string) {
    if (!origin || !dest) throw refused('FIELD_REQUIRED', said('refuse.controller.originAndDestAreRequired'));
    const m = this.measuredFrom(l, w, h, kg);
    // `publicQuote`, not the raw quote: this endpoint is @Public(), and the raw shape carries the sister's
    // three rate layers, which were decided to be internal. A buyer sees a price; a merchant sees one fee.
    this.agents.assertNamedAtMint(origin);
    this.agents.assertNamedAtMint(dest);
    const dims = m ? { l: Number(l), w: Number(w), h: Number(h) } : undefined;
    const carriers = { ...this.carriersFrom(kg, fragile, near), ...(dims ? { dims } : {}), ...(consumer === 'true' ? { consumer: true } : {}) };
    const sized = m?.size ?? ((size as 'S' | 'M' | 'L' | 'HEAVY') || 'M');
    // 2026-11-18 — two shops in two countries a route is on between: priced by the route (step 2b; D15), as the counter will be.
    const from = this.agents.countryOf(this.agents.get(origin));
    const to = this.agents.countryOf(this.agents.get(dest));
    // 2026-11-23 — two EU countries: on the road route, which quoteShipment asks itself (step 3b).
    const priced = from !== to && !unionBetween(from, to) && this.borderRoutes?.isOn(from, to) ? this.routing.quoteAbroad(origin, dest, sized, this.borderRoutes.bookable(from, to), carriers) : this.routing.quoteShipment(origin, dest, sized, m?.factor, carriers);
    // 2026-12-18 — and what waiting at the shop it goes to costs, said before anybody books (ParcelService.waitingTermsAt).
    const waiting = this.parcels.waitingTermsAt(dest, priced.sellerEntityId);
    return { ...publicQuote(priced), ...(waiting ? { waiting } : {}) };
  }

  /**
   * 2026-12-26 — WHERE WE ONLY MATCH, THE CARRIERS' OWN PRICES between these two shops, the lowest first: the sender chooses one in the
   * Send app and pays it at the shop. Public, as every price is; what a shop holds or where a carrier is paid is not in it. Refused in
   * words where a company of ours or a partner sells here (`quote` answers there), and where no carrier sells yet.
   */
  @Public()
  @ApiQuery({ name: 'size', required: false })
  @ApiQuery({ name: 'l', required: false })
  @ApiQuery({ name: 'w', required: false })
  @ApiQuery({ name: 'h', required: false })
  @ApiQuery({ name: 'kg', required: false })
  @Get('quote/carriers')
  carrierQuote(@Query('origin') origin: string, @Query('dest') dest: string, @Query('size') size?: string, @Query('l') l?: string, @Query('w') w?: string, @Query('h') h?: string, @Query('kg') kg?: string): CarrierQuote {
    if (!origin || !dest) throw refused('FIELD_REQUIRED', said('refuse.controller.originAndDestAreRequired'));
    const asked = (['S', 'M', 'L', 'HEAVY'] as const).find((x) => x === size);
    return this.parcels.carrierQuote(origin, dest, this.measuredFrom(l, w, h, kg)?.size ?? asked ?? 'M');
  }

  /** What a quote's query says about the parcel and the asker: its weight, whether it is fragile, where "near me" is. */
  private carriersFrom(kg?: string, fragile?: string, near?: string): QuoteCarriers {
    const weight = Number(kg);
    const [lat, lng] = (near ?? '').split(',').map((n) => Number(n.trim()));
    const placed = near && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    return {
      ...(kg && Number.isFinite(weight) && weight > 0 ? { kg: weight } : {}),
      ...(fragile === 'true' || fragile === '1' ? { fragile: true } : {}),
      ...(placed ? { near: { lat, lng } } : {}),
    };
  }

  /**
   * Quote many candidates at once so each PUDO pin on the map carries a real total. Either fix the origin
   * and vary the destinations (buyer's map) or fix the destination and vary the origins (vendor's drop-off map).
   */
  @Public()
  // The measurement, when the caller has one. Optional and declared so, because a required query
  // parameter that is not required is a lie a widget author finds out about at runtime.
  @ApiQuery({ name: 'l', required: false })
  @ApiQuery({ name: 'w', required: false })
  @ApiQuery({ name: 'h', required: false })
  @ApiQuery({ name: 'kg', required: false })
  // Fragile goods are priced only by the carriers that take them — at the mint as on the map.
  @ApiQuery({ name: 'fragile', required: false })
  @Get('quote/options')
  quoteOptions(@Query('origin') origin: string, @Query('dest') dest: string, @Query('origins') origins: string, @Query('dests') dests: string, @Query('size') size?: string, @Query('l') l?: string, @Query('w') w?: string, @Query('h') h?: string, @Query('kg') kg?: string, @Query('fragile') fragile?: string) {
    // ITEM 9 — the pins must price the parcel the SAME WAY the mint will. A map quoting bands beside a
    // mint quoting measurements would move the price between choosing a shop and paying for it, which
    // reads as a bait even though both numbers were honest.
    const m = this.measuredFrom(l, w, h, kg);
    const sz = m?.size ?? ((size as 'S' | 'M' | 'L' | 'HEAVY') || 'M');
    const list = (origin && dests) ? dests.split(',').map((d) => [origin, d] as const)
      : (dest && origins) ? origins.split(',').map((o) => [o, dest] as const)
        : null;
    if (!list) throw refused('FIELD_REQUIRED', said('refuse.controller.provideOriginDestsOrDestOrigins'));
    const variable = origin ? 1 : 0; // which side varies → the `did` the pin represents
    return { options: list.filter(([a, b]) => a && b).map(([o, d]) => {
      try { this.agents.assertNamedAtMint(o); this.agents.assertNamedAtMint(d); return { did: [o, d][variable], quote: publicQuote(this.routing.quoteShipment(o, d, sz, m?.factor, this.carriersFrom(kg, fragile))) }; }
      catch (e) { return { did: [o, d][variable], error: e instanceof Error ? e.message : 'no route' }; }
    }) };
  }

  /**
   * Competitive price discovery, BOUNDED so it scales to 30k PUDOs. Returns a local **benchmark**
   * (median / p25–p75 / min–max / count of nearby same-type rates) + a **capped** set of nearby price
   * pins for the map — never the whole network. With `type` → that one service (PUDO/MDP per-parcel,
   * vehicle per-km); without `type` → just the three network benchmarks (the public hub summary).
   * Without lat/lng → network-wide (no radius filter). In-memory haversine here; a geo-index at real scale.
   *
   * VEHICLES ARE COMPARED IN ONE MONEY, AND SAY WHICH. A per-km rate is in the money of the company that settles
   * the work done in that vehicle (`DriverService.rateCurrencyOf`), so a driver is set beside the vehicles priced in
   * the money THEY are paid in (`rateCurrencyForDriver`) and told which money that is (`currency`). Anybody else is answered in the network's. A median across two currencies is a number about
   * nothing, and the button beside it would have set a driver's price to it. A driver whose work no company of ours
   * settles is compared with nobody: no `currency`, and a benchmark of none.
   *
   * SHOPS THE SAME WAY: a shop's price per parcel is in its company's money (`shopCurrency`), so a shop is
   * set beside the shops in its own money — a circle drawn near a border reaches shops of another company — and told
   * which. HUBS THE SAME WAY: a hub is set beside the hubs in its own company's money (`MdpService.currencyOf`).
   */
  @SignedIn()
  @Get('pricing/near')
  @ApiQuery({ name: 'type', required: false, enum: ['pudo', 'mdp', 'vehicle'] })
  @ApiQuery({ name: 'lat', required: false })
  @ApiQuery({ name: 'lng', required: false })
  @ApiQuery({ name: 'radiusKm', required: false })
  @ApiQuery({ name: 'limit', required: false })
  pricingNear(@Actor() actor: IntrospectionResult, @Query('type') type?: string, @Query('lat') lat?: string, @Query('lng') lng?: string, @Query('radiusKm') radiusKm?: string, @Query('limit') limit?: string) {
    const R = Number(radiusKm) || 25;
    const L = Math.min(Number(limit) || 50, 200);
    // 2026-11-13 — test mode: a tester sees the shops and hubs of a country testing with them.
    const caller = this.callerPhoneHash(actor);
    const here = lat && lng ? { lat: Number(lat), lng: Number(lng) } : undefined;
    const pct = (sorted: number[], p: number): number => {
      if (!sorted.length) return 0;
      const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
      return Math.round((sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo)) * 100) / 100;
    };
    const benchmark = (prices: number[]) => {
      const s = [...prices].sort((a, b) => a - b);
      return { count: s.length, median: pct(s, 0.5), p25: pct(s, 0.25), p75: pct(s, 0.75), min: s[0] ?? 0, max: s[s.length - 1] ?? 0 };
    };
    type Row = { id: string; label: string; location?: { lat: number; lng: number }; price: number };
    // The money rates are compared in for this caller: see the comment above.
    const compared = type === 'vehicle' || type === 'pudo' || type === 'mdp';
    const askerCurrency = (): string | undefined => {
      if (type === 'vehicle') return actor.role === 'driver' && actor.did ? this.drivers.rateCurrencyForDriver(actor.did) : NETWORK_CURRENCY;
      if (type === 'mdp') {
        if (actor.role !== 'mdp' || !actor.did) return NETWORK_CURRENCY;
        const own = this.mdps.byDid(actor.did);
        return own ? this.mdps.currencyOf(own) : undefined; // a hub sign-in with no hub on record is compared with nobody
      }
      if (actor.role !== 'agent' || !actor.did) return NETWORK_CURRENCY;
      try {
        return this.shopCurrency(actor.did);
      } catch {
        return undefined; // a shop sign-in with no shop on record is compared with nobody
      }
    };
    const money = compared ? askerCurrency() : undefined;
    // Asked about one kind (`type`): only the rates in the asker's money, or none. The summary without a type, which
    // nobody compares themselves against, keeps every rate as it always has.
    const inAskersMoney = <T,>(all: T[], moneyOf: (x: T) => string | undefined): T[] => (!type ? all : money ? all.filter((x) => moneyOf(x) === money) : []);
    const rowsFor = (t: string): Row[] => {
      if (t === 'mdp') return inAskersMoney(this.mdps.approvedList().filter((m) => !this.mdps.notOpenYet(m) && (!this.presence.testing(this.mdps.countryOf(m)) || this.presence.isTester(this.mdps.countryOf(m), caller))), (m) => this.mdps.currencyOf(m)).map((m) => ({ id: m.mdpId, label: m.name, location: m.location, price: m.pricePerParcel }));
      if (t === 'vehicle') {
        return inAskersMoney(this.vehicles.list({ status: 'ACTIVE' }), (v) => this.drivers.rateCurrencyOf(v)).map((v) => ({ id: v.vehicleId, label: v.plate, price: v.pricePerKm }));
      }
      // Not a shop that signed up before its country opened: nobody can use it yet (COMING, 2026-10-25).
      const shops = this.agents.list().filter((a) => a.status === 'ACTIVE' && this.shopSeenBy(a, caller));
      return inAskersMoney(shops, (a) => this.shopCurrency(a.did)).map((a) => ({ id: a.did, label: a.shopName, location: a.location, price: a.pricePerParcel }));
    };
    const forType = (t: string) => {
      let rows = rowsFor(t).map((r) => ({ ...r, km: here && r.location ? Math.round(haversineKm(here, r.location) * 10) / 10 : undefined }));
      if (here && t !== 'vehicle') rows = rows.filter((r) => r.km != null && r.km <= R).sort((a, b) => (a.km ?? 0) - (b.km ?? 0)); // vehicles roam → network benchmark
      return { benchmark: benchmark(rows.map((r) => r.price)), pins: t === 'vehicle' ? [] : rows.slice(0, L) };
    };
    if (type) return { type, radiusKm: here ? R : null, ...(money ? { currency: money } : {}), ...forType(type) };
    return { pudo: forType('pudo').benchmark, mdp: forType('mdp').benchmark, vehicle: forType('vehicle').benchmark };
  }

  /** Open pricing feed — every PUDO, MDP and vehicle's advertised rate. DEBUG/small-network only — at scale use /pricing/near. */
  @Roles('operator')
  @Get('pricing')
  pricing() {
    return {
      pudos: this.agents.list().filter((a) => a.status === 'ACTIVE').map((a) => ({ did: a.did, shopName: a.shopName, zone: a.zone, location: a.location, pricePerParcel: a.pricePerParcel })),
      mdps: this.mdps.list().map((m) => ({ mdpId: m.mdpId, name: m.name, zones: m.zones, location: m.location, pricePerParcel: m.pricePerParcel })),
      // Each rate with its money (the settling company's). No one cheapest-and-dearest across them: a range over two
      // currencies is a number about nothing (2026-10-25).
      vehicles: this.vehicles.list({ status: 'ACTIVE' }).map((v) => ({ vehicleId: v.vehicleId, plate: v.plate, vehicleClass: v.vehicleClass, pricePerKm: v.pricePerKm, currency: this.drivers.rateCurrencyOf(v) ?? null })),
    };
  }

  /** A shop sets its own handling fee — the least it is paid for each parcel it handles: its own word, never staff's. */
  @Roles('agent', 'operator')
  @Patch('agents/:did/pricing')
  setAgentPrice(@Param('did') did: string, @Body() dto: SetPriceDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aShopSetsItsOwnFee'));
    this.assertAgentActs(did, actor);
    return this.shopFor(this.agents.setPrice(did, dto.price), actor);
  }

  /**
   * 2026-12-09 — THE HUB TAKES A NEW NAME (the coordinator: hubs as shops). Its owner's word from its own sign-in — not its people
   * on the floor, not staff. Its former name finds it for 90 days, "formerly …" beside the new one; once every 30 days. Its counter
   * shop takes the same name.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/name')
  renameHub(@Param('id') id: string, @Body() dto: RenameHubDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.rename.hubChoosesItsName'));
    this.assertMdpActs(id, actor);
    const hub = this.mdps.rename(id, dto.name);
    return { ...this.hubFor(hub, actor), ...formerlyOf(hub), ...renameStanding(hub) };
  }

  /**
   * 2026-12-09 (w6-hub round 2) — THE HUB DROPS ITS OWN PIN (a second path carries the first one's protections: as a shop drops its
   * own). Its owner's word from its own sign-in — never staff's. A hub that signed up from its address is approved once it has; its
   * counter, where it hands out, stands where the hub does.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/location')
  setHubLocation(@Param('id') id: string, @Body() dto: SetLocationDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aHubDropsItsOwnPin'));
    this.assertMdpActs(id, actor);
    const hub = this.mdps.setLocation(id, { lat: dto.lat, lng: dto.lng });
    if (hub.counter?.agentDid) this.agents.setLocation(hub.counter.agentDid, { lat: dto.lat, lng: dto.lng });
    return this.hubFor(hub, actor);
  }

  /**
   * 2026-12-10 (w6-hub round 3) — THE HUB CHANGES ITS ADDRESS (a second path carries the first one's protections: as a shop changes
   * its own). Placed again by the same search as at sign-up, kept to the hub's country; an address no search finds is refused
   * NOT_FOUND before anything is written (MdpService.setAddress). Its owner's word from its own sign-in — never staff's. Its counter,
   * where it hands out, carries the hub's address with it. An approved hub keeps working; its country's staff are told to look.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/address')
  async setHubAddress(@Param('id') id: string, @Body() dto: HubAddressDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aHubTypesItsOwnAddress'));
    this.assertMdpActs(id, actor);
    const before = this.mdps.require(id);
    const address = dto.physicalAddress?.trim();
    const found = address && this.places ? await this.places.search(address, [this.mdps.countryOf(before)]) : null;
    const hub = this.mdps.setAddress(id, dto.physicalAddress, placedFrom(found), Date.now(), dto.town);
    if (hub.counter?.agentDid) this.agents.followHubAddress(hub.counter.agentDid, hub);
    if (dto.town !== undefined && hub.counter?.agentDid) this.facts?.recountPlace(hub.counter.agentDid);
    return this.hubFor(hub, actor);
  }

  /**
   * 2026-12-10 (w6-hub round 3) — THE APPROVED SHOPS AND HUBS THAT CHANGED THEIR ADDRESS, not yet looked at by staff (re-checking a
   * vetted address when it changes is common practice). Each keeps working; this is a list to look at, never a hold. Oldest first,
   * each with the address before and now, and how far its own pin stands from where its new address places it.
   */
  /**
   * 2026-12-15 — THE SHOPS VETTING STAFF WATCH FOR THEIR HOURS (E6): an approved shop whose hours are below a shop's least (open 5 days
   * a week, 8 hours on each) — never closed by itself: staff look and call — and every shop with a closure still to come or going on,
   * with why in its own words, short notice marked. Each where it is.
   */
  @Roles('operator')
  @Get('shop-hours-watch')
  @Header('Cache-Control', 'private, no-store')
  shopHoursWatch(): { items: ShopHoursWatchRow[] } {
    return { items: shopHoursWatch(this.agents) };
  }

  @Roles('operator')
  @Get('address-changes')
  @Header('Cache-Control', 'private, no-store')
  addressChanges(): { items: AddressChangeRow[] } {
    const shops: AddressChangeRow[] = this.agents.addressChangesWaiting().map((a) => ({
      kind: 'shop',
      id: a.did,
      name: a.shopName,
      country: this.agents.countryOf(a),
      ...(a.addressChanged!.from ? { from: a.addressChanged!.from } : {}),
      ...(a.physicalAddress ? { to: a.physicalAddress } : {}),
      at: a.addressChanged!.at,
      locatedBy: locatedByOf(a),
      ...(a.location ? { location: a.location } : {}),
      ...(a.addressPlace ? { addressPlace: a.addressPlace } : {}),
      ...pinApart(a),
      ...pinAskOf(a.addressChanged!),
    }));
    const hubs: AddressChangeRow[] = this.mdps.addressChangesWaiting().map((m) => ({
      kind: 'hub',
      id: m.mdpId,
      name: m.name,
      country: this.mdps.countryOf(m),
      ...(m.addressChanged!.from ? { from: m.addressChanged!.from } : {}),
      // 2026-12-13 — its town changed too: said with its town now, as `from` says it before.
      ...(m.address ? { to: m.addressChanged!.withTown && m.town ? `${m.address} · ${m.town}` : m.address } : {}),
      at: m.addressChanged!.at,
      locatedBy: m.locatedBy === 'address' ? 'address' : 'pin',
      ...(m.location ? { location: m.location } : {}),
      ...(m.addressPlace ? { addressPlace: m.addressPlace } : {}),
      ...pinApartOf(m.locatedBy !== 'address', m),
      ...pinAskOf(m.addressChanged!),
    }));
    return { items: [...shops, ...hubs].sort((x, y) => x.at.localeCompare(y.at)) };
  }

  /**
   * 2026-12-10 (w6-hub round 4) — STAFF ASK A SHOP WHOSE ADDRESS CHANGED TO DROP ITS OWN PIN, from its address-change row: the shop is
   * sent the one-tap pin notice in its own language; who asked, in its staff history. Only its country's staff (the record's country);
   * refused when no change waits, or when the shop has dropped its own pin since the change.
   */
  @Roles('operator')
  @Post('agents/:did/ask-pin')
  askShopPin(@Param('did') did: string, @Body() dto: AddressSeenDto, @Actor() actor: IntrospectionResult): { did: string; asked: true } {
    this.agents.askPin(did, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { did, asked: true };
  }

  /** 2026-12-10 (w6-hub round 4) — staff ask a hub whose address changed to drop its own pin: as a shop's. */
  @Roles('operator')
  @Post('mdps/:id/ask-pin')
  askHubPin(@Param('id') id: string, @Body() dto: AddressSeenDto, @Actor() actor: IntrospectionResult): { mdpId: string; asked: true } {
    this.mdps.askPin(id, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { mdpId: id, asked: true };
  }

  /** 2026-12-10 (w6-hub round 3) — staff looked at a shop's changed address: it waits no more; who, in its staff history. */
  @Roles('operator')
  @Post('agents/:did/address-seen')
  shopAddressSeen(@Param('did') did: string, @Body() dto: AddressSeenDto, @Actor() actor: IntrospectionResult): { did: string; seen: true } {
    this.agents.addressSeen(did, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { did, seen: true };
  }

  /** 2026-12-10 (w6-hub round 3) — staff looked at a hub's changed address: it waits no more; who, in its staff history. */
  @Roles('operator')
  @Post('mdps/:id/address-seen')
  hubAddressSeen(@Param('id') id: string, @Body() dto: AddressSeenDto, @Actor() actor: IntrospectionResult): { mdpId: string; seen: true } {
    this.mdps.addressSeen(id, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { mdpId: id, seen: true };
  }

  /** 2026-12-09 — STAFF REFUSE A HUB'S NAME (moderation): as a shop's — back to its previous name, its counter with it; told why. */
  @Roles('operator')
  @Post('mdps/:id/name/refuse')
  refuseHubName(@Param('id') id: string, @Body() dto: FleetStopDto, @Actor() actor: IntrospectionResult): { mdpId: string; name: string; nameRefused?: Mdp['nameRefused'] } {
    const hub = this.mdps.refuseName(id, dto.reason, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { mdpId: id, name: hub.name, nameRefused: hub.nameRefused };
  }

  /** A hub sets its own sort fee — what it is paid for each parcel it sorts: its own word, never staff's. */
  @Roles('mdp', 'operator')
  @Patch('mdps/:id/pricing')
  setMdpPrice(@Param('id') id: string, @Body() dto: HubPriceDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aHubSetsItsOwnFee'));
    this.assertMdpActs(id, actor);
    // 2026-11-12 — and its fee for a whole bag passed on unopened (Hubs on the Road, D5), where it says one.
    return this.hubFor(this.mdps.setPrice(id, dto.price, dto.passOnFee), actor);
  }

  /**
   * What only the HUB does — its price, its bags, what is dropped and sorted at it — from its own sign-in, or
   * network staff standing in for it. These took any valid token and no identity: any account could reprice a
   * hub, mint bags into it, or empty and sort what stood in it. A hub's token carries its DID; the address
   * carries its id; the record ties the two.
   */
  private assertMdpActs(mdpId: string, actor: IntrospectionResult): void {
    const mdp = this.mdps.require(mdpId); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== mdp.did)) {
      throw refused('FORBIDDEN', said('refuse.controller.onlyTheHubCanDoThis'));
    }
  }

  /**
   * 2026-11-12 — WHAT A VEHICLE TAKES (the owner: "the driver should be able to adjust the weight and volume"): the weight it
   * carries and its load space, set by the fleet that owns it, the driver who owns it, the driver on a shift with it now, or
   * staff — who set it is kept. Loads are offered and taken against these figures.
   */
  @Roles('fleet_manager', 'driver', 'operator')
  @Patch('vehicles/:id/load-space')
  setVehicleLoadSpace(@Param('id') id: string, @Body() dto: VehicleLoadSpaceDto, @Actor() actor: IntrospectionResult) {
    const v = this.vehicles.get(id); // 404 if unknown
    this.fleetVehicleNotForStaff(id, actor); // 2026-12-09 — a fleet's vehicle: its own word, never staff's (the owner, S5)
    const fleet = actor?.role === 'fleet_manager' && Boolean(v.managerDid) && actingTenant(actor) === v.managerDid;
    const driver = actor?.role === 'driver' && Boolean(actor?.did) && (v.ownerDriverDid === actor.did || this.fleet.activeForVehicle(id)?.driverDid === actor.did);
    if (actor?.role !== 'operator' && !fleet && !driver) throw refused('FORBIDDEN', said('refuse.controller.onlyTheFleetThatOwnsThis'));
    const role = actor?.role === 'operator' ? 'staff' : fleet ? 'fleet' : 'driver';
    return this.vehicleFor(
      this.vehicles.setLoadSpace(
        id,
        { ...(dto.capacityKg !== undefined ? { capacityKg: dto.capacityKg } : {}), ...(dto.volumeM3 !== undefined ? { volumeM3: dto.volumeM3 } : {}), ...(dto.loadLengthM !== undefined ? { loadLengthM: dto.loadLengthM } : {}) },
        { name: auditActor(actor), role },
      ),
      actor,
    );
  }

  /**
   * 2026-11-13 — WHAT LOADING EQUIPMENT A VEHICLE CARRIES (the owner: "build loading equipment"): the whole list, set by the
   * fleet that owns it, the driver who owns it, or staff — not a fleet's driver on shift: the fleet keeps its own vehicles'
   * record. Loads that need a piece are offered only to a vehicle that has it.
   */
  @Roles('fleet_manager', 'driver', 'operator')
  @Patch('vehicles/:id/equipment')
  setVehicleEquipment(@Param('id') id: string, @Body() dto: VehicleEquipmentDto, @Actor() actor: IntrospectionResult) {
    const v = this.vehicles.get(id); // 404 if unknown
    this.fleetVehicleNotForStaff(id, actor); // 2026-12-09 — a fleet's vehicle: its own word, never staff's (the owner, S5)
    const fleet = actor?.role === 'fleet_manager' && Boolean(v.managerDid) && actingTenant(actor) === v.managerDid;
    const driver = actor?.role === 'driver' && Boolean(actor?.did) && !v.managerDid && v.ownerDriverDid === actor.did;
    if (actor?.role !== 'operator' && !fleet && !driver) throw refused('FORBIDDEN', said('refuse.controller.onlyTheFleetThatOwnsThis2'));
    return this.vehicleFor(this.vehicles.setEquipment(id, dto.equipment, { name: auditActor(actor), role: actor?.role === 'operator' ? 'staff' : fleet ? 'fleet' : 'driver' }), actor);
  }

  /**
   * 2026-11-21 — A PLATE CORRECTED (the owner: "can't edit the car details when I made a mistake in the number plate"): by the
   * fleet that owns the vehicle, or the driver who owns it — not a fleet's driver, and not staff: the owner keeps its own
   * record. The plate it had is kept on it, with who corrected it; the runs it has not left on yet say the new one.
   */
  @Roles('fleet_manager', 'driver')
  @Patch('vehicles/:id/plate')
  correctVehiclePlate(@Param('id') id: string, @Body() dto: VehiclePlateDto, @Actor() actor: IntrospectionResult): PlateCorrectedView {
    const v = this.vehicles.get(id); // 404 if unknown
    const fleet = this.isFleetOffice(actor, v.managerDid);
    const driver = actor?.role === 'driver' && Boolean(actor?.did) && !v.managerDid && v.ownerDriverDid === actor.did;
    if (!fleet && !driver) throw refused('FORBIDDEN', said('refuse.controller.onlyTheFleetThatOwnsThis3'));
    const done = this.vehicles.correctPlate(id, dto.plate, { name: auditActor(actor), role: fleet ? 'fleet' : 'driver' });
    this.departures.plateCorrected(id, done.plate);
    return { vehicleId: done.vehicleId, plate: done.plate, plateHistory: done.plateHistory ?? [] };
  }

  /**
   * 2026-12-03 — A VEHICLE'S DASHBOARD STICKER (the owner: "I actually prefer a QR and a code that needs to match because
   * someone on a sofa can just try writing codes to get someone's vehicle"): the QR code's text, with the secret that shows
   * the sticker is in front of the phone, and the check code printed under it. For the fleet that owns the vehicle, or the
   * courier who owns one of their own — not a fleet's driver and not staff: a sticker shown is a shift anybody holding it
   * can start.
   */
  @Roles('fleet_manager', 'driver')
  @Get('vehicles/:id/sticker')
  // 2026-12-04 — never kept on a device: a kept copy answered without signal, and after a new sticker it printed the dead
  // one (the review of 12-04). The apps' read cache neither keeps nor serves an answer marked so.
  @Header('Cache-Control', 'no-store')
  vehicleSticker(@Param('id') id: string, @Actor() actor: IntrospectionResult): VehicleStickerView {
    const v = this.stickerOwner(id, actor);
    return { vehicleId: v.vehicleId, plate: v.plate, code: v.qr, ...this.vehicles.sticker(v), typingClosed: this.vehicles.typingClosed(v) };
  }

  /** A new sticker: the one printed before stops working — lost, photographed, or a driver gone from the fleet. The owner, as above. */
  @Roles('fleet_manager', 'driver')
  @Post('vehicles/:id/sticker/renew')
  renewVehicleSticker(@Param('id') id: string, @Actor() actor: IntrospectionResult): VehicleStickerView {
    const v = this.stickerOwner(id, actor);
    const label = this.vehicles.renewSticker(v);
    // 2026-12-04 — and off the lists of drivers who put it there by starting a shift with its sticker off their list.
    this.fleet.stickerRenewed(v.vehicleId);
    return { vehicleId: v.vehicleId, plate: v.plate, code: v.qr, ...label, typingClosed: false };
  }

  /** The fleet whose vehicle it is, or the courier who owns it with no fleet: who prints its sticker. */
  private stickerOwner(id: string, actor: IntrospectionResult) {
    const v = this.vehicles.get(id); // 404 if unknown
    const fleet = this.isFleetOffice(actor, v.managerDid);
    const courier = actor?.role === 'driver' && Boolean(actor?.did) && !v.managerDid && v.ownerDriverDid === actor.did;
    if (!fleet && !courier) throw refused('FORBIDDEN', said('refuse.sticker.onlyTheOwnerPrints', { plate: v.plate }));
    return v;
  }

  /**
   * A vehicle's open-data per-km rate, set by the fleet that owns it, the driver on a shift with it right
   * now, or an operator. It took any valid token before — a public rate is still not a public knob.
   */
  @Roles('fleet_manager', 'driver', 'operator')
  @Patch('vehicles/:id/pricing')
  setVehiclePrice(@Param('id') id: string, @Body() dto: SetPriceDto, @Actor() actor: IntrospectionResult) {
    const v = this.vehicles.get(id); // 404 if unknown
    this.fleetVehicleNotForStaff(id, actor); // 2026-12-09 — a fleet's vehicle: its own word, never staff's (the owner, S5)
    // The fleet's MANAGER, not any token the fleet issued: a driver's token carries the fleet as its tenant too.
    const owner = actor?.role === 'fleet_manager' && Boolean(v.managerDid) && actingTenant(actor) === v.managerDid;
    const onIt = Boolean(actor?.did) && this.fleet.activeForVehicle(id)?.driverDid === actor.did;
    if (actor?.role !== 'operator' && !owner && !onIt) throw refused('FORBIDDEN', said('refuse.controller.onlyTheFleetThatOwnsThis4'));
    return this.vehicleFor(this.vehicles.setPrice(id, dto.price, dto.withTrailer), actor);
  }

  /**
   * A store ASKS to prepay its balance with the per-country daughter company.
   *
   * The twin of the shop's top-up, and changed for the same reason: this used to credit the store's
   * prepaid balance with a number it typed itself. It now opens a funding request and waits for a rail
   * to confirm the payment. Owner-scoped, as it was.
   */
  @Scopes('vendor:manage:self')
  @Post('vendors/:id/top-up')
  topUpVendor(@Param('id') id: string, @Body() dto: TopUpDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    // 2026-12-23 — its address first: the invoice for what it pays carries it.
    this.storeInvoices?.assertAddress(id);
    return this.funding.open({ payerKind: 'vendor', payerDid: id, amount: dto.amount, payerPhone: dto.phone });
  }

  /** What this store is waiting to have confirmed, and what has been confirmed lately. Owner-scoped. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/funding')
  vendorFunding(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return {
      open: this.funding.openFor(id),
      items: this.funding.list({ payerDid: id }).slice(0, 10),
      terms: this.entities.topUpFeeFor(this.vendors.entityIdOf(this.vendors.get(id)), 0),
      // 2026-12-14 — whether the sheet asks for a phone: false where the money goes through a payment page.
      needsPhone: this.funding.payerNeedsPhone('vendor', id),
      // 2026-12-23 — and whether it asks the address its invoices carry, before the first payment in.
      needsAddress: this.storeInvoices?.addressNeeded(id) ?? false,
      // 2027-01-02 — the numbers it typed from its receipts that are not on its balance yet, and what became of each.
      receipts: this.ownReceipts?.of({ kind: 'vendor', id }) ?? [],
    };
  }

  /** A vendor's prepaid balance + settlement book (top-ups / billings / rebates). Owner-scoped — this is the
   *  store's money history. The searchable/paginated register is at .../ledger; this stays for the balance. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/settlement')
  vendorSettlement(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return { balance: this.vendors.balanceOrNone(id), entries: this.vendors.settlementsFor(id) };
  }

  /** The vendor's bookkeeping register (R3): their OWN ledger, server-side searched / filtered / sorted /
   *  paginated → { items, total }. Owner-scoped (403 for non-owners). */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/ledger')
  vendorLedger(@Param('id') id: string, @Query() query: VendorLedgerQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return this.vendors.vendorLedgerPage(id, query);
  }

  /** Running totals (in / out / net / count) for the CURRENT filtered view, plus the always-current balance.
   *  Owner-scoped. Declared before no :sub route, but kept explicit for parity with the shipment register. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/ledger/summary')
  vendorLedgerSummary(@Param('id') id: string, @Query() query: VendorLedgerQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorReads(id, actor);
    return { ...this.vendors.vendorLedgerSummary(id, query), balance: this.vendors.balanceOrNone(id) };
  }

  /** Export the WHOLE matching set (every page, current filters) as CSV — the vendor's OWN bookkeeping export.
   *  Owner-scoped. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/ledger/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="bookkeeping.csv"')
  vendorLedgerExport(@Param('id') id: string, @Query() query: VendorLedgerQueryDto, @Actor() actor: IntrospectionResult): string {
    this.assertVendorReads(id, actor);
    return this.vendors.vendorLedgerCsv(id, query);
  }

  /** Retry the prepaid gate on an unpaid shipment after a top-up → issue the label + ParcelPaid.
   *  Owner-scoped (PG0): settling BILLS the minting store's balance, so only that store may trigger it — not
   *  staff standing in (assertVendorSelf) — and a storeless walk-up parcel has no settle path at all. */
  @Scopes('shipment:create')
  @Post('parcels/:id/settle')
  settleParcel(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    const vendorId = this.parcels.get(id).vendorId;
    if (!vendorId) throw refused('FORBIDDEN', said('refuse.controller.onlyTheMintingStoreMaySettle'));
    this.assertVendorSelf(vendorId, actor);
    return this.parcels.settleUnpaid(id);
  }

  /** Public track-and-trace by the shareable tracking key (no PII, no handover code).
   *  @Public (S13): the comment above was always the intent — the KEY is the credential; the
   *  response carries no PII and no collection code, and the GET of See-Buy-Get cannot ask a
   *  consumer for an account it has no way to hold. */
  @Public()
  @Get('track/:key')
  track(@Param('key') key: string) {
    // FP6 — one link format for parcels and loads. Every consignment note has carried this link as a QR since
    // FP2, and until now it answered "no parcel for that key" for every load. A key names one thing; a freight
    // answers with kind 'freight', a parcel with none (the shape the parcel page has always read).
    const freight = this.dispatch.freightByTrackingKey(key);
    if (freight) return this.notes.trackView(freight);
    // Space booked on a run answers on the same link, in the same shape.
    const booked = this.departures.trackView(key);
    if (booked) return booked;
    const t = this.parcels.track(key);
    // DT — surface the twin's stable id + its PLANNED route (the hops it will travel + when it should be
    // ready), so the parcel is trackable AS a planned journey from creation, before it has moved. All PII-free
    // (shop names + zones are already public via /network/points). Best-effort — a route it can't plan yet
    // (no destination / no corridor) just omits the plannedRoute; the status ladder still renders.
    const parcel = this.parcels.get(t.ref);
    let plannedRoute: { hops: string[]; mdpRouted: boolean; pickupReadyAt: string } | undefined;
    // Once it is in custody the plan is the one KEPT when it was taken in — the promise, not a fresh estimate from
    // whenever somebody looks (JourneyPlanService). Before that, an estimate is all there is.
    if (parcel.plan) {
      plannedRoute = { hops: parcel.plan.hops.map((h) => h.label), mdpRouted: parcel.plan.mdpRouted, pickupReadyAt: parcel.plan.pickupReadyAt };
    } else if (parcel.destAgentDid) {
      try {
        const j = this.routing.planJourney({ originAgentDid: parcel.committedNodeDid ?? parcel.originAgentDid, destAgentDid: parcel.destAgentDid });
        plannedRoute = { hops: j.hops.map((h) => h.label), mdpRouted: j.mdpRouted, pickupReadyAt: j.pickupReadyAt };
      } catch {
        plannedRoute = undefined;
      }
    }
    // 2026-11-05 — the store it came from, with a way to its public record: the merchant-reputation design always said the
    // record is reached from a tracking key too, and not only from a widget a store may choose not to install.
    const store = this.merchants.storeOf(parcel);
    // 2026-12-13 — its way, stop by stop, as its sender and its receiver read it (parcel-way.ts): which shops and hubs, passed,
    // here, next. The same the signed-in parcel says.
    const way = this.parcels.wayFor(parcel);
    // Left out of the answer when there is none (undefined is not sent), as plannedRoute is.
    // 2026-12-18 — what waiting at its shop costs, before it runs: the days free, a day after, who pays (ParcelService.waitingOf).
    const waiting = this.parcels.waitingOf(parcel);
    return { ...t, did: parcel.did, plannedRoute, store, ...(way ? { way } : {}), ...(waiting ? { waiting } : {}) };
  }

  /**
   * Resolve a free-text address, place or landmark to a point — the Send app's and the counter's "An address", which
   * then rank the shops nearest-first client-side. @Public for the same open-data reasoning as /quote and
   * /network/points: nothing of ours is read or written. `country` (ISO-3166 alpha-2, comma-separated) keeps an
   * address to where the shops are. `confidence` says a house found (exact) from a street or a town's middle (approx).
   *
   * An address anywhere: a Nominatim-compatible service where GLOS_GEOCODER_URL is set, the offline gazetteer where it
   * is not (AddressSearchService). WHAT NEITHER FINDS IS NOT FOUND (2026-10-25) — it used to come back as a stand-in
   * point near the middle of the network, which a screen then drew as a pin somewhere nobody said. Rate-limited per
   * caller, because the service behind it is somebody's to be asked politely.
   */
  /**
   * 2026-11-08 — WHICH PRICE ZONE A PLACE IS IN (zone pricing, step 3: the public zone lookup page). Anybody may ask: a price
   * is public, and so is the zone a price is read from. A point in, the zone and its group out — or nothing where no country
   * keeps zones there. Rate-limited like the place search beside it.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Get('zones/at')
  zoneAtPoint(@Query('lat') lat?: string, @Query('lng') lng?: string): { country?: string; zone?: { code: string; name: string; groupName: string; version: number; flags?: string[] } } {
    const point = { lat: Number(lat), lng: Number(lng) };
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) {
      throw refused('VALIDATION_FAILED', said('refuse.controller.giveAPlaceAsLatAnd'), { field: 'lat' });
    }
    const found = this.zones?.zoneAnywhere(point);
    return found ? { country: found.country, zone: { code: found.zone.code, name: found.zone.name, groupName: found.zone.groupName, version: found.zone.version, ...(found.zone.flags?.length ? { flags: found.zone.flags } : {}) } } : {};
  }

  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  // Optional and declared so: without it an address is looked for anywhere.
  @ApiQuery({ name: 'country', required: false, description: 'ISO-3166 alpha-2 codes, comma-separated — where to look' })
  // 2026-12-27 — for a load, which goes anywhere: the other end of it, and the language the reader reads.
  @ApiQuery({ name: 'near', required: false, description: 'A place it is probably near, as "lat,lng": decides between houses of one address, never limits' })
  @ApiQuery({ name: 'lang', required: false, description: 'The language its names are said in: two letters' })
  @Get('geocode')
  async geocode(@Query('q') q?: string, @Query('country') country?: string, @Query('near') near?: string, @Query('lang') lang?: string) {
    if (!q || !q.trim()) throw refused('FIELD_REQUIRED', said('refuse.controller.enterAnAddressOrAPlace'));
    const [lat, lng] = (near ?? '').split(',');
    const found = await (this.places ?? new AddressSearchService(this.geocoder)).search(q, (country ?? '').split(','), Date.now(), { ...(lat && lng ? { near: { lat: Number(lat), lng: Number(lng) } } : {}), lang });
    if (!found) throw refused('NOT_FOUND', said('refuse.controller.noPlaceFoundForThatTry'));
    return found;
  }

  /**
   * 2026-12-21 — A PLACE FROM A GOOGLE MAPS LINK, shared to the Driver app from Google Maps (maps-link.ts): its position and
   * name. Only Google's map addresses are read; a short link is followed by its redirects alone, each again Google's. A link
   * with a name and no position is looked up by that name and says `found: 'name'`, to be checked on the map.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 15 * 60)
  @ApiQuery({ name: 'country', required: false, description: 'ISO-3166 alpha-2 codes, comma-separated — where to look a name up' })
  @Get('places/from-link')
  async placeFromLink(@Query('link') link?: string, @Query('country') country?: string): Promise<MapsLinkPlace> {
    if (!link || !link.trim() || link.length > 2048 || !isMapsLink(link)) throw refused('VALIDATION_FAILED', said('refuse.controller.giveAMapsLink'), { field: 'link' });
    const read = await readMapsLink(link);
    if (read?.point) return { ...read.point, ...(read.name ? { label: read.name } : {}), found: 'link' };
    if (read?.name) {
      const hit = await (this.places ?? new AddressSearchService(this.geocoder)).search(read.name, (country ?? '').split(','));
      if (hit) return { lat: hit.location.lat, lng: hit.location.lng, label: read.name, found: 'name' };
    }
    throw refused('NOT_FOUND', said('refuse.controller.mapsLinkNotRead'));
  }

  /**
   * The public network directory — the sanitized slice of the agent register a SENDER needs to
   * choose a drop-off or delivery point: name, zone, pin, open state, the open-data handling
   * price, rating and free shelf slots. NOTHING operational leaves here: no balance, no device,
   * no vault refs, no requirements — that is what keeps this @Public while GET /agents stays
   * token-gated (S3).
   */
  /**
   * THE NETWORK, MEASURED — the front page's proof: trading shops, towns, parcels collected in the last 30 days, the
   * median time to the collection shop, the shops' rating, and one real recent journey between two public shops.
   * Counted, never typed; a median or an average is withheld below ten cases. Nothing in it names a person.
   */
  @Public()
  @Header('Cache-Control', 'public, max-age=300')
  @Get('network/pulse')
  networkPulse() {
    if (!this.pulse) throw refused('NOT_FOUND', said('refuse.controller.theNetworkFiguresAreNotAvailable'));
    return this.pulse.pulse();
  }

  /** A page per town: its trading shops, as anybody outside them could see. Read by the town pages and their build. */
  @Public()
  @Header('Cache-Control', 'public, max-age=300')
  @Get('network/towns')
  networkTowns() {
    if (!this.pulse) throw refused('NOT_FOUND', said('refuse.controller.theTownPagesAreNotAvailable'));
    return { items: this.pulse.towns() };
  }

  /**
   * 2026-11-18 — WHAT IT COSTS FROM EACH TOWN to the country's other towns (the owner: example prices per country, "yes"):
   * priced as the Send app prices, only where a company of ours sells. Read by the town pages and their build.
   */
  @Public()
  @Header('Cache-Control', 'public, max-age=300')
  @Get('network/prices')
  networkPrices() {
    if (!this.townPrices) throw refused('NOT_FOUND', said('refuse.controller.theTownPricesAreNotAvailable'));
    return { items: this.townPrices.prices() };
  }

  /**
   * 2026-12-17 — SHOPS NEAR YOU (the front page): the trading shops nearest a point (`lat`, `lng`, rounded by the page to about a
   * kilometre and again here), or a town's (`town`, its page's slug), each open now or when next and its hours today on its own
   * clock. What anybody standing outside a shop could see; the point serves this answer and is kept nowhere. Cached like the others.
   */
  @Public()
  @Header('Cache-Control', 'public, max-age=300')
  @ApiQuery({ name: 'town', required: false, description: 'A town page’s slug: that town’s shops' })
  @ApiQuery({ name: 'lat', required: false, description: 'With lng: the shops nearest this point (two decimals are enough)' })
  @ApiQuery({ name: 'lng', required: false })
  @Get('network/near')
  networkNear(@Query('town') town?: string, @Query('lat') lat?: string, @Query('lng') lng?: string) {
    if (!this.pulse) throw refused('NOT_FOUND', said('refuse.controller.theTownPagesAreNotAvailable'));
    const slug = (town ?? '').trim().toLowerCase();
    // 2026-12-17 — a town's address may be in its own script (townSlug): only what is its own address is a town.
    if (slug && slug.length <= 120 && townSlug(slug) === slug) return { items: this.pulse.near({ town: slug }) };
    const point = { lat: Number(lat), lng: Number(lng) };
    if (slug || lat === undefined || lng === undefined || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) {
      throw refused('VALIDATION_FAILED', said('refuse.controller.giveAPlaceAsLatAnd'), { field: 'lat' });
    }
    return { items: this.pulse.near(point) };
  }

  @Public()
  @Get('network/points')
  networkPoints() {
    // A shop at rest — its owner muted the account — is off the map: receivers find it from their own parcel.
    // Nor a shop in a country that is not open yet: it signed up ahead of the day (COMING, 2026-10-25).
    // 2026-11-13 — nor a shop in a country in test mode: testers find it through network/points/mine.
    return this.agents.list().filter((a) => !this.agents.isResting(a.did) && !this.agents.publicHidden(a)).map((a) => this.shopCard(a));
  }

  /**
   * 2026-11-13 — TEST MODE (T4): the map as a tester sees it — the public one, and the shops of a country being tested that
   * has this caller on its list (the shop on it too). Signed in, because the public map reads no token.
   */
  @SignedIn()
  @Get('network/points/mine')
  networkPointsMine(@Actor() actor: IntrospectionResult) {
    const caller = this.callerPhoneHash(actor);
    return this.agents.list().filter((a) => !this.agents.isResting(a.did) && this.shopSeenBy(a, caller)).map((a) => this.shopCard(a));
  }

  /** 2026-11-13 — the caller's phone fingerprint, for whether they are on a country's test list: the person's, else the account's. */
  private callerPhoneHash(actor?: IntrospectionResult): string | undefined {
    if (actor?.personDid) {
      const person = this.persons.findByDid(actor.personDid);
      if (person?.phoneHash) return person.phoneHash;
    }
    if (!actor?.did) return undefined;
    const own = this.accounts.phoneHashForDid(actor.did) ?? this.agents.find(actor.did)?.phoneHash;
    if (own) return own;
    try {
      return this.drivers.get(actor.did).phoneHash;
    } catch {
      return undefined;
    }
  }

  /** Whether a shop is on the map for this caller: open to everyone, or in a country testing with the caller and the shop both listed. */
  private shopSeenBy(a: ReturnType<AgentService['list']>[number], caller: string | undefined): boolean {
    if (!this.agents.publicHidden(a)) return true;
    return !this.agents.notOpenYet(a) && this.presence.isTester(this.agents.countryOf(a), caller);
  }

  /** A shop as anybody may see it: where it is, whether it is open, what it charges. Nothing it holds, owes or was asked for. */
  private shopCard(a: ReturnType<AgentService['list']>[number]) {
    return {
      did: a.did,
      shopName: a.shopName,
      // 2026-12-09 — the name it was known by, within 90 days of a rename (P3): shown "formerly …" beside the name, and found by.
      ...formerlyOf(a),
      zone: a.zone,
      // Which country the shop stands in — already implied by its pin, and needed explicitly so a sign-up
      // can suggest the areas of the country somebody is joining rather than every area on the network.
      country: this.agents.countryOf(a),
      location: a.location,
      landmark: a.landmark,
      // Its own switch ("close for now"): what a picker offers it by, with `takesNew` and its planned days below. NOT its hours: a
      // sender at 21:00 chooses the shop they drop off at tomorrow (the coordinator, 2026-12-17).
      openState: a.openState,
      // 2026-12-17 — its hours, said beside: open now by the one rule (hours.ts openNow), and when it opens next where it is not.
      ...openNowAndNext(a, this.agents.countryOf(a), Date.now()),
      // 2026-12-17 — its whole week, Sunday first, and the clock it is read on (hours.ts shopWeekOf): only where it set hours. Its
      // planned days are `closures` below, as this card has carried them.
      ...shopWeekOf(a, this.agents.countryOf(a), Date.now(), false),
      // 2026-12-15 — the days it planned to be closed, still to come or going on (E6): a sender choosing it sees them. Never why.
      ...(() => {
        const closures = closedDaysOf(a.closures, Date.now(), this.agents.clockOf(a));
        return closures.length ? { closures } : {};
      })(),
      // 2026-11-09 — its GS1 location number, given by SeeBuyGet: for whoever addresses goods to this collection point.
      ...this.glnOf('shop', a.did),
      // False: no NEW parcel can name this shop, as the place to hand in or to collect. It still hands out what it
      // holds — so it stays on the map for whoever is collecting — and a picker simply does not offer it.
      // Round 40 — nor while its trading licence has lapsed past the grace: the one rule, asked of the service.
      // 2026-12-09 — nor while SeeBuyGet staff stopped it, or the hub whose counter it is (S3): said as `false` alone, never why.
      // 2026-12-15 — nor while it is closed by its own plan, now or within the day a parcel takes to be handed in (E6): its days are above.
      takesNew: !a.idHold && !this.agents.licenceStoppedFor(a.did) && !this.agents.isResting(a.did) && !this.agents.stopNow(a.did) && !this.agents.closedSoon(a),
      pricePerParcel: a.pricePerParcel,
      // The money that price is in — its company's. A price is public; without its money it says nothing.
      currency: this.shopCurrency(a.did),
      rating: this.ratings.agentRating(a.did),
      freeSlots: this.shelf.available(a.did),
      // 2026-11-13 — what its tools let it take (site-tools.ts): its heaviest parcel, pallets, a scale whose weight counts, labels.
      ...shopCardTools(this.agents.toolsOf(a)),
      since: a.createdAt, // REP1 — a "serving since" trust signal for the public profile (an onboarding date, not PII)
    };
  }

  /** Vendor mint: an order ships → create the inbound parcel + phygital label + collection code + tracking key.
   *  Owner-scoped (PG0): the mint BILLS dto.vendorId's prepaid balance, and vendorId comes from the BODY —
   *  without the gate any valid token could mint against (and drain) another store's book. */
  @Scopes('shipment:create')
  @Post('inbound/orders')
  createInbound(@Body() dto: InboundOrderDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(dto.vendorId, actor);
    const vendor = this.vendors.get(dto.vendorId);
    const handoff = dto.checkoutId ? this.vendors.checkout(dto.checkoutId) : undefined;
    // A checkout handoff is itself store-owned: binding another store's handoff would pull its buyer
    // contact into this store's parcel AND consume it out of the victim's incoming-orders inbox.
    if (handoff && handoff.vendorId !== dto.vendorId) throw refused('FORBIDDEN', said('refuse.controller.thisCheckoutBelongsToADifferent'));
    const destPudoDid = dto.destPudoDid ?? handoff?.destAgentDid;
    if (!destPudoDid) throw refused('FIELD_REQUIRED', said('refuse.controller.aDestinationPudoIsRequired'));
    // Derive the size, then quote the route from the open-data participant rates.
    const size = dto.dimensionsCm ? classifySize({ ...dto.dimensionsCm, kg: dto.weightKg ?? SIZE_WEIGHT_KG[dto.size ?? 'M'] }) : (dto.size ?? 'M');
    // S32: a heavy/oversized order (cargo class P4+) is DEDICATED FREIGHT — it can never enter the shelf/tote
    // network. Instead of minting a PUDO parcel (or, as before S32, rejecting it), DIVERT it into the freight
    // marketplace with the vendor as shipper, and skip the parcel quote/settlement (freight is a negotiated,
    // claim-based model). ParcelService.createInbound keeps its own P4+ guard as a safety net for direct callers.
    const weightKg = dto.weightKg ?? SIZE_WEIGHT_KG[size];
    const dimsCm: [number, number, number] | undefined = dto.dimensionsCm ? [dto.dimensionsCm.l, dto.dimensionsCm.w, dto.dimensionsCm.h] : undefined;
    const cargoClass = this.cargo.classify({ kg: weightKg, dimsCm });
    if (this.cargo.dedicatedRequired(cargoClass)) {
      if (dto.handInMdpId) throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.controller.orderGoesAsLoadOfItsOwn', { kind: cargoClass }));
      const origin = this.agents.get(dto.originPudoDid ?? '');
      const dest = this.agents.get(destPudoDid);
      for (const end of [origin, dest]) this.presence.require(this.agents.countryOf(end), 'takeIn'); // freight moves wherever goods may be taken in; a store no sister settles is not billed at claim
      // 2026-11-03 — dangerous goods with their UN number, name and class, from this door too (the gaps check left it open
      // on purpose until now): the load's consignment note prints them and the driver's papers need them.
      const dangerous = dangerousGoodsGapSaid(dto.natureCode, dto.dangerousGoods);
      if (dangerous) throw refused('FIELD_REQUIRED', dangerous, { field: 'dangerousGoods' });
      // 2026-11-22 — to another EU country as a load of its own, the same word as a parcel (BG-2).
      requireNoGoodsWithOwnRules(unionPassageBetween(this.agents.countryOf(origin), this.agents.countryOf(dest)), dto.noGoodsWithOwnRules, 'noGoodsWithOwnRules', dto.natureCode);
      const freight = this.dispatch.registerFreight({
        description: `Order ${dto.externalOrderId ?? handoff?.externalOrderId ?? vendor.name} — ${cargoClass} dedicated cargo`,
        pickupLocation: origin.location,
        pickupLabel: origin.shopName,
        destLabel: dest.shopName,
        destLocation: dest.location,
        weightKg,
        dimensionsCm: dimsCm,
        natureCode: dto.natureCode,
        fragile: dto.fragile,
        ...(dto.dangerousGoods && (DANGEROUS_GOODS_NATURES as readonly string[]).includes(dto.natureCode ?? '') ? { dangerousGoods: dto.dangerousGoods } : {}),
        // FB5 — a diverted e-commerce order really is palletised: it was picked and packed in a warehouse,
        // which is the one origin where that is known rather than assumed. Stated, not defaulted.
        packaging: 'palletised',
        shipperDid: dto.vendorId,
        // S32c: the freight's ends ARE these PUDOs — check they can actually HANDLE the cargo (a small shop
        // with only manual handling can't take a pallet), flagging a gap advisory for a Local Admin to resolve.
        originEquipment: origin.equipment,
        destEquipment: dest.equipment,
        // CA6 — the country at each end, so the rules of crossing a border can be asked of this load.
        pickupCountry: this.agents.countryOf(origin),
        destCountry: this.agents.countryOf(dest),
        // S32d: keep the buyer joined to their order so it stays in their "my shipments" with a tracking key.
        buyerMobile: dto.buyerMobile ?? handoff?.buyerMobile,
        externalOrderId: dto.externalOrderId ?? handoff?.externalOrderId,
        // FP8 — box 13 from the store's order, when it said anything.
        instructions: dto.instructions,
        deliveryWindow: dto.deliveryWindow,
        // S34c: the vendor's freight-spend cap — dispatch won't move this order above it.
        maxSpend: vendor.shippingPolicy?.maxTransportSpend,
      });
      if (handoff) this.vendors.consumeCheckout(handoff.id, freight.freightId);
      return { diverted: true, reason: 'dedicated_freight', cargoClass, freight };
    }
    // Where does this shipment START? Either a drop-off PUDO the store names, or — when it names none and
    // has a collection point — its own dock. The dock is a place on the route, not a node of the network,
    // so the quote carries no origin node fee: nobody handled the parcel, so nobody is owed for handling
    // it. The margin then belongs to the store's own sister, which is who is selling the shipment.
    // ITEM 9 — a store's mint takes real centimetres, so the transport is priced on the measurement
    // rather than on the tier it happens to fall in. No dims (a store that only picked a size) → the band.
    const measured = dto.dimensionsCm ? measuredFactor({ ...dto.dimensionsCm, kg: weightKg }) : undefined;
    // READING B — or handed in at a hub, in bulk, by the store itself: the journey starts at the hub, which works it from
    // there; there is no road before it to charge, and no shop. One origin only.
    if (dto.handInMdpId && dto.originPudoDid) throw refused('INVALID_INPUT', said('refuse.controller.handItInAtAShop'), { field: 'handInMdpId' });
    if (dto.handInMdpId && !this.hubArrivals) throw refused('INVALID_STATE', said('refuse.controller.parcelsAreNotTakenInAt'));
    const hub = dto.handInMdpId ? this.hubArrivals!.requireTakingBulk(dto.handInMdpId) : undefined;
    const hubFrom = hub ? this.routing.hubEnd(hub.mdpId) : undefined;
    const dock = dto.originPudoDid || hub ? undefined : this.vendors.requireCollection(dto.vendorId);
    const quote = hubFrom
      ? this.routing.quoteShipmentFrom(hubFrom, destPudoDid, size, this.vendors.entityIdOf(vendor), measured, { kg: weightKg, fragile: dto.fragile, ...(dto.dimensionsCm ? { dims: dto.dimensionsCm } : {}), vendorId: vendor.vendorId })
      : dock
      ? this.routing.quoteShipmentFrom(
          { type: 'dock', id: vendor.did, label: dock.label, zone: dock.zone, country: this.vendors.dockCountryOf(vendor), location: dock.location },
          destPudoDid,
          size,
          this.vendors.entityIdOf(vendor),
          measured,
          { kg: weightKg, fragile: dto.fragile, ...(dto.dimensionsCm ? { dims: dto.dimensionsCm } : {}) },
        )
      : this.routing.quoteShipment(dto.originPudoDid!, destPudoDid, size, measured, { kg: weightKg, fragile: dto.fragile, ...(dto.dimensionsCm ? { dims: dto.dimensionsCm } : {}), vendorId: vendor.vendorId });
    // (The hub branch above is the third way a store's parcel starts; see HubArrivalService.)
    // ROUND 13 — the same rule as the shipping API: a parcel crossing a border goes with its commercial invoice, checked
    // before the parcel exists; one staying inside a country needs none and is told so.
    if (dto.invoice && !quote.crossesBorder) throw refused('INVALID_INPUT', said('refuse.controller.thisShipmentDoesNotCrossA'), { field: 'invoice' });
    if (quote.crossesBorder && !dto.invoice) {
      throw refused('CUSTOMS_INCOMPLETE', said('refuse.controller.thisShipmentCrossesABorderSo'), { missing: ['invoice'], crossings: quote.crossings.map((c) => `${c.fromCountry}→${c.toCountry}`) });
    }
    const papersContext = quote.crossesBorder
      ? {
          store: { vendorId: vendor.vendorId, name: vendor.name, ...(vendor.address ? { address: vendor.address } : {}) },
          fromCountry: quote.crossings[0].fromCountry,
          toCountry: quote.crossings[quote.crossings.length - 1].toCountry,
          shop: (({ shopName, zone, landmark, physicalAddress }) => ({ name: shopName, zone, ...(landmark ? { landmark } : {}), ...(physicalAddress ? { address: physicalAddress } : {}) }))(this.agents.get(destPudoDid)),
          ...(dto.weightKg != null ? { grossKg: dto.weightKg } : {}),
          signer: actor?.actorName?.trim() || vendor.name,
        }
      : undefined;
    const papers = dto.invoice && papersContext ? this.parcelInvoices!.check(dto.invoice, papersContext) : undefined;
    const result = this.parcels.createInbound({
      vendorId: dto.vendorId,
      externalOrderId: dto.externalOrderId ?? handoff?.externalOrderId,
      originAgentDid: dto.originPudoDid || undefined,
      originZone: hubFrom?.zone ?? dock?.zone,
      ...(hub ? { handInMdpId: hub.mdpId } : {}),
      destAgentDid: destPudoDid,
      buyerMobile: dto.buyerMobile ?? handoff?.buyerMobile ?? '',
      buyerEmail: dto.buyerEmail ?? handoff?.buyerEmail,
      ...(dto.buyerLanguage ? { buyerLang: dto.buyerLanguage } : {}),
      // 2026-11-15 — the buyer's name, and this order's choice to email them the code (plan R3).
      ...(dto.buyerName?.trim() ? { receiverName: dto.buyerName.trim() } : {}),
      ...(dto.emailCode !== undefined ? { emailCode: dto.emailCode } : {}),
      size: dto.size,
      dimensionsCm: dto.dimensionsCm,
      weightKg: dto.weightKg,
      contentPhotoRef: dto.contentPhotoRef,
      fragile: dto.fragile,
      natureCode: dto.natureCode,
      items: papers ? papers.lines.map((l) => ({ name: l.description, qty: l.quantity })) : (dto.items ?? handoff?.items),
      subtotal: dto.subtotal ?? handoff?.subtotal,
      ...(papers ? { declaredValue: papers.totalValue, customsCurrency: papers.currency } : {}),
      shippingPolicy: vendor.shippingPolicy,
      routeMode: dto.routeMode,
      quote,
      noGoodsWithOwnRules: dto.noGoodsWithOwnRules,
    });
    if (handoff) this.vendors.consumeCheckout(handoff.id, result.parcel.parcelId);
    // Its papers, signed and kept with it: what the store prints with the label.
    if (dto.invoice && papersContext) this.parcelInvoices!.issue(dto.invoice, { ...papersContext, parcelId: result.parcel.parcelId });
    return result;
  }

  /** Origin PUDO scans a parcel in: a vendor's inbound (prepaid — labour fee) or a person's pre-minted
   *  peer send (PG2 — cash collected against the locked price, drop-off photo required). ONE scan surface;
   *  the parcel's own record decides which intake it is. */
  @Roles('agent', 'operator')
  @Post('parcels/:id/intake')
  @AtTheCounter()
  intake(@Param('id') id: string, @Body() dto: IntakeDto, @Actor() actor: IntrospectionResult) {
    const did = actingDid(actor, dto.agentDid);
    const parcel = this.parcels.get(id);
    const taken = parcel.direction === 'outbound' ? this.parcels.intakeConsumerSend(id, did, dto.dropoffPhotoRef, dto.observedAt, this.routing.weighedAtCounter(parcel, did, dto.weighedKg), { ...(dto.carrierPaid ? { carrierPaid: dto.carrierPaid } : {}), ...(dto.carrierReference ? { carrierReference: dto.carrierReference } : {}), ...(dto.paymentId ? { paymentId: dto.paymentId } : {}) }) : this.parcels.intakeInbound(id, did, dto.papersInPouch === true, dto.observedAt, { photoRef: dto.dropoffPhotoRef, weighedKg: dto.weighedKg });
    this.pilot?.noteTakeIn(id, did, dto.takeInSeconds, Date.now(), dto.entry);
    // Without the code that opens it, nor anybody's number (takenInView); staff read them on the parcel's own page.
    return takenInView(taken);
  }

  /** PG2 — what the counter must know about a scanned parcel BEFORE confirming intake: what it is, what
   *  cash is due, where it goes. Field-picked (no phones, no handover secrets) and pinned to the acting
   *  shop — the same WRONG_PUDO rule the intake itself enforces, so the answer doubles as "is this mine
   *  to take in". */
  @Scopes('parcel:accept')
  @Get('parcels/:id/intake-preview')
  @AtTheCounter()
  @ApiQuery({ name: 'weighedKg', required: false, description: 'What the counter weighed it at: on a scale that counts, the cash due at that weight' })
  intakePreview(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Query('weighedKg') weighedKg?: string) {
    const parcel = this.parcels.get(id);
    if (actor?.role !== 'operator' && parcel.originAgentDid !== actor?.did) {
      throw refused('WRONG_PUDO', said('refuse.controller.thisParcelIsBookedForDrop'));
    }
    const kind = parcel.vendorId ? 'vendor_order' : parcel.senderMobile === 'app' ? 'peer_send' : 'walk_up';
    // A vendor order is intakeable only once the store has actually PAID (intakeInbound hard-requires
    // ParcelPaid); a peer send stays unpaid-by-design until the cash is collected at THIS counter.
    const intakeReady = parcel.status === 'Created' && (kind !== 'vendor_order' || parcel.paidStatus === 'ParcelPaid');
    const counter = parcel.originAgentDid ? this.agents.get(parcel.originAgentDid) : undefined;
    const weighs = Boolean(counter && scaleCounts(counter.tools, this.agents.countryOf(counter), Date.now()));
    const kg = weighedKg != null && weighedKg !== '' ? Number(weighedKg) : undefined;
    if (kg != null && !(Number.isFinite(kg) && kg > 0 && kg <= 1000)) throw refused('VALIDATION_FAILED', said('refuse.controller.aWeightIsANumberOf'), { field: 'weighedKg' });
    const weighedAt = kind === 'peer_send' && intakeReady && parcel.originAgentDid ? this.routing.weighedAtCounter(parcel, parcel.originAgentDid, kg) : undefined;
    // 2026-12-26 — booked with a carrier: its price, whether it may be paid straight, and what the shop earns and holds.
    const carrier = intakeReady ? this.parcels.carrierAtIntake(parcel, weighedAt?.kg) : undefined;
    return {
      parcelId: parcel.parcelId,
      kind,
      status: parcel.status,
      intakeReady,
      size: parcel.size,
      weightKg: parcel.weightKg,
      fragile: parcel.fragile ?? false,
      destZone: parcel.destZone,
      destShopName: parcel.destAgentDid ? this.agents.get(parcel.destAgentDid).shopName : undefined,
      // 2026-11-21 — paid online when booked (the payments plan, 5b): nothing to take at the counter.
      cashDue: kind === 'peer_send' && !parcel.paidOnline ? (carrier?.price ?? weighedAt?.quote?.locked.gross ?? parcel.shipmentCost ?? 0) : 0,
      ...(carrier ? { carrier } : {}),
      ...(parcel.paidOnline ? { paidOnline: true } : {}),
      // 2026-11-13 — this counter's scale counts (T2): a weight typed here sets the price; and what was booked, where it did.
      weighs,
      ...(weighedAt ? { weighedKg: weighedAt.kg, bookedKg: parcel.weightKg, bookedCashDue: parcel.carrierBooked?.price ?? parcel.shipmentCost ?? 0 } : {}),
      // The money the cash is counted in: the selling company's, stamped on the parcel when it was priced.
      currency: carrier?.currency ?? parcelCurrency(parcel),
      // P3 — said in the same breath as the price: whose promise, who answers, and this parcel's own cover.
      ...(parcel.originAgentDid ? { terms: this.parcels.intakeTermsFor(parcel) } : {}),
      // Round 13 — a store's parcel crossing a border carries its papers: the shop looks for them before taking it in.
      // 2026-12-13 — its sender said in the Send app that nothing in it is on the list of goods we never carry.
      ...(parcel.forbiddenWord?.by === 'sender' ? { senderSaidNothingForbidden: true } : {}),
      ...(parcel.direction === 'inbound' && parcel.customs ? { papers: { copies: INVOICE_COPIES, crossing: parcel.customs.crossings.map((c) => `${c.fromCountry}→${c.toCountry}`).join(', ') } } : {}),
    };
  }

  /** Destination PUDO shelves an arrived parcel → Ready_For_Pickup + buyer notified. */
  @Roles('agent', 'operator')
  @Post('parcels/:id/shelve')
  @AtTheCounter()
  shelve(@Param('id') id: string, @Body() dto: ShelveDto, @Actor() actor: IntrospectionResult) {
    return this.parcels.shelve(id, actingDid(actor, dto.agentDid), dto.binId);
  }

  /** Buyer presents the collection QR → resolve the parcel + shelf slot (opens the handover screen). */
  @Roles('agent', 'operator')
  @Post('parcels/collect')
  @AtTheCounter()
  collect(@Body() dto: CollectDto, @Actor() actor: IntrospectionResult) {
    const shop = actingDid(actor, dto.agentDid);
    const found = this.parcels.collect(dto.collectionCode, shop);
    // 2026-12-24 — its shelf place goes large on the shop's screens, until it is handed out: after the lookup, which may refuse.
    this.shopScreens?.lookedUp(shop, found.parcel.parcelId);
    return found;
  }

  /** Buyer confirms the parcel is correct → Delivered, order closed. */
  @Roles('agent', 'operator')
  @Post('parcels/:id/collect-confirm')
  @AtTheCounter()
  collectConfirm(@Param('id') id: string, @Body() dto: CollectDto, @Actor() actor: IntrospectionResult) {
    const shop = actingDid(actor, dto.agentDid);
    const handed = this.parcels.collectConfirm(id, shop, dto.collectionCode, dto.deliveredPhotoRef, dto.nameChecked, dto.paymentId);
    this.shopScreens?.handedOut(shop, id);
    return handed;
  }

  /**
   * Control tower: the parcels whose owners gave up their claim and that nobody is paying to recover.
   *
   * A QUEUE rather than a status, because what happens to them is decided by the law of the sister's
   * jurisdiction rather than by this system. Modelling a disposal rule we do not know would be worse
   * than showing an operator the list and letting them apply the one they do.
   */
  /**
   * A store's public reputation — measured by us, and not theirs to switch off.
   *
   * @Public deliberately, and it is the load-bearing decision in this whole feature. If the profile
   * existed only inside the widget a merchant chooses to install, every badly-behaved merchant would
   * suppress it by not installing — and a score the badly-behaved can opt out of is not a score. So it
   * lives on a page of ours that anybody can read without an account, the same rule the public market
   * page already keeps.
   *
   * The other half of that rule binds US: we publish only what we measured, identically for everyone,
   * and there is no parameter here that could tune one merchant's numbers. If a merchant can hide a bad
   * score we are worthless to buyers; if we can adjust one, we are selling reputation.
   *
   * Carries no PII and no order detail — a scorecard about a business, never a list of its customers.
   */
  /**
   * 2026-11-05 — THE STORE ANSWERS what its receivers said: one answer, a standard one or a short line of its own, shown
   * on its public page beside the tags. At its own sign-in only — staff do not speak in a store's name.
   */
  @Scopes('vendor:manage:self')
  @Put('vendors/:id/reply')
  setStoreReply(@Param('id') id: string, @Body() dto: StoreReplyDto, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    return { reply: this.merchants.reply(id, dto) };
  }

  /** The store takes its answer back. */
  @Scopes('vendor:manage:self')
  @Delete('vendors/:id/reply')
  clearStoreReply(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertVendorSelf(id, actor);
    this.merchants.clearReply(id);
    return { reply: null };
  }

  @Public()
  @Get('stores/:vendorId/reputation')
  storeReputation(@Param('vendorId') vendorId: string) {
    return this.merchants.scorecard(vendorId);
  }

  @Roles('operator')
  @Get('ops/disposal-queue')
  disposalQueue() {
    return { rows: this.unclaimed.awaitingDisposal() };
  }

  /**
   * Control tower: close out one of them, and settle what the shop is owed for having held it.
   *
   * The only path on which the NETWORK absorbs the holding fee. Everywhere else it is recovered from
   * whoever ended the situation; here nobody did, and the alternative is a shortfall settling quietly on
   * a shopkeeper who did the work and had no say in any of it.
   */
  @Roles('operator')
  @Post('parcels/:id/write-off')
  writeOffParcel(@Param('id') id: string, @Body() dto: WriteOffParcelDto, @Actor() actor: IntrospectionResult) {
    return this.unclaimed.writeOff(id, auditActor(actor, dto.by), dto.reason);
  }

  /** Buyer reports a discrepancy at collection → Disputed, with mandatory photo proof. */
  @Roles('agent', 'operator')
  @Post('parcels/:id/dispute')
  @AtTheCounter()
  dispute(@Param('id') id: string, @Body() dto: DisputeDto, @Actor() actor: IntrospectionResult) {
    return this.parcels.dispute(id, actingDid(actor, dto.agentDid), dto.reason, dto.photoProofRef);
  }

  /** Tier-1 customer rates a delivered parcel → writes the agent composite to the shared core (graduation). */
  @Roles('agent', 'operator')
  @Post('parcels/:id/rate')
  @AtTheCounter()
  rate(@Param('id') id: string, @Body() dto: RateDto, @Actor() actor: IntrospectionResult) {
    // Recorded at the counter of a shop that HANDLED this parcel, or by staff. Any signed-in account could rate any
    // parcel — and a rating is what a shop's standing is made of.
    const parcel = this.parcels.get(id); // 404 if unknown
    // The shops it passed through: where it was taken in, where it was collected. (A parcel born on a store's dock has no first.)
    const handledBy = [parcel.originAgentDid, parcel.destAgentDid].filter((did): did is string => Boolean(did));
    if (actor?.role !== 'operator' && !handledBy.includes(actor?.did ?? '')) {
      throw refused('FORBIDDEN', said('refuse.controller.aRatingIsRecordedByA'));
    }
    return this.ratings.rate({ parcelId: id, stars: dto.stars, raterMobile: dto.raterMobile });
  }

  @SignedIn()
  @Get('agents/:did/rating')
  @AtTheCounter()
  agentRating(@Param('did') did: string) {
    return this.ratings.agentRating(did);
  }

  /**
   * REP2 — an AGENT rates a DRIVER on the movement leg (pickup punctuality, on-time / after-hours arrival,
   * overnight holds, care, equipment). The acting agent is pinned to its token (operator may override). Gated
   * on a REAL interaction: the agent must have handed to / received from this driver (a badge is not secret, so
   * "knowing it" is not enough). One rating per agent↔driver pair, last-wins.
   */
  @Roles('agent', 'operator')
  @Post('drivers/:did/rate')
  @AtTheCounter()
  rateDriver(@Param('did') did: string, @Body() dto: RateDriverDto, @Actor() actor: IntrospectionResult) {
    const agentDid = actingDid(actor, dto.agentDid);
    this.agents.get(agentDid); // the rater must be an agent (404 otherwise)
    this.assertServedByDriver(did, agentDid, actor); // verified-interaction gate (operator bypasses)
    return this.ratings.rateDriver({ driverDid: did, byAgentDid: agentDid, stars: dto.stars, issues: dto.issues });
  }

  /** REP2 gate — the agent may rate a driver only for a real handover/receipt: a parcel this shop took in or
   *  handed out that this driver actually carried (its driverBadgeId matches the driver's badge). Prevents a
   *  shop trashing a driver it never dealt with. Operator bypasses (it acts on the network's behalf). */
  private assertServedByDriver(driverDid: string, agentDid: string, actor?: IntrospectionResult): void {
    const driver = this.drivers.get(driverDid); // 404 on an unknown driver
    if (actor?.role === 'operator') return;
    const badge = driver.badgeId;
    const served = Boolean(badge) && this.parcels.servedBy(agentDid, badge as string);
    if (!served) throw refused('FORBIDDEN', said('refuse.controller.youCanOnlyRateADriver'));
  }

  /**
   * REP1 — a provider's PUBLIC reputation profile: a PII-free trust surface (name, zone, pin, the aggregate
   * stars + count, a "new" flag below the min-ratings floor, and serving-since). @Public for the same
   * open-data reasoning as /network/points — nothing operational (no balance, device, vault refs or PII)
   * leaves here, and the agent's did + shop name + zone + pin are already public there. Agents only for now;
   * drivers/fleet/MDP get profiles in later reputation slices (this 404s a non-agent did until then).
   */
  /**
   * REP4 — the operator's reputation-review queue: every provider whose RELIABLE rating has fallen below the
   * floor. 2026-12-27 — a driver's is decided on the console's Low ratings (rating-review.controller.ts), never by the
   * number; a shop's has no consequence of its own, so the operator acts. Declared BEFORE reputation/:did so the static path wins over the :did param. Operator-only —
   * it names underperformers, which the public profiles never rank.
   */
  @Roles('operator')
  @Get('reputation/review')
  reputationReview() {
    const drivers = this.drivers
      .list({})
      .map((d) => ({ did: d.did, kind: 'driver' as const, name: d.displayName, rating: this.ratings.driverRating(d.did) }))
      .filter((x) => belowFloor(x.rating));
    const agents = this.agents
      .list()
      .map((a) => ({ did: a.did, kind: 'agent' as const, name: a.shopName, rating: this.ratings.agentRating(a.did) }))
      .filter((x) => belowFloor(x.rating));
    return { belowFloor: [...drivers, ...agents] };
  }

  @Public()
  @Get('reputation/:did')
  reputationProfile(@Param('did') did: string) {
    // A rated provider is an AGENT (REP1), a DRIVER (REP2), a FLEET or an MDP hub (REP3). Resolve across the
    // registries; 404 only if the did is none. Every surface is PII-free (shop/driver/company name, zone/pin —
    // never a national ID, licence or phone).
    const agent = this.agents.list().find((a) => a.did === did);
    if (agent) {
      return { did: agent.did, kind: 'agent' as const, name: agent.shopName, zone: agent.zone, location: agent.location, rating: this.ratings.agentRating(agent.did), since: agent.createdAt };
    }
    const driver = this.drivers.list({}).find((x) => x.did === did);
    if (driver) {
      return { did: driver.did, kind: 'driver' as const, name: driver.displayName, rating: this.ratings.driverRating(driver.did), since: driver.createdAt };
    }
    // REP3 — a FLEET's DERIVED rating: the count-weighted aggregate of the drivers it fields.
    const fleet = this.managers.list().find((m) => m.did === did);
    if (fleet) {
      const driverDids = this.drivers.list({ managerDid: fleet.did }).map((x) => x.did);
      return { did: fleet.did, kind: 'fleet' as const, name: fleet.companyName, rating: this.ratings.fleetRating(fleet.did, driverDids), memberCount: driverDids.length, since: fleet.createdAt };
    }
    // REP3 — an MDP hub's DERIVED operational scorecard (on-time / dwell), not a star rating: hubs earn a
    // reputation by moving parcels through fast, not by being rated.
    const mdp = this.mdps.byDid(did);
    if (mdp) {
      return { did: mdp.did, kind: 'mdp' as const, name: mdp.name, scorecard: this.monitor.mdpScorecard(mdp.mdpId) };
    }
    throw refused('NOT_FOUND', said('refuse.controller.noRatedProviderWithThatId'));
  }

  /* ---- the directory: one public page per participant, addressed by a handle ---- */

  /**
   * `GET /v1/sbg/profiles/:handle` — what `seebuyget.com/@fedex` renders.
   *
   * @Public, and it has to be: the gap this closes is that appointing a clearing agent meant typing a
   * company id somebody had to send you out of band, so a page nobody can read without an account would
   * close nothing. Every field is already public elsewhere (the reputation route, the network map) or is a
   * fact about OUR standing; nothing here comes out of the identity vault.
   *
   * It states what we know and never what we vouch for. The presence level travels with the identity
   * because a reader has no other way to know that `observed` means we match and hold nothing — and a
   * page that lets itself be read as an endorsement is the self-dealing §6 warns about in a new hat.
   */
  @Public()
  @Get('profiles/:handle')
  profile(@Param('handle') handle: string): ProfileView {
    // Issue anything missing first, so a shop that registered a minute ago is reachable at its page
    // without waiting for a restart. Idempotent, and skipped entirely when the population has not moved.
    this.handleDirectory.ensure();
    const held = this.handles.require(handle);
    const shop = held.kind === 'shop' ? this.agents.list().find((a) => a.did === held.id) : undefined;
    const hub = held.kind === 'hub' ? this.mdps.byDid(held.id) : undefined;
    const fleet = held.kind === 'fleet' ? this.managers.list().find((m) => m.did === held.id) : undefined;
    const company = held.kind === 'company' ? this.entities.list().find((e) => e.entityId === held.id) : undefined;
    // An OWNER-DRIVER: a party the network contracts with directly, and the only kind of driver with a
    // page. The name is their display name — FleetDriver keeps the Golden Record in the vault, and this
    // is the non-PII label that exists so there is something to say in public.
    // STILL an owner-driver: a courier who has since joined a fleet keeps the handle they were issued, and the page
    // behind it closes — a handle follows the contract, and their work is now their fleet's to show.
    // Nor a driver a fleet took off: between fleets is not their own boss, and nobody contracted them as one.
    const driver = held.kind === 'driver' ? this.drivers.list().find((d) => d.did === held.id && !d.managerDid && !d.removedFrom) : undefined;

    // Somebody who sells in a chat, for as long as they do: a closed account has no page (seller.service.ts forget).
    const sale = held.kind === 'seller' ? this.sales?.pageOf(held.id) : undefined;
    const seller = sale ? this.vendors.byDid(held.id) : undefined;

    const name = shop?.shopName ?? hub?.name ?? fleet?.companyName ?? company?.name ?? driver?.displayName ?? seller?.name;
    if (!name) throw refused('NOT_FOUND', said('refuse.controller.noSuchProfile'));
    const country = shop ? this.agents.countryOf(shop) : hub ? this.mdps.countryOf(hub) : (fleet?.jurisdiction ?? company?.jurisdiction ?? driver?.jurisdiction ?? seller?.country);
    // Only claim a standing where we know WHICH country to claim it in — resolve() answers 'observed' for
    // an unknown jurisdiction, which is right for the ladder and reads as a falsehood on a public page.
    const presence = country ? this.presence.resolve(country) : undefined;

    // CL4 — the mobilisation record, for the kinds that actually mobilise something. A FLEET moves loads
    // through the drivers it fields, so its record is the loads any of them took; a shop or a hub moves no
    // trucks and gets no record rather than a row of honest zeroes, which would read as a bad one.
    // An owner-driver mobilises exactly one vehicle, and the same record a fleet gets is the honest one
    // to show: the counts are theirs, and the RATES stay null while the record is thin, which is the
    // protection that matters most to somebody with few loads behind them.
    // The loads taken FOR this carrier — the fleet, or the owner-driver themselves — by whoever drove them then.
    const carrier = fleet?.did ?? driver?.did;
    const mobilises = fleet ? this.drivers.list({ managerDid: fleet.did }).length > 0 || this.dispatch.driversWhoCarriedFor(fleet.did).length > 0 : Boolean(driver);
    const moves = carrier && mobilises ? this.dispatch.mobilisationFor(carrier) : undefined;

    /*
     * CL4 item 1 — THE CLEARING AGENT'S RECORD, and the agent exists here for the first time.
     *
     * A clearing agent was never a KIND of participant in this system: they were a field on somebody
     * else's container. So being one is DERIVED, exactly as a country's `established` standing is derived
     * from a company existing and as this handle is derived from the verified name — a company that has
     * been appointed to clear a container is an agent, and the container is the evidence. CL2's first
     * draft had an agent registry with licences that expire, and the user's two imports showed why that
     * is the wrong shape: the job is foreknowledge, not a status we award.
     *
     * So no capability flag, no onboarding, and nothing to keep in step. A company with no appointments
     * gets no section at all rather than a row of zeroes, which would read as a bad record.
     */
    const clears = company && this.imports.hasRecord(company.entityId) ? this.imports.agentRecord(company.entityId) : undefined;
    // WHAT THEY SAY THEY CLEAR, which is theirs and not ours. Shown even when the record is empty: an
    // agent who advertises air freight and has never been appointed through us is exactly the case the
    // finder exists for, and a page that hid the claim would leave them undiscoverable.
    // A public page names no person (2026-12-08): the company said it, or SeeBuyGet staff did (`saidByStaff`, import-shown.ts).
    const claimed = company ? this.imports.offerOf(company.entityId) : undefined;
    const offer = claimed ? offerShown(claimed, 'public') : undefined;
    /*
     * HOW TO REACH THEM, where the company wrote an entry — and only for a COMPANY.
     *
     * A shop's page carries a coarse pin and never a street address, which is a consumer-safety choice,
     * and this must not undo it from the side. A yard or a clearing agent publishing its own gate number
     * is a different act: a business asking to be telephoned, which is what a directory is for.
     */
    const contact = company ? this.contacts.of(company.entityId) : undefined;
    // A HUB: its hours and whether it is open now — and its number and gate where it ticked that they go on its page.
    const hubPage = hub ? this.hubContacts?.onPage(hub.mdpId) : undefined;

    // A verified paper is named, with its date, and an empty list is a real answer shown as one. Only a
    // COMPANY has a document register; the rest carry what their own record can honestly attest.
    const verified = company
      ? this.companyDocuments
          .list(company.entityId)
          .filter((d) => d.status === 'verified')
          .map((d) => ({ what: d.kind.replace(/_/g, ' '), at: d.verifiedAt ?? d.uploadedAt }))
      : shop?.kyc
        ? [{ what: 'identity and trading licence', at: shop.kyc.submittedAt }]
        : [];

    // WHAT THE COMPANY PUT ON RECORD ITSELF since it was switched on. It counts — and nobody here checked it, so it
    // is said apart from what we checked: under one heading the page would vouch for a paper no member of staff has
    // looked at. (Only a paper a company keeps about itself is ever `declared`; a consignment's never is.)
    const onRecord = company
      ? this.companyDocuments
          .list(company.entityId)
          .filter((d) => d.status === 'declared')
          .map((d) => ({ what: d.kind.replace(/_/g, ' '), at: d.uploadedAt }))
      : [];

    return {
      handle: held.handle,
      kind: held.kind,
      name,
      ...(held.derivedFrom !== name ? { formerly: held.derivedFrom } : {}),
      ...(country ? { country } : {}),
      ...(shop ? { at: shop.location, area: shop.zone } : {}),
      ...(hub ? { at: hub.location } : {}),
      /*
       * NO PIN AND NO AREA FOR A DRIVER, deliberately, where every other kind gets one.
       *
       * A shop's pin is a place a customer walks to. A driver has no premises — the nearest thing on
       * their record is a home zone, and publishing where somebody sleeps beside a list of the corridors
       * they run is the movement-pattern harm the old no-drivers rule was right to worry about. The page
       * says what they carried and never where they are.
       */
      since: shop?.createdAt ?? hub?.createdAt ?? fleet?.createdAt ?? company?.createdAt ?? driver?.createdAt ?? seller?.createdAt ?? new Date(0).toISOString(),
      ...(presence ? { presence: { level: presence.level, says: presenceSays(presence.level) } } : {}),
      // What they do, and for a company that clears containers it says so — which is the whole answer to
      // "how does an importer find an agent": the page can now state the work, not just the name.
      // An advertisement is enough to say what they do: waiting for an appointment before the page will
      // describe the business is the chicken-and-egg the directory exists to end.
      does: clears || offer ? profileDoes('clearing-agent') : profileDoes(held.kind),
      verified,
      ...(onRecord.length ? { onRecord } : {}),
      ...(moves ? { moves, movesMeasured: MOBILISATION_MEASURED } : {}),
      ...(clears ? { clears, clearsMeasured: AGENT_MEASURED } : {}),
      ...(offer ? { offer } : {}),
      ...(contact ? { contact: { ...contact, basis: CONTACT_BASIS } } : {}),
      ...(hubPage ? { hub: hubPage } : {}),
      // 2026-12-17 — A SHOP: its whole week on its own clock, and the days it planned to be closed within a fortnight (hours.ts
      // shopWeekOf), as its town page and "near you" say them. Nothing where it set no hours and planned no closure.
      ...(shop ? shopHoursOnPage(shopWeekOf(shop, country, Date.now())) : {}),
      ...(clears || offer ? { recordSays: RECORD_SAYS } : {}),
      ...(sale ? { sale } : {}),
    };
  }

  /**
   * CL4 — every fleet's mobilisation record, with the half a shipper does not see.
   *
   * Operator-only, and what it adds is CONTEXT rather than a second set of numbers: `moves` is the exact
   * object the public page carries. The moment an operator's view can disagree with the public one, the
   * public one stops being worth anything and reciprocal visibility becomes a slogan.
   *
   * What it adds is the two things a person handling a complaint needs and a shipper must not have: the
   * REASON each load was handed back (a rest-hours hand-back is the safety rule working, and publishing it
   * would punish the honest use of a rule we wrote), and WHICH DRIVER — the public page names nobody,
   * because a driver identifiable as the one who gave a load back is a driver who stops taking hard ones.
   */
  @Roles('operator')
  @Get('fleet/movers')
  movers(): MoversView {
    this.handleDirectory.ensure();
    const items = this.managers
      .list()
      .map((fleet) => {
        const drivers = this.drivers.list({ managerDid: fleet.did });
        return {
          did: fleet.did,
          name: fleet.companyName,
          ...(this.handles.forId(fleet.did) ? { handle: this.handles.forId(fleet.did)!.handle } : {}),
          ...(fleet.jurisdiction ? { jurisdiction: fleet.jurisdiction } : {}),
          drivers: drivers.length,
          // The loads taken FOR this fleet — by whoever drove for it then. Not "every load its drivers of today
          // ever took", which would hand a moved driver's record to whichever fleet they joined.
          moves: this.dispatch.mobilisationFor(fleet.did),
          // Newest first: a complaint is almost always about the most recent one.
          handBacks: this.dispatch.handBacksFor(fleet.did).map((h) => ({ code: h.code, driver: this.anyDriverName(h.driverDid), reason: h.reason, at: h.at })),
          perDriver: this.dispatch
            .driversWhoCarriedFor(fleet.did)
            .map((did) => {
              const m = this.dispatch.mobilisationFor(fleet.did, did);
              return { driver: this.anyDriverName(did), claimed: m.claimed, handedBack: m.handedBack, kept: m.kept, delivered: m.delivered };
            })
            // A driver who has taken nothing is not a row worth reading, and listing them all turns a
            // fleet of forty into a wall nobody scans.
            .filter((d) => d.claimed > 0)
            .sort((a, b) => b.claimed - a.claimed || a.driver.localeCompare(b.driver)),
        };
      })
      // Busiest first. NOT ranked by performance — this is a work list, and ordering people by how well
      // they did is the league table §6 refuses.
      .sort((a, b) => b.moves.claimed - a.moves.claimed || a.name.localeCompare(b.name));

    return { items, measured: MOBILISATION_MEASURED };
  }

  // --- operator control tower (↔ M7/SSE light) — operator only ---

  @Roles('operator')
  @Get('dashboard')
  dashboard(@Actor() actor?: IntrospectionResult, @Req() req?: { header(name: string): string | undefined }) {
    return this.monitor.dashboard(readerScope(actor, req));
  }

  @Roles('operator')
  @Get('flags')
  flags() {
    return this.monitor.flags();
  }

  /**
   * The disputes waiting on a decision, oldest first — the case somebody has waited longest for is the
   * one that most needs an answer.
   *
   * Everything an adjudicator needs is on the parcel already: the merchant's photo of the contents at
   * mint, the drop-off photo, the delivery photo, and the claimant's photo of the problem, all held on
   * a dispute-evidence clock so none of it is swept while the case is open.
   */
  @Roles('operator')
  @Get('disputes')
  disputes() {
    return {
      disputes: this.parcels.openDisputes().map((p) => ({
        parcelId: p.parcelId,
        raisedAt: p.dispute?.raisedAt,
        origin: p.dispute?.origin ?? (p.buyerDisputeReason ? 'buyer' : 'counter'),
        reason: p.dispute?.reason ?? p.buyerDisputeReason ?? p.disputeReason,
        vendorId: p.vendorId,
        // What the shipment was sold for. NOT what the goods were worth, and never a cap — it is the
        // first money figure an adjudicator's eye lands on, so the screen has to label it as not one.
        shipmentCost: p.shipmentCost,
        currency: p.currency,
        // WHAT AN AWARD IS ACTUALLY CHECKED AGAINST, computed here so the queue and the refusal cannot
        // disagree. It was missing entirely: the screen read a `coverLimit` this projection never sent,
        // so every case rendered as "no cover — an award here is a goodwill decision" whether or not the
        // shipment was covered, and the only way to find out was to type an award and be refused.
        ...awardCapOf(p),
        // 2026-12-14 — one list, read by this row and by the dispute's own door (GET sbg/disputes/:parcelId/evidence/:mediaId).
        evidence: ParcelService.disputeEvidenceOf(p),
      })),
    };
  }

  /**
   * Decide one. Upheld, partly upheld, or rejected — and every one of them carries a note, because a
   * person whose goods arrived broken is owed an explanation even when they are not owed money.
   *
   * An upheld award is paid to whoever CONTRACTED with the sister: the store for a merchant order, or a
   * recorded off-platform payable for a walk-up sender who paid cash and has no account here.
   */
  @Roles('operator')
  @Post('disputes/:parcelId/resolve')
  resolveDispute(@Param('parcelId') parcelId: string, @Body() dto: ResolveDisputeDto, @Actor() actor: IntrospectionResult) {
    // WHO DECIDED is the member of staff signed in, by the name on their sign-in. It was whatever the request said,
    // and "ops" when it said nothing: a decision that pays out of the network's books, signed by anybody.
    return this.parcels.resolveDispute(parcelId, { ...dto, by: auditActor(actor, dto.by) });
  }

  /** PUDO coverage heatmap — points + density + open/closed counts (feeds journey-leg planning). */
  @Roles('operator')
  @Get('heatmap')
  heatmap(@Actor() actor?: IntrospectionResult, @Req() req?: { header(name: string): string | undefined }) {
    return this.monitor.heatmap(readerScope(actor, req));
  }

  // --- routing: first-mile node + leg computation ---

  /** Assign a first-mile node: nearest open PUDO with free shelf capacity. No app asks this; network staff may. */
  @Roles('operator')
  @Post('routing/assign-node')
  assignNode(@Body() dto: AssignNodeDto) {
    return this.routing.assignFirstMileNode(dto);
  }

  /** Plan the journey: commit a first-mile node (given or assigned) and compute the legs + ETA. No app asks this; network staff may. */
  @Roles('operator')
  @Post('routing/plan-journey')
  planJourney(@Body() dto: PlanJourneyDto) {
    return this.routing.planJourney(dto);
  }

  /** Network revenue / float / ledger — operator only. A field token must never read this. */
  @Roles('operator')
  @Get('finance')
  finance(@Actor() actor?: IntrospectionResult, @Req() req?: { header(name: string): string | undefined }) {
    return this.monitor.finance(readerScope(actor, req));
  }

  // --- S34b: freight market pulse (dynamic pricing insight + operator surge overrides) ---

  /** The market-pulse watchtower — per-zone supply/demand + the applied surge factor, hottest first. */
  @Roles('operator')
  @Get('market-pulse')
  marketPulse() {
    return this.market.insight();
  }

  /** Force a recompute of the whole-map pulse now (it also recomputes on a 2-min timer). */
  @Roles('operator')
  @Post('market-pulse/recompute')
  recomputeMarketPulse() {
    return { cells: this.market.recompute() };
  }

  /** Set an operator surge override for a zone — a cell key, or a lat/lng the server buckets into one. */
  @Roles('operator')
  @Post('market/surge-rules')
  setSurgeRule(@Body() dto: SurgeRuleDto, @Actor() actor: IntrospectionResult) {
    const cell = dto.cell ?? (dto.location ? this.market.cellFor(dto.location) : undefined);
    if (!cell) throw refused('FIELD_REQUIRED', said('refuse.controller.provideACellKeyOrA'));
    return this.market.setSurgeRule({ cell, factor: dto.factor, reason: dto.reason, by: auditActor(actor, dto.by), expiresAt: dto.expiresAt });
  }

  /** Lift an operator surge override from a zone. */
  @Roles('operator')
  @Delete('market/surge-rules/:cell')
  clearSurgeRule(@Param('cell') cell: string) {
    return this.market.clearSurgeRule(cell);
  }

  // --- MDP hubs + tote-bag sorting (multi-hop) ---

  /** Register an MDP sort hub covering one or more zones. Network staff (and the seeder): it took any valid token. */
  @Roles('operator')
  @Post('mdps')
  registerMdp(@Body() dto: RegisterMdpDto, @Actor() actor: IntrospectionResult) {
    // Staff who register a hub themselves have vetted it, and are named as the one who did.
    return this.mdps.register(dto, { approvedBy: auditActor(actor) });
  }

  /** Every hub: where it is and what it charges. The hub itself and network staff also read its number and its bag count; staff, how many wall screens it has paired (the number only). */
  @SignedIn()
  @Get('mdps')
  @AtTheCounter()
  @ApiQuery({ name: 'view', required: false, description: 'Staff: `light` gives each hub’s name, country and zones only.' })
  @ApiQuery({ name: 'state', required: false, description: 'Staff: only the hubs in this state (working, down, full).' })
  @ApiQuery({ name: 'mdpId', required: false, description: 'Only the hub with exactly this id — never another whose id begins the same (a notice opening one hub’s card).' })
  listMdps(@Actor() actor: IntrospectionResult, @Query('view') view?: string, @Query('state') state?: string, @Query('mdpId') mdpId?: string) {
    // 2026-11-30 — THE LIGHT LIST, for staff: what a pick of zones needs of EVERY hub. The floor, the bags, the fees and
    // the tools are for the rows of a page (asked with q, limit and offset).
    if (actor?.role === 'operator' && view === 'light') return this.mdps.list().map((m) => ({ mdpId: m.mdpId, did: m.did, name: m.name, ...formerlyOf(m), country: this.mdps.countryOf(m), zones: m.zones }));
    // The number to ring, the company a hub contracts with and how many bags stand there went to any sign-in that asked.
    // A hub not yet approved is shown to itself and to staff, and to nobody else: it works for nobody yet.
    // 2026-11-30 — staff may ask for the hubs in ONE state (hub-state.ts); a state nobody knows asks nothing, and anybody
    // else is answered as always.
    const inState = actor?.role === 'operator' && isHubState(state) ? state : undefined;
    const now = Date.now();
    // 2026-12-09 — ONE HUB BY ITS EXACT ID (w2-hub 3): a staff notice opens that hub's card, and a search by words would find every
    // hub whose id begins the same (mdp_ke finding mdp_ke2). Asked for, the list is that hub alone, or nothing — whoever asks.
    const exact = typeof mdpId === 'string' && mdpId.length ? mdpId : undefined;
    const rows = (exact ? this.mdps.list().filter((m) => m.mdpId === exact) : this.mdps.list()).filter((m) => actor?.role === 'operator' || (actor?.did && actor.did === m.did) || this.mdps.isApproved(m)).map((m) => {
      // What it charges is said with the money it charges in: the company's that contracts the hub.
      const currency = this.mdps.currencyOf(m);
      // 2026-11-02 — and what its floor holds against its space: its start screen, and staff's list of hubs ("full — bags wait").
      if (actor?.role === 'operator' || (actor?.did && actor.did === m.did)) {
        // 2026-11-08 — the zone it stands in, on its country's map in force.
        const priceZone = this.zones?.zoneOfHub(m);
        // 2026-11-13 — and what its tools let it take (site-tools.ts): staff read it on the hub's card.
        // 2026-11-30 — for staff, the bags standing here said on the hub's own row (those being filled, and how many are
        // free): the console read EVERY bag of the network to say this of the hubs it showed.
        const here = this.totes.list({ locationId: m.mdpId });
        const space = this.mdps.spaceOf(m, now);
        // 2026-12-09 — and, for staff only, how many wall screens it has paired now: the number, never a screen's name, who paired
        // it, its history or its code (the owner: "just the number"). Staff neither pair nor take off (wall-screen.controller.ts).
        // 2026-12-09 — and, where staff stopped it, the stop with who did it (S3): staff's list only, from its staff history.
        const stopped = actor?.role === 'operator' ? this.mdps.stopOf(m.mdpId) : undefined;
        const bags = actor?.role === 'operator' ? { bags: { filling: here.filter((b) => b.status === 'filling'), free: here.filter((b) => b.status === 'free').length }, state: hubStateOf(this.mdps.isDown(m, now), space), wallScreens: this.wallScreens?.countOf(m.did) ?? 0, ...(stopped ? { stoppedByStaff: stopped } : {}) } : {};
        // 2026-12-08 — the hub's own row without a name of SeeBuyGet staff (hubFor; the staff-names sweep).
        // 2026-12-09 — and the name it was known by within 90 days of a rename, and when it may rename again (hubs as shops).
        return { ...this.hubFor(m, actor), ...formerlyOf(m, now), ...renameStanding(m, now), currency, totes: here.length, ...bags, space, ...(priceZone ? { priceZone } : {}), ...this.glnOf('hub', m.mdpId), passOnFee: this.mdps.passOnFeeOf(m), feeCeiling: this.mdps.feeCeilingOf(m), toolsView: this.mdps.toolsOf(m), level: this.mdps.levelOf(m.mdpId) };
      }
      return { mdpId: m.mdpId, did: m.did, name: m.name, ...formerlyOf(m, now), country: m.country, zones: m.zones, location: m.location, address: m.address, pricePerParcel: m.pricePerParcel, currency, ...this.glnOf('hub', m.mdpId) };
    });
    return inState ? rows.filter((r) => (r as { state?: string }).state === inState) : rows;
  }

  /** Register a fresh laminated tote (QR + human code) into the pool at this MDP. */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/totes')
  // The hub's floor (the ISO 28000 check: "a hub's own people by name"): its people work it, under their own name.
  @AtTheCounter()
  registerTote(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    this.assertMdpActs(id, actor);
    return this.mdps.registerTote(id);
  }

  /** Totes currently at a location. A hub reads the bags standing at it; the whole pool (no location) is read by network staff. */
  @Roles('mdp', 'operator')
  @Get('totes')
  // The hub's floor (the ISO 28000 check: "a hub's own people by name"): its people work it, under their own name.
  @AtTheCounter()
  listTotes(@Actor() actor: IntrospectionResult, @Query('location') location?: string, @Query('status') status?: string) {
    // Any sign-in could read every bag on the network, with what is in each.
    if (actor?.role !== 'operator') {
      if (!location) throw refused('FORBIDDEN', said('refuse.controller.nameYourOwnHubTheWhole'));
      this.assertMdpActs(location, actor);
    }
    return this.totes.list({ locationId: location, status: status as never });
  }

  @Roles('agent', 'mdp', 'driver', 'operator')
  @Get('totes/:code')
  @AtTheCounter()
  getTote(@Param('code') code: string) {
    const tote = this.totes.requireByCode(code);
    // 2026-11-24 — the country it left, for a hub to know before receiving it whether it is handed over by name (slice 4).
    const origin = this.mdps.originOf(tote);
    return origin ? { ...tote, fromCountry: origin.country } : tote;
  }

  /**
   * 2026-11-09 — A BAG'S TAG, to print and laminate: our QR and its code, and its GRAI as GS1 writes it and as a GS1-128
   * barcode once SeeBuyGet's prefix is on the server — given here if the bag has none yet, and kept. For the page and for
   * a thermal printer. The trades that handle bags, and staff, as the bag itself is read.
   */
  @Roles('agent', 'mdp')
  @Get('totes/:code/tag')
  @AtTheCounter()
  @Header('Cache-Control', 'no-store') // 2026-12-04 — never kept on a device (the review of 12-04), as the vehicle's sticker
  bagTag(@Param('code') code: string, @Actor() actor: IntrospectionResult): BagTagView {
    // 2026-12-03 — its QR code carries the bag's secret and the check code is printed under it: printed where it stands, by
    // the hub or shop holding it — not by staff, and not by a shop the bag is not at (the owner: "build a to e").
    return this.tagOf(this.bagHeldBy(code, actor));
  }

  /**
   * 2026-12-09 — A HUB'S BAG TAGS IN ONE READ (weakness A2): the Print screen read each chosen tag one after the other. The tags of
   * the bags asked for (`codes`, comma-separated, at most BAG_TAGS_AT_ONCE) that stand at this hub, drawn as the one read draws
   * them; a code asked for that does not stand here is named in `notHere` and nothing of it is given. Read by the hub's own
   * sign-in and its people; never by staff, who do not print a bag's tag.
   */
  @Roles('mdp')
  @Get('mdps/:id/bag-tags')
  @AtTheCounter()
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'codes', required: true, description: 'The bags’ codes, comma-separated; at most 200.' })
  hubBagTags(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Query('codes') codes?: string): BagTagsView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'mdp' || !actor.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.controller.onlyTheHubCanDoThis'));
    const asked = [...new Set(String(codes ?? '').split(',').map((c) => c.trim()).filter(Boolean))];
    if (!asked.length) throw refused('FIELD_REQUIRED', said('refuse.bagTags.none'), { field: 'codes' });
    if (asked.length > BAG_TAGS_AT_ONCE) throw refused('VALIDATION_FAILED', said('refuse.bagTags.tooMany', { most: BAG_TAGS_AT_ONCE }), { field: 'codes' });
    const items: BagTagView[] = [];
    const notHere: string[] = [];
    for (const code of asked) {
      const found = this.totes.byCodeMaybe(code);
      if (!found || found.locationId !== hub.mdpId) {
        notHere.push(code);
        continue;
      }
      items.push(this.tagOf(found));
    }
    return { items, notHere };
  }

  /** A bag's tag as printed: its QR and check code, its GRAI once SeeBuyGet's prefix is set (given here, and kept). */
  private tagOf(bag: Tote): BagTagView {
    let tote = bag;
    const grai = tote.grai ?? this.ourGlns?.graiForBag(tote.code);
    if (grai && !tote.grai) tote = this.totes.giveGrai(tote.toteId, grai);
    const input = { code: tote.code, ...(tote.grai ? { grai: tote.grai } : {}), ...this.totes.sticker(tote) };
    return { ...input, svg: bagTagSvg(input), zpl: bagTagZpl(input) };
  }

  /**
   * 2026-12-03 — A BAG'S QR CODE AND CHECK CODE, for the screen of the shop or hub it stands at (a shop shows its bag on the
   * screen for the driver to scan): who holds the bag holds its tag. A store's or a business's dock has them in its own bag
   * list. Staff are not given them, nor a driver who has not taken the bag: a driver shows the bag is in front of them by
   * scanning it.
   *
   * 2026-12-04 — and THE DRIVER CARRYING IT (the review of 12-04): a bag a shop or a dock made has no printed tag unless the
   * shop printed it or wrote it on the bag, and once on the vehicle nobody could show its QR code — the hub it was dropped at
   * and the shop it was for could not receive it. The driver shows it on their phone at the hand-over, as they show their
   * badge; the counter still reads the seal and photographs the bag.
   */
  @Roles('agent', 'mdp', 'driver')
  @Get('totes/:code/sticker')
  @AtTheCounter()
  @Header('Cache-Control', 'no-store') // 2026-12-04 — never kept on a device (the review of 12-04)
  bagSticker(@Param('code') code: string, @Actor() actor: IntrospectionResult): BagStickerView {
    const tote = this.bagHeldBy(code, actor, { carried: true });
    // 2026-12-04 — THE CODE ON A SCREEN CHANGES EVERY 30 SECONDS (the owner: "I love the idea of point 1 and 2"): a photo of
    // it is dead within a minute, so it counts wherever the driver's phone is; the printed tag (totes/:code/tag) does not
    // change, and counts for a driver only at the bag. The screen asks again at `changesAt`.
    return { code: tote.code, ...this.totes.liveSticker(tote), typingClosed: this.totes.typingClosed(tote) };
  }

  /**
   * A new tag for a bag at a hub or a shop: the one printed before stops working (lost, worn or photographed), and the new
   * one is printed there to go over it. 2026-12-04 — the shop too (the review of 12-04): its notice said to ask the hub, and
   * a hub may renew only a bag standing at it.
   */
  @Roles('agent', 'mdp')
  @Post('totes/:code/sticker/renew')
  @AtTheCounter()
  renewBagSticker(@Param('code') code: string, @Actor() actor: IntrospectionResult): BagStickerView {
    const tote = this.bagHeldBy(code, actor);
    this.totes.renewSticker(tote);
    // 2026-12-04 — answered as the screen shows it: its live code, made from the new tag's key (the old ones die with it).
    return { code: tote.code, ...this.totes.liveSticker(tote), typingClosed: false };
  }

  /**
   * 2026-12-03 — the bag, where the one asking holds it: the shop it stands at, or the hub (by the hub's sign-in).
   * 2026-12-04 — `carried`: or the driver whose vehicle it is on (`bus:<badge>`, carried by them), for its QR code alone.
   */
  private bagHeldBy(code: string, actor: IntrospectionResult, how: { carried?: boolean } = {}): Tote {
    const tote = this.totes.requireByCode(code);
    const did = actor?.did;
    const here = Boolean(did) && (actor?.role === 'agent' ? tote.locationId === did : actor?.role === 'mdp' ? this.mdps.find(tote.locationId)?.did === did : false);
    const carrying = Boolean(how.carried && did) && actor?.role === 'driver' && tote.locationId.startsWith('bus:') && tote.carriedBy === did;
    if (!here && !carrying) throw refused('FORBIDDEN', said('refuse.sticker.notWhereTheBagIs', { code: tote.code }));
    return tote;
  }

  /** 2026-12-03 — what came with a bag's number to show it is in front of the phone: its QR code as scanned (or in the number itself), or the check code. */
  private bagProofOf(code: string, qr: string | undefined, check: string | undefined): StickerProofInput {
    const inCode = stickerParts(code).secret ? code : undefined;
    return { ...(qr?.trim() || inCode ? { qr: qr?.trim() || inCode } : {}), ...(check?.trim() ? { check } : {}) };
  }

  /**
   * Link a free bag to a single next destination so it can start taking parcels.
   *
   * THE BAG ROUTES are for the trades that handle bags — a shop, a hub, and for loading a driver — and network
   * staff. The code printed on the bag is what the one holding it has; but a store, a business, a fleet's office or
   * somebody sending a parcel never holds one, and these took any valid token.
   */
  @Roles('agent', 'mdp', 'operator')
  @Post('totes/:code/assign')
  @AtTheCounter()
  assignTote(@Param('code') code: string, @Body() dto: AssignToteDto, @Actor() actor?: IntrospectionResult) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    return this.mdps.assignTote(code, dto.destinationNodeId, dto.destinationLabel);
  }

  /** Drop a parcel into a bag (capacity-checked) — connects bag ↔ parcel. */
  @Roles('agent', 'mdp', 'operator')
  @Post('totes/:code/fill')
  @AtTheCounter()
  @ApiHeader({ name: 'sbg-queued-at', required: false, description: 'Sent by the app’s outbox with a step made where there was no signal: when it was made. Done already, it is recorded — never refused for going another way than the parcel’s plan.' })
  fillTote(@Param('code') code: string, @Body() dto: FillToteDto, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    return this.mdps.fillTote(code, dto.parcelId, dto.observedAt, offPlanSaid(dto, queuedAtOf(req)), actor?.did);
  }

  /**
   * Scan the bag onto a bus — one scan moves the whole tote + every parcel to On_Bus.
   *
   * A shop or hub scans the pass on the driver's own phone (badgeShown). A driver loading it themselves loads it onto
   * their OWN badge: it took any badge from a driver's sign-in, so one driver could put a bag on another's name.
   */
  @Roles('agent', 'mdp', 'driver', 'operator')
  @Post('totes/:code/load')
  @AtTheCounter()
  @UseGuards(RateLimitGuard)
  @RateLimit(240, 15 * 60)
  loadBag(@Param('code') code: string, @Body() dto: LoadBagDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    if (actor?.role === 'driver') {
      const own = actor.did ? this.drivers.get(actor.did).badgeId : undefined;
      if (!own) throw refused('FORBIDDEN', said('refuse.controller.onlyADriverWithABadge'));
      if (dto.driverBadgeId && dto.driverBadgeId.trim().toUpperCase() !== own) throw refused('FORBIDDEN', said('refuse.controller.aDriverTakesABagOnto'));
      // 2026-12-04 — onto a vehicle on a shift: a driver with none loaded it onto nothing, past every check of the vehicle
      // (the review of 12-04). Said as it is: not on shift, or what keeps them off the road (the second review of 12-04).
      // 2026-12-07 — on a shift and kept off the road is DRIVER_OFF_ROAD, which every app shows in the server's words — never
      // NOT_COUPLED, which an app may say as "You are not on shift" to a driver who is. A bag they claimed before staff stopped
      // their fleet is theirs to load still (W5).
      const claimedByThem = this.totes.byCodeMaybe(stickerParts(code).code)?.claimedBy === actor.did;
      if (this.fleet.activeForDriver(actor.did!)) this.fleet.assertTakesNew(actor.did!, 'driver', Date.now(), claimedByThem);
      if (!this.fleet.resolveBadge(own)) throw refused('NOT_COUPLED', this.fleet.cannotLoadSaid(actor.did!, 'driver'));
      // 2026-12-03 — and the bag's tag in front of their phone: its QR code scanned, or its number typed with the check code.
      return this.mdps.loadBag(stickerParts(code).code, own, dto.observedAt, { driverDid: actor.did!, name: actor.actorName || this.drivers.get(actor.did!).displayName, reading: dto.take, ...phoneAtHandover(actor, dto.position), proof: this.bagProofOf(code, dto.bagQr, dto.bagCheck) });
    }
    if (!dto.driverBadgeId?.trim()) throw refused('FIELD_REQUIRED', said('refuse.controller.scanTheBadgeOnTheDriver'));
    const bag = this.assertBagAtCounter(code, actor);
    // 2026-12-04 — a bag another driver claimed is refused before the pass is tried (the second review of 12-04): read without
    // trying it, so no wrong code is counted against a driver for a load that could not have gone onto them.
    if (bag.claimedBy && this.fleet.passHolder(dto.driverBadgeId) !== bag.claimedBy) throw refused('BAG_RESERVED', said('refuse.mdp.bagReserved', { code: bag.code }));
    const driverBadgeId = this.fleet.badgeShown(dto.driverBadgeId, this.counterSeen(actor));
    // 2026-12-04 — ONTO A DRIVER WHO IS THERE TO TAKE IT (the review of 12-04): a driver of ours on a shift, by their pass, or
    // a bus driver on staff's corridor list. A made-up badge, a suspended driver or one not on shift took the bag onto nobody,
    // past every check of the vehicle, and paid nobody — where the parcel hand-over at the same counter refused it. A driver
    // of ours is said as not on shift, or as not able to take a load now — never why (the second review of 12-04).
    if (!this.fleet.resolveBadge(driverBadgeId) && !this.corridors.driverByBadge(driverBadgeId)) {
      const ours = this.drivers.byBadge(driverBadgeId);
      throw refused('INVALID_INPUT', ours ? this.fleet.cannotLoadSaid(ours.did, 'counter') : said('refuse.parcel.unknownDriverBadgeNotARegistered'), { field: 'driverBadgeId' });
    }
    return this.mdps.loadBag(code, driverBadgeId, dto.observedAt);
  }

  /**
   * 2026-12-03 — the shop or hub a request comes from, by account and by name: a notice that five wrong codes were typed
   * says where (the owner: "I agree on all the weaknesses"). 2026-12-04 — staff in the console acting for a counter are
   * said as SeeBuyGet staff, not "a counter" or "someone", which sent a driver's office to question shops that had nothing
   * to do with it (the review of 12-04); their wrong pass codes count against their own day as a counter's do. A staff
   * token carries no did: the person is the key that signs them out (the shared key's sub, for the key itself).
   */
  private counterSeen(actor: IntrospectionResult): { did: string; name?: string; staff?: boolean; by?: string } | undefined {
    if (actor?.role === 'operator') {
      const person = actor.revocationKey ?? actor.did ?? actor.sub;
      return person ? { did: person, staff: true } : undefined;
    }
    if (!actor?.did) return undefined;
    const name = actor.role === 'mdp' ? this.mdps.byDid(actor.did)?.name : this.agents.find(actor.did)?.shopName;
    // 2026-12-04 — one of the place's people is counted as themselves (the owner: "go ahead with your suggestions").
    const by = staffKeyOf(actor);
    return { did: actor.did, ...(name ? { name } : {}), ...(by ? { by } : {}) };
  }

  /**
   * 2026-12-03 — A SHOP OR HUB LOADS ONLY A BAG STANDING AT ITS OWN COUNTER (the owner: "improve as recommended"). Any bag's
   * number went: a counter could put a bag standing at another shop onto a driver whose pass it scanned, and the bag's record
   * said it left from there. Staff may load any (their console acts for a counter that cannot).
   */
  private assertBagAtCounter(code: string, actor: IntrospectionResult): Tote {
    const bag = this.totes.requireByCode(code);
    if (actor?.role === 'operator') return bag;
    const here = actor?.role === 'mdp' ? this.mdps.find(bag.locationId)?.did === actor.did : Boolean(actor?.did) && bag.locationId === actor.did;
    if (!here) throw refused('WRONG_PUDO', said('refuse.controller.bagNotAtYourCounter', { code: bag.code }), { field: 'code' });
    return bag;
  }

  /**
   * 2026-12-09 — STAFF STOP A SHOP (the owner's S3, "build as recommended": the same stop as a fleet's). With why, which the shop
   * reads and drivers and the public do not; by the member of staff's own sign-in on a live server. From then it takes no new parcel
   * in and no new booking names it; its shelf is handed out and collected as before. It stays ACTIVE. Who did it is kept in its staff
   * history, staff's alone (site-stop.ts).
   */
  @Roles('operator')
  @Post('agents/:did/stop')
  stopShop(@Param('did') did: string, @Body() dto: FleetStopDto, @Actor() actor: IntrospectionResult): { did: string; stoppedByStaff?: SiteStop } {
    // When and why, never who (as a fleet's): the name is in the staff history.
    const a = this.agents.stopShop(did, dto.reason, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { did, stoppedByStaff: a.stoppedByStaff };
  }

  /** 2026-12-09 — the way back from a shop's staff stop (S3): with why, and by whom; the shop is told. */
  @Roles('operator')
  @Post('agents/:did/work-again')
  letShopWorkAgain(@Param('did') did: string, @Body() dto: FleetWorkAgainDto, @Actor() actor: IntrospectionResult): { did: string; stopped: false } {
    this.agents.letShopWorkAgain(did, dto.reason, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')), Date.now(), dto.stoppedAt);
    return { did, stopped: false };
  }

  /** 2026-12-09 — every stop and every way back of a shop, newest first, with who did it and why. Staff only (S3). */
  @Roles('operator')
  @Get('agents/:did/staff-history')
  @Header('Cache-Control', 'private, no-store')
  shopStaffHistory(@Param('did') did: string): { did: string; items: SiteStaffStep[] } {
    return { did, items: this.agents.staffHistory(did) };
  }

  /**
   * 2026-12-09 — STAFF STOP A HUB (the owner's S3): with why, by their own sign-in. No new bag is sent to it and no new booking goes
   * through it; the bags offered for it and not yet taken by a driver are placed again. Its floor is sorted and goes out. It stays
   * approved, and it is not "down" (that switch is kept, and is the hub's own). Who did it: its staff history, staff's alone.
   */
  @Roles('operator')
  @Post('mdps/:id/stop')
  stopHub(@Param('id') id: string, @Body() dto: FleetStopDto, @Actor() actor: IntrospectionResult): { mdpId: string; stoppedByStaff?: SiteStop; redirected: string[]; waiting: string[] } {
    const done = this.mdps.stopHub(id, dto.reason, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')));
    return { mdpId: id, stoppedByStaff: done.hub.stoppedByStaff, redirected: done.redirected, waiting: done.waiting };
  }

  /** 2026-12-09 — the way back from a hub's staff stop (S3): with why, and by whom; the hub is told, and the bags held for it go on. */
  @Roles('operator')
  @Post('mdps/:id/work-again')
  letHubWorkAgain(@Param('id') id: string, @Body() dto: FleetWorkAgainDto, @Actor() actor: IntrospectionResult): { mdpId: string; stopped: false } {
    this.mdps.letHubWorkAgain(id, dto.reason, namedStaff(actor, dto.by, said('refuse.siteStop.namedStaff')), Date.now(), dto.stoppedAt);
    return { mdpId: id, stopped: false };
  }

  /** 2026-12-09 — every stop and every way back of a hub, newest first, with who did it and why. Staff only (S3). */
  @Roles('operator')
  @Get('mdps/:id/staff-history')
  @Header('Cache-Control', 'private, no-store')
  hubStaffHistory(@Param('id') id: string): { mdpId: string; items: SiteStaffStep[] } {
    return { mdpId: id, items: this.mdps.staffHistory(id) };
  }

  /**
   * 2026-12-09 — THE HUBS STAFF STOPPED (w-stop 1): each with its stop as staff read it, how many bags wait because of it, and since
   * when it has held one more than a day — what its country's staff who vet places are told of, once for the stop, and what the
   * console's hub list opens at. A count of bags, never which or whose.
   */
  @Roles('operator')
  @Get('hub-stops')
  @Header('Cache-Control', 'private, no-store')
  hubStops(): { items: HubStopRow[] } {
    return { items: this.mdps.hubStops() };
  }

  /**
   * 2026-11-11 — A HUB DOWN (ISO 28000 gap 12): its owner says so from the Hub app — or staff, when it cannot be reached.
   * Nothing is sent to it from then; bags on their way go to another hub serving their zones; the extra leg is the network's.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/down')
  hubDown(@Param('id') id: string, @Body() dto: HubDownDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role !== 'operator') this.assertMdpActs(id, actor);
    // 2026-12-08 — the side is kept with the name (`byRole`); the Hub app says "SeeBuyGet staff" from it, in its reader's language.
    // The English words that stood here as a fallback never ran (auditActor always gives a name) and are gone (P15).
    const by = { name: auditActor(actor, dto.by), role: actor?.role === 'operator' ? ('staff' as const) : ('hub' as const) };
    const done = this.mdps.markDown(id, { reason: dto.reason, note: dto.note, until: dto.until }, by);
    return { mdpId: id, down: this.hubDownFor(done.hub.down, actor), redirected: done.redirected, waiting: done.waiting };
  }

  /** 2026-11-11 — open again: bags are sent to it as before. The hub, or staff. */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/up')
  hubUp(@Param('id') id: string, @Body() dto: HubDownUpDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role !== 'operator') this.assertMdpActs(id, actor);
    const hub = this.mdps.markUp(id, auditActor(actor, dto.by) ?? 'The hub');
    return { mdpId: id, down: hub.down ?? null };
  }

  /**
   * 2026-11-11 — the hub's word on its reopening (the owner: a daily bell to confirm it): a new time, or that it opens at the
   * time it gave (in the last day before it), or — that time past — that it is open now. The hub, or staff on its word.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/down/reopening')
  hubReopening(@Param('id') id: string, @Body() dto: HubReopeningDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role !== 'operator') this.assertMdpActs(id, actor);
    const hub = this.mdps.confirmReopening(id, { until: dto.until }, auditActor(actor, dto.by));
    // 2026-12-08 — a hub down said by staff keeps their name out of the hub's answer (hubDownShown; the staff-names sweep).
    return { mdpId: id, down: this.hubDownFor(hub.down, actor) };
  }

  /** 2026-11-11 — drivers may come for the bags standing in a hub that is down, or no longer. The hub, or staff. */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/down/collect')
  hubCollect(@Param('id') id: string, @Body() dto: HubCollectDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role !== 'operator') this.assertMdpActs(id, actor);
    const by = { name: auditActor(actor, dto.by), role: actor?.role === 'operator' ? ('staff' as const) : ('hub' as const) };
    const hub = this.mdps.setCollectable(id, dto.collectable, by);
    return { mdpId: id, down: this.hubDownFor(hub.down, actor) };
  }

  /** A bus drops a bag at an MDP → scan the bag code, empty it; parcels become unsorted (At_MDP). */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/drop-bag')
  // The hub's floor (the ISO 28000 check: "a hub's own people by name"): its people work it, under their own name.
  @AtTheCounter()
  @UseGuards(RateLimitGuard)
  @RateLimit(240, 15 * 60)
  dropBag(@Param('id') id: string, @Body() dto: DropBagDto, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }) {
    // 2026-12-09 — the owner: "the SeeBuyGet office doesn't receive bags". The hub's own people receive on its floor; a bag staff
    // received before keeps its mark, and the hub reads "SeeBuyGet staff" there (hub-floor-shown.ts).
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.receiveStaff'));
    this.assertMdpActs(id, actor);
    // 2026-12-03 — the bag's tag in front of the hub: its QR code scanned, or its number typed with the check code — asked
    // once the hub may work at all, so a hub not approved yet is told that first.
    this.mdps.working(id);
    const tote = this.totes.requireByCode(dto.code);
    // 2026-12-08 — RECEIVED WITH NO SIGNAL, kept on the hub's phone (hub plan part 2): dated when it was done; a wrong seal holds
    // it at once, and that is answered — not refused, which would stop every step kept behind it — so the phone sets its
    // parcels aside.
    const keptAt = queuedAtOf(req);
    try {
      // 2026-12-04 — asked by dropBag once nothing else refuses the drop (the review of 12-04).
      // 2026-12-09 — staff no longer stand in here (refused above), so nothing is marked as theirs; what they received before keeps
      // its mark (2026-12-08), and the hub's copies of the handover and the check-in leave their name out.
      return this.mdps.dropBag(id, tote.code, dto.receipt, actor?.actorName, Date.now(), { driverBadgeId: dto.driverBadgeId, exceptions: dto.exceptions, by: staffKeyOf(actor) }, () => this.totes.proveHeld(tote, this.bagProofOf(dto.code, dto.bagQr, dto.bagCheck), this.counterSeen(actor)), keptAt);
    } catch (e) {
      if (!keptAt || !(e instanceof GlosError) || e.code !== 'UNIT_HELD') throw e;
      // …and kept apart on the hub's list of moves, so every phone of the hub shows it.
      const moveId = this.mdps.oweHeldBag(id, tote.code, e.said ?? e.message);
      return { mdpId: id, code: tote.code, emptied: [], held: { why: sayWhyFor(req)(e.said ?? e.message) }, moveId };
    }
  }

  /**
   * 2026-12-08 — THE HUB'S SORT TABLE (hub plan part 2; D2): kept on its phone, so it sorts and receives with no signal — its
   * next stops and bays, the bags filling for each, each parcel here or coming with its next stop, the bags coming in. Its
   * people read it, and staff helping it.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/sort-table')
  @AtTheCounter()
  hubSortTable(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubSortTable {
    this.assertMdpActs(id, actor);
    return this.mdps.sortTableOf(id);
  }

  /**
   * 2026-12-08 — THE MOVES OWED ON THE HUB'S FLOOR (hub plan part 2; D2): what the server asked where a parcel sorted or a bag
   * received with no signal went otherwise than it put it — the same on every phone of the hub, oldest first, each `why` in the
   * reader's language. Its people read them, and staff helping it. At most 500.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/moves')
  @AtTheCounter()
  hubMoves(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }): HubMovesView {
    this.assertMdpActs(id, actor);
    const say = sayWhyFor(req);
    const all = this.mdps.movesOf(id);
    const items = all.slice(0, 500).map(({ mdpId: _hub, why, ...move }) => ({ ...move, ...(why !== undefined ? { why: say(why) } : {}) }));
    return { mdpId: id, items, ...(all.length > 500 ? { cut: true } : {}) };
  }

  /**
   * 2026-12-08 — A MOVE MADE, said by one of the hub's people: gone from every phone, and the bag loads. Said again (a phone that
   * kept it with no signal and sent it twice), nothing more. Never staff's: the floor is the hub's own.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/moves/:moveId/done')
  @AtTheCounter()
  hubMoveDone(@Param('id') id: string, @Param('moveId') moveId: string, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.moveDoneStaff'));
    this.assertMdpActs(id, actor);
    this.mdps.moveDone(id, moveId);
    return { mdpId: id, moveId, done: true };
  }

  /**
   * 2026-11-24 — THE BAGS HANDED OVER AT A HUB FROM ANOTHER COUNTRY (corridor compliance, slice 4), newest first: both parties,
   * the seal as it arrived, what was wrong, and the bags that took the parcels on, each on its coded seal. The hub, or staff.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/transfers')
  @AtTheCounter()
  hubTransfers(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    if (actor?.role !== 'operator') this.assertMdpActs(id, actor);
    // 2026-12-08 — the hub reads who of its own people took a bag over; where staff stood in, that staff did (transferShown).
    const all = this.transfers?.forHub(id) ?? [];
    return { transfers: actor?.role === 'operator' ? all : all.map(transferShown) };
  }

  /**
   * 2026-12-08 — THE HUB'S FLOOR IN ONE READ (hub plan part 1): what is waiting to be sorted here, in the order it came (its
   * numbers, all of them), the parcels standing here a page at a time, and the bags here. The Hub app read the hub list, the
   * bags, every parcel at a hub on the network (and kept its own), the arrivals and the hand-overs after every scan.
   * `limit` 1 to 1000 (300 if not said); `after` is the `next` of the page before.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/floor')
  // The hub's floor (the ISO 28000 check: "a hub's own people by name"): its people work it, under their own name.
  @AtTheCounter()
  hubFloor(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Query('limit') limit?: string, @Query('after') after?: string) {
    this.assertMdpActs(id, actor);
    const hub = this.mdps.require(id);
    const cameAt =(p: { scans?: Array<{ status: string; at: string }> }) => [...(p.scans ?? [])].reverse().find((s) => s.status === 'At_MDP')?.at ?? '';
    const here = this.parcels.atHub(id, 'At_MDP').sort((a, b) => cameAt(a).localeCompare(cameAt(b)) || a.parcelId.localeCompare(b.parcelId));
    const size = Math.min(1000, Math.max(1, Math.floor(Number(limit)) || 300));
    const from = after ? here.findIndex((p) => p.parcelId === after) + 1 : 0;
    const page = here.slice(from, from + size);
    return {
      mdpId: id,
      // What waits to be sorted: in no bag yet, and not held under the tamper protocol.
      queue: here.filter((p) => !p.toteId && !p.held).map((p) => p.parcelId),
      total: here.length,
      parcels: page.map((p) => operationalParcelView(p, p.unclaimedAt ? this.parcels.holdingOwed(p) : undefined)),
      ...(from + size < here.length && page.length ? { next: page[page.length - 1].parcelId } : {}),
      // 2026-12-08 — each with the bay it stands in, where the hub named one.
      bags: this.totes.list({ locationId: id }).map((b) => {
        const bay = b.destinationNodeId !== id ? this.mdps.bayOf(hub, b.destinationNodeId) : undefined;
        return bay ? { ...b, bay } : b;
      }),
    };
  }

  /**
   * 2026-12-08 — ITS NEXT STOPS, EACH WITH ITS BAY (hub plan part 1): read by its people on the floor, and by staff helping it.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/bays')
  @AtTheCounter()
  hubBays(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubBaysView {
    this.assertMdpActs(id, actor);
    return this.mdps.baysOf(id);
  }

  /** 2026-12-08 — its owner names the bay for a next stop: the hub's own floor, its own word — not its people's, not staff's. */
  @Roles('mdp', 'operator')
  @Put('mdps/:id/bays')
  setHubBay(@Param('id') id: string, @Body() dto: HubBayDto, @Actor() actor: IntrospectionResult): HubBaysView {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.bayStaff'));
    this.assertMdpActs(id, actor);
    return this.mdps.setBay(id, dto.nextStopId, dto.name);
  }

  /** Sort a parcel at an MDP → returns its next destination + the bag code to drop it in. */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/sort')
  // The hub's floor (the ISO 28000 check: "a hub's own people by name"): its people work it, under their own name.
  @AtTheCounter()
  sortParcel(@Param('id') id: string, @Body() dto: SortParcelDto, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }) {
    // 2026-12-09 — a sort checks a received bag in, parcel by parcel: the hub's own people do it, as they receive the bag.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.sortStaff'));
    this.assertMdpActs(id, actor);
    // 2026-12-08 — sorted with no signal from the phone's kept table (hub plan part 2; D2): checked now, a move asked where the
    // server would put it elsewhere, never refused for the parcel (MdpService.sortKept).
    if (dto.kept) return this.mdps.sortKept(id, dto.parcelId, { ...(dto.kept.bag ? { bag: dto.kept.bag } : {}) }, sayWhyFor(req), Date.now(), floorHandOf(actor));
    // 2026-12-08 — confirmed by the bag it went in, where the hub confirms each sort (hub plan part 4, D5).
    return this.mdps.sortParcel(id, dto.parcelId, Date.now(), undefined, dto.put, floorHandOf(actor));
  }

  // --- fleet managers (the operator who owns the fleet — own onboarding + requirements) ---

  /** Register a fleet manager (eligibility: business reg + transport-operator licence + tax ID + depot). Network staff: it took any valid token. */
  @Roles('operator')
  @Post('fleet/managers')
  registerManager(@Body() dto: RegisterFleetManagerDto) {
    refuseUnlikelyIdNumber(dto.ownerNationalId, { field: 'ownerNationalId' });
    const manager = this.managers.register(dto);
    // S20: link the fleet operator to their person identity by phone (a manager can also send/drive).
    this.persons.tryAttachRole(manager.contactPhone, 'fleet_manager', manager.did, manager.did);
    return manager;
  }

  /**
   * The fleets on the network. Scoped, because the raw record carries the console credential.
   *
   * Left unrestricted, this returned every fleet's `loginCode` to any authenticated caller — and the
   * login code is the whole of the fleet console's authentication, so reading this list was signing in
   * as anybody. An operator sees everything; a fleet sees itself; everyone else gets the name and status
   * and nothing that could be used against the company.
   */
  @SignedIn()
  @Get('fleet/managers')
  listManagers(@Actor() actor: IntrospectionResult) {
    const rows = this.managers.listScoped(this.officeOf(actor), actor?.role === 'operator', this.fleetKinds);
    // Staff read how each fleet's own system stands, counted (round 11); they send nothing in its name.
    const hooks = this.fleetHooks;
    return actor?.role === 'operator' && hooks ? rows.map((m) => (m.did ? { ...m, system: hooks.counts(m.did) } : m)) : rows;
  }

  /**
   * The fleet whose OFFICE is calling (staff: the one they name, or none). Never a driver's fleet: a fleet driver's
   * token names the fleet as its tenant too, and read as "the fleet itself" it was handed the fleet's whole record —
   * its papers, its depot, the number to ring — and every vehicle's documents and dashboard sticker.
   */
  private officeOf(actor: IntrospectionResult | undefined, named?: string): string | undefined {
    return actor?.role === 'operator' || actor?.role === 'fleet_manager' ? actingTenant(actor, named) : undefined;
  }

  /**
   * Fleet console, step one: WHICH FLEET. Names the company, and hands back nothing else.
   *
   * The code used to be the whole sign-in. One shared secret per company is a poor fit for a company
   * running twenty managers across as many depots: no record of who did what, no way to cut off one
   * leaver without re-issuing to everybody, and a code that is permanent access to whoever once saw it.
   * It selects the tenant now; the person proves who they are in step two.
   *
   * LIMITED, because it answers a guess with a company's name: twenty tries a quarter of an hour from one caller is
   * plenty for a manager who mistyped and no use for walking the code space. The code admits nobody any more — a
   * fleet takes drivers on by offering them a place — but a free "is this a fleet?" is still nobody's to hand out.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('fleet/managers/login')
  managerLookup(@Body() dto: ManagerLoginDto) {
    const m = this.managers.lookup(dto.code);
    // S20: resolve this fleet to the registered operator's person (idempotent with registration), so a
    // company signing in for the first time has somebody who can complete step two.
    // 2026-12-23 — never by a number no code went to: its sign-up made the person who signed it up its manager already.
    if (!m.contactPhoneAsTold) this.persons.tryAttachRole(m.contactPhone, 'fleet_manager', m.did, m.did);
    return { did: m.did, companyName: m.companyName, status: m.status };
  }

  /**
   * Fleet console, step two: WHICH PERSON — and the only step that mints anything.
   *
   * Checked against the identity spine, which already counts wrong PINs and locks out; the fleet code
   * never had either. The person must actually hold a fleet_manager role for THIS company, so knowing a
   * company code and holding some unrelated account is not a way in.
   *
   * The token still carries the manager DID as both did and tenant, so every fleet-scoped read behaves
   * exactly as before. Recording WHICH PERSON acted needs a claim the actor token does not have yet —
   * the response names them so the console can say who is signed in, and the audit trail does not.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60) // each PIN locks after five; this stops one caller spreading guesses across many phones
  @Post('fleet/managers/session')
  managerSession(@Body() dto: ManagerSessionDto) {
    const m = dto.code ? this.managers.login(dto.code) : this.managers.requireSignInByDid(dto.did);
    // The PIN — or, 2026-11-02, the ticket a fingerprint or face on this device was just checked for, taken in its place; or,
    // 2026-12-23, the email address and its password.
    const { person } = this.persons.signIn(dto);
    const holds = person.roles.some((r) => r.role === 'fleet_manager' && r.entityDid === m.did && r.status === 'active');
    // Not FORBIDDEN: telling somebody "right PIN, wrong company" confirms both the account and the code.
    if (!holds) throw refused('AUTH_FAILED', said('refuse.controller.thatAccountCannotManageThisFleet'));
    // Carries the PERSON: every manager of this fleet shares its DID, and a PIN change must end only this person's sessions.
    // And their NAME, where they have given one: a plan accepted, a contract recorded, a load put on a driver are
    // then signed by the person, not by the company every manager of it shares.
    const view = this.persons.view(person);
    const name = (view as { displayName?: string }).displayName?.trim();
    // 2026-12-26 — on a computer connected from the phone, the session is that computer's: disconnected, it ends.
    const computer = this.persons.computerHere(person.personDid, dto.device);
    const on = computer ? { computer } : {};
    const token = this.auth.mintActorToken({ role: 'fleet_manager', did: m.did, tenant: m.did, revocationKey: person.personDid, personDid: person.personDid, ...(name ? { actorName: name } : {}), ...on });
    // 2026-12-09 — the first time only: from now a code staff replace is read in the app, not handed out (gap 1).
    this.managers.noteOfficeSignedIn(m.did);
    // Always the fleet's own office signing in: its record without the names of the staff who checked it (fleet-shown.ts).
    return { ...fleetShown(m), person: view, token };
  }

  /** Every fleet as the staff who set fleets up read them: where each stands in being set up, and what is next. */
  @Roles('operator')
  @Get('fleet/managers/setting-up')
  fleetsSettingUp(@Actor() actor: IntrospectionResult): { items: FleetSetupRow[] } {
    // 2026-12-29 — and, until it may work, which business invited it: a contract waits for our check (carrier-invite.service.ts).
    return {
      items: this.managers.settingUp(this.reader(actor)).map((m) => {
        const by = m.status === 'ACTIVE' || m.status === 'SUSPENDED' ? [] : (this.carrierInvites?.invitersOf(m.did) ?? []);
        return by.length ? { ...m, invitedBy: by } : m;
      }),
    };
  }

  /** Managers awaiting a KYC decision (the GLOS operator review queue). */
  @Roles('operator')
  @Get('fleet/managers/kyc-queue')
  managerKycQueue() {
    return this.managers.kycQueue();
  }

  /** One fleet — whole for the fleet itself and network staff, the outside view for anybody else. */
  @SignedIn()
  @Get('fleet/managers/:did')
  getManager(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    return this.managers.viewFor(this.managers.get(did), this.officeOf(actor), actor?.role === 'operator', this.fleetKinds);
  }

  /** 2026-12-09 — the kinds of vehicle a fleet runs, for its public card (F6): each vehicle on its list, retired ones left out. */
  private readonly fleetKinds = (did: string): string[] =>
    this.vehicles
      .list({ managerDid: did })
      .filter((v) => v.status !== 'RETIRED')
      .map((v) => v.vehicleClass);

  /**
   * Forgot the fleet code? Phone + PIN name the fleets this person manages, so they can choose one. Mints nothing:
   * the session is still granted by `fleet/managers/session`, which checks the PIN and the role again.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('fleet/managers/mine')
  managerChoices(@Body() dto: ManagerChoicesDto) {
    const { person, unlocked } = this.persons.signIn(dto);
    const fleets = person.roles
      .filter((r) => r.role === 'fleet_manager' && r.status === 'active')
      .flatMap((r) => {
        try {
          const m = this.managers.get(r.entityDid);
          // 2026-12-30 — one that is not open yet: whether its papers came back or are still to come, and what its examples are in.
          return [{ did: m.did, companyName: m.companyName, status: m.status, ...(m.status === 'ACTIVE' ? {} : { ...(m.status === 'DRAFT' && m.signedUpAt ? { papers: m.kycRejection ? 'sent_back' : 'to_come' } : {}), ...countryAndMoney(m.jurisdiction) }) }];
        } catch {
          return [];
        }
      });
    // 2026-11-02 — opened by a fingerprint or face, this door spent the ticket and minted nothing: the sign-in that comes
    // next (fleet/managers/session) is handed a fresh one, bound the same, running out when the first did.
    return { fleets, ...(unlocked ? { unlock: this.persons.relayUnlock(unlocked) } : {}) };
  }

  /* ------------------------------------------------ FP1: what the fleet has earned, and where it is -- */

  /**
   * The fleet's own earnings register: every haul its drivers carried, searchable and paged, with the driver as a
   * column. A fleet is paid as ONE supplier for all of them (the payable is keyed to the fleet, never to the
   * driver — see DriverService.payeeOf), so this is the list that payday is reconciled against.
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/earnings')
  fleetEarnings(@Param('did') did: string, @Query() query: FleetEarningsQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetSelf(did, actor);
    return this.dispatch.fleetJobsPage(did, this.anyDriverName, query);
  }

  /**
   * Totals for the filter, by driver and by month — and, apart from them, the MONEY: what the network has booked
   * as owed to this fleet, what is on its way, and what a rail confirmed leaving. Three different facts that one
   * screen used to blur into "paid".
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/earnings/summary')
  fleetEarningsSummary(@Param('did') did: string, @Query() query: FleetEarningsQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetSelf(did, actor);
    const m = this.managers.get(did);
    const entityId = this.managers.entityIdOrNone(m);
    const currency = entityId ? this.entities.get(entityId).currency : undefined;
    // Owed = the sister's payable to this fleet, still standing. Null where no sister pays this fleet at all:
    // its jobs settle between the parties, and "0 owed" would be a false comfort.
    const owed = entityId ? Math.round(-this.books.balance(entityId, ACCOUNT_CODES.PAYABLE_PROVIDER, currency, did) * 100) / 100 : null;
    return {
      ...this.dispatch.fleetEarningsSummary(did, this.anyDriverName, query),
      settlement: { payeeDid: did, owed, ...this.payouts.forPayee(did), ...(currency ? { currency } : {}) },
    };
  }

  /**
   * 2026-12-22 — EVERY PAYMENT TO THIS FLEET (money slice 2; payee-payouts.ts): what SeeBuyGet paid it as one supplier for all its
   * drivers, newest first, a page at a time, each with its state, the number it went to and its reference: the list its payday is
   * reconciled against, behind "Paid" on its earnings. The fleet's own and staff, as its earnings are.
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/payouts')
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false, description: '1–50; 20 where absent.' })
  fleetPayouts(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Query('offset') offset?: string, @Query('limit') limit?: string): PayeePayoutsView {
    this.assertFleetSelf(did, actor);
    this.managers.get(did); // 404 if unknown
    const { from, size } = payoutsPageOf(offset, limit);
    return payeePayoutsPage(this.payouts, { payeeDid: did }, from, size);
  }

  /** The whole matching set as CSV — the fleet's own statement, for its books. */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/earnings/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="fleet-earnings.csv"')
  fleetEarningsExport(@Param('did') did: string, @Query() query: FleetEarningsQueryDto, @Actor() actor: IntrospectionResult): string {
    this.assertFleetSelf(did, actor);
    return this.dispatch.fleetJobsCsv(did, this.anyDriverName, query);
  }

  /**
   * 2026-12-18 — THE FLEET'S SHIFTS AS A SPREADSHEET FILE (the owner: "1 to 4 it is"; shift-export.ts), beside its earnings: every shift
   * its drivers drove for it that started within the days its office picked (the last month where it picked none) — start, end, how
   * it ended, time on shift, each break, the vehicle, and why bags stayed aboard — with the driver's name. Keeping working-time records
   * is the office's own duty where the law asks; SeeBuyGet deletes its copy of a shift 12 months after it ended (shift-keeping.service.ts).
   * A driver's shifts with another office, or for themselves, are never in it. Staff read it as they read every shift (fleet/assignments).
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/shifts/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="fleet-shifts.csv"')
  fleetShiftsExport(@Param('did') did: string, @Query() query: FleetShiftsQueryDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): string {
    this.assertFleetSelf(did, actor);
    // Its column names and phrases in the language the app asks in (notice-words/*/shift-export.ts); times ISO, columns in one order.
    return this.fleet.shiftsCsvOfFleet(did, query.from, query.to, Date.now(), sayWhyFor(req));
  }

  /**
   * 2026-11-29 — the board's marks said in the language the call asks in (x-sbg-lang, with the country's own words): each blocker that
   * carries its phrase gets its message in that language, English where the app asks in English or not all of it is written.
   * The rows and their fields are otherwise as they were.
   */
  private boardSaidIn<R extends { blockers: BoardBlocker[] }>(rows: R[], req: AskedIn | undefined): R[] {
    return boardSaidIn(rows, (s) => saidFor(req, s));
  }

  /** The fleet itself (its token's tenant), or network staff. Anyone else is told the fleet is not theirs. */
  private assertFleetSelf(did: string, actor: IntrospectionResult): void {
    this.managers.get(did); // 404 if unknown
    if (actor?.role !== 'operator' && !this.isFleetOffice(actor, did)) throw refused('FORBIDDEN', said('refuse.controller.thisFleetIsNotYours'));
  }

  /**
   * 2026-12-09 — WHAT THE FLEET DOES AS A COMPANY, IT DOES ITSELF (the owner: "refuse staff acting for a company"): giving a load or
   * a run to one of its drivers is its office's act, from its own sign-in. Staff read its desk and are refused here by name, before
   * the owner check, so they read why. What they did before keeps its mark, and its readers read "SeeBuyGet staff".
   *
   * 2026-12-09, later — and the rest of what the fleet does as a company, each door with its own reason (`why`): its runs, their
   * loads, truck, status, a claim's answer and waiting let go; its offers to drivers and a driver taken off; its tracking system.
   */
  private assertFleetActsItself(did: string, actor: IntrospectionResult, why: Said = said('refuse.controller.theFleetAssignsItsOwnDrivers')): void {
    this.managers.get(did); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', why);
    this.assertFleetSelf(did, actor);
  }

  /**
   * FP5 — the fleet's dispatch view: who is on a shift, and the market as one of them would see it.
   *
   * The rows are the same board a driver reads (priced against THAT driver's vehicle, every reason it
   * cannot be taken marked), judged from where the driver last reported, or from the depot when the shift
   * has never said where it is — and the response says which, because every distance and price below
   * hangs off that point. The office sees exactly what the driver would, so the two cannot disagree about
   * whether a load can be taken.
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/dispatch')
  fleetDispatch(@Param('did') did: string, @Query() q: FleetDispatchQueryDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertFleetSelf(did, actor);
    const manager = this.managers.get(did);
    const { dids, nameOf } = this.fleetDrivers(did);
    // 2026-12-26 — a country that keeps an office from seeing where its drivers are (live_map): judged from the depot, as before a phone reported.
    const hidden = actor?.role !== 'operator' && this.liveMap && !this.liveMap.onFor(did);
    const drivers = this.fleet
      .list({ status: 'active' })
      .filter((a) => dids.has(a.driverDid))
      .map((a) => {
        const v = this.vehicles.list().find((x) => x.vehicleId === a.vehicleId);
        return {
          did: a.driverDid,
          name: nameOf(a.driverDid),
          vehicleId: a.vehicleId,
          plate: v?.plate ?? a.vehicleId,
          vehicleClass: v?.vehicleClass ?? '',
          truckSubtype: v?.truckSubtype,
          remainingKg: this.dispatch.remainingCapacity(a.driverDid),
          ...(hidden ? {} : { location: a.location, lastLocatedAt: a.lastLocatedAt }),
          // 2026-12-18 — on a break until then (shift-breaks.ts): a load put on them now waits in their bell, rung by nothing, until it ends.
          ...(this.fleet.onBreakUntil(a.driverDid) ? { onBreakUntil: this.fleet.onBreakUntil(a.driverDid) } : {}),
        };
      });
    const chosen = q.driver && dids.has(q.driver) ? drivers.find((d) => d.did === q.driver) : undefined;
    const from = chosen?.location ?? manager.location;
    const rows = chosen ? this.boardSaidIn(this.dispatch.board({ driverDid: chosen.did, from, radiusKm: q.radiusKm, to: 'office' }), req) : [];
    return { drivers, driver: chosen?.did ?? null, from: { ...from, source: chosen?.location ? 'driver' : 'depot' }, rows, total: rows.length };
  }

  /**
   * FP5 — put a load on one of this fleet's drivers. The driver must be the fleet's own and on a shift; the
   * service applies every gate a claim would. The office's name goes on the freight.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/dispatch')
  fleetAssign(@Param('did') did: string, @Body() dto: FleetAssignDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetActsItself(did, actor);
    const driver = this.drivers.get(dto.driverDid);
    if (driver.managerDid !== did) throw refused('FORBIDDEN', said('refuse.controller.driverNotInFleet'));
    const name = actor?.actorName ?? this.managers.get(did).companyName;
    return this.dispatch.assign(dto.freightId, dto.driverDid, { managerDid: did, name });
  }

  /** The fleet's drivers as a set, and their names — the two things every fleet register needs. */
  /**
   * A driver's shop-floor name, whoever they drive for now. The register holds the hauls taken FOR a fleet, and a
   * driver who has since moved still drove them — their name stays on the row rather than turning into an id.
   */
  private readonly anyDriverName = (did: string): string => {
    try {
      return this.drivers.get(did).displayName;
    } catch {
      return did;
    }
  };

  /** Moving a driver between fleets — present in the running app; absent only in specs that build this controller by hand. */
  private mover(): FleetMoveService {
    if (!this.fleetMove) throw refused('INVALID_STATE', said('refuse.controller.movingBetweenFleetsIsNotRunning'));
    return this.fleetMove;
  }

  private fleetDrivers(managerDid: string): { dids: Set<string>; nameOf: (did: string) => string } {
    const drivers = this.drivers.list({ managerDid });
    const names = new Map(drivers.map((d) => [d.did, d.displayName]));
    return { dids: new Set(names.keys()), nameOf: (did) => names.get(did) ?? did };
  }

  /**
   * Issue the fleet a new code — the fleet itself, or network staff. The old code stops working at once.
   *
   * 2026-12-09 — STAFF REPLACE A CODE, BUT NEVER SEE THE NEW ONE (w2-fleet 2; common practice: an administrator may revoke and replace a
   * credential that leaked, and its owner receives the new one). Staff write why, from their own sign-in; they are answered when, not
   * the code, and no staff read carries it from then (FleetManagerService.staffMaySeeCode). The fleet reads it in its own app; its
   * office is told in its bell and by email that SeeBuyGet staff replaced it, why, and the office of its country — never who. Who and
   * why stay in its staff history.
   *
   * 2026-12-09 — BEFORE ANYBODY OF THE FLEET EVER SIGNED IN (the coordinator's gap 1; common practice: a credential replaced by an
   * administrator is delivered to its owner's verified channel, never shown to the administrator): there is no app yet to read it in,
   * so the new code goes to the fleet's first manager — by text to their verified phone where their country is switched on (a text
   * carries only the code), else by email — only to an address the fleet proved or set itself (round 3, `firstFleetCodeAddress`),
   * never one staff typed; with neither, nothing is sent and staff are told so (`codeSentBy: 'none'`): the fleet signs in with its
   * phone and PIN. Staff are answered which way it went (`codeSentBy`), never the code and never the number or the address.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/code/rotate')
  async rotateManagerCode(@Param('did') did: string, @Body() dto: FleetCodeRotateDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetSelf(did, actor);
    const staff = actor?.role === 'operator';
    const office = staff ? this.contacts.officeOf(this.managers.get(did).jurisdiction) : undefined;
    const m = staff
      ? this.managers.rotateCode(did, { by: namedStaff(actor, dto?.by, said('refuse.controller.fleetStopNamed')), reason: dto?.reason, ...(office ? { office } : {}) })
      : this.managers.rotateCode(did);
    const firstTime = staff && !m.officeSignedInAt;
    const sentBy = firstTime ? await this.textFirstFleetCode(m) : undefined;
    // Not texted: emailed only to an address the fleet's own people proved or set — never one staff could have typed (round 3).
    const codeTo = firstTime && !sentBy && m.loginCode && this.mail ? this.firstFleetCodeAddress(m) : undefined;
    const base = {
      company: m.companyName,
      when: m.codeRotatedAt!,
      byStaff: staff,
      ...(staff && dto?.reason?.trim() ? { reason: dto.reason.trim().slice(0, 500) } : {}),
      ...(office ? { office } : {}),
    };
    if (codeTo) void this.mail?.send('fleet-code-issued', { address: codeTo, name: m.companyName, ...inCountry(m.jurisdiction) }, { ...base, code: m.loginCode! });
    // The fleet's contact address hears about it — without the code, which only the Fleet app shows (or the text, or the email above).
    if (m.contactEmail && m.contactEmail !== codeTo) void this.mail?.send('fleet-code-issued', { address: m.contactEmail, name: m.companyName, ...inCountry(m.jurisdiction) }, { ...base, ...(sentBy === 'text' ? { texted: true } : {}) });
    // Never signed in and no way to hand it over: said so — the fleet signs in with its phone and PIN through "Forgot the code".
    const codeSentBy = sentBy ?? (codeTo ? 'email' : firstTime ? 'none' : undefined);
    return staff ? { codeRotatedAt: m.codeRotatedAt, ...(codeSentBy ? { codeSentBy } : {}) } : { loginCode: m.loginCode, codeRotatedAt: m.codeRotatedAt };
  }

  /**
   * 2026-12-09 — the code texted to the fleet's first manager (gap 1): the person its contact number names, who holds this fleet and
   * proved that phone by a code (a PIN is chosen only after one), in a country that is switched on. 'text' when the provider took it;
   * nothing when it may not or could not go — the caller emails it instead.
   */
  /**
   * 2026-12-09 — WHERE A CODE MAY BE EMAILED (the coordinator's must-fix; common practice: a credential goes only to a channel its owner
   * proved or set): the first manager's own email, confirmed by a code on their account; else the fleet's contact address, only where
   * the fleet's own people set it on their sign-up. An address staff typed when they registered the fleet, or one nobody knows who set,
   * is never sent a code.
   */
  private firstFleetCodeAddress(m: FleetManager): string | undefined {
    const phone = m.contactPhone?.trim();
    const person = phone ? this.persons.findByPhone(phone) : undefined;
    const manages = person?.roles.some((r) => r.role === 'fleet_manager' && r.entityDid === m.did && r.status === 'active');
    const proved = person && manages ? this.persons.emailOf(person) : undefined;
    if (proved) return proved;
    return this.managers.contactEmailIsTheFleets(m) ? m.contactEmail!.trim() : undefined;
  }

  private async textFirstFleetCode(m: FleetManager): Promise<'text' | undefined> {
    const phone = m.contactPhone?.trim();
    if (!phone?.startsWith('+') || !m.loginCode || !this.sms) return undefined;
    const person = this.persons.findByPhone(phone);
    const manages = person?.roles.some((r) => r.role === 'fleet_manager' && r.entityDid === m.did && r.status === 'active');
    if (!person?.pinHash || !manages || !this.sms.mayGoTo(phone)) return undefined;
    try {
      await this.sms.sendFleetCode(phone, m.loginCode);
      return 'text';
    } catch {
      return undefined;
    }
  }

  /** Upload business KYC (registration cert, operator licence, owner ID, proof of address) → KYC_PENDING. */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/submit-kyc')
  managerSubmitKyc(@Param('did') did: string, @Body() dto: ManagerKycDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetSelf(did, actor);
    const fleet = this.managers.get(did);
    if (fleet.status !== 'DRAFT') throw refused('INVALID_STATE', said('refuse.controller.managerIsExpectedDraft', { status: codeSaid('fleetManager', fleet.status) }));
    // EACH PAPER IS A PICTURE ITS SENDER UPLOADED, as a shop's are: a name with no file behind it was taken as a paper
    // (the seeder sent four), and whoever approved the fleet was approving pictures nobody could open.
    const staff = actor?.role === 'operator';
    const sender = staff ? auditActor(actor) : actingDid(actor);
    const papers: Array<[string, 'kyc_registration' | 'kyc_licence' | 'kyc_id' | 'kyc_address']> = [
      [dto.businessRegCertRef, 'kyc_registration'],
      [dto.operatorLicenceRef, 'kyc_licence'],
      [dto.ownerIdRef, 'kyc_id'],
      [dto.proofOfAddressRef, 'kyc_address'],
    ];
    for (const [ref, kind] of papers) {
      if (!this.media.adopt(ref, sender, { type: 'fleet', id: did }, kind)) throw refused('PHOTO_REQUIRED', said('refuse.controller.thatPictureCouldNotBeAttached'));
    }
    // A member of staff putting them on record is named, and held to it: somebody else approves (see decideKyc). The office
    // reads the answer without that name (2026-12-07).
    return this.fleetFor(this.managers.submitKyc(did, dto, staff ? staffOf(actor) : undefined), actor);
  }

  /** GLOS operator vetting of a fleet manager — a manager/driver token must never self-approve. */
  @Roles('operator')
  @Post('fleet/managers/:did/kyc-decision')
  managerDecideKyc(@Param('did') did: string, @Body() dto: ManagerKycDecisionDto, @Actor() actor: IntrospectionResult) {
    const who = staffOf(actor, dto.by);
    if (!dto.approve && !dto.reason?.trim()) throw refused('REASON_REQUIRED', said('refuse.controller.aRefusalMustSayWhyWhoever'));
    const m = this.managers.decideKyc(did, dto.approve, who.name, dto.reason, who);
    // A fleet that signed itself up has no app until it is active: the email is where it reads the answer, and the reason.
    this.tellSignedUpFleet(m, dto.approve ? 'approved' : 'refused', dto.approve ? undefined : dto.reason?.trim());
    return m;
  }

  /** Record the refundable operating bond → ACTIVE — operator only (the fleet console recorded its
   * own bond before S3: a self-approval loop wired into shipped UI). */
  @Roles('operator')
  @Post('fleet/managers/:did/bond')
  managerBond(@Param('did') did: string) {
    const m = this.managers.recordBond(did);
    this.tellSignedUpFleet(m, 'active');
    return m;
  }

  /** Each step of a fleet's own sign-up, said to the address it gave. A fleet staff registered hears from staff. */
  private tellSignedUpFleet(m: FleetManager, stage: 'approved' | 'refused' | 'active', reason?: string): void {
    if (!m.signedUpAt || !m.contactEmail) return;
    void this.mail?.send('fleet-signup', { address: m.contactEmail, name: m.companyName, ...inCountry(m.jurisdiction) }, { company: m.companyName, stage, ...(reason ? { reason } : {}), when: new Date().toISOString() });
  }

  /**
   * 2026-12-07 — STAFF STOP A FLEET (W5; it replaced a bare "suspend" that took no reason, named nobody, had no way back and
   * told no one): with why, which its office is shown and its drivers are not; by the member of staff's own sign-in on a live
   * server. From then it takes on nothing new — what it already carries, and what was already ordered of it, is finished — and
   * the office and its drivers are told. Its account is not closed: it signs in, and sees why.
   */
  @Roles('operator')
  @Post('fleet/managers/:did/stop')
  stopFleet(@Param('did') did: string, @Body() dto: FleetStopDto, @Actor() actor: IntrospectionResult) {
    const m = this.managers.stopFleet(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.fleetStopNamed')));
    return { did, stoppedByStaff: m.stoppedByStaff };
  }

  /** 2026-12-07 — the way back from a staff stop (W5): with why, and by whom; the office and its drivers are told. */
  @Roles('operator')
  @Post('fleet/managers/:did/work-again')
  letFleetWorkAgain(@Param('did') did: string, @Body() dto: FleetWorkAgainDto, @Actor() actor: IntrospectionResult) {
    this.managers.letWorkAgain(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.fleetStopNamed')), Date.now(), dto.stoppedAt);
    return { did, stopped: false };
  }

  /** 2026-12-07 — every stop and every way back of a fleet, newest first, with who did it and why. Staff only (W5). */
  @Roles('operator')
  @Get('fleet/managers/:did/staff-history')
  @Header('Cache-Control', 'private, no-store')
  fleetStaffHistory(@Param('did') did: string): { did: string; items: FleetStaffStep[] } {
    this.managers.get(did);
    return { did, items: this.managers.staffHistory(did) };
  }

  // --- fleet: vehicles (own ID) ---

  /** Register a vehicle into the fleet (own ID; capacity computed; verified = full docs + factory ID). */
  @Roles('fleet_manager', 'operator')
  @Post('vehicles')
  registerVehicle(@Body() dto: RegisterVehicleDto, @Actor() actor: IntrospectionResult) {
    // A fleet's office registers into ITS OWN fleet, whatever fleet is typed; staff name the fleet (or none: an
    // independent courier's). It took any valid token and the typed fleet: any account could add vehicles to any fleet.
    // 2026-12-09 — a fleet adds its own vehicles (the owner, S5): staff naming a fleet are refused by name; an independent
    // courier's vehicle, which belongs to no company, staff may still put on record.
    if (actor?.role === 'operator' && dto.managerDid) throw refused('FORBIDDEN', said('refuse.controller.aFleetKeepsItsOwnVehicles'));
    const managerDid = actor?.role === 'operator' ? undefined : actingTenant(actor);
    if (actor?.role !== 'operator' && !managerDid) throw refused('FORBIDDEN', said('refuse.controller.aVehicleIsRegisteredByIts'));
    this.vehicles.askEnergy(dto.vehicleClass, dto.energy);
    // 2026-11-21 — a plate no other vehicle in use carries (a bought one: its owner is asked first, PlateClaimService).
    this.vehicles.requirePlateFree(dto.plate);
    return this.vehicles.register({ ...dto, managerDid } as never);
  }

  /** A fleet manager sees only their own vehicles (actor.tenant); operator sees all. */
  @SignedIn()
  @Get('vehicles')
  listVehicles(@Actor() actor: IntrospectionResult, @Query('status') status?: string, @Query('class') vehicleClass?: string, @Req() req?: AskedIn) {
    // Open-data marketplace list, but scoped: a fleet manager sees their own vehicles in full; a
    // non-owner sees only the public fields — never another tenant's owner id, docs, QR or photo mediaIds.
    return this.vehicles.listFor({ status: status as never, vehicleClass: vehicleClass as never, managerDid: this.officeOf(actor) }, this.officeOf(actor), actor?.role === 'operator', sayWhyFor(req));
  }

  /**
   * The truck sub-type catalog (label + capacity + handling capabilities) for registration UIs.
   *
   * @Public because the front door's join form needs it BEFORE anybody has an account, and a list of body
   * types is a catalogue rather than somebody's data. It was behind a token, so the only way to build a
   * registration form against it was to restate the enum in the client — which the join form did, wrongly,
   * with seven hand-typed names of which two were not real keys at all.
   */
  @Public()
  @Get('vehicles/truck-subtypes')
  truckSubtypes() {
    return Object.entries(TRUCK_SUBTYPE_CATALOG).map(([id, s]) => ({ id, ...s }));
  }

  @SignedIn()
  @Get('vehicles/:id')
  getVehicle(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    // Scope the detail to the viewer: owner/operator see the full record; others get the public
    // marketplace fields only — never the owner id, docs, dashboard QR or the S26 photo mediaIds.
    return this.vehicles.viewFor(id, this.officeOf(actor), actor?.role === 'operator', sayWhyFor(req));
  }

  /**
   * Upload / update registration docs — re-evaluates the verified (dispatch-priority) flag.
   *
   * FP4 made a document CONSEQUENTIAL: an insurance date that has passed takes the vehicle off the road. Until
   * now this route, like ground and retire below it, took any valid token — which would have let anyone with
   * a shop login park a competitor's fleet by typing last year's date. Owner or operator, all three.
   */
  @Roles('fleet_manager', 'operator')
  @Post('vehicles/:id/documents')
  updateVehicleDocs(@Param('id') id: string, @Body() dto: VehicleDocsDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertVehicleOwner(id, actor);
    return this.vehicles.viewFor(this.vehicles.updateDocuments(id, dto).vehicleId, actingTenant(actor), actor?.role === 'operator', sayWhyFor(req));
  }

  /**
   * 2026-12-09 — STAFF TAKE ONE VEHICLE OUT OF SERVICE (w2-fleet 1; common practice: an out-of-service order on one vehicle, with
   * why, and a way back that says why). It replaced `vehicles/:id/ground`, which took no reason, named nobody, told nobody, had no way
   * back — and which a fleet's office could also call: a fleet takes its own vehicle off the road with a spell of its upkeep (why and
   * until when), and that stays its own. By the member of staff's own sign-in on a live server; the fleet and the driver read why
   * and since when, never who. Staff only: `@Roles('operator')` alone.
   */
  @Roles('operator')
  @Post('vehicles/:id/out-of-service')
  vehicleOutOfService(@Param('id') id: string, @Body() dto: VehicleOutOfServiceDto, @Actor() actor: IntrospectionResult) {
    this.serviceOrderIsStaffs(actor);
    const v = this.vehicles.takeOutOfService(id, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.vehicleOrderNamed')));
    return { vehicleId: v.vehicleId, outOfService: this.vehicles.outOfServiceShown(v.vehicleId) };
  }

  /** 2026-12-09 — the way back from staff's out-of-service order (w2-fleet 1): with why, and by whom; the fleet and the driver told. */
  @Roles('operator')
  @Post('vehicles/:id/back-in-service')
  vehicleBackInService(@Param('id') id: string, @Body() dto: VehicleBackInServiceDto, @Actor() actor: IntrospectionResult) {
    this.serviceOrderIsStaffs(actor);
    const v = this.vehicles.putBackInService(id, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.vehicleOrderNamed')), Date.now(), dto.since);
    return { vehicleId: v.vehicleId, outOfService: false };
  }

  /** The order and its way back are staff's own, by hand as well as by the door's role: a fleet's office or a driver never reach them. */
  private serviceOrderIsStaffs(actor: IntrospectionResult | undefined): void {
    if (actor?.role !== 'operator') throw refused('FORBIDDEN', said('refuse.controller.vehicleOrderNamed'));
  }

  /** 2026-12-09 — every out-of-service order and every way back of a vehicle, newest first, with who and why. Staff only (w2-fleet 1). */
  @Roles('operator')
  @Get('vehicles/:id/staff-history')
  @Header('Cache-Control', 'private, no-store')
  vehicleStaffHistory(@Param('id') id: string): { vehicleId: string; items: VehicleStaffStep[] } {
    this.vehicles.get(id); // 404 if unknown
    return { vehicleId: id, items: this.vehicles.staffHistory(id) };
  }

  /**
   * 2026-12-09 — A FLEET'S VEHICLES, AS STAFF READ THEM (w2-fleet 1): where staff find the vehicle to take out of service, searched and
   * by page (rule: every staff list is searched and paged). Each with its order as staff read it — who made it too. Staff only.
   */
  @Roles('operator')
  @Get('fleet/managers/:did/vehicles')
  @Header('Cache-Control', 'private, no-store')
  fleetVehiclesForStaff(@Param('did') did: string, @Query() q: ListQueryDto): { items: StaffVehicleRow[]; total: number } {
    this.managers.get(did); // 404 if unknown
    const rows = this.vehicles
      .list({ managerDid: did })
      .filter((v) => v.status !== 'RETIRED')
      .sort((a, b) => Number(Boolean(b.outOfService)) - Number(Boolean(a.outOfService)) || a.plate.localeCompare(b.plate))
      .map((v) => this.staffVehicleRow(v));
    return listPage(rows, q, (r) => [r.plate, r.vehicleClass, r.status, r.onShiftWith, r.vehicleId, r.outOfService?.reason]);
  }

  private staffVehicleRow(v: Vehicle): StaffVehicleRow {
    const shift = this.fleet.activeForVehicle(v.vehicleId);
    const onShiftWith = shift ? this.drivers.find(shift.driverDid)?.displayName : undefined;
    const order = this.vehicles.outOfServiceShown(v.vehicleId);
    return { vehicleId: v.vehicleId, plate: v.plate, vehicleClass: v.vehicleClass, status: v.status, ...(onShiftWith ? { onShiftWith } : {}), ...(order ? { outOfService: order } : {}) };
  }

  @Roles('fleet_manager', 'operator')
  @Post('vehicles/:id/retire')
  retireVehicle(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — selling or scrapping a fleet's vehicle is the fleet's own act (the owner, S5); staff keep its papers and grounding.
    this.fleetVehicleNotForStaff(id, actor);
    this.assertVehicleOwner(id, actor);
    // 2026-11-21 — sold or scrapped: never while a shift runs on it or a run waits for it (vehicle-take-off.ts).
    return this.vehicleFor(takeOffVehicle({ vehicles: this.vehicles, fleet: this.fleet, departures: this.departures }, id), actor);
  }

  /**
   * 2026-12-09 — A FLEET'S VEHICLE IS THE FLEET'S (the owner, S5: staff do not act for a company): what it takes, carries, tows and
   * charges, and taking it off, are said by the fleet or its driver. Staff are refused here by name, before any owner check; an
   * independent courier's vehicle (no fleet) is not a company's, and staff may still act on it as before. Its papers stay staff's.
   */
  private fleetVehicleNotForStaff(vehicleId: string, actor: IntrospectionResult): void {
    if (actor?.role !== 'operator') return;
    if (this.vehicles.get(vehicleId).managerDid) throw refused('FORBIDDEN', said('refuse.controller.aFleetKeepsItsOwnVehicles'));
  }

  /** The vehicle's owning fleet, or an operator. A vehicle with no fleet (an independent courier's) is operator-only. */
  private assertVehicleOwner(vehicleId: string, actor: IntrospectionResult): void {
    const v = this.vehicles.get(vehicleId); // 404 if unknown
    if (actor?.role !== 'operator' && !this.isFleetOffice(actor, v.managerDid)) throw refused('FORBIDDEN', said('refuse.controller.thisVehicleIsNotYours'));
  }

  /**
   * THE FLEET'S OFFICE — the role says it is an office, the tenant says which one.
   *
   * A fleet DRIVER's token carries the fleet as its tenant too: it is how their app is scoped to their own
   * fleet's work. So "tenant matches" on its own let a driver record their OWN licence renewal — the one
   * thing that route says must never happen, because the date is there to replace the driver's word — and
   * a colleague's, and ground or retire the fleet's vehicles. One place already asked the right question
   * (the vehicle photos); now every check that means "the fleet office" asks it.
   */
  private isFleetOffice(actor: IntrospectionResult | undefined, managerDid: string | undefined): boolean {
    return actor?.role === 'fleet_manager' && Boolean(managerDid) && actingTenant(actor) === managerDid;
  }

  /**
   * Who may read one driver's own record and shift: the driver, their fleet's office, or network staff.
   *
   * These answered any signed-in caller who knew the DID — another courier included — and the record
   * carries a licence number, vetting flags, and what staff wrote about the papers somebody sent.
   */
  private assertDriverReader(did: string, actor: IntrospectionResult): FleetDriver {
    const driver = this.drivers.get(did); // 404 if unknown
    if (actor?.role === 'operator' || (actor?.did && actor.did === did) || this.isFleetOffice(actor, driver.managerDid)) return driver;
    throw refused('FORBIDDEN', said('refuse.controller.aDriverSRecordIsTheirs'));
  }

  /**
   * What only the DRIVER does — from their own sign-in — or network staff standing in for them.
   *
   * Where they are, whether their shift is running, which road they are taking, whether they want work
   * right now, the least a job must pay them. These took any valid token, so any account could end any
   * driver's shift, snooze them off the market, or move their dot on the map. Not the fleet office either:
   * a position is a claim about the driver's own phone, and the earnings floor is the driver's own decision
   * about their own time — the office has its own controls (couple, assign a corridor, dispatch a load).
   */
  private assertDriverActs(did: string, actor: IntrospectionResult): FleetDriver {
    const driver = this.drivers.get(did); // 404 if unknown
    if (actor?.role === 'operator' || (actor?.did && actor.did === did)) return driver;
    throw refused('FORBIDDEN', said('refuse.controller.onlyTheDriverCanDoThis'));
  }

  /**
   * 2026-12-06 — a driver's record as the one asking reads it: staff whole; the driver and their fleet's office without the
   * names of the staff who looked at their badge photo, papers, ID photo or policy (driver-shown.ts). Every door that hands a
   * driver's whole record to anybody but staff goes through here.
   */
  private driverFor(d: FleetDriver, actor: IntrospectionResult | undefined): FleetDriver {
    return actor?.role === 'operator' ? d : driverShown(d);
  }

  /**
   * 2026-12-07 — a fleet's record as the one asking reads it: staff whole; its own office without the names of the staff who put
   * its papers on record, sent them back, typed their dates or turned a document down (fleet-shown.ts). The outside view of a fleet
   * is FleetManagerService.viewFor's.
   */
  private fleetFor(m: FleetManager, actor: IntrospectionResult | undefined): FleetManager {
    return actor?.role === 'operator' ? m : fleetShown(m);
  }

  /**
   * 2026-12-08 — a shop's record as the one asking reads it: staff whole; the shop without the names of the staff who turned its
   * papers down, typed its licence's date or refused a licence it sent (site-shown.ts). Every door that hands a shop its whole
   * record goes through here.
   * 2026-12-17 — and the clock its days and hours are read on (IANA zone, shopClock): the Shop app reads its closure days and its
   * year on it, as the server does, not on the phone's (an owner abroad sees the shop's days). Absent where none can be named.
   */
  private shopFor(a: Agent, actor: IntrospectionResult | undefined): Agent & { clock?: string; cityFound?: string } {
    const shown = actor?.role === 'operator' ? a : shopShown(a);
    const clock = this.agents.clockOf(a);
    // 2026-12-20 — the town or city its pin is in, offered to the shop to confirm (its own `city` once it has said one).
    const cityFound = cityAt(a.location, this.agents.countryOf(a)) || undefined;
    return { ...shown, ...(clock ? { clock } : {}), ...(cityFound ? { cityFound } : {}) };
  }

  /** 2026-12-08 — a hub's record as the one asking reads it: staff whole; the hub without a name of SeeBuyGet staff (site-shown.ts). */
  private hubFor(m: Mdp, actor: IntrospectionResult | undefined): Mdp {
    return actor?.role === 'operator' ? m : hubShown(m);
  }

  /** 2026-12-08 — a hub's being down as the one asking reads it: staff whole; the hub without a name of staff (hubDownShown). */
  private hubDownFor(down: HubDown | undefined, actor: IntrospectionResult | undefined): HubDown | null {
    return (actor?.role === 'operator' ? down : hubDownShown(down)) ?? null;
  }

  /**
   * 2026-12-08 — a vehicle as its owner or the driver on it reads it from a door that hands it whole: staff whole; anybody else
   * without the name of the staff who said its load space, equipment or towing (vehicleShown, fleet-shown.ts).
   */
  private vehicleFor(v: Vehicle, actor: IntrospectionResult | undefined): Vehicle {
    return actor?.role === 'operator' ? v : vehicleShown(v);
  }

  // --- fleet: drivers (own ID, staged onboarding) ---

  /**
   * Register a driver. Bike/motorcycle → light registry (ACTIVE immediately); heavier → DRAFT + KYC.
   *
   * A FLEET OFFICE ADDS DRIVERS TO ITS OWN FLEET, and nobody else adds anybody to one. This route carried no role
   * and took the fleet from the body, so any signed-in account — a courier's, a shop's, a consumer's — could
   * register a driver straight into any fleet it named: a way onto somebody's trucks with no code at all. The
   * office's own token decides which fleet now; network staff may name one; a person signs THEMSELVES up at the
   * front door, never here.
   */
  @Roles('fleet_manager', 'operator')
  @Post('drivers/onboard')
  registerDriver(@Body() dto: RegisterDriverDto, @Actor() actor: IntrospectionResult) {
    refuseUnlikelyIdNumber(dto.nationalId, { field: 'nationalId' });
    if (actor?.role !== 'operator') {
      // The office, not a colleague: a fleet DRIVER's token names the fleet as its tenant too (see isFleetOffice).
      const own = actingTenant(actor);
      if (!this.isFleetOffice(actor, own) || (dto.managerDid && dto.managerDid !== own)) throw refused('FORBIDDEN', said('refuse.controller.youCanAddDriversToYour'));
      dto.managerDid = own;
    }
    const driver = this.drivers.register(dto as never);
    // The phone the driver was registered with is how they sign in: link it to the person behind it now,
    // so the driver's first sign-in is "verify your phone, choose a PIN" — never a DID read off a badge.
    this.persons.tryAttachRole(dto.mobile, 'driver', driver.did, driver.managerDid);
    return driver;
  }

  /**
   * A driver signs in with their phone and PIN.
   *
   * The driver app used to mint its own token for whatever driver ID was typed in, which made the sign-in screen
   * decoration: the ID is printed on a badge, and anyone holding it could drive as that person. The PIN is the
   * credential now, checked by the identity spine that already counts wrong attempts and locks out; the token
   * carries the person, so a PIN change ends every session that PIN opened.
   *
   * ONE PHONE AT A TIME. Signing in as a driver ends that driver's other sessions. Somebody who has got hold of a
   * colleague's PIN cannot drive as them quietly alongside them: the colleague's own phone signs out the moment
   * they do, and the colleague signing back in throws them out in turn.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60) // a depot's morning from one address fits; spraying PINs across many phones does not
  @Post('drivers/session')
  driverSignIn(@Body() dto: DriverSessionDto) {
    // The PIN — or, 2026-11-02, the ticket a fingerprint or face on this device was just checked for, taken in its place.
    const { person } = this.persons.loginWithPin(dto.phone, dto.pin, dto.device, dto.unlock);
    const held = person.roles
      .filter((r) => r.role === 'driver' && r.status === 'active' && (!dto.did || r.entityDid === dto.did))
      .flatMap((link) => {
        try {
          return [{ link, driver: this.drivers.get(link.entityDid) }];
        } catch {
          return []; // a link to a driver record that no longer exists names nobody
        }
      });
    if (!held.length) throw refused('ROLE_NOT_HELD', said('refuse.controller.thisPhoneIsNotRegisteredTo'));
    const { link, driver } = held[held.length - 1]; // the most recent registration, when a phone drove for several
    this.auth.revokeAll(driver.did); // one phone at a time: every earlier session of this driver ends here
    this.driverInvites?.signedIn(driver.did); // 2026-12-30 — their fleet's invitation did its work
    const computer = this.persons.computerHere(person.personDid, dto.device);
    const token = this.auth.mintActorToken({ role: 'driver', did: driver.did, tenant: link.tenant, revocationKey: person.personDid, personDid: person.personDid, ...(computer ? { computer } : {}) });
    return { did: driver.did, displayName: driver.displayName, status: driver.status, person: this.persons.view(person), token };
  }

  /**
   * THE OFFERS WAITING ON THIS DRIVER — a fleet that wants them, until when, and what they would have to finish
   * before saying yes. The driver, or network staff helping them. Not their current fleet's office: that a
   * competitor wants somebody is the driver's business, not their employer's.
   */
  @Roles('driver', 'operator')
  @Get('drivers/:did/fleet-offers')
  fleetOffersForDriver(@Param('did') did: string, @Actor() actor: IntrospectionResult): DriverOfferView[] {
    this.assertDriverActs(did, actor);
    return this.offersOf().forDriver(did);
  }

  /**
   * YES. Only from the driver's OWN sign-in — not staff, not a fleet office, and not anybody who merely knows the
   * phone number the offer was addressed to. Moves now, or is refused by name.
   */
  @Roles('driver')
  @Post('drivers/:did/fleet-offers/:offerId/accept')
  acceptFleetOffer(@Param('did') did: string, @Param('offerId') offerId: string, @Actor() actor: IntrospectionResult): FleetMoveView {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverCanSayYes'));
    const { driver, companyName } = this.offersOf().accept(offerId, did);
    // Every session this driver held has just ended — each carried the old fleet. The phone that said yes is handed
    // a new one, as the new fleet's driver, on the same person.
    const token = this.auth.mintActorToken({ role: 'driver', did, tenant: driver.managerDid, ...(actor.personDid ? { revocationKey: actor.personDid, personDid: actor.personDid } : {}), ...(actor.computer ? { computer: actor.computer } : {}) });
    return { did, companyName, token };
  }

  /**
   * THE DRIVER LEAVES THEIR FLEET. Only from the driver's OWN sign-in: not their office (which has its own way to
   * take somebody off, with its own words), not staff, and not anybody standing in. Now, or refused by name.
   */
  @Roles('driver')
  @Post('drivers/:did/leave-fleet')
  leaveFleet(@Param('did') did: string, @Actor() actor: IntrospectionResult): FleetLeaveView {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverCanLeaveA'));
    const { companyName, runs } = this.mover().leave(did);
    // Every session this driver held has just ended — each carried the fleet. The phone that asked is handed a new
    // one that names no fleet, on the same person, so they are not thrown out of the app by their own decision.
    const token = this.auth.mintActorToken({ role: 'driver', did, ...(actor.personDid ? { revocationKey: actor.personDid, personDid: actor.personDid } : {}), ...(actor.computer ? { computer: actor.computer } : {}) });
    return { did, companyName, runs, token };
  }

  /**
   * WHAT RIDING FOR THEMSELVES WOULD TAKE — read by the driver before anything is asked of them: whether it can be
   * done from the app (and the sentence that says why not), what they are cleared to ride, and where a courier can
   * register with which company of ours.
   */
  @Roles('driver')
  @Get('drivers/:did/ride-alone')
  rideAloneTerms(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverReadsWhatRiding'));
    return this.mover().rideAloneTerms(did, sayWhyFor(req));
  }

  /**
   * A DRIVER WHO IS IN NO FLEET BECOMES A COURIER — from their own sign-in and nobody else's: not a fleet's office
   * (they are in none), not staff standing in. Whom somebody contracts with is theirs to decide. At once on a
   * bicycle or a motorcycle; on anything heavier it is an ask, with a photograph of their ID and their licence, that
   * staff decide in Joining the network (FleetMoveService.rideAlone, decideRideAlone).
   */
  @Roles('driver')
  @Post('drivers/:did/ride-alone')
  rideAlone(@Param('did') did: string, @Body() dto: RideAloneDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverCanChooseTo'));
    const { driver, vehicle, companyName, asked } = this.mover().rideAlone(did, { country: dto.country, vehicleClass: dto.vehicleClass as never, plate: dto.plate, truckSubtype: dto.truckSubtype as never, energy: dto.energy, idCopyRef: dto.idCopyRef, licenceCopyRef: dto.licenceCopyRef });
    // An ask, waiting for staff: what was asked, and nothing else about them has changed.
    if (asked) return { did, asked: { country: asked.country, vehicleClass: asked.vehicleClass, plate: asked.plate, askedAt: asked.askedAt }, ...(companyName ? { companyName } : {}) };
    // No new sign-in: the one they hold already names no fleet, and nothing about who they are has changed.
    return { did, jurisdiction: driver.jurisdiction, ...(companyName ? { companyName } : {}), ...(vehicle ? { vehicle: { vehicleId: vehicle.vehicleId, plate: vehicle.plate, vehicleClass: vehicle.vehicleClass } } : {}) };
  }

  /**
   * 2026-11-21 — ANOTHER VEHICLE OF THEIR OWN (the owner: "I can't add a second car of mine"): a courier's, from their own
   * sign-in and nobody else's — of a class their licence covers, at once (FleetMoveService.addOwnVehicle).
   */
  @Roles('driver')
  @Post('drivers/:did/own-vehicles')
  addOwnVehicle(@Param('did') did: string, @Body() dto: OwnVehicleDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverAddsAVehicle'));
    const v = this.mover().addOwnVehicle(did, { vehicleClass: dto.vehicleClass as never, plate: dto.plate, truckSubtype: dto.truckSubtype as never, energy: dto.energy });
    return { vehicle: { vehicleId: v.vehicleId, plate: v.plate, vehicleClass: v.vehicleClass } };
  }

  /** 2026-11-21 — a vehicle of their own taken off their list (sold, scrapped, added by mistake): theirs alone, never mid-shift. */
  @Roles('driver')
  @Post('drivers/:did/own-vehicles/:vehicleId/retire')
  retireOwnVehicle(@Param('did') did: string, @Param('vehicleId') vehicleId: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverTakesAVehicle'));
    const v = this.mover().retireOwnVehicle(did, vehicleId);
    return { vehicleId: v.vehicleId, plate: v.plate, retired: true as const };
  }

  /** No — from the driver's own sign-in. The fleet hears it by the number it typed; nothing else changes. */
  @Roles('driver')
  @Post('drivers/:did/fleet-offers/:offerId/decline')
  declineFleetOffer(@Param('did') did: string, @Param('offerId') offerId: string, @Actor() actor: IntrospectionResult): { declined: true } {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverCanAnswerAn'));
    this.offersOf().decline(offerId, did);
    return { declined: true };
  }

  /** What the driver alone decides, from their own sign-in — the token's role AND subject, nothing standing in. */
  private assertDriverSelf(did: string, actor: IntrospectionResult, refusal: Said): void {
    this.drivers.get(did); // 404 if unknown
    if (actor?.role !== 'driver' || actor.did !== did) throw refused('FORBIDDEN', refusal);
  }

  private offersOf(): FleetOfferService {
    if (!this.fleetOffers) throw refused('INVALID_STATE', said('refuse.controller.fleetOffersAreNotRunningIn'));
    return this.fleetOffers;
  }

  /**
   * A FLEET OFFERS A PLACE to a driver already on the network, by the phone number they sign in with. The office
   * learns that the number is a driver's — which adding them already told it — and nothing more until they say yes.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/offers')
  makeFleetOffer(@Param('did') did: string, @Body() dto: FleetOfferDto, @Actor() actor: IntrospectionResult): FleetOfferView {
    // 2026-12-09 — the fleet's own act (the owner, S5): staff read its offers and make none in its name.
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetKeepsItsOwnDrivers'));
    return this.offersOf().offer(did, dto.phone, actor?.personDid);
  }

  /** The fleet's offers: open ones, and what became of the others in the last month. */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/offers')
  fleetOffersMade(@Param('did') did: string, @Actor() actor: IntrospectionResult): FleetOfferView[] {
    this.assertFleetSelf(did, actor);
    return this.offersOf().forFleet(did);
  }

  /** Take an open offer back. The driver is told. */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/offers/:offerId/withdraw')
  withdrawFleetOffer(@Param('did') did: string, @Param('offerId') offerId: string, @Actor() actor: IntrospectionResult): FleetOfferView {
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetKeepsItsOwnDrivers'));
    return this.offersOf().withdraw(offerId, did);
  }

  /**
   * THE FLEET TAKES A DRIVER OFF — its office (since 2026-12-09 not network staff: the owner, S5). Always with a reason the
   * driver is shown; refused by name while a load is in their hands or they are on one of the fleet's runs.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/drivers/:driverDid/remove')
  removeFleetDriver(@Param('did') did: string, @Param('driverDid') driverDid: string, @Body() dto: RemoveDriverDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetKeepsItsOwnDrivers'));
    const left = this.mover().remove(did, driverDid, { reason: dto.reason, note: dto.note, by: actor?.personDid ?? auditActor(actor) });
    return { did: left.did, displayName: left.displayName, removedFrom: left.removedFrom };
  }

  /** A fleet manager sees only their own drivers (actor.tenant); operator sees all. */
  /**
   * This fleet's drivers — each with the work their VEHICLE'S RATE is costing them.
   *
   * The driver's own card says nothing about the rate, because a fleet driver cannot change it: the price
   * per km is on the vehicle and the vehicle is the manager's. Telling somebody their price is losing them
   * work when they hold no way to change it is an accusation, not information — so it arrives here, beside
   * the control that can actually answer it.
   *
   * Their earnings FLOOR is not here and should not be: that is the driver's own decision about their own
   * time, and putting it in front of the person who schedules them turns a setting into a negotiation.
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/drivers')
  listFleetDrivers(@Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    /*
     * NETWORK STAFF SEE EVERYBODY; A FLEET'S OFFICE SEES ITS OWN; NOBODY ELSE SEES THE LIST AT ALL.
     *
     * It was scoped by the caller's tenant and nothing else — so a fleet DRIVER, whose token names the
     * fleet, got every colleague's record, and anyone with no tenant at all (an independent courier, a
     * shopper) passed "no fleet" as "no filter" and got every driver in the network: licence numbers,
     * vetting flags, vault references. The list is an office's working tool, and it now asks for one.
     */
    if (actor?.role !== 'operator' && !(actor?.role === 'fleet_manager' && actingTenant(actor))) {
      throw refused('FORBIDDEN', said('refuse.controller.theDriverListBelongsToA'));
    }
    const listed = this.drivers.list({ managerDid: actingTenant(actor) });
    // 2026-12-30 — and what each is doing now (driver-now.ts), for their own office: on a shift, on a break, resting, and what they carry.
    const doing = actor?.role === 'operator' ? undefined : driversNow(this.fleet, this.manifestsSvc, listed.map((d) => d.did));
    // 2026-12-30 — and how far each is with the app before a first shift (driver-invite.service.ts), for their own office too.
    const starting = actor?.role === 'operator' ? undefined : this.driverInvites?.startsOf(listed, new Set(this.fleet.list().map((a) => a.driverDid)));
    return listed
      // 2026-12-16 (E12) — a fleet's driver whose record check their country now asks and nobody ticked: the office's to tick, here.
      // 2026-12-17 (round 5, E13) — and the shifts of the last 30 days that ended with bags aboard, by reason: a count beside the driver
      // for the office to read, no score and nothing done by itself. Left out where there were none.
      .map((d) => {
        const leftAboard = this.leftAboard?.patternOf(d.did);
        // 2026-12-18 (L95) — `recordMissing` only where the country counts the office's tick (elsewhere staff tick it). `recordHolds`: kept
        // off the road until it is ticked, where the country turned off driving meanwhile — `office` or `staff`, by who ticks it.
        const recordMissing = this.drivers.officeTicks(d) && this.drivers.recordMissing(d);
        const recordHolds = this.drivers.recordHeld(d) ? (this.drivers.officeTicks(d) ? 'office' : 'staff') : undefined;
        return { ...this.driverFor(d, actor), rateReach: this.dispatch.rateReachFor(d.did), papers: driverPapers(d), offRoad: this.paperLinesOf(d, req), ...(recordMissing ? { recordMissing: true } : {}), ...(recordHolds ? { recordHolds } : {}), ...(leftAboard?.shifts ? { leftAboard } : {}), ...(doing?.has(d.did) ? { now: doing.get(d.did) } : {}), ...(starting?.has(d.did) ? { start: starting.get(d.did) } : {}) };
      });
  }

  @Roles('operator')
  @Get('fleet/drivers/kyc-queue')
  driverKycQueue() {
    // 2026-12-15 — each with whether its country's law asks a driver for a criminal record (E5): the box is offered only there.
    return this.drivers.kycQueue().map((d) => ({ ...d, recordAsked: this.drivers.recordAsked(d) }));
  }

  /** Round 39 — the light couriers whose ID photo waits for a member of staff to look at it, oldest first. Before `fleet/drivers/:did`, which would read "id-photos" as a driver. */
  @Roles('operator')
  @Get('fleet/drivers/id-photos')
  idPhotoQueue() {
    return { items: this.drivers.idPhotoQueue().map((d) => ({ did: d.did, displayName: d.displayName, ...(d.jurisdiction ? { country: d.jurisdiction } : {}), createdAt: d.createdAt, idCheck: d.idCheck })) };
  }

  /**
   * 2026-12-05 — the badge photos sent after the papers, waiting for one of us to compare each with the driver's ID, oldest
   * first: the new face, the ID it is checked against, the face counters show today, and who sent it. Before
   * `fleet/drivers/:did`, which would read "badge-photos" as a driver.
   */
  @Roles('operator')
  @Get('fleet/drivers/badge-photos')
  badgePhotoQueue(@Actor() actor?: IntrospectionResult) {
    // 2026-12-05 — the member of staff reading: a renewed card's number read off a photo is theirs, or somebody else's to check.
    const reader = actor?.actorName && actor.revocationKey ? { name: actor.actorName, key: actor.revocationKey } : undefined;
    return {
      items: this.drivers.badgePhotoQueue().map((d) => {
        const reading = this.renewedIds?.waitingFor(d.did);
        return {
          ...this.badgeDriverRow(d),
          sent: d.portraitSent!,
          ...(d.portrait?.photoRef ? { currentPhotoRef: d.portrait.photoRef } : {}),
          // 2026-12-05 — a renewed card's number read off this photo, waiting for a second member of staff: who read it and
          // when, never the number.
          ...(reading ? { renewedId: { at: reading.at, by: reading.first.name, mine: Boolean(reader && sameSigner(reading.first, reader)) } } : {}),
        };
      }),
      // 2026-12-05 — drivers who said the badge photo counters showed is not them ("This is not me"): off every counter,
      // waiting for one of us to take it off for good or put it back. 2026-12-06 — and who the call button rings: a courier
      // themselves, a fleet's driver through their office (the number itself only when the button is pressed).
      disputed: this.drivers.badgePhotoDisputes().map((d) => ({ ...this.badgeDriverRow(d), disputed: d.portraitDisputed!, reach: d.managerDid ? ('office' as const) : ('driver' as const) })),
      // 2026-12-06 — numbers typed at counters that were not the driver's, three or more in a day: the driver and their office
      // were told; one of us looks into it (the owner: "fix 3 and 4", the third). How many, since when, where — never a number.
      // 2026-12-06 — with who the call button rings, as for "This is not me" (the owner: "fix as recommended", the fourth).
      idMisses: this.drivers.badgeIdMissCases().flatMap(({ did, ...misses }) => {
        const d = this.drivers.find(did);
        return d ? [{ ...this.badgeDriverRow(d), misses, reach: d.managerDid ? ('office' as const) : ('driver' as const) }] : [];
      }),
      // 2026-12-06 — shops and hubs where numbers typed were not the driver's for five or more different drivers in a day (the
      // owner: "fix as recommended", the fifth): the counter's name and how many drivers — never a number, a driver, or who
      // typed — and what staff found there before. 2026-12-06 — and of how many drivers checked there that day (the owner:
      // "fix all as recommended", the third).
      idMissCounters: this.drivers.badgeIdMissCounterCases(),
      // 2026-12-06 — every driver staff stopped (the owner: "fix all as recommended", the first), the longest stopped first:
      // where they are let drive again once the case that stopped them has left its own list. Who the call button rings.
      stopped: this.drivers.stoppedDrivers().map((d) => ({ ...this.badgeDriverRow(d), reach: d.managerDid ? ('office' as const) : ('driver' as const) })),
    };
  }

  /**
   * 2026-12-05 — A DRIVER BY THEIR BADGE NUMBER, for staff taking a badge photo off (the owner: "build in the order as
   * recommended", the fourth of the five): who, their fleet, the photo counters show now — its reference, which staff's photo
   * viewer opens — or one they said is not them, or that it was taken off and why. No row when no driver has that badge.
   * Before `fleet/drivers/:did`.
   */
  @Roles('operator')
  @Get('fleet/drivers/badge-photos/find')
  findBadgePhoto(@Query('badge') badge?: string) {
    const typed = (badge ?? '').trim().toUpperCase();
    if (!typed) throw refused('FIELD_REQUIRED', said('refuse.controller.badgeNumberToFind'), { field: 'badge' });
    const d = this.drivers.byBadge(typed) ?? this.drivers.byBadge(`DRV-${typed}`);
    if (!d) return { items: [] };
    return {
      items: [
        {
          ...this.badgeDriverRow(d),
          ...(d.portrait ? { portrait: d.portrait } : {}),
          ...(d.portraitDisputed ? { disputed: d.portraitDisputed } : {}),
          ...(d.portraitTakenOff ? { takenOff: d.portraitTakenOff } : {}),
          ...(d.portraitSent ? { waiting: true } : {}),
        },
      ],
    };
  }

  /** A driver on a staff list of badge photos: who, where they work, and their fleet. */
  private badgeDriverRow(d: FleetDriver) {
    let fleetName: string | undefined;
    try {
      fleetName = d.managerDid ? this.managers.get(d.managerDid).companyName : undefined;
    } catch {
      fleetName = undefined;
    }
    return {
      did: d.did,
      displayName: d.displayName,
      ...(d.badgeId ? { badgeId: d.badgeId } : {}),
      ...(d.jurisdiction ? { country: d.jurisdiction } : {}),
      // 2026-12-05 — where they work (their fleet's country, else their own): the ID number read is asked under its law.
      workCountry: this.drivers.countryOfWork(d.did),
      ...(fleetName ? { fleetName } : {}),
      // 2026-12-06 — stopped by staff: when, why and who, on every row, so a stop is seen wherever the driver is.
      ...(d.stoppedByStaff ? { stopped: this.drivers.stopOf(d.did) } : {}),
    };
  }

  /**
   * FP4 — the papers only the network's staff can put right: couriers who ride without a fleet and
   * vehicles no fleet owns (nobody's office records their renewal), what the fleets are handling
   * themselves, and when the six-hourly check last ran.
   */
  @Roles('operator')
  @Get('fleet/papers')
  papersReport(@Req() req?: AskedIn) {
    if (!this.papers) throw refused('INVALID_STATE', said('refuse.controller.thePapersCheckIsNotRunning'));
    // 2026-12-09 — a lapsed paper and why a fleet is not offered work, in the language the console asks in (weakness C).
    return this.papers.networkReport(Date.now(), sayWhyFor(req));
  }

  /** FP4 — run the papers check now rather than waiting for the clock. Answers what it did. */
  @Roles('operator')
  @Post('fleet/papers/sweep')
  async papersSweep() {
    if (!this.papers) throw refused('INVALID_STATE', said('refuse.controller.thePapersCheckIsNotRunning'));
    const did = await this.papers.sweep();
    return { ...did, at: this.papers.lastRun?.at ?? new Date().toISOString() };
  }

  /**
   * Record the dates on a fleet OPERATOR's own papers — its transport licence and its goods-in-transit
   * cover. Staff only, like a courier's licence: a date that decides whether a company may trade is read
   * off a document by somebody here, never typed by the company it is about.
   */
  @Roles('operator')
  @Post('fleet/managers/:did/papers')
  recordCarrierPapers(@Param('did') did: string, @Body() dto: CarrierPapersRecordDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const m = this.managers.recordPapers(did, dto, auditActor(actor));
    return { did: m.did, papers: this.managers.papersOf(did), notOffered: this.notOfferedFor(did, req), recorded: m.papers };
  }

  /**
   * The fleet sends its renewed licence or policy from the fleet app. The FLEET OFFICE and nobody else:
   * staff sending one "on its behalf" would be the checker supplying the thing checked — the same line the
   * courier's renewed licence draws. The image must be one this session uploaded (see sendPaper).
   */
  @Roles('fleet_manager')
  @Post('fleet/managers/:did/papers/send')
  sendCarrierPaper(@Param('did') did: string, @Body() dto: SendCarrierPaperDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.managers.get(did);
    if (!this.isFleetOffice(actor, did)) throw refused('FORBIDDEN', said('refuse.controller.onlyTheFleetSOwnOffice'));
    this.managers.sendPaper(did, dto, { ownerDid: actingDid(actor), by: auditActor(actor) });
    return this.carrierPapers(did, actor, req);
  }

  /** What a fleet sent is not accepted, with the reason it is shown. Network staff only. */
  @Roles('operator')
  @Post('fleet/managers/:did/papers/refuse')
  refuseCarrierPaper(@Param('did') did: string, @Body() dto: RefuseCarrierPaperDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.managers.refusePaper(did, dto.kind, dto.reason, auditActor(actor));
    return this.carrierPapers(did, actor, req);
  }

  /**
   * A fleet's own papers, and whether they are costing it work.
   *
   * Readable by the fleet itself as well as by staff, deliberately: the dates are ABOUT them, and a
   * carrier that cannot see the paper it is being refused over has been given a refusal it cannot fix.
   * `enforced` names what the sister behind them actually acts on — an empty list is the usual answer,
   * and saying so is the difference between "in date" and "nobody is checking".
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/papers')
  carrierPapers(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertFleetSelf(did, actor);
    const m = this.managers.get(did);
    // 2026-12-07 — who of staff typed the dates, or turned a document down, is staff's to read; the office reads what, when and why.
    const staff = actor?.role === 'operator';
    return {
      did,
      papers: this.managers.papersOf(did),
      ...(staff ? { recordedBy: m.papers?.recordedBy } : {}),
      recordedAt: m.papers?.recordedAt,
      enforced: this.managers.enforcedFor(m),
      // 2026-12-08 — why it is not offered, said in the office's language ("SeeBuyGet staff stopped …" among them), never English
      // built on the server: the phrases' English is the line tradingBlocks writes.
      notOffered: this.notOfferedFor(did, req),
      // Its cover, proven (2026-10-28): what opens the loads that ask for it. Absent when it holds none that was checked.
      ...(this.managers.coverOf(did) ? { cover: this.managers.coverOf(did) } : {}),
      // What the office sent and is waiting on, and why the last one was turned down — the only place the
      // fleet hears the answer, because the fleet app has no inbox. The media owner is plumbing, not news.
      sent: Object.fromEntries(Object.entries(m.papers?.sent ?? {}).map(([k, s]) => [k, { copyRef: s!.copyRef, expiresAt: s!.expiresAt, reference: s!.reference, sentAt: s!.sentAt }])),
      refused: staff ? (m.papers?.refused ?? {}) : carrierRefusalsShown(m.papers?.refused),
    };
  }

  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did')
  getFleetDriver(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const driver = this.assertDriverReader(did, actor);
    // REP4 — the driver's own rating + whether it has fallen below the enforcing floor, so the app can explain
    // WHY freight vanished (rather than the driver seeing an empty marketplace with no reason).
    const rating = this.ratings.driverRating(did);
    // FP4 — and the state of their licence, so the app can say why a shift will not start before they try.
    // And WHO they drive for, by name: the app says "You drive for Kilima Logistics" beside the way to move.
    let fleetName: string | undefined;
    try {
      fleetName = driver.managerDid ? this.managers.get(driver.managerDid).companyName : undefined;
    } catch {
      fleetName = undefined;
    }
    // COMING (2026-10-25): signed up — or their fleet did — where SeeBuyGet is not open yet. The country's name, so the app
    // says why no shift starts, and when that changes.
    const opens = this.drivers.notOpenYet(driver);
    // 2026-12-07 — the fleet they drive for was stopped by SeeBuyGet staff (W5): its name only, never why — that is the office's.
    const fleetStopped = this.drivers.fleetStopOf(did);
    // 2026-12-09 — …or it is closed, not approved, paused, or out of a paper it must hold (F3): which, and its name, so the app says
    // why nothing new is offered and what still goes on. Never the fleet's own words.
    const block = fleetStopped ? undefined : this.drivers.fleetBlockOf(did);
    // 2026-12-17 (round 6, E13) — their shifts of the last 30 days that ended with bags aboard, by reason: the same count their fleet
    // office and SeeBuyGet staff read beside them, read here by the driver too (the practice: the person counted reads what others read
    // about them). This door is the driver's own record — theirs, their office's, staff's (assertDriverReader). Left out where none.
    const leftAboard = this.leftAboard?.patternOf(did);
    // 2026-12-27 — theirs alone: a fleet's office is told of a pause, not that somebody is looking.
    const ratingReview = actor?.role === 'driver' ? this.ratingReviews?.briefOf(did) : undefined;
    return {
      ...this.driverFor(driver, actor),
      ...(fleetName ? { fleetName } : {}),
      ...(fleetStopped ? { fleetStopped } : {}),
      ...(block && block.why !== 'stopped' ? { fleetBlocked: block } : {}),
      rating,
      // REP4 — 2026-12-27: by a member of staff's decision, never the number; and where a look at their rating stands, for the note on Home.
      freightPaused: Boolean(this.ratings.loadsPaused(did)),
      ...(ratingReview ? { ratingReview } : {}),
      papers: driverPapers(driver),
      offRoad: this.paperLinesOf(driver, req),
      ...(opens ? { notOpenIn: catalogueEntry(opens)?.name ?? opens } : {}),
      // 2026-12-05 — the country the driver works in (their fleet's, else their own): what a photo of their ID is asked under
      // (in the Netherlands: the citizen service number covered, id-numbers.ts).
      workCountry: this.drivers.countryOfWork(did),
      ...(leftAboard?.shifts ? { leftAboard } : {}),
    };
  }

  /**
   * FP4 — the fleet office records a renewed driving licence. The DATE is what puts the driver back on the road
   * (papers.ts derives everything from it), so this is the whole of "renewal": no flag to clear, no re-vetting.
   * The fleet the driver belongs to, or an operator — never the driver, whose own word on their own licence is
   * exactly what the date is there to replace.
   */
  /**
   * 2026-11-10 — A DRIVER'S PASSPORT, for a load across the Moyale border between Kenya and Ethiopia: recorded by the fleet the
   * driver belongs to, or by the network — as a licence is, never by the driver whose own word it would be.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/drivers/:did/passport')
  recordDriverPassport(@Param('did') did: string, @Body() dto: DriverPassportDto, @Actor() actor: IntrospectionResult): { did: string; passport: DriverPassport } {
    const driver = this.drivers.get(did);
    if (actor?.role !== 'operator' && !this.isFleetOffice(actor, driver.managerDid)) {
      throw refused('FORBIDDEN', said(actor?.did === did ? 'refuse.controller.passportByOffice' : 'refuse.controller.driverNotInFleet'));
    }
    // 2026-12-07 — whose side recorded it is kept with the name: the driver and their office read the name only when it is the office's.
    const kept = this.drivers.recordPassport(did, dto, Date.now(), auditActor(actor, dto.by), sideOf(actor));
    return { did, passport: kept.passport! };
  }

  /**
   * 2026-12-30 — A DRIVER'S NUMBER, FOR THEIR OWN FLEET'S OFFICE TO CALL THEM (the owner, in the practice round: "call the driver could be a
   * tap away, but it is not now"). The app says "call the driver" for a vehicle standing still, a phone gone silent, a breakdown and a
   * hand-over nobody confirmed, and had no number to offer. Asked for one at a time and on a tap, so it never stands in a list; the vault keeps
   * who asked and when. The office of the fleet they are in now, and nobody else: staff have their own way, from a case.
   */
  @Roles('fleet_manager')
  @Post('fleet/drivers/:did/number')
  @Header('Cache-Control', 'private, no-store')
  driverNumber(@Param('did') did: string, @Actor() actor: IntrospectionResult): { name: string; held: boolean; phone?: string } {
    const driver = this.drivers.get(did); // 404 if unknown
    if (!this.isFleetOffice(actor, driver.managerDid)) throw refused('FORBIDDEN', said('refuse.controller.driverNotInFleet'));
    const phone = this.drivers.phoneForStaff(did, `fleet:${driver.managerDid}:${auditActor(actor)}`, 'fleet-office-calls-driver');
    return { name: driver.displayName, held: Boolean(phone), ...(phone ? { phone } : {}) };
  }

  @Roles('fleet_manager', 'operator')
  @Post('fleet/drivers/:did/licence')
  renewDriverLicence(@Param('did') did: string, @Body() dto: RenewLicenceDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const driver = this.drivers.get(did);
    if (actor?.role !== 'operator' && !this.isFleetOffice(actor, driver.managerDid)) {
      throw refused('FORBIDDEN', said(actor?.did === did ? 'refuse.controller.licenceByOffice' : 'refuse.controller.driverNotInFleet'));
    }
    const renewed = this.drivers.renewLicence(did, { number: dto.number, expiresAt: dto.expiresAt }, Date.now(), auditActor(actor, dto.by), sideOf(actor));
    return { ...this.driverFor(renewed, actor), papers: driverPapers(renewed), offRoad: this.paperLinesOf(renewed, req) };
  }

  /**
   * FP4 — a driver sends the renewed card from their app: to their fleet's office, or — a courier without a
   * fleet — to network staff. The driver themselves and nobody else: staff or an office sending one "on
   * their behalf" would be the checker supplying the thing checked.
   */
  @Roles('driver')
  @Post('fleet/drivers/:did/licence-renewal')
  sendLicenceRenewal(@Param('did') did: string, @Body() dto: SendLicenceRenewalDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    if (!actor?.did || actor.did !== did) throw refused('FORBIDDEN', said('refuse.controller.onlyTheDriverCanSendTheir'));
    const sent = this.drivers.sendLicenceRenewal(did, { copyRef: dto.copyRef, expiresAt: dto.expiresAt, number: dto.number });
    return { ...this.driverFor(sent, actor), papers: driverPapers(sent), offRoad: this.paperLinesOf(sent, req) };
  }

  /**
   * FP4 — the card they sent is not accepted, with the reason they are shown. Whoever records that driver's
   * licence refuses it: the office of the fleet they drive for, or network staff — the same two, by the
   * same test, as the route that records the date.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/drivers/:did/licence-renewal/refuse')
  refuseLicenceRenewal(@Param('did') did: string, @Body() dto: RefuseLicenceRenewalDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const driver = this.drivers.get(did);
    if (actor?.role !== 'operator' && !this.isFleetOffice(actor, driver.managerDid)) {
      throw refused('FORBIDDEN', said(actor?.did === did ? 'refuse.controller.cardReadByOffice' : 'refuse.controller.driverNotInFleet'));
    }
    const driverNow = this.drivers.refuseLicenceRenewal(did, dto.reason, auditActor(actor, dto.by), Date.now(), sideOf(actor));
    return { ...this.driverFor(driverNow, actor), papers: driverPapers(driverNow), offRoad: this.paperLinesOf(driverNow, req) };
  }

  /**
   * 2026-12-09 — a driver's lapsed papers, one line each ("Driving licence lapsed 3 Sep 2026"), said in the language the call asks
   * in: the driver's own app, their fleet's office and the staff console each read them in theirs (the owner: "go ahead with the
   * weaknesses", C). English word for word as offRoadLine writes it.
   */
  private paperLinesOf(driver: FleetDriver, req: AskedIn | undefined): string[] {
    return lapsedOf(driverPapers(driver)).map(offRoadLineSaid).map(sayWhyFor(req));
  }

  /**
   * THE CARD ONE OF ITS DRIVERS SENT, opened by the fleet's office — and this route exists because of who
   * took the photograph.
   *
   * The driver owns those bytes, and the media module serves them to their owner and to network staff.
   * That is exactly useless to the office that has to read the date off them. So the read is widened, and
   * no wider than the act: the office of the fleet this driver is in today, and only the card waiting to
   * be read or the one the date on record was read from (DriverService.licenceCardOf). A colleague whose
   * token names the same fleet is a driver, not the office, and reads nothing here.
   *
   * Never cached and never sniffed: it is somebody's licence.
   */
  @Roles('fleet_manager')
  @Get('fleet/drivers/:did/licence-card/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  driverLicenceCard(
    @Param('did') did: string,
    @Param('mediaId') mediaId: string,
    @Actor() actor: IntrospectionResult,
    @Query('variant') variant?: string,
  ): StreamableFile {
    const driver = this.drivers.get(did);
    if (!this.isFleetOffice(actor, driver.managerDid)) throw refused('FORBIDDEN', said('refuse.controller.driverNotInFleet'));
    const id = this.drivers.licenceCardOf(did, mediaId);
    const { bytes, contentType } = this.media.blob(id, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /**
   * FP4 — how to reach a courier without a fleet: their legal name and phone, from the identity vault.
   *
   * ONE COURIER AT A TIME, on purpose. The papers report lists everybody and carries no contact at all;
   * this is asked when a member of staff opens one courier, and each answer is a receipted reveal against
   * that staff account — so the vault's access log says who looked at whose number, and a list page never
   * turns into an export of phone numbers.
   */
  @Roles('operator')
  @Get('fleet/papers/couriers/:did/contact')
  courierContact(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    return this.drivers.contactFor(did, actor?.did ?? actor?.sub ?? 'operator');
  }

  /**
   * FP8 — the driver hands a claimed load back before pickup. Only the driver it is on (or staff); the service
   * unwinds the price and the charge and puts the load back on the market, and the sender is told why.
   */
  @Roles('driver', 'operator')
  @Post('dispatch/freight/:id/hand-back')
  handBackFreight(@Param('id') id: string, @Body() dto: HandBackDto, @Actor() actor: IntrospectionResult) {
    const f = this.dispatch.requireFreightPublic(id);
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== f.claimedBy)) throw refused('FORBIDDEN', said('refuse.controller.thisLoadIsNotOnYou'));
    const out = this.dispatch.handBack(id, f.claimedBy ?? actor.did!, dto.reason);
    return { freightId: out.freightId, code: out.code, status: out.status };
  }

  /**
   * THE CARRIER SAYS IT WAS PAID (the user, 2026-10-27: "Driver ticks 'paid'"): on a load the shipper pays its carrier for
   * directly, the driver it is on — or the office of their fleet — says the price agreed here was paid. Their word, never
   * staff's: a member of staff cannot say somebody else was paid. Nothing moves through us.
   */
  @Roles('driver', 'fleet_manager')
  @Post('dispatch/freight/:id/paid-direct')
  paidDirectFreight(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    const out = this.dispatch.confirmPaidDirect(id, this.paidDirectBy(id, actor));
    return { freightId: out.freightId, code: out.code, paidDirect: out.paidDirect };
  }

  /** …or, delivered, NOT paid yet (2026-10-27): the shipper is told. The same people may say it, and nobody else. */
  @Roles('driver', 'fleet_manager')
  @Post('dispatch/freight/:id/not-paid-direct')
  notPaidDirectFreight(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    const out = this.dispatch.sayNotPaidDirect(id, this.paidDirectBy(id, actor));
    return { freightId: out.freightId, code: out.code, notPaidDirect: out.notPaidDirect };
  }

  /** Who may speak of a matched load's payment: the driver it is on, or the office of the fleet it was taken FOR. Never staff. */
  private paidDirectBy(id: string, actor: IntrospectionResult): 'driver' | 'office' {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.onlyTheDriverItIsOn'));
    const f = this.dispatch.requireFreightPublic(id);
    // The carrier of record, fixed at the claim, whoever the driver drives for now.
    const by = actor?.did && actor.did === f.claimedBy ? 'driver' : this.isFleetOffice(actor, this.dispatch.carrierOf(f)) ? 'office' : undefined;
    if (!by) throw refused('FORBIDDEN', said('refuse.controller.thisLoadIsNotOnYou'));
    return by;
  }

  /** FP8 — the driver's own hours, as the app says them: on duty, the limit, whether it is passed. */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/hours')
  driverHours(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverReader(did, actor);
    return this.fleet.hoursFor(did);
  }

  /**
   * "TELL ME WHEN I CAN START" — a driver resting after a working day asks to be told the moment the rest is over.
   * Asked for, never assumed: that moment is usually in the small hours, and only somebody waiting for it wants it.
   * Answers with their hours as they now stand.
   */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/rest/tell-me')
  tellWhenRested(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    // The driver's own asking: their office may read their hours, and may not decide what wakes them.
    this.assertDriverActs(did, actor);
    this.fleet.askRestNotice(did);
    return this.fleet.hoursFor(did);
  }

  /**
   * FP7 — the sender's instructions (CMR box 13). Rewritten until the goods are taken over; added to once
   * they are on the road. The sender or the store that shipped it; the driver holding the load is told.
   */
  /** The sender agrees to, or disputes, the carrier's reservations at taking over (CMR Art. 8(2)) — once, in its own name. */
  @SignedIn()
  @Post('dispatch/freight/:id/reservations/answer')
  answerFreightReservations(@Param('id') id: string, @Body() dto: ReservationAnswerDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — the owner: "staff cannot answer". The sender's own word, as the "not paid" answer; an answer staff gave before
    // keeps its mark, and the sender reads "SeeBuyGet staff" there (load-shown.ts).
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.reservationsAreTheSenders'));
    const by = this.assertFreightSender(id, actor);
    const f = this.dispatch.answerReservations(id, by.did, dto, floorHandOf(actor, by.did));
    return { freightId: f.freightId, code: f.code, reservations: f.reservations };
  }

  /**
   * 2026-11-23 — the sender gives a new UIT (Romania) or UTN (Bulgaria): one ran out, or was wrong; or its word that none is needed.
   * The sender or the store that shipped it, until the goods are delivered; the driver holding the load is told.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/fiscal-codes')
  setFreightFiscalCodes(@Param('id') id: string, @Body() dto: FiscalCodesDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — S7 (the owner: "Only a sender can declare what's on their CMR"): a new code is certified again, and only the
    // sender certifies; staff give nothing here in its name. The sender's word alone, on the codes there, is given here too.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.fiscalCodes.theSenderGivesItsOwnWord'));
    const by = this.assertFreightSender(id, actor);
    const f = this.dispatch.setFiscalCodes(id, by.did, actor?.actorName ?? by.did, dto);
    return { freightId: f.freightId, code: f.code, fiscalCodes: fiscalCardOf(f.fiscalCodes, Date.now()) };
  }

  /**
   * 2026-12-22 — our label on each package, switched on or off by the sender (the owner: "I would like to toggle; create a label
   * for this load"). The sender's own choice, as its instructions are: staff switch nothing here in its name. Until pickup.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/labels')
  setFreightLabels(@Param('id') id: string, @Body() dto: FreightLabelsDto, @Actor() actor: IntrospectionResult): { freightId: string; code: string; labelled: boolean; marking?: Marking } {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.labelsAreTheSenders'));
    const by = this.assertFreightSender(id, actor);
    const f = this.dispatch.setMarking(id, by.did, dto.on ? (dto.how ?? 'labels') : undefined);
    const marking = markingOf(f);
    return { freightId: f.freightId, code: f.code, labelled: Boolean(f.labelled), ...(marking ? { marking } : {}) };
  }

  @SignedIn()
  @Patch('dispatch/freight/:id/instructions')
  setFreightInstructions(@Param('id') id: string, @Body() dto: FreightInstructionsDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — S7: box 13 is the sender's own instructions to its carrier: staff write nothing there in its name (as S1).
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.instructionsAreTheSenders'));
    const by = this.assertFreightSender(id, actor);
    const f = this.dispatch.setInstructions(id, by.did, dto);
    const row = this.dispatch.postedOne(by.did, f.freightId);
    return { freightId: f.freightId, code: f.code, instructions: row?.instructions ?? null, instructionsMode: row?.instructionsMode ?? 'none' };
  }

  /**
   * FP6 — the shipper rates the carrier on a delivered load. The sender or the store that shipped it, never a
   * stranger with the tracking link; the service holds it to delivered loads within the window.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/rate')
  rateFreight(@Param('id') id: string, @Body() dto: RateFreightDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — the sender rates the carrier that carried for it: staff rate nothing in its name (as S1).
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aRatingIsTheSenders'));
    const by = this.assertFreightSender(id, actor);
    const f = this.dispatch.rateFreight(id, by.did, { stars: dto.stars, issues: dto.issues });
    return { freightId: f.freightId, code: f.code, rating: f.rating };
  }

  /* ----------------------------------------------- F3: space for sale on a run that is happening -- */

  /**
   * A fleet puts a departure on one of its own published lines.
   *
   * This is the market running the other way. Everything until now has been a shipper posting a load and
   * carriers bidding; the cheapest capacity in the network is a truck that is leaving regardless with air
   * in the back, and there was no way to sell it.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/departures')
  declareDeparture(@Param('did') did: string, @Body() dto: DeclareDepartureDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — the fleet's runs are its own acts (the owner, S5): staff read them (fleetDepartures) and put none up.
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetRunsItsOwnRuns'));
    return this.departures.declare({ managerDid: did, ...dto });
  }

  /**
   * This fleet's own departures, soonest first, with who is aboard each.
   *
   * Carries the CURRENCY the fleet prices in, and whether that was a guess — because the form that asks
   * for a price has to say which currency it is asking in, and a fleet with no country on its record has
   * only ever been assumed into USD. See pricingCurrency.
   *
   * And `notOffered`, which is the board's own rule applied back to the fleet: a suspended or out-of-
   * licence carrier's runs are filtered off the shipper's board, and a fleet watching its screen would
   * otherwise see nothing wrong while nothing came in. Where the two sides differ, the document says so.
   */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/departures')
  fleetDepartures(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertFleetSelf(did, actor);
    const { currency, assumed } = this.departures.pricingCurrency(did);
    const notOffered = this.notOfferedFor(did, req);
    return { items: this.departures.forFleet(did), currency, currencyAssumed: assumed, ...(notOffered.length ? { notOffered } : {}) };
  }

  /**
   * 2026-12-08 — why a fleet may take on no new work, each reason said in the language the call asks in (x-sbg-lang), English
   * where it asks in English: the office reads "SeeBuyGet staff stopped …" in its own language (the staff-names sweep, D4).
   */
  private notOfferedFor(did: string, req: AskedIn | undefined): string[] {
    return this.managers.tradingBlocksSaid(did).map((s) => saidFor(req, s));
  }

  /**
   * F4 — the fleet puts a load it ALREADY HAD on its own run.
   *
   * Not a sale: nothing is quoted, no money moves, and the customer has no account here. The fleet is
   * telling us a load exists so the space it fills stops being offered to somebody else — which is what
   * makes the remaining-capacity figure on every F3 offer a fact instead of an advertisement.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/departures/:departureId/own-loads')
  addOwnLoad(@Param('did') did: string, @Param('departureId') departureId: string, @Body() dto: AddOwnLoadDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetRunsItsOwnRuns'));
    return this.departures.addOwnLoad(departureId, did, dto).booking;
  }

  /**
   * Put another of the fleet's trucks on a run before it leaves. Final: done now, or refused by name — see
   * DepartureService.swapVehicle for what it checks.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/departures/:departureId/vehicle')
  swapDepartureVehicle(@Param('did') did: string, @Param('departureId') departureId: string, @Body() dto: SwapVehicleDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetRunsItsOwnRuns'));
    return this.departures.swapVehicle(departureId, did, dto.vehicleId);
  }

  /** Stop selling, mark it gone, or call it off. The fleet's own call, on its own run. */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/departures/:departureId/status')
  setDepartureStatus(@Param('did') did: string, @Param('departureId') departureId: string, @Body() dto: DepartureStatusDto, @Actor() actor: IntrospectionResult) {
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetRunsItsOwnRuns'));
    // A closure is filed on the hazard map by the run service, under the ordinary report procedure, as whoever is signed in.
    // (Staff stood in here until 2026-12-09 and carried no DID; an office sign-in without one is named instead.)
    return this.departures.setStatus(departureId, dto.status, did, { reason: dto.reason, note: dto.note, closure: dto.closureAt, reportedBy: actor?.did || auditActor(actor) });
  }

  /**
   * SPACE A SHIPPER CAN BUY — open runs that have not left, soonest first.
   *
   * Readable by anybody signed in, like the freight board: a shop, a store or a courier all ship things,
   * and which of them you are does not change what space is for sale. A full departure is simply absent.
   */
  @SignedIn()
  @Get('departures')
  departureOffers(@Query('from') from?: string, @Query('to') to?: string) {
    return { items: this.departures.offers({ ...(from ? { from } : {}), ...(to ? { to } : {}) }) };
  }

  /**
   * WHAT I BOOKED — the read this feature shipped without.
   *
   * There were three ways to read a departure and none of them was the shipper's: the fleet's own runs,
   * the public offer list, and the driver's roster. A shop took space, saw a toast, and the booking left
   * their world. This is the door back to it, and the only one that answers "was my truck called off".
   */
  @SignedIn()
  @Get('departures/mine')
  myDepartureBookings(@Actor() actor: IntrospectionResult) {
    const who = actingDid(actor);
    if (!who) throw refused('FORBIDDEN', said('refuse.controller.signInAsThePartyWhose'));
    return { items: this.departures.forShipper(who) };
  }

  /** What this load would cost on that departure, and which axis of it the load fills — BEFORE booking. A sum: it names nobody and keeps nothing. */
  @SignedIn()
  @Post('departures/:departureId/quote')
  quoteDeparture(@Param('departureId') departureId: string, @Body() dto: BookDepartureDto) {
    return this.departures.quote(departureId, { weightKg: dto.weightKg, volumeM3: dto.volumeM3, nature: dto.nature });
  }

  /** Take space on it. The actor is the shipper — their own DID, never one they name. */
  @SignedIn()
  @Post('departures/:departureId/book')
  bookDeparture(@Param('departureId') departureId: string, @Body() dto: BookDepartureDto, @Actor() actor: IntrospectionResult) {
    const shipperDid = actingDid(actor);
    if (!shipperDid) throw refused('FORBIDDEN', said('refuse.controller.signInAsThePartyWhose'));
    // B2 — a business books as itself; the person who did it is kept by name.
    const { forClientId, ...load } = dto;
    const { booking } = this.departures.book(departureId, { shipperDid, ...load, ...(actor?.role === 'business' && actor.actorName ? { bookedByName: actor.actorName } : {}), ...(forClientId ? this.loadPosting!.onBehalfOf(actor, forClientId) : {}) });
    return booking;
  }

  /** Give the space back — the shipper who took it, or the fleet that sold it. */
  @SignedIn()
  @Post('departures/:departureId/bookings/:bookingId/cancel')
  cancelDepartureBooking(
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: CancelBookingDto,
    @Actor() actor: IntrospectionResult,
  ) {
    const who = actingDid(actor);
    if (!who) throw refused('FORBIDDEN', said('refuse.controller.signInFirst'));
    return this.departures.cancelBooking(departureId, bookingId, who, { reason: dto?.reason, note: dto?.note });
  }

  /* ---- waiting time: the one clock in freight that really does run by the hour ---- */

  /**
   * The fleet says who is driving this run.
   *
   * Separate from declaring it, because space is sold before a roster exists. It has to happen at all,
   * though: the waiting clock is started by the person standing at the gate, and until somebody is named
   * there is nobody holding a phone who is allowed to touch it.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/departures/:departureId/driver')
  assignDepartureDriver(
    @Param('did') did: string,
    @Param('departureId') departureId: string,
    @Body() dto: AssignDepartureDriverDto,
    @Actor() actor: IntrospectionResult,
  ) {
    this.assertFleetActsItself(did, actor);
    const driver = this.drivers.get(dto.driverDid);
    // Their own driver, or the roster becomes a way to put another fleet's courier on the hook for a wait.
    if (driver.managerDid !== did) throw refused('FORBIDDEN', said('refuse.controller.thatDriverDoesNotDriveFor'));
    return this.departures.assignDriver(departureId, did, { did: driver.did, name: driver.displayName });
  }

  /**
   * HANDED OVER — the ending a run did not have.
   *
   * The driver standing at the door, or the office on their behalf. Never the shipper: this is the
   * carrier saying what they did, and a delivery the receiving side can mark itself records nothing.
   */
  @SignedIn()
  @Post('departures/:departureId/bookings/:bookingId/delivered')
  deliverDepartureBooking(
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: DeliverDepartureDto,
    @Actor() actor: IntrospectionResult,
  ) {
    const who = actingDid(actor);
    if (!who) throw refused('FORBIDDEN', said('refuse.controller.signInFirst'));
    return this.departures.deliver(departureId, bookingId, who, dto).booking;
  }

  /**
   * SECURED AND READY TO PULL AWAY — the other half of the board’s standard.
   *
   * A load that arrives broken is argued about at the far end of the journey, and the photograph that
   * settles it was taken hours earlier. Recorded at the loading gate, where the driver already is.
   */
  @SignedIn()
  @Post('departures/:departureId/bookings/:bookingId/secured')
  secureDepartureBooking(
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: SecureDepartureDto,
    @Actor() actor: IntrospectionResult,
  ) {
    const who = actingDid(actor);
    if (!who) throw refused('FORBIDDEN', said('refuse.controller.signInFirst'));
    return this.departures.secured(departureId, bookingId, who, dto).booking;
  }

  /**
   * THE CONSIGNMENT NOTE for one booking on a run — the same document a board haul gets.
   *
   * The rule for FP2 was: implement the CMR, and let it be the standard where there is no standard. It
   * did not stop applying because the load arrived through a different door. Not a public document: a
   * note names both sides and describes the goods, so only the parties to the carriage may read it.
   */
  @SignedIn()
  @Get('departures/:departureId/bookings/:bookingId/consignment-note')
  departureNote(@Param('departureId') departureId: string, @Param('bookingId') bookingId: string, @Actor() actor: IntrospectionResult) {
    this.departureNotes.requireReader(departureId, bookingId, actor);
    return this.archive.latestForBooking(departureId, bookingId)?.note ?? this.departureNotes.note(departureId, bookingId, actor);
  }

  /** The same note, as the printable page a driver hands over or a shipper files. */
  @SignedIn()
  @Get('departures/:departureId/bookings/:bookingId/consignment-note.html')
  @Header('content-type', 'text/html; charset=utf-8')
  departureNoteHtml(@Param('departureId') departureId: string, @Param('bookingId') bookingId: string, @Actor() actor: IntrospectionResult) {
    this.departureNotes.requireReader(departureId, bookingId, actor);
    const frozen = this.archive.latestForBooking(departureId, bookingId);
    return frozen ? this.notes.htmlFor(frozen.note) : this.departureNotes.html(departureId, bookingId, actor);
  }

  /**
   * THE SHIPPER SAYS SOMETHING WENT WRONG.
   *
   * Recorded and evidenced; never adjudicated and never paid by us. On a board haul the network took
   * the money and can take some back off the carrier; here the fleet was paid directly and we hold no
   * cover, so an award of ours would be an award of somebody else’s money. What this gives two parties
   * is the record: a dated claim against a consignment note, beside the photographs, with the carrier’s
   * answer next to it — which is what a forwarder or an insurer can actually act on.
   */
  @SignedIn()
  @Post('departures/:departureId/bookings/:bookingId/claim')
  openDepartureClaim(
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: OpenBookingClaimDto,
    @Actor() actor: IntrospectionResult,
  ) {
    const who = actingDid(actor);
    if (!who) throw refused('FORBIDDEN', said('refuse.controller.signInAsThePartyWhose2'));
    return this.departures.openClaim(departureId, bookingId, who, dto).booking;
  }

  /** The carrier’s answer, in their own words. Ours to record and nobody’s to weigh. */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/departures/:departureId/bookings/:bookingId/claim/answer')
  answerDepartureClaim(
    @Param('did') did: string,
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: AnswerBookingClaimDto,
    @Actor() actor: IntrospectionResult,
  ) {
    // 2026-12-09 — the carrier's answer is its own (the owner, S5): staff read the claim and answer nothing in its name.
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetRunsItsOwnRuns'));
    return this.departures.answerClaim(departureId, bookingId, did, dto.answer, dto.note).booking;
  }

  /** The runs this driver is rostered on. Theirs alone — a roster is not a public document. */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/departures')
  driverDepartures(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverInFleet(did, actor);
    // The checklists travel WITH the run, per booking: the phone must tick the server’s own list, in
    // the server’s own words, or a driver clears a gate the service then refuses.
    const items = this.departures.forDriver(did).map((d) => ({
      ...d,
      bookings: d.bookings.map((b) => ({ ...b, checklists: this.departures.checklistsFor(b) })),
    }));
    return { items };
  }

  /**
   * ARRIVED AT THE GATE, and LOADED / UNLOADED — the two taps the whole charge rests on.
   *
   * The time is the server's. A driver typing a time is making a claim in a dispute they have a stake in;
   * a driver tapping when it happens is making a record, and that difference is what lets a shipper accept
   * the number afterwards.
   */
  @SignedIn()
  @Post('departures/:departureId/bookings/:bookingId/arrived')
  departureArrived(
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: WaitingStopDto,
    @Actor() actor: IntrospectionResult,
  ) {
    const who = actingDid(actor);
    if (!who) throw refused('FORBIDDEN', said('refuse.controller.signInFirst'));
    return this.departures.arrive(departureId, bookingId, dto.where, who).record;
  }

  @SignedIn()
  @Post('departures/:departureId/bookings/:bookingId/free-to-go')
  departureFreeToGo(
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: WaitingStopDto,
    @Actor() actor: IntrospectionResult,
  ) {
    const who = actingDid(actor);
    if (!who) throw refused('FORBIDDEN', said('refuse.controller.signInFirst'));
    return this.departures.freeToGo(departureId, bookingId, dto.where, who).record;
  }

  /** The fleet lets a waiting charge go, with a reason. The record stays; only the amount goes to zero. */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/departures/:departureId/bookings/:bookingId/waive-waiting')
  waiveDepartureWaiting(
    @Param('did') did: string,
    @Param('departureId') departureId: string,
    @Param('bookingId') bookingId: string,
    @Body() dto: WaiveWaitingDto,
    @Actor() actor: IntrospectionResult,
  ) {
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetRunsItsOwnRuns'));
    return this.departures.waiveWaiting(departureId, bookingId, dto.where, did, dto.reason);
  }

  /** Heavy registry: upload ID + licence copy → KYC_PENDING. */
  @Roles('driver', 'fleet_manager', 'operator')
  @Post('fleet/drivers/:did/submit-kyc')
  driverSubmitKyc(@Param('did') did: string, @Body() dto: DriverKycDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverInFleet(did, actor);
    return this.driverFor(this.drivers.submitKyc(did, dto), actor);
  }

  /**
   * Round 39 — A LIGHT COURIER SENDS A PHOTO OF THEIR ID (the user: "Ride at once, smaller cap"): from their own sign-in.
   * Until a member of staff has seen it their custody cap stays at its starting number; then it grows as anybody's does.
   */
  @Roles('driver')
  @Post('fleet/drivers/:did/id-photo')
  sendIdPhoto(@Param('did') did: string, @Body() dto: IdPhotoDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheRiderSendsAPhoto'));
    const d = this.drivers.sendIdPhoto(did, dto.photoRef);
    return { did, idCheck: d.idCheck };
  }


  /** Round 39 — seen: it is this rider's ID, and their cap grows from now — or not, with the reason they are shown. */
  @Roles('operator')
  @Post('fleet/drivers/:did/id-photo-decision')
  decideIdPhoto(@Param('did') did: string, @Body() dto: IdPhotoDecisionDto, @Actor() actor: IntrospectionResult) {
    const d = this.drivers.decideIdPhoto(did, dto.seen, auditActor(actor, dto.by), dto.reason);
    return { did, ...(d.idCheck ? { idCheck: d.idCheck } : {}), ...(d.idCheckRefusal ? { idCheckRefusal: d.idCheckRefusal } : {}) };
  }

  /**
   * 2026-12-05 — A NEW BADGE PHOTO, ANY TIME AFTER THE PAPERS (the owner: "Improve as recommended"): the office of the fleet
   * the driver drives for sends it for them, and a courier in no fleet for themselves — nobody else, and never a fleet's
   * driver for themselves: their office answers for who drives under their badge. Counters show it only once one of us has
   * compared it with the photo of the driver's ID sent with it.
   */
  @Roles('driver', 'fleet_manager')
  @Post('fleet/drivers/:did/badge-photo')
  sendBadgePhoto(@Param('did') did: string, @Body() dto: BadgePhotoDto, @Actor() actor: IntrospectionResult) {
    const driver = this.drivers.get(did);
    let sender: { did: string; as: 'office' | 'driver'; name?: string };
    if (actor?.role === 'driver') {
      if (actor.did !== did) throw refused('FORBIDDEN', said('refuse.controller.badgePhotoOwn'));
      if (driver.managerDid) throw refused('FORBIDDEN', said('refuse.controller.badgePhotoByOffice'));
      sender = { did, as: 'driver' };
    } else {
      if (!this.isFleetOffice(actor, driver.managerDid)) throw refused('FORBIDDEN', said('refuse.controller.driverNotInFleet'));
      let name: string | undefined;
      try {
        name = this.managers.get(driver.managerDid!).companyName;
      } catch {
        name = undefined;
      }
      // The account the office's photos were uploaded under (MediaController.owner): the owner of both, and the one told.
      sender = { did: actingDid(actor), as: 'office', ...(name ? { name } : {}) };
    }
    const d = this.drivers.sendBadgePhoto(did, { photoRef: dto.photoRef, idPhotoRef: dto.idPhotoRef }, sender);
    return { did, portraitSent: d.portraitSent };
  }

  /**
   * 2026-12-05 — THE BADGE PHOTO COUNTERS SEE NOW, for the driver themselves, the office of their fleet and staff: a driver
   * told that their office's new photo of them was accepted sees it is them, and an office deciding whether to send a new one
   * sees the one shown — whoever uploaded it (an accepted photo is the driver's own, which the photo store shows the office
   * no more). Read as a counter reads it (badgePictureOf), small; nothing of it is kept on a phone.
   */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/badge-photo')
  @Header('Cache-Control', 'private, no-store')
  badgePhotoShown(@Param('did') did: string, @Actor() actor: IntrospectionResult): BadgePhotoShownView {
    const driver = this.assertDriverReader(did, actor);
    const photo = this.badgePictureOf(did);
    return { ...(photo ? { photo } : {}), ...(driver.portrait?.checkedAt ? { checkedAt: driver.portrait.checkedAt } : {}) };
  }

  /**
   * 2026-12-05 — one of us compared a badge photo with the driver's ID: accepted, with the number read off the ID (it must be
   * the one they signed up with), and every counter shows it from now; or not, with the reason whoever sent it is shown.
   */
  @Roles('operator')
  @Post('fleet/drivers/:did/badge-photo-decision')
  decideBadgePhoto(@Param('did') did: string, @Body() dto: BadgePhotoDecisionDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-06 — by the member of staff's own sign-in on a live server, never a name typed beside the shared key (staff-of.ts).
    const by = namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed'));
    const d = this.drivers.decideBadgePhoto(did, { accepted: dto.accepted, idNumber: dto.idNumber, reason: dto.reason, foreignDocument: dto.foreignDocument }, by);
    return { did, ...(d.portrait ? { portrait: d.portrait } : {}), ...(d.portraitRefusal ? { portraitRefusal: d.portraitRefusal } : {}) };
  }

  /**
   * 2026-12-05 — "THIS IS NOT ME" (the owner: "build in the order as recommended", the fourth of the five): the driver, from
   * their own sign-in, takes the badge photo counters show off every counter at once — its notice opens where they say it —
   * and one of us looks at it. Their office is told.
   */
  @Roles('driver')
  @Post('fleet/drivers/:did/badge-photo/not-me')
  badgePhotoNotMe(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.badgePhotoNotMeOwn'));
    const d = this.drivers.disputeBadgePhoto(did);
    // Who of us compared the photo is staff's alone (driver-shown.ts).
    return { did, portraitDisputed: driverShown(d).portraitDisputed };
  }

  /**
   * 2026-12-05 — TAKE THIS BADGE PHOTO OFF: the photo counters show, or one a driver said is not them, deleted, with the reason
   * the driver and their office are shown. Counters see the name and plate only until a new one has been compared with the ID.
   */
  @Roles('operator')
  @Post('fleet/drivers/:did/badge-photo/take-off')
  takeOffBadgePhoto(@Param('did') did: string, @Body() dto: BadgePhotoReasonDto, @Actor() actor: IntrospectionResult) {
    const d = this.drivers.takeOffBadgePhoto(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed')));
    return { did, portraitTakenOff: d.portraitTakenOff };
  }

  /** 2026-12-05 — PUT IT BACK: a photo a driver said is not them is shown again, with the reason they and their office are shown. */
  @Roles('operator')
  @Post('fleet/drivers/:did/badge-photo/put-back')
  putBackBadgePhoto(@Param('did') did: string, @Body() dto: BadgePhotoReasonDto, @Actor() actor: IntrospectionResult) {
    const d = this.drivers.putBackBadgePhoto(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed')));
    return { did, portrait: d.portrait };
  }

  /**
   * 2026-12-06 — STAFF LOOKED INTO A DRIVER'S NUMBERS THAT WERE NOT THEIRS (the owner: "fix 3 and 4", the third): what they
   * found or did, kept in the driver's badge photo history, which the driver and their office are not shown. It leaves the
   * list, and the counting starts again from nothing.
   */
  @Roles('operator')
  @Post('fleet/drivers/:did/badge-id-misses/seen')
  idMissesSeen(@Param('did') did: string, @Body() dto: BadgePhotoReasonDto, @Actor() actor: IntrospectionResult) {
    this.drivers.idMissesSeen(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed')));
    return { did };
  }

  /**
   * 2026-12-06 — STAFF LOOKED INTO A SHOP OR HUB WHERE NUMBERS TYPED WERE NOT THE DRIVER'S FOR FIVE OR MORE DRIVERS IN A DAY
   * (the owner: "fix as recommended", the fifth): what they found or did, kept with the counter's steps, which only staff see.
   * It leaves the list, and the counting starts again from nothing. From a staff member's own sign-in on a live server.
   */
  @Roles('operator')
  @Post('fleet/counters/:did/badge-id-misses/seen')
  counterIdMissesSeen(@Param('did') did: string, @Body() dto: BadgePhotoReasonDto, @Actor() actor: IntrospectionResult) {
    this.drivers.idMissCounterSeen(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.counterIdMissesNamed')));
    return { did };
  }

  /**
   * 2026-12-06 — CALL THE SHOP, OR THE HUB (the owner: "fix all as recommended", the second): the number behind the console's
   * call button on the list of shops and hubs where ID numbers typed were not the drivers', asked when it is pressed, one at a
   * time, and only while that shop or hub waits on staff. A shop's mobile is revealed from the vault with a receipt against
   * this member of staff; a hub's is the contact number it gave. The console dials it and never prints it; no cache keeps it.
   * A number handed out is a step kept with the shop or hub, by who asked: never the number. `held: false` is an answer: the
   * screen says nobody can be called.
   */
  @Roles('operator')
  @Get('fleet/counters/:did/reach')
  @Header('Cache-Control', 'private, no-store')
  counterReach(@Param('did') did: string, @Actor() actor: IntrospectionResult): { who: 'shop' | 'hub'; held: boolean; phone?: string } {
    // A number revealed is recorded against who asked: their own sign-in on a live server, never the shared key (staff-of.ts).
    const by = namedStaff(actor, undefined, said('refuse.controller.counterReachNamed'));
    if (!this.drivers.idMissCounterWaiting(did)) throw refused('INVALID_STATE', said('refuse.driver.idMissCounterNoneWaiting'));
    const hub = this.mdps.byDid(did);
    const who = hub ? ('hub' as const) : ('shop' as const);
    const phone = hub ? hub.contactPhone?.trim() || undefined : this.agents.phoneForStaff(did, actor?.did ?? actor?.sub ?? 'operator', 'badge-id-miss-counter');
    if (phone) this.drivers.idMissCounterCalled(did, who, by);
    return { who, held: Boolean(phone), ...(phone ? { phone } : {}) };
  }

  /**
   * 2026-12-06 — A SHOP'S OR HUB'S HISTORY (the owner: "fix all as recommended", the fourth): every step kept with it about the
   * ID numbers typed there, newest first, its latest 20 — staff told, and of how many drivers checked; who looked into it and
   * what they found; who asked for its number to call it. Staff's alone, as a driver's badge photo history is: never a number,
   * never a driver, never who at the counter typed. No cache keeps it.
   */
  @Roles('operator')
  @Get('fleet/counters/:did/badge-id-misses/history')
  @Header('Cache-Control', 'private, no-store')
  counterIdMissHistory(@Param('did') did: string): { did: string; items: IdMissCounterStep[] } {
    return { did, items: this.drivers.idMissCounterHistory(did) };
  }

  /**
   * 2026-12-07 — A SHOP OR HUB FOUND BY PART OF ITS NAME (the owner: "Still many weaknesses, fix them as well", W1): what is kept
   * about the ID numbers typed there outlives its row on the list of shops and hubs, and here it is found again to read it.
   * Every word typed must be in its name now, in any order and any case — never its owner's name, mobile or ID, its DID, zone or
   * country. Every shop and hub whose name matches is listed, steps or none: "nothing kept" says the name was right and no step
   * is kept with it. Each row stays in its own country (the reader's countries alone), and only then is the answer paged by the
   * list interceptor, so a page and its total count what the reader may see: this route reads `q` and never `limit` or `offset`.
   * A look, not an act: nothing is written and nobody is told. Counts and a date only; History, opened from a row, says the rest.
   */
  @Roles('operator')
  @Get('fleet/counters/find')
  @Header('Cache-Control', 'private, no-store')
  findCounters(@Query('q') q?: string): { items: CounterFoundRow[] } {
    const typed = (q ?? '').trim().slice(0, 120);
    if (!typed) throw refused('FIELD_REQUIRED', said('refuse.controller.counterNameToFind'), { field: 'q' });
    const kept = (did: string) => {
      const steps = this.drivers.idMissCounterHistory(did);
      return { steps: steps.length, ...(steps[0] ? { lastAt: steps[0].at } : {}), waiting: this.drivers.idMissCounterWaiting(did) };
    };
    // Matched on the name alone: the whole record would match its owner, its mobile and its DID too.
    const rows: CounterFoundRow[] = [
      ...this.agents
        .list()
        // 2026-12-09 — and by a former name within 90 days of a rename, the current name shown first (P3; former-names.ts).
        .filter((a) => shopNameMatches(a, typed))
        .map((a) => ({ did: a.did, name: a.shopName, ...formerlyOf(a), kind: 'shop' as const, country: this.agents.countryOf(a), ...kept(a.did) })),
      ...this.mdps
        .list()
        .filter((m) => shopNameMatches(m, typed))
        .map((m) => ({ did: m.did, name: m.name, ...formerlyOf(m), kind: 'hub' as const, country: this.mdps.countryOf(m), ...kept(m.did) })),
    ];
    // What is kept first, the latest first; then by name.
    return { items: rows.sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '') || a.name.localeCompare(b.name)) };
  }

  /**
   * 2026-12-06 — GIVE THE BADGE A NEW CODE (the owner: "fix as recommended", the third): from the console's list of ID numbers
   * typed at counters that were not the driver's, while the case waits. The shift's code and its QR code stop at once, as five
   * wrong codes stop them; the driver opens "Show my badge" again, and they and their office are told. Why is kept in the
   * badge photo history with who did it — their own sign-in on a live server (staff-of.ts).
   */
  @Roles('operator')
  @Post('fleet/drivers/:did/badge-pass/new-code')
  badgeNewCode(@Param('did') did: string, @Body() dto: BadgePhotoReasonDto, @Actor() actor: IntrospectionResult) {
    return this.fleet.giveBadgeNewCode(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed')));
  }

  /**
   * 2026-12-06 — WHO TO CALL ABOUT A BADGE PHOTO A DRIVER SAID IS NOT THEM (the owner: "fixthe recommended weaknesses", the third
   * of the five): the number behind the console's call button, asked when it is pressed, one driver at a time: a courier's own,
   * revealed from the vault with a receipt against this member of staff, or their fleet's office. The console dials it and never
   * prints it; no cache keeps it. 2026-12-06 — and while ID numbers typed at counters that were not the driver's wait for staff
   * (the owner: "fix as recommended", the fourth); and while staff have stopped the driver ("fix all as recommended", the first).
   */
  @Roles('operator')
  @Get('fleet/drivers/:did/badge-photo/reach')
  @Header('Cache-Control', 'private, no-store')
  badgePhotoReach(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    // A number revealed is recorded against who asked: their own sign-in on a live server, never the shared key (staff-of.ts).
    const by = namedStaff(actor, undefined, said('refuse.controller.badgePhotoNamed'));
    return this.drivers.badgePhotoReach(did, actor?.did ?? actor?.sub ?? 'operator', by);
  }

  /**
   * 2026-12-06 — A DRIVER'S BADGE PHOTO HISTORY (the owner: "fixthe recommended weaknesses", the fifth of the five): what was
   * done to their badge photo, when, by whom and why, newest first, as it was written at the time — staff's alone, never a
   * counter's, the driver's or their office's; never a number, never a photo. No cache keeps it.
   */
  @Roles('operator')
  @Get('fleet/drivers/:did/badge-photo/history')
  @Header('Cache-Control', 'private, no-store')
  badgePhotoHistory(@Param('did') did: string) {
    return { did, items: this.drivers.badgePhotoHistory(did) };
  }

  /**
   * 2026-12-05 — A RENEWED CARD'S NUMBER, READ OFF THE PHOTO OF THE ID SENT WITH A BADGE PHOTO (renewed-id.service.ts): the
   * first reading, or one in place of the reading waiting. Records nothing: a second, different member of staff reads it too.
   */
  @Roles('operator')
  @Post('fleet/drivers/:did/renewed-id')
  readRenewedId(@Param('did') did: string, @Body() dto: RenewedIdDto, @Actor() actor: IntrospectionResult) {
    const reading = this.renewed().read(did, dto.idNumber, staffOf(actor, dto.by), { foreignDocument: dto.foreignDocument });
    return { did, renewedId: { at: reading.at, by: reading.first.name, mine: true } };
  }

  /** 2026-12-05 — the second reading, by somebody else: the same number, and it is on record in place of the old one. */
  @Roles('operator')
  @Post('fleet/drivers/:did/renewed-id/confirm')
  confirmRenewedId(@Param('did') did: string, @Body() dto: RenewedIdDto, @Actor() actor: IntrospectionResult) {
    this.renewed().confirm(did, dto.idNumber, staffOf(actor, dto.by), { foreignDocument: dto.foreignDocument });
    return { did, recorded: true };
  }

  private renewed(): RenewedIdService {
    if (!this.renewedIds) throw refused('INVALID_STATE', said('refuse.controller.renewedIdNotRunning'));
    return this.renewedIds;
  }

  @Roles('operator')
  @Post('fleet/drivers/:did/kyc-decision')
  driverDecideKyc(@Param('did') did: string, @Body() dto: DriverKycDecisionDto, @Actor() actor: IntrospectionResult) {
    throughTheSteps(dto.approve);
    // A driver in no fleet asking to ride for themselves waits in the same queue, and is decided here by the same hands.
    if (this.drivers.get(did).courierAsk) return this.mover().decideRideAlone(did, { approve: dto.approve, by: auditActor(actor, dto.by), reason: dto.reason, criminalRecordClear: dto.criminalRecordClear });
    return this.drivers.decideKyc(did, dto.approve, auditActor(actor, dto.by), dto.reason, dto.criminalRecordClear);
  }

  /**
   * 2026-12-06 — STOP THIS DRIVER (the owner: "fix all as recommended", the first). It was `fleet/drivers/:did/suspend`: no
   * reason, nobody named, nobody told, no way back, and the account marked as closed. Now: why, from a staff member's own
   * sign-in on a live server. No counter hands the driver anything and no shift starts until somebody lets them drive again.
   * A shift under way is ended now, as a lapsed paper ends one. The driver and their office are told why, never who.
   */
  @Roles('operator')
  @Post('fleet/drivers/:did/stop')
  stopDriver(@Param('did') did: string, @Body() dto: BadgePhotoReasonDto, @Actor() actor: IntrospectionResult) {
    const d = this.drivers.stopDriver(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed')));
    // 2027-01-01 — the console goes through the stop desk now (stop-desk.controller.ts); a page open since before still comes here, and what
    // this driver had claimed and not fetched is offered to others at once from here too.
    this.dispatch.releaseClaimsOf(did);
    const onShift = Boolean(this.fleet.activeForDriver(did));
    if (onShift) {
      const shift = this.fleet.endSession(did, undefined, 'staffStop');
      // 2026-12-17 — the bags aboard are kept aboard by staff (E13): each parcel's step, and each bag's next place told.
      this.leftAboard?.record(did, { assignmentId: shift.assignmentId, endedAt: shift.endedAt! }, { why: 'staff' });
    }
    return { did, stoppedByStaff: d.stoppedByStaff, shiftEnded: onShift };
  }

  /** 2026-12-06 — LET THEM DRIVE AGAIN: the stop lifted, with why, from a staff member's own sign-in; the driver and office told. */
  @Roles('operator')
  @Post('fleet/drivers/:did/drive-again')
  letDriverDriveAgain(@Param('did') did: string, @Body() dto: DriveAgainDto, @Actor() actor: IntrospectionResult) {
    this.drivers.letDriveAgain(did, dto.reason, namedStaff(actor, dto.by, said('refuse.controller.badgePhotoNamed')), Date.now(), dto.stoppedAt);
    return { did, stopped: false };
  }

  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/ping')
  pingDriver(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Body() dto?: DriverPingDto) {
    this.assertDriverActs(did, actor);
    // 2026-12-26 — in front, put away, or refused the phone's location: why a vehicle is quiet, on its office's live map.
    if (dto?.app) this.liveMap?.appSays(did, dto.app);
    // Their office is looking at it now: the phone reports where it is every few seconds for as long.
    return { ...this.driverFor(this.drivers.ping(did), actor), ...(this.liveMap?.lookedAt(did) ? { looking: true } : {}) };
  }

  // --- fleet: flexible driver ↔ vehicle coupling ---

  /**
   * The fleet office says WHICH VEHICLE a driver takes today. It starts no shift.
   *
   * This route was `couple`: the office started a shift for a driver who might not be there, and whatever was
   * loaded next was on that driver's name. The driver is responsible for their load, so only the driver says they
   * are at the wheel — from their own sign-in, with their PIN (start-session). The office's own decision is the
   * vehicle, and that is all this does: it heads the driver's list, and they are told.
   */
  @Roles('fleet_manager', 'operator')
  @Post('fleet/drivers/:did/vehicle-for-today')
  suggestVehicle(@Param('did') did: string, @Body() dto: SuggestVehicleDto, @Actor() actor: IntrospectionResult) {
    const driver = this.drivers.get(did); // 404 if unknown
    if (actor?.role !== 'operator' && !this.isFleetOffice(actor, driver.managerDid)) throw refused('FORBIDDEN', said('refuse.controller.thatDriverIsNotInYour'));
    return this.fleet.suggestVehicle(did, dto.vehicleId);
  }

  @Roles('driver', 'fleet_manager', 'operator')
  @Post('fleet/drivers/:did/uncouple')
  uncouple(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverInFleet(did, actor);
    // 2026-12-18 — who ended it, kept on the shift: the driver, their office, or staff.
    return this.fleet.uncouple(did, undefined, undefined, actor?.role === 'operator' ? 'staff' : actor?.did === did ? 'driver' : 'office');
  }

  /**
   * A fleet moves only its own drivers. These routes carried no label and no owner check, so any valid token
   * could couple, end or re-route anybody's shift — found while giving fleets lines of their own, which is
   * the moment "whose driver is this" started to decide which routes they may run.
   */
  private assertDriverInFleet(did: string, actor: IntrospectionResult): void {
    if (actor?.role === 'operator' || actor?.did === did) return;
    const driver = this.drivers.get(did);
    // The office, not a colleague: a fleet driver's token names the fleet too (see isFleetOffice).
    if (!this.isFleetOffice(actor, driver.managerDid)) throw refused('FORBIDDEN', said('refuse.controller.thatDriverIsNotInYour'));
  }

  /**
   * Driver starts a shift by scanning the vehicle's dashboard QR → couples them for the day.
   *
   * WITH THEIR PIN, when they start their own. The start of a shift is where the network writes down who is driving
   * which vehicle, and an open app is not proof of who is holding the phone: a colleague who picks up a phone left
   * signed in — in a cab, on a depot charger — must not be able to start a day's work in somebody else's name. The
   * same counter and lock as the door. Staff standing in name no PIN; they are not the driver and are audited as staff.
   * The fleet office cannot start one at all: it says which vehicle (vehicle-for-today) and the driver starts.
   */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/start-session')
  startSession(@Param('did') did: string, @Body() dto: StartSessionDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    if (actor?.role !== 'operator') {
      if (!actor?.personDid) throw refused('FORBIDDEN', said('refuse.controller.signInWithYourPhoneAnd'));
      if (!dto.pin?.trim()) throw refused('FIELD_REQUIRED', said('refuse.controller.enterYourPinToStartThe'), { field: 'pin' });
      this.persons.confirmPin(actor.personDid, dto.pin.trim());
    }
    // Naming a vehicle they have driven before is the same act as scanning it — the coupling rules (licence,
    // usable vehicle, nobody else on it) run either way. 2026-12-03 — but only one on their own list (driven before,
    // their own, or put there by their fleet for today): any other is scanned, or its plate typed with its check code.
    if (!dto.vehicleId?.trim() && !dto.vehicleQr?.trim()) throw refused('FIELD_REQUIRED', said('refuse.controller.scanTheVehicleQrOrPick'));
    if (dto.vehicleId?.trim() && actor?.role === 'driver') this.fleet.assertOnOwnList(did, dto.vehicleId.trim());
    // The odometer, read as the shift starts: a reading that cannot be kept is refused BEFORE the shift starts.
    const vehicleId = dto.vehicleId?.trim() || this.vehicles.byQr(dto.vehicleQr!)?.vehicleId;
    // 2026-12-04 — whose vehicle it is, before anything about it is said: another fleet's driver was told its last reading
    // and the company asking for its daily check (the review of 12-04).
    if (vehicleId) this.fleet.assertMayDrive(did, vehicleId);
    // 2026-12-23 — what the invoices of whoever we pay for it must carry comes before a shift. Never held back with goods still in their
    // hands: what is aboard is brought in first.
    if (this.selfBilling && !this.stillInHands(did)) this.selfBilling.assertMayStart(did);
    // The daily check a fleet asks for comes first: no check today, no shift — with its own code, so the app opens it.
    const unchecked = vehicleId ? this.care?.checkBlockerSaid(vehicleId) : undefined;
    if (unchecked) throw refused('VEHICLE_CHECK_NEEDED', unchecked);
    // A reading is the driver's word about the vehicle: staff standing in give none (the user, 2026-10-16).
    if (dto.odometerKm !== undefined && actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.staffStandingInGiveNoOdometer'), { field: 'odometerKm' });
    if (dto.odometerKm !== undefined && vehicleId && this.care) this.care.checkReading(vehicleId, dto.odometerKm);
    const shift = dto.vehicleId?.trim() ? this.fleet.couple(did, dto.vehicleId.trim(), undefined, dto.leg) : this.fleet.startSession(did, dto.vehicleQr!, dto.leg, dto.check);
    if (dto.odometerKm !== undefined && this.care) this.care.recordReading(shift.vehicleId, dto.odometerKm, { by: this.drivers.get(did).displayName, byDid: did, source: 'shift_start' });
    this.drivers.noteAppStart(did, 'shiftAt'); // 2026-12-30 — the first one only: their office saw how far they were until now
    return shift;
  }

  /** Anything still with the driver: a bag or a load they carry or are to collect, a parcel in their hands (as shift-keeping reads it). */
  private stillInHands(driverDid: string): boolean {
    const badge = this.drivers.get(driverDid).badgeId;
    return this.dispatch.claimsFor(driverDid).length > 0 || this.parcels.inHandsOf([driverDid, ...(badge ? [badge] : [])]);
  }

  /** The vehicles this driver has driven before — the "which one today?" list, before they reach the yard. */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/vehicles')
  driverVehicles(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertDriverReader(did, actor);
    return { vehicles: this.fleet.recentVehicles(did, sayWhyFor(req)) };
  }

  /**
   * Say (or re-say) where this shift is going. Re-declaring mid-shift is the normal case: a driver who has
   * reached Addis turns round, and the loads worth telling them about are now the ones on the road back.
   */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/leg')
  declareLeg(@Param('did') did: string, @Body() dto: DeclareLegDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.fleet.declareLeg(did, dto);
  }

  /**
   * 2026-12-22 — the road said is done: the driver reached its end and said so (the Driver app's arrival card). Its end and time are
   * kept for the fleet office; the shift goes on with no road.
   */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/leg/done')
  legDone(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.fleet.legDone(did);
  }

  /**
   * Switch off (or back on) the road we worked out from a load the driver took.
   *
   * A switch rather than a question. Taking a load already said where they are going, so asking again — in
   * a vehicle, at the moment they are least able to answer — would spend an interruption on something we
   * already know. This is the way back for the driver who was only doing that one bag as a favour.
   */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/derived-leg')
  setDerivedLeg(@Param('did') did: string, @Body() dto: DerivedLegDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.fleet.setDerivedLeg(did, dto.on);
  }

  /** The roads this driver has run before — offered instead of making them name two places every morning. */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/legs')
  driverLegs(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverReader(did, actor);
    return { legs: this.fleet.recentLegs(did) };
  }

  /**
   * Declare a PATCH instead of a road: "I take work within this many km of me". For a bike or a bajaj there
   * is no corridor to name — there is a district, and it moves with them.
   */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/area')
  declareArea(@Param('did') did: string, @Body() dto: DeclareAreaDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.fleet.declareArea(did, dto.radiusKm);
  }

  /**
   * Hold new offers for a while — lunch, a fare of their own, a puncture, the last hour of a long day.
   * Stops NEW work only: whatever they are already carrying is still theirs to hand over and deliver.
   * 2026-12-18 — or take a BREAK (`break`, with its minutes; shift-breaks.ts): free time that counts as a break, nothing rings while it lasts.
   */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/snooze')
  snoozeWork(@Param('did') did: string, @Body() dto: SnoozeDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.fleet.snooze(did, dto.minutes, dto.break === true);
  }

  /**
   * 2026-12-23 — "DID YOU REST?" (FleetService.answerRest): nothing was seen of them on an open shift for as long as a rest. Yes, and their
   * working day begins again where that silence ended; no, and their hours run on. The driver's own word and nobody else's: not their
   * office's, nor staff's. Answers with their hours as they now stand.
   */
  @Roles('driver')
  @Post('fleet/drivers/:did/rest/answer')
  answerRest(@Param('did') did: string, @Body() dto: AnswerRestDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    if (actor?.role !== 'driver') throw refused('FORBIDDEN', said('refuse.controller.onlyTheDriverSaysTheyRested'));
    this.fleet.answerRest(did, dto.rested);
    return this.fleet.hoursFor(did);
  }

  /** Take work again, now. */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/resume')
  resumeWork(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.fleet.resume(did);
  }

  /** Find work AROUND me rather than along a road — the same marketplace, matched by distance. */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/suggest-nearby')
  suggestNearby(@Param('did') did: string, @Body() dto: SuggestNearbyDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor); // it moves their dot on the map as well as reading offers
    this.fleet.reportLocation(did, dto.at); // where they say they are IS their live position
    const offers = this.dispatch.suggestNearby(did, dto.at, dto.radiusKm, Date.now(), dto.minEarn);
    return {
      remainingCapacityKg: this.dispatch.remainingCapacity(did),
      remainingTotes: this.dispatch.remainingTotes(did),
      offers,
      expected: [], // a consolidation lot is a truckload — never a patch rider's work
      // 2026-11-05 — parcels coming in at the shops around here, to take on ahead: a patch rider's work, exactly.
      ahead: this.pickupAhead?.nearPoint(did, dto.at, dto.radiusKm) ?? [],
      freightPaused: Boolean(this.ratings.loadsPaused(did)),
    };
  }

  /** 2026-11-05 — PRE-DROP-OFF: take on ahead what a shop has coming for one next stop — the room is held on the vehicle now. */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/ahead')
  takeOnAhead(@Param('did') did: string, @Body() dto: TakeOnAheadDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor); // their vehicle's room, nobody else's
    if (!this.pickupAhead) throw refused('NOT_FOUND', said('refuse.controller.takingParcelsOnAheadIsNot'));
    return this.pickupAhead.takeOn(did, dto.agentDid, dto.hopKey);
  }

  /** Let go what was taken on ahead: the room on the vehicle is free, and the parcels are anybody's again. */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/ahead/:promiseId/let-go')
  letGoAhead(@Param('did') did: string, @Param('promiseId') promiseId: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    if (!this.pickupAhead) throw refused('NOT_FOUND', said('refuse.controller.takingParcelsOnAheadIsNot'));
    return this.pickupAhead.letGo(did, promiseId);
  }

  /** Driver closes the shift → decouples driver + vehicle. */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/end-session')
  endSession(@Param('did') did: string, @Body() dto: EndSessionDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertDriverActs(did, actor);
    // 2026-12-16 — NOT WITH A CLOSED BOX ABOARD (E8): the driver takes it to its hub and has it scanned in first, refused in words before
    // anything ends. Staff standing in may still end it — the dispatcher's close-out with an exception — and the box stays with the driver,
    // on the console's Awaiting disposal as with them; a stop by staff or a lapsed paper ends a shift by its own door, never held up.
    if (actor?.role !== 'operator') this.closedBoxes?.assertNoneAboard(did);
    // 2026-12-17 — BAGS STILL ABOARD (E13, the owner: "allowed with a reason"): the driver says why in one tap, refused in words before
    // anything ends where they did not. Staff standing in are asked nothing; the bags are recorded as kept aboard by staff all the same.
    const staffEnds = actor?.role === 'operator';
    // 2026-12-17 (round 6) — an end the phone dated before work the driver did since (a load, a bag, a parcel scanned onto them or off
    // them) is not applied over it: refused in words, and the Driver app offers to end the shift now. First, so nothing else is asked.
    if (!staffEnds) this.leftAboard?.assertNotWorkedSince(did, dto?.observedAt, (since) => this.dispatch.loadActedSince(did, since));
    // 2026-12-18 (L97) — refused where the country allows no bags aboard overnight; where it asks, where they are kept.
    if (!staffEnds) this.leftAboard?.assertReason(did, dto?.leftAboard, dto?.leftAboardNote, dto?.keptWhere);
    const vehicleId = this.fleet.activeForDriver(did)?.vehicleId;
    // Round 24 — ended when the driver ended it, by their phone. Staff standing in end it now: the end is what the rest owed
    // is counted from, and only the driver's own phone says when they stopped.
    const shift = this.fleet.endSession(did, staffEnds ? undefined : dto?.observedAt, staffEnds ? 'staff' : 'driver');
    // Each bag kept aboard: a step on its parcels' trail, its next shop or hub told, and the morning's line for staff if still aboard.
    const kept = this.leftAboard?.record(did, { assignmentId: shift.assignmentId, endedAt: shift.endedAt! }, staffEnds || !dto?.leftAboard ? { why: staffEnds ? 'staff' : 'system' } : { why: dto.leftAboard, words: dto.leftAboardNote, keptWhere: dto.keptWhere }) ?? [];
    const ended = kept.length ? { ...shift, leftAboard: kept.map((k) => k.code) } : shift;
    // The odometer, read as the shift ends: kept if it can be, and the shift has ended either way.
    if (dto?.odometerKm === undefined || !vehicleId || !this.care) return ended;
    // Never in the way of ending — and staff standing in give no reading: it is not kept, and the answer says so.
    if (actor?.role === 'operator') return { ...ended, odometer: { kept: false, why: saidFor(req, said('refuse.vehicleCare.staffGiveNoReading')) } };
    return { ...ended, odometer: this.care.recordEndReading(vehicleId, dto.odometerKm, { by: this.drivers.get(did).displayName, byDid: did }, Date.parse(ended.endedAt!), sayWhyFor(req)) };
  }

  /**
   * "Do not wake me for less than this", all in, for both bags and freight.
   *
   * A STANDING setting on the driver, not a filter on a search. The list views already had a minimum, but
   * it was a box typed into the request — so the one surface that speaks first, the lock-screen nudge off
   * a GPS fix, had nothing to read and applied none. A driver could set a minimum, watch the list obey it,
   * and still be interrupted at the wheel for a job beneath it.
   */
  /**
   * A DRIVER RIDING FOR THEMSELVES SENDS THEIR INSURANCE POLICY (the user, 2026-10-28: "Someone willing to invest in it should
   * be rewarded for it"): the loads whose sender asks for cover open to them once staff have read it. Their own act — staff,
   * who pass every role check, are refused by name: the checker never supplies the thing checked.
   */
  @Roles('driver')
  @Post('fleet/drivers/:did/cover')
  sendDriverCover(@Param('did') did: string, @Body() dto: SendDriverCoverDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.onlyTheDriverSendsTheirOwn'));
    this.assertDriverActs(did, actor); // and nobody else's sign-in
    // The cover on record until this one is read: who of us read it is staff's alone (driver-shown.ts).
    return { cover: driverShown(this.drivers.sendCover(did, dto)).cover };
  }

  /** Staff record a driver's cover off the policy the driver sent: what for, up to how much a load, until when. */
  @Roles('operator')
  @Post('fleet/drivers/:did/cover/record')
  recordDriverCover(@Param('did') did: string, @Body() dto: RecordDriverCoverDto, @Actor() actor: IntrospectionResult) {
    return { cover: this.drivers.recordCover(did, dto, auditActor(actor)).cover, proven: this.drivers.coverOf(did) ?? null };
  }

  /** The policy a driver sent is not accepted, with the reason they are shown. */
  @Roles('operator')
  @Post('fleet/drivers/:did/cover/refuse')
  refuseDriverCover(@Param('did') did: string, @Body() dto: RefuseLicenceRenewalDto, @Actor() actor: IntrospectionResult) {
    return { cover: this.drivers.refuseCover(did, dto.reason, auditActor(actor, dto.by)).cover };
  }

  /** Where a driver riding for themselves is, as the carrier on its notes: an address, or a pin of its station (2026-10-28). */
  @Roles('driver')
  @Post('fleet/drivers/:did/carrier-place')
  setCarrierPlace(@Param('did') did: string, @Body() dto: CarrierPlaceDto, @Actor() actor: IntrospectionResult) {
    // The carrier's own to give: staff pass every role check, so they are refused by name — they write nothing in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCarrierGivesItsOwnAddress'));
    this.assertDriverActs(did, actor); // and never the office's: only the driver, riding for themselves
    return { carrierPlace: this.drivers.setCarrierPlace(did, dto).carrierPlace };
  }

  /**
   * 2026-11-13 — WHO WORKS WITH THE DRIVER (unusual loads, U1: "a driver's profile says which of these they can bring"): the
   * helpers who come along on a job, none, one or two. The driver's own word, from their own sign-in.
   */
  @Roles('driver')
  @Put('fleet/drivers/:did/helpers')
  setDriverHelpers(@Param('did') did: string, @Body() dto: DriverHelpersDto, @Actor() actor: IntrospectionResult): { helpers: number } {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.whoWorksWithADriverIs'));
    this.assertDriverActs(did, actor);
    return { helpers: this.drivers.setHelpers(did, dto.helpers).helpers ?? 0 };
  }

  /**
   * 2026-12-03 — "LOADS NEAR ME" AS THE DRIVER SET IT, kept on their account: how far it looks, and the least a load must pay.
   * Their own, as who works with them is — never staff's to set. Read back with their session (`near`).
   */
  @Roles('driver')
  @Put('fleet/drivers/:did/near')
  setDriverNear(@Param('did') did: string, @Body() dto: NearSettingDto, @Actor() actor: IntrospectionResult): NearSetting {
    this.assertDriverActs(did, actor);
    return this.drivers.setNear(did, dto.radiusKm, dto.minEarn).near!;
  }

  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/min-earn')
  setNudgeMinEarn(@Param('did') did: string, @Body() dto: NudgeMinEarnDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor); // the driver's own floor — never the office's to set
    return this.driverFor(this.drivers.setNudgeMinEarn(did, dto.amount), actor);
  }

  /** 2026-12-18 (L97) — the rule for bags kept aboard overnight in the country this driver works in, where it differs from the default. */
  private bagsOvernightFor(did: string): BagsOvernight | undefined {
    let rule: BagsOvernight;
    try {
      rule = bagsOvernightOf(this.drivers.countryOfWork(did));
    } catch {
      return undefined;
    }
    return rule.allowed && !rule.askWhereKept ? undefined : rule;
  }

  /** The driver's current shift session (active coupling + vehicle), or { active:false } off duty.
   *
   *  Carries WHY TODAY WAS QUIET, split by cause. A setting that silences a phone without ever saying so is
   *  how somebody hears nothing for a week and blames the network — so the two things the network knows and
   *  was never saying, their own floor and their own rate, travel with the card that shows them.
   *
   *  And THE MONEY everything priced for this driver is in — a load on the board, an offer, their own loads, what
   *  they earned: the money of the company that pays them (`rateCurrencyForDriver`). Said once, here, so that no
   *  figure on their screens is a bare number. Absent where no company of ours pays them: their price is then what
   *  they agree with the shipper, in whatever money that is. */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/session')
  driverSession(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverReader(did, actor);
    const currency = this.drivers.rateCurrencyForDriver(did);
    // The pass a counter scans goes to the driver's own sign-in only — never to their office or to staff, who read
    // this same session: what only the driver can do needs something only the driver holds.
    const handoverPass = actor?.role === 'driver' && actor.did === did ? this.fleet.handoverPassFor(did) : undefined;
    // 2026-12-03 — and what its QR code holds: the pass with this shift's secret, which the six digits read out do not carry.
    const handoverQr = handoverPass ? this.fleet.handoverQrFor(did) : undefined;
    // 2026-12-23 — their app opened on a shift silent for as long as a rest: whether they rested is asked (VehicleStandstillService.openedApp).
    if (actor?.role === 'driver' && actor.did === did) this.standstill?.openedApp(did);
    // FP8 — the shift clock rides with the session: the home screen reads it without a second call.
    // Round 11 — and whether their fleet's own system is told where they are: the fleet's choice, and the driver knows it.
    const positionsTo = this.fleetHooks?.positionsTo(did);
    // Round 16 — and how long the vehicle may stand still away from a stop before their fleet is told: the driver knows it.
    const standstillMin = this.standstill?.watchedFor(did);
    // Round 17 — and how long their phone may say nothing on a shift before their fleet is told.
    const silentMin = this.standstill?.silenceFor(did);
    // 2026-11-13 — and who works with them on a job: loads whose ends leave people to bring are offered by it (unusual loads).
    const me = this.drivers.list().find((d) => d.did === did);
    const helpers = me?.helpers;
    // 2026-12-03 — and "Loads near me" as they set it: a new phone has it at once.
    const near = me?.near;
    // 2026-12-08 — the vehicle on the shift without a name of SeeBuyGet staff on what it takes (vehicleFor; the staff-names sweep).
    const session = this.fleet.sessionFor(did);
    const themselves = actor?.role === 'driver' && actor.did === did;
    const mapOn = Boolean(me?.managerDid && this.liveMap?.onFor(me.managerDid));
    const sees = themselves ? 'all' : actor?.role === 'operator' ? 'staff' : mapOn || !this.liveMap ? 'all' : 'hidden';
    const shown = {
      ...session,
      ...('vehicle' in session && session.vehicle ? { vehicle: this.vehicleFor(session.vehicle, actor) } : {}),
      ...('assignment' in session && session.assignment ? { assignment: shiftFor(session.assignment, sees) } : {}),
    };
    // 2026-12-26 — to the driver: that their office sees where they are while the shift runs.
    const officeSees = themselves && session.active && mapOn ? { officeSees: true } : {};
    // 2026-12-18 — the break running, and — to the driver's own sign-in only — whether one is due (shift-breaks.ts).
    const onBreak = this.fleet.breakFor(did, actor?.role === 'driver' && actor.did === did);
    const breakShown = onBreak && (onBreak.until || onBreak.due) ? { break: onBreak } : {};
    // 2026-12-18 (L97) — the country's rule for bags kept aboard overnight, where it is not the default: "End your shift?" says it before
    // anything is sent — an end made with no signal included.
    const bagsRule = this.bagsOvernightFor(did);
    return { ...shown, ...officeSees, ...breakShown, ...(bagsRule ? { bagsOvernight: bagsRule } : {}), ...(helpers ? { helpers } : {}), ...(near ? { near } : {}), quiet: this.dispatch.quietReport(did), hours: this.fleet.hoursFor(did), ...(currency ? { currency } : {}), ...(handoverPass ? { handoverPass } : {}), ...(handoverQr ? { handoverQr } : {}), ...(positionsTo ? { positionsToFleetSystem: positionsTo } : {}), ...(standstillMin ? { standstillWatchMin: standstillMin } : {}), ...(silentMin ? { silentWatchMin: silentMin } : {}) };
  }

  @Roles('driver', 'fleet_manager', 'operator')
  @Post('fleet/drivers/:did/assign-corridor')
  assignDriverCorridor(@Param('did') did: string, @Body() dto: AssignCorridorDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverInFleet(did, actor);
    return this.fleet.assignCorridor(did, dto.corridorId);
  }

  /** Who is on which vehicle, and where they last were: a fleet office reads its own drivers' shifts, network staff read them all. */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/assignments')
  listAssignments(@Actor() actor: IntrospectionResult, @Query('status') status?: string) {
    // It answered any sign-in with every shift of every fleet — a shop, a store or another fleet's office could
    // follow any driver's position. (The same defect as the driver list: see listFleetDrivers.)
    const all = this.fleet.list({ status: status as never });
    if (actor?.role === 'operator') return all.map((a) => shiftFor(a, 'staff'));
    const fleet = actingTenant(actor);
    if (!fleet) throw refused('FORBIDDEN', said('refuse.controller.theShiftListBelongsToA'));
    const own = new Set(this.drivers.list({ managerDid: fleet }).map((d) => d.did));
    // 2026-12-26 — and no place in a country that keeps an office from seeing where its drivers are (live_map).
    const sees = this.liveMap && !this.liveMap.onFor(fleet) ? 'hidden' : 'all';
    return all.filter((a) => own.has(a.driverDid)).map((a) => shiftFor(a, sees));
  }

  // --- PUDO outbound totes + the dispatch marketplace (opportunistic line-haul) ---

  /**
   * Register a fresh tote at a PUDO so the agent can bag outbound parcels.
   *
   * With a `destZone` the bag is opened AND addressed in one step, which is what a counter actually
   * needs — a bag with no destination cannot take a parcel, so making the shop do it in two calls only
   * created a state where the bag exists and is useless. Without one, the original register-only
   * behaviour is unchanged.
   */
  @Roles('agent', 'operator')
  @Post('agents/:did/totes')
  @AtTheCounter()
  registerAgentTote(@Param('did') did: string, @Body() dto: OpenBagDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    this.assertAgentActs(did, actor);
    // Every field is optional, so a bodyless call still means "just a bare tote" — and unlike a union
    // type, this one the schema emitter can actually describe.
    if (dto?.destZone) return this.mdps.openShopBag(did, dto.destZone);
    this.agents.get(did); // 404 if unknown
    return this.totes.register(did);
  }

  /** Publish a filling tote to the claim marketplace early (before it is full / 24 h). */
  @Roles('agent', 'mdp', 'operator')
  @Post('totes/:code/release')
  @AtTheCounter()
  releaseTote(@Param('code') code: string, @Actor() actor?: IntrospectionResult) {
    // 2026-12-09 — a counter's bags are its own people's work (the owner's rule, S9): staff read them and work none in its name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aCounterWorksItsOwnBags'));
    return this.dispatch.release(code);
  }

  /** Sweep: publish every tote that is full or has waited ≥ 24 h. The network's own sweep, run by staff: it took any valid token. */
  @Roles('operator')
  @Post('dispatch/publish-ready')
  publishReady() {
    return { published: this.dispatch.publishReady() };
  }

  /**
   * 2026-11-24 — WHEN A PERSON MAY PAY FOR A LOAD PICKED UP AT THIS PIN (route plan part 9): at pickup, now and held until delivery,
   * or directly to the driver. The Send app asks before the person posts; how each is paid is the country's.
   */
  @SignedIn()
  @Get('dispatch/freight/pay-ways')
  async loadPayWays(@Query('lat') lat: string, @Query('lng') lng: string) {
    const at = { lat: Number(lat), lng: Number(lng) };
    if (!Number.isFinite(at.lat) || !Number.isFinite(at.lng) || Math.abs(at.lat) > 90 || Math.abs(at.lng) > 180) throw refused('VALIDATION_FAILED', said('refuse.controller.giveThePickupSPin'), { field: 'lat' });
    const country = await this.loadPosting!.countryOf(at);
    if (!country) return { ways: ['direct'] };
    return { country, ways: this.loadPosting!.payWaysIn(country) };
  }

  /** Register a bulk freight job (trucks only) into the same marketplace as totes. */
  @SignedIn()
  @Post('dispatch/freight')
  async registerFreight(@Body() dto: RegisterFreightDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — S5 and S7 (the owner: "refuse staff acting for a company"; "Only a sender can declare what's on their CMR"): a
    // load is posted by its sender, signed in as itself. Staff post none, in anybody's name.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aLoadIsPostedByItsSender'));
    // One way to post a load, whoever posts it: a person here, or a business's own system with its key (LoadPostingService).
    // 2026-12-27 — a person's pins may be in any country: which, is asked of the map service first.
    return this.loadPosting!.post(await this.loadPosting!.withItsCountries(dto, actor), actor);
  }

  @Roles('operator')
  @Get('dispatch/freight')
  listFreight(@Query('status') status?: string) {
    // P1 — an order under a contract is the two parties' and that fleet's, never part of a list anybody may read.
    return this.dispatch.listFreight({ status: status as never }).filter((f) => !this.dispatch.isPrivateOrder(f));
  }

  /**
   * FB1 — the open freight board: the whole market from where the operator is standing.
   *
   * Every load an operator cannot take comes back MARKED rather than removed, because the loads you cannot
   * take are the ones that tell you what to buy. `radiusKm` is the OPERATOR's own filter — omit it and the
   * answer is the entire market, with no 15 km clamp anywhere near it (that number governs interruptions,
   * and browsing is not an interruption).
   */
  @SignedIn()
  @Get('dispatch/board')
  freightBoard(@Query() q: FreightBoardQueryDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): FreightBoardResponse {
    // Judged against the caller's own vehicle unless an operator names someone else's.
    // …and only an operator: a driver named in the request had the board answered for THEIR vehicle, reasons and all.
    const driverDid = actor?.role === 'operator' ? q.driverDid : actor?.did;
    const items = this.boardSaidIn(this.dispatch.board({ driverDid, from: { lat: Number(q.lat), lng: Number(q.lng) }, radiusKm: q.radiusKm, to: actor?.role === 'operator' ? 'office' : 'driver' }), req);
    return { items, total: items.length };
  }

  // ── The crowd-sourced road map ────────────────────────────────────────────────────────────────────
  //
  // Nobody sells bridge clearances for these corridors, so the fleet that needs the map builds it. The
  // asymmetry that governs the whole feature lives in the service; what the HTTP surface has to get right
  // is who may do which half. Reporting, confirming and refuting are a DRIVER's, from their own sign-in — anybody
  // else's account was one more vote (user, 2026-10-15: "only drivers can do what drivers can do"); the cost of a bad
  // report is a detour. CLEARING is operator-only, because it is
  // the one action that takes a warning off everybody's map.

  /**
   * One tap from the cab: there is something on this road.
   *
   * Who reported it comes from the token, never the body — a hazard map with self-asserted attribution is
   * one anybody can poison anonymously. Reports of the same obstacle from different laybys fold into one
   * constraint and count as corroboration; the service handles that, so the client may report freely.
   */
  @Roles('driver')
  @Post('route-constraints')
  reportConstraint(@Body() dto: ReportConstraintDto, @Actor() actor: IntrospectionResult): ConstraintView {
    const by = this.driverOnTheRoad(actor);
    // 2026-12-15 — kept with the reporting driver's country (their fleet's, else their own): whose staff clear it. None where unknown.
    return this.constraints.report({ kind: dto.kind, at: dto.at, value: dto.value, note: dto.note, photoRef: dto.photoRef, by, observedAt: dto.observedAt, country: this.drivers.homeCountryOf(by) });
  }

  /** A later passer-by agrees it is there. One vote each, and never the original reporter's own. */
  @Roles('driver')
  @Post('route-constraints/:id/confirm')
  confirmConstraint(@Param('id') id: string, @Body() dto: ConfirmConstraintDto, @Actor() actor: IntrospectionResult): ConstraintView {
    return this.constraints.confirm(id, this.driverOnTheRoad(actor), dto?.note, dto?.photoRef, dto?.observedAt);
  }

  /**
   * A driver says it is not there — and it KEEPS WARNING.
   *
   * Deliberately NOT a delete, and this endpoint is the reason the distinction has to survive the HTTP
   * layer too. Refuting moves a constraint to `disputed`, which still appears and still blocks, and puts
   * it in front of an operator. Letting the crowd remove a hazard would mean one mistaken tap — or one
   * driver who wanted a shorter route — could take a low bridge off everybody's map.
   */
  @Roles('driver')
  @Post('route-constraints/:id/refute')
  refuteConstraint(@Param('id') id: string, @Body() dto: RefuteConstraintDto, @Actor() actor: IntrospectionResult): ConstraintView {
    return this.constraints.refute(id, this.driverOnTheRoad(actor), dto.note, dto.photoRef, dto.observedAt);
  }

  /**
   * Who is voting about the road: a driver, from their own sign-in. Staff pass every role at the door, and a staff
   * account was one more vote; staff's own act here is CLEARING, below, with a reason that is kept.
   */
  private driverOnTheRoad(actor: IntrospectionResult): string {
    if (actor?.role !== 'driver' || !actor.did) throw refused('FORBIDDEN', said('refuse.controller.onlyADriverSaysWhatIs'));
    return actor.did;
  }

  /**
   * The operator clears it — the ONLY way a constraint stops warning, and operator-only for that reason.
   *
   * With a reason, always, and the reason is kept: "either forgive or regret and we don't want both".
   * A crowd-sourced hazard map must have an auditable way back, or it can never be corrected at all.
   */
  @Roles('operator')
  @Post('route-constraints/:id/clear')
  clearConstraint(@Param('id') id: string, @Body() dto: ClearConstraintDto, @Actor() actor: IntrospectionResult): ConstraintView {
    return this.constraints.clear(id, auditActor(actor, dto.by), dto.reason);
  }

  /** What is around here. Cleared constraints are gone; disputed ones are still shown, and say so. */
  @SignedIn()
  @Get('route-constraints')
  @AtTheCounter()
  constraintsNear(@Query() q: ConstraintsNearQueryDto): ConstraintsResponse {
    const items = this.constraints.near({ lat: Number(q.lat), lng: Number(q.lng) }, q.radiusKm);
    return { items, total: items.length };
  }

  /**
   * What sits on the corridor a driver is about to run.
   *
   * An empty list means only that nothing has been REPORTED on this line — never that the road is clear.
   * The board pairs this with a caveat it cannot switch off; a client rendering this list on its own must
   * carry the same warning, because absence of a report is not clearance.
   */
  @SignedIn()
  @Get('route-constraints/route')
  @AtTheCounter()
  constraintsAlongRoute(@Query() q: ConstraintsRouteQueryDto): RouteConstraintsResponse {
    const items = this.constraints.alongRoute(
      { lat: Number(q.fromLat), lng: Number(q.fromLng) },
      { lat: Number(q.toLat), lng: Number(q.toLng) },
    );
    return { items, total: items.length, basis: 'reported-by-drivers-never-surveyed' };
  }

  /** The operator's queue: live hazards somebody says are not there. Nothing else resolves these. */
  @Roles('operator')
  @Get('route-constraints/disputed')
  disputedConstraints(): ConstraintsResponse {
    const items = this.constraints.disputed();
    return { items, total: items.length };
  }

  /**
   * FB3b — the open market, to anyone at all.
   *
   * @Public, and that is the feature. The people who most need to know what freight moves on a corridor are
   * the ones who do not yet own a truck to move it with: an operator deciding what body to buy, someone
   * weighing up a move to another city (user, 2026-08-30). Requiring an account to answer that would put the
   * data behind exactly the door that keeps it from the people it is for.
   *
   * What is published is the WORK — bodies needed, equipment, weights, both distances, indicative money.
   * What is not is WHERE any single load sits: a town, a pin rounded to about 5 km, and no code, shop name
   * or description. Prices are the rates of the company of the country each load is picked up in, in its money,
   * and the response says so in `basis` rather than leaving a client free to render them as offers.
   */
  @Public()
  @Get('market')
  publicMarket(@Query() q: MarketQueryDto): MarketResponse {
    const items = this.dispatch.publicMarket({ from: { lat: Number(q.lat), lng: Number(q.lng) }, radiusKm: q.radiusKm });
    return { items, total: items.length, basis: 'indicative-country-rates' };
  }

  /**
   * FB4 — the market series: kilometres of each body ASKED FOR, against kilometres actually MOVED.
   *
   * @Public for the same reason the market board is, and more so. The list of open loads is a snapshot
   * anybody could assemble by watching; this is the shape of a market over time, and it is the thing nobody
   * else can hold, because it needs both halves — what shippers needed, and what the fleet that exists could
   * actually take. Giving it away is the moat, not a leak of one (user, 2026-08-30: entrepreneurs should get
   * that data from us, and that is how we become irreplaceable).
   *
   * Nothing here identifies a load, a shipper or a driver: it is counts and kilometres, bucketed by truck
   * body. That is what lets an aggregate be public where the individual rows behind it are coarsened.
   */
  @Public()
  @Get('market/series')
  marketSeries(@Query() q: MarketSeriesQueryDto): MarketSeries {
    const until = q.until ? Date.parse(q.until) : Date.now();
    // Twelve months back by default — the period the question is actually asked in ("yearly km of flatbed").
    const since = q.since ? Date.parse(q.since) : until - 365 * 24 * 3_600_000;
    if (!Number.isFinite(since) || !Number.isFinite(until) || since > until) {
      throw refused('INVALID_INPUT', said('refuse.controller.thePeriodMustStartBeforeIt'));
    }
    const from = q.lat != null && q.lng != null ? { lat: Number(q.lat), lng: Number(q.lng) } : undefined;
    return this.dispatch.marketSeries({ from, radiusKm: q.radiusKm, since, until });
  }

  /**
   * WHO CARRIED ON ONE LANE — the fleets, alphabetical, each with the public page it already has.
   *
   * NOT @Public, and the reason is the sentence directly above that makes the series public: "nothing here
   * identifies a load, a shipper or a driver". Naming the carriers on a lane identifies somebody, so it
   * cannot ride on that justification and does not try to. It is for people signed into the market —
   * network staff and the companies trading in it.
   *
   * It names WHOEVER THE NETWORK CONTRACTED WITH: the fleet that fielded the vehicle, or the owner-driver
   * who is their own. Both hold a handle and both get named — the alternative gives the incorporated an
   * address and the individual an anonymous residue, on a network built for informal carriers. A driver
   * EMPLOYED by a fleet is never named here: the load was taken from their fleet, and publishing an
   * employment record is the thing this network does not do.
   *
   * ALPHABETICAL, NEVER BY VOLUME. The same rule as the directory: this network states what it measured
   * and does not publish a ranking of the people in it. The counts are there because they are measured and
   * a reader can check them; the ORDER makes no claim.
   */
  @Roles('operator', 'entity_admin', 'business')
  @Get('market/lane-carriers')
  laneCarriers(@Query() q: LaneCarriersQueryDto): LaneCarriers {
    const until = q.until ? Date.parse(q.until) : Date.now();
    const since = q.since ? Date.parse(q.since) : until - 365 * 24 * 3_600_000;
    if (!Number.isFinite(since) || !Number.isFinite(until) || since > until) {
      throw refused('INVALID_INPUT', said('refuse.controller.thePeriodMustStartBeforeIt'));
    }
    this.handleDirectory.ensure();
    const found = this.dispatch.laneCarriage({ from: q.from, to: q.to, since, until });
    const carriers = found.carriers
      .map((c) => {
        // A fleet answers with its trading name; an owner-driver with their display name, which is the
        // non-PII label FleetDriver keeps precisely so there is something to say in public.
        const name =
          c.kind === 'fleet'
            ? (this.managers.list().find((m) => m.did === c.id)?.companyName ?? c.id)
            : (this.drivers.list().find((d) => d.did === c.id)?.displayName ?? c.id);
        const handle = this.handles.forId(c.id)?.handle;
        return { name, kind: c.kind, ...(handle ? { handle } : {}), loads: c.loads };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      lane: q.from + ' → ' + q.to,
      from: q.from,
      to: q.to,
      claimedLoads: found.claimedLoads,
      carriers,
      unattributedLoads: found.unattributedLoads,
      basis: 'Whoever claimed a load on this lane in this window — the fleet that fielded the vehicle, or the owner-driver who is their own. Alphabetical, and nothing here is a recommendation.',
    };
  }

  /**
   * The fee-response curve: what share of offers at each price were actually taken.
   *
   * Operator-gated, and not for drivers. It is a picture of how the whole market answers a price, and the
   * one legitimate use is deciding how dense the node network has to be — not telling any individual what
   * to charge. A driver's own view of the same machinery is their reach, on their own card.
   */
  @Roles('operator')
  @ApiQuery({ name: 'kind', required: false, enum: ['tote', 'freight'] })
  @Get('offers/response')
  offerResponse(@Query('kind') kind?: string) {
    const k = kind === 'tote' || kind === 'freight' ? kind : undefined;
    return this.dispatch.offerResponse({ kind: k });
  }

  /* ------------------------------------------- FB0c: negotiate before commit -- */

  /**
   * FB2b — the loads this shop or vendor posted, each with how many prices are waiting for an answer.
   *
   * Scoped at the source, never by filtering the public list: an operator may name another party, everyone
   * else is pinned to their own token.
   */
  @SignedIn()
  @Get('dispatch/posted')
  postedFreight(@Query('did') did: string | undefined, @Actor() actor: IntrospectionResult, @Query() q: ListQueryDto = {}): PostedFreightResponse {
    const who = actingDid(actor, did);
    // …and a store's own freight is recorded under its store id, so it is looked up under both.
    const store = this.vendors.byDid(who);
    // 2026-11-29 — the loads done for 60 days are in the archive: not among these unless asked for (older=1), and counted.
    const which = q.older ? 'all' : 'recent';
    // 2026-12-08 — staff naming a party read its loads whole; the party reads them without a name of staff (load-shown.ts).
    const reader = loadReaderOf(actor);
    const mine = store ? [...this.dispatch.postedBy(who, undefined, which, reader), ...this.dispatch.postedBy(store.vendorId, undefined, which, reader)] : this.dispatch.postedBy(who, undefined, which, reader);
    const older = q.older ? 0 : this.dispatch.postedOlderCount(who) + (store ? this.dispatch.postedOlderCount(store.vendorId) : 0);
    // …searched by what a load is known by, and by page when a page is asked for.
    const { items: rows, total } = listPage(mine, q, (r) => [r.code, r.description, r.destLabel, r.pickupLabel, r.orderRef, r.receiverName, r.status]);
    // Where its note is in the archive, once there is a copy this party may read: what the note's links hang on.
    // Said here so that no screen builds a document's id.
    // 2026-11-24 — a load paid first says whether paying asks a phone number: M-Pesa rings one, Mollie's page needs none (part 9).
    const asks = (r: (typeof rows)[number]) => (r.escrow && r.currency ? { ...r, payNeedsPhone: this.funding.needsPhone(r.currency) } : r);
    return { items: rows.map((r) => (this.archive.hasFor(boardDocId(r.freightId), who) ? { ...asks(r), noteId: boardDocId(r.freightId) } : asks(r))), total, ...(older ? { older } : {}) };
  }

  /** A driver names their price for a load posted 'negotiate'. Reserves nothing — the poster's accept claims it. */
  @Roles('driver', 'operator')
  @Post('dispatch/freight/:id/proposals')
  proposeForFreight(@Param('id') id: string, @Body() dto: ProposeFreightDto, @Actor() actor: IntrospectionResult) {
    return this.dispatch.propose({ freightId: id, driverDid: actingDid(actor, dto.driverDid), from: dto.from, price: dto.price, note: dto.note });
  }

  /** The prices offered on a load. Restricted to the side that can act on them — the poster, or an operator. */
  @SignedIn()
  @Get('dispatch/freight/:id/proposals')
  listFreightProposals(@Param('id') id: string, @Actor() actor: IntrospectionResult): FreightProposalsResponse {
    this.requireNegotiator(id, actor);
    // 2026-11-13 — a load paid first: what the person pays for each price, all in — one total, never the fee (part 3b).
    const f = this.dispatch.requireFreightPublic(id);
    const items = this.dispatch.proposalsFor(id);
    return { items: f.escrow ? items.map((p) => ({ ...p, charge: this.dispatch.chargeFor(id, p.counterTaken && p.counter ? p.counter.price : p.price) })) : items };
  }

  /** The poster takes a price — and that acceptance is what claims the load. */
  @SignedIn()
  @Post('dispatch/proposals/:id/accept')
  acceptFreightProposal(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.posterAnswers(id, actor);
    // 2026-11-13 — a load paid first is accepted by paying for it (part 3b): the load is committed when the money is in.
    if (this.dispatch.requireFreightPublic(this.dispatch.requireProposalPublic(id).freightId).escrow) throw refused('INVALID_STATE', said('refuse.controller.acceptItByPayingForIt'));
    return this.dispatch.acceptProposal(id);
  }

  /**
   * 2026-11-13 — THE POSTER ANSWERS A PRICE WITH ITS OWN (unusual loads, U4): the side that posted it, as for accepting. The
   * driver is told, and takes it or names another.
   */
  @SignedIn()
  @Post('dispatch/proposals/:id/counter')
  counterFreightProposal(@Param('id') id: string, @Body() dto: CounterProposalDto, @Actor() actor: IntrospectionResult) {
    this.posterAnswers(id, actor);
    return this.dispatch.counterProposal(id, { price: dto.price, ...(dto.note ? { note: dto.note } : {}), by: auditActor(actor) });
  }

  /**
   * 2026-11-13 — A PERSON PAYS FOR THEIR LOAD (part 3b): accepting a driver's price, or the driver having taken theirs back — M-Pesa
   * asks them for it, all in; held by our company until the load is delivered. Their own load, from their own sign-in.
   */
  @Roles('consumer')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('dispatch/freight/:id/pay')
  payForLoad(@Param('id') id: string, @Body() dto: LoadPayDto, @Actor() actor: IntrospectionResult): Promise<LoadPaymentView> {
    if (!this.loadPay || actor?.role !== 'consumer' || !actor.did) throw refused('FORBIDDEN', said('refuse.controller.aPersonPaysForTheirOwn'));
    return this.loadPay.pay(actor.did, id, { proposalId: dto.proposalId, phone: dto.phone });
  }

  /** What the person reads of their payment for a load: waiting, paid, not paid in time, money back. */
  @Roles('consumer')
  @Get('dispatch/freight/:id/payment')
  loadPayment(@Param('id') id: string, @Actor() actor: IntrospectionResult): LoadPaymentView {
    const view = actor?.did ? this.loadPay?.viewFor(actor.did, id) : undefined;
    if (!view) throw refused('NOT_FOUND', said('refuse.controller.noPaymentForThatLoad'));
    return view;
  }

  /**
   * Whoever posted it says it arrived: the driver may then deliver without the code. A person, a business, a shop's
   * counter (2026-11-15, the owner: "yes") — never staff in the sender's name.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/arrived')
  loadArrived(@Param('id') id: string, @Body() dto: LoadArrivedDto, @Actor() actor: IntrospectionResult): { confirmedAt: string } {
    if (actor?.role === 'operator' || !actor?.did) throw refused('FORBIDDEN', said('refuse.controller.whoeverSentItSaysItArrived'));
    // 2026-11-15 — a driver on the phone is not the receiver: the sender says they spoke to the receiver themselves (the owner:
    // "as recommended"). Refused before anything is checked or written.
    if (!dto?.spokeToReceiver) throw refused('FIELD_REQUIRED', said('refuse.controller.sayItArrivedOnlyOnceYou'), { field: 'spokeToReceiver' });
    if (actor.role === 'consumer' && this.loadPay && this.dispatch.requireFreightPublic(id).escrow) return this.loadPay.arrived(actor.did, id);
    const { did } = this.assertFreightSender(id, actor);
    return { confirmedAt: this.dispatch.posterSaysArrived(id, Date.now(), did) };
  }

  /**
   * 2026-11-16 — THE CODE EMAIL CAME BACK, AND THE POSTER NAMES ANOTHER ADDRESS (the owner: "a bounce deserves a notice"):
   * a person, a business or the counter that booked it — never staff in the sender's name. The code is emailed there.
   */
  @SignedIn()
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60 * 60)
  @Post('dispatch/freight/:id/receiver-email')
  loadReceiverEmail(@Param('id') id: string, @Body() dto: LoadReceiverEmailDto, @Actor() actor: IntrospectionResult): Freight {
    if (actor?.role === 'operator' || !actor?.did) throw refused('FORBIDDEN', said('refuse.controller.whoeverSentItNamesWhereIts'));
    this.assertFreightSender(id, actor);
    return this.dispatch.newReceiverEmail(id, dto.email);
  }

  /** 2026-11-13 — the driver takes the poster's price back: the load is theirs at it. Their own price, from their own sign-in. */
  @Roles('driver')
  @Post('dispatch/proposals/:id/take-counter')
  takeFreightCounter(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    if (actor?.role !== 'driver' || !actor.did) throw refused('FORBIDDEN', said('refuse.controller.onlyTheDriverWhoNamedThe'));
    return this.dispatch.takeCounter(id, actor.did);
  }

  /* ------------------------------------------- 2026-11-15 — the 24-hour hold and its protocol -- */

  /** Staff's queue: held loads with a problem reported, the record side by side, what the protocol says (H3). */
  @Roles('operator')
  @Get('holds')
  holdQueue(): HoldQueueResponse {
    return { items: this.dispatch.holdQueue() };
  }

  /** Apply the protocol: what the record says, confirmed by one member of staff. */
  @Roles('operator')
  @Post('holds/:freightId/apply')
  applyHold(@Param('freightId') freightId: string, @Body() dto: HoldStaffDto, @Actor() actor: IntrospectionResult): HeldPay {
    return this.dispatch.applyHoldProtocol(freightId, this.namedActor(actor, dto.by));
  }

  /** Go against the record: asked by one, with a reason everyone is shown; approved by a different member of staff. */
  @Roles('operator')
  @Post('holds/:freightId/override')
  overrideHold(@Param('freightId') freightId: string, @Body() dto: HoldOverrideDto, @Actor() actor: IntrospectionResult): HeldPay {
    const who = staffOf(actor, dto.by);
    return this.dispatch.proposeHoldOverride(freightId, { outcome: dto.outcome, reason: dto.reason, by: who.name, byKey: who.key });
  }

  @Roles('operator')
  @Post('holds/:freightId/override/approve')
  approveHoldOverride(@Param('freightId') freightId: string, @Body() dto: HoldStaffDto, @Actor() actor: IntrospectionResult): HeldPay {
    const who = staffOf(actor, dto.by);
    return this.dispatch.approveHoldOverride(freightId, who.name, who.key);
  }

  /** The driver answers a reported problem once, while their pay is held (H5). */
  @Roles('driver')
  @Post('dispatch/freight/:id/problem-answer')
  answerHeldProblem(@Param('id') id: string, @Body() dto: HoldAnswerDto, @Actor() actor: IntrospectionResult): HeldPay {
    if (actor?.role !== 'driver' || !actor.did) throw refused('FORBIDDEN', said('refuse.controller.theDriverWhoCarriedItAnswers'));
    return this.dispatch.answerHeldProblem(id, actor.did, { words: dto.words, ...(dto.photoRefs ? { photoRefs: dto.photoRefs } : {}) });
  }

  /** The loads this driver carried whose pay is held for a reported problem. */
  @Roles('driver')
  @Get('fleet/drivers/:did/held-problems')
  heldProblems(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return { items: this.dispatch.heldProblemsFor(did) };
  }

  /** The poster says no to one price. The load, and every other proposal on it, stay open. */
  @SignedIn()
  @Post('dispatch/proposals/:id/decline')
  declineFreightProposal(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.posterAnswers(id, actor);
    return this.dispatch.declineProposal(id);
  }

  /**
   * 2026-12-09 — A PRICE IS ANSWERED BY WHOEVER POSTED THE LOAD (the owner, S5: staff do not act for a company; as a carrier's
   * reservations): taken, answered with another or turned down from the poster's own sign-in. Staff read the prices
   * (listFreightProposals) and are refused here by name, before anything else is asked. A load nobody owns — a bulletin load
   * posted with no party — is nobody's to answer but the network's, and stays staff's as before.
   */
  private posterAnswers(proposalId: string, actor: IntrospectionResult): void {
    const freightId = this.dispatch.requireProposalPublic(proposalId).freightId;
    if (actor?.role === 'operator') {
      const f = this.dispatch.requireFreightPublic(freightId);
      if (f.postedByDid ?? f.shipperDid) throw refused('FORBIDDEN', said('refuse.controller.thePosterAnswersItsPrices'));
    }
    this.requireNegotiator(freightId, actor);
  }

  /** A driver pulls back their own price. */
  @Roles('driver', 'operator')
  @Post('dispatch/proposals/:id/withdraw')
  withdrawFreightProposal(@Param('id') id: string, @Body() dto: WithdrawProposalDto, @Actor() actor: IntrospectionResult) {
    return this.dispatch.withdrawProposal(id, actingDid(actor, dto.driverDid));
  }

  /**
   * Only the side that POSTED a load may read or answer the prices offered on it (or an operator).
   *
   * postedByDid first, then shipperDid: they are usually the same party but not always — a counter booking
   * has a shop that posted it and no shipper at all, because the customer's cash settles off-platform. A
   * bulletin freight has neither, and is an operator matter until someone owns it.
   */
  private requireNegotiator(freightId: string, actor: IntrospectionResult): void {
    if (actor?.role === 'operator') return;
    const f = this.dispatch.requireFreightPublic(freightId);
    const owner = f.postedByDid ?? f.shipperDid;
    // A store's diverted order records its STORE ID as shipper while the store signs in as its DID — compared
    // raw, no store could ever answer a price on its own freight. Found building the store's conversations.
    const ownerDid = !f.postedByDid && owner && this.vendors.has(owner) ? this.vendors.get(owner).did : owner;
    if (!ownerDid || !actor?.did || actor.did !== ownerDid) throw refused('FORBIDDEN', said('refuse.controller.onlyTheShipperWhoPostedThis'));
  }

  /**
   * Bulk freight pickup (claimed → in_transit). The driver is verified against claimedBy.
   *
   * WHO THE DRIVER IS comes from the sign-in, never from the request: these four took any valid token and a driver
   * typed into the body, so anybody who knew which driver had claimed a load could mark it picked up, delivered or
   * failed in that driver's name. Network staff standing in name the driver.
   */
  @Roles('driver', 'operator')
  @Post('dispatch/freight/:id/pickup')
  freightPickup(@Param('id') id: string, @Body() dto: FreightActionDto, @Actor() actor: IntrospectionResult) {
    return this.dispatch.pickupFreight(id, actingDid(actor, dto.driverDid), { confirmed: dto.confirmed, securementPhotoId: dto.securementPhotoId, reservations: dto.reservations, seals: dto.seals, observedAt: dto.observedAt, inspection: dto.inspection, ...(dto.countedPieces !== undefined ? { countedPieces: dto.countedPieces } : {}), ...(dto.scannedPackages ? { scannedPackages: dto.scannedPackages } : {}), ...phoneAtHandover(actor, dto.position) });
  }

  /** Bulk freight delivery (in_transit → delivered; releases the driver's reserved capacity). */
  @Roles('driver', 'operator')
  @Post('dispatch/freight/:id/deliver')
  freightDeliver(@Param('id') id: string, @Body() dto: FreightActionDto, @Actor() actor: IntrospectionResult) {
    return this.dispatch.deliverFreight(id, actingDid(actor, dto.driverDid), { confirmed: dto.confirmed, receiverName: dto.receiverName, podPhotoId: dto.podPhotoId, remarks: dto.remarks, exceptions: dto.exceptions, sealsAtDelivery: dto.sealsAtDelivery, observedAt: dto.observedAt, ...(dto.terminalReceipt ? { terminalReceipt: dto.terminalReceipt } : {}), ...(dto.deliveryCode ? { deliveryCode: dto.deliveryCode } : {}), ...(dto.nameChecked ? { nameChecked: true } : {}), ...(dto.paidSeen ? { paidSeen: true } : {}), ...(dto.scannedPackages ? { scannedPackages: dto.scannedPackages } : {}), ...(dto.packagesByHand ? { packagesByHand: true } : {}), ...phoneAtHandover(actor, dto.position) });
  }

  /**
   * FP3 — the sender withdraws a load before the goods are taken over. The poster, the shipper (a store's order
   * under its store id) or staff; anybody else is told the load does not exist. Answers with the outcome, never
   * the freight record (it carries the buyer's hash).
   */
  @SignedIn()
  @Post('dispatch/freight/:id/cancel')
  freightCancel(@Param('id') id: string, @Body() dto: CancelFreightDto, @Actor() actor: IntrospectionResult): FreightCancelledResponse {
    const { did, role } = this.assertFreightSender(id, actor);
    const done = this.dispatch.cancelFreight(id, { did, role }, dto.reason);
    return { freightId: done.freightId, code: done.code, status: done.status, cancelledAt: done.cancelledAt ?? new Date().toISOString(), ...(done.cancellation?.refunded != null ? { refunded: done.cancellation.refunded } : {}) };
  }

  /**
   * 2026-12-29 — A LOAD NO DRIVER TOOK, OFFERED AGAIN with one thing changed: more money, a price each driver names, or another day
   * (load-untaken.ts). The sender's own word: staff who see it waiting call the sender, or a fleet, and change nothing in its name.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/offer-again')
  freightOfferAgain(@Param('id') id: string, @Body() dto: OfferAgainDto, @Actor() actor: IntrospectionResult): OfferedAgain {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.whatIsOfferedIsTheSenders'));
    this.assertFreightSender(id, actor);
    return this.dispatch.offerAgain(id, dto);
  }

  /** FP3 — the poster, the shipper (a store's order under its store id) or staff; anybody else is told the load does not exist. */
  /**
   * CL1 — WHO MAY OPEN A CLAIM ON THIS LOAD. The defect this slice exists to close.
   *
   * Until now this was assertFreightSender, which assumed the sender still carried the risk when the goods
   * were damaged. Under a C term they do not: the seller pays the carriage to the destination while risk
   * passed to the buyer at origin, so a loss in transit belongs to the receiver and the sender is being
   * handed money for goods that were not theirs. Since the carrier clawback shipped, that mistake takes pay
   * off a driver.
   *
   * So standing follows the agreed term. No term recorded means the sender, which is what every load already
   * on the record is entitled to and is what keeps this change from rewriting history.
   *
   * Where the receiver owns the loss and this load records no receiver we can recognise, the refusal SAYS SO
   * rather than failing quietly — a walk-in receiver with no account is a real case, and §11 of the design
   * note carries it as open.
   */
  private assertFreightClaimant(freightId: string, actor: IntrospectionResult): { did: string; why: string } {
    const f = this.dispatch.requireFreightPublic(freightId);
    const standing = this.dispatch.claimantOf(f);
    if (actor?.role === 'operator') return { did: actor.did ?? 'operator', why: standing.why };
    if (standing.party === 'sender') return { did: this.assertFreightSender(freightId, actor).did, why: standing.why };
    // Inbound, reading A: a load sent to a business's receiving point records that business — a receiver we can
    // identify. Under a term that passed the risk at the origin it claims, from its own sign-in (a viewer is refused
    // before this, as everywhere a business changes something).
    if (f.receiver && actor?.role === 'business' && actor.did && this.notes.isConsignee(f, actor.did)) return { did: actor.did, why: standing.why };
    // A freight records its buyer as the number they gave — and, once one is certain, the account that number was —
    // and never as a party, so that is the only honest way to recognise the receiver.
    if (!f.buyerPhoneHash) {
      throw refused(
        'NOT_THE_CLAIMANT',
        said('refuse.controller.claimNoReceiverWeKnow', { why: this.dispatch.claimantWhySaid(f) }),
      );
    }
    const mine = actor?.did ? this.accounts.phoneHashForDid(actor.did) : undefined;
    // By the account where the order belongs to one: a sign-in that moved to a new number is still the receiver, and
    // whoever has the old number now is not.
    if (!mine || !isFor(this.dispatch.buyerOf(f), { phoneHash: mine, personDid: this.persons.findByHash(mine)?.personDid })) {
      throw refused('NOT_THE_CLAIMANT', said('refuse.controller.claimSignInAsReceiver', { why: this.dispatch.claimantWhySaid(f) }));
    }
    return { did: actor.did!, why: standing.why };
  }

  private assertFreightSender(freightId: string, actor: IntrospectionResult): { did: string; role: 'shipper' | 'operator' } {
    const f = this.dispatch.requireFreightPublic(freightId);
    const did = actor.did;
    if (actor.role === 'operator') return { did: did ?? 'operator', role: 'operator' };
    const store = did ? this.vendors.byDid(did) : undefined;
    // 2026-11-15 — and the person who paid for it first (a load to their own door): they report a problem in the hold.
    const mine = Boolean(did) && (f.postedByDid === did || f.shipperDid === did || (store != null && f.shipperDid === store.vendorId) || this.dispatch.isPrepaidPayer(f, did!));
    if (!mine || !did) throw refused('NOT_FOUND', said('refuse.controller.freightNotFound'));
    return { did, role: 'shipper' };
  }

  /** FP3b — the driver stood at the door and could not hand over. The load stays on the van; the sender is told. */
  @Roles('driver', 'operator')
  @Post('dispatch/freight/:id/delivery-failed')
  freightDeliveryFailed(@Param('id') id: string, @Body() dto: FreightDeliveryFailedDto, @Actor() actor: IntrospectionResult) {
    return this.dispatch.failDelivery(id, actingDid(actor, dto.driverDid), { outcome: dto.outcome, note: dto.note, ...phoneAtHandover(actor, dto.position) });
  }

  /**
   * REFUSED AT THE DOOR (the user, 2026-10-27): the sender decides what happens to the goods — back to where they were
   * picked up, to another place it names, or given up — and pays the way; the driver holding them carries them on. The
   * sender's own word: staff decide nothing in its name.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/refusal')
  decideFreightRefusal(@Param('id') id: string, @Body() dto: DecideRefusalDto, @Actor() actor: IntrospectionResult): RefusalDecidedView {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.whatHappensToRefusedGoodsIs'));
    const { did } = this.assertFreightSender(id, actor);
    const f = this.dispatch.decideRefusal(id, did, { choice: dto.choice, destLabel: dto.destLabel, destLocation: dto.destLocation, contactName: dto.contactName, contactPhone: dto.contactPhone });
    return { freightId: f.freightId, code: f.code, status: f.status, refusal: f.refusal! };
  }

  /**
   * THE SHIPPER ANSWERS A DRIVER'S "NOT PAID" (the user, 2026-10-27: "build the shipper answer as a fair principle"): it paid,
   * with a reference that can be checked. The sender's own word, signed in as the sender: staff answer nothing in its name.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/not-paid-direct/answer')
  answerNotPaidFreight(@Param('id') id: string, @Body() dto: AnswerNotPaidDto, @Actor() actor: IntrospectionResult) {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.whetherALoadWasPaidIs'));
    this.assertFreightSender(id, actor);
    const f = this.dispatch.answerNotPaidDirect(id, { reference: dto.reference, byName: actor?.actorName });
    return { freightId: f.freightId, code: f.code, paidDirectAnswer: f.paidDirectAnswer };
  }

  /** FP3b — the sender's claim against a delivered load: damaged, short, or not received. Answers with the claim, never the record. */
  @SignedIn()
  @Post('dispatch/freight/:id/claim')
  freightClaim(@Param('id') id: string, @Body() dto: OpenFreightClaimDto, @Actor() actor: IntrospectionResult): FreightClaimResponse {
    const { did } = this.assertFreightClaimant(id, actor);
    const f = this.dispatch.openFreightClaim(id, did, { kind: dto.kind, description: dto.description, photoRef: dto.photoRef });
    return { freightId: f.freightId, code: f.code, claim: f.claim! };
  }

  /** FP3b — the freight claims waiting on a person, oldest first. */
  @Roles('operator')
  @Get('freight-claims')
  freightClaims(): { claims: FreightClaimQueueRow[] } {
    return {
      claims: this.dispatch.openFreightClaims().map((f) => this.dispatch.freightClaimRowOf(f, { sender: this.freightSenderName(f), carrier: this.freightCarrierName(f) })),
    };
  }

  /** FP3b — decide one. Every ending carries a note the claimant is shown; an award only where a sister billed the load. */
  @Roles('operator')
  @Post('freight-claims/:id/resolve')
  resolveFreightClaim(@Param('id') id: string, @Body() dto: ResolveDisputeDto, @Actor() actor: IntrospectionResult): FreightClaimResponse {
    // 2026-12-08 — who decided is the signed-in staff member, as for a parcel's dispute; a typed name serves only the console's shared key.
    const f = this.dispatch.resolveFreightClaim(id, { ...dto, by: auditActor(actor, dto.by) });
    return { freightId: f.freightId, code: f.code, claim: f.claim! };
  }

  private freightSenderName(f: { shipperDid?: string; postedByDid?: string }): string {
    if (f.shipperDid && this.vendors.has(f.shipperDid)) return this.vendors.get(f.shipperDid).name;
    const did = f.postedByDid ?? f.shipperDid;
    if (did) {
      try {
        return this.agents.get(did).shopName;
      } catch {
        return did;
      }
    }
    return 'Sender not recorded';
  }

  private freightCarrierName(f: { claimedBy?: string }): string | undefined {
    if (!f.claimedBy) return undefined;
    try {
      return this.drivers.get(f.claimedBy).displayName;
    } catch {
      return f.claimedBy;
    }
  }

  /** S33b — log a temperature reading for a cold-chain freight in transit (a breach flags it for the tower). */
  /**
   * FP2 — THE CONSIGNMENT NOTE of a load, as data. Read by the sender, the carrier (driver or their fleet) and network
   * staff; anybody else is told the load does not exist. The CMR layout everywhere, the CMR itself across a border.
   */
  @SignedIn()
  @Get('dispatch/freight/:id/consignment-note')
  @AtTheCounter()
  consignmentNote(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    // The business a load was sent to reads ITS copy (no carriage price) — frozen, once there is one.
    if (this.notes.readerOf(id, actor).copy === 'consignee') return this.archive.latestConsigneeCopy(id)?.note ?? this.notes.noteFor(id, actor, { consignee: true });
    // ONCE A COPY HAS BEEN FROZEN, THAT IS THE NOTE. A live re-render against today's facts is not the
    // document anybody signed — see note-archive.types.ts. Before the goods move there is nothing to
    // freeze, and the load's own record is the only truth there is.
    return this.archive.latestForFreight(id)?.note ?? this.notes.noteFor(id, actor);
  }

  /** The same note as a printable page. */
  @SignedIn()
  @Get('dispatch/freight/:id/consignment-note.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  @AtTheCounter()
  consignmentNoteHtml(@Param('id') id: string, @Actor() actor: IntrospectionResult): string {
    if (this.notes.readerOf(id, actor).copy === 'consignee') return this.notes.htmlFor(this.archive.latestConsigneeCopy(id)?.note ?? this.notes.noteFor(id, actor, { consignee: true }));
    return this.notes.htmlFor(this.archive.latestForFreight(id)?.note ?? this.notes.noteFor(id, actor));
  }

  /**
   * 2026-12-23 — ONE OF THE PHOTOGRAPHS ITS NOTE NAMES (load-photos.ts), for the readers of the note: whoever sent the load sees the goods
   * as loaded and as delivered, and the business it was sent to how they came. A picture that is not this load's is as absent as one that
   * never was. Never staff here: they open a picture through the door of the record they decide on (media.controller.ts).
   */
  @SignedIn()
  @Get('dispatch/freight/:id/photos/:mediaId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @AtTheCounter()
  loadPhoto(@Param('id') id: string, @Param('mediaId') mediaId: string, @Query('variant') variant: string | undefined, @Actor() actor: IntrospectionResult): StreamableFile {
    if (actor?.role === 'operator') throw refused('NOT_FOUND', said('refuse.mediaDoor.noSuchMedia'));
    const { f, copy } = this.notes.readerOf(id, actor);
    if (!loadPhotosOf(f, copy).some((p) => p.mediaId === mediaId)) throw refused('NOT_FOUND', said('refuse.mediaDoor.noSuchMedia'));
    const { bytes, contentType } = this.media.blob(mediaId, variant === 'thumb' ? 'thumb' : 'full');
    return new StreamableFile(bytes, { type: contentType });
  }

  /* ------------------------------------------------------------ THE SHIPMENT ARCHIVE -- */

  /**
   * EVERY CONSIGNMENT NOTE THE CALLER WAS A PARTY TO — searchable, filterable, paginated.
   *
   * Countries that require transport documents to be kept require them to be findable; an archive nobody
   * can search is a drawer nobody can produce. No `:did` in the path: a document's readers were frozen
   * WITH it, so the archive answers for whoever is asking rather than for a relationship looked up today.
   */
  @SignedIn()
  @Get('consignment-notes')
  noteArchive(@Query() query: NoteArchiveQueryDto, @Actor() actor: IntrospectionResult) {
    return this.archive.register(actor, query);
  }

  /** The whole match as a spreadsheet — every page, current filters, never just the page in front of them. */
  @SignedIn()
  @Get('consignment-notes/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="consignment-notes.csv"')
  noteArchiveExport(@Query() query: NoteArchiveQueryDto, @Actor() actor: IntrospectionResult): string {
    return this.archive.registerCsv(actor, query);
  }

  /**
   * ONE DOCUMENT AS A FOLDER SOMEBODY CAN KEEP — every copy, every photograph, and a manifest.
   *
   * "Can I have a copy" does not mean a link in freight. A link needs an account and this network still
   * running, and it points at photographs on a clock the document outlives. This is the copy that keeps
   * working on a laptop with no network, which is the only kind worth calling an export.
   */
  @SignedIn()
  @Get('consignment-notes/:docId/bundle.zip')
  noteBundle(@Param('docId') docId: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): StreamableFile {
    const file = this.bundles.one(docId, actor);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.bytes, { type: 'application/zip' });
  }

  /** The same, for everything matching a filter — the shape an audit asks for: "everything you moved in 2026". */
  @SignedIn()
  @Get('consignment-notes/bundle.zip')
  noteBundles(@Query() query: NoteArchiveQueryDto, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): StreamableFile {
    const file = this.bundles.many(actor, query);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.bytes, { type: 'application/zip' });
  }

  /* ---------------------------------------------------- PLUG YOUR OWN STORAGE -- */

  /**
   * WHERE THIS ACCOUNT'S CONSIGNMENT NOTES GET PUT, besides here.
   *
   * A protocol rather than a vendor — S3-compatible, WebDAV, or a signed webhook — because "any other"
   * is the requirement and a connector per provider is a treadmill. The documents are deleted at twelve
   * months, so a copy that arrives somewhere by itself is what makes that defensible.
   */
  @SignedIn()
  @Get('consignment-notes/destination')
  destination(@Actor() actor: IntrospectionResult) {
    return this.destinations.view(actor) ?? { connected: false };
  }

  @SignedIn()
  @Post('consignment-notes/destination')
  connectDestination(@Body() dto: ConnectDestinationDto, @Actor() actor: IntrospectionResult) {
    return this.destinations.connect(actor, dto);
  }

  @SignedIn()
  @Delete('consignment-notes/destination')
  disconnectDestination(@Actor() actor: IntrospectionResult) {
    this.destinations.disconnect(actor);
    return { connected: false };
  }

  /** The webhook signing secret, for setting the far end up. Shown to the owner, nobody else. */
  @SignedIn()
  @Get('consignment-notes/destination/secret')
  destinationSecret(@Actor() actor: IntrospectionResult) {
    return this.destinations.webhookSecret(actor);
  }

  /**
   * Write a real file and report what happened.
   *
   * Not a ping: the failures people hit are credentials that read but cannot write, and a bucket that
   * exists with a prefix that is denied. Only a real PUT finds those, and finding them now rather than
   * a year later — when the document has gone — is the entire point of the button.
   */
  @SignedIn()
  @Post('consignment-notes/destination/test')
  testDestination(@Actor() actor: IntrospectionResult) {
    return this.destinations.test(actor);
  }

  /** What has been delivered and what is still owed — so a destination that stopped working is visible. */
  @SignedIn()
  @Get('consignment-notes/deliveries')
  deliveries(@Actor() actor: IntrospectionResult) {
    return { items: this.destinations.deliveriesFor(actor) };
  }

  /**
   * IS THIS THE DOCUMENT YOU ISSUED? — public, and deliberately so.
   *
   * The people who most need this answer have no account here and never will: an insurer weighing a
   * claim, a forwarder, a magistrate, the other side's lawyer. A fingerprint cannot be guessed or
   * reversed, so whoever is asking already holds the document; there is nothing here to probe at. It
   * answers about the fingerprint alone — never the note, never the parties, never the route — and it
   * keeps answering for good, long after the document itself has been deleted at the end of its window.
   */
  @Public()
  @Post('consignment-notes/verify')
  verifyNote(@Body() dto: VerifyNoteDto) {
    return this.archive.verify({ sha256: dto.sha256, note: dto.note as never });
  }

  /** One document: what it is, and every copy of it with its fingerprint. The notes stay behind the copies. */
  @SignedIn()
  @Get('consignment-notes/:docId')
  noteArchiveDocument(@Param('docId') docId: string, @Actor() actor: IntrospectionResult) {
    return this.archive.document(docId, actor);
  }

  /** One copy, exactly as it was frozen. `0` is the newest. */
  @SignedIn()
  @Get('consignment-notes/:docId/copies/:seq')
  noteArchiveCopy(@Param('docId') docId: string, @Param('seq') seq: string, @Actor() actor: IntrospectionResult) {
    return this.archive.version(docId, Number(seq) || 0, actor);
  }

  /** The same copy as the printable page a party files — rendered from what was frozen, never from the load. */
  @SignedIn()
  @Get('consignment-notes/:docId/copies/:seq/print.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  noteArchiveCopyHtml(@Param('docId') docId: string, @Param('seq') seq: string, @Actor() actor: IntrospectionResult): string {
    return this.archive.html(docId, Number(seq) || 0, actor);
  }

  @Roles('driver', 'operator')
  @Post('dispatch/freight/:id/temperature')
  freightTemp(@Param('id') id: string, @Body() dto: RecordTempDto, @Actor() actor: IntrospectionResult) {
    return this.dispatch.recordTemp(id, dto.celsius, actingDid(actor, dto.driverDid), dto.observedAt);
  }

  // --- F3: consolidation consignments (durable dry commodities) — the bulk analogue of totes ---

  /** F3 — a cooperative opens a consolidation LOT for a durable dry commodity: members deposit toward a
   *  truckload, and when it is full or aged it posts itself as one bulk freight (off-platform, like an F2
   *  counter freight). Owner-scoped: the acting agent (operator may override) is the aggregating PUDO, and its
   *  site is the freight's pickup. A perishable commodity is refused here — it books freight directly. */
  @Roles('agent', 'operator')
  @Post('consignments')
  @AtTheCounter()
  openConsignment(@Body() dto: OpenConsignmentDto, @Actor() actor: IntrospectionResult) {
    const ownerDid = actingDid(actor, dto.ownerDid);
    const owner = this.agents.get(ownerDid); // 404 if the acting id is not an agent
    // The dest is a hand-named market (rarely a network PUDO), so backfill its coordinates by geocoding the
    // label when a pin isn't given — otherwise the eventual haul would price at zero trip distance (the driver
    // hauls the full route but is paid only the deadhead). A gazetteer fallback still beats no coordinate.
    const destLocation = dto.destLocation ?? (dto.destLabel.trim() ? this.geocoder.geocode(dto.destLabel).location : undefined);
    // BOTH ends of a cooperative haul can be address-less. The lot is collected where the crop is — a shed,
    // a yard, a farm gate — which is often nowhere near the counter that owns the lot, and that is where the
    // truck must go. A pin wins; a NAMED site is geocoded, but only if the gazetteer actually recognised it,
    // because a fallback guess (a national centroid) would send a truck further astray than the shop's own
    // pin, which is at least a real place. No pickup given at all → the shop, exactly as before.
    const named = dto.pickupLabel?.trim();
    const geocodedPickup = named ? this.geocoder.geocode(named) : undefined;
    const pickupLocation = dto.pickupLocation ?? (geocodedPickup && geocodedPickup.confidence !== 'fallback' ? geocodedPickup.location : undefined) ?? owner.location;
    return this.consignments.open({
      ownerDid,
      natureCode: dto.natureCode,
      pickupLabel: named || owner.shopName,
      pickupLocation,
      destLabel: dto.destLabel,
      destLocation,
      targetKg: dto.targetKg,
      maxSpend: dto.maxSpend,
      dangerousGoods: dto.dangerousGoods,
      ...(dto.consigneeName || dto.consigneeAddress ? { consignee: { name: dto.consigneeName, address: dto.consigneeAddress } } : {}),
    });
  }

  /** 2026-11-09 — a lot sent as a load now, by its cooperative: posted as a full lot is (owner-scoped). */
  @Roles('agent', 'operator')
  @Post('consignments/:code/send')
  @AtTheCounter()
  sendConsignment(@Param('code') code: string, @Actor() actor: IntrospectionResult) {
    const lot = this.consignments.requireByCode(code); // 404 unknown
    this.assertAgentOwner(lot.ownerDid, actor);
    return this.consignments.sendNow(code);
  }

  /** F3 — record a member deposit into a lot (auto-posts the freight the moment the lot fills). Owner-scoped
   *  to the lot's owner (403 for another shop). */
  @Roles('agent', 'operator')
  @Post('consignments/:code/deposit')
  @AtTheCounter()
  depositConsignment(@Param('code') code: string, @Body() dto: ConsignmentDepositDto, @Actor() actor: IntrospectionResult) {
    const lot = this.consignments.requireByCode(code); // 404 unknown
    this.assertAgentOwner(lot.ownerDid, actor);
    return this.consignments.deposit(code, dto.memberRef, dto.weightKg);
  }

  /** F3 — a cooperative's own consolidation lots (owner-scoped; an operator must name the owner). */
  @Roles('agent', 'operator')
  @Get('consignments')
  @ApiQuery({ name: 'owner', required: false })
  @ApiQuery({ name: 'status', required: false })
  @AtTheCounter()
  listConsignments(@Query('owner') owner: string, @Query('status') status: string, @Actor() actor: IntrospectionResult) {
    const ownerDid = actingDid(actor, owner);
    this.assertAgentOwner(ownerDid, actor);
    return this.consignments.list({ ownerDid, status: status as never });
  }

  /** F3 — sweep: post every full/aged lot to the marketplace (operator-triggered; a cron would call this). */
  @Roles('operator')
  @Post('consignments/publish-ready')
  publishReadyConsignments() {
    return { posted: this.consignments.publishReadyConsignments() };
  }

  /**
   * A driver declares a route A→B → the platform suggests the loads sitting on the way.
   *
   * A ROUTE IS A PLAN, NOT A POSITION. This used to write A into the live map as where the driver was —
   * stamped with a fresh "located at" time, so it read as a reading rather than a guess — while the driver
   * could be planning tomorrow's run from home. It did worse than guess: it OVERWROTE the real fix the
   * phone reports while on shift (see /locate), and it published DriverMoved, which is what nudges a
   * driver about a load they are "about to drive past" — past a place they were never at. Where the driver
   * is comes only from the phone. With location refused, the map shows no position rather than a made-up one.
   */
  /**
   * 2026-11-12 — A DRIVER'S SAVED TRIPS (the owner: "much like an alarm driving route a to b monday to saturday from 5:30
   * AM"): their own, and the ones their fleet set — those read here, changed only by the fleet.
   */
  /**
   * 2026-11-12 — A FLEET'S TRIPS (the owner: "as a general option, also for a fleet"; answers: the fleet sets its drivers'
   * trips, they see them; selling space, each run is posted as a departure a week ahead, any single run taken back).
   */
  @Roles('fleet_manager')
  @Get('fleet/trips')
  fleetTrips(@Actor() actor: IntrospectionResult): SavedTripView[] {
    return this.tripsOf().listForFleet(this.fleetOf(actor));
  }

  @Roles('fleet_manager')
  @Post('fleet/trips')
  saveFleetTrip(@Body() dto: FleetTripDto, @Actor() actor: IntrospectionResult): SavedTripView {
    return this.tripsOf().saveForFleet(this.fleetOf(actor), dto);
  }

  @Roles('fleet_manager')
  @Patch('fleet/trips/:tripId')
  updateFleetTrip(@Param('tripId') tripId: string, @Body() dto: FleetTripDto, @Actor() actor: IntrospectionResult): SavedTripView {
    return this.tripsOf().updateForFleet(this.fleetOf(actor), tripId, dto);
  }

  @Roles('fleet_manager')
  @Delete('fleet/trips/:tripId')
  removeFleetTrip(@Param('tripId') tripId: string, @Actor() actor: IntrospectionResult): { removed: true; kept: number } {
    return this.tripsOf().removeForFleet(this.fleetOf(actor), tripId);
  }

  @Roles('fleet_manager')
  @Post('fleet/trips/:tripId/skip')
  skipFleetTrip(@Param('tripId') tripId: string, @Body() dto: TripSkipDto, @Actor() actor: IntrospectionResult): SavedTripView {
    return this.tripsOf().skipForFleet(this.fleetOf(actor), tripId, dto.day, dto.skip !== false);
  }

  @Roles('fleet_manager')
  @Post('fleet/trips/:tripId/pause')
  pauseFleetTrip(@Param('tripId') tripId: string, @Body() dto: TripPauseDto, @Actor() actor: IntrospectionResult): SavedTripView {
    return this.tripsOf().pauseForFleet(this.fleetOf(actor), tripId, dto.paused);
  }

  @Roles('driver', 'operator')
  @Get('fleet/drivers/:did/trips')
  driverTrips(@Param('did') did: string, @Actor() actor: IntrospectionResult): SavedTripView[] {
    this.assertDriverActs(did, actor);
    return this.tripsOf().listForDriver(did);
  }

  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/trips')
  saveDriverTrip(@Param('did') did: string, @Body() dto: SavedTripDto, @Actor() actor: IntrospectionResult): SavedTripView {
    this.assertDriverActs(did, actor);
    return this.tripsOf().saveForDriver(did, dto);
  }

  @Roles('driver', 'operator')
  @Patch('fleet/drivers/:did/trips/:tripId')
  updateDriverTrip(@Param('did') did: string, @Param('tripId') tripId: string, @Body() dto: SavedTripDto, @Actor() actor: IntrospectionResult): SavedTripView {
    this.assertDriverActs(did, actor);
    return this.tripsOf().update(did, tripId, dto);
  }

  @Roles('driver', 'operator')
  @Delete('fleet/drivers/:did/trips/:tripId')
  removeDriverTrip(@Param('did') did: string, @Param('tripId') tripId: string, @Actor() actor: IntrospectionResult): { removed: true } {
    this.assertDriverActs(did, actor);
    this.tripsOf().remove(did, tripId);
    return { removed: true };
  }

  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/trips/:tripId/skip')
  skipDriverTrip(@Param('did') did: string, @Param('tripId') tripId: string, @Body() dto: TripSkipDto, @Actor() actor: IntrospectionResult): SavedTripView {
    this.assertDriverActs(did, actor);
    return this.tripsOf().skip(did, tripId, dto.day, dto.skip !== false);
  }

  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/trips/:tripId/pause')
  pauseDriverTrip(@Param('did') did: string, @Param('tripId') tripId: string, @Body() dto: TripPauseDto, @Actor() actor: IntrospectionResult): SavedTripView {
    this.assertDriverActs(did, actor);
    return this.tripsOf().setPaused(did, tripId, dto.paused);
  }

  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/suggest-work')
  suggestWork(@Param('did') did: string, @Body() dto: SuggestRouteDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor); // their capacity, their minimum earning, their rating — nobody else's
    const offers = this.dispatch.suggest(did, dto, Date.now(), dto.minEarn); // S34c — the driver's min-earning filter
    // F3 — what is COMING but cannot be taken yet: consolidation lots still filling along this route. Advisory
    // only (no offer, nothing to claim), so a trucker can plan a return leg around a lot that is nearly full.
    const expected = this.forthcoming.nearRoute(did, dto);
    // REP4 — return the LIVE freight-bar verdict alongside the offers, so the app's "freight is paused" note
    // comes from the SAME read as the loads it sits next to (never stale: missing when a pause just began, or
    // contradicting freight cards after it lifted).
    // 2026-11-05 — PRE-DROP-OFF: parcels coming in at the shops on this road, to take on ahead.
    const ahead = this.pickupAhead?.nearRoute(did, dto) ?? [];
    return { remainingCapacityKg: this.dispatch.remainingCapacity(did), remainingTotes: this.dispatch.remainingTotes(did), offers, expected, ahead, freightPaused: Boolean(this.ratings.loadsPaused(did)) };
  }

  /**
   * 2026-11-23 — THE ROAD ROUTE'S LOAD (the Netherlands–Bulgaria plan, step 3c; P3-1): for a driver of a fleet that runs a road
   * route, every bag waiting for it anywhere in the sending country, and how full the vehicle would be. Theirs only.
   */
  @Roles('driver', 'operator')
  @Get('fleet/drivers/:did/road-load')
  roadLoad(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.dispatch.roadLoad(did);
  }

  /** …and taking the bags chosen from it, each claimed as any bag is, as far as the vehicle holds. */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/road-load/take')
  takeRoadLoad(@Param('did') did: string, @Body() dto: TakeRoadLoadDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    this.assertDriverActs(did, actor);
    return this.dispatch.takeRoadLoad(did, dto.codes, Date.now(), sayWhyFor(req));
  }

  /**
   * 2026-11-24 — THE MASTER MANIFEST of the vehicle a driver is on (the owner's brief, feature 3): everything aboard or to collect,
   * the totals, the crossings, and what wants a look. As JSON here, as CSV at /export.
   */
  @Roles('driver', 'operator')
  @Get('fleet/drivers/:did/manifest')
  driverManifest(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    return this.manifests().forDriver(did);
  }

  @Roles('driver', 'operator')
  @Get('fleet/drivers/:did/manifest/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="manifest.csv"')
  driverManifestExport(@Param('did') did: string, @Actor() actor: IntrospectionResult): string {
    this.assertDriverActs(did, actor);
    return this.manifests().csv(this.manifests().forDriver(did));
  }

  /** …and of one of a fleet's vehicles on a shift, for its office. */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/vehicles/:vehicleId/manifest')
  fleetVehicleManifest(@Param('did') did: string, @Param('vehicleId') vehicleId: string, @Actor() actor: IntrospectionResult) {
    this.assertFleetSelf(did, actor);
    return this.manifests().forVehicle(did, vehicleId);
  }

  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/vehicles/:vehicleId/manifest/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="manifest.csv"')
  fleetVehicleManifestExport(@Param('did') did: string, @Param('vehicleId') vehicleId: string, @Actor() actor: IntrospectionResult): string {
    this.assertFleetSelf(did, actor);
    return this.manifests().csv(this.manifests().forVehicle(did, vehicleId));
  }

  /**
   * 2026-11-24 — THE POSITIONS OF A WATCHED RUN, for the carrier's registered GPS provider (corridor compliance, slice 3): in
   * SeeBuyGet's own plain form, the vehicle's plates and UIT codes on each. The driver, their office, or staff.
   */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/telematics/positions')
  telematicsPositions(@Param('did') did: string, @Query('sessionId') sessionId: string | undefined, @Actor() actor: IntrospectionResult) {
    if (actor.role === 'fleet_manager') {
      if (this.drivers.get(did).managerDid !== actor.tenant) throw refused('NOT_FOUND', said('refuse.controller.driverNotFound'));
    } else this.assertDriverActs(did, actor);
    if (!this.telemetry) throw refused('INVALID_STATE', said('refuse.controller.theGpsWatchIsNotAvailable'));
    return this.telemetry.positions(did, sessionId || undefined);
  }

  /** …which system sends a fleet's positions, and its vehicles' open watches. */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/telematics')
  fleetTelematics(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertFleetSelf(did, actor);
    if (!this.telemetry) throw refused('INVALID_STATE', said('refuse.controller.theGpsWatchIsNotAvailable'));
    return { provider: this.telemetry.providerOf(did) };
  }

  @Roles('fleet_manager', 'operator')
  @Put('fleet/managers/:did/telematics')
  setFleetTelematics(@Param('did') did: string, @Body() dto: TelematicsProviderDto, @Actor() actor: IntrospectionResult) {
    // 2026-12-09 — which system sends its positions is the fleet's own setting (the owner, S5): staff read it and set none.
    this.assertFleetActsItself(did, actor, said('refuse.controller.theFleetKeepsItsOwnTracking'));
    if (!this.telemetry) throw refused('INVALID_STATE', said('refuse.controller.theGpsWatchIsNotAvailable'));
    return { provider: this.telemetry.setProvider(did, dto.provider) };
  }

  /** Driver GPS heartbeat — updates the vehicle's position on the live fleet map. */
  @Roles('driver', 'operator')
  @Post('fleet/drivers/:did/locate')
  locate(@Param('did') did: string, @Body() dto: LocateDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(did, actor);
    // 2026-12-26 — dated by how long ago the phone took it: a phone whose clock is wrong is still right about that.
    const recordedAt = dto.recordedAt ?? (dto.ageS !== undefined ? new Date(Date.now() - dto.ageS * 1000).toISOString() : undefined);
    const a = this.fleet.reportLocation(did, dto, { speedKmh: dto.speedKmh, heading: dto.heading, accuracyM: dto.accuracyM, at: recordedAt });
    // 2026-11-24 — and to the GPS watch where the vehicle is watched: the app is told where it stands and how often to send.
    this.telemetry?.ping(did, { ...dto, recordedAt }, 'DRIVER_APP_GPS');
    const telemetry = this.telemetry?.driverView(did, dto);
    // 2026-12-23 — and their hours: a position from where the vehicle stood all night says they rested, and the screen says so at once.
    return { located: Boolean(a), location: a?.location, ...(a ? { hours: this.fleet.hoursFor(did) } : {}), ...(telemetry ? { telemetry } : {}), ...(a && this.liveMap?.lookedAt(did) ? { looking: true } : {}) };
  }

  /** Fleet-manager dashboard: vehicle/driver/session counts, working hours, live positions + cargo.
   * A fleet manager sees ONLY their own fleet (actor.tenant); the ?manager= scope and the omit-for-all
   * view are operator-only. Before S3 anyone could pass ?manager= to read a competitor's fleet. */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/dashboard')
  fleetDashboard(@Actor() actor: IntrospectionResult, @Query('manager') managerQuery?: string) {
    const managerDid = this.officeOf(actor, managerQuery);
    // "No fleet" is the network's whole picture — every shift, every position, every load on the road — and it was
    // handed to any sign-in that had no fleet: a shop, a store, a courier on their own. A fleet's own drivers got theirs.
    if (actor?.role !== 'operator' && !managerDid) throw refused('FORBIDDEN', said('refuse.controller.theDashboardBelongsToAFleet'));
    const whole = this.fleet.overview(managerDid);
    // 2026-12-26 — a country that keeps an office from seeing where its drivers are (live_map): their hours and loads, and no place.
    const hidden = actor?.role !== 'operator' && managerDid && this.liveMap && !this.liveMap.onFor(managerDid);
    const overview = hidden ? { ...whole, positions: [], sessions: { ...whole.sessions, list: whole.sessions.list.map((s) => ({ ...s, location: undefined, lastLocatedAt: undefined })) } } : whole;
    const driverDids = managerDid ? new Set(this.drivers.list().filter((d) => d.managerDid === managerDid).map((d) => d.did)) : undefined;
    const cargo = this.dispatch.activeCargo(driverDids);
    // 2026-12-30 — and what a driver carries that is no claim of theirs: parcels counters handed them loose, and what a run of the fleet sold.
    const beside = managerDid
      ? whole.sessions.list.flatMap((s) => {
          const b = this.manifestsSvc?.besideClaims(s.driverDid);
          return [
            ...(b?.parcels ? [{ kind: 'parcels' as const, ref: '', weightKg: b.parcelsKg, destLabel: '', status: 'in_transit', driverDid: s.driverDid, parcels: b.parcels }] : []),
            ...(b?.bookings ?? []).map((x) => ({ kind: 'booking' as const, ref: x.label, weightKg: x.weightKg, destLabel: x.lineName ?? '', status: 'in_transit', driverDid: s.driverDid })),
          ];
        })
      : [];
    const items = [...cargo.items, ...beside].map((c) => ({ ...c, driver: this.driverNameOf(c.driverDid) }));
    // FP4 — what is off the road and what is running out, read live from the same rules the sweep enforces.
    const papers = managerDid && this.papers ? this.papers.reportFor(managerDid) : null;
    // The money the fleet's vehicles are priced in and its drivers' work is paid in: the company's that settles it
    // (DriverService.rateCurrencyOf). Named once, here, for every figure the office's screens write. Absent for the
    // network's own view and for a fleet no company of ours settles.
    const currency = managerDid ? this.drivers.rateCurrencyOf({ managerDid }) : undefined;
    // The country the fleet stands in: its office says "not open yet" where it signed up before it opened (COMING, 2026-10-25).
    let country: string | undefined;
    // 2026-12-07 — SeeBuyGet staff stopped this fleet (W5): when and why, which its office reads first; never who.
    let stopped: { reason: string; at: string } | undefined;
    try {
      const m = managerDid ? this.managers.get(managerDid) : undefined;
      country = m?.jurisdiction;
      stopped = m?.stoppedByStaff ? { reason: m.stoppedByStaff.reason, at: m.stoppedByStaff.at } : undefined;
    } catch {
      country = undefined;
    }
    return { managerDid: managerDid ?? null, ...overview, cargo: { items, count: items.length, totalKg: Math.round(items.reduce((n, i) => n + i.weightKg, 0) * 100) / 100 }, papers, ...(currency ? { currency } : {}), ...(country ? { country } : {}), ...(stopped ? { stopped } : {}) };
  }

  private driverNameOf(did: string): string {
    try { return this.drivers.get(did).displayName; } catch { return '—'; }
  }

  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/offers')
  driverOffers(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverReader(did, actor);
    return this.dispatch.activeOffersFor(did);
  }

  /**
   * 2026-11-06 — A BAG ON BOARD FOR A SHOP THAT IS CLOSED (the owner, point 6): the open shops near it with room for the whole
   * bag, nearest first — for the driver carrying it, who picks the ones they can take it to.
   */
  @Roles('driver')
  @Get('fleet/drivers/:did/bags/:code/shops-near')
  bagShopsNear(@Param('did') did: string, @Param('code') code: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverCarryingTheBag'));
    return this.shopChoicesOf().near(code, did);
  }

  /** …the driver's pick (one to three), its buyers asked which they will collect from; or the door found shut, said. */
  @Roles('driver')
  @Post('fleet/drivers/:did/bags/:code/shop-choice')
  bagShopChoice(@Param('did') did: string, @Param('code') code: string, @Body() dto: ShopChoiceAskDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverCarryingTheBag2'));
    return this.shopChoicesOf().ask(code, did, dto.shopDids, { shut: dto.shut === true });
  }

  /** 2026-11-06 — a parcel handed to this driver loose, for a shop that is closed: the open shops near it with a place. */
  @Roles('driver')
  @Get('fleet/drivers/:did/parcels/:parcelId/shops-near')
  parcelShopsNear(@Param('did') did: string, @Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverHoldingTheParcel'));
    return this.shopChoicesOf().nearParcel(parcelId, did);
  }

  /** …the driver's pick, its buyer asked; or the door found shut, said. */
  @Roles('driver')
  @Post('fleet/drivers/:did/parcels/:parcelId/shop-choice')
  parcelShopChoice(@Param('did') did: string, @Param('parcelId') parcelId: string, @Body() dto: ShopChoiceAskDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverSelf(did, actor, said('refuse.controller.onlyTheDriverHoldingTheParcel2'));
    return this.shopChoicesOf().askParcel(parcelId, did, dto.shopDids, { shut: dto.shut === true });
  }

  private cardsOf(): PriceCardService {
    if (!this.priceCards) throw refused('INVALID_STATE', said('refuse.controller.priceCardsAreNotAvailableHere'));
    return this.priceCards;
  }

  /** Who is acting: the name for the record, and the account, which tells two people apart (never their names). */
  /** The fleet a fleet manager's token acts for. */
  private fleetOf(actor: IntrospectionResult): string {
    const managerDid = actingTenant(actor);
    if (!managerDid) throw refused('FORBIDDEN', said('refuse.controller.signInAsTheFleet'));
    return managerDid;
  }

  private tripsOf(): SavedTripService {
    if (!this.savedTrips) throw refused('NOT_FOUND', said('refuse.controller.savedTripsAreNotAvailableOn'));
    return this.savedTrips;
  }

  private ratesOf(): BusinessRateService {
    if (!this.businessRates) throw refused('NOT_FOUND', said('refuse.controller.sendersRatesAreNotAvailableOn'));
    return this.businessRates;
  }

  private doerOf(actor: IntrospectionResult): Doer {
    return { name: auditActor(actor), id: actor?.sub || actor?.did || auditActor(actor), ...(actor?.role === 'operator' ? { byStaff: true as const } : {}) };
  }

  private versionOf(version: string): number {
    const v = Number(version);
    if (!Number.isInteger(v) || v < 1) throw refused('VALIDATION_FAILED', said('refuse.controller.aCardVersionIsAWhole'), { field: 'version' });
    return v;
  }

  private zonesOf(): ZoneMapService {
    if (!this.zones) throw refused('INVALID_STATE', said('refuse.controller.zonesAreNotAvailableHere'));
    return this.zones;
  }

  private shopChoicesOf(): ShopChoiceService {
    if (!this.shopChoices) throw refused('INVALID_STATE', said('refuse.controller.findingAnotherShopIsNotRunning'));
    return this.shopChoices;
  }

  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/claims')
  driverClaims(@Param('did') did: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverReader(did, actor);
    // 2026-11-06 — and the parcels handed to them loose over a counter, each with its shop (closed or not): point 6.
    const loose = this.shopChoices?.looseFor(this.drivers.get(did).badgeId) ?? [];
    // 2026-12-12 (part 7's W3) — a load released by customs at the border says so on its card: the driver goes on.
    const claims = this.dispatch.claimsFor(did).map((c) => {
      const released = c.kind === 'freight' ? this.freightClearing?.releaseForDriver(c.ref) : undefined;
      return released ? { ...c, borderRelease: released } : c;
    });
    return { remainingCapacityKg: this.dispatch.remainingCapacity(did), remainingTotes: this.dispatch.remainingTotes(did), claims, ...(loose.length ? { loose } : {}) };
  }

  /** A driver's JOBS + EARNINGS register (R5): the dedicated-freight hauls they claimed, server-side searched /
   *  filtered / sorted / paginated → { items, total }. Each row carries the driver's agreed earning (lockedPrice)
   *  and whether it has been paid. Owner-scoped (403 for another driver). */
  @Scopes('driver:read:self')
  @Get('fleet/drivers/:did/jobs')
  driverJobs(@Param('did') did: string, @Query() query: DriverJobsQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverOwner(did, actor);
    return this.dispatch.driverJobsPage(did, query);
  }

  /**
   * Running totals for the current filter, and — separately — what has actually been PAID.
   *
   * They are two different questions and the screen used to answer only one of them under the other's
   * name. `earned`/`paid`/`unpaid` come from the jobs themselves, where "paid" means the network booked
   * what it owes at the moment of delivery. `settlement` comes from the payouts, where paid means a rail
   * confirmed money leaving. Until settlement existed there was nothing to tell apart; now there is, and
   * conflating them would tell somebody they have their money when it is still in the sister's account.
   */
  @Scopes('driver:read:self')
  @Get('fleet/drivers/:did/jobs/summary')
  driverJobsSummaryRoute(@Param('did') did: string, @Query() query: DriverJobsQueryDto, @Actor() actor: IntrospectionResult) {
    this.assertDriverOwner(did, actor);
    return { ...this.dispatch.driverJobsSummary(did, query), settlement: this.drivers.settlementFor(did, this.payouts) };
  }

  /**
   * 2026-12-22 — EVERY PAYMENT TO THIS DRIVER (money slice 2; payee-payouts.ts): what reached them directly as a courier, newest first,
   * a page at a time, with its state, the number it went to and its reference — the list behind "paid to you" on their earnings. A
   * fleet's driver is paid by their fleet, so theirs is usually empty, and the app says who pays them. Owner-scoped, as their jobs are.
   */
  @Scopes('driver:read:self')
  @Get('fleet/drivers/:did/payouts')
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false, description: '1–50; 20 where absent.' })
  driverPayouts(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Query('offset') offset?: string, @Query('limit') limit?: string): PayeePayoutsView {
    this.assertDriverOwner(did, actor);
    const { from, size } = payoutsPageOf(offset, limit);
    return payeePayoutsPage(this.payouts, { payeeDid: did }, from, size);
  }

  /** Export the whole matching set (every page, current filters) as CSV — the driver's OWN earnings export. Owner-scoped. */
  @Scopes('driver:read:self')
  @Get('fleet/drivers/:did/jobs/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="jobs.csv"')
  driverJobsExport(@Param('did') did: string, @Query() query: DriverJobsQueryDto, @Actor() actor: IntrospectionResult): string {
    this.assertDriverOwner(did, actor);
    return this.dispatch.driverJobsCsv(did, query);
  }

  /**
   * 2026-12-18 — "DOWNLOAD MY SHIFTS" (the owner: "1 to 4 it is"; shift-export.ts), from the Driver app's Settings: every shift of theirs
   * SeeBuyGet still keeps (12 months after each ended: shift-keeping.service.ts), as a spreadsheet file — their right to their own data.
   * Owner-scoped, as their jobs are; staff read it as they read every shift (fleet/assignments).
   */
  @Scopes('driver:read:self')
  @Get('fleet/drivers/:did/shifts/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="shifts.csv"')
  driverShiftsExport(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): string {
    this.assertDriverOwner(did, actor);
    // In the language the app asks in (notice-words/*/shift-export.ts); times ISO, columns in one order.
    return this.fleet.shiftsCsvOfDriver(did, Date.now(), sayWhyFor(req));
  }

  /**
   * Driver accepts a suggestion → reserves the load + its weight against the vehicle's capacity.
   *
   * AN OFFER IS MADE TO ONE DRIVER, and is theirs to take or leave — from their own sign-in, or network staff
   * standing in. Its id was all these two took: any account could accept a load onto somebody's van, or throw
   * somebody's offers away.
   */
  @Roles('driver', 'operator')
  @Post('dispatch/offers/:id/claim')
  claimOffer(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(this.dispatch.offerDriver(id), actor);
    return this.dispatch.claim(id);
  }

  /** Driver declines a suggestion. */
  @Roles('driver', 'operator')
  @Post('dispatch/offers/:id/ignore')
  ignoreOffer(@Param('id') id: string, @Actor() actor: IntrospectionResult) {
    this.assertDriverActs(this.dispatch.offerDriver(id), actor);
    return this.dispatch.ignore(id);
  }

  /**
   * Decline an offer straight from the notification's "Not now", using the one-shot capability that rode in
   * the push. PUBLIC by necessity and safe by construction: the service worker handling that tap has no
   * session, and the alternative — handing a background script the driver's token — trades a one-word
   * problem for their whole identity. The token is unguessable, bound to a single offer, single-use, and
   * dead when the offer lapses (see mintDeclineToken). It carries no authority to claim anything.
   */
  @Public()
  @Post('dispatch/offers/decline')
  declineOffer(@Body() dto: DeclineOfferDto) {
    return this.dispatch.declineByToken(dto.token);
  }
}

/**
 * What somebody is told when their code could not be texted. One sentence whether the provider was not there,
 * refused us, or is not set up at all: none of that is theirs to tell apart, and none of it is theirs to put right.
 * The apps say the same words for `SMS_NOT_SENT`, so it is never shown twice.
 */
export const CODE_NOT_SENT = 'We could not send the code just now. Try again in a little while.';
