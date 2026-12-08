import { Injectable } from '@nestjs/common';
import { cleanPrefix, gsinCapacity, gsinOf, serialCapacity, ssccOf } from '../../foundation/gs1/gs1';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { refused } from './notice-words/refuse';
import { said, type Said } from './notice-words/say';

/**
 * A SHIPPER'S OWN GS1 CODES, PRINTED ON ITS PACKAGES BESIDE OURS.
 *
 * A business that holds a GS1 company prefix says so in Business details, with the extension digit it sets aside for
 * labels printed here. From then on every load it posts with a number of packages gets one SSCC per package, under
 * that prefix, and the labels carry the GS1-128 barcode beside our own code (foundation/gs1). A business without a
 * prefix gets our code alone: we never print a prefix that is not the shipper's.
 *
 * THE BUSINESS KEEPS THIS ITSELF: staff read it and change none of it (the route refuses them by name). The one
 * exception is a dispute two members of staff decided (gs1-dispute.service.ts): who may use the prefix follows it.
 *
 * A CODE IS NEVER GIVEN TWICE — round 18, the user: "Refuse the same digit"; "nobody can print a number another
 * business has already printed".
 *  - A prefix is shared only under different extension digits, as a group's companies share their parent's: a digit
 *    another business prints under now is refused.
 *  - The next serial under a prefix and digit is the next after the highest ANY business was given there — so a digit
 *    given up, or a prefix moved by a decision, carries on past every number already printed rather than reprinting it.
 *  - Once staff decided a dispute about a prefix, only the businesses it was decided for may use it.
 * The codes a load was given are kept beside it for good, whatever the business changes afterwards.
 */
export interface ShipperGs1 {
  entityId: string;
  companyPrefix: string;
  extensionDigit: number;
  setAt: string;
  /** Who of the business (or the forwarder, or the store) set it. Absent where staff gave it on a dispute: `setByStaff`. */
  setBy?: string;
  /**
   * 2026-12-08 — SeeBuyGet staff gave it, deciding a dispute (the staff-names sweep, family D): the two members' names stay on
   * the dispute, which staff read; the business reads that SeeBuyGet staff did it, and no name.
   */
  setByStaff?: true;
}

/** The SSCCs one load's packages were given: in package order, under the prefix as it was then. */
export interface PackageCodes {
  freightId: string;
  entityId: string;
  companyPrefix: string;
  codes: string[];
  issuedAt: string;
  /** 2026-11-09 — the load's one GSIN (AI 402): the whole shipment, every package of it. Not given a store's parcel. */
  gsin?: string;
  /** Round 29 — a store's parcel, keyed by its parcel id: one SSCC, the parcel's own. Not a load's package. */
  parcel?: true;
}

/** Who may use a prefix since staff decided a dispute about it. */
export interface PrefixOwners {
  companyPrefix: string;
  entityIds: string[];
  disputeId: string;
  decidedAt: string;
}

/** More packages than this on one load are not labelled one by one here. */
export const MAX_LABELLED_PACKAGES = 500;

/**
 * Round 20 — a FORWARDER's CLIENT has its own prefix, entered by the forwarder on the client's record ("The forwarder, on
 * the client's record"). Its codes are kept under this key beside the businesses', so every rule holds for it: never
 * another's digit, never a number twice, a decided prefix locked.
 */
export function clientCoder(entityId: string, clientId: string): string {
  return `client:${entityId}:${clientId}`;
}

/** The forwarder and its client a key names, or nothing for a business's own. */
export function clientOfCoder(key: string): { entityId: string; clientId: string } | undefined {
  const m = /^client:([^:]+):(.+)$/.exec(key);
  return m ? { entityId: m[1], clientId: m[2] } : undefined;
}

/**
 * Round 29 — a STORE holds its own prefix ("In the Store app, as a business does"), under this key beside the businesses',
 * so every rule holds for it too. Never the store's `entityId`: that is its country's settling company, every store's.
 */
export function vendorCoder(vendorId: string): string {
  return `vendor:${vendorId}`;
}

