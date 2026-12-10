import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

/*
 * 2026-12-10 — ADDED TO THE HOME SCREEN, THE FRONT PAGE OPENS AS AN APP ON ITS TILES (the owner: the front page's native feel,
 * part 2): at the front page, in its own window, with the status bar in the top bar's colour and the splash in the page's own
 * ground — both the design's tokens, never a colour of their own.
 */
type Manifest = { start_url?: string; scope?: string; display?: string; theme_color?: string; background_color?: string };
let home: Manifest = {};

beforeAll(async () => {
  // Through a variable on purpose, as src/shared/manifest.test.ts does: the config is Node code outside the type-checked tree.
  const CONFIG = '../../../vite.config.ts';
  const config = (await import(/* @vite-ignore */ CONFIG)) as { manifestFor(id: string): Manifest };
  home = config.manifestFor('home');
}, 60_000);

const tokens = readFileSync('src/shared/tokens.css', 'utf8');
const token = (name: string) => (tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`)) ?? [])[1]?.toLowerCase();

describe('the front page, installed', () => {
  it('opens on the front page, standalone', () => {
    expect([home.start_url, home.scope, home.display]).toEqual(['/', '/', 'standalone']);
  });

  it('its status bar is the top bar’s surface and its splash the page’s paper: tokens both', () => {
    expect(token('bg')).toBe('#ffffff');
    expect(home.theme_color?.toLowerCase()).toBe(token('bg'));
    expect(home.background_color?.toLowerCase()).toBe(token('paper'));
    // The page's own status bar colour, before the manifest is read, is the same.
    expect(readFileSync('src/apps/home/index.html', 'utf8')).toContain(`<meta name="theme-color" content="${token('bg')}" />`);
  });
});
