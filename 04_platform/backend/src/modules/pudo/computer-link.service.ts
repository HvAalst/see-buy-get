import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AuthService } from '../../foundation/auth/auth.service';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { AccountService } from './account.service';
import type { ComputerApp, ComputerAskedView, ComputerCollectedView, ComputerConnectView, ComputerLookView, LinkedComputer } from './computer-link.types';
import { FleetManagerService } from './fleet-manager.service';
import { fleetShown } from './fleet-shown';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { PersonService } from './person.service';
import { keyFingerprint, screenCode, tvCodeOf } from './tv.service';
import { VendorService } from './vendor.service';

/** How long a code on a computer works: as long as it takes to find the phone, and no longer than a person sits there. */
export const COMPUTER_CODE_MS = 5 * 60_000;
/** Computers waiting at once: past it the one waiting longest is let go, and shows a new code by itself. */
export const COMPUTER_MOST_WAITING = 5_000;

/**
 * Whose sign-in a computer gets: a person's, a fleet's by a person of its office, or a shop's, hub's or store's own account. 2026-12-31 — or the
 * store of somebody who sells in a chat, who has no account but their own: their phone's key and their PIN connect it, and it opens their store.
 */
type Holder = { kind: 'person'; personDid: string; openAt?: string } | { kind: 'fleet'; personDid: string; fleetDid: string } | { kind: 'account'; did: string } | { kind: 'seller'; personDid: string; storeDid: string };

interface ComputerAsk {
  code: string;
  keyHash: string;
  app: ComputerApp;
  name: string;
  until: number;
  /** Somebody said yes on their phone; the computer has not asked since. */
  yes?: { holder: Holder; keep: boolean; who?: string };
}

/** The apps a person opens as themselves: any of these on the phone is the same person, so any of them connects any of them. */
const PERSON_APPS: readonly ComputerApp[] = ['business', 'genesis', 'partner'];
/** The sign-ins that are a person's own. Not a shop's, hub's or store's: those know a person too, and are an account's. */
const PERSON_ROLES: ReadonlySet<string | undefined> = new Set(['consumer', 'business', 'partner', 'driver', 'fleet_manager']);
/** Whose own account opens which app. */
const ACCOUNT_APPS: Partial<Record<ComputerApp, string>> = { agent: 'agent', mdp: 'mdp', vendor: 'genesis' };

/**
 * 2026-12-26 — COMPUTERS CONNECTED FROM THE PHONE (computer-link.types.ts). What must stay true:
 *
 * - THE COMPUTER PROVES NOTHING AND LEARNS NOTHING until somebody said yes. It holds a secret of its own; only its fingerprint is here.
 * - WHO SAYS YES holds the phone: a phone the sign-in already works on (its key), and the PIN or the password again. A phone left
 *   open on a counter connects nobody's computer.
 * - THE COMPUTER GETS A SIGN-IN OF ITS OWN, marked with the computer's id (`computer`), as does every session opened from it — so
 *   disconnecting one computer ends that one, at once, and leaves the phone and the rest signed in.
 * - IT IS IN THE LIST under Settings either way: remembered (the person's own computer), or for this one time, when its key is never
 *   handed over and it is forgotten within the day.
 * - THE HOLDER IS TOLD, in the bell and by email: a code can be put in front of somebody by a stranger.
 *
 * The codes are in memory and nowhere else, as a television's: they live five minutes, and there is one writer (store-postgres).
 */
@Injectable()
export class ComputerLinkService {
  private readonly byCode = new Map<string, ComputerAsk>();
  private readonly byKey = new Map<string, ComputerAsk>();

  constructor(
    private readonly persons: PersonService,
    private readonly accounts: AccountService,
    private readonly fleets: FleetManagerService,
    private readonly vendors: VendorService,
    private readonly auth: AuthService,
    @Optional() private readonly events?: EventBus,
  ) {}

  /** A code for a computer to show, and its secret. */
  ask(app: ComputerApp, name: string, now: number = Date.now()): ComputerAskedView {
    this.sweep(now);
    while (this.byCode.size >= COMPUTER_MOST_WAITING) this.drop([...this.byCode.values()][0]);
    const code = screenCode((c) => this.byCode.has(c));
    const secret = randomBytes(32).toString('base64url');
    const ask: ComputerAsk = { code, keyHash: keyFingerprint(secret), app, name, until: now + COMPUTER_CODE_MS };
    this.byCode.set(code, ask);
    this.byKey.set(ask.keyHash, ask);
    return { code, secret, seconds: COMPUTER_CODE_MS / 1000 };
  }