/** The store a key names, or nothing. */
export function vendorOfCoder(key: string): string | undefined {
  const m = /^vendor:(.+)$/.exec(key);
  return m ? m[1] : undefined;
}

/** Where the one who holds a prefix sets it: a store in its own app, a business (and a forwarder for its client) in Business details. */
export function whereGs1IsSet(key: string): string {
  return vendorOfCoder(key) ? 'the Store app, under My store' : 'Business details';
}

/** The same, said in the reader's language (English as above). */
function whereGs1IsSetSaid(key: string): Said {
  return vendorOfCoder(key) ? said('refuse.shipperCodes.whereStore') : said('refuse.shipperCodes.whereBusiness');
}

@Injectable()
export class ShipperCodesService {
  private readonly settings = new PersistentMap<string, ShipperGs1>('shipper-gs1');
  /** The next serial each business was given up to, keyed `entityId|prefix|extension digit`. */
  private readonly serials = new PersistentMap<string, { next: number }>('shipper-gs1-serials');
  private readonly issued = new PersistentMap<string, PackageCodes>('package-codes');
  private readonly owners = new PersistentMap<string, PrefixOwners>('gs1-prefix-owners');
  /** 2026-11-09 — the next GSIN serial under each prefix and digit, keyed `prefix|extension digit`: never given twice. */
  private readonly gsinSerials = new PersistentMap<string, { next: number }>('shipper-gsin-serials');

  of(entityId: string | undefined): ShipperGs1 | undefined {
    return entityId ? this.settings.get(entityId) : undefined;
  }

  /** Set the prefix and extension digit, or clear them with `null`. Codes already given stay with their loads. */
  set(entityId: string, input: { companyPrefix: string; extensionDigit: number } | null, by: string, now: number = Date.now()): ShipperGs1 | undefined {
    if (input === null) {
      this.settings.delete(entityId);
      return undefined;
    }
    const companyPrefix = cleanPrefix(input.companyPrefix);
    if (!companyPrefix) throw refused('VALIDATION_FAILED', said('refuse.shipperCodes.aGs1CompanyPrefixIs'), { field: 'companyPrefix' });
    if (!Number.isInteger(input.extensionDigit) || input.extensionDigit < 0 || input.extensionDigit > 9) {
      throw refused('VALIDATION_FAILED', said('refuse.shipperCodes.anExtensionDigitIsOne'), { field: 'extensionDigit' });
    }
    this.assertMayUse(entityId, companyPrefix, input.extensionDigit);
    const set: ShipperGs1 = { entityId, companyPrefix, extensionDigit: input.extensionDigit, setAt: new Date(now).toISOString(), setBy: by };
    this.settings.set(entityId, set);
    return set;
  }

  /** Refuse a prefix staff decided is another business's, and a digit another business prints under now. */
  assertMayUse(entityId: string, companyPrefix: string, extensionDigit: number): void {
    const decided = this.owners.get(companyPrefix);
    if (decided && !decided.entityIds.includes(entityId)) {
      // Round 29 — a store is named as a store: the one refused may be either, and so may the one it is given to.
      const whose = decided.entityIds.some((k) => vendorOfCoder(k)) ? said('refuse.shipperCodes.whoseNotYours') : said('refuse.shipperCodes.whoseAnotherBusiness');
      throw refused('GS1_PREFIX_TAKEN', said('refuse.shipperCodes.seebuygetStaffDecidedWhoThis', { whose }), { field: 'companyPrefix' });
    }
    const other = [...this.settings.values()].find((s) => s.entityId !== entityId && s.companyPrefix === companyPrefix && s.extensionDigit === extensionDigit);
    if (other) {
      throw refused(
        'GS1_PREFIX_TAKEN',
        vendorOfCoder(other.entityId)
          ? said('refuse.shipperCodes.aStorePrintsSsccsUnder', { extensionDigit })
          : said('refuse.shipperCodes.anotherBusinessPrintsSsccsUnder', { extensionDigit }),
        { field: 'extensionDigit' },
      );
    }
  }

