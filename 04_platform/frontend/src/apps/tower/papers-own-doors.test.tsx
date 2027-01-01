// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { useKeptStore } from '../../shared/ui';
import { RiderIdRowView } from './screens/QueuesScreen';
import type { RiderIdRow } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-14 — EACH PICTURE STAFF DECIDE ON, THROUGH ITS OWN RECORD'S DOOR (least privilege). The general media door opened only to
 * staff who work in every country: a vetter of one country saw every hub's, driver's and rider's papers as missing. Now a hub's
 * papers come through the hub's door, a driver's and a rider's through the driver's — doors staff who check papers in the record's
 * country pass — and the general media door is never asked for them. 2027-01-01 — a joining shop's, hub's and driver's photos stand in the
 * steps and not on the row any more: the same is held there (join-steps-taps.test.tsx).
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
    const driverPaperBlob = vi.fn(async (_did: string, _id: string, _variant?: string) => png());
    const mediaBlob = vi.fn(async () => ({ data: null, error: { status: 404 } }));
    const actions = { client: () => ({ api: { driverPaperBlob, mediaBlob } }) } as unknown as TowerActions;
    return { actions, driverPaperBlob, mediaBlob };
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

  it('a rider’s photo of their ID comes through the driver’s door', async () => {
    const { actions, driverPaperBlob, mediaBlob } = withClient();
    const row: RiderIdRow = { did: 'did:glos:rider', displayName: 'Amos', country: 'KE', createdAt: '2026-12-14T08:00:00.000Z', idCheck: { photoRef: 'med_card', sentAt: '2026-12-14T08:00:00.000Z' } };
    await act(async () => render(<Table>{(kept) => <RiderIdRowView row={row} state={tower} actions={actions} kept={kept} />}</Table>, host));
    await settle();
    expect(driverPaperBlob.mock.calls).toEqual([['did:glos:rider', 'med_card', 'thumb']]);
    expect(mediaBlob).not.toHaveBeenCalled();
  });
});
