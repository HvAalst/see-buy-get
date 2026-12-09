// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { useKeptStore } from '../../shared/ui';
import { STATIC_ZOOM } from '../../shared/ui/StaticMap';
import { PlacedFromAddressLine } from './screens/PlacedFromAddress';
import { ApprovalRowView, HubApplicationRow } from './screens/QueuesScreen';
import { TwoPlacesMap, twoPlacesFit, TWO_PLACES_HALF } from './screens/TwoPlacesMap';
import { addressTownOnly, pinFarKm } from './network';
import { hubPlaceOf, twoPlacesOf, type ApprovalRow, type HubApplication } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-09 (w6-hub round 2) — A PLACE'S OWN PIN BESIDE WHERE ITS ADDRESS PLACES IT, as staff vetting it see them.
 *  - How precisely the address was found is kept: "Pin N km from its address" only against a place found to the street; for a place
 *    found to the town only, "Address found to the town only" instead of a distance (a town's middle is no place to measure from).
 *  - The vetting row's map shows both places: told apart by shape and by words, never by colour alone.
 *  - A hub that signed up from its address is approved only once it has dropped its own pin, as a shop.
 */
const tower = { busyId: null } as unknown as TowerState;
const noActions = { client: () => null } as unknown as TowerActions;
const westlands = { lat: -1.2676, lng: 36.8108 };
const moi = { lat: -1.2833, lng: 36.8233 };

describe('how precisely its address was found', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('found to the town only: said so in words, with a tag, and never a distance — only of a place with its own pin', async () => {
    expect(addressTownOnly({ locatedBy: 'pin', addressFoundTo: 'town' })).toBe(true);
    expect(addressTownOnly({ locatedBy: 'pin', addressFoundTo: 'street' })).toBe(false);
    expect(addressTownOnly({ locatedBy: 'address', addressFoundTo: 'town' })).toBe(false);
    expect(addressTownOnly({ locatedBy: 'pin' })).toBe(false);
    await act(async () => render(<PlacedFromAddressLine row={{ locatedBy: 'pin', addressFoundTo: 'town' }} />, host));
    expect(host.querySelector('.ctag')?.textContent).toBe(t('tower.network.addressTownOnly'));
    expect(host.textContent).toContain(t('tower.network.addressTownOnlyHint'));
    expect(host.textContent).not.toMatch(/km/);
  });

  it('found to the street: the distance, as before; a hub is spoken of as a hub', async () => {
    expect(pinFarKm({ locatedBy: 'pin', pinFromAddressKm: 3.2 })).toBe(3.2);
    await act(async () => render(<PlacedFromAddressLine kind="hub" row={{ locatedBy: 'pin', addressFoundTo: 'street', pinFromAddressKm: 3.2 }} />, host));
    expect(host.querySelector('.ctag')?.textContent).toBe(t('tower.network.pinFar', { km: '3.2' }));
    expect(host.textContent).toContain(t('tower.network.pinFarHintHub'));
    await act(async () => render(<PlacedFromAddressLine kind="hub" row={{ locatedBy: 'address' }} />, host));
    expect(host.textContent).toContain(t('tower.network.placedFromAddressHintHub'));
  });
});

