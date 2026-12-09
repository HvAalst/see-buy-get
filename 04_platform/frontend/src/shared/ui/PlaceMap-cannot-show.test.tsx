// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { mapCannotShow, PlaceMap, tilesCannotShow, TILES_FAILED_AT } from './PlaceMap';

/*
 * 2026-12-09 (w6-hub) — A MAP THAT CANNOT BE SHOWN HERE SAYS SO TO ITS SCREEN (thin data, East Africa first): offline, the map not
 * loaded, or its tiles not arriving. A sign-up then lets a shop go on from its typed address — never held on a map tile.
 */
describe('a map that cannot be shown here', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is offline, not loaded, or its tiles do not arrive — and only then', () => {
    expect(mapCannotShow({ online: true, mapError: false, tilesFailed: false })).toBe(false);
    expect(mapCannotShow({ online: false, mapError: false, tilesFailed: false })).toBe(true);
    expect(mapCannotShow({ online: true, mapError: true, tilesFailed: false })).toBe(true);
    expect(mapCannotShow({ online: true, mapError: false, tilesFailed: true })).toBe(true);
  });

  it('reads tiles as not arriving only when several failed and not one was drawn', () => {
    expect(tilesCannotShow(0, TILES_FAILED_AT - 1)).toBe(false);
    expect(tilesCannotShow(0, TILES_FAILED_AT)).toBe(true);
    // One tile drawn is a map that works, slowly: a pin can be dropped on it.
    expect(tilesCannotShow(1, TILES_FAILED_AT + 5)).toBe(false);
    // The tile map tells its wrapper, once.
    const leaflet = readFileSync(join(__dirname, 'PlaceMapLeaflet.tsx'), 'utf8');
    expect(leaflet).toMatch(/tiles\.on\('tileerror'/);
    expect(leaflet).toMatch(/tilesCannotShow\(loaded, failed\)/);
  });

  it('tells its screen while offline, and again when the connection is back', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    globalThis.localStorage?.removeItem('sbg:mapmode');
    const told: boolean[] = [];
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<PlaceMap label="Where" onDrop={() => undefined} findHere={false} onCannotShow={(c) => void told.push(c)} />, host));
    expect(told[told.length - 1]).toBe(true);
    await act(async () => void window.dispatchEvent(new Event('online')));
    expect(told[told.length - 1]).toBe(false);
    await act(async () => render(null, host));
    host.remove();
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  });
});
