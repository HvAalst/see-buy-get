import type { HubDown } from './hub-down.types';
import type { Agent, Mdp } from './pudo.types';
import { hubDownShown, hubShown, shopShown } from './site-shown';

/*
 * 2026-12-08 — A SHOP'S AND A HUB'S RECORD AS THE PLACE ITSELF READS IT (the staff-names sweep): what was decided, when and why,
 * never who of SeeBuyGet staff did it; a hub's own word keeps the name of whoever at the hub said it; the record itself untouched.
 */
describe('a shop’s and a hub’s record as the place reads it', () => {
  const AT = '2026-12-08T10:00:00.000Z';

  describe('a shop', () => {
    const STAFF = ['Staff Rejected', 'Staff Licence', 'Staff Renewal'];
    const record = (): Agent =>
      ({
        agentId: 'ag_1',
        did: 'did:glos:shop-shown',
        shopName: 'Shown Shop',
        status: 'DRAFT',
        kycRejection: { reason: 'The licence photo is cut off', at: AT, by: 'Staff Rejected' },
        licence: { expiresAt: '2099-01-01', copyRef: 'med_l', recordedBy: 'Staff Licence', recordedAt: AT },
        licenceRenewal: { copyRef: 'med_r', expiresAt: '2100-01-01', sentAt: AT },
        licenceRenewalRefusal: { reason: 'Blurred', at: AT, by: 'Staff Renewal' },
        createdAt: AT,
      }) as unknown as Agent;

    it('names nobody of SeeBuyGet staff, and keeps what was decided, when and why', () => {
      const shown = shopShown(record());
      const text = JSON.stringify(shown);
      for (const name of STAFF) expect(text).not.toContain(name);
      expect(shown).toMatchObject({
        did: 'did:glos:shop-shown',
        shopName: 'Shown Shop',
        kycRejection: { reason: 'The licence photo is cut off', at: AT },
        licence: { expiresAt: '2099-01-01', copyRef: 'med_l', recordedAt: AT },
        licenceRenewal: { copyRef: 'med_r', expiresAt: '2100-01-01', sentAt: AT },
        licenceRenewalRefusal: { reason: 'Blurred', at: AT },
      });
    });

    it('changes nothing in the record, and adds nothing that was not there', () => {
      const a = record();
      const before = JSON.stringify(a);
      shopShown(a);
      expect(JSON.stringify(a)).toBe(before);
      for (const name of STAFF) expect(before).toContain(name);
      const bare = { agentId: 'ag_2', did: 'did:glos:bare', shopName: 'Bare', status: 'ACTIVE', createdAt: AT } as unknown as Agent;
      expect(shopShown(bare)).toEqual(bare);
    });
  });

  describe('a hub', () => {
    const STAFF = ['Staff Approved', 'Staff Refused Papers', 'Staff Refused Fees', 'Staff Down', 'Staff Collect'];
    const down = (over: Partial<HubDown> = {}): HubDown => ({ since: AT, until: '2026-12-10T10:00:00.000Z', reason: 'power', by: 'Staff Down', byRole: 'staff', ...over });
    const record = (over: Partial<Mdp> = {}): Mdp =>
      ({
        mdpId: 'mdp_1',
        did: 'did:glos:hub-shown',
        name: 'Shown Hub',
        zones: ['Z1'],
        pricePerParcel: 30,
        createdAt: AT,
        vetting: { state: 'approved', approvedAt: AT, approvedBy: 'Staff Approved', refusal: { reason: 'The licence is not readable', at: AT, by: 'Staff Refused Papers' } },
        feeRefused: { by: 'Staff Refused Fees', reason: 'Above the ceiling', at: AT },
        down: down({ collectable: { since: AT, by: 'Staff Collect', byRole: 'staff' } }),
        ...over,
      }) as unknown as Mdp;

    it('names nobody of SeeBuyGet staff, and keeps what was decided, when and why — and whose side said it is down', () => {
      const shown = hubShown(record());
      const text = JSON.stringify(shown);
      for (const name of STAFF) expect(text).not.toContain(name);
      expect(shown).toMatchObject({
        mdpId: 'mdp_1',
        name: 'Shown Hub',
        vetting: { state: 'approved', approvedAt: AT, refusal: { reason: 'The licence is not readable', at: AT } },
        feeRefused: { reason: 'Above the ceiling', at: AT },
        down: { since: AT, reason: 'power', byRole: 'staff', collectable: { since: AT, byRole: 'staff' } },
      });
    });

    it('keeps the name of whoever at the hub said it is down, or that its bags may be collected', () => {
      const own = down({ by: 'Hub Person', byRole: 'hub', collectable: { since: AT, by: 'Hub Collector', byRole: 'hub' } });
      expect(hubDownShown(own)).toEqual(own);
      expect(hubShown(record({ down: own })).down).toEqual(own);
      // Said down by the hub, its bags made collectable by staff: the hub's name stays, staff's goes.
      const mixed = hubDownShown(down({ by: 'Hub Person', byRole: 'hub', collectable: { since: AT, by: 'Staff Collect', byRole: 'staff' } }));
      expect(mixed).toMatchObject({ by: 'Hub Person', collectable: { since: AT, byRole: 'staff' } });
      expect(JSON.stringify(mixed)).not.toContain('Staff Collect');
    });

    it('a side it cannot tell hides the name', () => {
      const unmarked = { ...down(), byRole: undefined, collectable: { since: AT, by: 'Somebody', byRole: undefined } } as unknown as HubDown;
      expect(JSON.stringify(hubDownShown(unmarked))).not.toMatch(/Staff Down|Somebody/);
      expect(hubDownShown(undefined)).toBeUndefined();
    });

    it('changes nothing in the record, and adds nothing that was not there', () => {
      const m = record();
      const before = JSON.stringify(m);
      hubShown(m);
      expect(JSON.stringify(m)).toBe(before);
      for (const name of STAFF) expect(before).toContain(name);
      const bare = { mdpId: 'mdp_2', did: 'did:glos:bare', name: 'Bare', zones: [], pricePerParcel: 1, createdAt: AT } as unknown as Mdp;
      expect(hubShown(bare)).toEqual(bare);
      expect(Object.keys(hubDownShown(down())!).sort()).toEqual(Object.keys(down()).filter((k) => k !== 'by').sort());
    });
  });
});
