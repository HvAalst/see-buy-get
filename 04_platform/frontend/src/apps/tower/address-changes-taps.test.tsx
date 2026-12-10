// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { AddressChangesPanel } from './screens/QueuesScreen';
import type { AddressChangeRow } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-10 (w6-hub round 3) — APPROVED SHOPS AND HUBS THAT CHANGED THEIR ADDRESS, on Joining the network, tapped through. Each
 * keeps working: the row is something to look at, never a hold. Unread is never shown as nothing waiting; each row says what kind of
 * place it is in words, the address before and now, and when; "Looked at" is sent for that place, by kind.
 */
const ROWS: AddressChangeRow[] = [
  { kind: 'shop', id: 'did:glos:njeri', name: 'Duka la Njeri', country: 'KE', from: 'Moi Avenue, Nairobi', to: 'Kenyatta Avenue 22, Nakuru', at: '2026-12-10T09:00:00.000Z', locatedBy: 'pin', addressFoundTo: 'street', pinFromAddressKm: 3.4 },
  { kind: 'hub', id: 'mdp_ruiru', name: 'Ruiru hub', country: 'KE', to: 'Thika Road 4, Ruiru', at: '2026-12-10T10:00:00.000Z', locatedBy: 'address' },
];

describe('addresses changed, on Joining the network', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const show = async (rows: AddressChangeRow[] | null, addressSeen = vi.fn(async () => undefined)) => {
    const state = { addressChanges: rows, busyId: null, catalogue: null } as unknown as TowerState;
    await act(async () => render(<AddressChangesPanel state={state} actions={{ addressSeen } as unknown as TowerActions} />, host));
    return addressSeen;
  };
  const text = () => host.textContent ?? '';

  it('unread says it is being read, never that nothing waits; read and empty says nothing waits', async () => {
    await show(null);
    expect(text()).toContain(t('tower.addressChanges.loading'));
    expect(text()).not.toContain(t('tower.addressChanges.none'));
    await show([]);
    expect(text()).toContain(t('tower.addressChanges.none'));
    expect(text()).toContain(t('tower.addressChanges.count', { n: 0 }));
  });

  it('each row says shop or hub in words, the address before and now, and when; a pin far from the new address is said', async () => {
    await show(ROWS);
    const rows = [...host.querySelectorAll('tbody > tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain(t('tower.addressChanges.kind.shop'));
    expect(rows[0].textContent).toContain(t('tower.addressChanges.from', { address: 'Moi Avenue, Nairobi' }));
    expect(rows[0].textContent).toContain(t('tower.addressChanges.to', { address: 'Kenyatta Avenue 22, Nakuru' }));
    expect(rows[0].textContent).toContain(t('tower.addressChanges.when', { date: '2026-12-10' }));
    expect(rows[0].textContent).toContain(t('tower.network.pinFarHint'));
    expect(rows[1].textContent).toContain(t('tower.addressChanges.kind.hub'));
    expect(rows[1].textContent).toContain(t('tower.addressChanges.fromNone'));
    expect(rows[1].textContent).toContain(t('tower.network.placedFromAddressHintHub'));
  });

  it('“Looked at” is sent for that place, by its kind', async () => {
    const addressSeen = await show(ROWS);
    const rows = [...host.querySelectorAll('tbody > tr')];
    await tap(withText(rows[1], 'button', t('tower.addressChanges.seen')));
    expect(addressSeen).toHaveBeenCalledWith('hub', 'mdp_ruiru');
    await tap(withText(rows[0], 'button', t('tower.addressChanges.seen')));
    expect(addressSeen).toHaveBeenLastCalledWith('shop', 'did:glos:njeri');
  });
});
