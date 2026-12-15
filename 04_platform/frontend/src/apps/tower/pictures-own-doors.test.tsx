// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { useKeptStore } from '../../shared/ui';
import { HeldRow, type HoldRow } from './screens/HeldPayPanel';
import { Accounts } from './screens/HazardsScreen';
import { Gs1DisputesPanel } from './screens/Gs1DisputesPanel';
import { FieldObservationsPanel } from './screens/FieldObservationsPanel';
import { PaperSection } from './screens/OperatorPapers';
import { ShopLicenceSheet } from './screens/ShopLicences';
import { CourierCover } from './screens/CourierCover';
import { Face, LicenceSection } from './screens/PapersScreen';
import { BadgeTakeOff } from './screens/QueuesScreen';
import { TamperPanel } from './screens/TamperPanel';
import type { CarrierPaperRow, CourierPaperRow, ShopLicenceRow } from './papers';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-15 — THE CONSOLE'S OTHER PICTURES, EACH THROUGH ITS OWN RECORD'S DOOR (staff-pictures.controller.ts). A held payment's photos,
 * a disputed hazard's, a GS1 dispute's licences, an observation's evidence, a fleet's own papers, a shop's licence, a courier's renewed
 * driving licence and policy, a badge photo on the Papers screen and found by its number: each asked of the door of the record it
 * belongs to, and the general media door — open only to staff who work in every country — never asked.
 */
const tower = { busyId: null, catalogue: null, who: { mode: 'operator', name: 'Vera' } } as unknown as TowerState;
const png = async () => ({ data: new Blob(['png'], { type: 'image/png' }) as Blob | null, error: undefined as unknown });

/** A console whose signed-in API answers every door with a picture, and remembers who asked which. */
function aConsole(extra: Record<string, unknown> = {}) {
  const doors: Record<string, ReturnType<typeof vi.fn>> = {};
  const door = (name: string) => (doors[name] ??= vi.fn(async (..._args: unknown[]) => png()));
  const mediaBlob = vi.fn(async () => ({ data: null, error: { status: 404 } }));
  const named: Record<string, unknown> = { mediaBlob, ...extra };
  const api = new Proxy(named, {
    get: (known, key: string) => known[key] ?? (key.endsWith('Blob') ? door(key) : async () => ({ data: null, error: { status: 404 } })),
  });
  const client = { api };
  const actions = new Proxy({ client: () => client } as Record<string, unknown>, {
    get: (known, key: string) => known[key] ?? (async () => ({ items: [] })),
  }) as unknown as TowerActions;
  return { actions, doors, mediaBlob };
}

