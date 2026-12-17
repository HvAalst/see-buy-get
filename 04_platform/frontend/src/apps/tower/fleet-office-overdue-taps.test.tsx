// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { MissingDeclarationRow } from '../../shared/recordDeclaration';
import { ApprovalsScreen } from './screens/QueuesScreen';
import type { FleetSetupRow } from './fleets';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-17 (round 4) — A FLEET OFFICE THAT DID NOT ANSWER, TAPPED THROUGH ON THE APPROVALS SCREEN. Its drivers' record checks are still
 * missing past its country's limit after it was asked: vetting staff read the office as a line under Declarations missing, and one tap
 * on "Show the fleet" brings that fleet's row under Fleets into view, marked "This one" in words — never by a colour alone.
 */
const fleet = (did: string, companyName: string): FleetSetupRow => ({
  did,
  companyName,
  status: 'ACTIVE',
  jurisdiction: 'KE',
  contactPhone: '+254700000001',
  requirements: { businessRegistrationNo: 'BRN-1', transportOperatorLicence: 'NTSA-1', taxId: 'KRA-1' },
  createdAt: '2026-10-01T08:00:00.000Z',
});
const overdue: MissingDeclarationRow[] = [{ kind: 'fleet', id: 'did:fleet:haraka', name: 'Haraka Fleet', country: 'KE', askedAt: '2026-11-13T09:00:00.000Z', drivers: 2, phone: '+254700000001' }];
// The server as ListPageInterceptor answers it: the overdue office on its own list, nothing on any other.
const sbg = {
  request: async (fn: (c: unknown) => unknown) =>
    fn({
      GET: async (path: string) => ({ data: path.includes('record-declarations/missing') ? { items: overdue, total: overdue.length } : { items: [], total: 0 } }),
      POST: async () => ({ data: {} }),
    }),
};

describe('a fleet office past the limit, on the approvals screen', () => {
  let host: HTMLElement;
  let scrolled: Element[];
  const before = Element.prototype.scrollIntoView;
  afterEach(() => {
    Element.prototype.scrollIntoView = before;
  });
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    scrolled = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    } as never;
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  const show = async (fleets: FleetSetupRow[]) => {
    // Every other list on the screen read and empty.
    const state = new Proxy({ fleets, busyId: null, fleetNote: null, catalogue: null, queueError: null, who: { name: 'Amina Otieno' } } as Record<string, unknown>, {
      get: (o, k) => (k in o ? o[k as string] : []),
    }) as unknown as TowerState;
    const client = { client: { sbg }, api: new Proxy({}, { get: () => async () => ({ data: null, error: 'offline' }) }) };
    const actions = new Proxy({ client: () => client } as Record<string, unknown>, { get: (o, k) => (k in o ? o[k as string] : async () => null) }) as unknown as TowerActions;
    await act(async () => render(<ApprovalsScreen state={state} actions={actions} />, host));
    await settle();
  };
  const fleetRow = (name: string) => [...host.querySelectorAll('tr')].find((tr) => tr.querySelector('.ctbl__strong')?.textContent?.startsWith(name));

  it('"Show the fleet" brings its row under Fleets into view, marked "This one" — and only that row', async () => {
    await show([fleet('did:fleet:other', 'Other Haulage'), fleet('did:fleet:haraka', 'Haraka Fleet')]);
    expect(host.textContent).toContain(t('tower.recordMissing.kind.fleet'));
    expect(host.textContent).not.toContain(t('tower.fleets.thisOne'));
    await tap(withText(host, 'button', t('tower.recordMissing.showFleet')));
    await settle();
    const row = fleetRow('Haraka Fleet')!;
    expect(row.textContent).toContain(t('tower.fleets.thisOne'));
    expect(row.getAttribute('aria-current')).toBe('true');
    expect(scrolled).toContain(row);
    expect(fleetRow('Other Haulage')!.textContent).not.toContain(t('tower.fleets.thisOne'));
    // Tapped again (after scrolling away): into view again.
    scrolled = [];
    await tap(withText(host, 'button', t('tower.recordMissing.showFleet')));
    await settle();
    expect(scrolled).toContain(row);
  });

  it('a fleet this reader cannot see under Fleets: no "Show the fleet", the office still called in one tap', async () => {
    await show([fleet('did:fleet:other', 'Other Haulage')]);
    expect(host.textContent).toContain('Haraka Fleet');
    expect(withText(host, 'button', t('tower.recordMissing.showFleet'))).toBeUndefined();
    expect((withText(host, 'a', t('tower.recordMissing.callOffice')) as HTMLAnchorElement).getAttribute('href')).toBe('tel:+254700000001');
  });
});
