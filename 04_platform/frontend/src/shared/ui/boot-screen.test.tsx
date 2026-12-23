// @vitest-environment happy-dom
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { describe, expect, it } from 'vitest';
import { bootShell, VAN_APPS } from '../../../scripts/boot-shell.mjs';
import { SEND_SUMMARY, sendHead } from '../../../scripts/send-head.mjs';
import { BootScreen } from './BootScreen';

/*
 * 2026-12-24 — THE VAN WHILE AN APP OPENS (the owner: "wire in the gif when the apps are loading in place of the large app
 * icon"): in the page before any script, and in the app until it is ready. The same elements in both, so the van goes on.
 */
const read = (p: string) => readFileSync(join(p), 'utf8');
const pageOf = (app: string) => bootShell(read(`src/apps/${app}/index.html`), app);
const bodyOf = (html: string) => /<body>([\s\S]*?)<script/.exec(html)![1].trim();

describe('the van while an app opens', () => {
  it('stands in the page of every app people install, before its script, and on its opening screen', () => {
    expect([...VAN_APPS].sort()).toEqual(['agent', 'business', 'driver', 'fleet', 'genesis', 'mdp', 'vendor']);
    for (const app of VAN_APPS) {
      expect(bodyOf(pageOf(app)), app).toMatch(/^<div id="app"><div class="boot[^"]*" role="status"><picture class="boot__van">/);
      expect(read(`src/apps/${app}/app.tsx`), app).toMatch(/<BootScreen text=\{t\('/);
    }
    // The build writes it into the page, and the phone keeps the pictures.
    expect(read('vite.config.ts')).toMatch(/\n\s+bootShellPlugin\(\),/);
    expect(read('vite.config.ts')).toContain("'**/assets/van-*.{avif,webp}'");
  });

  it('is not in the console nor on the public pages, and a changed page is said loudly at build time', () => {
    for (const app of ['tower', 'home', 'partner']) expect(bootShell(read(`src/apps/${app}/index.html`), app)).toBe(read(`src/apps/${app}/index.html`));
    expect(() => bootShell('<html><body></body></html>', 'driver')).toThrow(/boot-shell/);
  });

  it('the app takes the page’s van over: the same picture goes on, and the words come under it', () => {
    const host = document.createElement('div');
    host.innerHTML = bodyOf(pageOf('driver')).replace('<div id="app">', '').replace(/<\/div>$/, '');
    const before = [...host.querySelectorAll('div, picture, source, img, p')];
    expect(before.map((e) => e.localName)).toEqual(['div', 'picture', 'source', 'source', 'img', 'p']);
    render(<BootScreen text="Getting your shift…" />, host);
    const after = [...host.querySelectorAll('div, picture, source, img, p')];
    expect(after.length).toBe(before.length);
    after.forEach((e, i) => expect(e).toBe(before[i]));
    expect(host.querySelector('[role="status"]')!.textContent).toBe('Getting your shift…');
    expect(host.querySelector('img')!.getAttribute('alt')).toBe('');
  });

  it('who asked for less movement gets the van standing still: asked first, before the moving one', () => {
    const host = document.createElement('div');
    render(<BootScreen text="x" />, host);
    const [first, second] = [...host.querySelectorAll('source')];
    expect(first.getAttribute('media')).toBe('(prefers-reduced-motion: reduce)');
    expect(first.getAttribute('srcset')).toMatch(/van-still.*\.webp/);
    expect(second.getAttribute('srcset')).toMatch(/van-moving.*\.avif/);
    expect(second.getAttribute('type')).toBe('image/avif');
    // A phone that reads neither source shows the still one.
    expect(host.querySelector('img')!.getAttribute('src')).toMatch(/van-still.*\.webp/);
  });

  it('weighs little: every app keeps both on the phone', () => {
    expect(statSync(join('src/shared/ui/van/van-moving.avif')).size).toBeLessThan(32_000);
    expect(statSync(join('src/shared/ui/van/van-still.webp')).size).toBeLessThan(14_000);
    // On a first visit it waits for the app's own code.
    expect(pageOf('driver')).toContain('fetchpriority="low"');
  });

  it('the Send page keeps the words read before the app starts; the van stands there only in the installed app', () => {
    const html = sendHead(pageOf('genesis'), 'https://seebuyget.example');
    expect(html).toContain(`<div id="app">${SEND_SUMMARY}<div class="boot boot--installed" role="status">`);
    const css = read('src/shared/screens.css').replace(/\s+/g, ' ');
    expect(css).toContain('.boot--installed { display: none; }');
    expect(css).toContain('@media (display-mode: standalone) { .boot--installed { display: flex; } .send-about { display: none; } }');
  });
});
