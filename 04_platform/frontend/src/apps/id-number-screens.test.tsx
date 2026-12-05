// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { ComponentChild } from 'preact';
import type { SbgError } from '../lib/sbg';
import { t } from '../shared/i18n';
import { setNoBsn } from '../shared/idNumbers';
import { tap } from '../shared/taps';
import { EMPTY_JOIN, roleById, type JoinForm } from './home/logic';
import { JoinScreen } from './home/screens/JoinScreen';
import './fleet/english';
import { EMPTY_DRIVER } from './fleet/logic';
import { DriversScreen } from './fleet/screens/DriversScreen';
import type { FleetActions, FleetState } from './fleet/useFleetApp';
import { FleetsPanel } from './tower/screens/FleetsPanel';
import type { TowerActions, TowerState } from './tower/useTowerApp';

/*
 * 2026-12-05 — THE SCREENS WHERE AN ID NUMBER IS TYPED FOR A REGISTRATION WHOSE COUNTRY THE SCREEN KNOWS, TAPPED THROUGH
 * (the owner: "In the Netherlands it is recommended not to share bsn as it is used for identity fraud"): the front door's
 * sign-up (a driver's or a shop's number, a fleet owner's), the Fleet app's driver it adds, and the fleet staff register in
 * the console. Each gives its note the registration's own country, so a Dutch one says "never the BSN" and asks at once
 * when a number looks like one, and nothing is said anywhere else; the answer goes where the screen sends it from.
 */
const BSN = '111222333';
const CARD = 'NP1234567';
const BSN_REFUSED: SbgError = { code: 'INVALID_INPUT', status: 400, title: 'INVALID_INPUT', detail: 'That looks like a Dutch citizen service number (BSN).', retryable: false, params: { field: 'nationalId', bsn: true } };
/** The note's line up to the short form: in the apps' own look the short form is a word to tap, said apart. */
const LINE = t('common.idNumber.noBsn').slice(0, t('common.idNumber.noBsn').indexOf('(BSN)'));

/** Every action a screen may call on being drawn, as a function that answers nothing; the ones a test reads, given. */
function quietActions<T>(given: Record<string, unknown>): T {
  return new Proxy(given, {
    get: (o, k) => {
      if (typeof k !== 'string' || k === 'then') return undefined;
      if (!(k in o)) o[k] = vi.fn(() => new Promise(() => undefined));
      return o[k];
    },
  }) as T;
}

