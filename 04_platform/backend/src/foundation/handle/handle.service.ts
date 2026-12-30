import { Injectable } from '@nestjs/common';
import { PersistentMap } from '../store/persistent-map';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';

/** What kind of participant a handle points at. 'driver' means an OWNER-DRIVER — see the service doc; 'seller' whoever sells in a chat (2026-12-30). */
export const HANDLE_KINDS = ['shop', 'hub', 'fleet', 'company', 'driver', 'seller'] as const;
export type HandleKind = (typeof HANDLE_KINDS)[number];

export interface HandleRecord {
  /** The handle itself, without the '@' — lowercase, url-safe, immutable once issued. */
  handle: string;
  kind: HandleKind;
  /** The DID (shop, hub, fleet) or entityId (company) this handle addresses. */
  id: string;
  /** The name it was derived FROM, kept so a rename is visibly not a re-handle. */
  derivedFrom: string;
  issuedAt: string;
}

/**
 * Letters no decomposition turns into plain ones, written as a reader of the name would type them. Everything else
 * accented is split by NFKD into its letter and its mark, and the mark is dropped.
 */
const PLAIN: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };

/** Longest handle we will mint. Long enough for a real trading name, short enough to say down a phone. */
const MAX = 30;

/**
 * Paths the web root already owns, or might. The '@' prefix means a handle can never actually collide with
 * one of these — that is the whole reason the address shape is `/@name` — but a handle that READS like a
 * system page is still a phishing surface, so they are refused at derivation and land on the discriminated
 * form instead. The last one is the store of our own examples (an order link's page, the Store app's practice round): nobody's, for good.
 */
const SHY = new Set(['admin', 'api', 'app', 'agent', 'driver', 'mdp', 'vendor', 'fleet', 'tower', 'home', 'genesis', 'send', 'login', 'signin', 'signup', 'support', 'help', 'about', 'legal', 'privacy', 'terms', 'seebuyget', 'sbg', 'glos', 'official', 'verified', 'staff', 'security', 'billing', 'payments', 'order', 'orders', 'store', 'stores', 'shop', 'hub', 'seller', 'hana-fashion']);

/**
 * A HANDLE, so a participant has an address a person can type: `seebuyget.com/@fedex`.
 *
 * This is the directory, and it is deliberately not a list. A ranked list of clearing agents would impose
 * an ordering on people whether or not anything went wrong, and — while the network is the one appointing
 * them — publishing that ordering is self-dealing. A page per participant carries the same information and
 * manufactures no loser out of relative position.
 *
 * TWO RULES, and both are about impersonation rather than tidiness.
 *
 *  1. DERIVED, NEVER CLAIMED. A handle falls out of the verified record's own name, exactly as `entityId`
 *     already does and as countries and Incoterms are selected rather than invented. `@fedex` is a real
 *     company: a free-text namespace invites squatting, and on a platform whose claim is custody and money
 *     a convincing fake carrying a performance record is a serious harm. Nobody can ask for a handle, so
 *     there is no reservation queue, no first-come land-grab and no disputes process to run.
 *  2. IMMUTABLE ONCE ISSUED. A handle that follows a rename is a rotted link and a way to inherit somebody
 *     else's reputation; `derivedFrom` keeps the name it came from so the two are visibly different things.
 *
 * OWNER-DRIVERS HAVE ONE. THE EMPLOYED DO NOT, and the line is not a judgement about who deserves an
 * address — it is the line the MONEY already draws. `DriverService.settlingEntityIdOf` says it: the
 * network contracts a fleet and pays it one invoice, and what the fleet then pays its own drivers is the
 * fleet's business; an independent courier is contracted by the network directly. A handle goes to
 * whoever the network contracts with, so the fleet's page speaks for its drivers and an owner-driver
 * speaks for themselves. Anything else gives the incorporated an address and the individual none, which
 * on a network built for informal carriers is precisely backwards.
 *
 * User, 2026-09-20, overruling the first version of this paragraph: "owner driver deserves a public page
 * as well. we do exist for the underprivileged don't we? In my opinion it is up to the individual to
 * maintain a public page, we offer it regardless." That last clause is the design: the page is ISSUED to
 * everybody on the same terms, and what it says beyond what we measured is theirs to write.
 *
 * WHAT THE OLD PARAGRAPH SAID, because two of its three reasons are still live and are now handled
 * rather than avoided:
 *
 *  1. "Employment-adjacent, which this network does not model." True of a FLEET-ATTACHED driver, whose
 *     page would be an employment record kept by somebody who is not their employer. They get no handle.
 *  2. "The constraint map depends on a driver NOT being identifiable as the one who slowed a corridor
 *     down." Still true, and the answer is what the page CARRIES: what they moved, never what they
 *     reported. A road hazard has an author on the queue that adjudicates it and never on a public page.
 *  3. "A driver's rating is already public by DID." Which is why the page adds an address rather than a
 *     disclosure.
 *
 * And a page carries the DISPLAY NAME, which `FleetDriver` already defines as the non-PII shop-floor
 * label. The Golden Record — legal name, national ID, mobile — is in the vault and does not come out for
 * this or anything else.
 */
