// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { withText } from '../../shared/taps';
import { STATIC_ZOOM } from '../../shared/ui/StaticMap';
import { PlacedFromAddressLine } from './screens/PlacedFromAddress';
import { JoinSteps } from './screens/JoinSteps';
import { HubApplicationRow } from './screens/QueuesScreen';
import { TwoPlacesMap, twoPlacesFit, TWO_PLACES_HALF } from './screens/TwoPlacesMap';
import { addressTownOnly, pinFarKm } from './network';
import { keepJoin, type JoinSheet } from './joinSteps';
import { hubPlaceOf, twoPlacesOf, type HubApplication } from './queues';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-09 (w6-hub round 2) — A PLACE'S OWN PIN BESIDE WHERE ITS ADDRESS PLACES IT, as staff vetting it see them.
 *  - How precisely the address was found is kept: "Pin N km from its address" only against a place found to the street; for a place
 *    found to the town only, "Address found to the town only" instead of a distance (a town's middle is no place to measure from).
 *  - The map in the steps for letting somebody in (JoinSteps, the place) shows both places: told apart by shape and by words, never by colour alone.
 *  - A hub that signed up from its address is approved only once it has dropped its own pin, as a shop.
 */
const tower = { busyId: null } as unknown as TowerState;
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

  it('the steps for letting somebody in draw it at the place, beside their photos; not where there is nothing to set beside it', async () => {
    const draw = async (place: Partial<NonNullable<JoinSheet['place']>>) => {
      const who = 'hub~mdp_two';
      const sheet = { who, kind: 'hub', name: 'Ghala la Pini', country: 'KE', numberHeld: false, idPhoto: 'med_id', licencePhoto: 'med_licence', placePhotos: [], recordToCheck: false, place: { address: 'Moi Avenue 1', by: 'pin', at: westlands, ...place } } as unknown as JoinSheet;
      // The card and the licence were looked at: it opens at the place.
      keepJoin('Amina', who, { sameName: true, numberEnd: '', idValid: 'yes', licenceSame: true, licenceUntil: '', recordClear: false, why: '' });
      await act(async () => render(null, host));
      const client = { api: { whoJoins: async () => ({ data: sheet, error: null }) } };
      await act(async () => render(<JoinSteps state={{ ...tower, catalogue: null, who: { name: 'Amina' } } as unknown as TowerState} actions={{ client: () => client } as unknown as TowerActions} who={who} onLeave={() => undefined} />, host));
      await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
      expect(host.textContent).toContain(t('tower.jn.place.q.hub'));
    };
    await draw({ addressPlace: moi, foundTo: 'street', farKm: 2.4 });
    expect(host.querySelector('.twr-places__mark--pin')?.textContent).toBe(t('tower.places.itsPin'));
    expect(host.querySelector('.twr-places__mark--address')?.textContent).toBe(t('tower.places.itsAddress'));
    expect(host.textContent).toContain(t('tower.network.pinFar', { km: '2.4' }));
    await draw({});
    expect(host.querySelector('.twr-places')).toBeNull();
    keepJoin('Amina', 'hub~mdp_two', null);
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
  const draw = (row: HubApplication) =>
    act(async () =>
      render(
        <table>
          <tbody>
            <HubApplicationRow row={row} state={tower} />
          </tbody>
        </table>,
        host,
      ),
    );

  it('reads a hub with no word of who placed it as its own pin: every hub before dropped one', () => {
    expect(hubPlaceOf({}).locatedBy).toBe('pin');
    expect(hubPlaceOf({ locatedBy: 'address' }).locatedBy).toBe('address');
  });

  it('says that it has to drop its own pin first; the way into its steps is there all the same', async () => {
    await draw(hub({ locatedBy: 'address', location: moi, addressPlace: moi, addressFoundTo: 'town' }));
    expect(host.textContent).toContain(t('tower.hubs.needsPin'));
    expect(host.textContent).toContain(t('tower.network.placedFromAddress'));
    expect((withText(host, 'button', t('tower.jn.go')) as HTMLButtonElement).disabled).toBe(false);
  });

  it('its pin dropped: nothing waits for it, and how far it is from its address is said', async () => {
    await draw(hub({ locatedBy: 'pin', location: westlands, addressPlace: moi, addressFoundTo: 'street', pinFromAddressKm: 2.4 }));
    expect(host.textContent).not.toContain(t('tower.hubs.needsPin'));
    expect(host.textContent).toContain(t('tower.network.pinFar', { km: '2.4' }));
  });
});
