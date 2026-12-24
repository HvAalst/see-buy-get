// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { toPlaceWords } from '../../shared/placewords';
import { EMPTY_JOIN, roleById } from './logic';
import { JoinScreen } from './screens/JoinScreen';

/*
 * 2026-12-21 — THE SIGN-UP'S MAP HAS A SEARCH, as every map a place is put on (the owner: "Check for all places that need
 * similar update"): a street, a place or three words, looked for in the country being joined; the pin goes where it is found.
 */
const THERE = { lat: -1.1, lng: 36.9 };

describe('the sign-up’s where step has a search over its map', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const open = async () => {
    const setForm = vi.fn();
    const state = { role: roleById('pudo'), step: 'where', form: { ...EMPTY_JOIN, country: 'KE' }, busy: null, countries: [], countriesState: 'idle', issuedCode: null, points: [] } as never;
    await act(async () => render(<JoinScreen state={state} actions={{ setForm } as never} />, host));
    return setForm;
  };
  const look = async (value: string) => {
    const input = host.querySelector('#join-where-search') as HTMLInputElement;
    await act(async () => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      host.querySelector('form[data-join-search]')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  };

  it('three words put the pin on them, with nothing asked of the network', async () => {
    const fetching = vi.fn();
    vi.stubGlobal('fetch', fetching);
    const setForm = await open();
    expect((host.querySelector('#join-where-search') as HTMLInputElement).placeholder).toBe(t('place.pin.searchPh'));
    setForm.mockClear();
    fetching.mockClear();
    await look(toPlaceWords(THERE));
    const placed = setForm.mock.calls.map((c) => c[0]).find((p) => p.location);
    expect(toPlaceWords(placed.location)).toBe(toPlaceWords(THERE));
    expect(fetching.mock.calls.some((c) => String(c[0]).includes('/geocode'))).toBe(false);
  });

  it('a street is looked for in the country being joined; nothing found says so and puts no pin', async () => {
    const fetching = vi.fn(async () => new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetching);
    const setForm = await open();
    setForm.mockClear();
    fetching.mockClear();
    await look('Nowhere street');
    const asked = fetching.mock.calls.map((c) => String((c as unknown[])[0])).find((u) => u.includes('/v1/sbg/geocode'));
    expect(asked).toContain('q=Nowhere%20street');
    expect(asked).toContain('country=KE');
    expect(host.querySelector('[data-join-found="none"]')?.textContent).toBe(t('place.pin.notFound'));
    expect(setForm.mock.calls.some((c) => c[0].location)).toBe(false);
  });
});

describe('the Store app says its three words with the small speaker', () => {
  it('in the box that names them, not the wide pill', () => {
    // 2026-12-24 — the box is every app's own (PlaceBox): the address first, the words under it.
    const src = readFileSync('src/apps/vendor/screens/StoreScreen.tsx', 'utf8');
    expect(src).toMatch(/<PlaceBox\s+point=\{pin\}/);
    expect(src).toContain("wordsLabel={t('vendor.store.yourWords')}");
    expect(readFileSync('src/shared/ui/PlaceBox.tsx', 'utf8')).toMatch(/<PlaceWords compact /);
  });
});
