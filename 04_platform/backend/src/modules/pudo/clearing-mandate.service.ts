import { Injectable, Optional } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { EntityService } from '../../foundation/entity/entity.service';
import { catalogueEntry, isCatalogued } from '../../foundation/countries/catalogue';
import { NotificationService } from './notification.service';
import { BusinessService } from './business.service';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { refused } from './notice-words/refuse';
import { countryName, day, listOf, noticeOf, said } from './notice-words/say';
import { RUNS_OUT_WARNINGS } from './clearing-licence.types';
import type { ClearingMandate, MandateAsk, MandateCheck, MandateState, MandateView, Representation, MandateScope } from './clearing-mandate.types';

/** Who signs: the person signed in, and whether they own the business. */
export interface MandateSigner {
  name: string;
  personDid?: string;
  owner: boolean;
}

/** What an authorisation is asked to say. */
export interface MandateTerms {
  representation: Representation;
  scope?: MandateScope;
  countries?: string[];
  validUntil?: string;
  signAs?: string;
  declare?: boolean;
}

/** The file an appointment is made on: its country decides what the authorisation must cover. */
export interface MandateFile {
  kind: 'import' | 'export' | 'freight';
  id: string;
  code: string;
  country: string;
}

const DAY = 86_400_000;
const MAX_YEARS = 3;

/**
 * 2026-12-11 — THE AUTHORISATION FROM TRADER TO CLEARING AGENT (the clearing-agent plan, part 2; the owner, D2).
 *
 * SIGNED BY SOMEBODY ENTITLED: where the company record names who may sign, the signer signs as one of them — two of them where
 * the record says they sign jointly; where it names nobody, only the business's owner signs, saying they may sign for it, and the
 * copy says that is a declaration. The agent accepts it on its own side. Ending it ends NEW files only: a file in progress keeps
 * the authorisation it was appointed under (the fleet-stop pattern). Fingerprinted once signed in full, checkable from its copy.
 * We carry it between the two companies and are party to nothing in it (lawyer: L84).
 */
@Injectable()
export class ClearingMandateService {
  private readonly mandates = new PersistentMap<string, ClearingMandate>('clearing-mandates');

  constructor(
    private readonly entities: EntityService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly businesses?: BusinessService,
  ) {}

  /** The one signed in, as a signer: a member of the business, and whether they own it. Anybody else signs nothing. */
  signerOf(actor: IntrospectionResult | undefined): MandateSigner | undefined {
    if (actor?.role !== 'business' || !this.businesses) return undefined;
    const { member } = this.businesses.requireMember(actor);
    return { name: member.name, ...(actor.personDid ? { personDid: actor.personDid } : {}), owner: member.role === 'owner' };
  }

  /* --------------------------------------------------------------- signing -- */

  /** Who of the company record may sign for it: those with signing power, alone or jointly. */
  signersOf(entityId: string): Array<{ name: string; signing: 'alone' | 'jointly' }> {
    const record = this.entities.find(entityId)?.record;
    return (record?.representatives ?? [])
      .filter((r) => r.signing === 'alone' || r.signing === 'jointly')
      .map((r) => ({ name: r.name.trim(), signing: r.signing as 'alone' | 'jointly' }))
      .filter((r) => r.name);
  }

  /** What a trader is asked before appointing this agent on this file. */
  ask(traderEntityId: string, agentEntityId: string, country: string | undefined, signer: MandateSigner | undefined, now = Date.now()): MandateAsk {
    const c = country?.trim().toUpperCase();
    const covering = c ? this.covering(traderEntityId, agentEntityId, { kind: 'import', id: '', code: '', country: c }, now) : undefined;
    return { ...(covering ? { covering: this.view(covering, traderEntityId, now) } : {}), signers: this.signersOf(traderEntityId), maySign: signer?.owner === true };
  }

