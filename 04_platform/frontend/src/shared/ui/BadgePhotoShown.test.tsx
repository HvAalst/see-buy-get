// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../i18n';
import { BadgePhotoShown, type BadgePhotoNow, type BadgePhotoRead } from './BadgePhotoShown';

/*
 * 2026-12-05 — THE BADGE PHOTO COUNTERS SEE NOW, on a page (the owner: "Improve as recommended"): the driver, and the office
 * of their fleet, see the face every counter is shown before it hands the driver anything, and whether SeeBuyGet compared it
 * with the driver's ID; only a picture carried in the answer is drawn; no answer is said as such; a new version reads again,
 * and an answer to an old one is never shown.
 */
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const CHECKED = '2026-12-05T09:30:00.000Z';

describe('the badge photo counters see now', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  /** Let an answer given land, and the page draw it. */
  const flush = async () => {
    for (let i = 0; i < 3; i += 1) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  };
  const show = async (read: BadgePhotoRead, version?: string) => {
    await act(async () => {
      render(<BadgePhotoShown read={read} name="Amos Kiprotich" version={version} whenPhoto={<p class="hint">not you?</p>} />, host);
    });
    await flush();
  };
  const text = () => host.textContent ?? '';
  const img = () => host.querySelector('img');

  it('says it is reading, then shows the face, the day it was compared with the ID, and what to do if it is not them', async () => {
    let answer: (v: BadgePhotoNow) => void = () => undefined;
    const read = vi.fn<BadgePhotoRead>(() => new Promise((r) => (answer = r)));
    await show(read);
    expect(text()).toBe(t('common.badgePhoto.reading'));
    expect(host.querySelector('[role="status"]')).not.toBeNull();
    await act(async () => answer({ photo: PNG, checkedAt: CHECKED }));
    await flush();
    expect(img()?.getAttribute('src')).toBe(PNG);
    expect(img()?.getAttribute('alt')).toBe(t('common.badgePhoto.alt', { name: 'Amos Kiprotich' }));
    expect(text()).toContain(t('common.badgePhoto.shownTitle'));
    expect(text()).toContain(t('common.badgePhoto.checked', { day: new Date(CHECKED).toLocaleDateString(readerLocale()) }));
    expect(text()).toContain('not you?');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('a face that came with the papers says so: nobody compared it later', async () => {
    await show(async () => ({ photo: PNG }));
    expect(img()).not.toBeNull();
    expect(text()).toContain(t('common.badgePhoto.fromPapers'));
    expect(text()).not.toContain(t('common.badgePhoto.checked', { day: '\u0000' }).split('\u0000')[0]);
  });

  it('no photo: counters see the name and the plate only — and nothing under it asks whether the face is theirs', async () => {
    await show(async () => ({}));
    expect(img()).toBeNull();
    expect(text()).toContain(t('common.badgePhoto.none'));
    expect(text()).not.toContain('not you?');
  });

  it('draws only a picture carried in the answer: an address to fetch is never drawn', async () => {
    await show(async () => ({ photo: 'https://example.test/face.png', checkedAt: CHECKED }));
    expect(img()).toBeNull();
    expect(text()).toContain(t('common.badgePhoto.none'));
    expect(text()).not.toContain('not you?');
  });

  it('no answer — no signal, or the read failing — is said, never a blank', async () => {
    await show(async () => null);
    expect(text()).toBe(t('common.badgePhoto.unread'));
    await act(async () => render(null, host));
    await show(() => Promise.reject(new Error('offline')));
    expect(text()).toBe(t('common.badgePhoto.unread'));
  });

  it('a new version reads again, and the answer to the old one is never shown', async () => {
    const answers: Array<(v: BadgePhotoNow) => void> = [];
    const read = vi.fn<BadgePhotoRead>(() => new Promise((r) => answers.push(r)));
    await show(read, 'one');
    await show(read, 'two');
    expect(read).toHaveBeenCalledTimes(2);
    // The old answer comes last: it is dropped.
    await act(async () => answers[1]({ photo: PNG, checkedAt: CHECKED }));
    await flush();
    await act(async () => answers[0]({}));
    await flush();
    expect(img()?.getAttribute('src')).toBe(PNG);
    // The same version again reads nothing more.
    await show(read, 'two');
    expect(read).toHaveBeenCalledTimes(2);
  });
});
