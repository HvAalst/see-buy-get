// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { queueableLabel } from '../../shared/outbox';
import { BADGE_READ_WAIT_MS } from '../../shared/ui';
import type { SbgError } from '../../lib/sbg';
import '../driver/english';
import { onLaunch } from '../../shared/launch';
import { HandOverSheet, HandOverWaitingLine, TakeOverLink, type TakeOverView } from './screens/Breakdown';
import { HomeScreen } from './screens/HomeScreen';
import type { DriverActions } from './useDriverApp';

/*
 * 2026-12-09 — THE DRIVER HANDING OVER READS THE OTHER DRIVER'S BADGE FIRST, TAPPED THROUGH (F7; settled by common practice: chain
 * of custody checked at every hand, as at hubs and counters). The badge of the driver come for the loads is read into the field;
 * who it is shows under it as a counter is shown it; "It is them" waits for a whole pass, then says it, and this phone shows its
 * own badge for them to scan; a refusal is said on the sheet, and nothing moves. The driver come for the loads sees their own
 * badge first, on the sheet they take the loads over from. Never kept on the phone with no signal: a hand-over to a driver needs one.
 */
const THEIR_PASS = 'DRV-7CFC59B2-482913';
const THEIR_QR = `${THEIR_PASS}:23456789ABCDEFGHJKMNPQRS`;
const MINE = { pass: 'DRV-AA11BB22-135790', qr: 'DRV-AA11BB22-135790:ABCDEFGHJKMNPQRS23456789' };
const ok = (data: unknown) => ({ data, error: null as SbgError | null });

describe('hand my loads over: the other driver’s badge read first', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const open = async (readTakersBadge: DriverActions['readTakersBadge'], badge: typeof MINE | null = MINE) => {
    const actions = { readTakersBadge } as unknown as DriverActions;
    await act(async () => render(<HandOverSheet open actions={actions} onClose={() => undefined} badge={badge} />, host));
  };
  const field = () => host.querySelector('#hov-pass') as HTMLInputElement;
  const type = async (value: string) => {
    await act(async () => {
      field().value = value;
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => void (await new Promise((done) => setTimeout(done, BADGE_READ_WAIT_MS + 50))));
  };
  const confirm = () => withText(host, 'button', t('driver.hov.confirm')) as HTMLButtonElement | undefined;

  it('shows who the badge is, then — "It is them" — says it, and shows this driver’s own badge for them to scan', async () => {
    const readTakersBadge = vi.fn(async (_pass: string, confirmed?: boolean) => ok({ badgeId: 'DRV-7CFC59B2', name: 'Wanjiru Achieng', plate: 'KDA 123X', ...(confirmed ? { readAt: '2026-12-09T10:00:00.000Z' } : {}) }));
    await open(readTakersBadge as unknown as DriverActions['readTakersBadge']);
    // Nothing whole in the field: nothing to say it is them for.
    expect(confirm()?.disabled).toBe(true);
    await type(THEIR_QR);
    // Who it is, read without saying anything: the face and the name to compare.
    expect(readTakersBadge).toHaveBeenCalledWith(THEIR_QR);
    expect(host.textContent).toContain('Wanjiru Achieng');
    expect(confirm()?.disabled).toBe(false);
    await tap(confirm());
    expect(readTakersBadge).toHaveBeenLastCalledWith(THEIR_QR, true);
    expect(host.textContent).toContain(t('driver.hov.doneTitle', { name: 'Wanjiru Achieng' }));
    // This phone's own badge, for them to scan next.
    expect(host.textContent).toContain(MINE.pass);
  });

  it('a refusal is said on the sheet, and nothing is said as done', async () => {
    const refusal: SbgError = { code: 'CAPACITY_EXCEEDED', status: 409, title: 'CAPACITY_EXCEEDED', detail: 'KDA 123X has room for 3,000 kg — the loads weigh 4,000 kg', retryable: false };
    const readTakersBadge = vi.fn(async (_pass: string, confirmed?: boolean) => (confirmed ? { data: null, error: refusal } : ok({ badgeId: 'DRV-7CFC59B2', name: 'Wanjiru Achieng' })));
    await open(readTakersBadge as unknown as DriverActions['readTakersBadge']);
    await type(THEIR_PASS);
    await tap(confirm());
    expect(host.textContent).toContain('KDA 123X has room for 3,000 kg');
    expect(host.textContent).not.toContain(t('driver.hov.doneTitle', { name: 'Wanjiru Achieng' }));
    expect(confirm()).toBeDefined();
  });

  it('the office moved the loads already: "It is them" says hand them over, with no badge of this phone to scan', async () => {
    const readTakersBadge = vi.fn(async (_pass: string, confirmed?: boolean) => ok({ badgeId: 'DRV-7CFC59B2', name: 'Wanjiru Achieng', plate: 'KDA 123X', office: true, ...(confirmed ? { readAt: '2026-12-09T10:00:00.000Z' } : {}) }));
    await open(readTakersBadge as unknown as DriverActions['readTakersBadge']);
    await type(THEIR_QR);
    await tap(confirm());
    expect(host.textContent).toContain(t('driver.hov.officeDoneTitle', { name: 'Wanjiru Achieng' }));
    expect(host.textContent).toContain(t('driver.hov.officeDoneDetail', { name: 'Wanjiru Achieng' }));
    expect(host.textContent).not.toContain(t('driver.hov.doneTitle', { name: 'Wanjiru Achieng' }));
    expect(host.textContent).not.toContain(MINE.pass);
  });

  it('a badge number alone, or digits still being typed, is never asked about and never said to be them', async () => {
    const readTakersBadge = vi.fn(async () => ok({ badgeId: 'DRV-7CFC59B2', name: 'Wanjiru Achieng' }));
    await open(readTakersBadge as unknown as DriverActions['readTakersBadge']);
    await type('DRV-7CFC59B2-4829');
    expect(readTakersBadge).not.toHaveBeenCalled();
    expect(confirm()?.disabled).toBe(true);
  });
});

