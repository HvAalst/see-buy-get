import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { HubVettingController } from './hub-vetting.controller';
import type { MdpService } from './mdp.service';
import type { MediaService } from './media.service';
import { SbgController } from './pudo.controller';
import type { SelfBillingService } from './self-billing.service';

/*
 * 2026-12-23 — INVOICE DETAILS FIRST, AT THE DOORS (the owner: "we can make it mandatory right? like not being able to continue/start the
 * process of using our paid service"). Held to here: a shop and a hub send no papers, a driver starts no shift and a store pays nothing in
 * before what its invoice must carry is there, and nothing is written first; a driver with goods still in their hands is never held; and
 * somebody else is refused before the details are said at all. What is missing, and where, is self-billing.spec.ts and store-invoice.spec.ts.
 */
const as = (a: { did?: string; role?: string }) => a as unknown as IntrospectionResult;
class Needed extends Error {
  readonly code = 'INVOICE_DETAILS_NEEDED';
}

function aDoor() {
  const did: string[] = [];
  const state = { needed: true, claims: 0, inHands: false };
  const ask = (what: string) => {
    did.push(`asked:${what}`);
    if (state.needed) throw new Needed(what);
  };
  const door = Object.create(SbgController.prototype) as Record<string, unknown>;
  Object.assign(door, {
    selfBilling: { assertDetails: (kind: string, id: string) => ask(`${kind}:${id}`), assertMayStart: (d: string) => ask(`shift:${d}`) },
    storeInvoices: { assertAddress: (id: string) => ask(`store:${id}`), addressNeeded: () => state.needed },
    agents: { get: (d: string) => ({ did: d, status: 'DRAFT' }), submitKyc: (d: string) => (did.push(`papers:${d}`), { did: d }) },
    media: { adopt: () => true },
    shopFor: (s: unknown) => s,
    vendors: { get: (id: string) => ({ vendorId: id, did: 'did:glos:store' }), entityIdOf: () => 'ent_nl' },
    funding: { open: (o: { payerDid: string }) => did.push(`paid:${o.payerDid}`), openFor: () => undefined, list: () => [], payerNeedsPhone: () => false },
    entities: { topUpFeeFor: () => ({}) },
    assertVendorReads: () => undefined,
    assertDriverActs: () => undefined,
    persons: { confirmPin: () => undefined },
    vehicles: { byQr: () => undefined },
    fleet: { assertOnOwnList: () => undefined, assertMayDrive: () => undefined, couple: (d: string) => (did.push(`shift:${d}`), { vehicleId: 'veh_1' }) },
    drivers: { get: (d: string) => ({ did: d, badgeId: 'badge_1' }), noteAppStart: () => undefined },
    dispatch: { claimsFor: () => Array.from({ length: state.claims }) },
    parcels: { inHandsOf: (who: string[]) => state.inHands && who.includes('badge_1') },
  });
  return { door: door as unknown as SbgController, did, state };
}

const PAPERS = { idCopyRef: 'a', tradingLicenceRef: 'b', shopPhotoRefs: ['c'] } as never;