  /** The other businesses using a prefix now, under any digit — and those a decision gave it to. */
  holdersOf(companyPrefix: string, except: string): string[] {
    const using = [...this.settings.values()].filter((s) => s.companyPrefix === companyPrefix && s.entityId !== except).map((s) => s.entityId);
    const decided = this.owners.get(companyPrefix)?.entityIds ?? [];
    return [...new Set([...using, ...decided])].filter((id) => id !== except);
  }

  /** The decision on a dispute, as it lands: who may use the prefix from now on. */
  ownersOf(companyPrefix: string): PrefixOwners | undefined {
    return this.owners.get(companyPrefix);
  }

  /**
   * STAFF DECIDED THE PREFIX IS THE CLAIMANT'S: the others stop printing under it (their loads keep the codes they were
   * given), the claimant prints under the digit it asked for — carrying on past every number already printed there.
   */
  award(companyPrefix: string, extensionDigit: number, toEntityId: string, fromEntityIds: string[], disputeId: string, now: number = Date.now()): void {
    for (const id of fromEntityIds) if (this.settings.get(id)?.companyPrefix === companyPrefix) this.settings.delete(id);
    this.settings.set(toEntityId, { entityId: toEntityId, companyPrefix, extensionDigit, setAt: new Date(now).toISOString(), setByStaff: true });
    this.owners.set(companyPrefix, { companyPrefix, entityIds: [toEntityId], disputeId, decidedAt: new Date(now).toISOString() });
  }

  /** STAFF DECIDED THE PREFIX STAYS WITH THOSE USING IT: nothing they print changes, and nobody else may take it up. */
  keepWith(companyPrefix: string, entityIds: string[], disputeId: string, now: number = Date.now()): void {
    this.owners.set(companyPrefix, { companyPrefix, entityIds: [...new Set(entityIds)], disputeId, decidedAt: new Date(now).toISOString() });
  }

  /** How many codes are left under the business's prefix and digit as they are set now; undefined without a prefix. */
  left(entityId: string): number | undefined {
    const s = this.settings.get(entityId);
    if (!s) return undefined;
    return serialCapacity(s.companyPrefix) - this.nextUnder(s.companyPrefix, s.extensionDigit);
  }

  /**
   * Refuse BEFORE the load is posted when its packages cannot all be given a code — rather than post the load and then
   * fail, or label some packages and not others. Nothing to say for a business without a prefix.
   */
  assertCanIssue(entityId: string | undefined, packages: number | undefined): void {
    if (!entityId) return;
    // 2026-11-09 — every load under a prefix has its GSIN: none left, refused before it is posted, as its packages are.
    const s = this.settings.get(entityId);
    if (s && this.gsinNext(s) >= gsinCapacity(s.companyPrefix)) {
      throw refused('INVALID_STATE', said('refuse.shipperCodes.noGs1ShipmentNumbersGsin', { digit: s.extensionDigit, where: whereGs1IsSetSaid(entityId) }), { field: 'packages' });
    }
    if (!packages) return;
    if (packages > MAX_LABELLED_PACKAGES) throw refused('VALIDATION_FAILED', said('refuse.shipperCodes.upToPackagesAreLabelled', { MAX_LABELLED_PACKAGES }), { field: 'packages' });
    const left = this.left(entityId);
    if (left !== undefined && packages > left) {
      const s = this.settings.get(entityId)!;
      throw refused('INVALID_STATE', said('refuse.shipperCodes.onlyGs1CodesAreLeft', { left, digit: s.extensionDigit, where: whereGs1IsSetSaid(entityId) }), { field: 'packages' });
    }
  }

