// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { mapsLinkOf, placeNameOf } from '../../shared/conversation/sharedInLogic';
import { SharedInView } from '../../shared/conversation/SharedIn';
import { PlaceFromLinkSheet } from './screens/PlaceFromLink';
import { RouteSheet } from './screens/Routes';

/*
 * 2026-12-21 — A PLACE FROM GOOGLE MAPS (the owner: "select a destination in Google maps (it opens the app) and then import
 * that to our app"). Shared to the Driver app, a map link is offered as a place first; the place is read from its link,
 * shown, and one tap makes it where to or where from on the routes' own sheet. A link with no place offers the pin instead.
 */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const SHARED = { text: 'Gikomba Market https://maps.app.goo.gl/AbC123' };

describe('a Google Maps place shared to the Driver app', () => {
  let host: HTMLElement = document.createElement('div');
  const mount = async (node: ComponentChild) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(node, host);
    });
    await settle();
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const button = (words: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === words);
  const tap = async (b: Element | undefined) => {
    expect(b).toBeTruthy();
    await act(async () => {
      (b as HTMLElement).click();
    });
    await settle();
  };

  it('knows a Google map link from any other link, and the place’s name from the words beside it', () => {
    expect(mapsLinkOf(SHARED)).toBe('https://maps.app.goo.gl/AbC123');
    expect(mapsLinkOf({ url: 'https://www.google.co.ke/maps/place/Ruse/@43.8,25.9,12z' })).toBeTruthy();
    expect(mapsLinkOf({ text: 'see https://example.com/maps/x' })).toBeUndefined();
    expect(mapsLinkOf({ text: 'https://goo.gl/xyz' })).toBeUndefined();
    expect(mapsLinkOf({ text: 'https://google.com.evil.example/maps' })).toBeUndefined();
    expect(placeNameOf(SHARED)).toBe('Gikomba Market');
    expect(placeNameOf({ url: 'https://maps.app.goo.gl/x' })).toBe('');
  });

  it('the share sheet offers the place first, where the app takes places', async () => {
    const onPlace = vi.fn();
    const view = (place?: () => void) => (
      <SharedInView app="driver" link="https://maps.app.goo.gl/AbC123" message={SHARED.text} editing={false} threads={[]} loadError={null} busy={null} results={{}} last={null} copied={null} onEdit={vi.fn()} onStartEditing={vi.fn()} onPick={vi.fn()} onCopy={vi.fn()} onRetry={vi.fn()} onOpenChat={vi.fn()} onPlace={place} onClose={vi.fn()} />
    );
    await mount(view(onPlace));
    await tap(button(t('sharedIn.place.use')));
    expect(onPlace).toHaveBeenCalledTimes(1);
    await act(async () => {
      render(view(undefined), host);
    });
    expect(button(t('sharedIn.place.use'))).toBeUndefined();
  });

  it('reads the link, shows the place, and makes it where to or where from', async () => {
    const placeFromLink = vi.fn(async () => ({ place: { lat: -1.2834, lng: 36.835, label: 'Gikomba Market', found: 'link' as const } }));
    const onChoose = vi.fn();
    await mount(<PlaceFromLinkSheet link="https://maps.app.goo.gl/AbC123" name="" actions={{ placeFromLink }} onChoose={onChoose} onClose={vi.fn()} />);
    expect(placeFromLink).toHaveBeenCalledWith('https://maps.app.goo.gl/AbC123');
    expect(document.querySelector('[data-link-place]')?.getAttribute('data-link-place')).toBe('found');
    expect(document.body.textContent).toContain('Gikomba Market');
    expect(document.body.textContent).not.toContain(t('driver.linkPlace.byName'));
    await tap(button(t('driver.linkPlace.asFrom')));
    expect(onChoose).toHaveBeenCalledWith({ as: 'from', label: 'Gikomba Market', lat: -1.2834, lng: 36.835 });
  });

  it('a place found by its name alone says to check the pin, and takes the shared words as its name', async () => {
    const placeFromLink = vi.fn(async () => ({ place: { lat: 42.7, lng: 23.3, found: 'name' as const } }));
    const onChoose = vi.fn();
    await mount(<PlaceFromLinkSheet link="https://maps.google.com/?q=Sofia" name="Sofia Central Station" actions={{ placeFromLink }} onChoose={onChoose} onClose={vi.fn()} />);
    expect(document.body.textContent).toContain(t('driver.linkPlace.byName'));
    await tap(button(t('driver.linkPlace.asTo')));
    expect(onChoose).toHaveBeenCalledWith({ as: 'to', label: 'Sofia Central Station', lat: 42.7, lng: 23.3 });
  });

  it('a link holding no place says why and offers the pin, never a guessed place', async () => {
    const placeFromLink = vi.fn(async () => ({ failed: { code: 'NOT_FOUND', message: 'That map link holds no single place.', status: 404 } as never }));
    const onChoose = vi.fn();
    await mount(<PlaceFromLinkSheet link="https://www.google.com/maps/dir/A/B" name="" actions={{ placeFromLink }} onChoose={onChoose} onClose={vi.fn()} />);
    expect(document.querySelector('[data-link-place]')?.getAttribute('data-link-place')).toBe('none');
    expect(button(t('driver.linkPlace.asTo'))).toBeUndefined();
    await tap(button(t('driver.linkPlace.pinInstead')));
    expect(onChoose).toHaveBeenCalledWith(null);
  });

  it('the routes’ sheet opens with the place as where to, or as where from', async () => {
    const actions = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (o[k] ??= vi.fn(async () => null)) });
    await mount(<RouteSheet actions={actions as never} goes={false} onClose={vi.fn()} given={{ as: 'to', label: 'Gikomba Market', lat: -1.2834, lng: 36.835 }} />);
    expect((document.querySelector('#route-name') as HTMLInputElement).value).toBe('Gikomba Market');
    expect(document.querySelector('[data-route-start]')?.getAttribute('data-route-start')).toBe('here');
    // 2026-12-23 — the place is there: it is shown, and no second way to look for it stands under it.
    expect(document.querySelector('[data-place-set] .placechosen__name')?.textContent).toBe('Gikomba Market');
    expect(button(t('driver.route.changeTo'))).toBeTruthy();
    expect(document.querySelector('[data-route-gmaps]')).toBeNull();
    await act(async () => {
      render(null, host);
    });
    await mount(<RouteSheet actions={actions as never} goes={false} onClose={vi.fn()} given={{ as: 'from', label: 'Gikomba Market', lat: -1.2834, lng: 36.835 }} />);
    expect(document.querySelector('[data-route-start]')?.getAttribute('data-route-start')).toBe('named');
    expect((document.querySelector('#route-name') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('#route-from') as HTMLInputElement).value).toBe('Gikomba Market');
    // Nowhere to go yet: the way to Google Maps, on the name typed, and how to share the place back.
    const name = document.querySelector('#route-name') as HTMLInputElement;
    await act(async () => {
      name.value = 'City Park';
      name.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const gmaps = document.querySelector('[data-route-gmaps] a') as HTMLAnchorElement;
    expect(gmaps.textContent).toContain(t('driver.routes.gmaps'));
    expect(gmaps.getAttribute('href')).toBe('https://www.google.com/maps/search/?api=1&query=City%20Park');
    expect(document.querySelector('[data-route-gmaps]')?.textContent).toContain(t('driver.routes.gmapsHow'));
  });
});
