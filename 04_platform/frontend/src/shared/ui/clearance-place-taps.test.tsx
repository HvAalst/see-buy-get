// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import type { ClearancePlace } from '../clearancePlaces';
import type { PlaceMapProps } from './PlaceMap';

/*
 * 2026-12-28 — PICKING WHERE GOODS ARE CLEARED ON A MAP, tapped through as a finger does it: letters and a line, a sign on the map, a tap
 * beside the signs, a town that is no port, and words for a place that is not on the map.
 */
const LINES = ['P|KE|Mombasa|-4.053|39.622|KEMBA', 'A|KE|Moi International Airport|-4.035|39.594|MBA;Mombasa', 'B|KE,TZ|Lunga Lunga – Horohoro|-4.575|39.115', 'P|KE|Malindi|-3.214|40.123'];
const got = vi.hoisted(() => ({ list: true, map: null as unknown }));
vi.mock('../clearancePlaces', async (own) => {
  const real = await own<typeof import('../clearancePlaces')>();
  return { ...real, loadPlaces: async () => (got.list ? real.readPlaces(LINES) : null), loadActivity: async () => new Map([['port-ke-mombasa', { placeId: 'port-ke-mombasa', agents: 2, jobs: 1 }]]) };
});
// The map itself is Leaflet's: here, what it is handed, and a view of the coast told once.
vi.mock('./PlaceMap', async (own) => {
  const { useEffect } = await import('preact/hooks');
  const real = await own<typeof import('./PlaceMap')>();
  return {
    ...real,
    whereYouAre: async () => ({ state: 'off' as const }),
    PlaceMap: (p: PlaceMapProps) => {
      got.map = p;
      useEffect(() => p.onView?.({ south: -5, west: 38.5, north: -3, east: 40.5, width: 390, height: 500 }), []);
      return <div data-map>{p.pins?.map((x) => x.label).join('|')}</div>;
    },
  };
});
const lookedUp = vi.hoisted(() => vi.fn());
vi.mock('./PinOnMap', () => ({ lookUpPlace: () => lookedUp }));
const { ClearancePlaceSheet } = await import('./ClearancePlaceSheet');

let host: HTMLElement;
const chose = vi.fn();
const worded = vi.fn();
beforeEach(() => {
  got.list = true;
  chose.mockReset();
  worded.mockReset();
  lookedUp.mockReset();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));
const body = () => document.body;
const map = () => got.map as PlaceMapProps;
const lines = () => [...body().querySelectorAll('.optpick__row .opthelp__label')].map((x) => x.textContent);

