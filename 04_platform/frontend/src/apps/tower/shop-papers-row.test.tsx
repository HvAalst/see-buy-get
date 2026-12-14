// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { useKeptStore } from '../../shared/ui';
import { ApprovalRowView } from './screens/QueuesScreen';
import { documentsOf, type ApprovalRow } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-14 — A JOINING SHOP'S PAPERS, ON ITS ROW (the owner: "fix weaknesses as recommended"). The row counted three papers and
 * showed one, the licence, and only once "Let them in" was pressed: the owner's ID and the shop's front were never shown, and the ID
 * photo was deleted unseen, while the help told the shop staff see them. Now all three are on the row, as a hub's are, before
 * anybody presses — and they come through the shop's own door (only staff who check papers in its country pass it), never the
 * general media door.
 */
const tower = { busyId: null } as unknown as TowerState;
const SHOP = 'did:glos:papers';
const sent = { tradingLicenceRef: 'med_licence', idCopyRef: 'med_id', shopPhotoRefs: ['med_front'] };

describe('a joining shop’s papers on its row', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const withClient = () => {
    const shopPaperBlob = vi.fn(async (_did: string, _id: string, _variant?: string): Promise<{ data: Blob | null; error: unknown }> => ({ data: new Blob(['png'], { type: 'image/png' }), error: undefined }));
    const mediaBlob = vi.fn(async () => ({ data: null, error: { status: 403 } }));
    const actions = { client: () => ({ api: { shopPaperBlob, mediaBlob } }) } as unknown as TowerActions;
    return { actions, shopPaperBlob, mediaBlob };
  };
  const Row = ({ row, actions }: { row: ApprovalRow; actions: TowerActions }) => {
    const kept = useKeptStore();
    return (
      <table>
        <tbody>
          <ApprovalRowView row={row} state={tower} actions={actions} kept={kept} />
        </tbody>
      </table>
    );
  };

  it('shows the licence, the owner’s ID and the front, in that order, before anybody presses', async () => {
    expect(documentsOf({ did: SHOP, kyc: sent })).toEqual(['med_licence', 'med_id', 'med_front']);
    const { actions, shopPaperBlob, mediaBlob } = withClient();
    await act(async () => render(<Row row={{ did: SHOP, shopName: 'Duka la Karatasi', locatedBy: 'pin', kyc: sent } as ApprovalRow} actions={actions} />, host));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(host.textContent).toContain(t('tower.approvals.nDocs', { n: 3 }));
    expect(host.querySelector('.twr-evidence__head')?.textContent).toBe(t('tower.approvals.whatTheySent'));
    expect(host.querySelectorAll('.twr-evidence__shot').length).toBe(3);
    // Each through the shop's own door, small on the row; the general media door is not asked.
    expect(shopPaperBlob.mock.calls).toEqual([
      [SHOP, 'med_licence', 'thumb'],
      [SHOP, 'med_id', 'thumb'],
      [SHOP, 'med_front', 'thumb'],
    ]);
    expect(mediaBlob).not.toHaveBeenCalled();
    expect(host.querySelectorAll('.twr-evidence__goneline').length).toBe(0);
    // "Let them in" opened: the licence is not drawn twice; the date is asked beside the map and the papers above.
    await tap(withText(host, 'button', t('tower.approvals.approve')) as HTMLButtonElement);
    expect(host.querySelectorAll('.twr-evidence__shot').length).toBe(3);
    expect(host.textContent).toContain(t('tower.approvals.licenceUntil'));
    expect(host.textContent).not.toContain(t('tower.approvals.noLicencePhoto'));
  });

  it('a paper that cannot be produced is said in words; a row with no licence says so where its date would be typed', async () => {
    const { actions, shopPaperBlob } = withClient();
    shopPaperBlob.mockImplementation(async (_did: string, id: string) => (id === 'med_id' ? { data: null, error: { status: 404 } } : { data: new Blob(['png'], { type: 'image/png' }), error: undefined }));
    await act(async () => render(<Row row={{ did: SHOP, shopName: 'Duka la Karatasi', locatedBy: 'pin', kyc: { idCopyRef: 'med_id', shopPhotoRefs: ['med_front'] } } as ApprovalRow} actions={actions} />, host));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(host.querySelectorAll('.twr-evidence__shot').length).toBe(2);
    expect(host.querySelector('.twr-evidence__gap')?.textContent).toContain(t('tower.claims.evidenceMissing', { n: 1, of: 2 }));
    await tap(withText(host, 'button', t('tower.approvals.approve')) as HTMLButtonElement);
    expect(host.textContent).toContain(t('tower.approvals.noLicencePhoto'));
  });

  it('a row with nothing attached says so, rather than an empty strip', async () => {
    const { actions } = withClient();
    await act(async () => render(<Row row={{ did: SHOP, shopName: 'Duka Tupu', locatedBy: 'pin' } as ApprovalRow} actions={actions} />, host));
    expect(host.textContent).toContain(t('tower.approvals.noDocs'));
    expect(host.textContent).toContain(t('tower.hubs.nothingToSee'));
    expect(host.querySelector('.twr-evidence__shot')).toBeNull();
  });
});
