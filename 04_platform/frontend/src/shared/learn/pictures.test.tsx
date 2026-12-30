// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { setLocale, translatedLocales, wordsReady } from '../i18n';
import { LessonPicture, addPictureGroup, pictureOf, type PictureSet } from './pictures';

/*
 * 2026-12-14 — A PICTURE ON A LESSON'S PAGE (the owner: "include images when that is helpful"): drawn by the app from its own
 * parts, in the reader's language. Every picture draws in every language with words, never a word's key; it shows and does
 * nothing (hidden from a screen reader, which reads the page's words, and out of reach of a tap or the keyboard); an id that
 * is not a picture draws nothing.
 */
const GROUPS = import.meta.glob<{ PICTURES: PictureSet }>('./pictures/*.{ts,tsx}', { eager: true });
// Added as the console adds them all (apps/tower/screens/TrainingScreen.tsx).
for (const [path, m] of Object.entries(GROUPS)) addPictureGroup(/\/pictures\/([a-z]+)\./.exec(path)![1], () => Promise.resolve(m));
const ALL = Object.entries(GROUPS).flatMap(([path, m]) => {
  const group = /\/pictures\/([a-z]+)\./.exec(path)![1];
  return Object.entries(m.PICTURES).map(([name, draw]) => ({ id: `${group}.${name}`, draw }));
});
/** A word's key left standing where its words should be: `driver.door.code`. */
const KEY = /\b(?:common|agent|mdp|driver|fleet|tower|vehicles|learn|seller)\.[a-zA-Z]+(?:\.[a-zA-Z]+)*\b/;

describe('the pictures on a lesson’s pages', () => {
  let host: HTMLElement | null = null;
  afterEach(async () => {
    if (host) await act(async () => render(null, host!));
    host = null;
    document.body.innerHTML = '';
    setLocale('en');
  });

  it('each draws, in English and in every language written in, with words and never a word’s key', async () => {
    for (const locale of ['en', ...translatedLocales()]) {
      setLocale(locale as never);
      await wordsReady();
      for (const { id, draw } of ALL) {
        host = document.createElement('div');
        document.body.appendChild(host);
        await act(async () => render(draw(), host!));
        const text = host.textContent ?? '';
        expect(`${locale} ${id}: ${text.trim().length > 0}`).toBe(`${locale} ${id}: true`);
        expect(`${locale} ${id}: ${KEY.exec(text)?.[0] ?? 'words'}`).toBe(`${locale} ${id}: words`);
        await act(async () => render(null, host!));
      }
    }
    // Every picture in every language is one long test: it grows with each language, and says nothing about speed.
  }, 60_000);

  it('is named by its group and its name, and nothing else is a picture', () => {
    expect(pictureOf('driver.doorCode')).toEqual({ group: 'driver', name: 'doorCode' });
    expect(pictureOf('elsewhere.doorCode')).toBeNull();
    expect(pictureOf('driver')).toBeNull();
    expect(pictureOf('driver.door-code')).toBeNull();
  });

  it('shows and does nothing: hidden from a screen reader, out of reach of a tap; an unknown one draws nothing', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const first = ALL[0];
    if (first) {
      await act(async () => render(<LessonPicture id={first.id} />, host!));
      for (let i = 0; i < 5 && !host.querySelector('figure'); i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
      const figure = host.querySelector('figure.train__pic');
      expect(figure?.getAttribute('aria-hidden')).toBe('true');
      expect(figure?.hasAttribute('inert')).toBe(true);
    }
    await act(async () => render(<LessonPicture id="nowhere.atAll" />, host!));
    expect(host.querySelector('figure')).toBeNull();
  });

  // The console's To check reads an app's lesson; the console never loads the apps' screens sheet (classes.test), so an
  // app's picture is drawn there in a box of its own, with the apps' looks inside it and none of them outside.
  it('apart, as the console shows an app’s picture: in a shadow root with the apps’ looks, and nothing of it in the page', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const app = ALL.find((p) => !p.id.startsWith('staff.'))!;
    await act(async () => render(<LessonPicture id={app.id} apart />, host!));
    const box = () => host!.querySelector('.train__apart');
    const inside = () => box()?.shadowRoot?.querySelector('figure.train__pic') ?? null;
    for (let i = 0; i < 20 && !inside(); i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
    expect(inside()?.getAttribute('aria-hidden')).toBe('true');
    expect(inside()?.hasAttribute('inert')).toBe(true);
    expect(box()!.shadowRoot!.querySelector('style')).not.toBeNull();
    expect((inside()?.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(host.querySelector('figure')).toBeNull();
    expect(document.head.querySelectorAll('style').length).toBe(0);

    const root = box()!.shadowRoot!;
    await act(async () => render(null, host!));
    expect(root.querySelector('figure')).toBeNull();
  });

  // A phone app's service worker keeps every file the app is built with: an app is built with its own pictures, and the
  // staff lessons' (which bring the console's words) are in the console alone.
  it('each app adds its own pictures and no other app’s; the console adds them all', () => {
    const added = (file: string) => [...readFileSync(`src/${file}`, 'utf8').matchAll(/addPictureGroup\('([a-z]+)'/g)].map((m) => m[1]).sort();
    expect(readFileSync('src/shared/learn/pictures.tsx', 'utf8')).not.toMatch(/import\('\.\/pictures\//);
    expect(added('apps/agent/screens/HomeScreen.tsx')).toEqual(['float', 'returns', 'shop']);
    expect(added('apps/driver/screens/HomeScreen.tsx')).toEqual(['driver']);
    expect(added('apps/fleet/screens/DashboardScreen.tsx')).toEqual(['fleet']);
    expect(added('apps/mdp/screens/SettingsScreen.tsx')).toEqual(['hub']);
    expect(added('apps/business/screens/HomeScreen.tsx')).toEqual(['business']);
    expect(added('apps/vendor/seller/MyStorePage.tsx')).toEqual(['store']);
    expect(added('apps/tower/screens/TrainingScreen.tsx')).toEqual(['business', 'driver', 'fleet', 'float', 'hub', 'returns', 'shop', 'staff', 'store']);
  });
});