function Field({ many = false }: { many?: boolean }) {
  const [open, setOpen] = useState(true);
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <>
      <ClearancePlaceSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Port, airport or border post"
        searchId="find"
        many={many}
        chosen={chosen}
        onChoose={(p: ClearancePlace) => {
          chose(p.placeId);
          setChosen((c) => (c.includes(p.placeId) ? c.filter((x) => x !== p.placeId) : many ? [...c, p.placeId] : [p.placeId]));
        }}
        onWords={worded}
      />
      <i>{open ? 'open' : 'shut'}</i>
    </>
  );
}
const draw = async (many = false) => {
  await act(async () => render(<Field many={many} />, host));
  await pause();
};
const type = (q: string) =>
  act(async () => {
    const i = body().querySelector('#find') as HTMLInputElement;
    i.value = q;
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
const enter = async () => {
  await act(async () => void body().querySelector('form.placesearch')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await pause();
};

describe('picking a port, an airport or a border post on the map', () => {
  it('opens on a map with the places in view, each with its own sign, and says how to pick one', async () => {
    await draw();
    expect(map().pins!.map((p) => [p.label, p.icon])).toEqual(expect.arrayContaining([['Mombasa', 'ship'], ['Lunga Lunga – Horohoro', 'barrier']]));
    expect(body().textContent).toContain(t('clearplace.idle'));
    for (const k of ['port', 'airport', 'border', 'inland'] as const) expect(body().querySelector('.placekinds')!.textContent).toContain(t(`clearplace.kind.${k}`));
  });

  it('a few letters give the places by that name, with what each is and who works there; a tap on one is the choice, and the sheet goes', async () => {
    await draw();
    await type('mom');
    expect(lines()).toEqual(['Mombasa', 'Moi International Airport']);
    expect(body().querySelector('.optpick__row')!.textContent).toContain(`${t('clearplace.kind.port')} · Kenya`);
    expect(body().querySelector('.optpick__row')!.textContent).toContain(t('clearplace.agents', { n: 2 }));
    await tap(withText(body(), '.opthelp__label', 'Mombasa'));
    expect(chose).toHaveBeenCalledWith('port-ke-mombasa');
    expect(host.querySelector('i')!.textContent).toBe('shut');
  });

  it('a sign tapped on the map shows its name first, and is chosen with “Use this place”', async () => {
    await draw();
    await act(async () => map().onPick!('border-ke-tz-lunga-lunga-horohoro'));
    expect(chose).not.toHaveBeenCalled();
    expect(body().querySelector('[data-place-chosen]')!.textContent).toContain('Lunga Lunga – Horohoro');
    expect(body().querySelector('[data-place-chosen]')!.textContent).toContain('Kenya / Tanzania');
    expect(body().querySelector('[data-place-chosen]')!.textContent).toContain(t('clearplace.agents', { n: 0 }));
    await tap(withText(body(), 'button', t('place.sheet.use')));
    expect(chose).toHaveBeenCalledWith('border-ke-tz-lunga-lunga-horohoro');
  });

  it('a tap beside the signs lists the nearest, with how far', async () => {
    await draw();
    await act(async () => map().onDrop!({ lat: -3.3, lng: 40.1 }));
    expect(lines()[0]).toBe('Malindi');
    expect(body().querySelector('.optpick__row')!.textContent).toContain(t('clearplace.away', { km: 10 }));
  });

  it('a town that is no port is looked up as a place, and the nearest to it are listed', async () => {
    lookedUp.mockResolvedValue({ location: { lat: -4.45, lng: 39.4 }, matched: 'Msambweni' });
    await draw();
    await type('Msambweni');
    expect(body().textContent).toContain(t('clearplace.none', { q: 'Msambweni' }));
    await enter();
    expect(lookedUp).toHaveBeenCalledWith('Msambweni');
    expect(body().textContent).toContain(t('clearplace.nearName', { where: 'Msambweni' }));
    expect(lines()[0]).toBe('Lunga Lunga – Horohoro');
  });

  it('what is not on the map is said in words, also where the list did not come', async () => {
    await draw();
    await type('Kipsigak');
    await tap(withText(body(), 'button', t('clearplace.words', { q: 'Kipsigak' })));
    expect(worded).toHaveBeenCalledWith('Kipsigak');
    expect(host.querySelector('i')!.textContent).toBe('shut');

    await act(async () => render(null, host));
    got.list = false;
    await draw();
    expect(body().textContent).toContain(t('clearplace.failed'));
    expect(withText(body(), 'button', t('common.retry'))).toBeTruthy();
    await type('Kipsigak');
    expect(withText(body(), 'button', t('clearplace.words', { q: 'Kipsigak' }))).toBeTruthy();
  });

  it('several: the sheet stays, a tap takes one off again, and “Done” closes it', async () => {
    await draw(true);
    await type('mom');
    await tap(withText(body(), '.opthelp__label', 'Mombasa'));
    expect(host.querySelector('i')!.textContent).toBe('open');
    expect(body().textContent).toContain(t('clearplace.chosen', { n: 1 }));
    await tap(withText(body(), 'button', t('clearplace.drop')));
    expect(chose.mock.calls.map((c) => c[0])).toEqual(['port-ke-mombasa', 'port-ke-mombasa']);
    await tap(withText(body(), 'button', t('common.done')));
    expect(host.querySelector('i')!.textContent).toBe('shut');
  });
});
