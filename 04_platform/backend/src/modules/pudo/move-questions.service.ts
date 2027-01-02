import { Injectable, Optional } from '@nestjs/common';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { MOVE_PARCEL_OLDER_DAYS, MOVE_PARCELS_SHOWN, MOVE_QUESTIONS, MOVE_SIGNS, type MoveFile, type MoveQuestion } from './account-move.types';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';
import { PayoutNumberService } from './payout-number.service';
import { PersonService } from './person.service';
import type { Person } from './person.types';

const DAY = 86_400_000;
const PURPOSE = 'account-move';

/** The signs that count: no spaces, strokes or dots, and no difference between small and large letters. */
const signs = (s: string): string => s.toUpperCase().replace(/[^0-9A-Z]/g, '');

const endOf = (s: string): string => signs(s).slice(-MOVE_SIGNS);

/**
 * 2027-01-02 — WHAT ONLY THE HOLDER OF AN ACCOUNT KNOWS (account-move.types.ts). Somebody asks for an account to be moved and has neither its
 * number nor its PIN: this says which things they can be asked, and what we hold, for whoever asks to hold the answer against.
 *
 * It first said right or wrong and never the answer, because whoever asks could pass it on. The owner, the same day: the details stand in the
 * console, so that it takes a second to confirm. What guards it now: the file is opened in the name of whoever looks, it holds ends and not whole
 * numbers, and a second person asks something themselves.
 *
 * Left out, because a colleague or a neighbour knows them too: their plate, their fleet, their shop, when they signed up.
 */
@Injectable()
export class MoveQuestionsService {
  constructor(
    private readonly persons: PersonService,
    private readonly drivers: DriverService,
    private readonly agents: AgentService,
    private readonly managers: FleetManagerService,
    private readonly vault: IdentityVault,
    @Optional() private readonly mdps?: MdpService,
    @Optional() private readonly parcels?: ParcelService,
    @Optional() private readonly payoutNumbers?: PayoutNumberService,
  ) {}

  /** What can be asked of the holder of this account, the strongest first. */
  askable(person: Person, askedAt: string): MoveQuestion[] {
    const can: Record<MoveQuestion, () => boolean> = {
      email: () => Boolean(person.emailHash && person.emailVerifiedAt),
      payout: () => this.payoutEnds(person).length > 0,
      parcel: () => this.parcelsOf(person, askedAt).length > 0,
      licence: () => this.licencesOf(person).some((l) => l.ends),
      licenceUntil: () => this.licencesOf(person).some((l) => l.until),
    };
    return MOVE_QUESTIONS.filter((q) => can[q]());
  }

  /** Their file: what we hold, beside what they show and say. */
  file(person: Person, askedAt: string, staffKey: string): MoveFile {
    const own = person.emailVerifiedAt && person.vaultRef && this.vault.exists(person.vaultRef) ? this.vault.reveal(person.vaultRef, { purpose: PURPOSE, requesterDid: `staff:${staffKey}` }).email : undefined;
    const parcels = this.parcelsOf(person, askedAt).sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
    return {
      ...(typeof own === 'string' && own ? { email: own } : {}),
      idEnds: [...new Set(this.identityOf(person, staffKey).numbers.map(endOf))],
      licences: this.licencesOf(person),
      payoutEnds: [...new Set(this.payoutEnds(person))],
      parcels: parcels.slice(0, MOVE_PARCELS_SHOWN),
      parcelsMore: Math.max(0, parcels.length - MOVE_PARCELS_SHOWN),
      photos: this.rolesOf(person).flatMap(({ role, did }) => {
        const mediaId = role === 'driver' ? this.drivers.find(did)?.portrait?.photoRef : undefined;
        return mediaId ? [{ did, mediaId }] : [];
      }),
    };
  }

  /** The names the account is on, and the numbers of its identity documents: as given at sign-up, else the name they chose. */
  identityOf(person: Person, staffKey: string): { names: string[]; numbers: string[] } {
    const held = this.refsOf(person).map((ref) => this.vault.reveal(ref, { purpose: PURPOSE, requesterDid: `staff:${staffKey}` }) as Record<string, unknown>);
    const text = (v: unknown): string[] => (typeof v === 'string' && v.trim() ? [v.trim()] : []);
    const names = [...new Set(held.flatMap((h) => text(h.fullName)))];
    const chosen = names.length || !person.vaultRef || !this.vault.exists(person.vaultRef) ? [] : text(this.vault.reveal(person.vaultRef, { purpose: PURPOSE, requesterDid: `staff:${staffKey}` }).fullName);
    return { names: [...names, ...chosen], numbers: held.flatMap((h) => text(h.governmentId)).filter((n) => signs(n)) };
  }

  /* ------------------------------------------------------------------------------------------- */

  private refsOf(person: Person): string[] {
    return this.rolesOf(person).flatMap(({ role, did }) => {
      const ref = role === 'driver' ? this.drivers.find(did)?.vaultRef : role === 'agent' ? this.agents.find(did)?.vaultRef : role === 'fleet_manager' ? this.fleetRef(did) : undefined;
      return ref && this.vault.exists(ref) ? [ref] : [];
    });
  }

  private fleetRef(did: string): string | undefined {
    try {
      return this.managers.get(did).vaultRef;
    } catch {
      return undefined; // a fleet that is gone names nobody
    }
  }

  private payoutEnds(person: Person): string[] {
    return this.rolesOf(person).flatMap(({ role, did }) => {
      const payee = role === 'mdp' ? this.mdps?.byDid(did)?.mdpId : did;
      return payee ? (this.payoutNumbers?.endsOf(payee, person.phoneHash) ?? []) : [];
    });
  }

  private parcelsOf(person: Person, askedAt: string): MoveFile['parcels'] {
    const before = Date.parse(askedAt) - MOVE_PARCEL_OLDER_DAYS * DAY;
    return (this.parcels?.ofPhoneHash(person.phoneHash) ?? []).filter((p) => Date.parse(p.acceptedAt) < before).map((p) => ({ parcelId: p.parcelId, acceptedAt: p.acceptedAt }));
  }

  private licencesOf(person: Person): MoveFile['licences'] {
    return this.rolesOf(person).flatMap(({ role, did }) => {
      const held = role === 'driver' ? this.drivers.find(did)?.licence : undefined;
      const line = { ...(held?.number && signs(held.number).length >= MOVE_SIGNS ? { ends: endOf(held.number) } : {}), ...(held?.expiresAt ? { until: held.expiresAt.slice(0, 10) } : {}) };
      return line.ends || line.until ? [line] : [];
    });
  }

  private rolesOf(person: Person): Array<{ role: string; did: string }> {
    return person.roles.filter((r) => r.status === 'active' && r.role !== 'consumer').map((r) => ({ role: r.role, did: r.entityDid }));
  }
}