describe('the two places on one small map', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('fits both, at the closest zoom they fit in', () => {
    const near = twoPlacesFit(moi, { lat: moi.lat + 0.0005, lng: moi.lng });
    expect(near.zoom).toBe(STATIC_ZOOM);
    const far = twoPlacesFit(westlands, moi);
    expect(far.zoom).toBeLessThan(STATIC_ZOOM);
    for (const d of [far.pin, far.address]) {
      expect(Math.abs(d.x)).toBeLessThanOrEqual(TWO_PLACES_HALF.x);
      expect(Math.abs(d.y)).toBeLessThanOrEqual(TWO_PLACES_HALF.y);
    }
    // With room enough, never farther out than the closest zoom.
    expect(twoPlacesFit(westlands, moi, { x: 1e9, y: 1e9 }).zoom).toBe(STATIC_ZOOM);
  });

  it('tells the two apart by shape and by words, never by colour alone', async () => {
    await act(async () => render(<TwoPlacesMap pin={westlands} address={moi} />, host));
    const pin = host.querySelector('.twr-places__mark--pin');
    const address = host.querySelector('.twr-places__mark--address');
    expect(pin?.textContent).toBe(t('tower.places.itsPin'));
    expect(address?.textContent).toBe(t('tower.places.itsAddress'));
    expect(host.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(t('tower.places.mapLabel', { address: t('tower.places.itsAddress') }));
    await act(async () => render(<TwoPlacesMap pin={westlands} address={moi} townOnly />, host));
    expect(host.querySelector('.twr-places__mark--address')?.textContent).toBe(t('tower.places.itsTown'));
    // The two marks keep two shapes in the console's sheet: the pin round, the address square.
    const css = readFileSync(join(__dirname, 'tower.css'), 'utf8').replace(/\r\n/g, '\n');
    const radius = (cls: string) => css.match(new RegExp(`\\.${cls} \\{[^}]*border-radius: ([^;]+);`))?.[1];
    expect(radius('twr-places__mark--pin')).toBe('999px');
    expect(radius('twr-places__mark--address')).toBe('2px');
  });

  it('is drawn only where it has its own pin and its address found a place', () => {
    expect(twoPlacesOf({ locatedBy: 'pin', location: westlands, addressPlace: moi, addressFoundTo: 'street' })).toEqual({ pin: westlands, address: moi, townOnly: false });
    expect(twoPlacesOf({ locatedBy: 'pin', location: westlands, addressPlace: moi })?.townOnly).toBe(true);
    expect(twoPlacesOf({ locatedBy: 'address', location: moi, addressPlace: moi })).toBeNull();
    expect(twoPlacesOf({ locatedBy: 'pin', location: westlands })).toBeNull();
  });

  it('a shop’s vetting row draws it beside its licence, once "Let them in" is opened — seen before it is confirmed', async () => {
    const Row = ({ row }: { row: ApprovalRow }) => {
      const kept = useKeptStore();
      return (
        <table>
          <tbody>
            <ApprovalRowView row={row} state={tower} actions={noActions} kept={kept} />
          </tbody>
        </table>
      );
    };
    await act(async () => render(<Row row={{ did: 'did:glos:two', shopName: 'Duka la Pini', status: 'KYC_PENDING', locatedBy: 'pin', location: westlands, addressPlace: moi, addressFoundTo: 'street', pinFromAddressKm: 2.4 } as ApprovalRow} />, host));
    const approve = () => withText(host, 'button', t('tower.approvals.approve')) as HTMLButtonElement | undefined;
    await tap(approve());
    expect(host.querySelector('.twr-places__mark--pin')).not.toBeNull();
    expect(host.textContent).toContain(t('tower.approvals.licenceUntil'));
    await act(async () => render(null, host));
    await act(async () => render(<Row row={{ did: 'did:glos:none', shopName: 'Duka Bila Anwani', status: 'KYC_PENDING', locatedBy: 'pin', location: westlands } as ApprovalRow} />, host));
    await tap(approve());
    expect(host.querySelector('.twr-places')).toBeNull();
  });
});

describe('a hub placed from its address, in the vetting queue', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const hub = (over: Partial<HubApplication>): HubApplication =>
    ({ mdpId: 'mdp_1', did: 'did:glos:hub', name: 'Ghala Anwani', country: 'KE', zones: ['HA1'], papers: { idCopyRef: 'id', licenceRef: 'tl', photoRefs: ['p'], submittedAt: '2026-12-09T08:00:00.000Z' }, ...over }) as HubApplication;
  const Row = ({ row }: { row: HubApplication }) => {
    const kept = useKeptStore();
    return (
      <table>
        <tbody>
          <HubApplicationRow row={row} state={tower} actions={noActions} kept={kept} />
        </tbody>
      </table>
    );
  };
  const approve = () => withText(host, 'button', t('tower.approvals.approve')) as HTMLButtonElement | undefined;

  it('reads a hub with no word of who placed it as its own pin: every hub before dropped one', () => {
    expect(hubPlaceOf({}).locatedBy).toBe('pin');
    expect(hubPlaceOf({ locatedBy: 'address' }).locatedBy).toBe('address');
  });

  it('holds "Let them in" until it drops its own pin, and says why; refusing is never held', async () => {
    await act(async () => render(<Row row={hub({ locatedBy: 'address', location: moi, addressPlace: moi, addressFoundTo: 'town' })} />, host));
    expect(approve()?.disabled).toBe(true);
    expect(host.textContent).toContain(t('tower.hubs.needsPin'));
    expect(host.textContent).toContain(t('tower.network.placedFromAddress'));
    expect((withText(host, 'button', t('tower.approvals.refuse')) as HTMLButtonElement).disabled).toBe(false);
    // Still where its address placed it: nothing to set beside it on the map.
    expect(host.querySelector('.twr-places')).toBeNull();
  });

  it('its pin dropped: let in as any hub, its pin beside its address on the map, and how far said', async () => {
    await act(async () => render(<Row row={hub({ locatedBy: 'pin', location: westlands, addressPlace: moi, addressFoundTo: 'street', pinFromAddressKm: 2.4 })} />, host));
    expect(approve()?.disabled).toBe(false);
    expect(host.textContent).not.toContain(t('tower.hubs.needsPin'));
    expect(host.textContent).toContain(t('tower.network.pinFar', { km: '2.4' }));
    expect(host.querySelector('.twr-places__mark--pin')?.textContent).toBe(t('tower.places.itsPin'));
    expect(host.querySelector('.twr-places__mark--address')?.textContent).toBe(t('tower.places.itsAddress'));
  });
});
