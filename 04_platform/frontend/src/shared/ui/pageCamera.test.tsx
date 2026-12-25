// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { PhotoField } from './PhotoField';
import { cameraOnPage } from './usePageCamera';

/*
 * 2026-12-25 — A PHOTO IS TAKEN WITHOUT LEAVING THE PAGE (the owner, at a fleet's papers: "loosing the filled data when I take a picture
 * from within the app. It closes the sign up procedure and opens the homepage. I have to start all over again"). The phone's camera app
 * put the page in the background, and the phone threw it away. On a phone the photo is taken over the page; at a desk nothing changes.
 */
let host: HTMLElement;
let chooser: number;
let stopped: number;
let asked: MediaStreamConstraints[];

/** A phone (its pointer is a finger), or a desk; and a camera that opens, or is refused. */
function device({ phone, camera = 'opens' }: { phone: boolean; camera?: 'opens' | 'blocked' | 'none' }) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' && phone, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  const getUserMedia = (c: MediaStreamConstraints) => {
    asked.push(c);
    return camera === 'opens' ? Promise.resolve({ getTracks: () => [{ stop: () => void (stopped += 1) }] }) : Promise.reject(new Error('NotAllowedError'));
  };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: camera === 'none' ? undefined : { getUserMedia } });
}

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  chooser = 0;
  stopped = 0;
  asked = [];
  URL.createObjectURL = () => 'blob:made-up';
  URL.revokeObjectURL = () => undefined;
  // What the video shows, and the frame drawn from it.
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 1536 });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 2048 });
  Object.defineProperty(HTMLVideoElement.prototype, 'srcObject', { configurable: true, set: () => undefined, get: () => null });
  HTMLVideoElement.prototype.play = () => Promise.resolve();
  HTMLCanvasElement.prototype.getContext = (() => ({ drawImage: () => undefined })) as never;
  HTMLCanvasElement.prototype.toBlob = function (done: BlobCallback) {
    done(new Blob(['frame'], { type: 'image/jpeg' }));
  };
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.unstubAllGlobals();
});

/** The field drawn; a click that reaches the input and is not stopped opens the phone's camera app (or a desk's file chooser). */
async function field(upload: (f: File) => Promise<string>, onCapture: (id: string) => void) {
  await act(async () => render(<PhotoField id="paper" value="" label="Take a photo" upload={upload} onCapture={onCapture} />, host));
  host.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id === 'paper' && !e.defaultPrevented) chooser += 1;
  });
}
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 5))));

describe('taking a photo on a phone', () => {
  it('opens the camera over the page — never the phone’s camera app — and hands over what was taken', async () => {
    device({ phone: true });
    const sent: File[] = [];
    const kept: string[] = [];
    await field(async (f) => (sent.push(f), 'med_1'), (id) => kept.push(id));
    await tap(withText(host, 'button', 'Take a photo'));
    await settle();
    expect(chooser).toBe(0);
    expect(host.querySelector('.scanner')?.getAttribute('aria-label')).toBe('Take a photo');
    // The camera at the back, and as sharp as a photo is kept: unasked, a phone answers with a picture too coarse to read a paper from.
    const video = asked[0].video as MediaTrackConstraints;
    expect(video.facingMode).toEqual({ ideal: 'environment' });
    expect((video.width as { ideal: number }).ideal).toBeGreaterThanOrEqual(1920);
    await tap(host.querySelector('.camera__shutter'));
    await settle();
    expect([sent.length, sent[0]?.type, sent[0]?.size]).toEqual([1, 'image/jpeg', 5]);
    expect(kept).toEqual(['med_1']);
    // The camera is closed and switched off.
    expect(host.querySelector('.scanner')).toBeNull();
    expect(stopped).toBeGreaterThan(0);
  });

  it('closed without a photo, the page is as it was', async () => {
    device({ phone: true });
    const sent: File[] = [];
    await field(async (f) => (sent.push(f), 'med_1'), () => undefined);
    await tap(withText(host, 'button', 'Take a photo'));
    await settle();
    await tap(host.querySelector('.scanner__x'));
    expect([host.querySelector('.scanner'), sent.length, chooser]).toEqual([null, 0, 0]);
    expect(stopped).toBeGreaterThan(0);
  });

  it('a camera that is blocked says so, and leads to the phone’s own camera: never a dead end', async () => {
    device({ phone: true, camera: 'blocked' });
    await field(async () => 'med_1', () => undefined);
    await tap(withText(host, 'button', 'Take a photo'));
    await settle();
    expect(host.textContent).toContain(t('common.chat.photo.camera.blocked'));
    expect(host.textContent).toContain(t('photo.ownCameraDetail'));
    expect(chooser).toBe(0);
    await tap(withText(host, 'button', t('photo.ownCamera')));
    expect(chooser).toBe(1);
    expect(host.querySelector('.scanner')).toBeNull();
    // Asked for again, the page's own camera is tried again: it may have been allowed since.
    await tap(withText(host, 'button', 'Take a photo'));
    expect([chooser, Boolean(host.querySelector('.scanner'))]).toEqual([1, true]);
  });
});

describe('where the page’s own camera is not what is wanted', () => {
  it('at a desk the file chooser opens, as before; so does the phone’s camera where the page may have none', async () => {
    device({ phone: false });
    expect(cameraOnPage()).toBe(false);
    await field(async () => 'med_1', () => undefined);
    await tap(withText(host, 'button', 'Take a photo'));
    expect([chooser, host.querySelector('.scanner')]).toEqual([1, null]);
    device({ phone: true, camera: 'none' });
    expect(cameraOnPage()).toBe(false);
    await tap(withText(host, 'button', 'Take a photo'));
    expect([chooser, host.querySelector('.scanner')]).toEqual([2, null]);
  });
});

describe('every button that takes a photo', () => {
  const under = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'node_modules' ? [] : under(join(dir, e.name))) : /\.tsx$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name).replace(/\\/g, '/')] : []));
  const inputs = ['src/apps', 'src/shared'].flatMap(under).flatMap((path) => {
    const text = readFileSync(path, 'utf8');
    return [...text.matchAll(/<input\b[\s\S]*?\/>/g)].map((m) => m[0]).filter((el) => /\bcapture=/.test(el)).map((el) => ({ path, el, text }));
  });

  it('is found, and takes it with the page’s own camera on a phone — in every app', () => {
    expect(inputs.length).toBeGreaterThanOrEqual(9);
    const leaves = inputs.filter(({ el, text }) => !/\.tap(\}|\()/.test(el) || !/\{\w+\.view\}/.test(text)).map(({ path, el }) => `${path}: ${el.slice(0, 90)}`);
    expect(leaves).toEqual([]);
  });

  it('draws the camera outside a label: inside one, every tap on it would open the input again', () => {
    const inside = [...new Set(inputs.map((i) => i.path))].filter((path) => [...readFileSync(path, 'utf8').matchAll(/<label\b[\s\S]*?<\/label>/g)].some((m) => /\{\w*[cC]amera\.view\}/.test(m[0])));
    expect(inside).toEqual([]);
  });
});
