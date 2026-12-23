// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { ScreenTitle } from '../../apps/driver/screens/ScreenTitle';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { hiddenCount, hide } from '../tips';
import { AccountMenu } from './AccountMenu';

/*
 * 2026-12-23 — THE READ-ALOUD AND THE TIPS, OUT OF THE WAY (the owner: "The read aloud and show the tips are too dominant and in
 * the wrong place"). Held to here:
 *  - tips put away come back from the menu under the person's picture, in every app that has them, asked for by the id the screens
 *    keep them under — the menu asked by the person's own id and so never offered them;
 *  - in the Driver app the speaker is a small button beside the screen's name; the wide one stands only at the very end of a
 *    screen that has no name.
 */
const api = { account: { personId: 'p1', displayName: 'Amina' }, error: null, busy: null } as never;
const files = (dir: string) => (readdirSync(join('src', dir), { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).map((f) => join('src', dir, f));
const read = (f: string) => readFileSync(f, 'utf8');

describe('tips put away', () => {
  let host = document.createElement('div');
  const mount = async (tips?: string) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<AccountMenu api={api} app="driver" onSignOut={() => undefined} tips={tips} />, host);
    });
    await tap(document.querySelector('.acct__btn'));
  };
  const row = () => withText(document, '.acct__foot button', t('common.tips.restoreOne'));
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('come back from the menu, for whoever the screens keep them for', async () => {
    hide('did:driver:x', 'driver.route.how');
    await mount('did:driver:x');
    await tap(row());
    expect(hiddenCount('did:driver:x')).toBe(0);
    expect(row()).toBeUndefined();
  });

  it('are not offered where none is put away', async () => {
    await mount('did:driver:x');
    expect(document.querySelector('.acct__foot')).not.toBeNull();
    expect(row()).toBeUndefined();
  });

  for (const app of ['driver', 'fleet', 'agent', 'mdp', 'vendor']) {
    it(`${app}: the menu asks by the same id as every tip on its screens`, () => {
      const ids = new Set(files(`apps/${app}`).flatMap((f) => [...read(f).matchAll(/<Explainer(?:Block)?\s+who=\{(state\.[^}]+)\}/g)].map((m) => m[1])));
      expect([...ids]).toHaveLength(1);
      const asked = [...read(`src/apps/${app}/app.tsx`).matchAll(/\btips=\{(state\.[^}]+)\}/g)].map((m) => m[1]);
      // The account menu; and in a shop and a hub, the menu of a person who works there.
      expect(asked).toHaveLength(app === 'agent' || app === 'mdp' ? 2 : 1);
      expect(new Set(asked)).toEqual(ids);
    });
  }

  it('no Driver or Fleet screen carries the way back itself', () => {
    expect([...files('apps/driver'), ...files('apps/fleet')].filter((f) => read(f).includes('ExplainerReset'))).toEqual([]);
  });
});

describe('the speaker', () => {
  it('stands small beside the screen’s name in the Driver app, and is not drawn on a phone that cannot speak', async () => {
    const host = document.createElement('div');
    const draw = () => act(async () => render(<ScreenTitle title="Where are you going?" aloud={() => 'x'} />, host));
    await draw();
    expect(host.querySelector('h1')!.textContent).toBe('Where are you going?');
    expect(host.querySelector('button')).toBeNull();
    render(null, host);
    const w = window as unknown as Record<string, unknown>;
    w.speechSynthesis = { speaking: false, cancel() {}, speak() {} };
    w.SpeechSynthesisUtterance = function () {};
    await draw();
    const speaker = host.querySelector('.scr__head .readaloud--icon')!;
    expect(speaker.getAttribute('aria-label')).toBe(t('driver.readAloud'));
    expect(speaker.textContent).toBe('');
    render(null, host);
    delete w.speechSynthesis;
    delete w.SpeechSynthesisUtterance;
  });

  it('is never the wide one on a Driver screen that has a name, but at the very end of one that has none', () => {
    const wide = files('apps/driver').filter((f) => /<ReadAloud(?! compact)/.test(read(f))).map((f) => f.split(/[\\/]/).pop());
    expect(wide.sort()).toEqual(['EarningsScreen.tsx', 'HomeScreen.tsx']);
    for (const f of files('apps/driver').filter((x) => /<h1 class="scr__title">/.test(read(x)))) expect(read(f)).not.toContain('<ReadAloud text');
  });

  it('has no fill at the foot of a screen until it speaks', () => {
    const css = read('src/shared/screens.css');
    expect(css).toMatch(/\.scr__foot > \.readaloud:not\(\.readaloud--on\) \{[^}]*background: none;[^}]*border-color: transparent;/);
  });
});
