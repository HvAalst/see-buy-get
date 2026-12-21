// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import type { GeoPoint } from '../geo';
import { toPlaceWords } from '../placewords';
import { tap, withText } from '../taps';
import { PinOnMap, type PlaceLookUp } from './PinOnMap';
import { PlaceMap } from './PlaceMap';

/*
 * 2026-12-21 — A PLACE PUT ON THE MAP, THE SAME IN EVERY APP (the owner, on the Business app's "Save a new place": "needs
 * optimization as well. Check for all places that need similar update"). On the form: a small map of the pin or that there is
 * none, and one button; the button opens the map from edge to edge with a search for a street, a place or three words.
 */
const THERE = { lat: -1.1, lng: 36.9 };

function Field({ lookUp, onPin }: { lookUp: PlaceLookUp; onPin: (p: GeoPoint) => void }) {
  const [pin, setPin] = useState<GeoPoint | null>(null);
  return (
    <PinOnMap
      id="pin-search"
      title="Where the hub is"
      mapLabel="Tap the map"
      pin={pin}
      onPin={(p) => {
        setPin(p);
        onPin(p);
      }}
      lookUp={lookUp}
    />
  );
}

describe('a place put on the map', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const body = () => host.ownerDocument.body;
  const search = () => body().querySelector('#pin-search') as HTMLInputElement;
  const look = async (value: string) => {
    await act(async () => {
      search().value = value;
      search().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      body().querySelector('form.placesearch')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  };
  const open = async (lookUp: PlaceLookUp = vi.fn(async () => null)) => {
    const onPin = vi.fn();
    await act(async () => render(<Field lookUp={lookUp} onPin={onPin} />, host));
    return onPin;
  };

  it('no pin yet: says so, and one button opens the map from edge to edge, named for what is placed, with no switch', async () => {
    await open();
    expect(body().querySelector('[data-pin-on-map]')?.getAttribute('data-pin-on-map')).toBe('none');
    expect(body().textContent).toContain(t('place.pin.none'));
    await tap(withText(body(), 'button', t('place.pin.put')));
    expect(body().querySelector('.sheet--map .placesearch__label')?.textContent).toBe('Where the hub is');
    expect(search().placeholder).toBe(t('place.pin.searchPh'));
    expect(body().querySelector('.pmap-wrap--fill')).not.toBeNull();
    expect(body().querySelector('.pmap-toggle')).toBeNull();
  });

  it('three words put the pin on them without a search; "Use this place" brings it back to the form, shown small', async () => {
    const lookUp = vi.fn(async () => null);
    const onPin = await open(lookUp);
    await tap(withText(body(), 'button', t('place.pin.put')));
    await look(toPlaceWords(THERE));
    expect(lookUp).not.toHaveBeenCalled();
    expect(onPin).toHaveBeenCalledTimes(1);
    expect(body().querySelector('[data-place-chosen]')).not.toBeNull();
    await tap(withText(body(), 'button', t('place.sheet.use')));
    expect(body().querySelector('.sheet--map')).toBeNull();
    expect(body().querySelector('[data-pin-on-map]')?.getAttribute('data-pin-on-map')).toBe('pinned');
    expect(withText(body(), 'button', t('place.pin.move'))).toBeDefined();
  });

  it('a street found: the pin goes there, with its name in the box and what to do next', async () => {
    const lookUp = vi.fn(async () => ({ location: THERE, matched: 'Kenyatta Avenue, Nairobi' }));
    const onPin = await open(lookUp);
    await tap(withText(body(), 'button', t('place.pin.put')));
    await look('Kenyatta Avenue');
    expect(lookUp).toHaveBeenCalledWith('Kenyatta Avenue');
    expect(onPin).toHaveBeenCalledWith(THERE);
    expect(body().querySelector('[data-place-chosen] .placechosen__name')?.textContent).toBe('Kenyatta Avenue, Nairobi');
    expect(body().querySelector('[data-pin-found="near"]')?.textContent).toBe(t('place.pin.near', { where: 'Kenyatta Avenue, Nairobi' }));
  });

  it('nothing found: says so, and no pin is put', async () => {
    const onPin = await open();
    await tap(withText(body(), 'button', t('place.pin.put')));
    await look('Nowhere street');
    expect(body().querySelector('[data-pin-found="none"]')?.textContent).toBe(t('place.pin.notFound'));
    expect(onPin).not.toHaveBeenCalled();
  });
});

/*
 * NO SMALL MAP TO DROP A PIN ON. A place set by hand is set on the full-screen map (PinOnMap, PlacePicker, MapSearchSheet).
 * The maps left with a drop are those where the map IS the list being chosen from — shops to send to or from, the sign-up's
 * where step — and a drop there marks where the person is, to sort the shops around it.
 */
const SRC = 'src';
function sources(dir = ''): string[] {
  return readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sources(rel);
    return /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [rel] : [];
  });
}
describe('a pin is put on the full-screen map', () => {
  it('no screen drops a pin on a small map, but where the map is the list of shops', () => {
    const dropping = sources()
      .filter((f) => f.startsWith('apps/'))
      .filter((f) => {
        const src = readFileSync(join(SRC, f), 'utf8');
        return [...src.matchAll(/<PlaceMap\b/g)].some((m) => /\bonDrop[=:]/.test(src.slice(m.index, src.indexOf('/>', m.index))));
      });
    expect(dropping.sort()).toEqual(['apps/agent/screens/AcceptScreen.tsx', 'apps/genesis/screens/SendScreen.tsx', 'apps/home/screens/JoinScreen.tsx', 'apps/vendor/screens/ShopPicker.tsx']);
  });
});

/*
 * THE MAP/SIMPLE SWITCH ONLY WHERE IT HELPS (the owner: "the map and simple can be hidden when not necessary"): offered where
 * the browser says the connection is thin, so a person can spare their data; otherwise the map alone.
 */
describe('the Map/Simple switch', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    Reflect.deleteProperty(navigator, 'connection');
    localStorage.clear();
  });
  const draw = async () => act(async () => render(<PlaceMap label="Map" pins={[]} />, host));

  it('is not shown on a good connection, or where the browser says nothing', async () => {
    await draw();
    expect(host.querySelector('.pmap-toggle')).toBeNull();
  });

  it('is shown where the connection is thin', async () => {
    Object.defineProperty(navigator, 'connection', { value: { effectiveType: '3g' }, configurable: true });
    await draw();
    expect(host.querySelector('.pmap-toggle')).not.toBeNull();
  });
});
