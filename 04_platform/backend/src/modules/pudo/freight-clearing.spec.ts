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

  const setup = () => {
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
    const svc = new FreightClearingService(entities, dispatch, manifests, licences, conduct, mandates, notifications);
    return { svc, refs, files, told, loads };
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

  it('records a release off the Moyale pair without a manifest, and refuses one on a load delivered', () => {
    const { svc } = setup();
    const ug = load({ freightId: 'frt-2', code: 'FRT-2', pickupCountry: 'KE', destCountry: 'UG' });
    svc.appoint(ug, 'shipper-1', { side: 'import', agentEntityId: 'agent-et' }, 'W', undefined, NOW);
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
});
