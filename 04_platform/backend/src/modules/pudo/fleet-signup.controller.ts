import { inCountry } from '../../foundation/mail/mail.desks';
import { countryAndMoney } from '../../foundation/money/currency';
import { Body, Controller, Get, Optional, Param, Post } from '@nestjs/common';
import { AgreementService } from '../../foundation/documents/agreement.service';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { hashPhone, isPlausiblePhone } from '../../foundation/identity/phone';
import { MailService } from '../../foundation/mail/mail.service';
import { CarrierInviteService } from './carrier-invite.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetPapersDueService } from './fleet-papers-due.service';
import { FleetSignupView } from './fleet.types';
import { FleetSignupDto, FleetSignupPapersDto } from './fleet-signup.types';
import { MediaService } from './media.service';
import type { MediaKind } from './media.types';
import { PersonService } from './person.service';
import { refuseUnlikelyIdNumber } from './id-numbers';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** How many sign-ups one person may have waiting for SeeBuyGet at once: enough for somebody with two companies. */
export const MAX_WAITING_SIGNUPS = 3;

/** The four papers, in the order they are asked for, each with the kind of picture it is kept as. */
const PAPERS: Array<[keyof FleetSignupPapersDto, MediaKind]> = [
  ['businessRegCertRef', 'kyc_registration'],
  ['operatorLicenceRef', 'kyc_licence'],
  ['ownerIdRef', 'kyc_id'],
  ['proofOfAddressRef', 'kyc_address'],
];

/**
 * A FLEET SIGNS ITSELF UP (the user, 2026-10-23: "the fleet app register is impossible. It gives a help page while it
 * should give a clear sign up form that can be checked by sbg staff").
 *
 * A shop, a courier, a hub and a store joined on the front page; a fleet could only write to us and wait for a member of
 * staff to type it into the console. Now the person who runs it fills in what staff would have typed, with the four
 * papers, signed in as themselves — the same phone and PIN they will open the Fleet app with. The record is the one the
 * console makes, waiting where the console already looks (`fleet/managers/setting-up`): any one member of staff may
 * approve papers the fleet sent itself (the two-person rule is about staff entering papers, and nobody on staff did),
 * staff record the bond, and the fleet is active.
 *
 * Every refusal comes before anything is written: the person, the number, the papers, then the record's own checks.
 */
@Controller('sbg')
export class FleetSignupController {
  constructor(
    private readonly managers: FleetManagerService,
    private readonly persons: PersonService,
    private readonly media: MediaService,
    @Optional() private readonly mail?: MailService,
    // 2026-10-25 — the person signing the fleet up has agreed to what counts now, or agrees with this sign-up.
    @Optional() private readonly agreements?: AgreementService,
    // 2026-12-25 — a sign-up whose papers are still to come says the day it is removed unless they do.
    @Optional() private readonly papersDue?: FleetPapersDueService,
    // 2026-12-28 — a business that invited this fleet with a link is told that it signed up, and is asked for a contract once it may work.
    @Optional() private readonly invites?: CarrierInviteService,
  ) {}

  /** Sign a fleet up: the record, the person as its first manager, and its papers — with SeeBuyGet to check. */
  @Roles('consumer')
  @Post('fleet/signups')
  signUp(@Body() dto: FleetSignupDto, @Actor() actor: IntrospectionResult): FleetSignupView {
    const person = this.persons.requireByDid(personOf(actor));
    // The Fleet app opens with a phone and a PIN, or with an email address and a password (2026-12-23), so a fleet nobody can sign in
    // to is not signed up.
    if (!person.pinHash && !person.passwordHash) throw refused('INVALID_STATE', said('refuse.fleetSignupDoor.chooseYourPinFirstIt'));
    /*
     * THE NUMBER WE CALL. Theirs, confirmed by a code, for somebody who signs in with one. Somebody who signed up with an email address
     * gives the office's: no code went to it, so it is kept as told and not as proved, staff read that beside it when they check the
     * papers, and nobody is ever made this fleet's manager for holding it.
     */
    const own = Boolean(dto.phone?.trim()) && hashPhone(dto.phone) === person.phoneHash;
    if (!own && !person.passwordHash) throw refused('FORBIDDEN', said('refuse.fleetSignupDoor.signAFleetUpWith'), { field: 'phone' });
    if (!own && !isPlausiblePhone(dto.phone ?? '')) throw refused('PHONE_INVALID', said('refuse.fleetSignupDoor.givePhone'), { field: 'phone' });
    if (!dto.contactEmail?.includes('@')) throw refused('EMAIL_INVALID', said('refuse.fleetSignupDoor.giveAnEmailAddressFor'), { field: 'contactEmail' });
    this.agreements?.assertFor(actor, dto.agreement, 'fleet/signups', dto.jurisdiction);
    const waiting = this.signupsOf(person.roles).filter((s) => s.status === 'DRAFT' || s.status === 'KYC_PENDING');
    if (waiting.length >= MAX_WAITING_SIGNUPS) {
      throw refused('INVALID_STATE', said('refuse.fleetSignupDoor.youAlreadyHaveFleetsWaiting', { length: waiting.length }));
    }
    // 2026-12-25 — a number no ID card or passport carries is refused here, before anything is written (id-numbers.ts).
    refuseUnlikelyIdNumber(dto.ownerNationalId, { field: 'ownerNationalId' });
    // Each paper a photograph of its own, taken by this person and attached to nothing yet. 2026-12-25 — or none at all: the
    // fleet is kept, waits with its papers not sent, and its person sends the four later (sendAgain). Never some of them.
    const papers = dto.papers;
    if (papers) this.assertPapers(papers, person.personDid);

    // The record refuses for its own reasons — a number missing, a country not reached, a company already here — before it writes.
    const manager = this.managers.register(
      {
        companyName: dto.companyName.trim(),
        jurisdiction: dto.jurisdiction.trim().toUpperCase(),
        ...(dto.tradingName?.trim() ? { tradingName: dto.tradingName.trim() } : {}),
        contactPhone: dto.phone.trim(),
        contactEmail: dto.contactEmail.trim(),
        ownerFullName: dto.ownerFullName.trim(),
        ownerNationalId: dto.ownerNationalId.trim(),
        ...(dto.ownerForeignDocument === true ? { ownerForeignDocument: true } : {}),
        ...(dto.depotAddress?.trim() ? { depotAddress: dto.depotAddress.trim() } : {}),
        ...(dto.location ? { location: { lat: dto.location.lat, lng: dto.location.lng } } : {}),
        requirements: dto.requirements,
      },
      { signedUp: true, phoneAsTold: !own },
    );
    // By who they are, never by the number: that is the office's, and may be on somebody else's account.
    this.persons.attachRoleTo(person.personDid, 'fleet_manager', manager.did, manager.did);
    if (papers) this.sendPapers(manager.did, papers, person.personDid);
    void this.invites?.signedUp(manager.did, dto.carrierInvite).catch(() => undefined);
    // The email says the papers are being checked: it goes when they are in, never for a fleet still to send them.
    if (papers && manager.contactEmail) {
      void this.mail?.send('fleet-signup', { address: manager.contactEmail, name: manager.companyName, ...inCountry(manager.jurisdiction) }, { company: manager.companyName, stage: 'received', when: new Date().toISOString(), ...countryAndMoney(manager.jurisdiction) });
    }
    return this.signupsOf(this.persons.requireByDid(person.personDid).roles).find((s) => s.did === manager.did)!;
  }

