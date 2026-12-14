// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import './english';
import { ShopMoney } from './screens/HomeScreen';
import { money } from './logic';
import type { AgentView } from './types';

/*
 * 2026-12-14 — THE SHOP'S CREDIT LINE ON "MY SHOP". Under the balance, the owner reads what is left of the credit line now and
 * its limit, in the shop's money, written as the balance is. One of the shop's people at the counter is shown nothing of it, as
 * they are shown nothing of the balance; a shop where SeeBuyGet holds no money has no credit line, and none is said.
 */
const shop = (over: Partial<AgentView> = {}): AgentView => ({
  agentId: 'ag_1',
  did: 'did:glos:agent:1',
  shopName: 'Mama Njeri',
  zone: 'Z-A',
  openState: 'open',
  pricePerParcel: 35,
  status: 'ACTIVE',
  balance: -120,
  currency: 'KES',
  credit: { limit: 700, left: 580 },
  ...over,
});

const creditLine = (left: number, limit: number) => t('agent.home.creditLeft', { left: money(left, 'KES'), limit: money(limit, 'KES') });

describe('the credit line under the balance', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const draw = async (agent: AgentView | null, staff: unknown = null) => {
    await act(async () => render(<ShopMoney agent={agent} staff={staff} onTopUp={() => undefined} />, host));
    return host.textContent ?? '';
  };

  it('the owner sees what is left of it and its limit, in the shop’s money, under the balance', async () => {
    const text = await draw(shop());
    expect(text).toContain(money(-120, 'KES'));
    expect(text).toContain(creditLine(580, 700));
    // In English: "Credit left: KES 580.00 of KES 700.00" — both figures written as the balance is.
    expect(t('agent.home.creditLeft', { left: 'A', limit: 'B' })).toBe('Credit left: A of B');
    // Said after the price per parcel, in the same card.
    const subs = [...host.querySelectorAll('.glance__sub')].map((p) => p.textContent);
    expect(subs).toEqual([t('agent.home.chargePer', { price: money(35, 'KES') }), creditLine(580, 700)]);
  });

  it('a person at the counter is shown neither the balance nor the credit line', async () => {
    const text = await draw(shop(), { name: 'Wanjiru', key: 'k1' });
    expect(text).toBe('');
    expect(text).not.toContain(creditLine(580, 700));
  });

  it('where SeeBuyGet holds no money for the shop, no credit line is said; nor from a server that predates it', async () => {
    const none = await draw(shop({ balance: null, credit: null }));
    expect(none).toContain(t('agent.home.noFloat'));
    expect(host.querySelectorAll('.glance__also').length).toBe(0);
    const older = await draw(shop({ credit: undefined }));
    expect(older).toContain(money(-120, 'KES'));
    expect(host.querySelectorAll('.glance__also').length).toBe(0);
  });
});
