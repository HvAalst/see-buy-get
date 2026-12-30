// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import '../../apps/fleet/english';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import type { LineEnd, LineReach, LineZoneAt, LineZones } from '../lineZones';
import type { PlaceMapProps } from './PlaceMap';

/*
 * 2026-12-30 — THE TWO ENDS OF A LINE, tapped through as a finger does it: a zone of the list under the button, a mark on the map, a tap
 * beside the marks, a town searched for, a place where nobody of ours is and one the map has no name for — and a line in a list that no
 * parcel goes on, put right.
 */
const NK = { lat: -0.3, lng: 36.07 };
const NB = { lat: -1.28, lng: 36.82 };
const LIST: LineZones = {
  zones: [
    { zone: 'Nairobi CBD', country: 'KE', centre: NB, shops: 9, hubs: 2 },
    { zone: 'Nakuru Town', country: 'KE', centre: NK, shops: 4, hubs: 1 },
  ],
  places: [{ kind: 'shop', name: 'Mama Njeri', zone: 'Nakuru Town', location: NK }],
};
const got = vi.hoisted(() => ({ maps: [] as unknown[] }));
vi.mock('./PlaceMap', async (own) => {
  const { useEffect } = await import('preact/hooks');
  const real = await own<typeof import('./PlaceMap')>();
  return {
    ...real,
    whereYouAre: async () => ({ state: 'off' as const }),
    PlaceMap: (p: PlaceMapProps) => {
      got.maps.push(p);
      useEffect(() => p.onView?.({ south: -3, west: 35, north: 1, east: 38, width: 390, height: 500 }), []);
      return <div data-map={p.onDrop ? 'pick' : 'show'}>{p.pins?.map((x) => x.label).join('|')}</div>;
    },
  };
});
const lookedUp = vi.hoisted(() => vi.fn());
vi.mock('./PinOnMap', () => ({ lookUpPlace: () => lookedUp }));
const { LineEndField, LinePreview, LineReachTools } = await import('./LineEnds');

let host: HTMLElement;
const at = vi.fn<(p: unknown) => Promise<LineZoneAt | null>>();
const chose = vi.fn();
const changed = vi.fn<(id: string, body: unknown) => Promise<string | null>>();
const reload = vi.fn();
beforeEach(() => {
  got.maps = [];
  for (const f of [at, chose, changed, reload, lookedUp]) f.mockReset();
  changed.mockResolvedValue(null);
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));
const body = () => document.body;
const map = () => got.maps.filter((m) => (m as PlaceMapProps).onDrop).pop() as PlaceMapProps;
const button = (words: string) => withText(body(), 'button', words);
const press = async (words: string) => {
  await tap(button(words));
  await pause();
};
const searchNow = async () => {
  await tap(withText(body(), '.placefull__panel button', t('place.sheet.search')));
  await pause();
};
const type = (id: string, q: string) =>
  act(async () => {
    const i = body().querySelector(`#${id}`) as HTMLInputElement;
    i.value = q;
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });

function Field({ list = LIST, start = { zone: '' } }: { list?: LineZones | null | 'failed'; start?: LineEnd }) {
  const [end, setEnd] = useState<LineEnd>(start);
  return (
    <LineEndField
      side="origin"
      label="From zone"
      value={end}
      onChange={(e) => {
        chose(e);
        setEnd(e);
      }}
      other="Nairobi CBD"
      held={{ list, reload }}
      at={at}
      countries={['KE']}
    />
  );
}
const draw = async (node = <Field />) => {
  await act(async () => render(node, host));
  await pause();
};

