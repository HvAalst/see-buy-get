// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { PlaceMapPin, PlaceMapProps } from './PlaceMap';

/*
 * 2026-12-26 — A MAP THAT MOVES UNDER SOMEBODY WATCHING IT (the Fleet app's live map), with a stand-in for the map library: a vehicle that moved is
 * moved, never drawn again under a finger; the view is framed once and left alone after that; and one followed stays in the middle.
 */
const lib = vi.hoisted(() => {
  const log: string[] = [];
  const at = (p: unknown) => (Array.isArray(p) ? p.map((n) => Number(n).toFixed(2)).join(',') : '');
  const handlers: Record<string, (e: unknown) => void> = {};
  let zoom = 2;
  const map = {
    setView: (p: unknown, z: number) => ((zoom = z), log.push(`view ${at(p)} @${z}`), map),
    panTo: (p: unknown) => (log.push(`pan ${at(p)}`), map),
    flyTo: (p: unknown) => (log.push(`fly ${at(p)}`), map),
    fitBounds: (b: { points: unknown[] }) => (log.push(`fit ${b.points.map(at).join(' ')}`), map),
    getZoom: () => zoom,
    on: (name: string, fn: (e: unknown) => void) => ((handlers[name] = fn), map),
    invalidateSize: () => undefined,
    remove: () => log.push('gone'),
  };
  const thing = () => {
    const x: Record<string, unknown> = {};
    for (const k of ['addTo', 'on', 'bindTooltip', 'clearLayers']) x[k] = () => x;
    return x;
  };
  const marker = (p: unknown, o: { icon: { html: string } }) => {
    // A mark with a sign in it is an element, a dot is words.
    const name = /lbl">([^<]*)/.exec((o.icon.html as unknown as Element).outerHTML ?? o.icon.html)![1];
    log.push(`draw ${name}`);
    const m = {
      icon: o.icon.html,
      click: () => undefined as void,
      on: (_: string, fn: () => void) => ((m.click = fn), m),
      addTo: () => m,
      setLatLng: (q: unknown) => (log.push(`move ${name} ${at(q)}`), m),
      setIcon: (i: { html: string }) => (log.push(`icon ${name}`), (m.icon = i.html), m),
      remove: () => log.push(`take ${name}`),
    };
    markers.set(name, m);
    void p;
    return m;
  };
  const markers = new Map<string, { icon: string; click: () => void }>();
  const L = { map: () => map, tileLayer: thing, layerGroup: thing, polyline: thing, marker, divIcon: (o: unknown) => o, latLngBounds: (points: unknown[]) => ({ points }), DomEvent: { stop: () => undefined } };
  return { log, handlers, markers, L };
});
vi.mock('leaflet', () => ({ default: lib.L }));
vi.mock('leaflet/dist/leaflet.css', () => ({}));

const { PlaceMapLeaflet } = await import('./PlaceMapLeaflet');
const { compassPoint } = await import('./PlaceMap');

let host: HTMLElement;
const draw = (p: Partial<PlaceMapProps>) => act(async () => render(<PlaceMapLeaflet label="Vehicles" {...p} />, host));
const said = () => lib.log.splice(0);
const pin = (id: string, lat: number, over: Partial<PlaceMapPin> = {}): PlaceMapPin => ({ id, label: id, point: { lat, lng: 32 }, ...over });
const touch = (type: string) => act(async () => void host.querySelector('.pmap-leaflet')!.dispatchEvent(new Event(type, { bubbles: true })));

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  lib.markers.clear();
  said();
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
});

