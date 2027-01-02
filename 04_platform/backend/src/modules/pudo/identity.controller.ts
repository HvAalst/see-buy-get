import { BookingPayService } from './booking-pay.service';
import { ContactCardService } from './contact-card.service';
import type { ConsumerPaymentRow } from './pudo.types';
import { BookingPayView } from './booking-pay.types';
import { Body, Controller, Get, Header, HttpCode, Optional, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { screenOf, type AskedIn } from './reader-language.service';
import { ApiQuery } from '@nestjs/swagger';
import { PersonDoorService } from './person-door.service';
import { DoorPreview, PersonDoorRaiseDto, DoorRequestDto, DoorView } from './person-door.types';
import { AgreementService } from '../../foundation/documents/agreement.service';
import { countryOfPhone } from '../../foundation/countries/catalogue';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { sayWhyFor } from '../../foundation/http/problem.filter';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { EmailCodeService } from './email-code.service';
import { AccountRecoveryService } from './account-recovery.service';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles, Scopes, SignedIn } from '../../foundation/auth/scopes.decorator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { requireNothingForbidden } from './forbidden-goods';
import { refused } from './notice-words/refuse';
import { assertPassword } from '../../foundation/auth/password-rules';
import { number, said, type Said } from './notice-words/say';
import { hashPhone, isPlausiblePhone } from '../../foundation/identity/phone';
import { PersonService } from './person.service';
import { FleetManagerService } from './fleet-manager.service';
import { ConfirmDeviceDto } from './pudo.dto';
import { OtpService } from './otp.service';
import { DriverInviteService } from './driver-invite.service';
import { ParcelService, parcelCurrency } from './parcel.service';
import { DispatchService } from './dispatch.service';
import { CargoService } from './cargo.service';
import { RoutingService } from './routing.service';
import { classifySize, measuredFactor } from './pudo.config';
import { InviteService } from './invite.service';
import { toInviteView } from './invite.types';
import { BuyerDisputeDto, CollectionResponseDto, PickupShopChoiceDto, RateMerchantDto, ConsumerSendDto, CreateInviteDto, EnrollDto, EmailCodeDto, EmailVerifyDto, EmailEnrollDto, EmailLoginDto, EmailDeviceDto, EmailResetDto, AccountCodeDto, UndoNumberDto, RecoverAccountDto, NominateCollectorDto, PinLoginDto, PodDto, ProfileDto, SetPinDto, ChangePinDto, SwitchRoleDto } from './pudo.dto';
import { UnclaimedService } from './unclaimed.service';
import { ShopChoiceService } from './shop-choice.service';
import { MerchantRatingService } from './merchant-rating.service';
import { PasskeyService } from './passkey.service';
import { DropOffMoveService, MoveView, MovedView } from './drop-off-move.service';
import { MoveDropOffDto, SenderReturnAnswerDto } from './pudo.dto';
import { ReturnService } from './return.service';
import { UnlockDto, UnlockOptionsDto } from './passkey.dto';

/**
 * Identity — the authenticated consumer surface (S20). "One person, one account, many roles."
 *
 * The phone-first flow: request an OTP (the existing `sbg/auth/phone/*`), then `enroll` to create or
 * return the person and mint a consumer token; set a 4-digit PIN once and `login` with it thereafter
 * (a new device re-verifies by OTP). `me` shows every role the person holds — sender/receiver, and any
 * driver/agent/hub/vendor account already linked by the same phone — and `switch` mints an actor token
 * for a held role, so a driver can send a parcel without ever creating a second account.
 *
 * enroll / login are @Public (pre-auth, like signup/login); me / switch require the consumer token.
 */
@Controller('sbg/identity')
export class IdentityController {
  constructor(
    private readonly persons: PersonService,
    private readonly otp: OtpService,
    private readonly parcels: ParcelService,
    private readonly invites: InviteService,
    private readonly dispatch: DispatchService,
    private readonly cargo: CargoService,
    private readonly routing: RoutingService,
    private readonly unclaimed: UnclaimedService,
    private readonly merchants: MerchantRatingService,
    private readonly emailCodes: EmailCodeService,
    private readonly recovery: AccountRecoveryService,
    private readonly fleets: FleetManagerService,
    // 2026-11-02 — unlock with fingerprint or face: the ticket a sign-in door takes in place of the PIN.
    private readonly passkeys: PasskeyService,
    // 2026-10-25 — every sign-up agrees to the terms of use, the data notice and the cookie statement that count now.
    @Optional() private readonly agreements?: AgreementService,
    // 2026-10-27 — their goods coming back from a hub, to their own door, paid first by mobile money.
    @Optional() private readonly doors?: PersonDoorService,
    // 2026-11-06 — a booking moved by its sender to another drop-off shop, re-priced.
    @Optional() private readonly moves?: DropOffMoveService,
    // 2026-11-06 — its pickup shop closed: the receiver chooses one of the shops the driver with it picked.
    @Optional() private readonly shopChoices?: ShopChoiceService,
    // 2026-11-21 — a booking paid online when booked, by iDEAL through Mollie into our own account (the payments plan, 5a).
    @Optional() private readonly bookings?: BookingPayService,
    // 2026-12-18 (L20) — a parcel nobody collected, offered back to the person who sent it.
    @Optional() private readonly returns?: ReturnService,
    // 2026-12-22 — a receipt names the company paid, with its country office's address.
    @Optional() private readonly contacts?: ContactCardService,
    // 2026-12-30 — a fleet vouches for its own driver, where everybody else has a recovery email.
    @Optional() private readonly driverInvites?: DriverInviteService,
  ) {}

