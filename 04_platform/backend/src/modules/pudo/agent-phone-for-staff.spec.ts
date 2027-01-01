import { EventBus } from '../../foundation/events/event-bus.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import type { PiiRecord } from '../../foundation/data-firewall/data-firewall.types';
import { AgentService } from './agent.service';
import type { Agent } from './pudo.types';

/**
 * 2026-12-07 — THE SHOP'S NUMBER FOR ONE MEMBER OF STAFF TO CALL IT (the owner: "Still many weaknesses, fix them as well",
 * W7). The console's call button for a shop where ID numbers wait on staff (PudoController.counterReach) asks
 * AgentService.phoneForStaff; until now only stand-ins of it were tested. Here it runs against the real vault: the number the
 * shop signed up with comes back trimmed, every look leaves a receipt naming who asked and why, and a shop with no number to
 * give answers nothing rather than an empty string or an error.
 */

const STAFF = 'operator:opr_a';
const PURPOSE = 'badge-id-miss-counter';

function setUp() {
  const vault = new IdentityVault(new FieldEncryption(), new EventBus());
  // Only the vault is read on this path; the rest of the shop register is not needed to give a number.
  const agents = new AgentService(
    undefined as never, vault, undefined as never, undefined as never, undefined as never,
    undefined as never, undefined as never, undefined as never, undefined as never, undefined as never,
  );
  const register = (agents as unknown as { agents: { set(did: string, a: Agent): void } }).agents;
  const shop = (did: string, pii?: Record<string, unknown>): string | undefined => {
    // Cast, because one case keeps a number where the phone's text belongs, as an old or hand-made record might.
    const vaultRef = pii ? vault.store({ fullName: 'Shop Owner', ...pii } as unknown as PiiRecord).vaultRef : undefined;
    register.set(did, { did, shopName: `Shop ${did}`, status: 'ACTIVE', ...(vaultRef ? { vaultRef } : {}) } as unknown as Agent);
    return vaultRef;
  };
  const looks = () => vault.getAccessLog();
  return { vault, agents, shop, looks };
}

describe('the shop’s number, for one member of staff to call it (phoneForStaff)', () => {
  it('gives the number the shop signed up with, trimmed, and keeps a receipt naming who asked and why', () => {
    const { agents, shop, looks } = setUp();
    const vaultRef = shop('did:agent:pima', { fullName: 'Pima Owner', phone: '  +254700123456 \n' });

    expect(agents.phoneForStaff('did:agent:pima', STAFF, PURPOSE)).toBe('+254700123456');

    expect(looks()).toHaveLength(1);
    expect(looks()[0]).toEqual(expect.objectContaining({ vaultRef, requesterDid: STAFF, purpose: PURPOSE }));
    expect(typeof looks()[0].at).toBe('string');
    // The receipt says who looked, never what they saw.
    expect(JSON.stringify(looks())).not.toContain('254700123456');
  });

  it('answers nothing for a shop it does not know, one with no record, or one whose record was forgotten, and reads nothing', () => {
    const { vault, agents, shop, looks } = setUp();
    shop('did:agent:bare');
    const gone = shop('did:agent:gone', { phone: '+254700000002' })!;
    vault.forget(gone, { purpose: 'account-closed', requesterDid: 'did:agent:gone' });
    const before = looks().length;

    expect(agents.phoneForStaff('did:agent:nobody', STAFF, PURPOSE)).toBeUndefined();
    expect(agents.phoneForStaff('did:agent:bare', STAFF, PURPOSE)).toBeUndefined();
    expect(agents.phoneForStaff('did:agent:gone', STAFF, PURPOSE)).toBeUndefined();

    // And no call button is offered for any of them (2027-01-01): a pointer to a record that is gone is no number.
    expect(['did:agent:nobody', 'did:agent:bare', 'did:agent:gone'].map((did) => agents.hasPhone(did))).toEqual([false, false, false]);
    shop('did:agent:held', { phone: '+254700000003' });
    expect(agents.hasPhone('did:agent:held')).toBe(true);

    // Nothing was read, so nothing is written against staff's account.
    expect(looks()).toHaveLength(before);
  });

  it('answers nothing for a blank, missing or non-text number, and each look is still recorded', () => {
    const { agents, shop, looks } = setUp();
    shop('did:agent:blank', { phone: '   ' });
    shop('did:agent:none', { fullName: 'No Number' });
    shop('did:agent:digits', { phone: 254700123456 });

    expect(agents.phoneForStaff('did:agent:blank', STAFF, PURPOSE)).toBeUndefined();
    expect(agents.phoneForStaff('did:agent:none', STAFF, PURPOSE)).toBeUndefined();
    expect(agents.phoneForStaff('did:agent:digits', STAFF, PURPOSE)).toBeUndefined();

    // The record was opened each time: a look that found nothing to call is still a look.
    expect(looks()).toHaveLength(3);
    expect(looks().every((l) => l.requesterDid === STAFF && l.purpose === PURPOSE)).toBe(true);
  });

  it('writes the purpose and the requester exactly as the caller gives them, never a fixed one', () => {
    const { agents, shop, looks } = setUp();
    shop('did:agent:pima', { phone: '+254700123456' });

    agents.phoneForStaff('did:agent:pima', 'operator:opr_b', 'another-purpose');
    agents.phoneForStaff('did:agent:pima', STAFF, PURPOSE);

    expect(looks().map((l) => [l.requesterDid, l.purpose])).toEqual([
      ['operator:opr_b', 'another-purpose'],
      [STAFF, PURPOSE],
    ]);
  });
});