describe('one end of a line on the form', () => {
  it('has no box to type in: a button to the map, and the zones we are in, without the other end', async () => {
    await draw();
    expect(host.querySelector('input')).toBeNull();
    expect([...host.querySelectorAll('.lineend__zones button')].map((b) => b.textContent)).toEqual(['Nakuru Town']);
  });

  it('one tap on a zone chooses it, in the words its shops use, and says how many of ours are there', async () => {
    await draw();
    await press('Nakuru Town');
    expect(chose.mock.calls).toEqual([[{ zone: 'Nakuru Town', pin: NK }]]);
    expect(host.textContent).toContain('4 shops · 1 hub');
    expect(at).not.toHaveBeenCalled();
  });

  it('a mark on the map says its zone; “Use this zone” takes it', async () => {
    await draw();
    await press(t('linezone.choose'));
    await act(async () => map().onPick?.('zone:Nakuru Town'));
    expect(body().querySelector('[data-place-chosen]')?.textContent).toContain('4 shops · 1 hub');
    await press(t('linezone.use'));
    expect(chose.mock.calls).toEqual([[{ zone: 'Nakuru Town', pin: NK }]]);
    expect(at).not.toHaveBeenCalled();
  });

  it('a tap beside the marks asks which zone that is, and keeps the pin where it was tapped', async () => {
    const spot = { lat: -0.28, lng: 36.05 };
    at.mockResolvedValue({ zone: 'Nakuru Town', country: 'KE', shops: 4, hubs: 1, km: 2.1, others: [] });
    await draw();
    await press(t('linezone.choose'));
    await act(async () => map().onDrop?.(spot));
    await pause();
    expect(at).toHaveBeenCalledWith(spot);
    await press(t('linezone.use'));
    expect(chose.mock.calls).toEqual([[{ zone: 'Nakuru Town', pin: spot }]]);
  });

  it('where nobody of ours is, it is said, and the place keeps the name it has on the map', async () => {
    at.mockResolvedValue({ zone: 'Kisumu', country: 'KE', shops: 0, hubs: 0, others: [{ ...LIST.zones[1], km: 40 }] });
    await draw();
    await press(t('linezone.choose'));
    await act(async () => map().onDrop?.({ lat: -0.1, lng: 34.75 }));
    await pause();
    expect(body().textContent).toContain(t('linezone.empty'));
    expect(body().textContent).toContain(t('linezone.others'));
    await press(t('linezone.use'));
    expect(chose.mock.calls).toEqual([[{ zone: 'Kisumu', pin: { lat: -0.1, lng: 34.75 } }]]);
    expect(host.textContent).toContain(t('linezone.empty'));
  });

  it('only a place the map has no name for is typed, and not without a name', async () => {
    at.mockResolvedValue({ shops: 0, hubs: 0, others: [] });
    await draw();
    await press(t('linezone.choose'));
    await act(async () => map().onDrop?.({ lat: 1, lng: 37 }));
    await pause();
    expect((button(t('linezone.use')) as HTMLButtonElement).disabled).toBe(true);
    await type('line-origin-search-name', ' Loiyangalani ');
    await press(t('linezone.use'));
    expect(chose.mock.calls).toEqual([[{ zone: 'Loiyangalani', pin: { lat: 1, lng: 37 } }]]);
  });

  it('letters find our own zones; a town that is none of ours is looked up and asked about', async () => {
    lookedUp.mockResolvedValue({ location: { lat: -0.1, lng: 34.75 }, matched: 'Kisumu' });
    at.mockResolvedValue({ zone: 'Kisumu', shops: 0, hubs: 0, others: [] });
    await draw();
    await press(t('linezone.choose'));
    await type('line-origin-search', 'njeri');
    expect(body().querySelector('.optpick__row')?.textContent).toContain('Mama Njeri');
    await type('line-origin-search', 'Kisumu');
    expect(body().querySelector('.optpick__row')).toBeNull();
    await searchNow();
    expect(at).toHaveBeenCalledWith({ lat: -0.1, lng: 34.75 });
    expect(body().querySelector('[data-place-chosen]')?.textContent).toContain('Kisumu');
  });

  it('a town nobody knows says so, and an answer that did not come can be asked for again', async () => {
    lookedUp.mockResolvedValue(null);
    await draw();
    await press(t('linezone.choose'));
    await type('line-origin-search', 'Qwxz');
    await searchNow();
    expect(body().textContent).toContain(t('linezone.notFound', { q: 'Qwxz' }));
    at.mockResolvedValueOnce(null);
    await act(async () => map().onDrop?.(NB));
    await pause();
    expect(body().textContent).toContain(t('linezone.askFailed'));
    at.mockResolvedValueOnce({ zone: 'Nairobi CBD', shops: 9, hubs: 2, others: [] });
    await press(t('common.retry'));
    expect(body().querySelector('[data-place-chosen]')?.textContent).toContain('Nairobi CBD');
  });

  it('an earlier tap answered late says nothing about the later one', async () => {
    let late: (a: LineZoneAt) => void = () => {};
    at.mockReturnValueOnce(new Promise((r) => (late = r)));
    at.mockResolvedValueOnce({ zone: 'Nakuru Town', shops: 4, hubs: 1, others: [] });
    await draw();
    await press(t('linezone.choose'));
    await act(async () => map().onDrop?.(NB));
    await act(async () => map().onDrop?.(NK));
    await pause();
    await act(async () => late({ zone: 'Nairobi CBD', shops: 9, hubs: 2, others: [] }));
    expect(body().querySelector('[data-place-chosen]')?.textContent).toContain('Nakuru Town');
  });

  it('without our shops and hubs the map still answers a tap, and they can be asked for again', async () => {
    await draw(<Field list="failed" />);
    await press(t('linezone.choose'));
    expect(body().textContent).toContain(t('linezone.failed'));
    await press(t('common.retry'));
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('the line between its ends', () => {
  it('is drawn once both are known, and said to be no road', async () => {
    await draw(<LinePreview origin={{ zone: 'Nairobi CBD', pin: NB }} dest={{ zone: '' }} />);
    expect(host.querySelector('[data-map]')).toBeNull();
    await draw(<LinePreview origin={{ zone: 'Nairobi CBD', pin: NB }} dest={{ zone: 'Nakuru Town', pin: NK }} />);
    expect(host.querySelector('[data-map]')?.textContent).toBe('Nairobi CBD|Nakuru Town');
    expect(host.textContent).toContain(t('linezone.straight', { km: 137 }));
  });
});

describe('a line in a list', () => {
  const line = { corridorId: 'cor_1', name: 'Morning bus', originZone: 'nakuru', destZone: 'Nairobi CBD' };
  const reach = (mayChange: boolean): LineReach => ({ origin: { shops: 0, hubs: 0, mayChange }, dest: { shops: 9, hubs: 2, point: NB, mayChange } });
  const tools = (r: LineReach) => <LineReachTools line={line} reach={r} held={{ list: LIST, reload }} at={at} countries={['KE']} onChange={changed} />;

  it('with an end where nobody of ours is says so, and one tap opens the map to put it right', async () => {
    await draw(tools(reach(true)));
    expect(host.textContent).toContain(t('linezone.nobody', { zone: 'nakuru' }));
    await press(t('linezone.fix', { zone: 'nakuru' }));
    await act(async () => map().onPick?.('zone:Nakuru Town'));
    await press(t('linezone.use'));
    expect(changed.mock.calls).toEqual([['cor_1', { originZone: 'Nakuru Town', originPin: NK }]]);
  });

  it('says what the server said when the change was refused', async () => {
    changed.mockResolvedValue('This line is published.');
    await draw(tools(reach(true)));
    await press(t('linezone.fix', { zone: 'nakuru' }));
    await act(async () => map().onPick?.('zone:Nakuru Town'));
    await press(t('linezone.use'));
    expect(host.textContent).toContain('This line is published.');
  });

  it('that is not the reader’s to change has no button for it, and says whose it is', async () => {
    await draw(tools(reach(false)));
    expect(button(t('linezone.fix', { zone: 'nakuru' }))).toBeUndefined();
    expect(host.textContent).toContain(t('linezone.nobodyAsk'));
  });

  it('with both ends known is shown on the map with what is at each', async () => {
    await draw(tools({ origin: { shops: 4, hubs: 1, point: NK, mayChange: false }, dest: { shops: 9, hubs: 2, point: NB, mayChange: false }, km: 137 }));
    expect(host.querySelector('.note')).toBeNull();
    await press(t('linezone.see'));
    expect(body().querySelector('[role=dialog]')?.textContent).toContain('9 shops · 2 hubs');
  });
});
