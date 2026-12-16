/**
 * 2026-11-27 — the codes a refusal or a notice says back (a payout's or a payment's status, a load's or a parcel's, a role): in
 * English each is the code itself, as it was said before; the other languages say it in words (../<lang>/codes.ts). Said
 * through codeSaid (notice-words/codes.ts), which keeps a code that has no phrase as it is.
 */
export const EN_CODES = {
  'code.payout.requested': 'requested',
  'code.payout.submitted': 'submitted',
  'code.payout.settled': 'settled',
  'code.payout.failed': 'failed',
  'code.payout.reversed': 'reversed',
  'code.payout.cancelled': 'cancelled',

  'code.funding.awaiting': 'awaiting',
  'code.funding.confirmed': 'confirmed',
  'code.funding.failed': 'failed',
  'code.funding.expired': 'expired',
  'code.funding.reversed': 'reversed',
  'code.fundingOutcome.credited': 'credited',
  'code.fundingOutcome.refused': 'refused',

  'code.freight.scheduled': 'scheduled',
  'code.freight.available': 'available',
  'code.freight.ordered': 'ordered',
  'code.freight.claimed': 'claimed',
  'code.freight.in_transit': 'in_transit',
  'code.freight.delivered': 'delivered',
  'code.freight.refused': 'refused',
  'code.freight.cancelled': 'cancelled',

  'code.parcel.Created': 'Created',
  'code.parcel.At_PUDO': 'At_PUDO',
  'code.parcel.On_Bus': 'On_Bus',
  'code.parcel.At_MDP': 'At_MDP',
  'code.parcel.Ready_For_Pickup': 'Ready_For_Pickup',
  'code.parcel.Unclaimed': 'Unclaimed',
  'code.parcel.Delivered': 'Delivered',
  'code.parcel.Disputed': 'Disputed',
  'code.parcel.Voided': 'Voided',
  'code.parcel.Returned': 'Returned',
  'code.parcel.Lost': 'Lost',

  'code.role.consumer': 'consumer',
  'code.role.driver': 'driver',
  'code.role.agent': 'agent',
  'code.role.mdp': 'mdp',
  'code.role.fleet_manager': 'fleet_manager',
  'code.role.vendor': 'vendor',
  'code.agent.DRAFT': 'DRAFT',
  'code.agent.KYC_PENDING': 'KYC_PENDING',
  'code.agent.APPROVED_UNFUNDED': 'APPROVED_UNFUNDED',
  'code.agent.ACTIVE': 'ACTIVE',
  'code.agent.LOCKED': 'LOCKED',

  'code.driver.DRAFT': 'DRAFT',
  'code.driver.KYC_PENDING': 'KYC_PENDING',
  'code.driver.ACTIVE': 'ACTIVE',
  'code.driver.SUSPENDED': 'SUSPENDED',

  'code.fleetManager.DRAFT': 'DRAFT',
  'code.fleetManager.KYC_PENDING': 'KYC_PENDING',
  'code.fleetManager.APPROVED': 'APPROVED',
  'code.fleetManager.ACTIVE': 'ACTIVE',
  'code.fleetManager.SUSPENDED': 'SUSPENDED',

  'code.fleetManagerWords.DRAFT': 'draft',
  'code.fleetManagerWords.KYC_PENDING': 'kyc pending',
  'code.fleetManagerWords.APPROVED': 'approved',
  'code.fleetManagerWords.SUSPENDED': 'suspended',

  'code.vehicle.ACTIVE': 'ACTIVE',
  'code.vehicle.GROUNDED': 'GROUNDED',
  'code.vehicle.RETIRED': 'RETIRED',

  'code.bag.free': 'free',
  'code.bag.filling': 'filling',
  'code.bag.available': 'available',
  'code.bag.claimed': 'claimed',
  'code.bag.in_transit': 'in_transit',

  'code.offer.pending': 'pending',
  'code.offer.claimed': 'claimed',
  'code.offer.ignored': 'ignored',
  'code.offer.expired': 'expired',

  'code.proposal.open': 'open',
  'code.proposal.accepted': 'accepted',
  'code.proposal.declined': 'declined',
  'code.proposal.withdrawn': 'withdrawn',
  'code.proposal.superseded': 'superseded',

  'code.departure.open': 'open',
  'code.departure.closed': 'closed',
  'code.departure.departed': 'departed',
  'code.departure.cancelled': 'cancelled',

  'code.corridor.proposed': 'proposed',
  'code.corridor.active': 'active',
  'code.corridor.blocked': 'blocked',

  'code.fleetOffer.open': 'open',
  'code.fleetOffer.accepted': 'accepted',
  'code.fleetOffer.declined': 'declined',
  'code.fleetOffer.withdrawn': 'withdrawn',
  'code.fleetOffer.lapsed': 'lapsed',

  'code.returnOffer.offered': 'offered',
  'code.returnOffer.accepted': 'accepted',
  'code.returnOffer.declined': 'declined',
  'code.returnOffer.expired': 'expired',

  'code.lot.open': 'open',
  'code.lot.posted': 'posted',

  'code.document.awaiting_verification': 'awaiting_verification',
  'code.document.verified': 'verified',
  'code.document.rejected': 'rejected',
  'code.document.superseded': 'superseded',
  'code.document.declared': 'declared',
  'code.document.struck': 'struck',

  'code.countryChange.pending': 'pending',
  'code.countryChange.approved': 'approved',
  'code.countryChange.declined': 'declined',
  'code.countryChange.expired': 'expired',
} as const;