describe('take over the loads: this driver’s own badge shown first', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const one: TakeOverView = { breakdownId: 'brk_1', vehicleId: 'veh_1', plate: 'KVC 986T', driverName: 'Baraka Otieno', reportedAt: '2026-12-09T09:00:00.000Z', loads: [{ kind: 'freight', label: 'FR-1', state: 'aboard', weightKg: 2000 }], totalKg: 2000 } as TakeOverView;

  it('the sheet shows the badge the driver handing over reads, before the field for their code', async () => {
    const actions = { loadTakeOvers: vi.fn(async () => [one]) } as unknown as DriverActions;
    await act(async () => render(<TakeOverLink actions={actions} badge={MINE} />, host));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    await tap(withText(host, 'button', t('driver.tko.open')));
    const text = host.textContent ?? '';
    expect(text).toContain(t('driver.tko.showFirst', { who: 'Baraka Otieno' }));
    expect(text).toContain(MINE.pass);
    expect(text.indexOf(MINE.pass)).toBeLessThan(text.indexOf(t('driver.tko.passLabel', { who: 'Baraka Otieno' })));
  });
});

/*
 * 2026-12-09 (w4-console round 3) — ON HOME, A LINE: "Read {taker}'s badge when you meet", while the office's hand-over waits for
 * the read; one tap opens the hand-over sheet (fewer taps for drivers). Nothing at all when nothing waits.
 */
describe('Home: the hand-over that waits for a read, one tap from the sheet', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

  it('names who comes, and one tap opens the sheet', async () => {
    const loadHandOversWaiting = vi.fn(async () => [{ breakdownId: 'brk_1', takerName: 'Wanjiru Achieng', plate: 'KVC 960T', at: '2026-12-09T10:00:00.000Z' }]);
    const onOpen = vi.fn();
    await act(async () => render(<HandOverWaitingLine actions={{ loadHandOversWaiting } as unknown as DriverActions} onOpen={onOpen} />, host));
    await settle();
    const line = withText(host, 'button', t('driver.hov.waitLine', { taker: 'Wanjiru Achieng' }));
    expect(line).toBeDefined();
    await tap(line);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('nothing waits: nothing shown; asked again when the sheet closes', async () => {
    const loadHandOversWaiting = vi.fn(async () => []);
    const actions = { loadHandOversWaiting } as unknown as DriverActions;
    await act(async () => render(<HandOverWaitingLine actions={actions} onOpen={() => undefined} again={1} />, host));
    await settle();
    expect(host.innerHTML).toBe('');
    await act(async () => render(<HandOverWaitingLine actions={actions} onOpen={() => undefined} again={0} />, host));
    await settle();
    expect(loadHandOversWaiting).toHaveBeenCalledTimes(2);
  });

  it('off shift, on Home: the line is there, and its one tap asks for the hand-over sheet', async () => {
    const asked = vi.fn();
    const stop = onLaunch('go', asked);
    const made: Record<string, unknown> = {
      notifications: new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (o[k] ??= vi.fn(async () => ({ data: null, error: null }))) }),
      loadHandOversWaiting: vi.fn(async () => [{ breakdownId: 'brk_1', takerName: 'Wanjiru Achieng', plate: 'KVC 960T', at: '2026-12-09T10:00:00.000Z' }]),
    };
    const actions = new Proxy(made, { get: (o, k: string) => (o[k] ??= vi.fn(async () => [])) });
    const state = {
      error: null, busy: null, driver: { did: 'did:driver:amos', status: 'ACTIVE', badgeId: 'B-1', managerDid: 'did:fleet:kilima' }, fleetOffers: [], vehicle: null, vehicles: [], legs: [],
      session: { active: false }, form: { vehicleQr: '', radiusKm: 5, minEarn: '' }, rates: null, claims: [], telemetry: null, roadLoad: null, route: null, trips: [],
    };
    try {
      await act(async () => render(<HomeScreen state={state as never} actions={actions as never} sbg={null} onEndShift={vi.fn()} />, host));
      await settle();
      await tap(withText(host, 'button', t('driver.hov.waitLine', { taker: 'Wanjiru Achieng' })));
      expect(asked.mock.calls[0]?.[0]).toBe('hand-over');
    } finally {
      stop();
    }
  });
});

describe('a hand-over to a driver needs signal', () => {
  it('reading the other driver’s badge is never kept on the phone to send later', () => {
    expect(queueableLabel('POST', '/v1/sbg/fleet/drivers/did:glos:amos/hand-over/read')).toBeNull();
    expect(queueableLabel('POST', '/v1/sbg/fleet/drivers/did:glos:amos/take-over')).toBeNull();
  });
});