@Injectable()
export class HandleService {
  private readonly handles = new PersistentMap<string, HandleRecord>('handles');
  /** Reverse index, so a page for a known DID does not scan the world. Rebuilt from the store on demand. */
  private byId?: Map<string, HandleRecord>;

  /**
   * The url-safe stem of a name: `FedEx Kenya Ltd` → `fedex-kenya-ltd`. Empty when nothing survives.
   *
   * An accent keeps its word whole: `Citroën Garage` → `citroen-garage`, `Straße` → `strasse`. Before 2026-10-30 the
   * mark NFKD splits off was itself a non-letter and cut the word (`citroe-n-garage`); a handle already issued that way
   * still resolves, because a plain handle stems to itself.
   */
  static stem(name: string): string {
    return (name || '')
      .toLowerCase()
      .replace(/[ßæœøłđðþı]/g, (c) => PLAIN[c] ?? c)
      .normalize('NFKD')
      .replace(/\p{M}+/gu, '')
      // 2026-12-30 — "Wanjiku's bags" is wanjikus-bags; one issued as wanjiku-s-bags still stems to itself.
      .replace(/['’‘ʼ`´]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, MAX)
      .replace(/-+$/g, '');
  }

  /**
   * Issue a handle for a participant, or return the one they already hold.
   *
   * Idempotent on `id`, so calling it again on every boot is safe and is how existing records are
   * backfilled. A collision takes the country code first (`@fedex-ke`) and only then a counter, because a
   * discriminator that means something is worth more than one that does not.
   */
  issue(input: { kind: HandleKind; id: string; name: string; country?: string }): HandleRecord {
    const held = this.forId(input.id);
    if (held) return held;

    const stem = HandleService.stem(input.name);
    // A name that survives as nothing, or as something that reads like one of our own pages, does not get
    // the bare form. It is not refused — every participant gets an address — it is discriminated.
    const base = stem && !SHY.has(stem) ? stem : `${stem || input.kind}-${(input.country || '').toLowerCase() || 'x'}`;

    let handle = base;
    if (this.handles.has(handle)) {
      // One that carries the country already is counted on: a second name in Amharic script is seller-et-2, and never seller-et-et.
      const withCountry = input.country && base === stem ? `${base}-${input.country.toLowerCase()}` : base;
      handle = withCountry;
      for (let n = 2; this.handles.has(handle); n += 1) handle = `${withCountry}-${n}`;
    }

    const record: HandleRecord = { handle, kind: input.kind, id: input.id, derivedFrom: input.name, issuedAt: new Date().toISOString() };
    this.handles.set(handle, record);
    this.byId?.set(input.id, record);
    return record;
  }

  /** Resolve `@handle` (with or without the '@', any case) to whoever holds it. */
  resolve(handle: string): HandleRecord | undefined {
    const key = HandleService.stem(String(handle || '').replace(/^@/, ''));
    return key ? this.handles.get(key) : undefined;
  }

  /** …and the same, refusing rather than returning undefined, for a route that must answer 404. */
  require(handle: string): HandleRecord {
    const found = this.resolve(handle);
    if (!found) throw refused('NOT_FOUND', said('refuse.handle.noSuchProfile'));
    return found;
  }

  /** The handle a participant holds, by DID or entityId. */
  forId(id: string): HandleRecord | undefined {
    if (!this.byId) {
      this.byId = new Map();
      for (const r of this.handles.values()) this.byId.set(r.id, r);
    }
    return this.byId.get(id);
  }

  /** Every handle issued. Used by the backfill and by nothing that renders a ranking. */
  list(): HandleRecord[] {
    return [...this.handles.values()].sort((a, b) => a.handle.localeCompare(b.handle));
  }
}
