// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { InfoScreen } from './screens/InfoScreen';

/*
 * 2027-01-01 — A VERSION THAT COMES, on the page where the text is read (/terms/): a notice in the bell says "from 17 January", and the page it
 * opens has to say the same, with what changes and the new text to read before its day; and, read, that it does not count yet.
 */
const now = { key: 'terms', kind: 'terms', number: 3, title: 'Terms of use', body: 'Three days.', publishedAt: '2026-12-28T09:00:00.000Z', changeNote: 'Clearer words.', askAgain: false, path: '/terms/' };
const coming = { number: 4, title: 'Terms of use', startsOn: '2027-01-17', changeNote: 'A parcel waits 5 days.', askAgain: true };

let host: HTMLElement;
let served: Record<string, unknown>;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
const open = async () => {
  await act(async () => render(<InfoScreen page={{ kind: 'notice', which: 'terms' }} />, host));
  await settle();
};
beforeEach(() => {
  served = { '/documents/terms': { ...now, next: coming }, '/documents/terms/versions/4': { ...now, ...coming, body: 'Five days.', publishedAt: '2027-01-17T00:00:00.000Z' }, '/documents/terms/versions/3': { ...now, next: coming } };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const found = served[String(url).replace(/^.*\/v1\/sbg/, '')];
    return new Response(JSON.stringify(found ?? {}), { status: found ? 200 : 404, headers: { 'content-type': 'application/json' } });
  }));
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a version that was announced', () => {
  it('is said on top with its day and what changes, and can be read before it; read, it says that it does not count yet', async () => {
    await open();
    expect(host.textContent).toContain('Three days.');
    const said = host.querySelector('.pg__old')!.textContent!;
    expect(said).toContain('version 4');
    expect(host.querySelector('.pg__changed')!.textContent).toBe(t('pages.notice.comesNote', { note: coming.changeNote }));
    expect(said.replace(/\s/g, ' ')).toMatch(/17/);
    await tap(withText(host, 'button', t('pages.notice.readVersion', { number: 4 })));
    await settle();
    expect(host.textContent).toContain('Five days.');
    expect(host.querySelector('.pg__asof')!.textContent).not.toContain('published');
    expect(host.querySelectorAll('.pg__old')).toHaveLength(1);
    expect(host.querySelector('.pg__old')!.textContent).toContain('does not apply yet');
    await tap(withText(host, 'button', t('pages.notice.current')));
    await settle();
    expect(host.textContent).toContain('Three days.');
  });

  it('nothing is said where nothing comes', async () => {
    served['/documents/terms'] = now;
    await open();
    expect(host.querySelector('.pg__old')).toBeNull();
  });
});
