import type { EntityService } from '../../foundation/entity/entity.service';
import { CarriageContractService } from './carriage-contract.service';
import { CARRIER_INVITE_TRIES_PER_HOUR, CARRIER_INVITES_A_DAY, CarrierInviteService } from './carrier-invite.service';
import type { FleetManager } from './fleet.types';

/**
 * 2026-12-28 — A BUSINESS ASKS ITS CARRIER FOR A CONTRACT WITH A LINK, and a fleet's contract read from its own link: who may make one,
 * what whoever opens it reads, who may use it, and who is told what on the way.
 */
describe('an invitation between a business and its carrier', () => {
  const NOW = Date.parse('2026-12-28T09:00:00Z');
  const DAY = 86_400_000;

  const setup = () => {
    const companies: Array<Record<string, unknown>> = ['tiles', 'other'].map((id) => ({ entityId: id, did: `did:biz:${id}`, kind: 'business', name: id === 'tiles' ? 'Kilimani Tiles' : 'Other Goods', jurisdiction: 'KE', business: { verification: { state: 'verified' } } }));
    companies.push({ entityId: 'new', did: 'did:biz:new', kind: 'business', name: 'New Here', jurisdiction: 'KE', business: { verification: { state: 'unverified' } } });
    const fleets: Array<Pick<FleetManager, 'did' | 'companyName' | 'status' | 'jurisdiction'>> = [
      { did: 'did:fleet:kudu', companyName: 'Kudu Haulage', status: 'ACTIVE', jurisdiction: 'TZ' },
      { did: 'did:fleet:eland', companyName: 'Eland Transport Ltd', status: 'KYC_PENDING', jurisdiction: 'KE' },
    ];
    const told: Array<{ to: string; kind: string; title: string; body: string; link: string; data?: Record<string, unknown> }> = [];
    const asked: string[] = [];
    const managers = {
      list: () => fleets,
      assertApproved: (did: string) => {
        if (fleets.find((f) => f.did === did)?.status !== 'ACTIVE') throw new Error('not approved yet');
      },
    } as never;
    const contracts = new CarriageContractService(undefined, managers);
    const svc = new CarrierInviteService(
      { get: (id: string) => companies.find((c) => c.entityId === id), find: (id: string) => companies.find((c) => c.entityId === id) } as unknown as EntityService,
      managers,
      { askedByInvitation: (e: string, f: string) => void asked.push(`${e}:${f}`) } as never,
      contracts,
      { forId: (id: string) => (id === 'tiles' ? { handle: 'kilimanitiles' } : undefined) } as never,
      { notify: async (did: string, n: { kind: string; title: string; body: string; link: string; data?: Record<string, unknown> }) => void told.push({ to: did, ...n }) } as never,
    );
    return { svc, contracts, companies, fleets, told, asked };
  };

  it('is made by a business our staff checked, for one carrier by its name, and is the same link when asked for again', () => {
    const { svc } = setup();
    const made = svc.invite('tiles', '  Eland   Transport ', 'Achieng', NOW);
    expect(made).toMatchObject({ carrierName: 'Eland Transport', state: 'sent', createdBy: 'Achieng', expiresAt: new Date(NOW + 30 * DAY).toISOString() });
    expect(made.code).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
    expect(svc.invite('tiles', 'eland transport', 'Achieng', NOW + 1).inviteId).toBe(made.inviteId);
    expect(svc.mine('tiles', NOW)).toHaveLength(1);
    expect(svc.mine('other', NOW)).toEqual([]);
    expect(() => svc.invite('new', 'Eland', 'Baraka', NOW)).toThrow(/once our staff have checked your business/);
    expect(() => svc.invite('tiles', '  ', 'Achieng', NOW)).toThrow(/name of your carrier/);
    for (let n = 1; n < CARRIER_INVITES_A_DAY; n += 1) svc.invite('tiles', `Carrier ${n}`, 'Achieng', NOW + n);
    expect(() => svc.invite('tiles', 'One more', 'Achieng', NOW + 100)).toThrow(/20 invitations today/);
    expect(svc.invite('tiles', 'One more', 'Achieng', NOW + DAY + 100).state).toBe('sent');
  });

  it('says who asks to whoever opens it, and never who at the business made it', () => {
    const { svc } = setup();
    const { code } = svc.invite('tiles', 'Eland Transport', 'Achieng', NOW);
    // Typed by hand: small letters, no dash, a space too many.
    const read = svc.read(` ${code.toLowerCase().replace('-', ' ')}`, NOW);
    expect(read).toEqual({ kind: 'carrier', state: 'open', from: 'Kilimani Tiles', fromCountry: 'KE', to: 'Eland Transport', until: new Date(NOW + 30 * DAY).toISOString() });
    expect(JSON.stringify(read)).not.toMatch(/Achieng|tiles"|did:/);
    expect(svc.read(code, NOW + 31 * DAY).state).toBe('ended');
    expect(() => svc.read('ABCDE-FGHJK', NOW)).toThrow(/code is not known/);
    expect(() => svc.read('', NOW)).toThrow(/code is not known/);
  });

  it('is used once by a fleet that may work, which is then asked for its contract until it has one', () => {
    const { svc, asked } = setup();
    const { code, inviteId } = svc.invite('tiles', 'Kudu', 'Achieng', NOW);
    expect(svc.use('did:fleet:kudu', code, NOW + 1)).toEqual({ inviteId, entityId: 'tiles', name: 'Kilimani Tiles', country: 'KE', handle: 'kilimanitiles', askedAt: new Date(NOW + 1).toISOString() });
    expect(asked).toEqual(['tiles:did:fleet:kudu']);
    // Tapped again by the same fleet: the same answer. By another: nothing.
    expect(svc.use('did:fleet:kudu', code, NOW + 2).inviteId).toBe(inviteId);
    expect(svc.read(code, NOW + 2).state).toBe('used');
    expect(svc.mine('tiles', NOW + 2)[0]).toMatchObject({ state: 'ready', carrierName: 'Kudu', fleetName: 'Kudu Haulage' });
    expect(svc.forFleet('did:fleet:kudu', NOW + 2).map((a) => a.name)).toEqual(['Kilimani Tiles']);
    expect(() => svc.withdraw('tiles', inviteId, NOW + 2)).toThrow(/Kudu Haulage used this invitation already/);
    svc.recorded('other', 'did:fleet:kudu');
    expect(svc.mine('tiles', NOW + 3)).toHaveLength(1);
    svc.recorded('tiles', 'did:fleet:kudu');
    expect(svc.mine('tiles', NOW + 3)).toEqual([]);
    expect(svc.forFleet('did:fleet:kudu', NOW + 3)).toEqual([]);
  });

  it('is not used by a fleet our staff did not let work, nor found by trying codes', () => {
    const { svc, fleets } = setup();
    const { code } = svc.invite('tiles', 'Eland', 'Achieng', NOW);
    expect(() => svc.use('did:fleet:eland', code, NOW)).toThrow(/not approved/);
    for (let n = 0; n < CARRIER_INVITE_TRIES_PER_HOUR; n += 1) expect(() => svc.use('did:fleet:kudu', `WRNGC-DDDD${n + 2}`, NOW)).toThrow(/code is not known/);
    expect(() => svc.use('did:fleet:kudu', code, NOW + 1)).toThrow(/wait an hour/);
    expect(svc.use('did:fleet:kudu', code, NOW + 3_600_001).name).toBe('Kilimani Tiles');
    expect(fleets).toHaveLength(2);
  });

  it('comes along with a sign-up: the business is told, then again when our staff let the fleet work, and the fleet is asked for its contract', async () => {
    const { svc, fleets, told, asked } = setup();
    const { code } = svc.invite('tiles', 'Eland', 'Achieng', NOW);
    expect(await svc.signedUp('did:fleet:eland', code, NOW + 1)).toBe(true);
    expect(told).toEqual([expect.objectContaining({ to: 'did:biz:tiles', kind: 'carrier_invite_used', title: 'Eland Transport Ltd signed up with your invitation', link: '/?go=contracts' })]);
    expect(asked).toEqual([]);
    const state = () => svc.mine('tiles', NOW + 2)[0].state;
    expect(state()).toBe('checking');
    // 2026-12-29 — and the staff who check it read who waits for it.
    expect(svc.invitersOf('did:fleet:eland')).toEqual([svc.read(code, NOW + 2).from]);
    expect(svc.invitersOf('did:fleet:kudu')).toEqual([]);
    fleets[1].status = 'DRAFT';
    expect(state()).toBe('papers');
    fleets[1].status = 'APPROVED';
    expect(state()).toBe('checking');
    fleets[1].status = 'ACTIVE';
    told.length = 0;
    await svc.fleetMayWork('did:fleet:eland', NOW + 3);
    expect(state()).toBe('ready');
    expect(asked).toEqual(['tiles:did:fleet:eland']);
    expect(told.map((t) => [t.to, t.kind])).toEqual([['did:fleet:eland', 'contract_asked'], ['did:biz:tiles', 'carrier_invite_ready']]);
    // The bell's own act opens the contract form for it, so it carries whose it is.
    expect(told[0]).toMatchObject({ title: 'Kilimani Tiles is waiting for your contract', data: { entityId: 'tiles', name: 'Kilimani Tiles' } });
    // A fleet nobody invited is asked nothing.
    told.length = 0;
    await svc.fleetMayWork('did:fleet:kudu', NOW + 3);
    expect(told).toEqual([]);
  });

  it('never keeps a fleet from signing up: a code that is wrong, over or used is not counted', async () => {
    const { svc, told } = setup();
    const { code } = svc.invite('tiles', 'Eland', 'Achieng', NOW);
    expect(await svc.signedUp('did:fleet:eland', undefined, NOW)).toBe(false);
    expect(await svc.signedUp('did:fleet:eland', 'nonsense', NOW)).toBe(false);
    expect(await svc.signedUp('did:fleet:eland', code, NOW + 31 * DAY)).toBe(false);
    svc.use('did:fleet:kudu', code, NOW + 1);
    expect(await svc.signedUp('did:fleet:eland', code, NOW + 2)).toBe(false);
    expect(told).toEqual([]);
  });

  it('is taken back while nobody used it, free again when its fleet is gone, and deleted when it is over', () => {
    const { svc, fleets, companies } = setup();
    const first = svc.invite('tiles', 'Eland', 'Achieng', NOW);
    expect(() => svc.withdraw('other', first.inviteId, NOW)).toThrow(/no longer there/);
    svc.withdraw('tiles', first.inviteId, NOW);
    expect(() => svc.read(first.code, NOW)).toThrow(/code is not known/);

    const second = svc.invite('tiles', 'Kudu', 'Achieng', NOW);
    svc.use('did:fleet:kudu', second.code, NOW);
    fleets[0].status = 'SUSPENDED';
    expect(svc.mine('tiles', NOW + 1)[0]).toMatchObject({ state: 'sent' });
    expect(svc.mine('tiles', NOW + 1)[0].fleetName).toBeUndefined();
    expect(svc.mine('tiles', NOW + 59 * DAY)[0].state).toBe('ended');
    expect(svc.mine('tiles', NOW + 61 * DAY)).toEqual([]);

    const third = svc.invite('other', 'Eland', 'Baraka', NOW);
    companies.splice(companies.findIndex((c) => c.entityId === 'other'), 1);
    expect(() => svc.read(third.code, NOW)).toThrow(/code is not known/);
  });

  it('reads a fleet’s contract from its link the same way, until it is linked, ended or over', () => {
    const { svc, contracts } = setup();
    const c = contracts.create({ did: 'did:fleet:kudu', name: 'Kudu Haulage' }, { shipperName: 'Kilimani Tiles', reference: 'SEASON-27', startsOn: '2027-01-01' }, 'Juma', NOW);
    const { code } = contracts.issueInvite('did:fleet:kudu', c.contractId, NOW);
    const read = svc.read(code, NOW);
    expect(read).toEqual({ kind: 'contract', state: 'open', from: 'Kudu Haulage', fromCountry: 'TZ', to: 'Kilimani Tiles', until: new Date(NOW + 30 * DAY).toISOString(), reference: 'SEASON-27', startsOn: '2027-01-01' });
    expect(JSON.stringify(read)).not.toMatch(/Juma|did:|ctr_/);
    expect(svc.read(code, NOW + 31 * DAY).state).toBe('ended');
    contracts.link({ entityId: 'tiles', name: 'Kilimani Tiles' }, code, 'Achieng', NOW + 1);
    expect(() => svc.read(code, NOW + 2)).toThrow(/code is not known/);
  });
});