  /** What computer shows this code, said on the phone before anybody says yes — and whether this sign-in can connect it. */
  look(actor: IntrospectionResult | undefined, typed: string, keys: string[] | undefined, now: number = Date.now()): ComputerLookView {
    this.aHolder(actor);
    const ask = this.showing(typed, now);
    const holder = this.holderOf(actor, ask.app);
    return { app: ask.app, name: ask.name, fits: Boolean(holder), which: this.whichKey(actor, keys) };
  }

  /** Yes, on the phone. Refused before anything is kept: a code no computer shows, another app's, a phone we do not know, a wrong PIN. */
  connect(actor: IntrospectionResult | undefined, input: { code: string; devices?: string[]; secret?: string; unlock?: string; keep?: boolean; who?: string }, now: number = Date.now()): ComputerConnectView {
    this.aHolder(actor);
    const ask = this.showing(input.code, now);
    const holder = this.holderOf(actor, ask.app);
    if (!holder) throw refused('INVALID_STATE', said('refuse.computer.otherApp'), { app: ask.app });
    const which = this.whichKey(actor, input.devices);
    if (which < 0) throw refused('DEVICE_NOT_KNOWN', said('refuse.computer.phoneNotKnown'));
    if (holder.kind === 'account') this.accounts.confirmHolder(holder.did, { password: input.secret, unlock: input.unlock, device: input.devices?.[which] });
    else this.persons.confirmPin(holder.personDid, input.secret ?? '');
    ask.yes = { holder, keep: input.keep === true, ...(input.who?.trim() ? { who: input.who.trim() } : {}) };
    // Nobody else connects it with the same code; the computer itself still asks by its secret.
    this.byCode.delete(ask.code);
    return { connected: true, name: ask.name, app: ask.app };
  }

  /** The computer asking, every few seconds: signed in, once — or still waiting, or its code is gone. */
  collect(secret: string, now: number = Date.now()): ComputerCollectedView {
    const ask = this.byKey.get(keyFingerprint(secret));
    if (!ask || ask.until <= now) return { state: 'gone' };
    if (!ask.yes) return { state: 'waiting' };
    const { holder, keep, who } = ask.yes;
    this.drop(ask);
    const computer: LinkedComputer = { id: `cmp_${randomBytes(9).toString('hex')}`, name: ask.name, kept: keep };
    if (holder.kind === 'account') {
      const { device, ...signedIn } = this.accounts.signInComputer(holder.did, computer, now);
      this.tell(holder.did, computer);
      const vendor = signedIn.role === 'vendor' ? this.vendors.byDid(signedIn.did) : undefined;
      const signIn = vendor ? { ...VendorService.publicView(vendor), ...signedIn, hasAccount: true } : signedIn;
      return { state: 'connected', signIn: signIn as unknown as Record<string, unknown>, ...(keep ? { device } : {}) };
    }
    // Asked again before anything is kept: taken out of the fleet's office between the yes and now, they do not get in by it.
    const fleet = holder.kind === 'fleet' ? this.fleets.requireSignInByDid(holder.fleetDid) : undefined;
    if (fleet && !this.persons.requireByDid(holder.personDid).roles.some((r) => r.role === 'fleet_manager' && r.entityDid === fleet.did && r.status === 'active')) {
      throw refused('AUTH_FAILED', said('refuse.controller.thatAccountCannotManageThisFleet'));
    }
    // …and a seller's store likewise: closed or at rest since, it is not opened.
    const store = holder.kind === 'seller' ? this.vendors.byDid(holder.storeDid) : undefined;
    if (holder.kind === 'seller' && !this.persons.requireByDid(holder.personDid).roles.some((r) => r.role === 'vendor' && r.entityDid === store?.did && r.status === 'active')) {
      throw refused('AUTH_FAILED', said('refuse.computer.notYours'));
    }
    const { person, token, device } = this.persons.signInComputer(holder.personDid, computer, now);
    const opens = { ...(keep ? { device, ...(who ? { who } : {}) } : {}) };
    if (fleet) {
      const view = this.persons.view(person);
      const name = (view as { displayName?: string }).displayName?.trim();
      const office = this.auth.mintActorToken({ role: 'fleet_manager', did: fleet.did, tenant: fleet.did, revocationKey: person.personDid, personDid: person.personDid, computer: computer.id, ...(name ? { actorName: name } : {}) });
      return { state: 'connected', signIn: { ...fleetShown(fleet), person: view, token: office } as unknown as Record<string, unknown>, ...opens };
    }
    if (store) {
      const { token: theirs } = this.persons.mintForRole(person, 'vendor', computer.id);
      return { state: 'connected', signIn: { vendorId: store.vendorId, did: store.did, name: store.name, seller: true, token: theirs } as unknown as Record<string, unknown>, ...opens };
    }
    return { state: 'connected', signIn: { ...this.persons.view(person), token } as unknown as Record<string, unknown>, ...opens, ...(holder.kind === 'person' && holder.openAt ? { openAt: holder.openAt } : {}) };
  }

