// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { ShopHoursWatchPanel } from './screens/QueuesScreen';
import type { ShopHoursWatchRow } from './queues';
import type { TowerState } from './useTowerApp';

/*
 * 2026-12-15 (E6) — A SHOP'S HOURS AND THE DAYS IT PLANNED TO BE CLOSED, on Joining the network. A list to read, never a hold: unread is
 * never shown as nothing waiting; a shop below the least says how many such days it has; a closure says its days, going on now, short
 * notice where it was planned late, and why in the shop's own words.
 */
const ROWS: ShopHoursWatchRow[] = [
  { did: 'did:glos:low', shopName: 'Duka Fupi', country: 'KE', fullDays: 3, leastDays: 5, leastDayHours: 8, closures: [] },
  { did: 'did:glos:away', shopName: 'Duka Likizo', country: 'KE', leastDays: 5, leastDayHours: 8, closures: [{ closureId: 'clo_1', from: '2026-12-15', to: '2026-12-17', reason: 'A burial', plannedAt: '2026-12-14T08:00:00.000Z', shortNotice: true, now: true }], year: { year: '2026', closedDays: 38, left: 4, most: 42 } },
];

describe('shop hours and closures, on Joining the network', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const show = async (rows: ShopHoursWatchRow[] | null) => {
    await act(async () => render(<ShopHoursWatchPanel state={{ shopHoursWatch: rows, catalogue: null } as unknown as TowerState} />, host));
  };
  const text = () => host.textContent ?? '';

  it('unread says it is being read, never that nothing waits; read and empty says none', async () => {
    await show(null);
    expect(text()).toContain(t('tower.shopHours.loading'));
    expect(text()).not.toContain(t('tower.shopHours.none'));
    await show([]);
    expect(text()).toContain(t('tower.shopHours.none'));
  });

  it('a shop below the least, and a closure going on now with short notice and why', async () => {
    await show(ROWS);
    const rows = [...host.querySelectorAll('tbody > tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain(t('tower.shopHours.hoursBelow', { has: 3, days: 5, hours: 8 }));
    expect(rows[0].textContent).toContain(t('tower.shopHours.noClosure'));
    expect(rows[1].textContent).toContain(t('tower.shopHours.hoursMeet'));
    expect(rows[1].textContent).toContain(t('tower.shopHours.closedNow'));
    expect(rows[1].textContent).toContain(t('tower.shopHours.shortNotice'));
    expect(rows[1].textContent).toContain(t('tower.shopHours.reason', { reason: 'A burial' }));
    // 2026-12-16 (E11) — its closed days this year, of the 42 a year allows.
    expect(rows[1].textContent).toContain(t('tower.shopHours.year', { year: '2026', used: 38, most: 42 }));
  });
});