  /**
   * 2026-12-22 — EVERY PAYMENT THIS PERSON MADE FOR A PARCEL THEY SENT (the money audit: a sender had no list of what they paid and
   * no receipt). Online when booked, or at the counter by phone or in cash; newest first, each with the company paid as a receipt
   * names it, and money given back where a paid booking was called off. The Send app's Payments, and its receipts, read this.
   */
  @Roles('consumer')
  @Get('payments')
  myPayments(@Actor() actor: IntrospectionResult, @Req() req?: AskedIn): { items: ConsumerPaymentRow[] } {
    const person = this.persons.requireByDid(actor.did!);
    const items = this.parcels.paymentsOf(person, sayWhyFor(req)).map((r) => {
      const address = r.seller?.country ? this.contacts?.officeOf(r.seller.country)?.address : undefined;
      return address && r.seller ? { ...r, seller: { ...r.seller, address } } : r;
    });
    return { items };
  }

  /**
   * Enroll (or return) the consumer for an OTP-verified phone; optionally set the PIN in the same step.
   * Requires the phone to have been verified via `sbg/auth/phone/verify` first — the OTP is the identity
   * proof; enroll consumes it (one verification → one enrolment), so a stale verification can't be reused.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 15 * 60)
  @Post('enroll')
  enroll(@Body() dto: EnrollDto) {
    /*
     * 2026-12-23 — A TESTER'S CODE STAFF MADE FOR AN ACCOUNT THAT WAS THERE (foundation/presence/tester-code.ts) counts here only for
     * somebody with no PIN yet, or for a new PIN behind the code to the email ON the account — asked on every phone, their own
     * too. A PIN with no confirmed email behind it is not replaced on a code staff can make.
     */
    const holder = this.persons.findByPhone(dto.phone);
    const tester = this.otp.testerConfirms(dto.phone) && Boolean(holder && (!holder.pinHash || holder.emailVerifiedAt));
    const verified = tester || this.otp.isVerified(dto.phone);
    // A PIN NOBODY MAY CHOOSE IS SAID FIRST, before an email is asked for. It was said last: somebody was sent on to
    // the email step, typed an address and its code, and was only then told that 12345 will not do — on a screen
    // with no PIN field on it, and no way back to one but to start again with a minute's wait for a new code.
    if (verified && dto.pin !== undefined) this.persons.assertPin(dto.pin);
    /*
     * EVERY SIGN-UP AGREES (the user, 2026-10-25: "every sign up needs an agreement of terms of use, use of data,
     * storage of data, cookie statement"). A phone new to SeeBuyGet is somebody signing up: refused without the versions
     * that count now, before anything is made or the phone's confirmation spent. Somebody already here — a fleet's
     * driver, a PIN being replaced — is asked in their app instead, when they have not agreed to what counts now.
     */
    const signingUp = verified && !this.persons.findByPhone(dto.phone);
    // The country is the number's: what a person with a Kenyan number agrees to includes Kenya's own documents.
    const country = countryOfPhone(dto.phone, dto.agreement?.country);
    const agreed = this.agreements && (signingUp || dto.agreement) ? this.agreements.require(dto.agreement, country) : undefined;
    /*
     * A PIN IS CHOSEN WITH A RECOVERY EMAIL BEHIND IT — the user, 2026-10-01: "we need an email for account
     * recovery and safety." The PIN is what makes this an account somebody can be locked out of, or have taken
     * from them, so that is the moment the second channel has to exist: confirmed by a code, because an address
     * nobody proved they read is a way into somebody else's inbox. Checked BEFORE anything is created or the
     * phone's verification is spent, so a refusal costs the person nothing. Not asked again once one is on record.
     *
     * 2026-12-30 — EXCEPT A DRIVER THEIR FLEET ADDED (the owner, of drivers who read little: "build as recommended"): the email and its
     * code were the step they stopped at. Their office vouches for them instead (driver-invite.service.ts fleetOf). Losing the PIN is where
     * that counts: on a phone it never worked on, a code to the number is not enough, and the email that would be asked of anybody else
     * is the invitation their office sends. An address typed there and then would prove nothing about whose account it is.
     */
    const known = verified && dto.pin !== undefined ? this.persons.findByPhone(dto.phone) : undefined;
    const vouching = known && !known.emailVerifiedAt ? this.driverInvites?.fleetOf(known) : undefined;
    const needsEmail = verified && dto.pin !== undefined && !known?.emailVerifiedAt && !vouching;
    if (vouching && known?.pinHash && dto.pin !== undefined && !this.persons.knowsDevice(known.personDid, dto.device) && !this.driverInvites?.vouches(dto.driverInvite, known)) {
      // The PIN they have, typed again, is a sign-in on this phone and no new PIN. Counted as every try is, so this is no way to guess it.
      try {
        this.persons.confirmPin(known.personDid, dto.pin);
      } catch {
        throw refused('FORBIDDEN', said('refuse.identity.askYourFleet', { fleet: vouching.name }), { field: 'pin', why: 'ask-fleet' });
      }
    }
    if (needsEmail) {
      if (!dto.email?.trim()) throw refused('FIELD_REQUIRED', said('refuse.identity.giveEmail'), { field: 'email' });
      this.persons.assertEmailFree(dto.email, known?.personDid);
      if (!this.emailCodes.isVerified(dto.email)) {
        if (!dto.emailCode?.trim()) throw refused('EMAIL_NOT_VERIFIED', said('refuse.identity.typeEmailCode'), { field: 'emailCode' });
        this.emailCodes.verify(dto.email, dto.emailCode);
      }
    }
    /*
     * A PIN REPLACED ON A DEVICE IT NEVER WORKED ON NEEDS THE EMAIL CODE TOO — the user, 2026-10-11: "a pin reset on a
     * new device should ask for the email code."
     *
     * Now that a PIN cannot be tried from anywhere, the easiest way into an account was this door: a code to the
     * phone, and a new PIN. A code to a phone is read by whoever has the SIM today, or the handset for a minute. So
     * on a phone or browser the PIN already worked on, the code to the number is enough, as it was; on any other,
     * the person also types the recovery email on the account and the code we send to it. The address has to be
     * THE ACCOUNT'S: a code to an inbox proves the inbox, not whose it is. Checked before anything changes and
     * before the phone's confirmation is spent, so a refusal costs the person nothing.
     */
    // 2026-12-23 — and an account that opens with a password has a door already: a first PIN is another, so the inbox is asked too.
    const resetElsewhere = verified && dto.pin !== undefined && Boolean(known?.pinHash || known?.passwordHash) && Boolean(known?.emailVerifiedAt) && (tester || !this.persons.knowsDevice(known?.personDid, dto.device));
    if (resetElsewhere) {
      if (!dto.email?.trim()) {
        throw refused('FIELD_REQUIRED', said('refuse.identity.newPhoneNeedsEmail'), { field: 'email', why: 'pin-reset' });
      }
      if (!this.emailCodes.isVerified(dto.email)) {
        if (!dto.emailCode?.trim()) throw refused('EMAIL_NOT_VERIFIED', said('refuse.identity.typeEmailCode'), { field: 'emailCode', why: 'pin-reset' });
        this.emailCodes.verify(dto.email, dto.emailCode);
      }
      if (this.persons.findByEmail(dto.email)?.personDid !== known?.personDid) {
        throw refused('FORBIDDEN', said('refuse.identity.notRecoveryEmail'), { field: 'email', why: 'pin-reset' });
      }
    }
    const { person, isNew, token, device } = this.persons.enroll(dto.phone, verified, dto.pin, dto.device);
    if (agreed) this.agreements?.recordIfNew([`person:${person.personDid}`], agreed, 'identity/enroll', country);
    if (needsEmail) {
      this.persons.setEmail(person.personDid, dto.email as string);
      this.emailCodes.consume(dto.email as string);
    }
    if (resetElsewhere) this.emailCodes.consume(dto.email as string);
    this.otp.consume(dto.phone);
    // S24: a first-time join through an invite link credits the inviter (best-effort — never blocks sign-up).
    if (isNew && dto.inviteToken) this.invites.accept(dto.inviteToken, person.personDid);
    // `device`: the key this device keeps. The code was typed here, so the PIN works here from now on.
    return { ...this.persons.view(person), isNew, token, device };
  }

  /**
   * A code to an email address, to CONFIRM it as a recovery address. Echoed in the answer only in a sandbox — anywhere
   * else, handing it to whoever asked would let anyone confirm anyone's inbox.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('email/request')
  emailRequest(@Body() dto: EmailCodeDto, @Req() req?: AskedIn) {
    const { code, review } = this.recovery.sendConfirmCode(dto.email, screenOf(req));
    // The review code is shown: everybody knows it, and nothing was mailed (foundation/runtime/review-code.ts).
    if (review) return { sent: false, review, code };
    return isSandbox() ? { sent: true, code } : { sent: true };
  }

  /* ------------------------------------------- 2026-12-23: an email address and a password -- */

  /**
   * THE CODE TO THE INBOX, TYPED — signing up with an email address, step two. `account`: how the account that has this address signs in,
   * where one does — with a password, or with a phone number — so the person is asked for what they have instead of being told no at
   * the end of the form. Said to nobody but whoever reads the inbox.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('email/verify')
  emailVerify(@Body() dto: EmailVerifyDto): { verified: true; account?: 'password' | 'phone' } {
    this.emailCodes.prove(dto.email, dto.code);
    const account = this.persons.signsInWith(dto.email);
    return { verified: true, ...(account ? { account } : {}) };
  }

  /**
   * SIGN UP WITH AN EMAIL ADDRESS AND A PASSWORD, or come back to that account with ITS password. The code comes with it: the inbox is
   * the whole proof here, so it is asked of whoever is making the account and not of whoever read a code some minutes ago. A new
   * account agrees to what counts now, as every sign-up does — the country is the one they say, there being no number to read it off.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 15 * 60)
  @Post('email/enroll')
  emailEnroll(@Body() dto: EmailEnrollDto) {
    const signingUp = !this.persons.findByEmail(dto.email);
    // What nobody may choose is said first, before the agreement and before the code is spent.
    if (signingUp) assertPassword(dto.password, [dto.email]);
    const country = dto.agreement?.country;
    const agreed = this.agreements && (signingUp || dto.agreement) ? this.agreements.require(dto.agreement, country) : undefined;
    this.emailCodes.prove(dto.email, dto.emailCode);
    const { person, isNew, token, device } = this.persons.enrollWithEmail(dto.email, dto.password, dto.device);
    if (agreed) this.agreements?.recordIfNew([`person:${person.personDid}`], agreed, 'identity/email/enroll', country);
    this.emailCodes.consume(dto.email);
    return { ...this.persons.view(person), isNew, token, device };
  }

  /** Email address and password, on a device a code was once typed on. Anywhere else: DEVICE_NOT_KNOWN, and the password is not looked at. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Post('email/login')
  emailLogin(@Body() dto: EmailLoginDto) {
    const { person, token } = this.persons.loginWithPassword(dto.email, dto.password, dto.device);
    return { ...this.persons.view(person), token };
  }

  /** THIS DEVICE, CONFIRMED BY THE CODE TO THE INBOX, with the password in the same breath. The account is as it was. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('email/device')
  emailDevice(@Body() dto: EmailDeviceDto) {
    this.emailCodes.prove(dto.email, dto.emailCode);
    const device = this.persons.trustDeviceByEmail(dto.email, dto.password);
    this.emailCodes.consume(dto.email);
    return { device };
  }

  /** The password forgotten: the code to the inbox and a new one. Everybody else is signed out. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('email/reset')
  emailReset(@Body() dto: EmailResetDto) {
    const { device } = this.recovery.resetPassword(dto.email, dto.emailCode, dto.password, dto.device);
    return { reset: true, device };
  }

  /**
   * A code to the address ON an account — to get back in, or to undo a number change. Answers the same whether or
   * not any account uses that address: this door tells a stranger nothing about who is registered.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('account-code')
  accountCode(@Body() dto: AccountCodeDto, @Req() req?: AskedIn) {
    const { code } = this.recovery.sendAccountCode(dto.email, dto.why, screenOf(req));
    return isSandbox() && code ? { sent: true, code } : { sent: true };
  }

  /**
   * UNDO A NUMBER CHANGE — within 24 hours, with the OLD number and the PIN as it was, or with a code to the
   * account's email. The account goes back to the old number, every phone is signed out and the PIN is locked:
   * whoever moved it knew the PIN.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('phone/undo')
  undoNumber(@Body() dto: UndoNumberDto) {
    if (dto.email?.trim()) this.recovery.undoWithEmail(dto.email, dto.code ?? '');
    else if (dto.phone?.trim() && dto.pin?.trim()) this.recovery.undoWithOldNumber(dto.phone, dto.pin);
    else throw refused('FIELD_REQUIRED', said('refuse.identity.giveOldNumber'));
    return { undone: true };
  }

  /**
   * GET BACK IN WHEN THE NUMBER IS GONE AND THE PIN FORGOTTEN: the inbox, the national ID where the account has one,
   * a new number confirmed by code, a new PIN. It can be undone for 24 hours like any number change.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('recover')
  recover(@Body() dto: RecoverAccountDto) {
    const person = this.recovery.recoverByEmail(dto);
    // The code to the new number was typed on this device: it is the one device the new PIN works on.
    return { recovered: true, undoUntil: person.phoneChange?.undoUntil, device: this.persons.trustDevice(dto.newPhone) };
  }

  /**
   * THIS DEVICE, CONFIRMED BY THE CODE — for somebody who has an account and a PIN and is on a device their PIN has
   * never been used on. `auth/phone/request` sent the code and `auth/phone/verify` checked it; this hands the device
   * its key and spends the confirmation. Nothing about the account changes: the PIN is the one they had.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('device')
  confirmDevice(@Body() dto: ConfirmDeviceDto) {
    // 2026-12-23 — or by a tester's code staff made for this account: the PIN is still asked, on this phone or browser from now.
    if (!this.otp.isVerified(dto.phone) && !this.otp.testerConfirms(dto.phone)) throw refused('PHONE_NOT_VERIFIED', said('refuse.identity.verifyPhoneFirst'));
    const device = this.persons.trustDevice(dto.phone);
    this.otp.consume(dto.phone);
    return { device };
  }

  /**
   * Reopen the app: phone + PIN, no code — ON A DEVICE THE CODE WAS ONCE TYPED ON (`device`). Anywhere else the
   * answer is DEVICE_NOT_KNOWN and the PIN is not looked at. Locks after repeated wrong PINs — then the code again.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60) // each PIN locks after five; this stops one caller spreading guesses across many phones
  @Post('login')
  login(@Body() dto: PinLoginDto) {
    const { person, token } = this.persons.loginWithPin(dto.phone, dto.pin, dto.device, dto.unlock);
    return { ...this.persons.view(person), token };
  }

  /**
   * UNLOCK WITH FINGERPRINT OR FACE, step one (the owner, 2026-11-02): what the phone needs to sign — asked by number and
   * device key, from a sign-in screen. The same shape for everybody: a number nobody has, a device not theirs and a
   * device with nothing turned on all get a challenge and an empty list. Limited as the PIN door is.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Post('unlock/options')
  unlockOptions(@Body() dto: UnlockOptionsDto) {
    return this.passkeys.unlockOptions(dto.phone, dto.device);
  }

  /**
   * …step two: the phone's answer, for a TICKET — one use, two minutes — that the app's own sign-in door takes in place
   * of the PIN (`unlock`). The device is asked first, then the lock, as at the PIN door; a bad answer counts as a
   * wrong PIN. Limited as the PIN door is.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  @Post('unlock')
  unlock(@Body() dto: UnlockDto) {
    return this.passkeys.unlock(dto.phone, dto.device, dto.response as never);
  }

  /** Set or change the signed-in person's PIN. */
  @Roles('consumer')
  @Post('pin')
  setPin(@Body() dto: SetPinDto, @Actor() actor: IntrospectionResult) {
    // The same rule as the door: no PIN without a confirmed recovery email behind it.
    if (!this.persons.requireByDid(actor.did!).emailVerifiedAt) throw refused('FIELD_REQUIRED', said('refuse.identity.addEmailFirst'), { field: 'email' });
    this.persons.setPin(actor.did!, dto.pin);
    return { ok: true };
  }

  /**
   * Change your PIN — proven with the CURRENT PIN, not with a session (a phone left unlocked is not proof of who
   * holds it). A wrong current PIN counts toward the lockout. Other sessions end; this one gets a fresh sign-in.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('pin/change')
  changePin(@Body() dto: ChangePinDto) {
    const { person, token } = this.persons.changePin(dto.phone, dto.pin, dto.newPin, dto.device);
    return { ...this.persons.view(person), token };
  }

  /** The signed-in person + every role they hold (the role switcher reads this) + their self profile. */
  @Roles('consumer')
  @Get('me')
  me(@Actor() actor: IntrospectionResult) {
    return this.persons.view(this.persons.requireByDid(actor.did!));
  }

  /** Set the signed-in person's own display name and/or avatar (S29). Returns the updated self-view. */
  @Roles('consumer')
  @Patch('profile')
  setProfile(@Body() dto: ProfileDto, @Actor() actor: IntrospectionResult) {
    const person = this.persons.setProfile(actor.did!, dto);
    return this.persons.view(person);
  }

  /** "Act as" a held role → an actor token carrying that role's scopes + tenant. */
  @Roles('consumer')
  @Post('switch')
  switch(@Body() dto: SwitchRoleDto, @Actor() actor: IntrospectionResult) {
    const person = this.persons.requireByDid(actor.did!);
    /*
     * A FLEET OPENS ONLY ONCE IT IS ACTIVE, BY EVERY DOOR. The Fleet app's own sign-in refuses a fleet that is not
     * (`requireSignInByDid`); this switch did not, so a fleet staff had only registered — and, once fleets could sign
     * themselves up (2026-10-23), any fleet at all, a minute after signing up — was handed a manager's token before
     * anybody had looked at its papers.
     */
    if (dto.role === 'fleet_manager') {
      const link = person.roles.find((r) => r.role === 'fleet_manager' && r.status === 'active');
      if (link && !this.fleets.isActive(link.entityDid)) {
        throw refused('AUTH_NOT_ACTIVE', said('refuse.identity.fleetNotActive'));
      }
      const minted = this.persons.mintForRole(person, dto.role, actor.computer);
      // 2026-12-09 — the fleet's office signed in, by this door too: a code staff replace from now is read in the app (gap 1).
      if (link) this.fleets.noteOfficeSignedIn(link.entityDid);
      return minted;
    }
    return this.persons.mintForRole(person, dto.role, actor.computer);
  }

  /**
   * The receiver/sender home: every parcel this person is a party to (sent + received). Theirs is what belongs to
   * their ACCOUNT, and — retroactively (O4) — what is addressed to the number they sign in with and belongs to no
   * account yet; never what belonged to whoever had that number before. PII-free authenticated twins; the counterpart
   * stays hashed. S32d
   * also returns `freights` — any order of theirs that was too big for the parcel network and diverted to
   * dedicated freight, so a diverted order never vanishes from the buyer's home.
   */
  @Roles('consumer')
  @Get('parcels')
  myParcels(@Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    // 2026-12-09 — each step's note, and where a lost parcel turned up, in the language the app asks in (C2).
    return { ...this.parcels.partyTo(person, sayWhyFor(req)), freights: this.dispatch.freightsFor(person) };
  }

  /**
   * PG1 — parcel genesis from the sender's own phone: the IDENTICAL mint the vendor console gets (derived
   * size + cargo gate, locked price, shipment DID + twin + planned journey + printable label at creation).
   * Cash at the counter: the price locks NOW and the shop collects it at drop-off — so the label (the
   * sender's drop-off credential) issues immediately. The sender's identity comes from the TOKEN, never
   * the body. A P4+ load is REFUSED here (not diverted like a vendor's): the freight lane bills a shipper
   * at claim through the vendor prepaid rail, and a person has no billing rail yet — a silent divert would
   * be un-priced, un-consented free freight (the driver still gets paid). Refusing keeps the money
   * invariant; the Send UI explains and points at a PUDO shop.
   */
  @Scopes('shipment:create')
  @Roles('consumer')
  @Post('parcels')
  createParcel(@Body() dto: ConsumerSendDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    // 2026-12-13 — the sender's word that nothing in it is on the list of goods we never carry. Refused first.
    requireNothingForbidden(dto.nothingForbidden);
    if (!isPlausiblePhone(dto.receiverMobile)) throw refused('PHONE_INVALID', said('refuse.identity.receiverPhoneInvalid'));
    // 2026-11-05 — the one shop for drop-off and collection is a same-shop parcel (it was refused): one stop, priced below.
    const dims: [number, number, number] = [dto.dimensionsCm.l, dto.dimensionsCm.w, dto.dimensionsCm.h];
    const cargoClass = this.cargo.classify({ kg: dto.weightKg, dimsCm: dims });
    if (this.cargo.dedicatedRequired(cargoClass)) {
      throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.identity.cargoTooLarge', { cargoClass }));
    }
    const size = classifySize({ ...dto.dimensionsCm, kg: dto.weightKg });
    // ITEM 9 — a person sending from the app types real centimetres, so the transport is priced on what
    // the box measures rather than on the tier it lands in.
    // Priced from the vehicles that can carry this parcel — near the sender where they asked — as the quote was.
    // 2026-12-26 — where we only match, a carrier sells the trip in its own name: its price, chosen from `quote/carriers`, is checked as it is booked.
    const sold = this.parcels.soldByCarriersFrom(dto.originPudoDid);
    const quote = sold ? undefined : this.routing.quoteShipment(dto.originPudoDid, dto.destPudoDid, size, measuredFactor({ ...dto.dimensionsCm, kg: dto.weightKg }), { kg: dto.weightKg, fragile: dto.fragile, dims: dto.dimensionsCm, consumer: true, ...(dto.near ? { near: dto.near } : {}) });
    // Fail closed on price drift: a consumer send is billed the LOCKED leg (createConsumerSend), so the
    // sender's consented total must match the fresh locked quote. If the market moved between the quote
    // and this mint, refuse with the new total so the app can re-confirm — never silently bill a
    // different amount than the one shown at "Make my label".
    // Against the GROSS, because that is the money the sender hands over at the counter. Consent is to a
    // figure a person can be asked for, and tax is part of what they are asked for — gating on the net
    // would agree a price and collect a different one, which is the exact failure this gate exists to stop.
    if (quote && dto.expectedTotal != null && Math.abs(dto.expectedTotal - quote.locked.gross) > 0.001) {
      throw refused('PRICE_CHANGED', said('refuse.identity.priceChanged', { price: number(quote.locked.gross.toFixed(2), quote.locked.gross, 2) }), { newTotal: quote.locked.gross });
    }
    const { parcel, code } = this.parcels.createConsumerSend({
      senderPersonDid: person.personDid,
      senderPhoneHash: person.phoneHash,
      receiverMobile: dto.receiverMobile,
      originAgentDid: dto.originPudoDid,
      destAgentDid: dto.destPudoDid,
      dimensionsCm: dto.dimensionsCm,
      weightKg: dto.weightKg,
      fragile: dto.fragile,
      natureCode: dto.natureCode,
      ...(quote ? { quote } : { carrier: { ...(dto.carrierEntityId ? { entityId: dto.carrierEntityId } : {}), ...(dto.expectedTotal != null ? { expectedTotal: dto.expectedTotal } : {}) } }),
      // 2026-11-23 — to another EU country on its road route: the sender's word on what it holds (step 3b).
      noGoodsWithOwnRules: dto.noGoodsWithOwnRules,
      nothingForbidden: true,
    });
    // Field-picked response (S25): the sender's authenticated twin view + their drop-off credential + the
    // locked price + the planned journey — never the raw Parcel (it carries the counterparty's number).
    let journey: { hops: string[]; mdpRouted: boolean; pickupReadyAt: string } | undefined;
    try {
      const j = this.routing.planJourney({ originAgentDid: parcel.originAgentDid, destAgentDid: parcel.destAgentDid!, weightKg: parcel.weightKg });
      journey = { hops: j.hops.map((h) => h.label), mdpRouted: j.mdpRouted, pickupReadyAt: j.pickupReadyAt };
    } catch {
      journey = undefined; // best-effort, like the public track surface — the mint itself already succeeded
    }
    return {
      parcel: this.parcels.consumerParcel(parcel.parcelId, person, sayWhyFor(req)),
      // 2026-11-20 — a code to show at the shop, not a label: the shop prints the label once it is paid there (P4-e).
      code,
      // `total` is the GROSS — the cash this sender hands over at the counter. `tax` names the part of it
      // that is not ours, because a person is entitled to see the tax they paid and, in most places, a
      // receipt is required to say so. The platform's own three layers stay out of it: a buyer sees a price — in its
      // money, said beside it (a sum is never said bare).
      price: parcel.carrierBooked ? { routeMode: 'locked' as const, currency: parcel.carrierBooked.currency, total: parcel.carrierBooked.price } : { routeMode: parcel.routeMode, currency: parcelCurrency(parcel), total: parcel.shipmentCost, transport: parcel.transportCost, nodeFees: parcel.nodeFees, platformFee: parcel.platformFee, km: parcel.routeKm, ceiling: parcel.ceilingCost, tax: parcel.shipmentTax, taxLabel: parcel.taxLabel },
      journey,
    };
  }

  /**
   * 2026-11-21 — PAY THIS BOOKING ONLINE NOW (the payments plan, 5a; P5-a "netherlands first", P5-b "it stays optional"): whether
   * it can be (where Mollie runs, in euros), and the latest payment — asked of Mollie again while one is open. Its sender only.
   */
  @Roles('consumer')
  @Get('parcels/:id/pay')
  bookingPay(@Param('id') id: string, @Actor() actor: IntrospectionResult): Promise<BookingPayView> {
    const person = this.persons.requireByDid(actor.did!);
    if (!this.parcels.sentBy(id, person) || !this.bookings) throw refused('NOT_FOUND', said('refuse.identity.noSuchParcel'));
    return this.bookings.look(id);
  }

  /**
   * 2026-11-21 — CALL OFF THIS BOOKING, BEFORE IT IS HANDED IN (the payments plan, 5c): its sender only. The place held at the shop
   * is given back; paid online, the money goes back to the account that paid.
   */
  @Roles('consumer')
  @Post('parcels/:id/cancel')
  cancelBooking(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    this.parcels.cancelByItsSender(id, person);
    return { parcel: this.parcels.consumerParcel(id, person, sayWhyFor(req)) };
  }

  /** 2027-01-02 — its code was closed by too many wrong ones: a new one, for whoever reads it, without calling us (ParcelService.renewOwnCode). */
  @Roles('consumer')
  @Post('parcels/:id/new-code')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  newCode(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    this.parcels.renewOwnCode(id, person);
    return { parcel: this.parcels.consumerParcel(id, person, sayWhyFor(req)) };
  }

  /** Pay it now: a Mollie payment by iDEAL for its price; the sender is sent to their bank and comes back to this booking. */
  @Roles('consumer')
  @Post('parcels/:id/pay')
  payBooking(@Param('id') id: string, @Actor() actor: IntrospectionResult): Promise<BookingPayView> {
    const person = this.persons.requireByDid(actor.did!);
    if (!this.parcels.sentBy(id, person) || !this.bookings) throw refused('NOT_FOUND', said('refuse.identity.noSuchParcel'));
    return this.bookings.ask(id, person.personDid);
  }

  /** One parcel the caller is a party to — the authenticated twin + status timeline (404 to a non-party). */
  @Roles('consumer')
  @Get('parcels/:id')
  parcel(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    const view = this.parcels.consumerParcel(id, person, sayWhyFor(req));
    // Their own door, paid first (2026-10-27): where it stands, beside the parcel it brings.
    const door = this.doors?.viewFor(person.personDid, id);
    // 2026-11-05 — the store an order came from, to its receiver: named on the rating card, linked to its public record,
    // and whether this order was rated already — the app forgot that on a reload and offered the form again.
    const shop = view.vendorOrder && view.relation === 'received' ? this.merchants.storeOf(this.parcels.get(id)) : undefined;
    const store = shop ? { ...shop, rated: Boolean(this.merchants.forParcel(id)) } : undefined;
    // 2026-12-18 (L20) — nobody collected it: the offer to bring it back to its sender, where there is one.
    const returnOffer = view.relation === 'sent' ? this.returns?.senderOfferView(id, person.personDid) : undefined;
    // Each left out of the answer when there is none (undefined is not sent).
    return { ...view, door, store, returnOffer };
  }

  /**
   * 2026-12-18 (L20) — ITS SENDER ANSWERS THE OFFER TO BRING IT BACK: yes, a new parcel to the shop it was handed in at, paid in cash
   * there as they collect it; no, it goes on to staff as before. Its sender only; another's parcel is not found.
   */
  @Roles('consumer')
  @Post('parcels/:id/return-offer')
  answerReturnOffer(@Param('id') id: string, @Body() dto: SenderReturnAnswerDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    if (!this.parcels.sentBy(id, person) || !this.returns) throw refused('NOT_FOUND', said('refuse.identity.noSuchParcel'));
    const offer = this.returns.answerBySender(id, person.personDid, dto.accept);
    return { parcel: this.parcels.consumerParcel(id, person, sayWhyFor(req)), ...(offer.returnParcelId ? { returnParcelId: offer.returnParcelId } : {}) };
  }

  /**
   * THEIR OWN DOOR, PAID FIRST BY MOBILE MONEY (the user, 2026-10-27: "Mobile money first"): for goods coming back to them
   * from a hub, what it would be — with `lat`/`lng`, the most to allow suggested. Nothing is written.
   */
  @Roles('consumer')
  @Get('parcels/:id/door')
  @ApiQuery({ name: 'lat', required: false })
  @ApiQuery({ name: 'lng', required: false })
  doorPreview(@Param('id') id: string, @Query('lat') lat: string | undefined, @Query('lng') lng: string | undefined, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): Promise<DoorPreview> {
    const to = lat != null && lng != null && lat !== '' && lng !== '' ? { lat: Number(lat), lng: Number(lng) } : undefined;
    return this.doorsOrRefuse(actor).preview(actor.did!, id, to, sayWhyFor(req));
  }

  /** Ask for it: the box is held at the hub, and M-Pesa asks them for the most they allow. Limited: each one prompts a phone. */
  @Roles('consumer')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('parcels/:id/door')
  door(@Param('id') id: string, @Body() dto: DoorRequestDto, @Actor() actor: IntrospectionResult): Promise<DoorView> {
    return this.doorsOrRefuse(actor).request(actor.did!, id, { to: { lat: dto.lat, lng: dto.lng }, label: dto.label, maxSpend: dto.maxSpend, phone: dto.phone });
  }

  /** Raise the most while no driver has taken it: M-Pesa asks for the difference (the user, 2026-10-27: "Yes, a second M-Pesa ask"). */
  @Roles('consumer')
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('parcels/:id/door/raise')
  doorRaise(@Param('id') id: string, @Body() dto: PersonDoorRaiseDto, @Actor() actor: IntrospectionResult): Promise<DoorView> {
    return this.doorsOrRefuse(actor).raise(actor.did!, id, { maxSpend: dto.maxSpend });
  }

  /** Give it up: before paying, at once; with a load no driver has taken, to the shop instead — all of it back. */
  @Roles('consumer')
  @Post('parcels/:id/door/cancel')
  doorCancel(@Param('id') id: string, @Actor() actor: IntrospectionResult): DoorView {
    return this.doorsOrRefuse(actor).cancel(actor.did!, id);
  }

  private doorsOrRefuse(actor: IntrospectionResult): PersonDoorService {
    // Their own act, and their own money: staff ask for nothing in a person's name (they read the parcel under Find a parcel).
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.identity.ownDoor'));
    if (!this.doors) throw refused('INVALID_STATE', said('refuse.identity.doorNotOpen'));
    return this.doors;
  }

  /** The receiver attaches their own delivered-state photo (proof of what they received) — S23. */
  @Roles('consumer')
  @Post('parcels/:id/pod')
  addPod(@Param('id') id: string, @Body() dto: PodDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    return this.parcels.attachPod(id, person, person.personDid, dto.photoRef, sayWhyFor(req));
  }

  /**
   * The receiver answers the final notice — the four things a person can do about a closed window.
   *
   * On their OWN parcel only, and 404 otherwise: this is the one screen in the network where somebody
   * can give up a claim to goods, so it must not be possible to do it to somebody else's.
   *
   * Returns their twin rather than a bare acknowledgement, because three of the four choices change what
   * the app should be showing them and a screen that has to guess will guess wrong.
   */
  /**
   * 2026-11-06 — ITS PICKUP SHOP CLOSED (the owner, point 6): the receiver chooses one of the shops the driver with it picked.
   * The bag goes to the shop most of its buyers choose, until the driver gets there.
   */
  @Roles('consumer')
  @Post('parcels/:id/pickup-shop')
  choosePickupShop(@Param('id') id: string, @Body() dto: PickupShopChoiceDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    this.parcels.requireReceiver(id, person);
    if (!this.shopChoices) throw refused('INVALID_STATE', said('refuse.identity.shopChoiceNotRunning'));
    this.shopChoices.choose(id, dto.shopDid);
    return { parcel: this.parcels.consumerParcel(id, person, sayWhyFor(req)) };
  }

  @Roles('consumer')
  @Post('parcels/:id/collection-response')
  collectionResponse(@Param('id') id: string, @Body() dto: CollectionResponseDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    this.parcels.requireReceiver(id, person);
    if (dto.choice === 'relinquish') this.refuseWhileUndoable(person.personDid, said('refuse.identity.undoWhatGiveUp'));
    const { outcome } = this.unclaimed.respond(id, dto.choice, dto.note);
    return { outcome, parcel: this.parcels.consumerParcel(id, person, sayWhyFor(req)) };
  }

  /**
   * The receiver names somebody to collect for them.
   *
   * The code comes BACK to the receiver, which is the point: they are the one who has to pass it on, and
   * a code the network delivered straight to the neighbour would be the network deciding who a person
   * trusts. Their own code keeps working alongside it, and the shop still learns neither.
   */
  /**
   * 2026-11-06 — WHAT DROPPING IT OFF AT ANOTHER SHOP WOULD DO (the owner: "moving needs a re-price … so the user is aware of
   * the implication"): the price the counter will take in cash from there, beside the one it was booked at — or why not.
   */
  @Roles('consumer')
  @Get('parcels/:id/move')
  @ApiQuery({ name: 'to', required: true, description: 'The id of the shop it would be dropped off at instead' })
  movePreview(@Param('id') id: string, @Query('to') to: string, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn): MoveView {
    const person = this.persons.requireByDid(actor.did!);
    if (!this.parcels.sentBy(id, person) || !this.moves) throw refused('NOT_FOUND', said('refuse.identity.noSuchParcel'));
    return this.moves.preview(id, (to ?? '').trim(), sayWhyFor(req));
  }

  /** Drop it off at another shop instead, at the price the sender was shown. */
  @Roles('consumer')
  @Post('parcels/:id/move')
  move(@Param('id') id: string, @Body() dto: MoveDropOffDto, @Actor() actor: IntrospectionResult): MovedView {
    const person = this.persons.requireByDid(actor.did!);
    if (!this.parcels.sentBy(id, person) || !this.moves) throw refused('NOT_FOUND', said('refuse.identity.noSuchParcel'));
    return this.moves.move(id, dto.to.trim(), dto.expectedTotal, person.personDid);
  }

  @Roles('consumer')
  @Post('parcels/:id/nominate-collector')
  nominateCollector(@Param('id') id: string, @Body() dto: NominateCollectorDto, @Actor() actor: IntrospectionResult) {
    const person = this.persons.requireByDid(actor.did!);
    this.parcels.requireReceiver(id, person);
    this.refuseWhileUndoable(person.personDid, said('refuse.identity.undoWhatNameCollector'));
    return this.unclaimed.nominate(id, dto.name, dto.phone ? hashPhone(dto.phone) : undefined);
  }

  /**
   * The receiver rates the STORE they bought from — stars and tags, on a parcel we actually carried.
   *
   * That last part is the whole point: a public review site cannot tell a real customer from a paid one,
   * and we can, because we moved the parcel. Verified beats volume. One verdict per shipment, so nobody
   * can stack a merchant either way, and only after delivery — an opinion about a parcel that has not
   * arrived is an opinion about waiting, which the measured half already reports better.
   */
  @Roles('consumer')
  @Post('parcels/:id/rate-store')
  rateStore(@Param('id') id: string, @Body() dto: RateMerchantDto, @Actor() actor: IntrospectionResult) {
    const person = this.persons.requireByDid(actor.did!);
    return this.merchants.rate({ parcelId: id, phoneHash: person.phoneHash, personDid: person.personDid, stars: dto.stars, tags: dto.tags });
  }

  /**
   * WHAT CANNOT BE TAKEN BACK WAITS FOR THE DAY IN WHICH A NUMBER CHANGE CAN BE UNDONE. Giving a parcel up, and naming
   * somebody else to collect it, are the two things on this surface that an undo could not put right — and for that
   * day the account may be in the hands of whoever moved it. Refused outright, with the hour it ends, rather than
   * held: the same way a second number change is refused in that day.
   */
  private refuseWhileUndoable(personDid: string, what: Said): void {
    const until = this.persons.undoOpenUntil(personDid);
    if (until) throw refused('INVALID_STATE', said('refuse.identity.undoStillOpen', { what }), { until });
  }

  /** The receiver files a delivery dispute (reason + photo) → routed to the vendor / sender + control tower. */
  @Roles('consumer')
  @Post('parcels/:id/dispute')
  disputeParcel(@Param('id') id: string, @Body() dto: BuyerDisputeDto, @Actor() actor: IntrospectionResult, @Req() req?: AskedIn) {
    const person = this.persons.requireByDid(actor.did!);
    return this.parcels.buyerDispute(id, person, person.personDid, dto.reason, dto.photoRef, sayWhyFor(req));
  }

  /**
   * Create (or return) an invite for a contact → a token the app turns into a shareable link (S24). 2026-11-01: from EVERY
   * app (the owner: "invite a contact" in every app's settings) — an invite is a PERSON's, so it is the person behind the
   * sign-in who invites: a shopkeeper, a hub's keeper, a driver, a fleet's office alike.
   */
  @SignedIn()
  @Post('invites')
  createInvite(@Body() dto: CreateInviteDto, @Actor() actor: IntrospectionResult) {
    const person = this.inviter(actor);
    return toInviteView(this.invites.create(person.personDid, dto.channels));
  }

  /** The inviter's sent invites + how many turned into joins (the growth credit) — PII-free. */
  @SignedIn()
  @Get('invites')
  myInvites(@Actor() actor: IntrospectionResult) {
    return this.invites.forInviter(this.inviter(actor).personDid);
  }

  /** The person who invites: the one behind the sign-in — a consumer's own DID, any other app's signed-in person. */
  private inviter(actor: IntrospectionResult) {
    const did = actor?.personDid ?? (actor?.role === 'consumer' ? actor.did : undefined);
    if (!did) throw refused('FORBIDDEN', said('refuse.identity.inviteNeedsPerson'));
    return this.persons.requireByDid(did);
  }

  /** The invite landing check — validates the token without exposing the inviter or the invitee. */
  @Public()
  @Get('invite/:token')
  invitePreview(@Param('token') token: string) {
    return this.invites.preview(token);
  }
}
