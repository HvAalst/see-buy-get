// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../shared/i18n';
import { pastLink, tap, withText } from '../shared/taps';
import { MyBookingsSection } from './agent/screens/MyBookingsSection';
import type { AgentActions, AgentState } from './agent/useAgentApp';
import { InboundScreen } from './business/screens/InboundScreen';
import { RunsScreen } from './fleet/screens/RunsScreen';
import type { FleetActions, FleetState } from './fleet/useFleetApp';
import { MyParcelsScreen } from './genesis/screens/MyParcelsScreen';
import type { SendActions, SendState } from './genesis/useSendApp';
import { MoneyBody } from './partner/screens/MoneyScreen';

/*
 * 2026-12-27 — WHAT IS OVER, BEHIND ITS LINK, TAPPED THROUGH (the owner: "Make it a link and a slide up sheet to keep the page
 * navigation clean. See if there is more of this non urgent kind of information"). On each page: what still stands is on it, what is
 * over is not, its link says how many, and one tap shows them. Which of them are over: shared/what-is-over.test.ts.
 */
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

let host: HTMLElement;
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  localStorage.clear();
});
const mount = async (what: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(what, host));
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const sheet = () => host.querySelector('[role="dialog"]');

describe('the Send app: parcels finished a month ago or more', () => {
  const parcel = (parcelId: string, status: string, updatedAt: string) => ({ parcelId, trackingKey: `trk-${parcelId}`, status, updatedAt, createdAt: updatedAt, role: 'sender' });
  it('are behind a link with how many; a tap on one closes the sheet and opens the parcel', async () => {
    const openParcel = vi.fn();
    const sent = [parcel('PUD-NOW', 'Ready_For_Pickup', ago(1)), parcel('PUD-JUST', 'Delivered', ago(3)), parcel('PUD-LONG', 'Delivered', ago(45))];
    await mount(<MyParcelsScreen state={{ parcelsState: 'ready', parcels: { sent, received: [], freights: [] }, openParcelId: null, ratedParcels: [], points: [] } as unknown as SendState} actions={{ loadParcels: vi.fn(), openParcel, notifications: null } as unknown as SendActions} />);
    expect(host.textContent).toContain('PUD-NOW');
    expect(host.textContent).toContain('PUD-JUST');
    expect(host.textContent).not.toContain('PUD-LONG');
    const link = pastLink(host, t('send.parcels.over'));
    expect(link?.textContent).toContain('(1)');
    await tap(link);
    expect(sheet()?.textContent).toContain('PUD-LONG');
    expect(sheet()?.textContent).not.toContain('PUD-NOW');
    await tap(sheet()!.querySelector('button.row'));
    expect(openParcel).toHaveBeenCalledWith('PUD-LONG');
    expect(sheet()).toBeNull();
  });
});

describe('the Shop app: bookings of space on a run', () => {
  const booking = (bookingId: string, over: Record<string, unknown> = {}) => ({ bookingId, departureId: 'dep_1', company: 'Kilima', lineName: 'Nairobi–Mombasa', originZone: 'Nairobi', destZone: 'Mombasa', leavesAt: ago(3), description: `Bricks of ${bookingId}`, weightKg: 400, price: 9000, currency: 'KES', bookingStatus: 'booked', runStatus: 'departed', waits: [], ...over });
  const draw = (over: Record<string, unknown> = {}) =>
    mount(<MyBookingsSection state={{ myBookings: [booking('bk_1'), booking('bk_2', { bookingStatus: 'delivered', deliveredAt: ago(2) })], myBookingsState: 'ready', soughtBooking: null, ...over } as unknown as AgentState} actions={{ loadMyBookings: async () => undefined } as unknown as AgentActions} />);

  it('one that was delivered is behind the link, the one on the road is on the page', async () => {
    await draw();
    expect(host.textContent).toContain('Bricks of bk_1');
    expect(host.textContent).not.toContain('Bricks of bk_2');
    await tap(pastLink(host, t('agent.mine.over')));
    expect(sheet()?.textContent).toContain('Bricks of bk_2');
    await tap(withText(sheet()!, 'button', t('common.done')));
    expect(sheet()).toBeNull();
  });

  it('a notice that names one that is over opens the sheet on it; one still on the page opens nothing', async () => {
    await draw({ soughtBooking: { id: 'bk_2', seq: 7 } });
    expect(sheet()?.querySelector('.row--sought')?.textContent).toContain('Bricks of bk_2');
    await act(async () => render(null, host));
    host.remove();
    await draw({ soughtBooking: { id: 'bk_1', seq: 8 } });
    expect(sheet()).toBeNull();
    expect(host.querySelector('.row--sought')?.textContent).toContain('Bricks of bk_1');
  });
});