describe('the console’s pictures, each through its own record’s door', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
  const show = async (node: ComponentChildren) => {
    await act(async () => render(node, host));
    await settle();
  };

  it('a held payment’s photos come through the held load’s door', async () => {
    const { actions, doors, mediaBlob } = aConsole();
    const row = {
      freightId: 'frt_1', code: 'LD-1', description: 'Maize', deliveredAt: '2026-12-14T08:00:00.000Z', heldUntil: '2026-12-15T08:00:00.000Z',
      problem: { kind: 'damaged', description: 'Wet', at: '2026-12-14T09:00:00.000Z', photoRef: 'med_report' },
      pickupPhotoRef: 'med_pick', doorPhotoRef: 'med_door', doorNotes: [], answer: { words: 'It was dry', photoRefs: ['med_answer'], at: '2026-12-14T10:00:00.000Z' },
      reading: { step: 'noted_at_pickup', outcome: 'release', facts: { handedOver: true, notedAtDoor: true, notedAtPickup: true }, words: 'Release' },
      appliesAt: '2026-12-17T09:00:00.000Z',
    } as unknown as HoldRow;
    await show(<HeldRow row={row} state={tower} actions={actions} onChanged={() => undefined} />);
    expect(doors.heldPayPhotoBlob.mock.calls).toEqual([
      ['frt_1', 'med_pick', 'thumb'],
      ['frt_1', 'med_door', 'thumb'],
      ['frt_1', 'med_report', 'thumb'],
      ['frt_1', 'med_answer', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('a disputed hazard’s photos come through the hazard’s door', async () => {
    const { actions, doors, mediaBlob } = aConsole();
    const row = { constraintId: 'rc_1', accounts: [{ stance: 'there', at: '2026-12-14T08:00:00.000Z', photoRef: 'med_there' }, { stance: 'gone', at: '2026-12-14T09:00:00.000Z', photoRef: 'med_gone' }] };
    await show(<Accounts row={row as never} state={tower} actions={actions} />);
    expect(doors.hazardPhotoBlob.mock.calls).toEqual([
      ['rc_1', 'med_there', 'thumb'],
      ['rc_1', 'med_gone', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('a GS1 dispute’s licences come through the dispute’s door while it waits — and are not asked for once decided', async () => {
    const { actions, doors, mediaBlob } = aConsole();
    const row = (state: string) => ({
      disputeId: 'gd_1', companyPrefix: '6161234', extensionDigit: 4, state, openedAt: '2026-12-01T08:00:00.000Z', answerBy: '2026-12-08T08:00:00.000Z', mayDecide: true,
      claimant: { entityId: 'e1', name: 'Genuine Goods', licenceRef: 'med_claim', earlier: ['med_claim_0'] },
      holders: [{ entityId: 'e2', name: 'Acme', licenceRef: 'med_hold' }],
      ...(state === 'decided' ? { decided: { to: 'claimant', reason: 'Licence', proposedBy: 'A', by: 'B', at: '2026-12-10T08:00:00.000Z' } } : {}),
    });
    await show(<Gs1DisputesPanel state={{ ...tower, gs1Disputes: [row('open')] } as unknown as TowerState} actions={actions} />);
    expect(doors.gs1LicenceBlob.mock.calls).toEqual([
      ['gd_1', 'med_claim', 'thumb'],
      ['gd_1', 'med_claim_0', 'thumb'],
      ['gd_1', 'med_hold', 'thumb'],
    ]);
    doors.gs1LicenceBlob.mockClear();
    await show(<Gs1DisputesPanel state={{ ...tower, gs1Disputes: [{ ...row('decided'), disputeId: 'gd_2' }] } as unknown as TowerState} actions={actions} />);
    expect(doors.gs1LicenceBlob).not.toHaveBeenCalled();
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('an observation’s evidence comes through the observation’s door', async () => {
    const items = [{ observationId: 'fob_1', subject: 'Driver’s licence asked', place: 'Namanga', happenedOn: '2026-12-01', byName: 'Amina', country: 'KE', tier: 'evidenced', evidenceMediaId: 'med_ev', recordedAt: '2026-12-02T08:00:00.000Z' }];
    const { actions, doors, mediaBlob } = aConsole({ fieldObservations: async () => ({ data: { items }, error: undefined }) });
    await show(<FieldObservationsPanel actions={actions} isOperator opensEvidence catalogue={[]} />);
    await settle();
    expect(doors.fieldEvidenceBlob.mock.calls).toEqual([['fob_1', 'med_ev', 'thumb']]);
    expect(host.textContent).not.toContain('Only an administrator opens it');
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('staff who are not administrators are told in words that only an administrator opens an observation’s photograph — no empty picture, no door asked', async () => {
    const items = [
      { observationId: 'fob_1', subject: 'Driver’s licence asked', place: 'Namanga', happenedOn: '2026-12-01', byName: 'Amina', country: 'KE', tier: 'evidenced', evidenceMediaId: 'med_ev', recordedAt: '2026-12-02T08:00:00.000Z' },
      { observationId: 'fob_2', subject: 'Nothing asked', place: 'Busia', happenedOn: '2026-12-01', byName: 'Juma', country: 'KE', tier: 'told', recordedAt: '2026-12-02T08:00:00.000Z' },
    ];
    const { actions, doors, mediaBlob } = aConsole({ fieldObservations: async () => ({ data: { items }, error: undefined }) });
    await show(<FieldObservationsPanel actions={actions} isOperator opensEvidence={false} catalogue={[]} />);
    await settle();
    expect(host.textContent?.split('Only an administrator opens it').length).toBe(2);
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).not.toContain('Take the photograph back');
    expect(doors.fieldEvidenceBlob).toBeUndefined();
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('the photographs of goods held for tampering come through the held unit’s door, never the general one', async () => {
    const unit = {
      unitType: 'bag', unitId: 'tote_1', ref: 'BAG-7',
      held: { since: '2026-12-14T08:00:00.000Z', finding: 'wrap_cut', stage: 'hub', exceptionId: 'tmp_2', where: 'at Kisumu hub' },
      exceptions: [
        { exceptionId: 'tmp_2', ssccs: [], finding: 'wrap_cut', stage: 'hub', at: '2026-12-14T08:00:00.000Z', byAs: 'hub', byName: 'Otieno', where: 'at Kisumu hub', photoRefs: ['med_cut'], fingerprint: 'a'.repeat(64) },
        { exceptionId: 'tmp_1', ssccs: [], finding: 'seal_broken', stage: 'counter', at: '2026-12-13T08:00:00.000Z', byAs: 'shop', byName: 'Wanjiru', where: 'at Duka', photoRefs: ['med_seal', 'med_seal_2'], fingerprint: 'b'.repeat(64), release: { at: '2026-12-13T09:00:00.000Z', by: 'Halima', reason: 'Resealed with our tape at the counter' } },
      ],
    };
    const { actions: base, doors, mediaBlob } = aConsole();
    const tamperUnit = vi.fn(async () => unit);
    const actions = new Proxy({} as Record<string, unknown>, { get: (_t, key: string) => (key === 'tamperUnit' ? tamperUnit : (base as unknown as Record<string, unknown>)[key]) }) as unknown as TowerActions;
    await show(<TamperPanel subject="BAG-7" live state={{ ...tower, caseBusy: null } as unknown as TowerState} actions={actions} onReleased={() => undefined} />);
    expect(tamperUnit).toHaveBeenCalledWith('BAG-7');
    expect(doors.tamperPhotoBlob.mock.calls).toEqual([
      ['BAG-7', 'med_cut', 'thumb'],
      ['BAG-7', 'med_seal', 'thumb'],
      ['BAG-7', 'med_seal_2', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('a fleet’s paper sent, and the copy on record, come through the fleet’s door', async () => {
    const { actions, doors, mediaBlob } = aConsole();
    const row = {
      did: 'did:glos:fleet', companyName: 'Uso Haulage', status: 'ACTIVE', papers: [], enforced: [], notOffered: [],
      copies: { carrier_insurance: 'med_policy' }, sent: { operator_licence: { copyRef: 'med_sent', expiresAt: '2031-01-31', sentAt: '2026-12-14T08:00:00.000Z' } }, refused: {},
    } as unknown as CarrierPaperRow;
    await show(
      <>
        <PaperSection row={row} kind="operator_licence" state={tower} actions={actions} />
        <PaperSection row={row} kind="carrier_insurance" state={tower} actions={actions} />
      </>,
    );
    expect(doors.carrierPaperBlob.mock.calls).toEqual([
      ['did:glos:fleet', 'med_sent', 'full'],
      ['did:glos:fleet', 'med_policy', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('a shop’s renewed licence, and the one on record, come through the shop’s door', async () => {
    const { actions, doors, mediaBlob } = aConsole();
    const base = { did: 'did:glos:shop', shopName: 'Duka', zone: 'Z', country: 'KE', status: 'ACTIVE', standing: { state: 'ok', renewalSent: false } };
    await show(<ShopLicenceSheet row={{ ...base, renewal: { copyRef: 'med_renewed', expiresAt: '2100-06-30', sentAt: '2026-12-14T08:00:00.000Z' } } as unknown as ShopLicenceRow} state={tower} actions={actions} />);
    await show(<ShopLicenceSheet row={{ ...base, licence: { expiresAt: '2099-12-31', copyRef: 'med_onrecord', recordedAt: '2026-12-01T08:00:00.000Z' } } as unknown as ShopLicenceRow} state={tower} actions={actions} />);
    expect(doors.shopLicenceBlob.mock.calls).toEqual([
      ['did:glos:shop', 'med_renewed', 'full'],
      ['did:glos:shop', 'med_onrecord', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('a courier’s renewed driving licence, their policy and their face come through their own doors', async () => {
    const { actions, doors, mediaBlob } = aConsole();
    const row = {
      did: 'did:glos:courier', displayName: 'Peer', status: 'ACTIVE', registry: 'heavy', jurisdiction: 'KE', portraitRef: 'med_face', licence: {}, papers: [], offRoad: [], onShift: false, drives: [],
      renewal: { copyRef: 'med_card', expiresAt: '2032-01-31', sentAt: '2026-12-14T08:00:00.000Z' },
      cover: { sent: { copyRef: 'med_policy', expiresAt: '2031-12-31', sentAt: '2026-12-14T08:00:00.000Z' } },
    } as unknown as CourierPaperRow;
    await show(
      <>
        <Face name="Peer" did={row.did} mediaId={row.portraitRef} actions={actions} />
        <LicenceSection row={row} state={tower} actions={actions} />
        <CourierCover row={row} state={tower} actions={actions} />
      </>,
    );
    expect(doors.portraitBlob.mock.calls).toEqual([['did:glos:courier', 'med_face', 'thumb']]);
    expect(doors.licenceRenewalBlob.mock.calls).toEqual([['did:glos:courier', 'med_card', 'full']]);
    expect(doors.courierCoverBlob.mock.calls).toEqual([['did:glos:courier', 'med_policy', 'full']]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('the card a courier was vetted on comes through their papers’ door, never the general one', async () => {
    const { actions, doors, mediaBlob } = aConsole();
    const row = {
      did: 'did:glos:courier', displayName: 'Peer', status: 'KYC_PENDING', registry: 'heavy', licence: { expiresAt: '2031-06-30' }, papers: [], offRoad: [], onShift: false, drives: [],
      documents: { licenceCopyRef: 'med_vetted', submittedAt: '2026-12-14T08:00:00.000Z' },
    } as unknown as CourierPaperRow;
    await show(<LicenceSection row={row} state={tower} actions={actions} />);
    expect(doors.driverPaperBlob.mock.calls).toEqual([['did:glos:courier', 'med_vetted', 'thumb']]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('a badge photo found by its number comes through the driver’s door', async () => {
    const findBadgePhoto = vi.fn(async () => ({ items: [{ did: 'did:glos:driver', displayName: 'Juma', badgeId: 'DRV-1', country: 'KE', portrait: { photoRef: 'med_face', addedAt: '2026-12-01T08:00:00.000Z' } }] }));
    const { actions: base, doors, mediaBlob } = aConsole();
    const actions = new Proxy({} as Record<string, unknown>, { get: (_t, key: string) => (key === 'findBadgePhoto' ? findBadgePhoto : (base as unknown as Record<string, unknown>)[key]) }) as unknown as TowerActions;
    const Kept = () => <BadgeTakeOff state={tower} actions={actions} kept={useKeptStore()} />;
    await show(<Kept />);
    const input = host.querySelector('input') as HTMLInputElement;
    await act(async () => {
      input.value = 'DRV-1';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await settle();
    expect(findBadgePhoto).toHaveBeenCalledWith('DRV-1');
    expect(doors.portraitBlob.mock.calls).toEqual([['did:glos:driver', 'med_face', 'thumb']]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });
});
