// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import type { GeoPoint } from '../geo';
import { PlacePicker } from './PlacePicker';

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
