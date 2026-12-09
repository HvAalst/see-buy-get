// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { useKeptStore } from '../../shared/ui';
import { PlacedFromAddressLine } from './screens/PlacedFromAddress';
import { AttributePaymentPanel } from './screens/MoneyScreen';
import { ApprovalRowView } from './screens/QueuesScreen';
import { pinFarKm, placedFromAddress, PIN_FAR_KM } from './network';
import type { ApprovalRow } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-09 (w2-shop) — WHERE A SHOP STANDS, AND A PAYMENT TO A STOPPED SHOP, as staff see them.
 *  - A shop put on the network by staff stands where its address places it until it drops its own pin: "Placed from its address",
 *    in words with a tag, on the network row and the vetting row. A shop with no word kept reads as placed from its address.
 *    Approval waits for its own pin: the vetting row holds "Let them in" and says why (a pick-up point goes live on its exact place).
 *  - Crediting a payment to a shop: a shop staff stopped is still offered (a stopped shop still settles what it owes), with the stop
 *    beside its name — the tag and why, never who; a shop we hold no float for says so, from the light list's `noFloat`.
 */
describe('placed from its address', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('is said, tag and meaning, for a shop placed from its address or with no word kept; never for one that dropped its pin', async () => {
    expect(placedFromAddress({ locatedBy: 'address' })).toBe(true);
    expect(placedFromAddress({})).toBe(true);
    expect(placedFromAddress({ locatedBy: 'pin' })).toBe(false);
    await act(async () => render(<PlacedFromAddressLine row={{ locatedBy: 'address' }} />, host));
    expect(host.textContent).toContain(t('tower.network.placedFromAddress'));
    expect(host.textContent).toContain(t('tower.network.placedFromAddressHint'));
    expect(host.querySelector('.ctag')?.textContent).toBe(t('tower.network.placedFromAddress'));
    await act(async () => render(<PlacedFromAddressLine row={{ locatedBy: 'pin' }} />, host));
    expect(host.textContent).toBe('');
  });

  it('approval waits for the shop’s own pin: the control is held, and why is said before staff press it', async () => {
    const Row = ({ row }: { row: ApprovalRow }) => {
      const kept = useKeptStore();
      return (
        <table>
          <tbody>
            <ApprovalRowView row={row} state={{ busyId: null } as unknown as TowerState} actions={{ client: () => null } as unknown as TowerActions} kept={kept} />
          </tbody>
        </table>
      );
    };
    const approve = () => withText(host, 'button', t('tower.approvals.approve')) as HTMLButtonElement | undefined;
    await act(async () => render(<Row row={{ did: 'did:glos:new', shopName: 'Duka Jipya', status: 'KYC_PENDING', locatedBy: 'address' } as ApprovalRow} />, host));
    expect(approve()?.disabled).toBe(true);
    expect(host.textContent).toContain(t('tower.approvals.needsPin'));
    // Refusing is never held by it.
    expect((withText(host, 'button', t('tower.approvals.refuse')) as HTMLButtonElement).disabled).toBe(false);
    // A row with no word of who placed it is read as placed from its address: held as well.
    await act(async () => render(null, host));
    await act(async () => render(<Row row={{ did: 'did:glos:old', shopName: 'Duka la Zamani', status: 'KYC_PENDING' } as ApprovalRow} />, host));
    expect(approve()?.disabled).toBe(true);
    await act(async () => render(null, host));
    await act(async () => render(<Row row={{ did: 'did:glos:pinned', shopName: 'Duka la Pini', status: 'KYC_PENDING', locatedBy: 'pin' } as ApprovalRow} />, host));
    expect(approve()?.disabled).toBe(false);
    expect(host.textContent).not.toContain(t('tower.approvals.needsPin'));
    await tap(approve());
    expect(host.textContent).toContain(t('tower.approvals.licenceUntil'));
  });

  it('the network row and the vetting row both draw this one line', () => {
    const read = (f: string) => readFileSync(join(__dirname, 'screens', f), 'utf8');
    expect(read('NetworkScreen.tsx')).toMatch(/<PlacedFromAddressLine row=\{row\} \/>/);
    expect(read('QueuesScreen.tsx')).toMatch(/<PlacedFromAddressLine row=\{row\} \/>/);
  });
});

/*
 * 2026-12-09 (w6-hub) — ITS OWN PIN, FAR FROM ITS ADDRESS: past about a kilometre, the vetting row and the network row say how far, in
 * words with a tag, so staff ask the shop which is right before letting it in. Advice, never a gate.
 */