describe('the screens that know the registration’s country', () => {
  let host: HTMLElement;
  beforeEach(() => {
    // Nothing reaches a server: the rule book is never read here, and the law as written stands.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    setNoBsn(null);
    vi.unstubAllGlobals();
  });

  const show = async (node: ComponentChild) => {
    await act(async () => render(node, host));
  };
  const text = () => host.textContent ?? '';
  /** The app look's tick, by its words (a screen may have other ticks). */
  const appTick = () => [...host.querySelectorAll<HTMLElement>('[role="checkbox"]')].find((b) => (b.textContent ?? '').includes(t('common.idNumber.foreign')));
  const consoleTick = () => host.querySelector<HTMLInputElement>('label.cfield--check input[type="checkbox"]');

  const join = async (id: string, step: string, form: Partial<JoinForm>, more: Record<string, unknown> = {}) => {
    const setForm = vi.fn();
    await show(
      <JoinScreen
        state={{ role: roleById(id)!, step, form: { ...EMPTY_JOIN, ...form }, busy: null, countries: [], countriesState: 'idle', issuedCode: null, points: [], error: null, ...more } as never}
        actions={quietActions({ setForm })}
      />,
    );
    return setForm;
  };

  it('the front door: a Dutch driver’s or shop’s number, said in full; a BSN asks at once, and the answer is kept with the form', async () => {
    for (const role of ['driver', 'pudo']) {
      const setForm = await join(role, 'about', { country: 'NL', nationalId: BSN });
      expect(text(), role).toContain(t('common.idNumber.noBsn'));
      await tap(appTick());
      expect(setForm, role).toHaveBeenLastCalledWith({ foreignDocument: true });
      // The card's own number asks nothing more.
      await join(role, 'about', { country: 'NL', nationalId: CARD });
      expect(text(), role).toContain(t('common.idNumber.noBsn'));
      expect(appTick(), role).toBeUndefined();
    }
    // Signing up anywhere else: nothing about a BSN, whatever is typed.
    await join('driver', 'about', { country: 'KE', nationalId: BSN });
    expect(text()).not.toContain(t('common.idNumber.noBsn'));
    expect(appTick()).toBeUndefined();
  });

  it('the front door: a fleet owner’s number, the same', async () => {
    const setForm = await join('fleet', 'about', { country: 'NL', nationalId: BSN });
    expect(text()).toContain(t('common.idNumber.noBsn'));
    await tap(appTick());
    expect(setForm).toHaveBeenLastCalledWith({ foreignDocument: true });
    await join('fleet', 'about', { country: 'KE', nationalId: BSN });
    expect(text()).not.toContain(t('common.idNumber.noBsn'));
    expect(appTick()).toBeUndefined();
  });

  it('the front door: beside every photo of an ID, a Dutch sign-up is told to cover the citizen service number; nowhere else', async () => {
    for (const role of ['driver', 'pudo', 'fleet']) {
      await join(role, 'papers', { country: 'NL' });
      expect(text(), role).toContain(t('common.idNumber.coverBsn'));
      await join(role, 'papers', { country: 'KE' });
      expect(text(), role).not.toContain(t('common.idNumber.coverBsn'));
    }
  });

  it('the front door: refused as a BSN on a later step, it asks there, where the answer is given and sent again', async () => {
    const setForm = await join('driver', 'pin', { country: 'NL', nationalId: BSN }, { error: BSN_REFUSED });
    await tap(appTick());
    expect(setForm).toHaveBeenLastCalledWith({ foreignDocument: true });
    await join('driver', 'pin', { country: 'NL', nationalId: BSN }, { error: { ...BSN_REFUSED, params: { field: 'nationalId' } } });
    expect(appTick()).toBeUndefined();
  });

  it('the Fleet app’s new driver: asked under the fleet’s own country', async () => {
    const drivers = (country: string, nationalId: string) => {
      const setDForm = vi.fn();
      const state = { busy: null, dForm: { ...EMPTY_DRIVER, nationalId }, dashboard: { country }, driverDuplicate: null, drivers: [], error: null, fleetOffers: [], kyc: { for: null, idCopyRef: '', licenceCopyRef: '', photoRef: '' } } as unknown as FleetState;
      return { setDForm, node: <DriversScreen state={state} actions={quietActions<FleetActions>({ setDForm, chatApi: quietActions({}) })} /> };
    };
    const nl = drivers('NL', BSN);
    await show(nl.node);
    expect(text()).toContain(LINE);
    expect(host.querySelector('button.abbr__term')?.textContent).toBe('BSN');
    await tap(appTick());
    expect(nl.setDForm).toHaveBeenLastCalledWith({ foreignDocument: true });
    await show(drivers('NL', CARD).node);
    expect(text()).toContain(LINE);
    expect(appTick()).toBeUndefined();
    await show(drivers('KE', BSN).node);
    expect(text()).not.toContain(LINE);
    expect(appTick()).toBeUndefined();
  });

  it('the console’s new fleet: asked under the country it is registered in, and the answer sent with it', async () => {
    const registerFleet = vi.fn(async () => false);
    const panel = (code: string) => {
      const state = { fleets: [], fleetNote: null, busyId: null, catalogue: [{ code, name: code, level: 'matched' }] } as unknown as TowerState;
      return <FleetsPanel state={state} actions={quietActions<TowerActions>({ registerFleet })} />;
    };
    const fill = async () => {
      await tap(host.querySelector('button.cfold'));
      const values: Record<string, string> = {
        'tower.fleets.f.companyName': 'Kilima Logistics',
        'tower.fleets.f.contactPhone': '+31612345678',
        'tower.fleets.f.depotAddress': 'Havenweg 1',
        'tower.fleets.f.ownerFullName': 'Kilima Owner',
        'tower.fleets.f.ownerNationalId': BSN,
        'tower.fleets.f.businessRegistrationNo': 'KVK-1',
        'tower.fleets.f.transportOperatorLicence': 'NIWO-1',
        'tower.fleets.f.taxId': 'NL-TAX-1',
      };
      for (const [label, value] of Object.entries(values)) {
        const input = [...host.querySelectorAll('label.cfield')].find((l) => l.querySelector('.cfield__label')?.textContent === t(label as never))?.querySelector('input');
        if (!input) throw new Error(`no field ${label}`);
        await act(async () => {
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
      }
    };
    const register = () => tap([...host.querySelectorAll('button')].find((b) => b.textContent === t('tower.fleets.register')));

    // One country switched on is the answer: the Netherlands.
    await show(panel('NL'));
    await fill();
    expect(text()).toContain(LINE);
    expect(consoleTick()?.checked).toBe(false);
    await register();
    expect(registerFleet).toHaveBeenLastCalledWith(expect.objectContaining({ jurisdiction: 'NL', ownerNationalId: BSN }), expect.objectContaining({ ownerForeignDocument: false }));
    await act(async () => {
      consoleTick()!.click();
    });
    await register();
    expect(registerFleet).toHaveBeenLastCalledWith(expect.objectContaining({ ownerNationalId: BSN }), expect.objectContaining({ ownerForeignDocument: true }));

    // Registered in Kenya: nothing about a BSN.
    await show(null);
    await show(panel('KE'));
    await fill();
    expect(text()).not.toContain(LINE);
    expect(consoleTick()).toBeNull();
  });
});
