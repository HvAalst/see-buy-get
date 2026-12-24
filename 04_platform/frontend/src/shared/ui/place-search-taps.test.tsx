// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import type { GeoPoint } from '../geo';
import { resetConnectivity } from '../connectivity';
import { addressLines } from '../addressLines';
import { PlacePicker, type PlacePickerProps } from './PlacePicker';

/*
 * 2026-12-21 — THE FULL-SCREEN MAP HAS ITS OWN SEARCH (the owner: "It reads; type the name, but nowhere to type. Also the
 * map and simple switch is not necessary"). The name is typed at the top of the map's sheet and looked for; the pin goes
 * where it is found. No Map/Simple switch on it, and the words under the map say what is on the screen.
 */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

function Picker({ geocode, onPin }: { geocode: (q: string) => Promise<{ location: GeoPoint; confidence: 'exact' } | null>; onPin: (p: GeoPoint) => void }) {
  const [label, setLabel] = useState('');
  const [pin, setPin] = useState<GeoPoint | null>(null);
  return (
    <PlacePicker
      id="to"
      field={false}
      fieldLabel="Heading to"
      placeholder=""
      mapLabel="Tap the map"
      findLabel="Find it on the map"
      label={label}
      pin={pin}
      onLabel={setLabel}
      onPin={(p) => {
        setPin(p);
        onPin(p);
      }}
      geocode={geocode as never}
      noteText={(n) => `note:${n.kind}`}
    />
  );
}

describe('the full-screen map’s own search', () => {
  let host: HTMLElement = document.createElement('div');
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const searchButton = () => document.querySelector(`button[aria-label="${t('place.sheet.search')}"]`) as HTMLButtonElement | null;
  const button = (words: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === words);

  it('types the name on the map’s sheet, finds it, and puts the pin there; no Map/Simple switch', async () => {
    const geocode = vi.fn(async () => ({ location: { lat: 52.09, lng: 5.12 }, confidence: 'exact' as const }));
    const onPin = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<Picker geocode={geocode} onPin={onPin} />, host);
    });
    await act(async () => {
      button('Find it on the map')!.click();
    });
    await settle();
    const input = document.querySelector('#to-search') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(document.querySelector('.pmap-toggle')).toBeNull();
    // The map edge to edge, the search bar floating on it, saying what is being placed; no handle or title over the map.
    expect(document.querySelector('.sheet--map .placefull__map .placesearch .placesearch__label')?.textContent).toBe('Heading to');
    expect(document.querySelector('.sheet--map .sheet__title')).toBeNull();
    expect(document.querySelector('.pmap-wrap--fill')).toBeTruthy();
    expect(document.body.textContent).toContain(t('place.sheet.idle'));
    expect(searchButton()?.disabled).toBe(true);
    await act(async () => {
      input.value = 'Utrecht Centraal';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      searchButton()!.click();
    });
    await settle();
    expect(geocode).toHaveBeenCalledWith('Utrecht Centraal');
    expect(onPin).toHaveBeenCalledWith({ lat: 52.09, lng: 5.12 });
    // The place chosen stands apart from the words around it: its own box, its name in bold; "Found X." is not said again.
    const chosen = document.querySelector('[data-place-chosen]');
    expect(chosen?.querySelector('.placechosen__name')?.textContent).toBe('Utrecht Centraal');
    expect(chosen?.textContent).not.toContain('note:found');
    // Then "Use this place" leads and "Where I am now" steps back to a link.
    const use = button(t('place.sheet.use'))!;
    const here = button(t('place.sheet.here'))!;
    expect(use.disabled).toBe(false);
    expect(use.className).toContain('btn--primary');
    expect(here.className).toContain('btn--link');
    expect(use.compareDocumentPosition(here) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('before a place is chosen: no box, what to do, and "Where I am now" leads', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<Picker geocode={async () => null} onPin={vi.fn()} />, host);
    });
    await act(async () => {
      button('Find it on the map')!.click();
    });
    await settle();
    expect(document.querySelector('[data-place-chosen]')).toBeNull();
    expect(button(t('place.sheet.use'))).toBeUndefined();
    expect(button(t('place.sheet.here'))?.className).toContain('btn--outline');
  });
});

/*
 * 2026-12-23 — THE PLACE CHOSEN, ON THE FORM (the owner: "The found location should appear more prominent as how it appears in the
 * map once it is found … above the button"). The same box in every app; a small map of it only where the connection can spare one;
 * and a pin a name found goes when the name does. Every address is made up.
 */
