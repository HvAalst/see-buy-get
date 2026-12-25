import { DidService } from '../../foundation/did/did.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { FleetManagerService } from './fleet-manager.service';
import { GlosError } from '../../foundation/http/glos-error';
import { MediaService } from './media.service';
import type { EventBus } from '../../foundation/events/event-bus.service';
import type { FleetManager } from './fleet.types';
import type { Geocoder } from './geocoder';
import type { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import type { LedgerService } from '../../foundation/ledger/ledger.service';
import type { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import type { PresenceService } from '../../foundation/presence/presence.service';

/*
 * 2026-12-25 — A SIGN-UP LEFT WITHOUT ITS PAPERS IS REMOVED, AND A COMPANY'S NUMBERS ARE READ FROM THE RECORDS.
 *
 * Two things the reminders (fleet-papers-due.spec.ts) lean on. One: removing is for a fleet that signed ITSELF up, whose
 * papers are with the fleet, and that never worked — nothing else, whoever asks. Two: "this company is already here" is read
 * from the records themselves. It used to be kept in memory beside them and was empty after every restart, so a company could
 * be registered twice; and a sign-up removed must free its numbers, which a list kept beside the records would not.
 */
describe('a fleet’s sign-up removed, and the numbers a company is known by', () => {
  const build = () => {
    const dids = new DidService({ anchor: () => 'anchor' } as unknown as LedgerService, { publish: async () => undefined } as unknown as EventBus);
    const entities = new EntityService(dids);
    entities.seed();
    const held = new Set<string>();
    const forgotten: Array<{ vaultRef: string; purpose: string }> = [];
    const vault = {
      store: () => {
        const vaultRef = `vault_${Math.random().toString(16).slice(2)}`;
        held.add(vaultRef);
        return { vaultRef };
      },
      exists: (ref: string) => held.has(ref),
      forget: (ref: string, access: { purpose: string }) => {
        held.delete(ref);
        forgotten.push({ vaultRef: ref, purpose: access.purpose });
      },
    } as unknown as IdentityVault;
    const profiles: Array<Record<string, unknown>> = [];
    const core = { upsert: (p: Record<string, unknown>) => void profiles.push(p) } as unknown as OperationalStore;
    const bus = { publish: async () => undefined } as unknown as EventBus;
    const presence = { can: () => true, require: () => undefined, requireTester: () => undefined, closedTo: () => false, testing: () => false, isTester: () => false } as unknown as PresenceService;
    const geocoder = { geocode: () => ({ location: { lat: -1.28, lng: 36.82 } }) } as unknown as Geocoder;
    const make = () => new FleetManagerService(dids, vault, core, bus, entities, presence, geocoder, new MediaService());
    const managers = make();
    let n = 0;
    const input = (numbers: { reg?: string; tax?: string; lic?: string } = {}) => {
      n += 1;
      return {
        companyName: `Kilima ${n} Logistics`,
        jurisdiction: 'KE',
        contactPhone: `+2547110003${String(n).padStart(2, '0')}`,
        contactEmail: `office${n}@kilima.example`,
        ownerFullName: 'Kilima Owner',
        ownerNationalId: `KE-ID-${n}`,
        depotAddress: 'Enterprise Road depot, Nairobi',
        requirements: { businessRegistrationNo: numbers.reg ?? `BR-${n}`, transportOperatorLicence: numbers.lic ?? `TOL-${n}`, taxId: numbers.tax ?? `TAX-${n}` },
      };
    };
    return { managers, make, input, dids, held, forgotten, profiles };
  };
  const code = (act: () => unknown): string => {
    try {
      act();
    } catch (e) {
      return (e as GlosError).code;
    }
    return 'nothing refused it';
  };
  const PAPERS = { businessRegCertRef: 'med_reg', operatorLicenceRef: 'med_lic', ownerIdRef: 'med_id', proofOfAddressRef: 'med_addr' };
  const recordsOf = (s: FleetManagerService) => (s as unknown as { managers: Map<string, FleetManager> }).managers;

  it('one registration, tax and licence number across the network — whatever the capitals and the spaces around it', () => {
    const { managers, input } = build();
    managers.register(input({ reg: 'BR-77', tax: 'TAX-77', lic: 'TOL-77' }), { signedUp: true });
    expect(code(() => managers.register(input({ reg: ' br-77 ' })))).toBe('DUPLICATE');
    expect(code(() => managers.register(input({ tax: 'tax-77' })))).toBe('DUPLICATE');
    expect(code(() => managers.register(input({ lic: 'TOL-77' })))).toBe('DUPLICATE');
    // A refused one wrote nothing: its own numbers are still free.
    expect(managers.list().length).toBe(1);
    expect(managers.register(input({ reg: 'BR-78', tax: 'TAX-78', lic: 'TOL-78' })).status).toBe('DRAFT');
  });

  it('holds after a restart: a service started over the same records refuses the same company', () => {
    const { managers, make, input } = build();
    const first = managers.register(input({ reg: 'BR-90', tax: 'TAX-90', lic: 'TOL-90' }), { signedUp: true });
    // A restart: a new service, the records read back, nothing else carried over.
    const restarted = make();
    recordsOf(restarted).set(first.did, { ...first });
    expect(code(() => restarted.register(input({ reg: 'BR-90' })))).toBe('DUPLICATE');
    expect(code(() => restarted.register(input({ tax: 'TAX-90' })))).toBe('DUPLICATE');
    expect(code(() => restarted.register(input({ lic: 'TOL-90' })))).toBe('DUPLICATE');
    expect(restarted.list().length).toBe(1);
  });

  it('a sign-up without papers is removed whole: the record, the owner’s details, what its identifier may do — and its numbers are free', () => {
    const { managers, input, dids, held, forgotten, profiles } = build();
    const typed = input({ reg: 'BR-55', tax: 'TAX-55', lic: 'TOL-55' });
    const m = managers.register(typed, { signedUp: true });
    expect(held.has(m.vaultRef)).toBe(true);

    expect(managers.releaseSignup(m.did)).toEqual({ company: typed.companyName, jurisdiction: 'KE' });
    expect(managers.list()).toEqual([]);
    expect(code(() => managers.get(m.did))).toBe('NOT_FOUND');
    // The owner's name, ID number and phone left the vault, with why; the identifier proves nobody's and may do nothing.
    expect(forgotten).toEqual([{ vaultRef: m.vaultRef, purpose: 'signup-not-finished' }]);
    expect(held.size).toBe(0);
    expect(profiles[profiles.length - 1]).toEqual({ did: m.did, tier: 2, status: 'suspended', capabilities: [] });
    expect(dids.isController(m.did, `closed:${m.did}`)).toBe(true);
    // A second time there is nothing to remove, and nothing is said.
    expect(managers.releaseSignup(m.did)).toBeUndefined();
    expect(forgotten.length).toBe(1);
    // The same company signs up again with the same numbers.
    const again = managers.register({ ...typed }, { signedUp: true });
    expect([again.status, again.did === m.did]).toEqual(['DRAFT', false]);
  });

  it('nothing else is ever removed: a fleet staff registered, one whose papers are with us, one approved, one that works', () => {
    const { managers, input, forgotten } = build();
    const byStaff = managers.register(input());
    const papersIn = managers.register(input(), { signedUp: true });
    managers.submitKyc(papersIn.did, PAPERS);
    const approved = managers.register(input(), { signedUp: true });
    managers.submitKyc(approved.did, PAPERS);
    managers.decideKyc(approved.did, true, 'Amina Otieno');
    const working = managers.register(input(), { signedUp: true });
    managers.submitKyc(working.did, PAPERS);
    managers.decideKyc(working.did, true, 'Amina Otieno');
    managers.recordBond(working.did);
    // A record that somehow reads as waiting but once had its bond or a code is a fleet that worked: left alone too.
    const onceWorked = managers.register(input(), { signedUp: true });
    recordsOf(managers).set(onceWorked.did, { ...managers.get(onceWorked.did), loginCode: 'FM-0A1B2C' });

    for (const m of [byStaff, papersIn, approved, working, onceWorked]) expect([m.companyName, managers.releaseSignup(m.did)]).toEqual([m.companyName, undefined]);
    expect(managers.releaseSignup('did:glos:nobody')).toBeUndefined();
    expect(managers.list().length).toBe(5);
    expect(forgotten).toEqual([]);

    // Papers that came back put it with the fleet again: that one may go.
    managers.decideKyc(papersIn.did, false, 'Amina Otieno', 'The licence in the photo ran out in March.');
    expect(managers.get(papersIn.did).status).toBe('DRAFT');
    expect(managers.releaseSignup(papersIn.did)).toMatchObject({ company: papersIn.companyName });
    expect(managers.list().length).toBe(4);
  });
});
