import type { EntityService } from '../../foundation/entity/entity.service';
import type { BorderManifestService } from './border-manifest.service';
import type { ManifestReferences } from './border-manifest.types';
import type { ClearingConductService } from './clearing-conduct.service';
import { freightDeskRow } from './clearing-desk';
import type { ClearingLicenceService } from './clearing-licence.service';
import type { ClearingMandateService, MandateFile } from './clearing-mandate.service';
import type { DispatchService } from './dispatch.service';
import type { Freight } from './dispatch.types';
import { FreightClearingService, SIDE_REFERENCES } from './freight-clearing.service';
import type { NotificationService } from './notification.service';
import { QuoteService } from './quote.service';

/*
 * 2026-12-12 — A CLEARING AGENT ON A ROAD LOAD ACROSS A BORDER (the clearing-agent plan, part 7, D7: "appointed by the shipper,
 * for customs references and the border release"). One agent per side, each checked at the door as an import's is; the agent
 * gives its own side's numbers; the import side's agent records the release, which the sender and the driver hear of.
 */
describe('a clearing agent on a road load across a border', () => {
  const NOW = Date.parse('2026-12-12T09:00:00Z');
  const companies = [
    { entityId: 'shipper-1', did: 'did:sbg:entity:shipper-1', name: 'Nairobi Traders Ltd' },
    { entityId: 'agent-ke', did: 'did:sbg:entity:agent-ke', name: 'Moyale Clearing Ltd' },
    { entityId: 'agent-et', did: 'did:sbg:entity:agent-et', name: 'Addis Customs Plc' },
    { entityId: 'unagreed', did: 'did:sbg:entity:unagreed', name: 'No Code Ltd' },
    { entityId: 'unlicensed', did: 'did:sbg:entity:unlicensed', name: 'No Licence Ltd' },
  ];
  const load = (o: Partial<Freight> = {}): Freight =>
    ({
      freightId: 'frt-1',
      code: 'FRT-1',
      description: 'Coffee, 40 bags',
      status: 'claimed',
      pickupCountry: 'KE',
      destCountry: 'ET',
      postedByDid: 'did:sbg:entity:shipper-1',
      claimedBy: 'did:driver:amos',
      ...o,
    }) as Freight;

  const setup = (quotes?: QuoteService) => {
    const entities = {
      find: (id: string) => companies.find((c) => c.entityId === id),
      byDid: (did: string) => companies.find((c) => c.did === did),
    } as unknown as EntityService;
    const refs = new Map<string, ManifestReferences>();
    const manifests = {
      pairOf: (f: Freight) => (f.pickupCountry === 'KE' && f.destCountry === 'ET' ? 'KE>ET' : undefined),
      referencesOf: (id: string) => refs.get(id) ?? {},
    } as unknown as BorderManifestService;
    const licences = {
      assertMayClear: (id: string, country: string) => {
        if (id === 'unlicensed') throw new Error(`no licence in ${country}`);
        return undefined;
      },
    } as unknown as ClearingLicenceService;
    const conduct = {
      assertKept: (id: string) => {
        if (id === 'unagreed') throw new Error('has not agreed to the code of conduct');
      },
    } as unknown as ClearingConductService;
    const files: MandateFile[] = [];
    const mandates = {
      forAppointment: (_t: string, _a: string, file: MandateFile) => {
        files.push(file);
        return { mandateId: `m-${files.length}` };
      },
    } as unknown as ClearingMandateService;
    const told: Array<{ did: string; link: string; tag: string; title: string }> = [];
    const notifications = {
      notify: (did: string, n: { link: string; tag: string; title: string }) => {
        told.push({ did, link: n.link, tag: n.tag, title: n.title });
        return Promise.resolve();
      },
    } as unknown as NotificationService;
    const loads = new Map<string, Freight>();
    const dispatch = { findFreight: (id: string) => loads.get(id) } as unknown as DispatchService;
    const svc = new FreightClearingService(entities, dispatch, manifests, licences, conduct, mandates, notifications, quotes);
    return { svc, refs, files, told, loads };
  };
  const setupWithQuotes = () => {
    const quotes = new QuoteService();
    return { ...setup(quotes), quotes };
  };

  it('appoints one agent per side, each for its own country, under a freight authorisation, and tells the agent', () => {
    const { svc, files, told } = setup();
    const f = load();
    const ex = svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'Wanjiru', undefined, NOW);
    const im = svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'Wanjiru', undefined, NOW);
    expect(ex).toMatchObject({ side: 'export', entityId: 'agent-ke', country: 'KE', mandateId: 'm-1', appointedBy: 'Wanjiru' });
    expect(im).toMatchObject({ side: 'import', entityId: 'agent-et', country: 'ET', mandateId: 'm-2' });
    expect(files).toEqual([
      { kind: 'freight', id: 'frt-1', code: 'FRT-1', country: 'KE' },
      { kind: 'freight', id: 'frt-1', code: 'FRT-1', country: 'ET' },
    ]);
    expect(told.map((t) => [t.did, t.link])).toEqual([
      ['did:sbg:entity:agent-ke', '/?clear=frt-1'],
      ['did:sbg:entity:agent-et', '/?clear=frt-1'],
    ]);
    expect(svc.sidesOf('frt-1', 'agent-ke')).toEqual(['export']);
    expect(svc.isAgentDid('frt-1', 'did:sbg:entity:agent-et')).toBe(true);
    expect(svc.isAgentDid('frt-1', 'did:sbg:entity:shipper-1')).toBe(false);
  });

  it('lets one company hold both sides, and gives it both sides’ numbers', () => {
    const { svc } = setup();
    const f = load();
    svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    expect(svc.referenceKeysOf('frt-1', 'agent-ke').sort()).toEqual(['etimsInvoice', 'exportEntry', 'importDeclaration']);
  });

  it('gives each side only its own numbers on the manifest', () => {
    const { svc } = setup();
    const f = load();
    svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(svc.referenceKeysOf('frt-1', 'agent-ke')).toEqual([...SIDE_REFERENCES.export]);
    expect(svc.referenceKeysOf('frt-1', 'agent-et')).toEqual(['importDeclaration']);
    expect(svc.referenceKeysOf('frt-1', 'shipper-1')).toEqual([]);
  });

  it('refuses, before anything is written: no border, a closed load, an unknown or own company, a taken side', () => {
    const { svc, told } = setup();
    expect(() => svc.appoint(load({ pickupCountry: 'NL', destCountry: 'BE' }), 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW)).toThrow(/crosses no customs border/);
    expect(() => svc.appoint(load({ status: 'delivered' }), 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW)).toThrow(/no clearing agent is appointed or released/);
    expect(() => svc.appoint(load(), 'shipper-1', { side: 'middle' as never, agentEntityId: 'agent-et' }, 'W', undefined, NOW)).toThrow(/which side of the border/);
    expect(() => svc.appoint(load(), 'shipper-1', { side: 'import', agentEntityId: 'nobody' }, 'W', undefined, NOW)).toThrow(/no such company/);
    expect(() => svc.appoint(load(), 'shipper-1', { side: 'import', agentEntityId: 'shipper-1' }, 'W', undefined, NOW)).toThrow(/Your own company sends this load/);
    expect(svc.recordOf('frt-1')).toBeUndefined();
    svc.appoint(load(), 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(() => svc.appoint(load(), 'shipper-1', { side: 'import', agentEntityId: 'agent-ke' }, 'W', undefined, NOW)).toThrow(/Addis Customs Plc is already the clearing agent for the import side/);
    expect(told).toHaveLength(1);
  });

  it('checks the licence for the side’s country and the code of conduct, and writes nothing when either refuses', () => {
    const { svc, files } = setup();
    expect(() => svc.appoint(load(), 'shipper-1', { side: 'import', agentEntityId: 'unlicensed' }, 'W', undefined, NOW)).toThrow(/no licence in ET/);
    expect(() => svc.appoint(load(), 'shipper-1', { side: 'export', agentEntityId: 'unagreed' }, 'W', undefined, NOW)).toThrow(/code of conduct/);
    expect(svc.recordOf('frt-1')).toBeUndefined();
    expect(files).toEqual([]);
  });

  it('ends an appointment at once, keeps who it was, tells the agent, and frees the side', () => {
    const { svc, told } = setup();
    const f = load();
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    const former = svc.end(f, { side: 'import', reason: '  too slow  ' }, 'Wanjiru', NOW + 1000);
    expect(former).toMatchObject({ entityId: 'agent-et', endedBy: 'Wanjiru', reason: 'too slow' });
    expect(svc.isAgentDid('frt-1', 'did:sbg:entity:agent-et')).toBe(false);
    expect(svc.recordOf('frt-1')!.former).toHaveLength(1);
    expect(told[told.length - 1]).toMatchObject({ did: 'did:sbg:entity:agent-et', tag: 'freight-clearing:frt-1:ended' });
    expect(() => svc.end(f, { side: 'import' }, 'W', NOW)).toThrow(/No clearing agent is appointed for the import side/);
    expect(svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-ke' }, 'W', undefined, NOW).entityId).toBe('agent-ke');
  });

  it('records the release by the import side’s agent alone, after the declaration, once — and tells the sender and the driver', () => {
    const { svc, refs, told } = setup();
    const f = load();
    svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(() => svc.release(f, 'agent-ke', { reference: 'R-1' }, 'Otieno', NOW)).toThrow(/Only the clearing agent for the side FRT-1 enters/);
    expect(() => svc.release(f, 'agent-et', { reference: '  ' }, 'Abebe', NOW)).toThrow(/release’s number/);
    expect(() => svc.release(f, 'agent-et', { reference: 'R-1' }, 'Abebe', NOW)).toThrow(/import declaration’s number on the manifest first/);
    refs.set('frt-1', { importDeclaration: { number: 'ET-D-9', by: 'Abebe', at: '2026-12-12T08:00:00.000Z' } });
    const before = told.length;
    const rel = svc.release(f, 'agent-et', { reference: ' r-1 ', place: 'Moyale' }, 'Abebe', NOW);
    expect(rel).toMatchObject({ reference: 'R-1', place: 'Moyale', entityId: 'agent-et', by: 'Abebe' });
    expect(told.slice(before).map((t) => [t.did, t.link])).toEqual([
      ['did:sbg:entity:shipper-1', '/?load=frt-1&about=road'],
      ['did:driver:amos', '/?load=frt-1&about=road'],
    ]);
    // The same number again is answered as it was; another is refused.
    expect(svc.release(f, 'agent-et', { reference: 'R-1' }, 'Abebe', NOW + 5)).toEqual(rel);
    expect(() => svc.release(f, 'agent-et', { reference: 'R-2' }, 'Abebe', NOW)).toThrow(/released by customs already, under release R-1/);
    expect(told.length).toBe(before + 2);
    expect(svc.noteLine('frt-1')).toBe('Released by customs at Moyale, release R-1, 2026-12-12 (recorded by Addis Customs Plc, clearing agent)');
  });

  it('records a release off the Moyale pair once declared, without a manifest, and refuses one on a load delivered', () => {
    const { svc } = setup();
    const ug = load({ freightId: 'frt-2', code: 'FRT-2', pickupCountry: 'KE', destCountry: 'UG' });
    svc.appoint(ug, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    svc.recordStep(ug, 'agent-et', 'import', { key: 'declared', reference: 'UG-D-1' }, 'Abebe', NOW);
    expect(svc.release(ug, 'agent-et', { reference: 'JUBA-7' }, 'Abebe', NOW).reference).toBe('JUBA-7');
    const done = load({ freightId: 'frt-3', code: 'FRT-3' });
    svc.appoint(done, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(() => svc.release({ ...done, status: 'delivered' } as Freight, 'agent-et', { reference: 'X' }, 'Abebe', NOW)).toThrow(/FRT-3 is/);
  });

  it('shows the shipper what it may do, the agent its sides, and who recorded the release only to the agent’s company and staff', () => {
    const { svc, refs } = setup();
    const f = load();
    expect(svc.view(load({ pickupCountry: 'NL', destCountry: 'BE' }), { shipper: true, mayAct: true })).toMatchObject({ crosses: false, mayAppoint: false });
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    refs.set('frt-1', { importDeclaration: { number: 'D', by: 'A', at: '2026-12-12T08:00:00.000Z' } });
    const asShipper = svc.view(f, { entityId: 'shipper-1', shipper: true, mayAct: true });
    expect(asShipper).toMatchObject({ crosses: true, from: 'KE', to: 'ET', mayAppoint: true, yourSides: [], mayRelease: false, manifest: true, shipperName: 'Nairobi Traders Ltd' });
    expect(asShipper.agents).toEqual([expect.objectContaining({ side: 'import', name: 'Addis Customs Plc', country: 'ET' })]);
    const asAgent = svc.view(f, { entityId: 'agent-et', shipper: false, mayAct: true });
    expect(asAgent).toMatchObject({ mayAppoint: false, yourSides: ['import'], mayRelease: true });
    expect(svc.view(f, { entityId: 'agent-et', shipper: false, mayAct: false }).mayRelease).toBe(false);
    svc.release(f, 'agent-et', { reference: 'R-1' }, 'Abebe', NOW);
    expect(svc.view(f, { entityId: 'shipper-1', shipper: true, mayAct: true }).release).not.toHaveProperty('by');
    expect(svc.view(f, { entityId: 'agent-et', shipper: false, mayAct: true }).release).toMatchObject({ by: 'Abebe' });
    expect(svc.view(f, { shipper: false, mayAct: false, staff: true }).release).toMatchObject({ by: 'Abebe' });
    expect(svc.view(f, { entityId: 'agent-et', shipper: false, mayAct: true }).mayRelease).toBe(false);
  });

  it('puts the load on each agent’s desk at its step: its own numbers first, then customs, then done', () => {
    const { svc, refs, loads } = setup();
    const f = load();
    loads.set('frt-1', f);
    svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    const rowOf = (id: string) => freightDeskRow(svc.clearedBy(id)[0]);
    expect(rowOf('agent-ke')).toMatchObject({ kind: 'freight', id: 'frt-1', waiting: 'you', step: 'give_entry', country: 'KE', party: 'Nairobi Traders Ltd' });
    expect(rowOf('agent-et')).toMatchObject({ waiting: 'you', step: 'declare', country: 'ET' });
    refs.set('frt-1', { exportEntry: { number: 'E', by: 'O', at: '2026-12-12T08:00:00.000Z' }, importDeclaration: { number: 'D', by: 'A', at: '2026-12-12T08:30:00.000Z' } });
    expect(rowOf('agent-ke')).toMatchObject({ waiting: 'them', step: 'on_the_way' });
    expect(rowOf('agent-et')).toMatchObject({ waiting: 'customs', step: 'awaiting_release', since: '2026-12-12T09:00:00.000Z' });
    svc.release(f, 'agent-et', { reference: 'R-1' }, 'Abebe', NOW + 60_000);
    expect(rowOf('agent-et')).toMatchObject({ waiting: 'done', step: 'released', since: '2026-12-12T09:01:00.000Z' });
    expect(svc.clearedBy('shipper-1')).toEqual([]);
  });

  /* ----------------------------------------------- 2026-12-12: part 7's weaknesses W1–W3 -- */

  it('W1 — off the Moyale pair, the import side declares as a step first; the release waits for it, and box 13 prints both', () => {
    const { svc, told, loads } = setup();
    const ug = load({ freightId: 'frt-2', code: 'FRT-2', pickupCountry: 'KE', destCountry: 'UG' });
    loads.set('frt-2', ug);
    svc.appoint(ug, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    svc.appoint(ug, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(() => svc.release(ug, 'agent-et', { reference: 'UG-R-1' }, 'Abebe', NOW)).toThrow(/Record the import declaration with its entry number first/);
    // Only that side's agent records its steps; the declaration needs its number.
    expect(() => svc.recordStep(ug, 'agent-ke', 'import', { key: 'declared', reference: 'X' }, 'Otieno', NOW)).toThrow(/Only the clearing agent for the import side of FRT-2/);
    expect(() => svc.recordStep(ug, 'agent-et', 'import', { key: 'declared' }, 'Abebe', NOW)).toThrow(/entry number/);
    expect(() => svc.recordStep(ug, 'agent-et', 'import', { key: 'released' }, 'Abebe', NOW)).toThrow(/not one of the steps/);
    const before = told.length;
    svc.recordStep(ug, 'agent-et', 'import', { key: 'declared', reference: 'UG-D-4', at: '2026-12-12T07:00:00.000Z' }, 'Abebe', NOW);
    svc.recordStep(ug, 'agent-et', 'import', { key: 'duty_paid', at: '2026-12-12T08:00:00.000Z' }, 'Abebe', NOW);
    svc.recordStep(ug, 'agent-ke', 'export', { key: 'declared', reference: 'KE-E-2', at: '2026-12-11T15:00:00.000Z' }, 'Otieno', NOW);
    expect(told.slice(before).map((t) => [t.did, t.link])).toEqual([
      ['did:sbg:entity:shipper-1', '/?clear=frt-2'],
      ['did:sbg:entity:shipper-1', '/?clear=frt-2'],
      ['did:sbg:entity:shipper-1', '/?clear=frt-2'],
    ]);
    expect(svc.declaredOf(ug, 'import')).toEqual({ reference: 'UG-D-4', at: '2026-12-12T07:00:00.000Z', from: 'step' });
    // On the desk: its entry given, the export side's agent waits on the load, the import side's on customs.
    expect(freightDeskRow(svc.clearedBy('agent-ke')[0])).toMatchObject({ waiting: 'them', step: 'on_the_way' });
    expect(freightDeskRow(svc.clearedBy('agent-et')[0])).toMatchObject({ waiting: 'customs', step: 'awaiting_release' });
    svc.release(ug, 'agent-et', { reference: 'UG-R-1', place: 'Malaba' }, 'Abebe', NOW);
    expect(svc.noteLines(ug)).toEqual([
      'Export entry KE-E-2, 11 Dec 2026 (recorded by Moyale Clearing Ltd, clearing agent)',
      'Import declaration UG-D-4, 12 Dec 2026; duty paid 12 Dec 2026 (recorded by Addis Customs Plc, clearing agent)',
      'Released by customs at Malaba, release UG-R-1, 2026-12-12 (recorded by Addis Customs Plc, clearing agent)',
    ]);
  });

  it('W1 — on the Moyale pair the declaration is the manifest’s number: recorded as a step it is refused, the other steps are not', () => {
    const { svc, refs } = setup();
    const f = load();
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(() => svc.recordStep(f, 'agent-et', 'import', { key: 'declared', reference: 'D' }, 'Abebe', NOW)).toThrow(/number on the border manifest/);
    expect(svc.recordStep(f, 'agent-et', 'import', { key: 'assessed' }, 'Abebe', NOW).key).toBe('assessed');
    refs.set('frt-1', { importDeclaration: { number: 'ET-D-9', by: 'Abebe', at: '2026-12-12T08:00:00.000Z' } });
    expect(svc.declaredOf(f, 'import')).toMatchObject({ reference: 'ET-D-9', from: 'manifest' });
    expect(svc.noteLines(f)[0]).toBe('Import declaration ET-D-9, 12 Dec 2026; duty assessed 12 Dec 2026 (on the border manifest)');
  });

  it('W1 — a step taken back stays, marked; an ended agent takes its steps and fee with it, and the next starts its own', () => {
    const { svc, quotes } = setupWithQuotes();
    const ug = load({ freightId: 'frt-2', code: 'FRT-2', pickupCountry: 'KE', destCountry: 'UG' });
    svc.appoint(ug, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    svc.recordStep(ug, 'agent-et', 'import', { key: 'declared', reference: 'UG-D-4' }, 'Abebe', NOW);
    expect(() => svc.withdrawStep(ug, 'agent-et', 'import', 'declared', '  ', 'Abebe', NOW)).toThrow(/Say why/);
    svc.withdrawStep(ug, 'agent-et', 'import', 'declared', 'wrong entry', 'Abebe', NOW);
    expect(svc.declaredOf(ug, 'import')).toBeUndefined();
    expect(svc.recordOf('frt-2')!.steps!.import).toHaveLength(1);
    expect(svc.view(ug, { entityId: 'shipper-1', shipper: true, mayAct: true }).sides.find((s) => s.side === 'import')!.clearance.entries.map((e) => [e.kind, Boolean(e.withdrawn)])).toEqual([['declared', true]]);
    svc.recordStep(ug, 'agent-et', 'import', { key: 'declared', reference: 'UG-D-5' }, 'Abebe', NOW);
    svc.quoteFee(ug, 'agent-et', 'import', { amount: 300, currency: 'USD' }, 'Abebe', NOW);
    const former = svc.end(ug, { side: 'import' }, 'W', NOW + 1);
    expect(former.steps).toHaveLength(2);
    expect(former.feeQuoteId).toBeDefined();
    expect(quotes.get(former.feeQuoteId!).amount).toBe(300);
    expect(svc.recordOf('frt-2')!.steps!.import).toBeUndefined();
    expect(svc.declaredOf(ug, 'import')).toBeUndefined();
  });

  it('W2 — the side’s agent quotes its fee line by line; the shipper agrees; a receipt is told to the other party', () => {
    const { svc, told, loads } = setupWithQuotes();
    const f = load();
    loads.set('frt-1', f);
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(() => svc.quoteFee(f, 'agent-ke', 'import', { amount: 10 }, 'O', NOW)).toThrow(/Only the clearing agent for the import side/);
    expect(() => svc.quoteFee(f, 'agent-et', 'import', { amount: 10, currency: 'XQZ' }, 'A', NOW)).toThrow();
    const q = svc.quoteFee(f, 'agent-et', 'import', { lines: [{ kind: 'agent_fee', amount: 200 }, { kind: 'duty_tax', amount: 1300 }] }, 'Abebe', NOW);
    expect(q).toMatchObject({ amount: 1500, currency: 'ETB', subject: { kind: 'clearing', code: 'FRT-1' }, payer: { entityId: 'shipper-1' }, issuer: { entityId: 'agent-et' } });
    expect(told[told.length - 1]).toMatchObject({ did: 'did:sbg:entity:shipper-1', tag: expect.stringContaining('fee:import') });
    const shipperView = svc.view(f, { entityId: 'shipper-1', shipper: true, mayAct: true });
    expect(shipperView.sides.find((s) => s.side === 'import')).toMatchObject({ mayAgree: true, mayRecord: false, reportFileId: 'frt-1:import', fee: { amount: 1500 } });
    expect(svc.view(f, { entityId: 'agent-et', shipper: false, mayAct: true }).sides.map((s) => [s.side, s.mayRecord])).toEqual([['import', true]]);
    // The carrier reads the load, not the fee.
    expect(svc.view(f, { shipper: false, mayAct: false }).sides).toEqual([]);
    expect(() => svc.agreeFee(f, 'export', { name: 'W', entityId: 'shipper-1' }, NOW)).toThrow(/No fee is quoted for the export side/);
    expect(svc.agreeFee(f, 'import', { name: 'W', entityId: 'shipper-1' }, NOW).agreedAt).toBeDefined();
    expect(told[told.length - 1]).toMatchObject({ did: 'did:sbg:entity:agent-et', tag: 'freight-clearing:frt-1:fee-agreed:import' });
    svc.tellReceipt(q.subject.id, q.quoteId, 'agent-et');
    expect(told[told.length - 1]).toMatchObject({ did: 'did:sbg:entity:shipper-1', tag: 'freight-clearing:frt-1:receipt:import' });
  });

  it('W2 — a side of the load is a payment report’s file: the shipper, that side’s agent, that side’s country', () => {
    const { svc, loads } = setup();
    const f = load();
    loads.set('frt-1', f);
    svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    expect(svc.reportFileOf('frt-1:export')).toEqual({ code: 'FRT-1', country: 'KE', traderEntityId: 'shipper-1', agentEntityId: 'agent-ke', link: '/?clear=frt-1' });
    expect(svc.reportFileOf('frt-1:import')).toEqual({ code: 'FRT-1', country: 'ET', traderEntityId: 'shipper-1', link: '/?clear=frt-1' });
    expect(svc.reportFileOf('frt-1')).toBeUndefined();
    expect(svc.reportFileOf('frt-1:middle')).toBeUndefined();
    expect(svc.reportFileOf('frt-9:export')).toBeUndefined();
  });

  it('W3 — the release on the driver’s card names the agent’s company, never who of its people', () => {
    const { svc, refs } = setup();
    const f = load();
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(svc.releaseForDriver('frt-1')).toBeUndefined();
    refs.set('frt-1', { importDeclaration: { number: 'D', by: 'A', at: '2026-12-12T08:00:00.000Z' } });
    svc.release(f, 'agent-et', { reference: 'R-1', place: 'Moyale' }, 'Abebe', NOW);
    expect(svc.releaseForDriver('frt-1')).toEqual({ reference: 'R-1', place: 'Moyale', at: '2026-12-12T09:00:00.000Z', agent: 'Addis Customs Plc' });
  });

  it('part 8 — the sides a company is appointed on, with their border, for its record', () => {
    const { svc, loads } = setup();
    const f = load();
    const ug = load({ freightId: 'frt-2', code: 'FRT-2', pickupCountry: 'KE', destCountry: 'UG' });
    loads.set('frt-1', f);
    loads.set('frt-2', ug);
    svc.appoint(f, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    svc.appoint(ug, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
    expect(svc.appointmentsOf('agent-et').map((a) => [a.freight.freightId, a.side, a.border])).toEqual([
      ['frt-1', 'import', 'Moyale'],
      ['frt-2', 'import', 'KE–UG'],
    ]);
    expect(svc.agentIds()).toEqual(['agent-et']);

    // 2026-12-12 — ended, the side stays on its record as ended, and the company is an agent by its work still.
    svc.end(ug, { side: 'import' }, 'W', NOW + 1);
    expect(svc.appointmentsOf('agent-et').map((a) => a.freight.freightId)).toEqual(['frt-1']);
    expect(svc.endedAppointmentsOf('agent-et')).toEqual([{ side: 'import', appointedAt: new Date(NOW).toISOString(), border: 'KE–UG', cleared: false }]);
    svc.end(f, { side: 'import' }, 'W', NOW + 2);
    expect(svc.appointmentsOf('agent-et')).toEqual([]);
    expect(svc.agentIds()).toEqual(['agent-et']);
  });

  it('2026-12-13 — an ended export side counts as cleared once its agent had declared it, picked up or not, and never on another agent’s number', () => {
    const { svc, loads, refs } = setup();
    const f = load();
    const ug = load({ freightId: 'frt-2', code: 'FRT-2', pickupCountry: 'KE', destCountry: 'UG' });
    loads.set('frt-1', f);
    loads.set('frt-2', ug);
    // Any other border: its own declared step, dated before it was appointed here or not — and the load still at its pickup.
    svc.appoint(ug, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    svc.recordStep(ug, 'agent-ke', 'export', { key: 'declared', reference: 'KE-E-9', at: '2026-12-11T15:00:00.000Z' }, 'Otieno', NOW);
    expect(ug.pickedUpAt).toBeUndefined();
    expect(svc.end(ug, { side: 'export' }, 'W', NOW + 1).declaredAt).toBe('2026-12-11T15:00:00.000Z');
    // At Moyale: a number on the manifest from before this appointment is not its declaration; one written after it is.
    refs.set('frt-1', { exportEntry: { number: 'E-OLD', by: 'O', at: '2026-12-12T08:00:00.000Z' } });
    svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW);
    expect(svc.end(f, { side: 'export' }, 'W', NOW + 2).declaredAt).toBeUndefined();
    svc.appoint(f, 'shipper-1', { side: 'export', agentEntityId: 'agent-ke' }, 'W', undefined, NOW + 3);
    refs.set('frt-1', { exportEntry: { number: 'E-NEW', by: 'O', at: '2026-12-12T09:30:00.000Z' } });
    svc.end(f, { side: 'export' }, 'W', NOW + 4);
    expect(svc.endedAppointmentsOf('agent-ke').map((a) => [a.border, a.cleared])).toEqual([
      ['KE–UG', true],
      ['Moyale', false],
      ['Moyale', true],
    ]);
  });
});