describe('a mark with a sign in it', () => {
  it('is the app’s own sign, with its name as it is written', async () => {
    await draw({ pins: [pin('Shop <b>', 1, { icon: 'home' })] });
    const drawn = lib.markers.get('Shop &lt;b&gt;')!.icon as unknown as Element;
    expect(drawn.querySelector('.pmap-badge > svg')?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(drawn.querySelectorAll('.pmap-badge > svg path').length).toBeGreaterThan(0);
    expect(drawn.querySelector('b')).toBeNull();
  });

  it('is made without a second renderer: one inside the map’s effect took the app down on a developer’s machine (iconElement.ts)', () => {
    expect(readFileSync(join(__dirname, 'PlaceMapLeaflet.tsx'), 'utf8')).not.toMatch(/\brender\(|from 'preact';/);
  });
});

describe('a map somebody watches', () => {
  it('a vehicle that moved is moved: not drawn again, and the view stays where it is', async () => {
    await draw({ frame: 0, pins: [pin('A', 1), pin('B', 2)] });
    expect(said()).toEqual(['view 15.00,15.00 @2', 'draw A', 'draw B', 'fit 1.00,32.00 2.00,32.00']);
    await draw({ frame: 0, pins: [pin('A', 1.5), pin('B', 2)] });
    expect(said()).toEqual(['move A 1.50,32.00', 'move B 2.00,32.00']);
  });

  it('is framed again when a vehicle comes or goes, and when everyone is asked for', async () => {
    await draw({ frame: 0, pins: [pin('A', 1)] });
    said();
    await draw({ frame: 0, pins: [pin('A', 1), pin('B', 2)] });
    expect(said()).toEqual(['move A 1.00,32.00', 'draw B', 'fit 1.00,32.00 2.00,32.00']);
    await draw({ frame: 0, pins: [pin('B', 2)] });
    expect(said()).toEqual(['move B 2.00,32.00', 'take A', 'fit 2.00,32.00']);
    await draw({ frame: 1, pins: [pin('B', 2)] });
    expect(said()).toContain('fit 2.00,32.00');
  });

  it('moved by hand it is left alone, whatever comes or goes, until everyone is asked for', async () => {
    const onFollowEnd = vi.fn();
    await draw({ frame: 0, onFollowEnd, pins: [pin('A', 1)] });
    await act(async () => lib.handlers.dragstart({}));
    expect(onFollowEnd).toHaveBeenCalledTimes(1);
    said();
    await draw({ frame: 0, onFollowEnd, pins: [pin('A', 1), pin('B', 2)] });
    expect(said().filter((x) => x.startsWith('fit'))).toEqual([]);
    await draw({ frame: 1, onFollowEnd, pins: [pin('A', 1), pin('B', 2)] });
    expect(said()).toContain('fit 1.00,32.00 2.00,32.00');
    // The wheel is a hand too; a tap on the map is not.
    await touch('click');
    await draw({ frame: 1, onFollowEnd, pins: [pin('A', 1)] });
    expect(said()).toContain('fit 1.00,32.00');
    await touch('wheel');
    await draw({ frame: 1, onFollowEnd, pins: [pin('A', 1), pin('B', 2)] });
    expect(said().filter((x) => x.startsWith('fit'))).toEqual([]);
  });

  it('a warning on the road is on the map and does not decide how far out it looks; the next stop does', async () => {
    await draw({ frame: 0, pins: [pin('A', 1), pin('S', 3, { tone: 'stop' }), pin('W', 40, { tone: 'warn' })] });
    expect(said()).toContain('fit 1.00,32.00 3.00,32.00');
  });

  it('one followed is brought close and kept in the middle as it moves, at the zoom chosen; a tap does not fly there as well', async () => {
    const onPick = vi.fn();
    const watch = { frame: 0, onPick, onFollowEnd: () => undefined };
    await draw({ ...watch, pins: [pin('A', 1), pin('B', 2)] });
    said();
    lib.markers.get('A')!.click();
    expect(onPick).toHaveBeenCalledWith('A');
    expect(said()).toEqual([]);
    await draw({ ...watch, follow: 'A', selectedId: 'A', pins: [pin('A', 1), pin('B', 2)] });
    expect(said().filter((x) => !x.startsWith('move') && !x.startsWith('icon'))).toEqual(['view 1.00,32.00 @14']);
    await draw({ ...watch, follow: 'A', selectedId: 'A', pins: [pin('A', 1.2), pin('B', 2), pin('C', 9)] });
    expect(said().filter((x) => !x.startsWith('move'))).toEqual(['draw C', 'pan 1.20,32.00']);
  });

  it('says which way one is going, and draws one not heard as an open ring', async () => {
    await draw({ frame: 0, pins: [pin('A', 1, { heading: 92 }), pin('B', 2, { tone: 'quiet' })] });
    expect(lib.markers.get('A')!.icon).toContain('pmap-marker__way--2');
    expect(lib.markers.get('B')!.icon).toContain('pmap-marker__dot--quiet');
    expect(lib.markers.get('B')!.icon).not.toContain('__way');
    expect([0, 22, 23, 90, 180, 270, 337, 338, 360, -90].map(compassPoint)).toEqual([0, 0, 1, 2, 4, 6, 7, 0, 0, 6]);
  });
});

describe('a map as every other screen has it', () => {
  it('frames its points again when they change, and flies to the pin tapped', async () => {
    const onPick = vi.fn();
    await draw({ onPick, pins: [pin('A', 1), pin('B', 2)] });
    said();
    await draw({ onPick, pins: [pin('A', 1), pin('B', 2)] });
    expect(said().filter((x) => x.startsWith('fit') || x.startsWith('view'))).toEqual([]);
    await draw({ onPick, pins: [pin('A', 1), pin('B', 4)] });
    expect(said()).toContain('fit 1.00,32.00 4.00,32.00');
    lib.markers.get('B')!.click();
    expect(said()).toEqual(['fly 4.00,32.00']);
    expect(onPick).toHaveBeenCalledWith('B');
  });
});
