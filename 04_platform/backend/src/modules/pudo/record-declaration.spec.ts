import { AgentService } from './agent.service';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import { RecordDeclarationService } from './record-declaration.service';
import type { Agent } from './pudo.types';

/*
 * 2026-12-16 — A COUNTRY TURNS THE CRIMINAL RECORD ON AFTER PEOPLE WERE LET IN (E5). Re-screening practice: those already working are
 * asked, and listed for vetting staff, never stopped by the change itself; and nothing is kept where the law asks nothing.
 */
const NOW = Date.parse('2026-12-16T09:00:00Z');
let seq = 0;
function shopIn(svc: AgentService, over: Partial<Agent> = {}): Agent {
  seq += 1;
  const a = {
    agentId: `agt_${seq}`,
    did: `did:glos:rec${seq}`,
    shopName: `Duka ${seq}`,
    zone: 'Nairobi',
    country: 'KE',
    openState: 'open',
    requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1' },
    status: 'ACTIVE',
    createdAt: new Date(NOW).toISOString(),
    ...over,
  } as Agent;
  (svc as unknown as { agents: { set(k: string, v: Agent): void } }).agents.set(a.did, a);
  return a;
}
const agentService = () => new AgentService(...(Array.from({ length: 10 }, () => ({})) as unknown as ConstructorParameters<typeof AgentService>));

function setUp() {
  const agents = agentService();
  const hubs = [{ mdpId: 'mdp_1', did: 'did:glos:hub1', name: 'Sort One', country: 'KE' }];
  const mdps = {
    list: () => hubs,
    recordMissing: (m: { recordAskedAt?: string; declared?: boolean }) => !m.declared,
    countryOf: (m: { country: string }) => m.country,
    noteRecordAsked: (id: string, now: number) => Object.assign(hubs.find((h) => h.mdpId === id)!, { recordAskedAt: new Date(now).toISOString() }),
    require: (id: string) => hubs.find((h) => h.mdpId === id)!,
  };
  const drivers = { list: () => [{ did: 'did:glos:drv1', displayName: 'Baraka' }], recordMissing: () => true, homeCountryOf: () => 'KE' };
  const bell: Array<{ to: string; kind: string; title: string; body: string; link?: string }> = [];
  const notifications = { notify: async (to: string, n: { kind: string; title: string; body: string; link?: string }) => (bell.push({ to, kind: n.kind, title: n.title, body: n.body, link: n.link }), {}) };
  const svc = new RecordDeclarationService(agents, mdps as never, drivers as never, notifications as never);
  return { agents, svc, bell };
}

describe('a declaration missing (E5)', () => {
  afterEach(() => useCountryRuleBook(undefined));

  it('where the law asks nothing, nobody is listed, asked or let declare — and nothing is kept', () => {
    useCountryRuleBook(ruleBookOf({}));
    const { agents, svc, bell } = setUp();
    const shop = shopIn(agents);
    expect(svc.missing().filter((r) => r.kind === 'shop')).toEqual([]);
    expect(svc.shopMissing(shop.did)).toBe(false);
    expect(() => agents.declareRecord(shop.did, NOW)).toThrow(/asks no criminal record/);
    expect(agents.get(shop.did).recordDeclaredAt).toBeUndefined();
    expect(agents.get(shop.did).requirements?.criminalRecordClear).toBeUndefined();
    svc.ask(NOW);
    expect(bell.filter((b) => b.to === shop.did)).toEqual([]);
  });

  it('turned on: a shop let in before is listed and asked once on its bell, the notice opening its home; it keeps working', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop', 'hub', 'driver'] } } as never }));
    const { agents, svc, bell } = setUp();
    const shop = shopIn(agents, { shopName: 'Amani Duka' });
    const clean = shopIn(agents, { requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL', criminalRecordClear: true } });
    const draft = shopIn(agents, { status: 'DRAFT' });
    const rows = svc.missing();
    expect(rows.map((r) => [r.kind, r.id])).toEqual([['shop', shop.did], ['hub', 'mdp_1'], ['driver', 'did:glos:drv1']]);
    expect(rows.map((r) => r.id)).not.toContain(clean.did);
    expect(rows.map((r) => r.id)).not.toContain(draft.did);
    expect(svc.shopMissing(shop.did)).toBe(true);
    expect(svc.ask(NOW)).toBe(2);
    expect(bell.map((b) => [b.to, b.kind, b.link])).toEqual([
      [shop.did, 'record_declaration', '/?go=home'],
      ['did:glos:hub1', 'record_declaration', '/?go=home'],
    ]);
    expect(bell[0].title).toBe('Your declaration of a clean criminal record');
    expect(svc.ask(NOW + 3_600_000)).toBe(0);
    expect(svc.missing()[0]).toMatchObject({ kind: 'shop', askedAt: new Date(NOW).toISOString() });
    // Never stopped by it.
    expect(agents.get(shop.did).status).toBe('ACTIVE');
    // Declared: off the list, kept with when.
    agents.declareRecord(shop.did, NOW + 1000);
    expect(svc.shopMissing(shop.did)).toBe(false);
    expect(agents.get(shop.did).recordDeclaredAt).toBe(new Date(NOW + 1000).toISOString());
    expect(svc.missing().map((r) => r.id)).not.toContain(shop.did);
  });

  it('a hub’s own counter is the hub’s: never asked as a shop', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'] } } as never }));
    const { agents, svc } = setUp();
    const counter = shopIn(agents, { hubCounterOf: 'mdp_1' } as Partial<Agent>);
    expect(svc.shopMissing(counter.did)).toBe(false);
    expect(() => agents.declareRecord(counter.did, NOW)).toThrow();
  });
});