  /**
   * THE TRADER SIGNS A NEW ONE. Every refusal before the write: representation, countries, the last valid day, and whether the one
   * signing is entitled. Returns it signed in full where one signature is enough; else waiting for the second.
   */
  create(traderEntityId: string, agentEntityId: string, terms: MandateTerms, signedIn: MandateSigner | undefined, now = Date.now(), file?: MandateFile): ClearingMandate {
    const trader = this.entities.get(traderEntityId);
    const agent = this.entities.find(agentEntityId);
    if (!agent) throw refused('NOT_FOUND', said('refuse.mandate.noSuchAgent'));
    if (agent.entityId === trader.entityId) throw refused('VALIDATION_FAILED', said('refuse.mandate.self'));
    if (terms.representation !== 'direct' && terms.representation !== 'indirect') throw refused('FIELD_REQUIRED', said('refuse.mandate.chooseRepresentation'), { field: 'representation' });
    const scope: MandateScope = terms.scope === 'file' && file ? 'file' : 'all';
    const countries = [...new Set([...(terms.countries ?? []), ...(file ? [file.country] : [])].map((c) => String(c).trim().toUpperCase()).filter(Boolean))];
    if (!countries.length) throw refused('FIELD_REQUIRED', said('refuse.mandate.noCountry'), { field: 'countries' });
    for (const c of countries) if (!isCatalogued(c)) throw refused('VALIDATION_FAILED', said('refuse.mandate.unknownCountry', { country: c }), { field: 'countries' });
    const today = new Date(now).toISOString().slice(0, 10);
    const validUntil = terms.validUntil?.trim() || yearOn(today);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(validUntil) || !Number.isFinite(Date.parse(validUntil)) || validUntil <= today || Date.parse(validUntil) > now + (MAX_YEARS * 366 + 1) * DAY) {
      throw refused('VALIDATION_FAILED', said('refuse.mandate.validUntil'), { field: 'validUntil' });
    }
    const { rule, as, signer } = this.entitled(traderEntityId, terms, signedIn);
    const at = new Date(now).toISOString();
    const m: ClearingMandate = {
      mandateId: `mnd_${randomBytes(8).toString('hex')}`,
      code: this.nextCode(),
      traderEntityId: trader.entityId,
      agentEntityId: agent.entityId,
      representation: terms.representation,
      scope,
      ...(scope === 'file' && file ? { file: { kind: file.kind, id: file.id, code: file.code } } : {}),
      countries,
      validFrom: today,
      validUntil,
      signingRule: rule,
      signatures: [{ name: signer.name, ...(as ? { as } : {}), ...(signer.personDid ? { personDid: signer.personDid } : {}), at }],
      createdAt: at,
    };
    if (rule !== 'jointly') this.complete(m, now);
    this.mandates.set(m.mandateId, m);
    if (m.signedAt) this.tellAgentSigned(m);
    else this.tell(m.traderEntityId, noticeOf(said('mandateDesk.cosign.title', { agent: agent.name }), said('mandateDesk.cosign.body', { name: signer.name, agent: agent.name })), `mandate:${m.mandateId}:cosign`, '/?go=authorisations');
    return m;
  }

  /** The second of two who sign jointly: another person, signing as another the record names. */
  cosign(mandateId: string, traderEntityId: string, signAs: string, signedIn: MandateSigner | undefined, now = Date.now()): ClearingMandate {
    const m = this.require(mandateId);
    if (m.traderEntityId !== traderEntityId) throw refused('FORBIDDEN', said('refuse.mandate.notTrader'));
    if (m.endedAt) throw refused('INVALID_STATE', said('refuse.mandate.ended'));
    if (m.signedAt) throw refused('INVALID_STATE', said('refuse.mandate.alreadyComplete'));
    const { as, signer } = this.entitled(traderEntityId, { representation: m.representation, signAs }, signedIn, 'jointly');
    const first = m.signatures[0];
    const samePerson = (first.personDid && signer.personDid && first.personDid === signer.personDid) || first.name.trim().toLowerCase() === signer.name.trim().toLowerCase();
    if (samePerson || (first.as && as && first.as.toLowerCase() === as.toLowerCase())) throw refused('VALIDATION_FAILED', said('refuse.mandate.sameSigner'));
    m.signatures.push({ name: signer.name, ...(as ? { as } : {}), ...(signer.personDid ? { personDid: signer.personDid } : {}), at: new Date(now).toISOString() });
    this.complete(m, now);
    this.mandates.set(m.mandateId, m);
    this.tellAgentSigned(m);
    return m;
  }

  /** The agent accepts it: its own act, on its own side. Accepting again is somebody making sure. */
  accept(mandateId: string, agentEntityId: string, by: string, now = Date.now()): ClearingMandate {
    const m = this.require(mandateId);
    if (m.agentEntityId !== agentEntityId) throw refused('FORBIDDEN', said('refuse.mandate.notAgent'));
    if (m.endedAt) throw refused('INVALID_STATE', said('refuse.mandate.ended'));
    if (!m.signedAt) throw refused('INVALID_STATE', said('refuse.mandate.notSigned'));
    if (m.acceptedAt) return m;
    Object.assign(m, { acceptedAt: new Date(now).toISOString(), acceptedBy: by });
    this.mandates.set(m.mandateId, m);
    this.tell(m.traderEntityId, noticeOf(said('mandateDesk.accepted.title', { agent: this.nameOf(m.agentEntityId) }), said('mandateDesk.accepted.body', { agent: this.nameOf(m.agentEntityId), until: day(m.validUntil, m.validUntil) })), `mandate:${m.mandateId}:accepted`, '/?go=authorisations');
    return m;
  }

  /** Either company ends it, at once. New files are refused under it; a file in progress carries on. */
  end(mandateId: string, actorEntityId: string, by: string, reason?: string, now = Date.now()): ClearingMandate {
    const m = this.require(mandateId);
    const side = actorEntityId === m.traderEntityId ? 'trader' : actorEntityId === m.agentEntityId ? 'agent' : null;
    if (!side) throw refused('FORBIDDEN', said('refuse.mandate.notParty'));
    if (m.endedAt) return m;
    const why = reason?.trim().slice(0, 300);
    Object.assign(m, { endedAt: new Date(now).toISOString(), endedBy: by, endedBySide: side, ...(why ? { endReason: why } : {}) });
    this.mandates.set(m.mandateId, m);
    const other = side === 'trader' ? m.agentEntityId : m.traderEntityId;
    this.tell(
      other,
      noticeOf(
        said('mandateDesk.ended.title', { trader: this.nameOf(m.traderEntityId), agent: this.nameOf(m.agentEntityId) }),
        said('mandateDesk.ended.body', { name: this.nameOf(actorEntityId), why: why ? said('mandateDesk.ended.why', { reason: why }) : '' }),
      ),
      `mandate:${m.mandateId}:ended`,
      side === 'trader' ? '/?go=desk' : '/?go=authorisations',
    );
    return m;
  }

  /* ------------------------------------------------------------ appointing -- */

  /** An authorisation signed in full, not ended, valid today, for this file's country — and this file, where it is for one. */
  covering(traderEntityId: string, agentEntityId: string, file: MandateFile, now = Date.now()): ClearingMandate | undefined {
    const today = new Date(now).toISOString().slice(0, 10);
    return [...this.mandates.values()]
      .filter((m) => m.traderEntityId === traderEntityId && m.agentEntityId === agentEntityId && m.signedAt && !m.endedAt && m.validUntil >= today && m.countries.includes(file.country.toUpperCase()))
      .filter((m) => m.scope === 'all' || (m.file?.kind === file.kind && m.file.id === file.id))
      .sort((a, b) => b.signedAt!.localeCompare(a.signedAt!))[0];
  }

  /**
   * WHAT AN APPOINTMENT RUNS UNDER (D2: "before the first file"): the authorisation that covers it — or, given the terms, one signed
   * now in the same act. Refused, with what to do, where there is neither; refused where the record says two sign, since an
   * appointment cannot wait for a second person.
   */
  forAppointment(traderEntityId: string, agentEntityId: string, file: MandateFile, terms: MandateTerms | undefined, signer: MandateSigner | undefined, now = Date.now()): ClearingMandate {
    const covering = this.covering(traderEntityId, agentEntityId, file, now);
    if (covering) return covering;
    const agentName = this.nameOf(agentEntityId);
    if (!terms) {
      const waiting = [...this.mandates.values()].some((m) => m.traderEntityId === traderEntityId && m.agentEntityId === agentEntityId && !m.signedAt && !m.endedAt);
      throw refused('FIELD_REQUIRED', said(waiting ? 'refuse.mandate.waitsForSecond' : 'refuse.mandate.needed', { agent: agentName }), { field: 'authorise' });
    }
    const as = this.signersOf(traderEntityId).find((s) => s.name.toLowerCase() === terms.signAs?.trim().toLowerCase());
    if (as?.signing === 'jointly') throw refused('INVALID_STATE', said('refuse.mandate.jointlyInline', { name: as.name }), { field: 'authorise' });
    // create() refuses before it writes; the appointment writes nothing until this returns.
    return this.create(traderEntityId, agentEntityId, terms, signer, now, file);
  }

  /* --------------------------------------------------------------- reading -- */

  get(mandateId: string): ClearingMandate | undefined {
    return this.mandates.get(mandateId);
  }

  /** Every authorisation a company gave or holds, the newest first. */
  listFor(entityId: string, now = Date.now()): MandateView[] {
    return [...this.mandates.values()]
      .filter((m) => m.traderEntityId === entityId || m.agentEntityId === entityId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => this.view(m, entityId, now));
  }

  /** Those signed for this agent and not yet accepted by it: the first thing on its desk. */
  awaitingAcceptance(agentEntityId: string, now = Date.now()): ClearingMandate[] {
    return [...this.mandates.values()].filter((m) => m.agentEntityId === agentEntityId && stateOf(m, now) === 'awaiting_agent');
  }

  byFingerprint(fingerprint: string): ClearingMandate | undefined {
    const fp = String(fingerprint ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(fp)) return undefined;
    return [...this.mandates.values()].find((m) => m.fingerprint === fp);
  }

  /** What a copy's fingerprint says to anybody holding it: the two companies and the terms, never the people who signed. */
  check(fingerprint: string, now = Date.now()): MandateCheck {
    const m = this.byFingerprint(fingerprint);
    if (!m) return { found: false };
    return {
      found: true,
      code: m.code,
      traderName: this.nameOf(m.traderEntityId),
      agentName: this.nameOf(m.agentEntityId),
      representation: m.representation,
      countries: m.countries,
      validFrom: m.validFrom,
      validUntil: m.validUntil,
      signedAt: m.signedAt,
      state: stateOf(m, now),
    };
  }

  view(m: ClearingMandate, readerEntityId: string, now = Date.now()): MandateView {
    return {
      mandateId: m.mandateId,
      code: m.code,
      traderEntityId: m.traderEntityId,
      traderName: this.nameOf(m.traderEntityId),
      agentEntityId: m.agentEntityId,
      agentName: this.nameOf(m.agentEntityId),
      representation: m.representation,
      scope: m.scope,
      ...(m.file ? { fileCode: m.file.code } : {}),
      countries: m.countries,
      validFrom: m.validFrom,
      validUntil: m.validUntil,
      signingRule: m.signingRule,
      signatures: m.signatures.map((s) => ({ name: s.name, ...(s.as ? { as: s.as } : {}), at: s.at })),
      ...(m.signedAt ? { signedAt: m.signedAt, fingerprint: m.fingerprint } : {}),
      ...(m.acceptedAt ? { acceptedAt: m.acceptedAt, acceptedBy: m.acceptedBy } : {}),
      ...(m.endedAt ? { endedAt: m.endedAt, endedBy: m.endedBy, ...(m.endReason ? { endReason: m.endReason } : {}) } : {}),
      state: stateOf(m, now),
      you: readerEntityId === m.traderEntityId ? 'trader' : readerEntityId === m.agentEntityId ? 'agent' : 'staff',
    };
  }

  /** A party's own copy, or refused as though it did not exist. */
  requireParty(mandateId: string, entityId: string): ClearingMandate {
    const m = this.mandates.get(mandateId);
    if (!m || (m.traderEntityId !== entityId && m.agentEntityId !== entityId)) throw refused('NOT_FOUND', said('refuse.mandate.noSuch'));
    return m;
  }

  nameOf(entityId: string): string {
    return this.entities.find(entityId)?.name ?? entityId;
  }

  /* ---------------------------------------------------------------- inside -- */

  /**
   * IS THIS PERSON ENTITLED TO SIGN? Where the record names who may sign, they sign as one of those named (a jointly signer may
   * start, and the second completes it); where it names nobody, only the owner may sign, declaring it.
   */
  private entitled(traderEntityId: string, terms: MandateTerms, signer: MandateSigner | undefined, needs?: 'jointly'): { rule: 'alone' | 'jointly' | 'declared'; as?: string; signer: MandateSigner } {
    // An owner of the business, signed in as themselves: never staff, never a company standing over it, never a booker.
    if (!signer?.owner || !signer.name?.trim()) throw refused('FORBIDDEN', said('refuse.mandate.ownerSigns'));
    const signers = this.signersOf(traderEntityId);
    if (signers.length) {
      const as = signers.find((s) => s.name.toLowerCase() === terms.signAs?.trim().toLowerCase());
      if (!as || (needs && as.signing !== needs)) throw refused('VALIDATION_FAILED', said('refuse.mandate.signAsListed', { names: listOf(signers.map((s) => s.name)) }), { field: 'signAs' });
      return { rule: as.signing, as: as.name, signer };
    }
    if (terms.declare !== true) throw refused('FORBIDDEN', said('refuse.mandate.declare'), { field: 'declare' });
    return { rule: 'declared', signer };
  }

  private complete(m: ClearingMandate, now: number): void {
    m.signedAt = new Date(now).toISOString();
    m.fingerprint = fingerprintOf(m);
  }

  private tellAgentSigned(m: ClearingMandate): void {
    const trader = this.nameOf(m.traderEntityId);
    const countries = listOf(m.countries.map((c) => countryName(catalogueEntry(c)?.name ?? c, c)));
    this.tell(
      m.agentEntityId,
      noticeOf(
        said('mandateDesk.signed.title', { trader }),
        said('mandateDesk.signed.body', { trader, representation: said(m.representation === 'direct' ? 'mandateDesk.direct' : 'mandateDesk.indirect'), countries, until: day(m.validUntil, m.validUntil) }),
      ),
      `mandate:${m.mandateId}:signed`,
      '/?go=desk',
    );
  }

  private tell(entityId: string, told: ReturnType<typeof noticeOf>, tag: string, link: string): void {
    const did = this.entities.find(entityId)?.did;
    if (!did) return;
    void this.notifications?.notify(did, { kind: 'freight_problem', ...told, link, tag, data: { go: link.replace('/?go=', '') } }).catch(() => undefined);
  }

  private require(mandateId: string): ClearingMandate {
    const m = this.mandates.get(mandateId);
    if (!m) throw refused('NOT_FOUND', said('refuse.mandate.noSuch'));
    return m;
  }

  /**
   * 2026-12-11 — BEFORE IT ENDS (part 3's weaknesses): an authorisation in force whose last day is within 30 days, then 7, is told
   * once each to both companies — unless a newer one between them already covers the same countries past it. Kept on the
   * authorisation, so a restart tells nobody twice. How many were told.
   */
  warnRunningOut(now = Date.now()): number {
    const today = new Date(now).toISOString().slice(0, 10);
    const daysTo = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
    const all = [...this.mandates.values()];
    let told = 0;
    for (const m of all) {
      if (stateOf(m, now) !== 'in_force' || m.scope !== 'all') continue;
      const days = daysTo(m.validUntil);
      const due = [...RUNS_OUT_WARNINGS].reverse().find((d) => days <= d);
      if (due === undefined || (m.warned ?? []).includes(due)) continue;
      const renewed = all.some(
        (o) => o.mandateId !== m.mandateId && o.traderEntityId === m.traderEntityId && o.agentEntityId === m.agentEntityId && o.scope === 'all' && o.signedAt && !o.endedAt && o.validUntil > m.validUntil && m.countries.every((c) => o.countries.includes(c)),
      );
      this.mandates.set(m.mandateId, { ...m, warned: RUNS_OUT_WARNINGS.filter((d) => d >= due) });
      if (renewed) continue;
      const until = day(m.validUntil, m.validUntil);
      const trader = this.nameOf(m.traderEntityId);
      const agent = this.nameOf(m.agentEntityId);
      this.tell(m.traderEntityId, noticeOf(said('mandateDesk.runsOutTrader.title', { code: m.code, until }), said('mandateDesk.runsOutTrader.body', { code: m.code, agent, until })), `mandate:${m.mandateId}:runsOut:${due}`, '/?go=authorisations');
      this.tell(m.agentEntityId, noticeOf(said('mandateDesk.runsOutAgent.title', { code: m.code, until }), said('mandateDesk.runsOutAgent.body', { code: m.code, trader, until })), `mandate:${m.mandateId}:runsOut:${due}`, '/?go=authorisations');
      told += 1;
    }
    return told;
  }

  /** AUT-001, read off what is stored rather than a counter, which forgets on restart. */
  private nextCode(): string {
    const n = [...this.mandates.values()].reduce((max, m) => Math.max(max, Number(m.code.replace(/\D/g, '')) || 0), 0) + 1;
    return `AUT-${String(n).padStart(3, '0')}`;
  }
}

