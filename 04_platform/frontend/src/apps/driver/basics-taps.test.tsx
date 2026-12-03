// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { HomeScreen } from './screens/HomeScreen';
import { EndShiftSheet } from './screens/EndShiftSheet';
import { RouteSetNote, saidArea, saidRoute } from './screens/RouteSet';

/*
 * 2026-12-02 — THE DRIVER'S BASICS (the owner, after signing in as a driver: the status in the bar should open "End your
 * shift?"; the vehicle's list belongs behind "a numberplate lookalike button … with a right arrow which opens a slideup
 * sheet"; and "when a route is set I expect a kind of confirmation and want to be able to redirect to Google maps
 * navigation immediately preferable without retyping the destination"). Held here on a page, by tapping.
 */
const read = (p: string) => readFileSync(`src/apps/driver/${p}`, 'utf8').replace(/\r\n/g, '\n');
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const leg = { kind: 'leg' as const, fromLabel: 'Where I am now', from: { lat: -1.286, lng: 36.817 }, toLabel: 'Nakuru market', to: { lat: -0.303, lng: 36.08 }, declaredAt: '2026-12-02T06:00:00.000Z', source: 'declared' as const };

function shift(over: Record<string, unknown> = {}) {
  return {
    error: null,
    busy: null,
    driver: { did: 'did:driver:amos', managerDid: 'did:fleet:kilima', badgeId: 'B-1' },
    fleetOffers: [],
    vehicle: { vehicleId: 'veh_1', plate: 'KDA 123X', vehicleClass: 'van', capacityKg: 1200, verified: true, volumeM3: 6, equipment: [], managerDid: 'did:fleet:kilima' },
    vehicles: [],
    session: { active: true, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1' } },
    rates: null,
    remaining: 900,
    remainingTotes: null,
    claims: [],
    telemetry: null,
    roadLoad: null,
    route: null,
    trips: [],
    ...over,
  };
}
/** Every act the screen may ask for, answered with nothing: the test names the ones it watches. */
function actionsOf(over: Record<string, unknown> = {}) {
  const made: Record<string, unknown> = { ...over };
  return new Proxy(made, { get: (o, k: string) => (o[k] ??= vi.fn(async () => [])) }) as Record<string, ReturnType<typeof vi.fn>>;
}

describe('on shift, the start screen', () => {
  let host: HTMLElement;
  const mount = async (state: Record<string, unknown>, onEndShift = vi.fn()) => {
    const actions = actionsOf();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<HomeScreen state={state as never} actions={actions as never} sbg={null} onEndShift={onEndShift} />, host);
    });
    await settle();
    return { actions, onEndShift };
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const plate = () => host.querySelector('[data-vehicle-open]')!;
  const sheet = () => document.querySelector('[data-vehicle-sheet]');

  it('shows the vehicle as its number plate, one button — and nothing of its list until it is tapped', async () => {
    await mount(shift());
    expect(plate().textContent).toBe('KDA 123X');
    expect(plate().getAttribute('aria-label')).toBe(t('driver.home.vehicleOpen', { plate: 'KDA 123X' }));
    expect(plate().className).toBe('platebtn');
    expect(sheet()).toBeNull();
    for (const key of ['driver.load.open', 'trailer.hitch', 'common.aboard.open', 'driver.defect.open', 'driver.brk.open', 'driver.home.endMyShift'] as const) expect(document.body.textContent).not.toContain(t(key));
  });

  it('the plate opens the vehicle’s own sheet: what it is, and everything that was in the list', async () => {
    await mount(shift());
    await tap(plate());
    expect(document.body.textContent).toContain(t('driver.home.yourVehicle'));
    expect(sheet()!.textContent).toContain('KDA 123X');
    expect(sheet()!.textContent).toContain(t('driver.home.checked'));
    for (const key of ['driver.load.open', 'trailer.hitch', 'common.aboard.open', 'driver.defect.open', 'driver.brk.open', 'driver.home.endMyShift'] as const) expect(withText(sheet()!, 'button', t(key))).toBeTruthy();
  });

  it('“End my shift” on the sheet closes it and asks the frame’s question — the same one the status in the bar asks', async () => {
    const { onEndShift } = await mount(shift());
    await tap(plate());
    await tap(withText(sheet()!, 'button', t('driver.home.endMyShift')));
    expect(onEndShift).toHaveBeenCalledTimes(1);
    expect(sheet()).toBeNull();
  });

  it('a link on the sheet opens its own sheet in the vehicle’s place: one sheet at a time', async () => {
    await mount(shift());
    await tap(plate());
    await tap(withText(sheet()!, 'button', t('driver.defect.open')));
    await settle();
    expect(sheet()).toBeNull();
    expect(document.querySelectorAll('.sheet').length).toBe(1);
  });

  it('gives the way to where the driver said they are going, on the card that says it', async () => {
    await mount(shift({ session: { active: true, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1', work: leg } } }));
    const link = host.querySelector('a.openmaps') as HTMLAnchorElement;
    expect(link.textContent).toContain(t('driver.navigateTo', { label: 'Nakuru market' }));
    expect(decodeURIComponent(link.href)).toContain('-0.303,36.08');
  });

  it('says which row is chosen by aria-pressed, the look the app draws — never by a name no sheet draws (2026-12-04)', () => {
    // A chosen row is drawn by its aria-pressed (screens.css, the sections look). `row--on` was written beside it and
    // drew nothing; the sticker's vehicles had only that, so the one chosen looked like the others.
    const home = read('screens/HomeScreen.tsx');
    expect(home).not.toContain('row--on');
    expect(home).toContain('class="row" role="listitem" aria-pressed={v.vehicleId === sticker.vehicleId}');
    expect(home).toContain('aria-pressed={vehicleId === v.vehicleId}');
    expect(home).toContain('aria-pressed={legIndex === i}');
  });
});

describe('“End your shift?”, the frame’s', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('ends nothing on the tap that opens it; the button ends it, with the odometer where one was typed', async () => {
    const endShift = vi.fn(async () => undefined);
    const onClose = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<EndShiftSheet open onClose={onClose} state={shift() as never} actions={{ endShift } as never} />, host);
    });
    const sheet = document.querySelector('[data-end-sheet]')!;
    expect(document.body.textContent).toContain(t('driver.home.endSheetTitle'));
    expect(sheet.textContent).toContain(t('driver.home.endBody', { plate: 'KDA 123X' }));
    expect(endShift).not.toHaveBeenCalled();
    await act(async () => {
      const odo = sheet.querySelector('#end-odo') as HTMLInputElement;
      odo.value = '45210';
      odo.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(withText(sheet, 'button', t('driver.home.endConfirm')));
    expect(endShift).toHaveBeenCalledWith(45210);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('“Keep driving” closes it and ends nothing', async () => {
    const endShift = vi.fn();
    const onClose = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<EndShiftSheet open onClose={onClose} state={shift() as never} actions={{ endShift } as never} />, host);
    });
    await tap(withText(document.querySelector('[data-end-sheet]')!, 'button', t('driver.home.keepDriving')));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(endShift).not.toHaveBeenCalled();
  });

  it('is opened by the green status in the bar on every screen, and is the frame’s alone', () => {
    const app = read('app.tsx');
    expect(app).toContain('<button type="button" class="pillbtn" data-end-shift aria-label={t(\'driver.shift.endAria\')} onClick={() => setEndOpen(true)}>');
    expect(app).toContain('{onShift && state.vehicle ? <EndShiftSheet open={endOpen} onClose={() => setEndOpen(false)} state={state} actions={actions} /> : null}');
    // Off duty there is no shift to end: the status is only said.
    expect(app).toMatch(/\) : \(\n\s+<Pill tone="idle" dot>\n\s+\{t\('driver\.offDuty'\)\}/);
    expect(app.split('onEndShift={onEndShift}').length).toBe(3);
    expect(read('screens/HomeScreen.tsx')).not.toContain("driver.home.endSheetTitle");
  });
});

