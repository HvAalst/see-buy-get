// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from './i18n';
import { resetLaunchForTests } from './launch';
import { AppLayer } from './ui/AppLayer';

/*
 * 2026-12-30 — THE STEPS TO INSTALL, OPENED BY THE LINK THE END OF A SIGN-UP GIVES (`/fleet/?guide=1`): whoever follows it is not signed in
 * yet, and the menu that opens the guide on a link is only there once they are. Signed out it opens by itself, once; signed in it is
 * left for the menu, never opened twice.
 */
let host: HTMLElement;
const sheet = () => document.body.textContent?.includes(t('install.sheet.title', { app: 'Fleet' })) ?? false;
const draw = (el: preact.JSX.Element) => act(async () => render(el, host));

beforeEach(() => {
  resetLaunchForTests();
  localStorage.clear();
  window.history.replaceState(null, '', '/fleet/?guide=1');
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
  resetLaunchForTests();
  vi.restoreAllMocks();
});

describe('the guide to installing, asked for by a link', () => {
  it('opens by itself where nobody is signed in, and the address is put back clean so a reload does not repeat it', async () => {
    await draw(<AppLayer app="fleet" chats={null} />);
    expect(sheet()).toBe(true);
    expect(window.location.search).toBe('');
  });

  it('is left for the menu where somebody is signed in, and while that is not known yet', async () => {
    await draw(<AppLayer app="fleet" />);
    expect(sheet()).toBe(false);
    // Not known a moment ago, signed out now: what was asked for waited.
    await draw(<AppLayer app="fleet" chats={null} />);
    expect(sheet()).toBe(true);
  });

  it('the hub, which has no chats, says so itself at its sign-in; the Send app and a store’s developer keep theirs out of it', () => {
    const read = (app: string) => readFileSync(`src/apps/${app}/app.tsx`, 'utf8');
    expect(read('mdp').match(/<AppLayer app="mdp" signedOut \/>\s*<SignInScreen/g)).toHaveLength(1);
    expect(read('genesis')).toMatch(/<AppLayer app="send"[^\n]* signedOut=\{false\}/);
    expect(read('vendor')).toMatch(/<AppLayer app="vendor" chats=\{null\} signedOut=\{false\} \/>\s*<ConnectScreen/);
  });
});