/** Where it stands, read off its own dates. */
export function stateOf(m: ClearingMandate, now = Date.now()): MandateState {
  if (m.endedAt) return 'ended';
  if (!m.signedAt) return 'awaiting_signature';
  if (m.validUntil < new Date(now).toISOString().slice(0, 10)) return 'expired';
  return m.acceptedAt ? 'in_force' : 'awaiting_agent';
}

/** The same day a year on (29 February → 28 February). */
function yearOn(ymd: string): string {
  const [y, mo, d] = ymd.split('-').map(Number);
  const next = new Date(Date.UTC(y + 1, mo - 1, d));
  if (next.getUTCMonth() !== mo - 1) next.setUTCDate(0);
  return next.toISOString().slice(0, 10);
}

/** The sha256 of what was signed: the terms and the signatures, in a fixed order. What a copy is checked against. */
export function fingerprintOf(m: ClearingMandate): string {
  const signed = {
    code: m.code,
    trader: m.traderEntityId,
    agent: m.agentEntityId,
    representation: m.representation,
    scope: m.scope,
    file: m.file ? `${m.file.kind}:${m.file.id}` : null,
    countries: [...m.countries].sort(),
    validFrom: m.validFrom,
    validUntil: m.validUntil,
    signingRule: m.signingRule,
    signatures: m.signatures.map((s) => [s.name, s.as ?? null, s.at]),
  };
  return createHash('sha256').update(JSON.stringify(signed)).digest('hex');
}
