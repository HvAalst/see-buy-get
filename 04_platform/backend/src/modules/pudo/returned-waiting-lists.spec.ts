import { ParcelService, waitsForLoad } from './parcel.service';
import type { Parcel } from './pudo.types';

/*
 * 2026-12-09 — THE PARCELS SET ASIDE AT A HUB FOR THEIR LOAD, KEPT IN A LIST (the weaknesses of 12-09, w-stop 4). Before, a hub's
 * list of boxes waiting for the driver of the load that takes them home (CallOffService.handoversAt, read by its "Needs attention"
 * on every sweep) read every parcel ever returned at that hub. Held to here: after every act that enters or leaves that state —
 * set aside for a load, handed to the load's driver, handed home, sent to a shop instead — the list gives exactly what reading
 * every parcel gives, hub by hub.
 */
describe('the parcels set aside at a hub for their load, kept in a list (w-stop 4)', () => {
  const HUB = 'MDP-A';
  const OTHER = 'MDP-B';
  let parcels: ParcelService;
  let map: { set(id: string, p: Parcel): void };
  const at = () => new Date().toISOString();

  beforeEach(() => {
    const stub = {} as never;
    // Only what setting aside and handing on touch: the ledger's anchor for each step, the media's anchor at its end.
    const ledger = { anchor: () => ({ txId: 'tx-1' }) } as never;
    const media = { anchorParcelTerminal: () => undefined } as never;
    parcels = new ParcelService(stub, stub, stub, stub, stub, stub, ledger, stub, stub, stub, media, stub, stub, stub);
    map = (parcels as unknown as { parcels: { set(id: string, p: Parcel): void } }).parcels;
  });

  /** A parcel standing on a hub's floor, held by the hub. */
  const onFloor = (id: string, hub: string): Parcel => {
    const p = { parcelId: id, status: 'At_MDP', atMdpId: hub, scans: [], custody: [{ holderKind: 'hub', holderId: hub, from: at() }] } as unknown as Parcel;
    map.set(id, p);
    return p;
  };

  /** The rule read from every parcel: what handoversAt kept before, and what it keeps now. */
  const full = (hub: string) => parcels.list({}).filter((p) => p.atMdpId === hub && waitsForLoad(p));

  const same = () => {
    for (const hub of [HUB, OTHER, 'MDP-NONE']) expect(parcels.waitingForLoad(hub).map((p) => p.parcelId)).toEqual(full(hub).map((p) => p.parcelId));
  };

  it('stays what a full read gives: set aside, handed to the load’s driver, handed home, sent to a shop instead', () => {
    onFloor('P1', HUB);
    onFloor('P2', HUB);
    onFloor('P3', OTHER);
    onFloor('P4', HUB); // stays on the floor: never set aside
    same();
    expect(parcels.waitingForLoad(HUB)).toEqual([]);

    parcels.closeAsGoingHome('P1', { freightId: 'F1', code: 'FRT-1' }, 'Hub A', 'Store', undefined);
    parcels.closeAsGoingHome('P2', { freightId: 'F2', code: 'FRT-2' }, 'Hub A', 'Store', 'Buyer cancelled');
    parcels.closeAsGoingHome('P3', { freightId: 'F3', code: 'FRT-3' }, 'Hub B', 'Store', undefined);
    same();
    expect(parcels.waitingForLoad(HUB).map((p) => p.parcelId)).toEqual(['P1', 'P2']);
    expect(parcels.waitingForLoad(OTHER).map((p) => p.parcelId)).toEqual(['P3']);

    // Handed to the load's driver at the hub: no longer waiting there.
    parcels.handOnHome('P1', { kind: 'driver', id: 'did:driver:1' }, 'handed over', at());
    same();
    expect(parcels.waitingForLoad(HUB).map((p) => p.parcelId)).toEqual(['P2']);

    // The driver brings it home: still not waiting at the hub.
    parcels.handOnHome('P1', { kind: 'sender', id: 'ven_1' }, 'back at the door', at());
    same();

    // A person's goods handed at their own door.
    parcels.handOnHome('P3', { kind: 'driver', id: 'did:driver:2' }, 'handed over', at());
    parcels.handOnHome('P3', { kind: 'receiver', id: 'hash' }, 'at the door', at());
    same();
    expect(parcels.waitingForLoad(OTHER)).toEqual([]);

    // Sent to a shop instead: its load withdrawn, it points at none (as rerouteGoingHome writes it).
    const p2 = parcels.get('P2');
    map.set('P2', { ...p2, returnLoad: undefined });
    same();
    expect(parcels.waitingForLoad(HUB)).toEqual([]);
  });

  it('a parcel returned with no load (turned round to a shop) is never listed as waiting for one', () => {
    const p = onFloor('P9', HUB);
    map.set('P9', { ...p, status: 'Returned' });
    same();
    expect(parcels.waitingForLoad(HUB)).toEqual([]);
  });
});
