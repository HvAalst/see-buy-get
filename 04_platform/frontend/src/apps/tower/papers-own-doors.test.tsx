// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { useKeptStore } from '../../shared/ui';
import { DriverApplicationRow, HubApplicationRow, RiderIdRowView } from './screens/QueuesScreen';
import type { DriverApplication, HubApplication, RiderIdRow } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-14 — EACH PICTURE STAFF DECIDE ON, THROUGH ITS OWN RECORD'S DOOR (least privilege). The general media door opened only to
 * staff who work in every country: a vetter of one country saw every hub's, driver's and rider's papers as missing. Now a hub's
 * papers come through the hub's door, a driver's and a rider's through the driver's — doors staff who check papers in the record's
 * country pass — and the general media door is never asked for them.
 */
const tower = { busyId: null, catalogue: null } as unknown as TowerState;

describe('papers on their rows, each through its own record’s door', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const png = async () => ({ data: new Blob(['png'], { type: 'image/png' }) as Blob | null, error: undefined as unknown });
  const withClient = () => {
    const hubPaperBlob = vi.fn(async (_mdpId: string, _id: string, _variant?: string) => png());
    const driverPaperBlob = vi.fn(async (_did: string, _id: string, _variant?: string) => png());
    const mediaBlob = vi.fn(async () => ({ data: null, error: { status: 404 } }));
    const actions = { client: () => ({ api: { hubPaperBlob, driverPaperBlob, mediaBlob } }) } as unknown as TowerActions;
    return { actions, hubPaperBlob, driverPaperBlob, mediaBlob };
  };
  const Table = ({ children }: { children: (kept: ReturnType<typeof useKeptStore>) => ComponentChildren }) => {
    const kept = useKeptStore();
    return (
      <table>
        <tbody>{children(kept)}</tbody>
      </table>
    );
  };
  const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));

  it('a hub’s licence, ID and premises come through the hub’s door', async () => {
    const { actions, hubPaperBlob, mediaBlob } = withClient();
    const row = {
      mdpId: 'mdp_1',
      did: 'did:glos:hub',
      name: 'Ghala',
      country: 'KE',
      zones: ['Z-A'],
      createdAt: '2026-12-14T08:00:00.000Z',
      locatedBy: 'pin',
      location: { lat: -1.3, lng: 36.9 },
      papers: { idCopyRef: 'med_id', licenceRef: 'med_licence', photoRefs: ['med_front'], submittedAt: '2026-12-14T08:00:00.000Z' },
    } as unknown as HubApplication;
    await act(async () => render(<Table>{(kept) => <HubApplicationRow row={row} state={tower} actions={actions} kept={kept} />}</Table>, host));
    await settle();
    expect(hubPaperBlob.mock.calls).toEqual([
      ['mdp_1', 'med_licence', 'thumb'],
      ['mdp_1', 'med_id', 'thumb'],
      ['mdp_1', 'med_front', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
    expect(host.querySelectorAll('.twr-evidence__shot').length).toBe(3);
  });

  it('a driver’s licence and ID come through the driver’s door', async () => {
    const { actions, driverPaperBlob, mediaBlob } = withClient();
    const row: DriverApplication = { did: 'did:glos:driver', displayName: 'Juma', registry: 'heavy', jurisdiction: 'KE', criminalRecordClear: true, kyc: { idCopyRef: 'med_id', licenceCopyRef: 'med_licence', submittedAt: '2026-12-14T08:00:00.000Z' } };
    await act(async () => render(<Table>{(kept) => <DriverApplicationRow row={row} state={tower} actions={actions} kept={kept} />}</Table>, host));
    await settle();
    expect(driverPaperBlob.mock.calls).toEqual([
      ['did:glos:driver', 'med_licence', 'thumb'],
      ['did:glos:driver', 'med_id', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });

  it('a rider’s photo of their ID comes through the driver’s door', async () => {
    const { actions, driverPaperBlob, mediaBlob } = withClient();
    const row: RiderIdRow = { did: 'did:glos:rider', displayName: 'Amos', country: 'KE', createdAt: '2026-12-14T08:00:00.000Z', idCheck: { photoRef: 'med_card', sentAt: '2026-12-14T08:00:00.000Z' } };
    await act(async () => render(<Table>{(kept) => <RiderIdRowView row={row} state={tower} actions={actions} kept={kept} />}</Table>, host));
    await settle();
    expect(driverPaperBlob.mock.calls).toEqual([['did:glos:rider', 'med_card', 'thumb']]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });
});
