import { SHOP_STAFF_KEY_PREFIX } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import type { AgentService } from './agent.service';
import type { DriverService } from './driver.service';
import type { FleetManagerService } from './fleet-manager.service';
import type { MdpService } from './mdp.service';
import type { PartnerMemberService } from './partner-member.service';
import { SelfBillingController } from './self-billing.controller';
import type { SelfBillingService } from './self-billing.service';
import type { ShopStaffService } from './shop-staff.service';

/*
 * 2026-12-22 — WHO READS THE INVOICES WE MAKE FOR A PARTY (self-billing.controller.ts). The party itself only: a hub by its
 * owner (or a supervisor the owner let read its earnings), a shop by its owner and never a counter person, a courier and a
 * fleet by their own DID, a partner by any of its members. Another party, staff, and a kind that is not one are refused before
 * anything is read.
 */
const as = (a: { did?: string; role?: string; revocationKey?: string }) => a as unknown as IntrospectionResult;

function doors(opts: { readsEarnings?: boolean } = {}) {
  const calls: string[] = [];
  const selfBilling = {
    viewFor: (k: string, id: string, c?: string) => (calls.push(`view:${k}:${id}:${c ?? ''}`), { on: true, invoices: [] }),
    html: (inv: string, k: string, id: string) => (calls.push(`html:${inv}:${k}:${id}`), '<p>'),
    setDetails: (k: string, id: string) => (calls.push(`set:${k}:${id}`), { name: 'x', editable: true, missing: [] }),
  } as unknown as SelfBillingService;
  const mdps = { find: (id: string) => (id === 'mdp_1' ? { mdpId: 'mdp_1', did: 'did:glos:hub', country: 'NL' } : undefined) } as unknown as MdpService;
  const agents = { find: (did: string) => (did === 'did:glos:shop' ? { did, country: 'NL' } : undefined) } as unknown as AgentService;
  const drivers = { find: (did: string) => (did === 'did:glos:courier' ? { did, jurisdiction: 'NL' } : undefined) } as unknown as DriverService;
  const fleets = {
    get: (did: string) => {
      if (did !== 'did:glos:fleet') throw new Error('404');
      return { did, jurisdiction: 'BG' };
    },
  } as unknown as FleetManagerService;
  const people = { readsEarnings: () => opts.readsEarnings ?? true } as unknown as ShopStaffService;
  const members = {
    requireMember: (a: IntrospectionResult) => {
      if (a.did !== 'did:glos:partner-member') throw new Error('not a member');
      return { entity: { entityId: 'ent_partner', jurisdiction: 'BG' } };
    },
  } as unknown as PartnerMemberService;
  return { ctl: new SelfBillingController(selfBilling, mdps, agents, drivers, fleets, people, members), calls };
}

describe('the invoices we make for a party: who may read them', () => {
  it('each party reads its own list and page, in its own country, and a party other than a partner sets its details', () => {
    const { ctl, calls } = doors();
    ctl.view('hub', 'mdp_1', as({ did: 'did:glos:hub', role: 'mdp' }));
    ctl.page('shop', 'did:glos:shop', 'sb_1', as({ did: 'did:glos:shop', role: 'agent' }));
    ctl.view('courier', 'did:glos:courier', as({ did: 'did:glos:courier', role: 'driver' }));
    ctl.view('fleet', 'did:glos:fleet', as({ did: 'did:glos:fleet', role: 'fleet_manager' }));
    ctl.view('partner', 'ent_partner', as({ did: 'did:glos:partner-member', role: 'partner' }));
    ctl.details('courier', 'did:glos:courier', { vatNumber: 'NL1' }, as({ did: 'did:glos:courier', role: 'driver' }));
    expect(calls).toEqual(['view:hub:mdp_1:NL', 'html:sb_1:shop:did:glos:shop', 'view:courier:did:glos:courier:NL', 'view:fleet:did:glos:fleet:BG', 'view:partner:ent_partner:BG', 'set:courier:did:glos:courier']);
  });

  it('another party, staff, a counter person, a hub hand not let read earnings, a kind that is not one: refused, nothing read', () => {
    const { ctl, calls } = doors();
    const refusedWith = (code: string, fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ code }));
    refusedWith('FORBIDDEN', () => ctl.view('courier', 'did:glos:courier', as({ did: 'did:glos:other', role: 'driver' })));
    refusedWith('FORBIDDEN', () => ctl.view('courier', 'did:glos:courier', as({ did: 'did:glos:courier', role: 'operator' })));
    refusedWith('FORBIDDEN', () => ctl.view('hub', 'mdp_1', as({ did: 'did:glos:other-hub', role: 'mdp' })));
    refusedWith('FORBIDDEN', () => ctl.view('fleet', 'did:glos:fleet', as({ did: 'did:glos:fleet', role: 'driver' })));
    refusedWith('FORBIDDEN', () => ctl.view('fleet', 'did:glos:nofleet', as({ did: 'did:glos:nofleet', role: 'fleet_manager' })));
    refusedWith('FORBIDDEN', () => ctl.view('partner', 'ent_other', as({ did: 'did:glos:partner-member', role: 'partner' })));
    refusedWith('FORBIDDEN', () => ctl.view('partner', 'ent_partner', as({ did: 'did:glos:staff', role: 'operator' })));
    refusedWith('FORBIDDEN', () => ctl.page('shop', 'did:glos:shop', 'sb_1', as({ did: 'did:glos:shop', role: 'agent', revocationKey: `${SHOP_STAFF_KEY_PREFIX}m_1` })));
    refusedWith('VALIDATION_FAILED', () => ctl.view('store', 'did:glos:courier', as({ did: 'did:glos:courier', role: 'driver' })));
    expect(() => doors({ readsEarnings: false }).ctl.view('hub', 'mdp_1', as({ did: 'did:glos:hub', role: 'mdp' }))).toThrow(
      expect.objectContaining({ code: 'FORBIDDEN', message: expect.stringContaining('owner') }),
    );
    expect(calls).toEqual([]);
  });
});