describe('a shop’s own pin far from its address', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('is said past about a kilometre, only of a shop that dropped its own pin, and only where both places are known', async () => {
    expect(PIN_FAR_KM).toBe(1);
    expect(pinFarKm({ locatedBy: 'pin', pinFromAddressKm: 3.2 })).toBe(3.2);
    expect(pinFarKm({ locatedBy: 'pin', pinFromAddressKm: 1 })).toBeNull();
    expect(pinFarKm({ locatedBy: 'pin', pinFromAddressKm: 0.4 })).toBeNull();
    expect(pinFarKm({ locatedBy: 'pin' })).toBeNull();
    expect(pinFarKm({ locatedBy: 'address', pinFromAddressKm: 3.2 })).toBeNull();
    await act(async () => render(<PlacedFromAddressLine row={{ locatedBy: 'pin', pinFromAddressKm: 3.2 }} />, host));
    expect(host.querySelector('.ctag')?.textContent).toBe(t('tower.network.pinFar', { km: '3.2' }));
    expect(host.textContent).toContain(t('tower.network.pinFarHint'));
    await act(async () => render(<PlacedFromAddressLine row={{ locatedBy: 'pin', pinFromAddressKm: 0.4 }} />, host));
    expect(host.textContent).toBe('');
  });

  it('holds nothing: "Let them in" goes on as for any shop that dropped its own pin', async () => {
    const Row = ({ row }: { row: ApprovalRow }) => {
      const kept = useKeptStore();
      return (
        <table>
          <tbody>
            <ApprovalRowView row={row} state={{ busyId: null } as unknown as TowerState} actions={{ client: () => null } as unknown as TowerActions} kept={kept} />
          </tbody>
        </table>
      );
    };
    await act(async () => render(<Row row={{ did: 'did:glos:far', shopName: 'Duka la Mbali', locatedBy: 'pin', pinFromAddressKm: 3.2 }} />, host));
    expect(host.textContent).toContain(t('tower.network.pinFar', { km: '3.2' }));
    expect((withText(host, 'button', t('tower.approvals.approve')) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('a payment applied to a shop, picked by name', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('the stopped shop is still offered, its stop said beside its name — tag and why, never who — and a tap applies the payment to it', async () => {
    const applyFunding = vi.fn(async () => undefined);
    const state = {
      funding: [],
      busyId: null,
      agents: [
        { did: 'did:glos:njeri', shopName: 'Duka la Njeri', zone: 'Z-A', status: 'LOCKED', balance: 0, stoppedByStaff: { reason: 'Codes were not checked', at: '2026-12-09T08:00:00.000Z', by: 'Juma Mwangi' } },
        { did: 'did:glos:amani', shopName: 'Amani Store', zone: 'Z-B', status: 'ACTIVE', balance: 4 },
      ],
    } as unknown as TowerState;
    const onClose = vi.fn();
    await act(async () =>
      render(<AttributePaymentPanel payment={{ id: 'pay_1', amount: 20, currency: 'KES', providerRef: 'QX1' }} onClose={onClose} state={state} actions={{ applyFunding } as unknown as TowerActions} />, host),
    );
    const rows = [...document.querySelectorAll('button.crow')];
    const njeri = rows.find((b) => (b.textContent ?? '').includes('Duka la Njeri'));
    const amani = rows.find((b) => (b.textContent ?? '').includes('Amani Store'));
    expect(njeri).toBeDefined();
    expect(njeri?.textContent).toContain(t('tower.siteStop.tag'));
    expect(njeri?.textContent).toContain('Codes were not checked');
    // Even were a name ever sent with it, the pick does not say who stopped the shop.
    expect(njeri?.textContent).not.toContain('Juma Mwangi');
    expect(amani?.textContent).not.toContain(t('tower.siteStop.tag'));
    expect(document.body.textContent).toContain(t('tower.money.in.applyStoppedNote'));
    await tap(njeri);
    expect(applyFunding).toHaveBeenCalledWith('pay_1', 'agent', 'did:glos:njeri');
  });

  it('no stopped shop in the list, no note about one', async () => {
    const state = { funding: [], busyId: null, agents: [{ did: 'did:glos:amani', shopName: 'Amani Store', zone: 'Z-B', status: 'ACTIVE', balance: 4 }] } as unknown as TowerState;
    await act(async () => render(<AttributePaymentPanel payment={{ id: 'pay_1', amount: 20, currency: 'KES' }} onClose={() => undefined} state={state} actions={{ applyFunding: vi.fn() } as unknown as TowerActions} />, host));
    expect(document.body.textContent).not.toContain(t('tower.money.in.applyStoppedNote'));
    expect(document.body.textContent).not.toContain(t('tower.siteStop.tag'));
  });

  it('a shop we hold no float for says so, read off the light list’s noFloat; a shop with a float never', async () => {
    const state = {
      funding: [],
      busyId: null,
      agents: [
        { did: 'did:glos:lu', shopName: 'Épicerie du Coin', zone: 'LU-1', status: 'ACTIVE', noFloat: true },
        { did: 'did:glos:amani', shopName: 'Amani Store', zone: 'Z-B', status: 'ACTIVE' },
      ],
    } as unknown as TowerState;
    await act(async () => render(<AttributePaymentPanel payment={{ id: 'pay_1', amount: 20, currency: 'EUR' }} onClose={() => undefined} state={state} actions={{ applyFunding: vi.fn() } as unknown as TowerActions} />, host));
    const rows = [...document.querySelectorAll('button.crow')];
    expect(rows.find((b) => (b.textContent ?? '').includes('Épicerie du Coin'))?.textContent).toContain(t('tower.money.in.applyNoFloat'));
    expect(rows.find((b) => (b.textContent ?? '').includes('Amani Store'))?.textContent).not.toContain(t('tower.money.in.applyNoFloat'));
  });
});