  /** One computer disconnected, from any phone or computer signed in: its sign-in ends now, and what it was remembered by is forgotten. */
  disconnect(actor: IntrospectionResult | undefined, id: string): { disconnected: boolean } {
    const mine = this.isAccount(actor) ? this.accounts.forgetComputer(actor?.did ?? '', id) : this.persons.forgetComputer(this.personOf(actor), id);
    if (mine) this.auth.endComputer(id);
    return { disconnected: mine };
  }

  /* ------------------------------------------------------------------------------------------------ inside -- */

  /** Somebody's own sign-in, of a kind that has computers: a person's, or a shop's, hub's or store's. Never staff's, nor a machine's. */
  private aHolder(actor: IntrospectionResult | undefined): void {
    if (!actor?.did || !(PERSON_ROLES.has(actor.role) || Object.values(ACCOUNT_APPS).includes(actor.role ?? ''))) throw refused('FORBIDDEN', said('refuse.computer.notYours'));
  }

  private showing(typed: string, now: number): ComputerAsk {
    const ask = this.byCode.get(tvCodeOf(typed));
    if (!ask || ask.until <= now) throw refused('NOT_FOUND', said('refuse.computer.codeWrong'), { field: 'code' });
    return ask;
  }

  /** Which of the phone's keys is this sign-in's own: the account's, or the person's. */
  private whichKey(actor: IntrospectionResult | undefined, keys: string[] | undefined): number {
    if (this.isAccount(actor)) return (keys ?? []).findIndex((key) => this.accounts.knowsPhone(actor?.did ?? '', key));
    return actor?.personDid ? this.persons.whichDevice(actor.personDid, keys) : -1;
  }

  private personOf(actor: IntrospectionResult | undefined): string {
    if (!actor?.personDid || !(PERSON_ROLES.has(actor.role) || this.isSeller(actor))) throw refused('FORBIDDEN', said('refuse.computer.notYours'));
    return actor.personDid;
  }

  /** The store of somebody who sells in a chat, opened by themselves: a store's sign-in with no email and password of its own. */
  private isSeller(actor: IntrospectionResult | undefined): boolean {
    return Boolean(actor?.role === ACCOUNT_APPS.vendor && actor?.personDid && this.vendors.byDid(actor.did ?? '')?.seller);
  }

  /** A shop's, hub's or store's own account, which knows its phones by its own keys. */
  private isAccount(actor: IntrospectionResult | undefined): boolean {
    return Object.values(ACCOUNT_APPS).includes(actor?.role ?? '') && !this.isSeller(actor);
  }

  private holderOf(actor: IntrospectionResult | undefined, app: ComputerApp): Holder | undefined {
    return app === 'vendor' && this.isSeller(actor) ? { kind: 'seller', personDid: actor!.personDid!, storeDid: actor!.did! } : holderOf(actor, app);
  }

  /** An account's holder is told in its bell; a person is told by PersonService, in the bell and by email. */
  private tell(did: string, computer: LinkedComputer): void {
    void this.events?.publish(GlosEvent.Pudo.PersonDeviceConfirmed, { personDid: did, driverDids: [], by: 'computer', computer: computer.name }, { source: 'pudo' }).catch(() => undefined);
  }

  private sweep(now: number): void {
    // The oldest first: every code lives as long, so the first one still good ends the sweep.
    for (const ask of this.byKey.values()) {
      if (ask.until > now) break;
      this.drop(ask);
    }
  }

  private drop(ask: ComputerAsk): void {
    this.byCode.delete(ask.code);
    this.byKey.delete(ask.keyHash);
  }
}

/** Whose sign-in this one can give a computer that shows `app` — or none: another app has to be open on the phone, or it is staff. */
function holderOf(actor: IntrospectionResult | undefined, app: ComputerApp): Holder | undefined {
  if (!actor?.did || !actor.role) return undefined;
  const account = ACCOUNT_APPS[app];
  if (account) return actor.role === account ? { kind: 'account', did: actor.did } : undefined;
  if (!actor.personDid || !PERSON_ROLES.has(actor.role)) return undefined;
  if (app === 'fleet') return actor.role === 'fleet_manager' ? { kind: 'fleet', personDid: actor.personDid, fleetDid: actor.did } : undefined;
  if (!PERSON_APPS.includes(app)) return undefined;
  return { kind: 'person', personDid: actor.personDid, ...(actor.role === app && actor.tenant ? { openAt: actor.tenant } : {}) };
}