describe('invoice details first, at the doors', () => {
  it('a shop sends no papers before them; then it does', () => {
    const { door, did, state } = aDoor();
    const me = as({ did: 'did:glos:shop', role: 'agent' });
    expect(() => door.submitKyc('did:glos:shop', PAPERS, me)).toThrow('shop:did:glos:shop');
    expect(did).toEqual(['asked:shop:did:glos:shop']);
    // Somebody else is refused before anything is asked.
    expect(() => door.submitKyc('did:glos:shop', PAPERS, as({ did: 'did:glos:other', role: 'agent' }))).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(did).toHaveLength(1);
    state.needed = false;
    door.submitKyc('did:glos:shop', PAPERS, me);
    expect(did).toContain('papers:did:glos:shop');
  });

  it('nor along with its sign-up: papers sent there are left out, so the shop starts at its own door', async () => {
    const { door } = aDoor();
    const made: Array<{ role: string; profile: Record<string, unknown> }> = [];
    Object.assign(door, { accounts: { signup: (d: { role: string; profile: Record<string, unknown> }) => (made.push(d), { did: 'did:glos:new' }) } });
    const papers = { idCopyRef: 'a' };
    await door.signup({ role: 'pudo', phone: '+31612345678', profile: { agent: { shopName: 'Winkel', country: 'NL' }, kyc: papers } } as never);
    await door.signup({ role: 'driver', phone: '+31612345678', profile: { driver: { jurisdiction: 'NL' }, kyc: papers } } as never);
    expect(made.map((m) => m.profile.kyc)).toEqual([undefined, papers]);
    expect(made[0].profile.agent).toEqual({ shopName: 'Winkel', country: 'NL' });
  });

  it('a hub sends no papers before them, and only the hub is told so', () => {
    const asked: string[] = [];
    let needed = true;
    const sent: string[] = [];
    const mdps = {
      require: (id: string) => ({ mdpId: id, did: 'did:glos:hub' }),
      assertCanSend: () => undefined,
      submitPapers: (id: string) => (sent.push(id), { mdpId: id, did: 'did:glos:hub' }),
    } as unknown as MdpService;
    const selfBilling = {
      assertDetails: (kind: string, id: string) => {
        asked.push(`${kind}:${id}`);
        if (needed) throw new Needed(id);
      },
    } as unknown as SelfBillingService;
    const door = new HubVettingController(mdps, { mayAdopt: () => true, adopt: () => undefined } as unknown as MediaService, selfBilling);
    const papers = { idCopyRef: 'a', licenceRef: 'b', photoRefs: ['c'] } as never;
    expect(() => door.send('mdp_1', papers, as({ did: 'did:glos:other', role: 'mdp' }))).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(asked).toEqual([]);
    expect(() => door.send('mdp_1', papers, as({ did: 'did:glos:hub', role: 'mdp' }))).toThrow(Needed);
    expect(asked).toEqual(['hub:mdp_1']);
    expect(sent).toEqual([]);
    needed = false;
    door.send('mdp_1', papers, as({ did: 'did:glos:hub', role: 'mdp' }));
    expect(sent).toEqual(['mdp_1']);
  });

  it('a shift does not start before them, unless goods are still in the driver’s hands', () => {
    const me = { ...as({ did: 'did:glos:driver', role: 'driver' }), personDid: 'did:glos:person' } as IntrospectionResult;
    const start = (w: ReturnType<typeof aDoor>) => w.door.startSession('did:glos:driver', { vehicleId: 'veh_1', pin: '1' } as never, me);
    const w = aDoor();
    expect(() => start(w)).toThrow('shift:did:glos:driver');
    expect(w.did).toEqual(['asked:shift:did:glos:driver']);
    w.state.needed = false;
    start(w);
    expect(w.did).toContain('shift:did:glos:driver');
    // A bag or a load claimed, or a parcel in their hands (by the badge they carry it on): brought in first.
    for (const hands of [{ claims: 1 }, { inHands: true }]) {
      const held = aDoor();
      Object.assign(held.state, hands);
      start(held);
      expect(held.did).toEqual(['shift:did:glos:driver']);
    }
  });

  it('a store pays nothing in before its address, and its money screen says so', () => {
    const { door, did, state } = aDoor();
    const me = as({ did: 'did:glos:store', role: 'vendor' });
    expect(door.vendorFunding('v_1', me)).toMatchObject({ needsAddress: true });
    expect(() => door.topUpVendor('v_1', { amount: 50 } as never, me)).toThrow('store:v_1');
    expect(did).toEqual(['asked:store:v_1']);
    state.needed = false;
    expect(door.vendorFunding('v_1', me)).toMatchObject({ needsAddress: false });
    door.topUpVendor('v_1', { amount: 50 } as never, me);
    expect(did).toContain('paid:v_1');
  });
});