  /**
   * Give a load's packages their codes, once. The same codes again on a second call; nothing for a business without a
   * prefix or a load without a number of packages.
   */
  issue(freightId: string, entityId: string | undefined, packages: number | undefined, now: number = Date.now(), opts: { gsin?: boolean } = {}): PackageCodes | undefined {
    const already = this.issued.get(freightId);
    if (already) return already;
    const s = this.of(entityId);
    // 2026-11-09 — a load under a prefix has its GSIN whether or not its packages were counted; a store's parcel has none.
    const withGsin = opts.gsin !== false;
    const count = packages && packages >= 1 ? packages : 0;
    if (!s || (!count && !withGsin)) return undefined;
    this.assertCanIssue(s.entityId, count || undefined);
    const first = this.nextUnder(s.companyPrefix, s.extensionDigit);
    const codes = Array.from({ length: count }, (_, i) => ssccOf(s.companyPrefix, s.extensionDigit, first + i));
    if (count) this.serials.set(serialKey(s), { next: first + count });
    let gsin: string | undefined;
    if (withGsin) {
      const next = this.gsinNext(s);
      gsin = gsinOf(s.companyPrefix, s.extensionDigit, next);
      this.gsinSerials.set(`${s.companyPrefix}|${s.extensionDigit}`, { next: next + 1 });
    }
    const kept: PackageCodes = { freightId, entityId: s.entityId, companyPrefix: s.companyPrefix, codes, ...(gsin ? { gsin } : {}), issuedAt: new Date(now).toISOString() };
    this.issued.set(freightId, kept);
    return kept;
  }

  /**
   * Round 29 — a store's parcel gets its one SSCC, once, under the store's prefix as it is when the parcel is paid for: the
   * same code again on a second call; nothing for a store without a prefix. Kept apart from loads' packages (`parcel`).
   */
  issueForParcel(parcelId: string, vendorId: string, now: number = Date.now()): string | undefined {
    const already = this.issued.get(parcelId);
    if (already) return already.codes[0];
    const kept = this.issue(parcelId, vendorCoder(vendorId), 1, now, { gsin: false });
    if (!kept) return undefined;
    this.issued.set(parcelId, { ...kept, parcel: true });
    return kept.codes[0];
  }

  codesFor(freightId: string): PackageCodes | undefined {
    return this.issued.get(freightId);
  }

  /** The load a package's SSCC belongs to — what a scan of the global barcode is answered with. */
  freightOfSscc(sscc: string): string | undefined {
    return this.packageOf(sscc)?.freightId;
  }

  /** 2026-11-09 — the load a GSIN was given to: what a scan of the shipment's number is answered with. */
  freightOfGsin(gsin: string): string | undefined {
    for (const p of this.issued.values()) if (!p.parcel && p.gsin === gsin) return p.freightId;
    return undefined;
  }

  /** Round 32 — the store parcel an SSCC was given to, if it was a store parcel's: never a load's package. */
  parcelOfSscc(sscc: string): string | undefined {
    for (const p of this.issued.values()) if (p.parcel && p.codes[0] === sscc) return p.freightId; // a parcel's codes are kept under its parcel id
    return undefined;
  }

  /** Round 19 — which load, and which of its packages: the SSCC is package `no` of `of`. */
  packageOf(sscc: string): { freightId: string; no: number; of: number } | undefined {
    for (const p of this.issued.values()) {
      // A store parcel's own code is not a package of any load: a scan of it never opens a load.
      if (p.parcel) continue;
      const i = p.codes.indexOf(sscc);
      if (i >= 0) return { freightId: p.freightId, no: i + 1, of: p.codes.length };
    }
    return undefined;
  }

  /** 2026-11-09 — the next GSIN serial under a business's prefix and digit: shared by every business using that pair. */
  private gsinNext(s: ShipperGs1): number {
    return this.gsinSerials.get(`${s.companyPrefix}|${s.extensionDigit}`)?.next ?? 0;
  }

  /** The next serial under a prefix and digit: past the highest any business was given there. */
  private nextUnder(companyPrefix: string, extensionDigit: number): number {
    const tail = `|${companyPrefix}|${extensionDigit}`;
    let next = 0;
    for (const [key, v] of this.serials.entries()) if (key.endsWith(tail)) next = Math.max(next, v.next);
    return next;
  }
}

const serialKey = (s: ShipperGs1) => `${s.entityId}|${s.companyPrefix}|${s.extensionDigit}`;
