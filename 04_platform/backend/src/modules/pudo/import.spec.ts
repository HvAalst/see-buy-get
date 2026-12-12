import { Test } from '@nestjs/testing';
import { ImportService } from './import.service';
import { HandleService } from '../../foundation/handle/handle.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { CompanyDocumentService } from '../../foundation/entity/company-documents.service';
import { DidService } from '../../foundation/did/did.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { DispatchService } from './dispatch.service';
import { ContainerBoxService } from './container-box.service';
import { MediaService } from './media.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { EventBus } from '../../foundation/events/event-bus.service';
import { pdfDataUrl } from '../../foundation/entity/company.test-util';
import { evidencePhotos } from '../../../test/content-photo';
import { NotificationService } from './notification.service';

/**
 * CL2a — the importer's papers, and the agent who clears them.
 *
 * The failures worth guarding are all one failure: a paper reaching somebody it was not shared with, or a
 * paper that cannot be relied on being relied on anyway. The user's first container sat at customs for two
 * weeks because a pleasant, reliable agent did not know what that border would ask for — so the tests that
 * matter most are the confinement of a grant, and the moment an agent publishes what they need.
 */
describe('an import consignment, its papers, and the agent who clears them', () => {
  let imports: ImportService;
  let entities: EntityService;
  let documents: CompanyDocumentService;
  let presence: PresenceService;
  let books: BooksService;
  let importerId: string;
  let agentId: string;
  let rivalId: string;
  /** Every load handed to the freight machinery, so the test can check WHAT was handed over. */
  let minted: Array<Record<string, unknown>>;
  /**
   * When each minted leg was actually PICKED UP — which is the box's out-gate.
   *
   * Held by the test rather than set by the service, because that is precisely the point: detention starts
   * when a driver takes the box away, not when somebody posted the load. The test moves the pickup and
   * watches the clock follow it.
   */
  let pickups: Record<string, string>;
  /** And when each was DELIVERED, which is how the leg home records the return. */
  let deliveries: Record<string, string>;
  /** Y3 — the driver's own evidence at each gate, which the freight flow already demands of them. */
  let safety: Record<string, { securementPhotoRef?: string; reservations?: string }>;
  let pod: Record<string, { photoRef?: string; remarks?: string }>;

  /**
   * Every upload gets distinct bytes. Not a convenience: the register refuses a file whose fingerprint
   * already exists under the same kind, which is right — re-uploading the identical scan is not a new
   * version of anything. A reissued licence really is a different document, so the test has to make one.
   */
  let uploads = 0;
  const paper = (entityId: string, kind: string, title: string, over: { relatesTo?: string; expiresAt?: string } = {}) =>
    documents.upload({ entityId, kind, title, dataUrl: pdfDataUrl(`${entityId}:${title}:${over.relatesTo ?? ''}:${(uploads += 1)}`), ...over, by: 'Hans' });

  const register = (over: Record<string, unknown> = {}) =>
    imports.register(
      { importerEntityId: importerId, goodsDescription: 'Factory plant, 20ft', originCountry: 'NL', destCountry: 'ET', destPort: 'Djibouti', ...over } as never,
      'Hans',
    );

  /** Round 31 — an evidence photo we hold, uploaded by the party the act checks. */
  let photoBy: (ownerDid: string) => string;
  /** 2026-12-11 — every bell rung, to whom, with its tag (the clearing-agent plan, part 1). */
  let rung: Array<{ did: string; title: string; tag?: string }>;
  beforeEach(async () => {
    rung = [];
    minted = [];
    pickups = {};
    deliveries = {};
    safety = {};
    pod = {};
    const moduleRef = await Test.createTestingModule({
      // Hand-listed, which is the very shape that once let 856 green tests sit over an app that could not
      // boot — so `app.boot.spec.ts` is what actually proves this service resolves in the real module, and
      // this list exists only to get an instance to exercise.
      providers: [
        ImportService, HandleService,
        ContainerBoxService,
        MediaService,
        EntityService,
        CompanyDocumentService,
        DidService,
        LedgerService,
        EventBus,
        PresenceService,
        BooksService,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        { provide: NotificationService, useValue: { notify: (did: string, p: { title: string; tag?: string }) => (rung.push({ did, title: p.title, tag: p.tag }), Promise.resolve({})) } },
        // The freight machinery is at the EDGE of this slice: CL2b hands it one load and keeps the id it
        // gives back. Standing up the whole dispatch tree here would be testing another module through this
        // one; what it must actually do is prove we hand over the right load and store what comes back.
        {
          provide: DispatchService,
          useValue: {
            registerFreight: (input: Record<string, unknown>) => {
              minted.push(input);
              return { freightId: `frt_${minted.length}`, code: `FRT-${minted.length}` };
            },
            /*
             * The out-gate is DERIVED from the leg's pickup and the RETURN from the leg's delivery, so the
             * stub has to answer for a leg — and the test moves those two dates to move the clock.
             */
            requireFreightPublic: (freightId: string) => {
              const at = Number(freightId.replace('frt_', '')) - 1;
              if (!minted[at]) throw new Error(`no such freight ${freightId}`);
              return {
                freightId,
                code: `FRT-${at + 1}`,
                emptyRun: Boolean(minted[at].emptyRun),
                destLabel: minted[at].destLabel,
                destLocation: minted[at].destLocation,
                pickedUpAt: pickups[freightId],
                deliveredAt: deliveries[freightId],
                ...(safety[freightId]?.securementPhotoRef ? { loadSafety: { confirmed: [], securementPhotoRef: safety[freightId].securementPhotoRef, at: pickups[freightId] } } : {}),
                ...(safety[freightId]?.reservations ? { reservations: { note: safety[freightId].reservations, at: pickups[freightId] } } : {}),
                ...(pod[freightId] ? { proofOfDelivery: { receiverName: 'Depot gate', ...pod[freightId], at: deliveries[freightId] } } : {}),
              };
            },
          },
        },
      ],
    }).compile();
    photoBy = evidencePhotos(moduleRef);
    entities = moduleRef.get(EntityService);
    entities.seed();
    documents = moduleRef.get(CompanyDocumentService);
    presence = moduleRef.get(PresenceService);
    books = moduleRef.get(BooksService);
    imports = moduleRef.get(ImportService);
    // Ethiopia can bill and pay out, so the money tests are about the money rather than about presence.
    // The tests that care about presence say so by turning one of these off.
    presence.set({ jurisdiction: 'ET', level: 'established', overrides: { merchantOfRecord: true, payouts: true } } as never);
    importerId = entities.createCompany({ kind: 'partner', jurisdiction: 'et', name: 'Yukel Trading' }, 'Amina').entityId;
    agentId = entities.createCompany({ kind: 'partner', jurisdiction: 'et', name: 'Addis Clearing' }, 'Amina').entityId;
    rivalId = entities.createCompany({ kind: 'partner', jurisdiction: 'et', name: 'Other Clearing' }, 'Amina').entityId;
  });

  describe('the container exists before it arrives', () => {
    it('records one, codes it, and leaves the carrier seam empty because nothing fills it', () => {
      const one = register({ containerNo: 'mscu1234566', carrierRef: 'BL-99' });
      expect(one).toMatchObject({ code: 'IMP-001', status: 'open', importerEntityId: importerId, containerNo: 'MSCU1234566', destPort: 'Djibouti' });
      expect(one.agentEntityId).toBeUndefined();
      // The seam: a reference the importer typed is kept, and NOTHING has filled an arrival.
      expect(one.carrierRef).toBe('BL-99');
      expect(one.etaAt).toBeUndefined();
      expect(one.etaSource).toBeUndefined();
      // An eta somebody types says so — `manual` is the only source anything writes today.
      expect(register({ etaAt: '2026-11-01' })).toMatchObject({ code: 'IMP-002', etaAt: '2026-11-01', etaSource: 'manual' });
    });

    it('refuses what an agent could not act on, in words that say what is missing', () => {
      expect(() => register({ goodsDescription: '  ' })).toThrow(/what is in it/);
      expect(() => register({ destPort: '' })).toThrow(/where it is cleared/);
      expect(() => register({ destCountry: 'Ethiopia' })).toThrow(/two-letter country code/);
      expect(() => register({ etaAt: 'soon' })).toThrow(/YYYY-MM-DD/);
    });
  });

  describe('the missing primitive: a reader', () => {
    it('shares nothing until an agent is appointed, and then only what the two grants reach', () => {
      const one = register();
      const two = register({ goodsDescription: 'Fertilizer' });
      const licence = paper(importerId, 'licence', 'Investment licence'); // a COMPANY paper: no relatesTo
      const packingOne = paper(importerId, 'packing_list', 'Packing list IMP-001', { relatesTo: one.code });
      const packingTwo = paper(importerId, 'packing_list', 'Packing list IMP-002', { relatesTo: two.code });

      // Before any appointment the agent is an onlooker, and somebody else's container is simply absent.
      expect(() => imports.detail(one.importId, agentId)).toThrow(/No such consignment/);

      imports.appoint(one.importId, agentId, importerId, 'Hans');
      const seen = imports.detail(one.importId, agentId).documents.map((d) => d.documentId);

      // The standing grant reaches the company papers; the per-consignment grant reaches THIS container's.
      expect(seen).toContain(licence.documentId);
      expect(seen).toContain(packingOne.documentId);
      // And the confinement that matters: the other container's papers are NOT reachable.
      expect(seen).not.toContain(packingTwo.documentId);
      expect(() => imports.detail(two.importId, agentId)).toThrow(/No such consignment/);
      expect(() => imports.readableDocument(one.importId, agentId, packingTwo.documentId)).toThrow(/not shared with you/);
      // A different agent entirely reaches none of it.
      expect(() => imports.readableDocument(one.importId, rivalId, licence.documentId)).toThrow(/not shared with you/);
    });

    it('opens only the papers a clearance asks about the company — never a director’s passport or the bank’s letter (part 0, 2026-12-11)', () => {
      const one = register();
      const incorporation = paper(importerId, 'certificate_of_incorporation', 'Certificate of incorporation');
      const tin = paper(importerId, 'tax_registration_certificate', 'TIN certificate');
      // A licence names the licence it is the paper for — it is still the company's, and the agent has to show it.
      const investment = paper(importerId, 'licence', 'Investment licence', { relatesTo: 'investment' });
      const passport = paper(importerId, 'representative_id', 'Director passport');
      const bank = paper(importerId, 'bank_confirmation', 'Bank letter');
      const owners = paper(importerId, 'beneficial_ownership', 'Who owns the company');
      const cover = paper(importerId, 'insurance_policy', 'Insurance policy');

      imports.appoint(one.importId, agentId, importerId, 'Hans');
      const seen = imports.detail(one.importId, agentId).documents.map((d) => d.documentId);
      for (const d of [incorporation, tin, investment]) expect(seen).toContain(d.documentId);
      for (const d of [passport, bank, owners, cover]) {
        expect(seen).not.toContain(d.documentId);
        expect(() => imports.readableDocument(one.importId, agentId, d.documentId)).toThrow(/not shared with you/);
      }
      // What the importer is told the standing grant reaches counts the same papers the agent can open.
      expect(imports.detail(one.importId, importerId).grants.find((g) => g.scope === 'company' && !g.revokedAt)?.reaches).toBe(3);
    });

    it('lets the agent read a paper the importer handed over on this consignment’s list, whatever its kind', () => {
      const one = register();
      const two = register({ goodsDescription: 'Fertilizer' });
      const passport = paper(importerId, 'representative_id', 'Director passport');
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.appoint(two.importId, agentId, importerId, 'Hans');
      // The agent asks to know its client; the importer gives the passport on THIS consignment only.
      imports.publishRequired(one.importId, agentId, [{ label: 'Director ID' }], 'Selam');
      imports.supply(one.importId, importerId, 'director_id', passport.documentId, 'Hans');
      expect(imports.readableDocument(one.importId, agentId, passport.documentId).documentId).toBe(passport.documentId);
      // Handed over on one consignment is not handed over on every other.
      expect(() => imports.readableDocument(two.importId, agentId, passport.documentId)).toThrow(/not shared with you/);
    });

    it('revokes immediately, keeps the grant on the record, and leaves the published list behind', () => {
      const one = register();
      paper(importerId, 'licence', 'Investment licence');
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Investment licence' }], 'Selam');

      imports.revoke(one.importId, importerId, 'Hans', 'Appointed somebody closer to the port');
      expect(() => imports.detail(one.importId, agentId)).toThrow(/No such consignment/);

      const after = imports.detail(one.importId, importerId);
      expect(after.status).toBe('open');
      expect(after.agentEntityId).toBeUndefined();
      // Kept, never deleted: "who could see our invoices in March" stays answerable.
      expect(after.grants).toHaveLength(2);
      expect(after.grants.every((g) => g.revokedAt && g.revokedReason === 'Appointed somebody closer to the port')).toBe(true);
      // The knowledge survives the appointment — the importer does not start again with the next agent.
      expect(after.required.map((r) => r.key)).toEqual(['investment_licence']);
      // 2026-12-12 — and the file stays on the record of the agent it was given to, as ended: never in flight, never a failure,
      // and never timed (its list may be the next agent's). It still has a record, and still no Imports section.
      expect(imports.agentRecord(agentId)).toMatchObject({ appointed: 1, ended: 1, inFlight: 0, cleared: 0, listable: 0 });
      expect(imports.hasRecord(agentId)).toBe(true);
      expect(imports.isAgent(agentId)).toBe(false);
      expect((after as unknown as { formerAgents?: unknown }).formerAgents).toBeUndefined();
    });

    it('does not take the company papers back while that agent is still clearing another container', () => {
      // The standing grant is shared with the AGENT, not with the container. Revoking one appointment used
      // to reach across and cut their access to a consignment nobody had touched — silently.
      const one = register();
      const two = register({ goodsDescription: 'Fertilizer' });
      const licence = paper(importerId, 'licence', 'Investment licence');
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.appoint(two.importId, agentId, importerId, 'Hans');
      // One agent, one standing grant, however many containers they clear.
      expect(imports.detail(one.importId, importerId).grants.filter((g) => g.scope === 'company' && !g.revokedAt)).toHaveLength(1);

      imports.revoke(one.importId, importerId, 'Hans');
      expect(() => imports.detail(one.importId, agentId)).toThrow(/No such consignment/);
      expect(imports.detail(two.importId, agentId).documents.map((d) => d.documentId)).toContain(licence.documentId);

      // And when the last appointment ends, the company papers really are taken back.
      imports.revoke(two.importId, importerId, 'Hans');
      expect(() => imports.detail(two.importId, agentId)).toThrow(/No such consignment/);
      expect(imports.detail(two.importId, importerId).grants.every((g) => g.revokedAt)).toBe(true);
    });

    it('refuses a shared login by making an appointment the only way in, and will not swap an agent silently', () => {
      const one = register();
      expect(() => imports.appoint(one.importId, importerId, importerId, 'Hans')).toThrow(/appointing yourself grants nothing/);
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      expect(() => imports.appoint(one.importId, rivalId, importerId, 'Hans')).toThrow(/Revoke that appointment first/);
      // The agent cannot appoint, and cannot revoke: the goods are the importer's, and so is the decision.
      expect(() => imports.appoint(one.importId, rivalId, agentId, 'Selam')).toThrow(/the importer’s/);
      expect(() => imports.revoke(one.importId, agentId, 'Selam')).toThrow(/the importer’s/);
    });
  });

  describe('the agent publishes, and we never assert', () => {
    it('keeps what the importer already supplied when the agent republishes, and lets new wording win', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Investment licence', copies: 10 }, { label: 'Packing list' }], 'Selam');
      const licence = paper(importerId, 'licence', 'Investment licence');
      imports.supply(one.importId, importerId, 'investment_licence', licence.documentId, 'Hans');

      // The agent remembers a third paper — the fertilizer case — and tidies their own wording.
      const after = imports.publishRequired(
        one.importId,
        agentId,
        [{ label: 'Investment licence' }, { label: 'Packing list' }, { label: 'Ministry of Agriculture permit', note: 'For the fertilizer' }],
        'Selam',
      );
      const licenceLine = after.required.find((r) => r.key === 'investment_licence')!;
      expect(licenceLine.state).toBe('supplied');
      expect(licenceLine.documentId).toBe(licence.documentId);
      // The agent's latest publication is authoritative for their own wording: ten copies really was dropped.
      expect(licenceLine.copies).toBeUndefined();
      expect(after.required.map((r) => r.key)).toEqual(['investment_licence', 'packing_list', 'ministry_of_agriculture_permit']);
      expect(after.asked).toBe(3);
      expect(after.accepted).toBe(0);
    });

    it('refuses an empty list, a duplicate line and a nonsense copy count', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      expect(() => imports.publishRequired(one.importId, agentId, [], 'Selam')).toThrow(/at least one paper/);
      expect(() => imports.publishRequired(one.importId, agentId, [{ label: 'Invoice' }, { label: 'invoice' }], 'Selam')).toThrow(/on the list twice/);
      expect(() => imports.publishRequired(one.importId, agentId, [{ label: 'Invoice', copies: 0 }], 'Selam')).toThrow(/between 1 and 50/);
    });

    it('keeps each side to its own act: the importer supplies, the agent ticks off', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Invoice' }], 'Selam');
      const invoice = paper(importerId, 'commercial_invoice', 'Invoice 1', { relatesTo: one.code });

      expect(() => imports.publishRequired(one.importId, importerId, [{ label: 'Anything' }], 'Hans')).toThrow(/Only the agent appointed/);
      expect(() => imports.supply(one.importId, agentId, 'invoice', invoice.documentId, 'Selam')).toThrow(/the importer’s/);
      expect(() => imports.accept(one.importId, importerId, 'invoice', 'Hans')).toThrow(/Only the agent appointed/);

      imports.supply(one.importId, importerId, 'invoice', invoice.documentId, 'Hans');
      const accepted = imports.accept(one.importId, agentId, 'invoice', 'Selam');
      expect(accepted.required[0]).toMatchObject({ state: 'accepted', acceptedBy: 'Selam' });
      expect(accepted.accepted).toBe(1);
    });

    it('sends a paper back only with a reason, and a fresh paper clears the old decision', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Invoice' }], 'Selam');
      const first = paper(importerId, 'commercial_invoice', 'Invoice 1', { relatesTo: one.code });
      imports.supply(one.importId, importerId, 'invoice', first.documentId, 'Hans');

      expect(() => imports.reject(one.importId, agentId, 'invoice', 'Selam')).toThrow(/Say why/);
      const rejected = imports.reject(one.importId, agentId, 'invoice', 'Selam', 'The consignee name is spelled wrong');
      expect(rejected.required[0]).toMatchObject({ state: 'rejected', rejectionReason: 'The consignee name is spelled wrong' });
      expect(rejected.waitingOnYou).toBe(0); // read as the AGENT: it is back with the importer now

      const second = paper(importerId, 'commercial_invoice', 'Invoice 2', { relatesTo: one.code });
      const resupplied = imports.supply(one.importId, importerId, 'invoice', second.documentId, 'Hans');
      // A replacement gets a fresh look: showing the importer a refusal of a paper nobody read would be a lie.
      expect(resupplied.required[0]).toMatchObject({ state: 'supplied' });
      expect(resupplied.required[0].rejectionReason).toBeUndefined();
    });
  });

  describe('a paper that cannot be relied on says so before it is relied on', () => {
    it('refuses to accept one whose expiry has passed, and names the date', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Investment licence' }], 'Selam');
      const lapsed = paper(importerId, 'licence', 'Investment licence', { expiresAt: '2020-01-01' });
      const supplied = imports.supply(one.importId, importerId, 'investment_licence', lapsed.documentId, 'Hans');
      expect(supplied.required[0].expired).toBe(true);
      expect(() => imports.accept(one.importId, agentId, 'investment_licence', 'Selam')).toThrow(/expired on 2020-01-01/);
    });

    it('does not silently follow a replaced version — the agent is told the paper moved', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Packing list' }], 'Selam');
      const v1 = paper(importerId, 'packing_list', 'Packing list', { relatesTo: one.code });
      imports.supply(one.importId, importerId, 'packing_list', v1.documentId, 'Hans');
      paper(importerId, 'packing_list', 'Packing list', { relatesTo: one.code }); // v2 supersedes v1

      const seen = imports.detail(one.importId, agentId).required[0];
      expect(seen.stale).toBe(true);
      expect(() => imports.accept(one.importId, agentId, 'packing_list', 'Selam')).toThrow(/replaced since it was attached/);
      // And the importer cannot attach a superseded version in the first place.
      expect(() => imports.supply(one.importId, importerId, 'packing_list', v1.documentId, 'Hans')).toThrow(/has been replaced/);
    });
  });

  describe('what a border actually asked for, dated and attributed', () => {
    it('accumulates only from agents clearing real containers, and never inflates on a republish', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Investment licence' }, { label: 'Ministry of Agriculture permit' }], 'Selam');
      // Republishing the same keys must not make it look as though the border asked twice.
      imports.publishRequired(one.importId, agentId, [{ label: 'Investment licence' }, { label: 'Ministry of Agriculture permit' }], 'Selam');

      const known = imports.knownPapers('ET', 'Djibouti');
      expect(known.map((k) => k.key).sort()).toEqual(['investment_licence', 'ministry_of_agriculture_permit']);
      expect(known.every((k) => k.agents === 1 && k.times === 1)).toBe(true);
      expect(known[0].lastAskedAt).toBeTruthy();

      // A second container, a second agent, same port: the count is of COMPANIES that asked, not of containers.
      const two = register({ goodsDescription: 'Fertilizer' });
      imports.appoint(two.importId, rivalId, importerId, 'Hans');
      imports.publishRequired(two.importId, rivalId, [{ label: 'Investment licence' }], 'Dawit');
      const again = imports.knownPapers('ET', 'Djibouti').find((k) => k.key === 'investment_licence')!;
      expect(again).toMatchObject({ agents: 2, times: 2 });

      // Another port is another border: nothing carries across.
      expect(imports.knownPapers('ET', 'Modjo')).toEqual([]);
      expect(imports.knownPapers('KE')).toEqual([]);
    });
  });

  /**
   * The user, 2026-10-04: "we don't manage the clearing agent's fee, but we do handle quotations for anyone. Like
   * proforma invoices are common so we have a field for it, but the user needs to confirm open/paid."
   */
  describe('the agent’s fee, as a quotation the parties settle', () => {
    const appointed = () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      return one;
    };

    it('quotes, agrees and is confirmed paid by a party — and nothing lands on anybody’s books', () => {
      const one = appointed();
      const quoted = imports.quoteFee(one.importId, agentId, 4500, 'Port dues and our attendance', 'Selam', Date.now(), { reference: 'PF-2026-114' });
      expect(quoted.feeState).toBe('quoted');
      expect(quoted.fee).toMatchObject({ amount: 4500, currency: 'ETB', note: 'Port dues and our attendance', reference: 'PF-2026-114', status: 'open' });
      expect(quoted.fee?.issuer.entityId).toBe(agentId);
      expect(quoted.fee?.payer.entityId).toBe(importerId);
      // A currency is chosen from those that exist: "KSH" is no currency, and a quotation in it is refused, not stored.
      expect(() => imports.quoteFee(one.importId, agentId, 4500, undefined, 'Selam', Date.now(), { currency: 'KSH' })).toThrow('“KSH” is no currency we know — choose it from the list');
      expect(imports.quoteFee(one.importId, agentId, 4500, undefined, 'Selam', Date.now(), { currency: 'usd' }).fee?.currency).toBe('USD');
      imports.quoteFee(one.importId, agentId, 4500, 'Port dues and our attendance', 'Selam', Date.now(), { reference: 'PF-2026-114' });
      expect(imports.acceptFee(one.importId, importerId, 'Hans').feeState).toBe('accepted');

      const paid = imports.setFeeStatus(one.importId, importerId, 'paid', 'Hans', 'CBE-TXN-778');
      expect(paid.feeState).toBe('paid');
      expect(paid.fee).toMatchObject({ status: 'paid', paidBy: 'Hans', paidReference: 'CBE-TXN-778' });

      // The whole point of the decision: no sister received it, holds it or owes it onward.
      const sister = entities.requireForJurisdiction('ET');
      expect(books.journal({ entityId: sister.entityId, ref: one.code })).toEqual([]);
      expect(books.balance(sister.entityId, ACCOUNT_CODES.PAYABLE_PROVIDER, undefined, entities.get(agentId).did)).toBe(0);
    });

    it('keeps each side to its own act', () => {
      const one = appointed();
      expect(() => imports.quoteFee(one.importId, importerId, 100, undefined, 'Hans')).toThrow(/Only the agent appointed/);
      expect(() => imports.setFeeStatus(one.importId, importerId, 'paid', 'Hans')).toThrow(/No fee has been quoted/);
      imports.quoteFee(one.importId, agentId, 100, undefined, 'Selam');
      expect(() => imports.acceptFee(one.importId, agentId, 'Selam')).toThrow(/the importer’s/);
      // A stranger to the container says nothing about whether it is paid.
      expect(() => imports.setFeeStatus(one.importId, rivalId, 'paid', 'Dawit')).toThrow(/Only the importer or the appointed agent/);
    });

    /* 2026-10-28, the user: "import and export rules similar makes sense" — the export's rule, one quotation per appointment. */
    it('gives a replacement agent its own quotation — the former one’s is kept, never overwritten, and paid stays paid', () => {
      const one = appointed();
      const first = imports.quoteFee(one.importId, agentId, 4500, undefined, 'Selam');
      const firstId = first.fee!.quoteId;
      imports.setFeeStatus(one.importId, importerId, 'paid', 'Hans', 'CBE-TXN-778');
      imports.revoke(one.importId, importerId, 'Hans', 'Appointed somebody closer to the port');
      const ended = imports.detail(one.importId, importerId);
      expect(ended.fee).toBeUndefined();
      expect(ended.feeState).toBe('none');
      expect(ended.formerFees).toEqual([expect.objectContaining({ agentEntityId: agentId, quoteId: firstId })]);
      // The next agent quotes from nothing — a paid quotation of the former agent's does not block it, and its record
      // is not credited with a quote it never made.
      imports.appoint(one.importId, rivalId, importerId, 'Hans');
      expect(imports.agentRecord(rivalId).quoted).toBe(0);
      const fresh = imports.quoteFee(one.importId, rivalId, 3000, undefined, 'Dawit');
      expect(fresh.fee?.quoteId).not.toBe(firstId);
      expect(fresh.fee).toMatchObject({ amount: 3000, status: 'open', issuer: { entityId: rivalId } });
      // The former agent's stays as it was: paid, with its reference.
      const quotes = (imports as unknown as { quotes: { get(id: string): unknown } }).quotes;
      expect(quotes.get(firstId)).toMatchObject({ amount: 4500, status: 'paid', paidReference: 'CBE-TXN-778', issuer: { entityId: agentId } });
    });

    it('lets either party confirm it paid or set it back to open, and keeps every turn with a name on it', () => {
      const one = appointed();
      imports.quoteFee(one.importId, agentId, 100, undefined, 'Selam');
      imports.setFeeStatus(one.importId, agentId, 'paid', 'Selam', 'received in cash');
      expect(() => imports.setFeeStatus(one.importId, importerId, 'paid', 'Hans')).toThrow(/Already confirmed paid by Selam/);
      // Paid figures do not move until somebody says it is open again.
      expect(() => imports.quoteFee(one.importId, agentId, 200, undefined, 'Selam')).toThrow(/set it back to open/);
      const reopened = imports.setFeeStatus(one.importId, importerId, 'open', 'Hans');
      expect(reopened.fee?.status).toBe('open');
      expect(reopened.fee?.paidBy).toBeUndefined();
      expect(reopened.fee?.history.map((h) => `${h.what}:${h.by}`)).toEqual(['quoted:Selam', 'paid:Selam', 'open:Hans']);
    });

    it('drops an earlier agreement when the agent re-quotes, and keeps when it was FIRST quoted for their record', () => {
      const one = appointed();
      const first = imports.quoteFee(one.importId, agentId, 100, undefined, 'Selam', Date.parse('2026-10-01T08:00:00Z'));
      imports.acceptFee(one.importId, importerId, 'Hans');
      const requoted = imports.quoteFee(one.importId, agentId, 250, undefined, 'Selam', Date.parse('2026-10-02T08:00:00Z'));
      expect(requoted.feeState).toBe('quoted');
      expect(requoted.fee).toMatchObject({ amount: 250 });
      expect(requoted.fee?.agreedAt).toBeUndefined();
      expect(requoted.fee?.quoteId).toBe(first.fee?.quoteId);
      expect(requoted.fee?.history.map((h) => h.what)).toEqual(['quoted', 'agreed', 'requoted']);
    });

    it('quotes even where we hold no company: what two companies agree between them is theirs to agree', () => {
      presence.set({ jurisdiction: 'ET', level: 'matched' } as never);
      const one = appointed();
      imports.quoteFee(one.importId, agentId, 100, undefined, 'Selam', Date.now(), { currency: 'usd' });
      expect(imports.acceptFee(one.importId, importerId, 'Hans').fee?.currency).toBe('USD');
      expect(imports.setFeeStatus(one.importId, importerId, 'paid', 'Hans').feeState).toBe('paid');
    });
  });

  describe('the road leg from the port', () => {
    it('mints one load from the port with no shipper on it, and refuses a second', () => {
      const one = register({ destPort: 'Djibouti' });
      const out = imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Addis Ababa yard', weightKg: 12000 }, 'Hans');
      expect(out.roadFreightCode).toBe('FRT-1');
      expect(minted).toHaveLength(1);
      expect(minted[0]).toMatchObject({
        pickupLabel: 'Djibouti',
        destLabel: 'Addis Ababa yard',
        weightKg: 12000,
        // Both ends inland of the same border: the sea leg that brought it is not ours and is not modelled.
        pickupCountry: 'ET',
        destCountry: 'ET',
        externalOrderId: one.code,
        postedByDid: entities.get(importerId).did,
      });
      // Off-platform settlement, exactly as the consolidation lot does it.
      expect(minted[0].shipperDid).toBeUndefined();
      expect(String(minted[0].description)).toContain(one.code);
      expect(() => imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Anywhere', weightKg: 1 }, 'Hans')).toThrow(/already has a road leg/);
    });

    it('is the importer’s to mint, and refuses a load with nothing to carry or nowhere to go', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      expect(() => imports.mintRoadLeg(one.importId, agentId, { pickupLocation: { lat: 1, lng: 1 }, destLabel: 'X', weightKg: 1 }, 'Selam')).toThrow(/the importer’s/);
      expect(() => imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 1, lng: 1 }, destLabel: '  ', weightKg: 1 }, 'Hans')).toThrow(/where the container is going/);
      expect(() => imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 1, lng: 1 }, destLabel: 'X', weightKg: 0 }, 'Hans')).toThrow(/what the load weighs/);
      expect(minted).toHaveLength(0);
    });
  });

  describe('what is waiting on whom', () => {
    it('counts the importer’s unsupplied lines and the agent’s untouched ones, and owes an onlooker nothing', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.publishRequired(one.importId, agentId, [{ label: 'Invoice' }, { label: 'Packing list' }], 'Selam');
      const invoice = paper(importerId, 'commercial_invoice', 'Invoice', { relatesTo: one.code });
      imports.supply(one.importId, importerId, 'invoice', invoice.documentId, 'Hans');

      // One supplied and waiting on the agent; one still waiting on the importer.
      expect(imports.detail(one.importId, importerId).waitingOnYou).toBe(1);
      expect(imports.detail(one.importId, agentId).waitingOnYou).toBe(1);
      expect(imports.outstandingFor(importerId)).toBe(1);
      expect(imports.outstandingFor(agentId)).toBe(1);

      // Network staff read over the shoulder: a party to nothing, owed nothing, acting on nothing.
      const asStaff = imports.detail(one.importId, '', { all: true });
      expect(asStaff.youAre).toBe('onlooker');
      expect(asStaff.waitingOnYou).toBe(0);
      expect(imports.list('', { all: true })).toHaveLength(1);
    });
  });

  /**
   * CL4 — WHAT THE STATE DID, which is the half of an agent's record that is not their doing.
   *
   * The whole risk of this field is that it is a free excuse box, written by the party it excuses. So the
   * guards worth having are about the OTHER party: that they see it at once, that they can answer beside
   * it, that answering never deletes anything, and that a dispute has to carry words somebody can weigh.
   */
  describe('what the state did to a container', () => {
    const appointed = () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      return one;
    };

    it('lets the agent record a hold, and the importer sees it immediately', () => {
      const one = appointed();
      const after = imports.recordCustomsHold(one.importId, agentId, { kind: 'physical_exam', note: 'Selected for scanning' }, 'Selam');
      expect(after.customsHolds).toHaveLength(1);
      expect(after.customsHolds[0]).toMatchObject({ kind: 'physical_exam', recordedBy: agentId });
      // Not a private note: a claim made about a delay the importer is living through must be visible to them.
      expect(imports.detail(one.importId, importerId).customsHolds[0].accounts[0]).toMatchObject({ stance: 'happened', note: 'Selected for scanning' });
    });

    it('lets the importer answer it, and the original account SURVIVES', () => {
      const one = appointed();
      const hold = imports.recordCustomsHold(one.importId, agentId, { kind: 'queue' }, 'Selam').customsHolds[0];
      const after = imports.answerCustomsHold(one.importId, importerId, hold.holdId, 'disputed', 'They had not filed by then', 'Hans');

      const accounts = after.customsHolds[0].accounts;
      expect(accounts).toHaveLength(2);
      expect(accounts[0].stance).toBe('happened'); // never erased, never edited
      expect(accounts[1]).toMatchObject({ stance: 'disputed', note: 'They had not filed by then' });
    });

    it('refuses a dispute with no words — nobody can weigh a bare contradiction', () => {
      const one = appointed();
      const hold = imports.recordCustomsHold(one.importId, agentId, { kind: 'queue' }, 'Selam').customsHolds[0];
      expect(() => imports.answerCustomsHold(one.importId, importerId, hold.holdId, 'disputed', '  ', 'Hans')).toThrow(/Say what you say happened/);
    });

    it('does not turn one party changing their mind into two witnesses', () => {
      const one = appointed();
      const hold = imports.recordCustomsHold(one.importId, agentId, { kind: 'queue' }, 'Selam').customsHolds[0];
      imports.answerCustomsHold(one.importId, importerId, hold.holdId, 'disputed', 'Not what happened', 'Hans');
      const after = imports.answerCustomsHold(one.importId, importerId, hold.holdId, 'happened', 'I was wrong, they were held', 'Hans');
      expect(after.customsHolds[0].accounts).toHaveLength(2);
      expect(after.customsHolds[0].accounts[1]).toMatchObject({ stance: 'happened', note: 'I was wrong, they were held' });
    });

    it('is a stranger’s business in no way at all', () => {
      const one = appointed();
      expect(() => imports.recordCustomsHold(one.importId, rivalId, { kind: 'queue' }, 'Rival')).toThrow(/No such consignment/);
    });

    it('records a release once, and never before the hold began', () => {
      const one = appointed();
      const hold = imports.recordCustomsHold(one.importId, agentId, { kind: 'physical_exam', at: '2026-09-10T08:00:00.000Z' }, 'Selam').customsHolds[0];
      expect(() => imports.releaseCustomsHold(one.importId, agentId, hold.holdId, '2026-09-09T08:00:00.000Z')).toThrow(/cannot be released before/);
      const after = imports.releaseCustomsHold(one.importId, agentId, hold.holdId, '2026-09-12T08:00:00.000Z');
      expect(after.customsHolds[0].releasedAt).toBe('2026-09-12T08:00:00.000Z');
      // A release date that moves is not a record of anything.
      expect(() => imports.releaseCustomsHold(one.importId, agentId, hold.holdId, '2026-09-13T08:00:00.000Z')).toThrow(/already recorded as released/);
    });

    it('D13 — tells the receiver’s Coming in what customs did, as the agent recorded it: held since when, until the hold ends; let go, when', () => {
      const one = appointed();
      expect(imports.customsOnNote(one.code)).toEqual({ originCountry: one.originCountry, destCountry: one.destCountry, port: 'Djibouti' });
      const hold = imports.recordCustomsHold(one.importId, agentId, { kind: 'physical_exam', at: '2026-09-10T08:00:00.000Z' }, 'Selam').customsHolds[0];
      expect(imports.customsOnNote(one.code.toLowerCase())).toMatchObject({ held: { kind: 'physical_exam', since: '2026-09-10T08:00:00.000Z' } });
      // The hold ended: no longer held.
      imports.releaseCustomsHold(one.importId, agentId, hold.holdId, '2026-09-12T08:00:00.000Z');
      expect(imports.customsOnNote(one.code)?.held).toBeUndefined();
      imports.recordRelease(one.importId, agentId, 'Selam', Date.parse('2026-09-13T08:00:00.000Z'));
      expect(imports.customsOnNote(one.code)).toMatchObject({ releasedAt: '2026-09-13T08:00:00.000Z' });
      // A code that is no consignment says nothing.
      expect(imports.customsOnNote('ORD-7')).toBeNull();
    });

    it('carries the holds into the agent’s record without touching one figure they control', () => {
      const one = appointed();
      imports.publishRequired(one.importId, agentId, [{ label: 'Invoice' }], 'Selam');
      const invoice = paper(importerId, 'commercial_invoice', 'Invoice', { relatesTo: one.code });
      imports.supply(one.importId, importerId, 'invoice', invoice.documentId, 'Hans');
      imports.accept(one.importId, agentId, 'invoice', 'Selam');
      const before = imports.agentRecord(agentId);

      imports.recordCustomsHold(one.importId, agentId, { kind: 'inspection_selected' }, 'Selam');
      const after = imports.agentRecord(agentId);

      expect(after.holds).toEqual({ containers: 1, recorded: 1, disputed: 0, kinds: [{ key: 'inspection_selected', times: 1 }] });
      // Everything the agent controls is untouched: a hold is context a reader weighs, never arithmetic.
      expect({ ...after, holds: null }).toEqual({ ...before, holds: null });
    });

    it('carries the mode, so an agent who clears air freight is not recorded as clearing containers', () => {
      const air = imports.register({ importerEntityId: importerId, goodsDescription: 'Spares, urgent', originCountry: 'DE', destCountry: 'ET', destPort: 'Bole', mode: 'air' } as never, 'Hans');
      imports.appoint(air.importId, agentId, importerId, 'Hans');
      const modes = imports.agentRecord(agentId).modes;
      expect(modes.find((m) => m.key === 'air')?.appointed).toBe(1);
      // And everything recorded before the field existed is sea BY CONSTRUCTION — the register took
      // nothing else — rather than by a guess about data nobody can check.
      const sea = register();
      imports.appoint(sea.importId, agentId, importerId, 'Hans');
      expect(imports.agentRecord(agentId).modes.find((m) => m.key === 'sea')?.appointed).toBe(1);
    });

    it('makes the agent an agent, and leaves a company that clears nothing alone', () => {
      const one = appointed();
      expect(imports.isAgent(agentId)).toBe(true);
      expect(imports.isAgent(rivalId)).toBe(false);
      expect(imports.agentRecord(agentId).appointed).toBe(1);
      expect(imports.agentRecord(rivalId).appointed).toBe(0);
      expect(imports.agentRecord(agentId).ports).toEqual([{ key: 'Djibouti', appointed: 1, listed: 0, cleared: 0 }]);
      expect(one.code).toMatch(/^IMP-/);
    });
  });

  /**
   * CL7 — AN OPEN TOP IS NOT A HIGH-CUBE, AND A FOOD TANK IS NOT A FUEL TANK.
   *
   * The question these exist for: all four used to produce the same record and then mint the same generic
   * road leg, to be offered to whatever truck was nearest. What is guarded is that the facts now REACH
   * the load, and that the two combinations nobody can honestly offer a truck are refused with a sentence
   * saying which fact is missing.
   */
  describe('what kind of box, and what is in it', () => {
    // What the fake dispatch was actually handed. The point of every test below: before this slice it
    // received a description and a weight, and derived everything else from nothing.
    const mintedLoads = () => minted as Array<Record<string, unknown>>;

    it('derives the box’s facts from its code, and never asks anybody to type them', () => {
      const one = register();
      const after = imports.declareCargo(one.importId, importerId, { containerType: '45g1' }, 'Hans');
      expect(after.containerFacts).toMatchObject({ code: '45G1', lengthFt: 40, openTop: false, kind: 'dry', group: 'general purpose' });
      expect(after.containerFacts!.heightM).toBeCloseTo(2.896, 3);
      expect(after.containerFacts!.bodies).toContain('skeletal');
      expect(after.containerFacts!.heightUnstated).toBe(false);
    });

    it('refuses what is not an ISO code — 45GI is a typo, not a box', () => {
      const one = register();
      expect(() => imports.declareCargo(one.importId, importerId, { containerType: '45GI' }, 'Hans')).toThrow(/not an ISO 6346 code/);
      expect(() => imports.declareCargo(one.importId, importerId, { containerType: '99Z9' }, 'Hans')).toThrow(/not an ISO 6346 code/);
    });

    it('takes ANY code the standard can build, not a shortlist somebody kept', () => {
      // A 30ft ventilated box and a 45ft pallet-wide flat rack were never on the first list, and neither
      // is exotic. "List them all rather" — so the tables are the standard and these simply work.
      const one = register();
      expect(imports.declareCargo(one.importId, importerId, { containerType: '32V0' }, 'Hans').containerFacts).toMatchObject({ lengthFt: 30, kind: 'vented' });
      expect(imports.declareCargo(one.importId, importerId, { containerType: 'LNP3' }, 'Hans').containerFacts).toMatchObject({ lengthFt: 45, palletWide: true });
    });

    it('asks for a measurement where the CODE will not state a height', () => {
      // Four size codes are open ranges — 'taller than 2896 mm' — and the standard stops there. Rather
      // than inventing 2.9 m for a box that is more than 2.9 m, it is refused until somebody measures it.
      const one = register();
      const after = imports.declareCargo(one.importId, importerId, { containerType: '46G1', natureCode: 'GEN' }, 'Hans');
      expect(after.containerFacts!.heightUnstated).toBe(true);
      expect(after.containerFacts!.heightM).toBeUndefined();
      expect(after.cargoGaps.join(' ')).toMatch(/taller than 2.896 m/);
      expect(() => imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 20000 }, 'Hans')).toThrow(/taller than/);
      // Measured, it goes — and the measured figure is what reaches the load.
      imports.declareCargo(one.importId, importerId, { cargoHeightM: 3.05 }, 'Hans');
      expect(imports.detail(one.importId, importerId).cargoGaps).toEqual([]);
      imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 20000 }, 'Hans');
      expect((minted[minted.length - 1] as { heightM?: number }).heightM).toBeCloseTo(3.05, 2);
    });

    it('HANDS THE BOX’S FACTS TO THE ROAD LEG, which used to get a description and a weight', () => {
      const one = register();
      imports.declareCargo(one.importId, importerId, { containerType: '45G1', natureCode: 'GEN' }, 'Hans');
      imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 21000 }, 'Hans');

      const handed = mintedLoads()[0] as Record<string, unknown> & { heightM?: number; indivisible?: boolean; originEquipment?: string[]; destEquipment?: string[]; bodyHint?: string };
      // The height the bridge map has been waiting for since it was built.
      expect(handed.heightM).toBeCloseTo(2.896, 3);
      // A box cannot be split, which is what makes it a permit conversation and not two trips.
      expect(handed.indivisible).toBe(true);
      // And what has to lift it at each end, which was silent before.
      expect(handed.originEquipment).toContain('TLT');
      expect(handed.destEquipment).toContain('TLT');
      expect(handed.bodyHint).toBe('skeletal');
    });

    it('sends an OPEN TOP’s declared cargo height, not the box’s own', () => {
      const one = register();
      imports.declareCargo(one.importId, importerId, { containerType: '42U1', natureCode: 'GEN', cargoHeightM: 3.4 }, 'Hans');
      imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 18000 }, 'Hans');
      // 3.4 m of cargo on an open box, not the 2.59 m of the box it stands in.
      expect(mintedLoads()[0].heightM).toBeCloseTo(3.4, 2);
      expect(imports.detail(one.importId, importerId).containerFacts!.outOfGauge).toBe(true);
    });

    it('will NOT mint an open box whose cargo height nobody has stated', () => {
      const one = register();
      imports.declareCargo(one.importId, importerId, { containerType: '22U1', natureCode: 'GEN' }, 'Hans');
      expect(imports.detail(one.importId, importerId).cargoGaps.join(' ')).toMatch(/no roof/);
      expect(() => imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 9000 }, 'Hans')).toThrow(/no roof/);
    });

    /**
     * THE HALF OF THE QUESTION A CODE CANNOT ANSWER. 22T1 and 22T1: the same box, two movements.
     */
    describe('a food tank and a fuel tank', () => {
      it('refuses a FOOD tank whose last cargo nobody has stated', () => {
        const one = register({ goodsDescription: 'Edible oil, bulk' });
        imports.declareCargo(one.importId, importerId, { containerType: '22T1', natureCode: 'FOD' }, 'Hans');
        expect(imports.detail(one.importId, importerId).cargoGaps.join(' ')).toMatch(/last held/);
        expect(() => imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 20000 }, 'Hans')).toThrow(/carried fuel can never carry food/);
      });

      it('lets it go once the tank’s history is declared, and keeps the certificate on the register', () => {
        const one = register({ goodsDescription: 'Edible oil, bulk' });
        imports.declareCargo(one.importId, importerId, { containerType: '22T1', natureCode: 'FOD' }, 'Hans');
        const cert = paper(importerId, 'other', 'Tank cleaning certificate', { relatesTo: one.code });
        const after = imports.declareCargo(
          one.importId,
          importerId,
          { tank: { lastCargoes: ['Sunflower oil', 'Sunflower oil'], cleanedAt: '2026-09-10', certificateDocumentId: cert.documentId } },
          'Hans',
        );
        expect(after.cargoGaps).toEqual([]);
        expect(after.customsHolds).toEqual([]); // unrelated, and still empty
        expect(imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 20000 }, 'Hans').roadFreightCode).toBeTruthy();
      });

      it('refuses a certificate that is not one of the importer’s own documents', () => {
        const one = register();
        expect(() =>
          imports.declareCargo(one.importId, importerId, { tank: { lastCargoes: ['Crude'], certificateDocumentId: 'doc_nope' } }, 'Hans'),
        ).toThrow(/not one of your own documents/);
      });

      it('refuses HAZARDOUS goods with no UN number, because the truck needs it for its placards', () => {
        const one = register({ goodsDescription: 'Gas oil, bulk' });
        imports.declareCargo(one.importId, importerId, { containerType: '22T1', natureCode: 'HAZ-FLAM' }, 'Hans');
        expect(imports.detail(one.importId, importerId).cargoGaps.join(' ')).toMatch(/UN number/);
        expect(() => imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 24000 }, 'Hans')).toThrow(/placards/);
      });

      it('checks the SHAPE of a UN number and never the choice, then hands the nature to the load', () => {
        const one = register({ goodsDescription: 'Gas oil, bulk' });
        imports.declareCargo(one.importId, importerId, { containerType: '22T1', natureCode: 'HAZ-FLAM' }, 'Hans');
        expect(() => imports.declareCargo(one.importId, importerId, { dangerous: { unNumber: 'diesel', imdgClass: '3' } }, 'Hans')).toThrow(/looks like UN1202/);
        const after = imports.declareCargo(one.importId, importerId, { dangerous: { unNumber: 'un 1202', imdgClass: '3', properShippingName: 'GAS OIL' } }, 'Hans');
        expect(after.cargoGaps).toEqual([]);

        imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.1 }, destLabel: 'Addis', weightKg: 24000 }, 'Hans');
        // The nature is what makes the freight machinery demand a hazmat-certified vehicle, and what the
        // hazard map reads to close a NO_HAZMAT road to it. It was never passed before.
        expect(mintedLoads()[0].natureCode).toBe('HAZ-FLAM');
      });

      it('leaves a tank carrying neither food nor hazmat alone — the gate is about the pairing', () => {
        const one = register({ goodsDescription: 'Glycerine, technical' });
        imports.declareCargo(one.importId, importerId, { containerType: '22T1', natureCode: 'GEN' }, 'Hans');
        expect(imports.detail(one.importId, importerId).cargoGaps).toEqual([]);
      });
    });
  });

  /**
   * CL6 — WHAT AN AGENT SAYS THEY CLEAR, AND FINDING ONE.
   *
   * The user's correction is the whole reason this exists: *"Agents do not just clear containers... Some
   * clear air freight, some vehicles, as their specialisation"* — and finding one is market dynamics, so
   * a directory nobody can search is not a directory.
   *
   * The guards worth having are about the SHAPE of the answer: that it never ranks anybody, that an
   * unchecked claim is never dressed as a finding, and that claiming more cannot buy position.
   */
  describe('what an agent says they clear, and finding one', () => {
    it('is the agent’s own claim, dated and attributed', () => {
      const offer = imports.setOffer(agentId, { specialisms: ['air_freight', 'vehicles'], places: [' Bole ', 'Djibouti', 'Bole'], words: 'Perishables out of Addis' }, 'Selam');
      expect(offer.specialisms).toEqual(['air_freight', 'vehicles']);
      // Labels, trimmed and de-duplicated. We run no ports, so there is nothing to validate against.
      expect(offer.places).toEqual(['Bole', 'Djibouti']);
      expect(offer.saidBy).toBe('Selam');
      expect(offer.saidAt).toBeTruthy();
    });

    it('refuses an entry that names nothing, and drops a specialism nobody offers', () => {
      expect(() => imports.setOffer(agentId, { specialisms: [] }, 'Selam')).toThrow(/at least one thing you clear/);
      expect(() => imports.setOffer(agentId, { specialisms: ['teleportation'] }, 'Selam')).toThrow(/at least one thing you clear/);
    });

    it('finds by what they SAY, because our record cannot answer what the goods were', () => {
      imports.setOffer(agentId, { specialisms: ['livestock'], places: ['Mombasa'] }, 'Selam');
      imports.setOffer(rivalId, { specialisms: ['air_freight'] }, 'Rival');

      expect(imports.findAgents({ specialism: 'livestock' }).map((a) => a.entityId)).toEqual([agentId]);
      expect(imports.findAgents({ specialism: 'air_freight' }).map((a) => a.entityId)).toEqual([rivalId]);
      expect(imports.findAgents({ specialism: 'bonded_transit' })).toEqual([]);
    });

    it('finds by a place they SAY they work, or one we have SEEN them work', () => {
      // Said, and never seen: the agent advertises Mombasa and has cleared nothing there.
      imports.setOffer(agentId, { specialisms: ['sea_container'], places: ['Mombasa'] }, 'Selam');
      expect(imports.findAgents({ place: 'mombasa' }).map((a) => a.entityId)).toEqual([agentId]);

      // Seen, and never said: the rival advertises no place at all but has a real appointment at Djibouti.
      const one = register();
      imports.appoint(one.importId, rivalId, importerId, 'Hans');
      expect(imports.findAgents({ place: 'djibouti' }).map((a) => a.entityId)).toEqual([rivalId]);
    });

    it('carries the claim NEXT TO the record, which is what stops the claim being worth gaming', () => {
      imports.setOffer(agentId, { specialisms: ['sea_container', 'air_freight', 'livestock', 'vehicles'] }, 'Selam');
      const [found] = imports.findAgents({ specialism: 'livestock' });
      // Claiming everything gets you seen. It does not get you credited: the record beside it is empty.
      expect(found.offer?.specialisms).toHaveLength(4);
      expect(found.appointed).toBe(0);
      expect(found.cleared).toBe(0);
      expect(found.thin).toBe(true);
    });

    it('lists an agent we have SEEN even when they have never filled in a form', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      const found = imports.findAgents({});
      expect(found.map((a) => a.entityId)).toContain(agentId);
      expect(found.find((a) => a.entityId === agentId)?.offer).toBeUndefined();
    });

    it('is ALPHABETICAL and never ranked — advertising more must not move anybody up', () => {
      // The one with the record is deliberately later in the alphabet than the one with none.
      imports.setOffer(rivalId, { specialisms: ['sea_container'] }, 'Rival');
      imports.setOffer(agentId, { specialisms: ['sea_container'] }, 'Selam');
      const one = register();
      imports.appoint(one.importId, rivalId, importerId, 'Hans');

      const found = imports.findAgents({ specialism: 'sea_container' });
      // 'Addis Clearing' has no record; 'Other Clearing' has the appointment. Alphabetically Addis is
      // first, so a list that ranked by work behind it would reverse exactly these two rows.
      expect(found.map((a) => a.name)).toEqual(['Addis Clearing', 'Other Clearing']);
      expect(found[0].appointed).toBe(0);
      expect(found[1].appointed).toBe(1);
    });

    it('lists a checked business that SAYS it clears, before it has written an offer or been appointed (part 0, 2026-12-11)', () => {
      const business = (name: string, activities: string[]) =>
        entities.createBusiness({ name, jurisdiction: 'ET', profile: { activities, registrationNo: `ET-${name}`, createdBy: 'Selam', createdByPersonDid: 'did:sbg:selam' } as never }).entityId;
      const broker = business('Bole Customs Brokers', ['clearing_agent']);
      const trader = business('Bole Traders', ['importer']);
      // Not checked yet: strangers do not ring a business our staff have not checked.
      expect(imports.findAgents({}).map((a) => a.entityId)).not.toContain(broker);
      for (const id of [broker, trader]) entities.updateBusiness(id, { profile: { verification: { state: 'verified' } } as never }, 'Staff', 'verification');
      const found = imports.findAgents({ country: 'ET' });
      expect(found.map((a) => a.entityId)).toContain(broker);
      // Its own claim is absent and its record empty — the row says exactly that, nothing more.
      expect(found.find((a) => a.entityId === broker)).toMatchObject({ appointed: 0, cleared: 0, thin: true });
      expect(found.find((a) => a.entityId === broker)?.offer).toBeUndefined();
      // A business that does not say it clears is no agent.
      expect(found.map((a) => a.entityId)).not.toContain(trader);
    });

    it('keeps a country filter to that country', () => {
      imports.setOffer(agentId, { specialisms: ['sea_container'] }, 'Selam');
      const ke = imports.findAgents({ country: 'KE' });
      const et = imports.findAgents({ country: 'ET' });
      expect(ke.every((a) => a.country === 'KE')).toBe(true);
      expect(et.every((a) => a.country === 'ET')).toBe(true);
    });
  });

  /**
   * Y0 + Y1 — THE BOX IS SOMEBODY ELSE'S PROPERTY, AND A CLOCK RUNS ON IT.
   *
   * CL7 settled how a box is carried; this is the asset nobody was tracking. The failures worth guarding
   * are the silent ones: a mistyped number that still looks like a container number, a clock that would
   * count from a date nobody gave us, and — the user's own correction — a box that was SOLD reading as
   * overdue, which is the false alarm that teaches people to ignore the true one.
   */
  describe('the box is somebody else’s, and a clock runs on it', () => {
    const NO = 'MSCU1234566';

    it('refuses a container number whose check digit does not add up', () => {
      // The arithmetic exists precisely so a typo is detectable, and MSCU1234567 — the number that gets
      // written in examples everywhere, this project's own design note included — is one.
      expect(() => register({ containerNo: 'MSCU1234567' })).toThrow(/checks to 6, not 7/);
      expect(() => register({ containerNo: 'MSCU12345' })).toThrow(/not the shape/);
      // And nothing about whether the box EXISTS: that is the line's business, not ours.
      expect(register({ containerNo: NO }).containerNo).toBe(NO);
    });

    it('derives the box from its number, with no clock running yet', () => {
      const one = register({ containerNo: `mscu 123456-6` });
      const box = imports.detail(one.importId, importerId).box!;
      expect(box).toMatchObject({ containerNo: NO, ownerCode: 'MSCU', category: 'freight container', timesUsed: 1, importCode: one.code });
      // Nothing has happened to it yet, and the honest answer is that nothing is running — not day zero of
      // a countdown whose start we would have had to invent.
      expect(box.clock).toMatchObject({ kind: 'unknown', overdue: false });
      expect(box.clock.dueBackAt).toBeUndefined();
    });

    it('has no box at all until a number is recorded', () => {
      const one = register({});
      expect(imports.detail(one.importId, importerId).box).toBeUndefined();
      // The box IS its number, so there is nothing to keep a clock on and the refusal says so.
      expect(() => imports.recordBoxArrival(one.importId, importerId, '2026-09-10', 'Hans')).toThrow(/no container number yet/);
    });

    it('makes the agent who was appointed the one who owes the return', () => {
      const one = register({ containerNo: NO });
      expect(imports.detail(one.importId, importerId).box!.owedByName).toBeUndefined();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      // DERIVED from the appointment rather than typed, so it cannot drift from who is actually clearing it.
      expect(imports.detail(one.importId, importerId).box!.owedByName).toBe('Addis Clearing');
      // And the importer still sees the clock, because the charge lands on them.
      expect(imports.detail(one.importId, agentId).box!.owedByName).toBe('Addis Clearing');
    });

    it('starts detention at the driver’s pickup, not at the paperwork', () => {
      const one = register({ containerNo: NO });
      imports.recordBoxArrival(one.importId, importerId, new Date(Date.now() - 6 * 86_400_000).toISOString(), 'Hans');
      expect(imports.detail(one.importId, importerId).box!.clock.kind).toBe('demurrage');

      imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Addis Ababa yard', weightKg: 12000 }, 'Hans');
      // A minted leg is not a gate: the box is still standing in the terminal until a truck takes it, and
      // a typed out-gate date would have been wrong in exactly the cases that matter.
      expect(imports.detail(one.importId, importerId).box!.clock.kind).toBe('demurrage');
      expect(imports.detail(one.importId, importerId).box!.outGatedAt).toBeUndefined();

      pickups['frt_1'] = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const box = imports.detail(one.importId, importerId).box!;
      expect(box.outGatedAt).toBe(pickups['frt_1']);
      expect(box.clock).toMatchObject({ kind: 'detention', daysElapsed: 3, demurrageDays: 3 });
    });

    it('counts to the free days the importer claims, and only the importer may claim them', () => {
      const one = register({ containerNo: NO });
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Addis', weightKg: 12000 }, 'Hans');
      pickups['frt_1'] = new Date(Date.now() - 10 * 86_400_000).toISOString();

      // Nobody has said, so there is no date — the countdown refuses to be invented.
      expect(imports.detail(one.importId, importerId).box!.clock.dueBackAt).toBeUndefined();
      // The free days are in a contract between the importer and the line. The agent is not in a position
      // to state the figure, so they cannot: this is a truthfulness rule, not an access one.
      expect(() => imports.claimBoxFreeDays(one.importId, agentId, 'detention', 14, 'Selam')).toThrow(/importer/);

      const detail = imports.claimBoxFreeDays(one.importId, importerId, 'detention', 14, 'Hans');
      expect(detail.box!.clock).toMatchObject({ freeDays: 14, daysElapsed: 10, daysLeft: 4, overdue: false, freeDaysBy: 'Hans' });
      expect(detail.box!.clock.basis).toContain('Hans says it was given');
      // A correction is a second claim, kept beside the first rather than an edit over it.
      const corrected = imports.claimBoxFreeDays(one.importId, importerId, 'detention', 7, 'Hans');
      expect(corrected.box!.clock).toMatchObject({ freeDays: 7, overdue: true, daysLeft: -3 });
      expect(corrected.box!.freeDays).toHaveLength(2);
    });

    it('lets the agent record the return, and a stranger record nothing', () => {
      const one = register({ containerNo: NO });
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      // A company with nothing to do with this container cannot touch its record, and the refusal names
      // who can — the two parties who are actually exposed to it.
      expect(() => imports.endBox(one.importId, rivalId, 'bought', {}, 'Rival')).toThrow(/importer or the appointed agent/);
      // The agent owes the return and is the one standing at the depot gate, so they can say it happened.
      const back = imports.endBox(one.importId, agentId, 'returned', { where: 'Modjo depot' }, 'Selam');
      expect(back.box).toMatchObject({ ending: 'returned', endedBy: 'Selam', endedWhere: 'Modjo depot', endedAt: expect.any(String) });
      expect(back.box).not.toHaveProperty('endedByLeg'); // a person said it, not a leg
      expect(back.box!.clock.kind).toBe('stopped');
      // Twice is not a record: an ending that can be moved is a field, and this one is history.
      expect(() => imports.endBox(one.importId, importerId, 'returned', {}, 'Hans')).toThrow(/that spell is history/);
    });

    it('a box that was sold is never overdue', () => {
      const one = register({ containerNo: NO });
      imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Addis', weightKg: 12000 }, 'Hans');
      pickups['frt_1'] = new Date(Date.now() - 60 * 86_400_000).toISOString();
      imports.claimBoxFreeDays(one.importId, importerId, 'detention', 14, 'Hans');
      // Forty-six days past the free days, and every other branch would call it overdue.
      expect(imports.detail(one.importId, importerId).box!.clock.overdue).toBe(true);

      const sold = imports.endBox(one.importId, importerId, 'bought', { note: 'Sold to the consignee' }, 'Hans');
      expect(sold.box!.clock).toMatchObject({ kind: 'stopped', overdue: false });
      expect(sold.box!.clock.basis).toContain('No return is owed');
    });

    it('is the same box next month, and keeps the first spell', () => {
      const first = register({ containerNo: NO });
      imports.endBox(first.importId, importerId, 'returned', {}, 'Hans');
      // THE ENTITY IS NOT OWNED BY A CONSIGNMENT. A record hung on the first import would have lost this
      // history at the second use, and "when did we have this box" is the first question in any dispute.
      const second = register({ containerNo: NO });
      const box = imports.detail(second.importId, importerId).box!;
      expect(box).toMatchObject({ containerNo: NO, timesUsed: 2, importCode: second.code });
      expect(box.clock.kind).toBe('unknown');
      // And the first spell still reads as ended, on its own consignment.
      expect(imports.detail(first.importId, importerId).box!.ending).toBe('returned');
    });

    it('carries the CSC plate date and says nothing about it', () => {
      const one = register({ containerNo: NO });
      const detail = imports.declareCargo(one.importId, importerId, { containerType: '22G1', cscPlateDate: '2029-04-30' }, 'Hans');
      expect(detail.box).toMatchObject({ cscPlateDate: '2029-04-30', typeCode: '22G1' });
      // Whether the box is FIT is a surveyor's verdict. We hold the date because a haulier at a gate needs
      // it, and we draw no conclusion from it — the same line CL7 held on certifying a tank.
      expect(detail.cargoGaps.join(' ')).not.toMatch(/plate|CSC/i);
    });

    it('takes the number with the bill of lading, checked the same way', () => {
      const one = register({});
      expect(() => imports.declareCargo(one.importId, importerId, { containerNo: 'MSCU1234567' }, 'Hans')).toThrow(/checks to 6/);
      const detail = imports.declareCargo(one.importId, importerId, { containerNo: NO }, 'Hans');
      expect(detail.box!.containerNo).toBe(NO);
    });

    it('never lets the box’s clock touch the goods', () => {
      const one = register({ containerNo: NO });
      imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Addis', weightKg: 12000 }, 'Hans');
      pickups['frt_1'] = new Date(Date.now() - 90 * 86_400_000).toISOString();
      imports.claimBoxFreeDays(one.importId, importerId, 'detention', 7, 'Hans');
      const detail = imports.detail(one.importId, importerId);
      expect(detail.box!.clock.overdue).toBe(true);
      // An overdue box is a later obligation between two other parties. Nothing about it may gate the
      // cargo — no new gap, no refusal — or the parcel trunk's rule is broken at container scale.
      expect(detail.cargoGaps).toEqual([]);
      expect(detail.roadFreightCode).toBe('FRT-1');
    });

    /**
     * Y2 — THE LEG HOME, on the same board as any other load.
     *
     * The slice with the most commercial value, and the user's correction is what makes it a freight slice:
     * a box going back toward the port is a dry lockable body, so freight goes inside it. What these tests
     * defend is that an EMPTY leg says it is empty, that the box's facts reach the return leg exactly as
     * they reach the laden one, and that the leg's DELIVERY is what records the return.
     */
    describe('the leg home, laden or empty', () => {
      const NO = 'CSQU3054383';
      const out = () => {
        const one = register({ containerNo: NO });
        imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Addis Ababa yard', destLocation: { lat: 9.03, lng: 38.74 }, weightKg: 12000 }, 'Hans');
        pickups['frt_1'] = new Date(Date.now() - 5 * 86_400_000).toISOString();
        return one;
      };

      it('posts an empty box home, and says it is empty', () => {
        const one = out();
        const detail = imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200 }, 'Hans');
        expect(minted).toHaveLength(2);
        expect(minted[1]).toMatchObject({
          containerNo: NO,
          // Never inferred from a small weight: an empty run is real work with no cargo to bill, and a
          // board that published it as freight would be lying to the driver who takes it.
          emptyRun: true,
          destLabel: 'Modjo depot',
          // Where it starts from is DERIVED from the laden leg's destination — the box goes home from
          // wherever it was stripped, and a re-typed place is a place the two records can disagree about.
          pickupLabel: 'Addis Ababa yard',
          pickupLocation: { lat: 9.03, lng: 38.74 },
          weightKg: 2200,
        });
        expect(String(minted[1].description)).toContain('empty box back to Modjo depot');
        expect(detail.box).toMatchObject({ returnLegCode: 'FRT-2', returnLegState: 'posted', returnDepot: 'Modjo depot', returnEmpty: true });
        // And the clock is still running: posting the leg is not the box being back.
        expect(detail.box!.clock.kind).toBe('detention');
      });

      it('posts a laden one portward, and does not call it empty', () => {
        const one = out();
        const detail = imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Mombasa quay', weightKg: 9000, cargo: 'Coffee in bags' }, 'Hans');
        expect(minted[1].emptyRun).toBeUndefined();
        expect(String(minted[1].description)).toContain('Coffee in bags, portward to Mombasa quay');
        expect(detail.box!.returnEmpty).toBeUndefined();
      });

      it('hands the box’s facts to the leg home too, because a box is a box either way', () => {
        const one = out();
        imports.declareCargo(one.importId, importerId, { containerType: '22U1' }, 'Hans');
        imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200 }, 'Hans');
        // The same gear lifts it, the same bodies carry it, and it is the same height under the same
        // bridge whether or not there is anything inside.
        expect(minted[1]).toMatchObject({ indivisible: true, originEquipment: minted[0].originEquipment ?? expect.anything() });
        expect(minted[1].destEquipment).toEqual(minted[1].originEquipment);
        expect(minted[1].bodyHint).toBeDefined();
      });

      it('asks for the tare rather than inventing it', () => {
        const one = out();
        expect(() => imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 0 }, 'Hans')).toThrow(/2,200 kg of steel/);
        expect(() => imports.mintReturnLeg(one.importId, importerId, { depotLabel: '  ', weightKg: 2200 }, 'Hans')).toThrow(/which depot/);
      });

      it('refuses a second leg home, and one on a box that is no longer coming back', () => {
        const one = out();
        imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200 }, 'Hans');
        expect(() => imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200 }, 'Hans')).toThrow(/already has a leg home/);

        const sold = register({ containerNo: 'MSCU1234566' });
        imports.endBox(sold.importId, importerId, 'bought', {}, 'Hans');
        expect(() => imports.mintReturnLeg(sold.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200, fromLocation: { lat: 9, lng: 38 } }, 'Hans')).toThrow(/has no leg home to post/);
      });

      /**
       * THE SYMMETRY THAT MAKES THIS WORTH BUILDING: the laden leg's PICKUP is the out-gate, and the leg
       * home's DELIVERY is the return. Neither is a date anybody types, so neither can be forgotten.
       */
      it('records the return from the leg’s delivery, with nobody typing a date', () => {
        const one = out();
        imports.claimBoxFreeDays(one.importId, importerId, 'detention', 7, 'Hans');
        imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200 }, 'Hans');
        expect(imports.detail(one.importId, importerId).box!.clock.kind).toBe('detention');

        pickups['frt_2'] = new Date(Date.now() - 2 * 86_400_000).toISOString();
        expect(imports.detail(one.importId, importerId).box!.returnLegState).toBe('moving');

        deliveries['frt_2'] = new Date(Date.now() - 1 * 86_400_000).toISOString();
        const box = imports.detail(one.importId, importerId).box!;
        expect(box.returnLegState).toBe('arrived');
        expect(box).toMatchObject({ ending: 'returned', returnedAt: deliveries['frt_2'] });
        // 2026-12-09 — what the console says the sentence from in its reader's language (weakness C): when, and the leg.
        expect(box).toMatchObject({ endedAt: deliveries['frt_2'], endedByLeg: 'FRT-2' });
        expect(box.clock).toMatchObject({ kind: 'stopped', overdue: false });
        // The sentence says the leg did it, because nobody stood there and said so.
        expect(box.clock.basis).toContain('FRT-2, the leg that took it back');
        expect(box.clock.basis).toContain('Modjo depot');
      });

      it('lets a person’s own account of the return beat the leg’s', () => {
        const one = out();
        imports.appoint(one.importId, agentId, importerId, 'Hans');
        imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200 }, 'Hans');
        // A box can go back without its leg being ours at all, and somebody who was standing there beats
        // a machine that was not — so a recorded ending is not overwritten by a later delivery.
        imports.endBox(one.importId, agentId, 'returned', { where: 'Kaliti depot' }, 'Selam');
        deliveries['frt_2'] = new Date().toISOString();
        const box = imports.detail(one.importId, importerId).box!;
        expect(box.endedBy).toBe('Selam');
        expect(box.clock.basis).toContain('Kaliti depot');
      });
    });

    /**
     * Y3 — WHAT THE BOX LOOKED LIKE AT EACH GATE.
     *
     * "You damaged my box" against "it was like that when we took it" is an argument with no evidence,
     * and the importer loses it by default. What these tests defend: that the driver's half is DERIVED
     * from photographs the freight flow already demands, that a party's account is added BESIDE rather
     * than over, that a gate nobody recorded says so, and — the one that matters — that the OTHER party
     * can actually open the photograph.
     */
    describe('what the box looked like at the gate', () => {
      const NO = 'CSQU3054383';
      /** A leg out, picked up with a securement photo and the driver's reservations. */
      const gatedOut = (reservations?: string) => {
        const one = register({ containerNo: NO });
        imports.appoint(one.importId, agentId, importerId, 'Hans');
        imports.mintRoadLeg(one.importId, importerId, { pickupLocation: { lat: 11.6, lng: 43.14 }, destLabel: 'Addis Ababa yard', destLocation: { lat: 9.03, lng: 38.74 }, weightKg: 12000 }, 'Hans');
        pickups['frt_1'] = new Date(Date.now() - 5 * 86_400_000).toISOString();
        safety['frt_1'] = { securementPhotoRef: 'med_gate_out', ...(reservations ? { reservations } : {}) };
        return one;
      };

      it('reads the driver’s own photograph at the gate, and says it was derived', () => {
        const one = gatedOut();
        const out = imports.detail(one.importId, importerId).box!.interchange.find((g) => g.side === 'out')!;
        expect(out).toMatchObject({ stated: true, disputed: false, photoRefs: ['med_gate_out'] });
        // The securement photo was taken to prove a load was strapped down; reading it as evidence of the
        // box's condition is fair, and a reader is told that is what they are looking at.
        expect(out.accounts[0]).toMatchObject({ stance: 'sound', derived: true, by: 'the driver on FRT-1' });
        // And the other gate says plainly that nobody has recorded anything.
        expect(imports.detail(one.importId, importerId).box!.interchange.find((g) => g.side === 'in')).toMatchObject({ stated: false, accounts: [] });
      });

      it('carries the driver’s reservations as their own words about what they took over', () => {
        const one = gatedOut('Door seal broken and a dent in the left panel');
        const out = imports.detail(one.importId, agentId).box!.interchange.find((g) => g.side === 'out')!;
        // A reservation is BY DEFINITION a note that something was not right, and on a container leg what
        // the driver took over IS the box. Their words are quoted rather than summarised.
        expect(out.accounts[0]).toMatchObject({ stance: 'damaged', note: 'Door seal broken and a dent in the left panel' });
      });

      it('adds a party’s account BESIDE the driver’s, and never over it', () => {
        const one = gatedOut();
        const detail = imports.recordInterchange(one.importId, importerId, 'did:importer', { side: 'out', stance: 'damaged', note: 'The hole was there when it came off the ship' }, 'Hans');
        const out = detail.box!.interchange.find((g) => g.side === 'out')!;
        expect(out.accounts).toHaveLength(2);
        expect(out.accounts[0].derived).toBe(true);
        expect(out.accounts[1]).toMatchObject({ by: 'Hans', byEntityId: importerId, stance: 'damaged' });
        // Two accounts that do not agree is the whole point: nothing adjudicates them, and the screen says
        // they disagree rather than picking one.
        expect(out.disputed).toBe(true);

        // The agent's answer stands beside both. Still nothing is erased.
        const both = imports.recordInterchange(one.importId, agentId, 'did:agent', { side: 'out', stance: 'sound' }, 'Selam');
        expect(both.box!.interchange.find((g) => g.side === 'out')!.accounts).toHaveLength(3);
      });

      it('lets one person correct themselves without touching anybody else', () => {
        const one = gatedOut();
        imports.recordInterchange(one.importId, importerId, 'did:importer', { side: 'out', stance: 'sound' }, 'Hans');
        imports.recordInterchange(one.importId, agentId, 'did:agent', { side: 'out', stance: 'sound' }, 'Selam');
        const after = imports.recordInterchange(one.importId, importerId, 'did:importer', { side: 'out', stance: 'damaged', note: 'Looked again in daylight' }, 'Hans');
        const out = after.box!.interchange.find((g) => g.side === 'out')!;
        // Saying the same thing twice does not make somebody two witnesses — but it must not touch Selam.
        expect(out.accounts.filter((a) => a.by === 'Hans')).toHaveLength(1);
        expect(out.accounts.filter((a) => a.by === 'Selam')).toHaveLength(1);
        expect(out.accounts.find((a) => a.by === 'Hans')!.stance).toBe('damaged');
      });

      it('refuses a photograph it does not hold, or not the party’s own — by name, recording nothing (round 31)', () => {
        const one = gatedOut();
        // It used to be dropped quietly, the party believing it had sent it. A record that names evidence nobody can
        // produce is the "2 photos, none shown" defect; one that leaves out what the party sent is the same one, unsaid.
        const say = (photoIds: string[]) => imports.recordInterchange(one.importId, importerId, 'did:importer', { side: 'out', stance: 'damaged', photoIds }, 'Hans');
        expect(() => say(['med_not_ours'])).toThrow(/We do not hold that photo/);
        expect(() => say([photoBy('did:importer'), photoBy('did:somebody-else')])).toThrow(/We do not hold that photo/);
        const accounts = (d: ReturnType<typeof say>) => d.box!.interchange.find((g) => g.side === 'out')?.accounts.filter((a) => a.by === 'Hans') ?? [];
        const kept = say([photoBy('did:importer')]);
        expect(accounts(kept)).toHaveLength(1); // the refused two wrote nothing
        expect(accounts(kept)[0].photoRefs).toHaveLength(1);
      });

      /**
       * THE ONE THAT MATTERS. The driver owns those bytes and the media module would serve them to nobody
       * but the driver and an operator — which is useless, because the whole point of photographing a box
       * at a gate is that the OTHER party can look at it when the argument starts.
       */
      it('lets both parties open the photograph, and nobody else', () => {
        const one = gatedOut();
        expect(imports.readableBoxPhoto(one.importId, importerId, 'med_gate_out')).toBe('med_gate_out');
        expect(imports.readableBoxPhoto(one.importId, agentId, 'med_gate_out')).toBe('med_gate_out');
        // A company with nothing to do with this container is told the consignment does not exist, not
        // that it may not look — the second confirms what it is probing for.
        expect(() => imports.readableBoxPhoto(one.importId, rivalId, 'med_gate_out')).toThrow(/No such consignment/);
        // And the widening is no wider than the record: a media id this box's gates do not cite is not
        // readable here just because the caller is a party.
        expect(() => imports.readableBoxPhoto(one.importId, importerId, 'med_somebody_elses')).toThrow(/No such photograph/);
      });

      it('reads the depot handover off the leg home, photograph and remarks', () => {
        const one = gatedOut();
        imports.mintReturnLeg(one.importId, importerId, { depotLabel: 'Modjo depot', weightKg: 2200 }, 'Hans');
        deliveries['frt_2'] = new Date().toISOString();
        pod['frt_2'] = { photoRef: 'med_gate_in', remarks: 'Handed back with the dent still in it' };
        const gates = imports.detail(one.importId, importerId).box!.interchange;
        expect(gates.find((g) => g.side === 'in')).toMatchObject({ stated: true, photoRefs: ['med_gate_in'] });
        expect(gates.find((g) => g.side === 'in')!.accounts[0]).toMatchObject({ stance: 'damaged', note: 'Handed back with the dent still in it', derived: true });
        // Both gates' photographs are readable by the parties, because both are cited by the record.
        expect(imports.readableBoxPhoto(one.importId, agentId, 'med_gate_in')).toBe('med_gate_in');
      });
    });
  });
  describe('the quay and the counter are two places', () => {
    /*
     * The user's case: "for the reefer the destination is Djibouti, for clearance it may be nazareth or
     * addis ababa. different location, different legs and the expeditor needs to know this."
     *
     * destPort has always MEANT the clearance place — it keys what a border was observed to ask for, it
     * is what an agent is found by, and it slices the agent's record. What was missing is the quay, and
     * with one field doing both jobs a landlocked import could not be recorded truthfully.
     */
    it('records where it clears and where it was discharged, and keeps them apart', () => {
      const c = imports.register(
        { importerEntityId: importerId, goodsDescription: 'Reefer of grapes', originCountry: 'NL', destCountry: 'ET', destPort: 'Modjo', dischargePort: 'Djibouti' },
        'Hans',
      );
      expect(c.destPort).toBe('Modjo');
      expect(c.dischargePort).toBe('Djibouti');
    });

    it('says nothing about a quay when it is the same place as the counter', () => {
      // The ordinary coastal case. Carrying "Mombasa, discharged at Mombasa" would be noise on every
      // screen that shows the chain, and an absence here means exactly one thing.
      const c = imports.register(
        { importerEntityId: importerId, goodsDescription: 'Tiles', originCountry: 'CN', destCountry: 'KE', destPort: 'Mombasa', dischargePort: 'mombasa' },
        'Hans',
      );
      expect(c.dischargePort).toBeUndefined();
    });
  });

  /*
   * 2026-12-11 — A BELL ON EVERY HAND-OFF (the clearing-agent plan, part 1): the party who must act next hears it, as an export's
   * already did. Each to the right side, and none twice for the same act.
   */
  describe('the one who must act next hears it', () => {
    const didOf = (id: string) => entities.get(id).did;
    const titlesTo = (id: string) => rung.filter((r) => r.did === didOf(id)).map((r) => r.title);

    it('rings the agent on appointment, the importer on a list that asks for something, and each side on the papers', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      expect(titlesTo(agentId)).toEqual([`${one.code}: you are appointed to clear an import`]);

      imports.publishRequired(one.importId, agentId, [{ label: 'Investment licence' }], 'Selam');
      expect(titlesTo(importerId)).toEqual([`${one.code}: your clearing agent listed the papers it needs`]);
      // Tidying its own wording asks for nothing new: no second bell.
      imports.publishRequired(one.importId, agentId, [{ key: 'investment_licence', label: 'Investment licence (original)' }], 'Selam');
      expect(titlesTo(importerId)).toHaveLength(1);
      // A new paper asked for is news: a second bell.
      imports.publishRequired(one.importId, agentId, [{ key: 'investment_licence', label: 'Investment licence (original)' }, { label: 'Tax certificate' }], 'Selam');
      expect(titlesTo(importerId)).toHaveLength(2);

      const licence = paper(importerId, 'licence', 'Investment licence');
      imports.supply(one.importId, importerId, 'investment_licence', licence.documentId, 'Hans');
      expect(titlesTo(agentId)).toContain(`${one.code}: Investment licence (original) was handed over`);

      imports.reject(one.importId, agentId, 'investment_licence', 'Selam', 'The stamp is not legible');
      expect(titlesTo(importerId)).toContain(`${one.code}: your clearing agent sent back Investment licence (original)`);

      const again = paper(importerId, 'licence', 'Investment licence, rescanned');
      imports.supply(one.importId, importerId, 'investment_licence', again.documentId, 'Hans');
      imports.accept(one.importId, agentId, 'investment_licence', 'Selam');
      // One of two accepted is not the list complete.
      expect(titlesTo(importerId)).not.toContain(`${one.code}: every paper accepted`);
      const tax = paper(importerId, 'tax_registration_certificate', 'Tax certificate');
      imports.supply(one.importId, importerId, 'tax_certificate', tax.documentId, 'Hans');
      imports.accept(one.importId, agentId, 'tax_certificate', 'Selam');
      expect(titlesTo(importerId).filter((t) => t === `${one.code}: every paper accepted`)).toHaveLength(1);
    });

    it('rings the fee both ways, a hold to the other party, the release to the importer — and the ending to the agent', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      imports.quoteFee(one.importId, agentId, 4500, undefined, 'Selam');
      expect(titlesTo(importerId)).toContain(`${one.code}: your clearing agent quoted its fee`);
      imports.acceptFee(one.importId, importerId, 'Hans');
      expect(titlesTo(agentId)).toContain(`${one.code}: the importer agreed to your fee`);

      const hold = imports.recordCustomsHold(one.importId, importerId, { kind: 'queue' }, 'Hans').customsHolds![0];
      expect(titlesTo(agentId)).toContain(`${one.code}: a customs hold was recorded`);
      expect(titlesTo(importerId)).not.toContain(`${one.code}: a customs hold was recorded`);
      imports.releaseCustomsHold(one.importId, agentId, hold.holdId, undefined);
      expect(titlesTo(importerId)).toContain(`${one.code}: the customs hold ended`);

      imports.recordRelease(one.importId, agentId, 'Selam');
      imports.recordRelease(one.importId, agentId, 'Selam');
      expect(titlesTo(importerId).filter((t) => t === `${one.code}: customs released it`)).toHaveLength(1);

      imports.revoke(one.importId, importerId, 'Hans', 'Done with this one');
      expect(titlesTo(agentId)).toContain(`${one.code}: your appointment ended`);
      // Nobody else heard any of it.
      expect(rung.filter((r) => r.did === didOf(rivalId))).toEqual([]);
    });

    // 2026-12-11 (part 5's R1) — a receipt given on the fee is told to the other side, as every other step on the file is.
    it('rings the other side when a receipt is given on the fee — never a stranger, never for another quotation', () => {
      const one = register();
      imports.appoint(one.importId, agentId, importerId, 'Hans');
      const quoteId = imports.quoteFee(one.importId, agentId, 4500, undefined, 'Selam').fee!.quoteId;
      imports.tellReceipt(one.importId, quoteId, agentId);
      expect(titlesTo(importerId)).toContain(`${one.code}: a receipt given`);
      expect(titlesTo(agentId)).not.toContain(`${one.code}: a receipt given`);
      imports.tellReceipt(one.importId, quoteId, importerId);
      expect(titlesTo(agentId)).toContain(`${one.code}: a receipt given`);
      const before = rung.length;
      imports.tellReceipt(one.importId, quoteId, rivalId);
      imports.tellReceipt(one.importId, 'quo_other', agentId);
      expect(rung.length).toBe(before);
    });
  });

});
