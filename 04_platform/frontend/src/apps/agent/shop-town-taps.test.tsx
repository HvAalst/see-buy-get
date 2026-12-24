// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { LocationSheet } from './screens/HomeScreen';
import { toPlaceWords } from '../../shared/placewords';

/*
 * 2026-12-20 — THE SHOP'S OWN TOWN (the weaknesses of 12-20): the console's figures count a shop in the town it says. "Where your shop
 * is" offers the town its pin is in; the shop confirms it as it stands or corrects it, with or without moving its pin. A shop that
 * said its town is not offered the hint again, and an unchanged town is never sent.
 */
describe('the shop says its town under its pin', () => {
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
  const PIN = { lat: -1.2864, lng: 36.8172 };
  const field = () => host.ownerDocument.querySelector('#loc-city') as HTMLInputElement;
  const button = (key: 'agent.loc.save' | 'agent.loc.saveCity') => withText(host.ownerDocument.body, 'button', t(key)) as HTMLButtonElement | undefined;
  const type = async (value: string) =>
    act(async () => {
      field().value = value;
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
  const open = async (agent: Record<string, unknown>, setLocationPin = vi.fn(async () => undefined)) => {
    const state = { agent: { did: 'did:shop:1', location: PIN, ...agent }, busy: null } as never;
    await act(async () => render(<LocationSheet open onClose={() => undefined} state={state} actions={{ setLocationPin } as never} />, host));
    return setLocationPin;
  };

  it('offers the town its pin is in, with why; saved as it stands, it is confirmed with the pin unmoved', async () => {
    const save = await open({ cityFound: 'Nairobi' });
    expect(field().value).toBe('Nairobi');
    expect(host.ownerDocument.body.textContent).toContain(t('agent.loc.cityHint'));
    const confirm = button('agent.loc.saveCity')!;
    expect(confirm.disabled).toBe(false);
    await tap(confirm);
    expect(save).toHaveBeenCalledWith(PIN.lat, PIN.lng, 'Nairobi');
  });

  it('corrected, the town typed is sent tidied', async () => {
    const save = await open({ cityFound: 'Nairobi' });
    await type('  Thika ');
    await tap(button('agent.loc.saveCity')!);
    expect(save).toHaveBeenCalledWith(PIN.lat, PIN.lng, 'Thika');
  });

  it('a town already said: no hint, nothing to save until it changes, and an unchanged town is never sent', async () => {
    const save = await open({ city: 'Thika', cityFound: 'Nairobi' });
    expect(field().value).toBe('Thika');
    expect(host.ownerDocument.body.textContent).not.toContain(t('agent.loc.cityHint'));
    expect(button('agent.loc.saveCity')).toBeUndefined();
    const pinSave = button('agent.loc.save')!;
    expect(pinSave.disabled).toBe(true);
    await tap(pinSave);
    expect(save).not.toHaveBeenCalled();
  });

  it('no town found near the pin and none typed: nothing to save', async () => {
    await open({});
    expect(field().value).toBe('');
    expect(button('agent.loc.save')!.disabled).toBe(true);
  });
});

/*
 * 2026-12-21 — WHERE THE SHOP IS, on the map from edge to edge (the owner: "apply similar search as driver app so we can increase
 * the map size. Also the map and simple can be hidden … Read aloud only for three words is marginal"). One search on the map takes
 * a street, a place or three words; the shop's words sit in a box with a speaker beside them, never the wide pill.
 */
describe('the shop places itself on the full-screen map', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    // The phone can speak: the speaker is drawn.
    (window as unknown as { speechSynthesis: unknown }).speechSynthesis = { speak: vi.fn(), cancel: vi.fn(), speaking: false };
    (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = function () {};
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const PIN = { lat: -1.2864, lng: 36.8172 };
  const THERE = { lat: -1.1, lng: 36.9 };
  const body = () => host.ownerDocument.body;
  const search = () => body().querySelector('#loc-search') as HTMLInputElement;
  const words = () => body().querySelector('[data-place-chosen] .words--compact')?.textContent;
  const look = async (value: string) => {
    await act(async () => {
      search().value = value;
      search().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      body().querySelector('form.placesearch')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  };
  const open = async (geocodePlace = vi.fn(async () => null as unknown), more: Record<string, unknown> = {}) => {
    const setLocationPin = vi.fn(async () => undefined);
    const state = { agent: { did: 'did:shop:1', location: PIN, country: 'KE', city: 'Nairobi', ...more }, busy: null } as never;
    await act(async () => render(<LocationSheet open onClose={() => undefined} state={state} actions={{ setLocationPin, geocodePlace } as never} />, host));
    return { setLocationPin, geocodePlace };
  };
  const saveButton = () => withText(body(), 'button', t('agent.loc.save')) as HTMLButtonElement;

  it('the map fills the sheet, with the search on it and no Map/Simple switch', async () => {
    await open();
    expect(body().querySelector('.sheet--map .placefull__map .placesearch .placesearch__label')?.textContent).toBe(t('agent.loc.title'));
    expect(search().placeholder).toBe(t('agent.loc.searchPh'));
    expect(body().querySelector('.pmap-wrap--fill')).not.toBeNull();
    expect(body().querySelector('.pmap-toggle')).toBeNull();
    // The old separate three-words field is gone.
    expect(body().querySelector('#loc-words')).toBeNull();
  });

  it('the shop’s words sit in the box with a speaker named for a screen reader, not the wide pill', async () => {
    await open();
    expect(words()).toBe(toPlaceWords(PIN));
    const speaker = body().querySelector('[data-place-chosen] button.readaloud--icon') as HTMLButtonElement;
    expect(speaker.getAttribute('aria-label')).toBe(t('agent.loc.sayWords'));
    expect(speaker.textContent).toBe('');
  });

  // 2026-12-24 — the address before the three words, as in the Store app; a pin put elsewhere is not said to stand at it.
  it('the shop’s address is said first, until its pin is put somewhere else', async () => {
    await open(undefined, { physicalAddress: 'Moi Avenue 12, Nairobi' });
    const box = () => body().querySelector('[data-place-chosen]')!;
    expect(box().getAttribute('data-place-said')).toBe('address');
    expect(box().querySelector('.placechosen__name')?.textContent).toBe('Moi Avenue 12');
    expect(words()).toBe(toPlaceWords(PIN));
    await look(toPlaceWords(THERE));
    expect(box().getAttribute('data-place-said')).toBe('words');
    expect(box().textContent).not.toContain('Moi Avenue');
  });

  it('three words typed move the pin there without asking the search, and the pin can be saved', async () => {
    const { geocodePlace, setLocationPin } = await open();
    const there = toPlaceWords(THERE);
    await look(there);
    expect(geocodePlace).not.toHaveBeenCalled();
    expect(words()).toBe(there);
    expect(saveButton().disabled).toBe(false);
    await tap(saveButton());
    const [lat, lng] = setLocationPin.mock.calls[0] as unknown as [number, number];
    expect(toPlaceWords({ lat, lng })).toBe(there);
  });

  it('a street is looked for in the shop’s country; found, the pin goes there and says near what', async () => {
    const { geocodePlace } = await open(vi.fn(async () => ({ location: THERE, confidence: 'approx', matched: 'Kenyatta Avenue, Nairobi' })));
    await look('Kenyatta Avenue');
    expect(geocodePlace).toHaveBeenCalledWith('Kenyatta Avenue', ['KE']);
    expect(words()).toBe(toPlaceWords(THERE));
    expect(body().querySelector('[data-loc-found="near"]')?.textContent).toBe(t('agent.loc.foundNear', { where: 'Kenyatta Avenue, Nairobi' }));
  });

  it('nothing found: says so, and the pin stays where it was', async () => {
    await open();
    await look('Nowhere street');
    expect(body().querySelector('[data-loc-found="none"]')?.textContent).toBe(t('agent.loc.notFound'));
    expect(words()).toBe(toPlaceWords(PIN));
    expect(saveButton().disabled).toBe(true);
  });
});
