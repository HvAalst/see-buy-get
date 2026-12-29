// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { toPlaceWords } from '../../shared/placewords';
import { tap, withText } from '../../shared/taps';
import { ContactCardPanel } from './screens/ContactCardPanel';

/*
 * 2026-12-29 — THE GATE ON THE MAP, ON THE FORM THAT SAYS HOW TO REACH A COMPANY (the owner: "Can we fix the pin for the business
 * details? That would make navigation easier"): put on the full-screen map and saved by itself, without touching what is typed on the
 * form and not saved yet.
 */
const GATE = { lat: -1.327, lng: 36.871 };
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
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
const field = (label: string) => [...body().querySelectorAll('label')].find((l) => (l.textContent ?? '').startsWith(label))!.querySelector('input') as HTMLInputElement;

const draw = async (card: Record<string, unknown> | null, answer?: unknown) => {
  let kept = card;
  const api = {
    contactCard: vi.fn(async (_id: string) => ({ data: kept, error: null })),
    setContactCard: vi.fn(async (_id: string, b: Record<string, unknown>): Promise<unknown> => {
      if (answer) return answer;
      const { location, ...rest } = b;
      const next = { ...(kept ?? { entityId: 'ent_t', saidAt: '2026-12-29T08:00:00Z' }), ...rest, ...(location ? { location } : {}) } as Record<string, unknown>;
      if (location === null) delete next.location;
      kept = next;
      return { data: next, error: null };
    }),
  };
  const onPinned = vi.fn();
  await act(async () => render(<ContactCardPanel entityId="ent_t" who="Amina Yusuf" client={{ api } as never} onPinned={onPinned} />, host));
  await pause();
  return { api, onPinned };
};
const putPin = async () => {
  await tap(withText(body(), 'button', t('place.pin.put')));
  await act(async () => {
    const search = body().querySelector('#contact-gate-search') as HTMLInputElement;
    search.value = toPlaceWords(GATE);
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    body().querySelector('form.placesearch')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
};

describe('the gate of a company, on the map', () => {
  it('is saved by itself on "Use this place", and what is typed on the form stays', async () => {
    const { api, onPinned } = await draw(null);
    await act(async () => {
      const at = field(t('tower.contact.f.address'));
      at.value = 'Off Mombasa Road';
      at.dispatchEvent(new Event('input', { bubbles: true }));
      at.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await putPin();
    expect(api.setContactCard).not.toHaveBeenCalled();
    await tap(withText(body(), 'button', t('place.sheet.use')));
    await pause();
    expect(api.setContactCard).toHaveBeenCalledTimes(1);
    const sent = api.setContactCard.mock.calls[0][1];
    expect(Object.keys(sent).sort()).toEqual(['by', 'location']);
    expect((sent.location as { lat: number }).lat).toBeCloseTo(GATE.lat, 2);
    expect(body().querySelector('#contact-gate [role="status"]')?.textContent).toBe(t('tower.contact.pin.saved'));
    expect(onPinned).toHaveBeenCalledTimes(1);
    expect(field(t('tower.contact.f.address')).value).toBe('Off Mombasa Road');
  });

  it('left without "Use this place" is not put', async () => {
    const { api } = await draw({ entityId: 'ent_t', saidAt: '2026-12-29T08:00:00Z', location: GATE });
    expect(body().querySelector('#contact-gate [data-pin-on-map]')?.getAttribute('data-pin-on-map')).toBe('pinned');
    expect(api.setContactCard).not.toHaveBeenCalled();
  });

  it('is taken off in one tap', async () => {
    const { api, onPinned } = await draw({ entityId: 'ent_t', saidAt: '2026-12-29T08:00:00Z', location: GATE });
    await tap(withText(body(), 'button', t('tower.contact.pin.off')));
    await pause();
    expect(api.setContactCard.mock.calls[0][1]).toEqual({ location: null, by: 'Amina Yusuf' });
    expect(body().querySelector('#contact-gate [data-pin-on-map]')?.getAttribute('data-pin-on-map')).toBe('none');
    expect(body().querySelector('#contact-gate [role="status"]')?.textContent).toBe(t('tower.contact.pin.isOff'));
    expect(withText(body(), 'button', t('tower.contact.pin.off'))).toBeUndefined();
    expect(onPinned).toHaveBeenCalledTimes(1);
  });

  it('refused, says so beside the map and shows the pin as it stands', async () => {
    await draw(null, { data: undefined, error: { error: { code: 'FORBIDDEN', message: 'no' } } });
    await putPin();
    await tap(withText(body(), 'button', t('place.sheet.use')));
    await pause();
    expect(body().querySelector('#contact-gate [role="alert"]')).not.toBeNull();
    expect(body().querySelector('#contact-gate [data-pin-on-map]')?.getAttribute('data-pin-on-map')).toBe('none');
  });

  it('is the way there, in one tap, wherever the entry is read', () => {
    const read = (f: string) => readFileSync(`src/${f}`, 'utf8');
    expect(read('apps/home/screens/ProfileScreen.tsx')).toMatch(/contact\.location \? <OpenInMaps point=\{contact\.location\}/);
    expect(read('apps/home/screens/DirectoryScreen.tsx')).toMatch(/mapsNavUrl\(c\.location\)/);
    // A yard whose place is only its town's name has no gate to lead to.
    expect(read('apps/fleet/screens/YardsCard.tsx')).toMatch(/yard\.locationFrom === 'pin' \? <OpenInMaps/);
    expect(read('shared/account/IdDisputeCase.tsx')).toMatch(/<OpenInMaps point=\{ticket\.place\?\.location\}/);
  });
});