describe('the place chosen, on the form it was looked for from', () => {
  let host: HTMLElement = document.createElement('div');
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    resetConnectivity();
  });
  const button = (words: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === words);
  const box = () => host.querySelector('[data-place-set] [data-place-chosen]');
  const type = async (value: string) => {
    const el = host.querySelector('#gate') as HTMLInputElement;
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  function Form({ over = {}, unpins = true, confidence = 'exact' }: { over?: Partial<PlacePickerProps>; unpins?: boolean; confidence?: 'exact' | 'approx' }) {
    const [label, setLabel] = useState('');
    const [pin, setPin] = useState<GeoPoint | null>(null);
    return (
      <PlacePicker
        id="gate"
        fieldLabel="The gate"
        placeholder=""
        mapLabel="Tap the map"
        findLabel="Find it on the map"
        label={label}
        pin={pin}
        onLabel={setLabel}
        onPin={setPin}
        {...(unpins ? { onUnpin: () => setPin(null) } : {})}
        geocode={async () => ({ location: { lat: 52.09, lng: 5.12 }, confidence, matched: 'Dorpsstraat 12, 1234 AB Voorbeeld, Nederland' })}
        noteText={(n) => `note:${n.kind}`}
        {...over}
      />
    );
  }
  const found = async (form: preact.JSX.Element) => {
    await act(async () => {
      render(form, host);
    });
    await type('Dorpsstraat 12');
    await act(async () => {
      button('Find it on the map')!.click();
    });
    await settle();
    await act(async () => {
      button(t('place.sheet.use'))!.click();
    });
  };

  it('stands above the button that changes it, said once; what it means here goes with it', async () => {
    await found(<Form over={{ chosenText: 'The truck is paid to here.' }} />);
    expect(box()!.querySelector('.placechosen__name')!.textContent).toBe('Dorpsstraat 12');
    expect(box()!.querySelector('.placechosen__rest')!.textContent).toBe('1234 AB Voorbeeld, Nederland');
    expect(box()!.textContent).toContain('The truck is paid to here.');
    expect(host.textContent).not.toContain('note:');
    const change = button(t('place.sheet.change'))!;
    expect(box()!.compareDocumentPosition(change) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button('Find it on the map')).toBeUndefined();
  });

  it('a place found only roughly still says so', async () => {
    await found(<Form confidence="approx" over={{ chosenText: 'never said' }} />);
    expect(box()!.textContent).toContain('note:found');
    expect(box()!.textContent).not.toContain('never said');
  });

  it('a small map of it where data is cheap, none on a phone that saves data; a tap on it opens the big one', async () => {
    vi.stubGlobal('navigator', { ...navigator, connection: { effectiveType: '4g', downlink: 10 } });
    await found(<Form />);
    const small = host.querySelector('[data-place-set] button .smap')?.closest('button') as HTMLButtonElement;
    expect(small.getAttribute('aria-label')).toBe(t('place.sheet.change'));
    await act(async () => {
      small.click();
    });
    await settle();
    expect(document.querySelector('.sheet--map')).not.toBeNull();
    await act(async () => {
      render(null, host);
    });
    vi.stubGlobal('navigator', { ...navigator, connection: { effectiveType: '4g', downlink: 10, saveData: true } });
    await found(<Form />);
    expect(box()).not.toBeNull();
    expect(host.querySelector('.smap')).toBeNull();
  });

  it('another name: the place the old one found is let go, and looked for again', async () => {
    await found(<Form />);
    await type('Kerkplein 3');
    expect(box()).toBeNull();
    expect(button('Find it on the map')).toBeTruthy();
    expect(host.textContent).toContain('note:idle');
  });

  it('a pin put by hand stays when it is given a name', async () => {
    const onUnpin = vi.fn();
    const by = { onUnpin, pin: { lat: 1, lng: 2 } as GeoPoint };
    await act(async () => {
      render(<Form over={by} />, host);
    });
    await type('The green gate');
    expect(onUnpin).not.toHaveBeenCalled();
    expect(box()!.querySelector('.placechosen__name')!.textContent).toBe('The green gate');
  });

  it('an address is split as an envelope has it; a house number written apart stays with its street', () => {
    expect(addressLines('Dorpsstraat 12, 1234 AB Voorbeeld, Nederland')).toEqual({ first: 'Dorpsstraat 12', rest: '1234 AB Voorbeeld, Nederland' });
    expect(addressLines('12, Example Avenue, Nairobi, Kenya')).toEqual({ first: '12, Example Avenue', rest: 'Nairobi, Kenya' });
    expect(addressLines('12B, Example Avenue')).toEqual({ first: '12B, Example Avenue', rest: '' });
    expect(addressLines('Westlands')).toEqual({ first: 'Westlands', rest: '' });
  });
});

/* A form whose pin outlives the name that found it saves a place nobody asked for: every screen with a picker lets it go. */
describe('every screen that looks a place up by its name', () => {
  it('lets the pin go with the name, by pinAfterRename or by onUnpin', () => {
    const src = 'src';
    const users = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).map((f) => ({ f: f.replace(/\\/g, '/'), s: readFileSync(join(src, f), 'utf8') })).filter(({ f, s }) => f !== 'shared/ui/PlacePicker.tsx' && s.includes('<PlacePicker'));
    expect(users.length).toBeGreaterThan(7);
    const lost = users.filter(({ s }) => {
      const pickers = s.split('<PlacePicker').slice(1).map((p) => p.slice(0, p.indexOf('/>', p.indexOf('noteText'))));
      return pickers.some((p) => !p.includes('onUnpin')) && !s.includes('pinAfterRename') && !s.includes('actions.setBoardPlace');
    });
    expect(lost.map(({ f }) => f)).toEqual([]);
  });
});