  /** The fleets this person signed up, and where each stands — read back on the front page after the PIN. */
  @Roles('consumer')
  @Get('fleet/signups/mine')
  mine(@Actor() actor: IntrospectionResult): { items: FleetSignupView[] } {
    return { items: this.signupsOf(this.persons.requireByDid(personOf(actor)).roles) };
  }

  /** Papers that came back, sent again — by a manager of that fleet, and only while they are back with the fleet. */
  @Roles('consumer')
  @Post('fleet/signups/:did/papers')
  sendAgain(@Param('did') did: string, @Body() dto: FleetSignupPapersDto, @Actor() actor: IntrospectionResult): FleetSignupView {
    const person = this.persons.requireByDid(personOf(actor));
    const own = this.signupsOf(person.roles).find((s) => s.did === did);
    if (!own) throw refused('NOT_FOUND', said('refuse.fleetSignupDoor.noFleetOfYoursHas'));
    if (own.status !== 'DRAFT') throw refused('INVALID_STATE', said(own.status === 'KYC_PENDING' ? 'refuse.fleetSignupDoor.yourPapersAreWithSeebuygetAlready' : 'refuse.fleetSignupDoor.yourPapersHaveBeenCheckedAlready'));
    this.assertPapers(dto, person.personDid, did);
    this.sendPapers(did, dto, person.personDid);
    return this.signupsOf(person.roles).find((s) => s.did === did)!;
  }

  /** The fleets behind this person's manager roles that signed themselves up. */
  private signupsOf(roles: Array<{ role: string; entityDid: string; status: string }>): FleetSignupView[] {
    return this.managers.signupsOf(roles.filter((r) => r.role === 'fleet_manager' && r.status === 'active').map((r) => r.entityDid)).map((s) => {
      const by = s.status === 'DRAFT' ? this.papersDue?.papersBy(this.managers.get(s.did)) : undefined;
      return by ? { ...s, papersBy: by } : s;
    });
  }

  private assertPapers(papers: FleetSignupPapersDto, owner: string, fleetDid?: string): void {
    const refs = PAPERS.map(([key]) => papers?.[key]?.trim() ?? '');
    if (refs.some((ref) => !ref)) throw refused('KYC_INCOMPLETE', said('refuse.fleetSignupDoor.sendAllFourPapersThe'));
    if (new Set(refs).size !== refs.length) throw refused('PHOTO_REQUIRED', said('refuse.fleetSignupDoor.eachPaperIsAPhotograph'));
    const link = fleetDid ? { type: 'fleet' as const, id: fleetDid } : undefined;
    if (refs.some((ref) => !this.media.mayAdopt(ref, owner, link))) throw refused('PHOTO_REQUIRED', said('refuse.fleetSignupDoor.thatPictureCouldNotBe'));
  }

  /** The papers, attached to the fleet and put on record as the fleet's own — no member of staff entered them. */
  private sendPapers(did: string, papers: FleetSignupPapersDto, owner: string): void {
    for (const [key, kind] of PAPERS) this.media.adopt(papers[key].trim(), owner, { type: 'fleet', id: did }, kind);
    this.managers.submitKyc(did, {
      businessRegCertRef: papers.businessRegCertRef.trim(),
      operatorLicenceRef: papers.operatorLicenceRef.trim(),
      ownerIdRef: papers.ownerIdRef.trim(),
      proofOfAddressRef: papers.proofOfAddressRef.trim(),
    });
  }
}

function personOf(actor: IntrospectionResult): string {
  const did = actor?.personDid ?? actor?.did;
  if (!did) throw refused('FORBIDDEN', said('refuse.fleetSignupDoor.signInFirst'));
  return did;
}