describe('the Fleet app: runs', () => {
  const run = (departureId: string, over: Record<string, unknown>) => ({ departureId, corridorId: 'cor_1', lineName: `Line ${departureId}`, vehicleClass: 'truck', plate: 'KDA 100A', originZone: 'Nairobi', destZone: 'Mombasa', leavesAt: ago(4), capacityKg: 9000, rate: { basis: 'trip', amount: 9000, currency: 'KES' }, bookings: [], createdAt: ago(9), ...over });
  it('one still to go is on the page; one gone and handed over, or called off, is behind the link', async () => {
    const departures = [run('ahead', { status: 'open', leavesAt: ago(-3) }), run('gone', { status: 'departed' }), run('off', { status: 'cancelled', cancelledReason: 'other' })];
    await mount(<RunsScreen state={{ corridors: [], manager: { did: 'did:glos:kilima' }, departures, notOffered: [], trips: [], drivers: [], vehicles: [], busy: null, error: null } as unknown as FleetState} actions={{ refresh: () => undefined } as unknown as FleetActions} />);
    expect(host.textContent).toContain('Line ahead');
    expect(host.textContent).not.toContain('Line gone');
    expect(host.textContent).not.toContain('Line off');
    const link = pastLink(host, t('fleet.runs.over'));
    expect(link?.textContent).toContain('(2)');
    await tap(link);
    expect(sheet()?.textContent).toContain('Line gone');
    expect(sheet()?.textContent).toContain('Line off');
    expect(sheet()?.textContent).not.toContain('Line ahead');
  });
});

describe('the Business app: goods that came in', () => {
  const row = (freightId: string, days: number, over: Record<string, unknown> = {}) => ({ freightId, ref: freightId, site: { siteId: 's1', name: 'Thika works' }, from: 'Mombasa', description: `Goods of ${freightId}`, weightKg: 100, status: 'delivered', steps: [{ status: 'available', at: ago(days + 2) }, { status: 'delivered', at: ago(days) }], ...over });
  const business = { entityId: 'ent_1', name: 'Tana Mills', country: 'KE', activities: ['receiver'], registrationNo: 'X', check: { state: 'verified', missing: [] }, createdAt: ago(60), you: { memberId: 'mem_1', name: 'A', role: 'owner', state: 'joined', phoneEnds: '5678', invitedBy: 'A', invitedAt: ago(60), you: true } };
  const draw = (items: unknown[]) =>
    mount(h(InboundScreen, { business: business as never, client: { api: { sites: async () => ({ data: { sites: [] }, error: null }) }, inbound: { comingIn: async () => ({ data: { points: [], items }, error: null }) } } as never }));

  it('what arrived today stays; what arrived a week ago is behind the link, except where a claim can still be made', async () => {
    await draw([row('F-1', 1), row('F-2', 7), row('F-3', 7, { canClaim: true })]);
    expect(host.textContent).toContain('Goods of F-1');
    expect(host.textContent).toContain('Goods of F-3');
    expect(host.textContent).not.toContain('Goods of F-2');
    await tap(pastLink(host, t('business.inbound.earlier')));
    expect(sheet()?.textContent).toContain('Goods of F-2');
    expect(sheet()?.textContent).not.toContain('Goods of F-1');
  });

  it('none of it new: only the link, under the name the list had', async () => {
    await draw([row('F-2', 7)]);
    expect(host.textContent).not.toContain('Goods of F-2');
    expect(pastLink(host, t('business.inbound.pastTitle'))?.textContent).toContain('(1)');
  });
});

describe('the Partner app: its money', () => {
  const money = {
    currency: 'ETB', balance: 935, test: true, paidIn: 1250, givenBack: 250, paidOut: 65, waiting: 1, waitingAmount: 300, shortAmount: 300, feeOwed: 0,
    ins: [
      { reference: 'PUD-2', amount: 1000, currency: 'ETB', state: 'paid', at: ago(1) },
      { reference: 'PUD-1', amount: 250, currency: 'ETB', state: 'paid', at: ago(1), givenBack: true },
      { reference: 'PUD-3', amount: 250, currency: 'ETB', state: 'asked', at: ago(0) },
    ],
    payouts: [
      { payoutId: 'pp_1', payeeId: 'did:glos:shop-bole', payeeKind: 'shop', amount: 65, currency: 'ETB', steps: 2, state: 'paid', day: '2026-11-21' },
      { payoutId: 'pp_2', payeeId: 'did:glos:courier', payeeKind: 'driver', amount: 300, currency: 'ETB', steps: 1, state: 'waiting', why: 'balance', day: '2026-11-21' },
    ],
    names: { 'did:glos:shop-bole': 'Bole Duka', 'did:glos:courier': 'Driver A.' },
  };
  it('a payment waited for and a payout that waits are on the page; what was paid is one tap further, whole', async () => {
    await mount(<MoneyBody money={money as never} failed={false} live="live" t={t as never} />);
    expect(host.textContent).toContain('PUD-3');
    expect(host.textContent).toContain('Driver A.');
    expect(host.textContent).not.toContain('PUD-1');
    expect(host.textContent).not.toContain('Bole Duka');
    await tap(pastLink(host, t('partner.app.money.insPast')));
    expect(sheet()?.textContent).toContain('PUD-2');
    expect(sheet()?.textContent).toContain('PUD-1');
    expect(sheet()?.textContent).toContain('given back');
    await tap(withText(sheet()!, 'button', t('common.done')));
    await tap(pastLink(host, t('partner.app.money.outPast')));
    expect(sheet()?.textContent).toContain('Bole Duka');
    expect(sheet()?.textContent).toContain('2 steps');
  });
});
