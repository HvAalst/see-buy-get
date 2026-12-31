// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { signInEnded, type SbgError } from '../../lib/sbg';
import { t } from '../i18n';
import { useSignInAgain } from '../signInAgain';
import { tap } from '../taps';
import { ErrorNote, RefusalNote } from './ErrorNote';

/*
 * 2026-12-31 — "PLEASE SIGN IN AGAIN." IS A DOOR (the owner, on a phone: "that box by itself should on click open the sign in page").
 * Where an app is signed in, the box is one button that goes to its sign-in; where none is — the sign-in page itself, our public
 * pages — it stays words, because a button that goes nowhere is worse than none.
 */
let host: HTMLElement;
let went: string[];
beforeEach(() => {
  went = [];
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});

const refused: SbgError = { code: 'FORBIDDEN', status: 403, title: '', detail: '', retryable: false };
function App({ signedIn, error, say = 'app' }: { signedIn: boolean; error: SbgError; say?: string }) {
  useSignInAgain(signedIn, () => void went.push(say));
  return (
    <>
      <ErrorNote error={error} />
      <RefusalNote error={error} />
    </>
  );
}
const show = (el: preact.ComponentChild) => act(async () => render(el, host));
const doors = () => [...host.querySelectorAll('button')];

describe('a box that says “Please sign in again.”', () => {
  it('is one button in an app that is signed in, still said out loud, and a tap goes there', async () => {
    await show(<App signedIn error={signInEnded()} />);
    expect(doors()).toHaveLength(2);
    for (const door of doors()) {
      expect(door.textContent).toBe(t('error.sign_in'));
      expect(door.type).toBe('button');
      expect(door.closest('[role="alert"]')).not.toBeNull();
      await tap(door);
    }
    expect(went).toEqual(['app', 'app']);
  });

  it('is words where nobody is signed in, and again once the app has gone to its sign-in', async () => {
    await show(<App signedIn={false} error={signInEnded()} />);
    expect(doors()).toHaveLength(0);
    expect(host.textContent).toContain(t('error.sign_in'));
    await show(<App signedIn error={signInEnded()} />);
    expect(doors()).toHaveLength(2);
    await show(<App signedIn={false} error={signInEnded()} />);
    expect(doors()).toHaveLength(0);
  });

  it('does what the app says now, not what it said when it was drawn', async () => {
    await show(<App signedIn error={signInEnded()} say="before" />);
    await show(<App signedIn error={signInEnded()} say="now" />);
    await tap(doors()[0]);
    expect(went).toEqual(['now']);
  });

  it('any other refusal is no button', async () => {
    await show(<App signedIn error={refused} />);
    expect(doors()).toHaveLength(0);
  });
});