describe('“Your route is set”', () => {
  let host: HTMLElement;
  const show = async (state: Record<string, unknown>, go = vi.fn()) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<RouteSetNote state={state as never} actions={{ go } as never} />, host);
    });
    return go;
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const on = (work: unknown) => shift({ session: { active: true, assignment: { assignmentId: 'as_1', vehicleId: 'veh_1', work } } });

  it('says so, says where to, and opens the phone’s maps with the destination already in it', async () => {
    const go = await show(on(leg));
    const note = host.querySelector('[data-route-set]')!;
    expect(note.getAttribute('role')).toBe('status');
    expect(note.textContent).toContain(t('driver.route.setTitle'));
    expect(note.textContent).toContain(t('driver.home.legLine', { from: 'Where I am now', to: 'Nakuru market' }));
    const link = note.querySelector('a.openmaps') as HTMLAnchorElement;
    expect(link.target).toBe('_blank');
    expect(decodeURIComponent(link.href)).toContain('-0.303,36.08');
    expect(link.textContent).toContain(t('driver.navigateTo', { label: 'Nakuru market' }));
    await tap(withText(note, 'button', t('driver.home.headingChange')));
    expect(go).toHaveBeenCalledWith('route');
  });

  it('says nothing where no road was said: a patch, a road we worked out, no road at all, or off shift', async () => {
    expect(saidRoute(on({ kind: 'area', radiusKm: 5, declaredAt: '' }) as never)).toBeNull();
    expect(saidRoute(on({ ...leg, source: 'derived' }) as never)).toBeNull();
    expect(saidRoute(on(undefined) as never)).toBeNull();
    expect(saidRoute(shift({ session: { active: false, assignment: { work: leg } } }) as never)).toBeNull();
    expect(saidRoute(on(leg) as never)).toEqual({ fromLabel: 'Where I am now', toLabel: 'Nakuru market', to: leg.to });
    await show(on({ kind: 'area', radiusKm: 5, declaredAt: '' }));
    expect(host.querySelector('[data-route-set]')).toBeNull();
  });

  it('“Loads near me” is confirmed too: how far, and the way to change it — no maps, there is no place', async () => {
    expect(saidArea(on({ kind: 'area', radiusKm: 7, declaredAt: '' }) as never)).toBe(7);
    expect(saidArea(on(leg) as never)).toBeNull();
    expect(saidArea(shift({ session: { active: false, assignment: { work: { kind: 'area', radiusKm: 7, declaredAt: '' } } } }) as never)).toBeNull();
    const go = await show(on({ kind: 'area', radiusKm: 7, declaredAt: '' }));
    const note = host.querySelector('[data-near-set]')!;
    expect(note.getAttribute('role')).toBe('status');
    expect(note.textContent).toContain(t('driver.routes.nearSetTitle'));
    expect(note.textContent).toContain(t('driver.home.workArea', { km: 7 }));
    expect(note.querySelector('a.openmaps')).toBeNull();
    await tap(withText(note, 'button', t('driver.routes.nearChange')));
    expect(go).toHaveBeenCalledWith('route');
    // Said on the shift the moment it is asked for, as a road is.
    const hook = read('useDriverApp.ts');
    const near = hook.slice(hook.indexOf('const findNearby = useCallback('), hook.indexOf('const repeatRoute = useCallback('));
    expect(near).toContain('sayArea(radiusKm);');
    expect(near.indexOf('sayArea(radiusKm);')).toBeLessThan(near.indexOf('client.api.suggestNearby('));
  });

  it('is shown where a driver lands after setting a road, loads or none; and the road is said at once, however it was set', () => {
    expect(read('screens/OffersScreen.tsx').split('<RouteSetNote state={state} actions={actions} />').length).toBe(3);
    const hook = read('useDriverApp.ts');
    // A route chosen from the list, or the last one repeated: each puts the road on the shift, and each tells the server.
    expect(hook.split('sayLeg(route);').length).toBe(2);
    expect(hook).toContain('sayLeg(r);');
    expect(hook.split('client.api.declareLeg(did,').length).toBe(3);
  });
});
